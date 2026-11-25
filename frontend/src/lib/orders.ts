// Đơn hàng mẫu cho bản demo. Tên shop và sản phẩm là hư cấu.

export type OrderCategory = "cup" | "shirt" | "flower";

export type Order = {
  id: string;
  product: string;
  variant: string;
  shop: string;
  price: number;
  deliveredOn: string;
  category: OrderCategory;
};

export const DEMO_ORDERS: Order[] = [
  {
    id: "DH-240117",
    product: "Cốc sứ men lam 350 ml",
    variant: "Màu lam ngọc",
    shop: "Gốm Lam Thủy",
    price: 129_000,
    deliveredOn: "23/11/2026",
    category: "cup",
  },
  {
    id: "DH-240093",
    product: "Áo sơ mi linen tay dài",
    variant: "Trắng ngà, size M",
    shop: "Xưởng May Mộc",
    price: 289_000,
    deliveredOn: "22/11/2026",
    category: "shirt",
  },
  {
    id: "DH-240081",
    product: "Bó hồng đỏ 20 bông",
    variant: "Giao trong ngày",
    shop: "Tiệm hoa Sân Thượng",
    price: 450_000,
    deliveredOn: "24/11/2026",
    category: "flower",
  },
];

export const formatVnd = (value: number) =>
  `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

export const findOrder = (id: string | undefined) =>
  DEMO_ORDERS.find((order) => order.id === id);
