"""Lỗi theo docs/api-contract.md (v1.2).

Định dạng: {"error": {"code", "message", "details", "request_id"}} và header X-Request-ID.
"""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.storage.base import StoreUnavailableError


class ApiError(Exception):
    def __init__(
        self,
        code: str,
        status: int,
        message: str,
        details: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.status = status
        self.message = message
        self.details = details
        self.headers = headers


def request_id_of(request: Request) -> str:
    return getattr(request.state, "request_id", "")


def error_response(
    request: Request,
    code: str,
    status: int,
    message: str,
    details: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    request_id = request_id_of(request)
    body = {"error": {"code": code, "message": message, "details": details, "request_id": request_id}}
    all_headers = {"X-Request-ID": request_id, **(headers or {})}
    return JSONResponse(body, status_code=status, headers=all_headers)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def handle_api_error(request: Request, exc: ApiError) -> JSONResponse:
        return error_response(request, exc.code, exc.status, exc.message, exc.details, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(request: Request, exc: RequestValidationError) -> JSONResponse:
        fields = [str(err["loc"][-1]) for err in exc.errors()]
        message = f"Thiếu hoặc sai dữ liệu: {', '.join(fields)}"
        return error_response(request, "invalid_request", 400, message, {"fields": fields})

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        if exc.status_code == 404:
            return error_response(
                request, "not_found", 404, "Không tìm thấy địa chỉ này", {"resource": "route"}
            )
        if exc.status_code == 405:
            return error_response(request, "invalid_request", 405, "Phương thức không được hỗ trợ")
        return error_response(request, "internal_error", exc.status_code, "Máy chủ gặp lỗi. Thử lại sau")

    @app.exception_handler(StoreUnavailableError)
    async def handle_store_unavailable(request: Request, _: StoreUnavailableError) -> JSONResponse:
        return error_response(
            request, "internal_error", 500, "Hệ thống lưu trữ tạm thời không khả dụng. Thử lại sau"
        )

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, _: Exception) -> JSONResponse:
        return error_response(request, "internal_error", 500, "Máy chủ gặp lỗi. Thử lại sau")
