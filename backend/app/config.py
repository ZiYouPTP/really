from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Cấu hình đọc từ biến môi trường (hoặc tệp .env khi chạy trên máy)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_version: str = "1.2.0"
    # Danh sách origin được gọi API, ngăn cách bằng dấu phẩy.
    cors_origins: str = "http://localhost:3000"
    # Origin dạng biểu thức chính quy, dùng cho URL preview của Vercel.
    cors_origin_regex: str | None = None
    # Khóa cho /eval/verify (BE-06).
    admin_key: str = ""

    # Đăng nhập demo (việc xác thực sau BE-02): khóa ký token và mật khẩu 3 tài khoản demo.
    token_secret: str = ""
    token_ttl_hours: int = 12
    demo_buyer_password: str = ""
    demo_seller_password: str = ""
    demo_admin_password: str = ""

    # Nơi lưu dữ liệu: "supabase" (mặc định, dùng cho Lambda) hoặc "memory" (chạy thử không có DB,
    # dữ liệu mất khi tắt; không dùng trên Lambda vì nhiều bản chạy không chia sẻ bộ nhớ).
    store_backend: Literal["supabase", "memory"] = "supabase"
    supabase_url: str = ""
    supabase_service_key: str = ""

    # Dùng từ AI-01 trở đi.
    bedrock_region: str = "ap-southeast-1"
    # Nova Pro nhận cử chỉ tay tốt hơn Nova Lite rõ rệt (eval/RESULTS.md: 15/19 so với 11/19 ca thật).
    bedrock_model_id: str = "apac.amazon.nova-pro-v1:0"
    # Hợp đồng v1.2: mô hình quá 8 giây thì trả verification_unavailable (thử lại 1 lần nếu lỗi tạm thời).
    bedrock_timeout_seconds: float = 8.0

    # Hợp đồng v1.2: toàn hệ thống tối đa 300 lần thẩm định mỗi ngày (tính cả eval và demo).
    daily_verification_cap: int = 300

    challenge_ttl_seconds: int = 120
    upload_grace_seconds: int = 15

    @field_validator("supabase_url", "supabase_service_key")
    @classmethod
    def _strip(cls, value: str) -> str:
        return value.strip()

    @field_validator("supabase_url")
    @classmethod
    def _base_supabase_url(cls, value: str) -> str:
        """Thư viện supabase cần URL gốc https://<ref>.supabase.co.

        Người dùng hay chép nhầm URL REST (…/rest/v1/) từ trang API của Supabase, nên bỏ phần đuôi đó.
        """
        value = value.rstrip("/")
        if value.endswith("/rest/v1"):
            value = value[: -len("/rest/v1")]
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
