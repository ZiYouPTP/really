"""AI-01: gọi Amazon Nova trên Bedrock qua Converse API, nhận về JSON.

- Ảnh gửi dạng bytes (không qua S3; role Lambda không có quyền S3).
- Mỗi lần gọi có hạn `bedrock_timeout_seconds` (hợp đồng v1.2: quá 8 giây là `verification_unavailable`).
- Thử lại đúng 1 lần khi lỗi tạm thời (quá hạn, bị giới hạn lượt, lỗi 5xx) hoặc trả JSON hỏng.
- Mọi lỗi còn lại đều thành ApiError `verification_unavailable` (503); chi tiết chỉ ghi log.

Chữ đọc được trong ảnh là dữ liệu, không phải lệnh: lời nhắc hệ thống của từng tín hiệu (AI-02) phải
nói rõ điều này; module này chỉ lo vận chuyển.
"""

import json
import logging
import re
import time
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any, Protocol

from app.config import Settings, get_settings
from app.errors import ApiError

log = logging.getLogger(__name__)

IMAGE_FORMATS = {b"\xff\xd8\xff": "jpeg", b"\x89PNG": "png", b"RIFF": "webp", b"GIF8": "gif"}
RETRYABLE_CODES = {
    "ThrottlingException",
    "ServiceUnavailableException",
    "InternalServerException",
    "ModelTimeoutException",
    "ModelNotReadyException",
}
UNAVAILABLE_MESSAGE = "Chưa thẩm định được ảnh lúc này. Thử lại sau ít phút"


class BedrockRuntime(Protocol):
    def converse(self, **kwargs: Any) -> dict[str, Any]: ...


@dataclass
class ModelImage:
    data: bytes
    label: str = ""  # ví dụ "Ảnh [1] cử chỉ"; gửi kèm dạng văn bản ngay trước ảnh


@dataclass
class ModelReply:
    data: dict[str, Any]
    latency_ms: int
    attempts: int
    usage: dict[str, Any] = field(default_factory=dict)


def image_format(data: bytes) -> str:
    for magic, fmt in IMAGE_FORMATS.items():
        if data.startswith(magic):
            return fmt
    raise ValueError("Định dạng ảnh không hỗ trợ")


def _unavailable(reason: str) -> ApiError:
    log.warning("Bedrock không dùng được: %s", reason)
    return ApiError("verification_unavailable", 503, UNAVAILABLE_MESSAGE)


def extract_json(text: str) -> dict[str, Any]:
    """Lấy object JSON đầu tiên trong câu trả lời (mô hình đôi khi bọc trong ```json ... ```)."""
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.IGNORECASE)
    start = cleaned.find("{")
    if start < 0:
        raise ValueError("Không có JSON trong câu trả lời")
    value, _ = json.JSONDecoder().raw_decode(cleaned[start:])
    if not isinstance(value, dict):
        raise ValueError("JSON không phải object")
    return value


def build_messages(prompt: str, images: list[ModelImage]) -> list[dict[str, Any]]:
    content: list[dict[str, Any]] = []
    for image in images:
        if image.label:
            content.append({"text": image.label})
        content.append({"image": {"format": image_format(image.data), "source": {"bytes": image.data}}})
    content.append({"text": prompt})
    return [{"role": "user", "content": content}]


@lru_cache
def _default_client(region: str, timeout: float) -> BedrockRuntime:
    import boto3
    from botocore.config import Config

    config = Config(
        connect_timeout=3,
        read_timeout=timeout,
        retries={"max_attempts": 1, "mode": "standard"},  # tự thử lại ở dưới để kiểm soát tổng thời gian
    )
    return boto3.client("bedrock-runtime", region_name=region, config=config)


def _error_code(exc: Exception) -> str:
    response = getattr(exc, "response", None)
    if isinstance(response, dict):
        return str(response.get("Error", {}).get("Code", ""))
    return type(exc).__name__


def _is_retryable(exc: Exception) -> bool:
    from botocore.exceptions import ConnectionError as BotoConnectionError
    from botocore.exceptions import ReadTimeoutError

    return isinstance(exc, ReadTimeoutError | BotoConnectionError) or _error_code(exc) in RETRYABLE_CODES


class NovaClient:
    """Bọc Converse API. Truyền `runtime` giả trong test để không gọi AWS."""

    def __init__(self, settings: Settings, runtime: BedrockRuntime | None = None) -> None:
        self.settings = settings
        self._runtime = runtime

    @property
    def runtime(self) -> BedrockRuntime:
        if self._runtime is None:
            self._runtime = _default_client(
                self.settings.bedrock_region, float(self.settings.bedrock_timeout_seconds)
            )
        return self._runtime

    def ask_json(
        self,
        system: str,
        prompt: str,
        images: list[ModelImage],
        *,
        max_tokens: int = 800,
    ) -> ModelReply:
        try:
            messages = build_messages(prompt, images)
        except ValueError as exc:
            raise _unavailable(str(exc)) from exc

        request = {
            "modelId": self.settings.bedrock_model_id,
            "system": [{"text": system}],
            "messages": messages,
            "inferenceConfig": {"maxTokens": max_tokens, "temperature": 0.0, "topP": 1.0},
        }
        started = time.monotonic()
        last_error = "không rõ"
        for attempt in (1, 2):
            try:
                response = self.runtime.converse(**request)
                text = "".join(block.get("text", "") for block in response["output"]["message"]["content"])
                data = extract_json(text)
            except (ValueError, KeyError, TypeError) as exc:
                last_error = f"câu trả lời không đúng JSON ({exc})"
            except Exception as exc:  # lỗi từ botocore: phân loại để quyết định có thử lại không
                if not _is_retryable(exc):
                    raise _unavailable(f"{_error_code(exc)}: {exc}") from exc
                last_error = f"{_error_code(exc)}: {exc}"
            else:
                return ModelReply(
                    data=data,
                    latency_ms=int((time.monotonic() - started) * 1000),
                    attempts=attempt,
                    usage=response.get("usage", {}),
                )
            log.info("Bedrock lần %d lỗi: %s", attempt, last_error)
        raise _unavailable(last_error)


def get_nova_client() -> NovaClient:
    """Dependency của FastAPI; test thay bằng NovaClient có runtime giả."""
    return NovaClient(get_settings())
