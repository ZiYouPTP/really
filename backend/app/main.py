import secrets

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.accounts import router as accounts_router
from app.api.claims import router as claims_router
from app.api.demo_eval import router as demo_eval_router
from app.api.routes import router
from app.config import get_settings
from app.errors import register_error_handlers

API_PREFIX = "/api/v1"


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Thật Không? API",
        version=settings.app_version,
        docs_url=f"{API_PREFIX}/docs",
        openapi_url=f"{API_PREFIX}/openapi.json",
    )

    @app.middleware("http")
    async def add_request_id(request: Request, call_next):
        request.state.request_id = f"req_{secrets.token_hex(5)}"
        response = await call_next(request)
        response.headers["X-Request-ID"] = request.state.request_id
        return response

    # CORS thêm sau cùng để nằm ngoài cùng, áp cả cho phản hồi lỗi.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=settings.cors_origin_regex,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Admin-Key"],
        expose_headers=["X-Request-ID", "Retry-After"],
        max_age=600,
    )
    register_error_handlers(app)
    app.include_router(router, prefix=API_PREFIX)
    app.include_router(accounts_router, prefix=API_PREFIX)
    app.include_router(claims_router, prefix=API_PREFIX)
    app.include_router(demo_eval_router, prefix=API_PREFIX)
    return app


app = create_app()
