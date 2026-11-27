"""Đơn hàng mẫu. Phải trùng mã với dữ liệu mẫu của frontend; BE-03 chuyển sang bảng orders."""

DEMO_ORDER_IDS: frozenset[str] = frozenset(
    {"DH-240064", "DH-240081", "DH-240088", "DH-240093", "DH-240112", "DH-240117", "DH-FREE"}
)

# Người mua demo (khớp tài khoản buyer@really.vn trong docs/api-contract.md).
DEMO_BUYER_ID = "usr_buyer_1"
DEMO_BUYER_NAME = "Người mua demo"
