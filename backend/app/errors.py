"""Lỗi theo định dạng {"error", "message"} của docs/api-contract.md."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class ApiError(Exception):
    def __init__(self, error: str, status: int, message: str, headers: dict[str, str] | None = None):
        super().__init__(message)
        self.error = error
        self.status = status
        self.message = message
        self.headers = headers


def _body(error: str, message: str) -> dict[str, str]:
    return {"error": error, "message": message}


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def handle_api_error(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(_body(exc.error, exc.message), status_code=exc.status, headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        fields = ", ".join(str(err["loc"][-1]) for err in exc.errors())
        return JSONResponse(_body("bad_request", f"Thiếu hoặc sai dữ liệu: {fields}"), status_code=400)

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        if exc.status_code == 404:
            return JSONResponse(_body("not_found", "Không tìm thấy địa chỉ này"), status_code=404)
        return JSONResponse(_body("internal_error", str(exc.detail)), status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def handle_unexpected(_: Request, __: Exception) -> JSONResponse:
        return JSONResponse(_body("internal_error", "Máy chủ gặp lỗi. Thử lại sau"), status_code=500)
