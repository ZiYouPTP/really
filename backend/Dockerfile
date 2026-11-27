# Một image chạy được ở 2 nơi:
# - Trên máy: docker run -p 8080:8080 ... (uvicorn phục vụ trực tiếp)
# - Trên AWS Lambda: Lambda Web Adapter chuyển sự kiện Function URL thành HTTP gửi tới uvicorn
FROM public.ecr.aws/docker/library/python:3.12-slim

COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:0.9.1 /lambda-adapter /opt/extensions/lambda-adapter

# Kiểm tra sẵn sàng bằng TCP (cổng đã mở), không dùng /api/v1/health vì endpoint đó trả 503
# khi DB lỗi và sẽ làm Lambda không khởi động được.
ENV PORT=8080 \
    AWS_LWA_READINESS_CHECK_PROTOCOL=tcp \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /var/task
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
