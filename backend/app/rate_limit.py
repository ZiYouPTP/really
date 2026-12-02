"""Giới hạn lượt theo IP, cửa sổ trượt, giữ trong bộ nhớ.

Trên Lambda mỗi bản chạy giữ bộ đếm riêng, nên giới hạn chỉ gần đúng; đủ để chặn dò mật khẩu
dồn dập vào một bản chạy. Trần toàn hệ thống (300 lần thẩm định mỗi ngày) đếm trong DB
(services/claims.py).
"""

import math
import threading
import time
from collections import defaultdict, deque

from fastapi import Request

from app.errors import ApiError


class RateLimiter:
    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] >= self.window_seconds:
                hits.popleft()
            if len(hits) >= self.max_requests:
                retry_after = max(1, math.ceil(self.window_seconds - (now - hits[0])))
                raise ApiError(
                    "rate_limited",
                    429,
                    "Bạn thao tác quá nhanh. Thử lại sau ít phút",
                    headers={"Retry-After": str(retry_after)},
                )
            hits.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


def client_ip(request: Request) -> str:
    # Lambda Function URL nối IP thật của client vào CUỐI X-Forwarded-For. Phần đầu do client tự
    # gửi nên có thể giả mạo; lấy phần cuối để không né được giới hạn bằng header giả.
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


# v1.2: đăng nhập tối đa 10 lượt mỗi IP mỗi 15 phút.
login_limiter = RateLimiter(max_requests=10, window_seconds=15 * 60)
# Tạo thử thách 30 lượt mỗi IP mỗi giờ; thẩm định (kể cả demo) 30 lượt mỗi IP mỗi giờ (giám khảo có thể
# ngồi chung một mạng). Trần 300 lần mỗi ngày trong DB vẫn giữ chi phí.
challenge_limiter = RateLimiter(max_requests=30, window_seconds=60 * 60)
verify_limiter = RateLimiter(max_requests=30, window_seconds=60 * 60)
ALL_LIMITERS = (login_limiter, challenge_limiter, verify_limiter)
