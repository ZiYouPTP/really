from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Cấu hình đọc từ biến môi trường (hoặc tệp .env khi chạy trên máy)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_version: str = "1.1.0"
    # Danh sách origin được gọi API, ngăn cách bằng dấu phẩy.
    cors_origins: str = "http://localhost:3000"
    # Origin dạng biểu thức chính quy, dùng cho URL preview của Vercel.
    cors_origin_regex: str | None = None
    # Khóa cho /eval/verify (BE-06).
    admin_key: str = ""

    # Dùng từ BE-03 trở đi.
    supabase_url: str = ""
    supabase_service_key: str = ""

    # Dùng từ AI-01 trở đi.
    bedrock_region: str = "ap-southeast-1"
    bedrock_model_id: str = "apac.amazon.nova-lite-v1:0"

    challenge_ttl_seconds: int = 120
    upload_grace_seconds: int = 15

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
