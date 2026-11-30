r"""Đóng gói backend thành zip cho Lambda (Python 3.12, x86_64) kèm Lambda Web Adapter dạng layer.

Chạy trong container Linux để thư viện khớp môi trường Lambda:

    cd backend
    docker run --rm -v "${PWD}:/src" public.ecr.aws/docker/library/python:3.12-slim `
        python /src/deploy/build_zip.py

Kết quả: backend/deploy/dist/that-khong-lambda.zip (khoảng 34 MB, có run.sh với quyền thực thi).
"""

import os
import subprocess
import zipfile

SRC = "/src"
PKG = "/tmp/pkg"
OUT_DIR = os.path.join(SRC, "deploy", "dist")
OUT = os.path.join(OUT_DIR, "that-khong-lambda.zip")


def add(z: zipfile.ZipFile, path: str, arc: str, mode: int = 0o644) -> None:
    info = zipfile.ZipInfo.from_file(path, arc)
    info.external_attr = (0o100000 | mode) << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    with open(path, "rb") as f:
        z.writestr(info, f.read())


def main() -> None:
    subprocess.check_call(
        ["pip", "install", "--no-cache-dir", "-q", "--target", PKG, "-r", f"{SRC}/requirements.txt"]
    )
    os.makedirs(OUT_DIR, exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for base, prefix in ((PKG, ""), (f"{SRC}/app", "app/")):
            for root, dirs, files in os.walk(base):
                dirs[:] = [d for d in dirs if d != "__pycache__"]
                for name in files:
                    if name.endswith(".pyc"):
                        continue
                    path = os.path.join(root, name)
                    mode = 0o755 if prefix == "" and os.access(path, os.X_OK) else 0o644
                    add(z, path, prefix + os.path.relpath(path, base), mode)
        add(z, f"{SRC}/deploy/run.sh", "run.sh", 0o755)
    print(f"{OUT}: {os.path.getsize(OUT) // 1024 // 1024} MB")


if __name__ == "__main__":
    main()
