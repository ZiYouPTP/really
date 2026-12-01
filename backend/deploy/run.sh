#!/bin/bash
# Lambda Web Adapter (layer) gọi tệp này rồi chuyển request HTTP tới uvicorn ở cổng $PORT.
export PYTHONPATH="$LAMBDA_TASK_ROOT:$PYTHONPATH"
exec python -m uvicorn --host 0.0.0.0 --port "${PORT:-8080}" app.main:app
