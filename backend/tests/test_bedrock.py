"""AI-01: NovaClient với runtime giả, không gọi AWS."""

import pytest
from botocore.exceptions import ClientError, ReadTimeoutError

from app.ai.bedrock import ModelImage, NovaClient, extract_json, image_format
from app.errors import ApiError
from tests.conftest import TEST_SETTINGS

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 100


def reply(text: str) -> dict:
    return {
        "output": {"message": {"role": "assistant", "content": [{"text": text}]}},
        "usage": {"inputTokens": 10, "outputTokens": 5},
    }


def client_error(code: str) -> ClientError:
    return ClientError({"Error": {"Code": code, "Message": code}}, "Converse")


class FakeRuntime:
    def __init__(self, *results) -> None:
        self.results = list(results)
        self.calls: list[dict] = []

    def converse(self, **kwargs):
        self.calls.append(kwargs)
        result = self.results.pop(0)
        if isinstance(result, Exception):
            raise result
        return result


def nova(*results) -> tuple[NovaClient, FakeRuntime]:
    runtime = FakeRuntime(*results)
    return NovaClient(TEST_SETTINGS, runtime=runtime), runtime


def test_sends_images_as_bytes_with_labels() -> None:
    client, runtime = nova(reply('{"code": "305"}'))
    result = client.ask_json("hệ thống", "Đọc mã", [ModelImage(JPEG, "Ảnh [1]"), ModelImage(PNG)])
    assert result.data == {"code": "305"}
    assert result.attempts == 1
    call = runtime.calls[0]
    assert call["modelId"] == TEST_SETTINGS.bedrock_model_id
    assert call["system"] == [{"text": "hệ thống"}]
    assert call["inferenceConfig"]["temperature"] == 0.0
    content = call["messages"][0]["content"]
    assert content[0] == {"text": "Ảnh [1]"}
    assert content[1]["image"] == {"format": "jpeg", "source": {"bytes": JPEG}}
    assert content[2]["image"]["format"] == "png"
    assert content[-1] == {"text": "Đọc mã"}


@pytest.mark.parametrize(
    "text",
    ['{"a": 1}', '```json\n{"a": 1}\n```', 'Kết quả: {"a": 1} xong', '{"a": 1}\n{"b": 2}'],
)
def test_extract_json(text: str) -> None:
    assert extract_json(text) == {"a": 1}


@pytest.mark.parametrize("text", ["", "không có json", "[1, 2]", '{"a": '])
def test_extract_json_rejects(text: str) -> None:
    with pytest.raises(ValueError):
        extract_json(text)


def test_retries_once_on_throttling() -> None:
    client, runtime = nova(client_error("ThrottlingException"), reply('{"ok": true}'))
    result = client.ask_json("s", "p", [ModelImage(JPEG)])
    assert result.data == {"ok": True}
    assert result.attempts == 2
    assert len(runtime.calls) == 2


def test_retries_once_on_bad_json() -> None:
    client, _ = nova(reply("xin lỗi"), reply('{"ok": true}'))
    assert client.ask_json("s", "p", [ModelImage(JPEG)]).attempts == 2


def test_timeout_twice_is_unavailable() -> None:
    timeout = ReadTimeoutError(endpoint_url="https://bedrock")
    client, runtime = nova(timeout, timeout)
    with pytest.raises(ApiError) as err:
        client.ask_json("s", "p", [ModelImage(JPEG)])
    assert err.value.code == "verification_unavailable"
    assert err.value.status == 503
    assert len(runtime.calls) == 2


def test_access_denied_is_not_retried() -> None:
    client, runtime = nova(client_error("AccessDeniedException"))
    with pytest.raises(ApiError) as err:
        client.ask_json("s", "p", [ModelImage(JPEG)])
    assert err.value.code == "verification_unavailable"
    assert len(runtime.calls) == 1
    assert "AccessDenied" not in err.value.message  # không lộ chi tiết nội bộ cho người dùng


def test_unsupported_image_is_unavailable_without_calling_model() -> None:
    client, runtime = nova()
    with pytest.raises(ApiError):
        client.ask_json("s", "p", [ModelImage(b"not an image")])
    assert runtime.calls == []


def test_image_format() -> None:
    assert image_format(JPEG) == "jpeg"
    assert image_format(PNG) == "png"
    assert image_format(b"RIFF1234WEBP") == "webp"
