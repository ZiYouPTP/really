// Dữ liệu đơn hàng & mô hình liên kết giữa Người bán, Admin Demo và Người mua.

export type OrderCategory =
  | "cup"
  | "pants"
  | "shirt"
  | "powerbank"
  | "flower"
  | "headphones";

export type OrderStatus =
  | "pending"
  | "shipping"
  | "delivered"
  | "return_review"
  | "refunded"
  | "cancelled";

export type ShopBadge = "Mall" | "Star Shop" | null;

export type Order = {
  id: string;
  product: string;
  description?: string;
  variant: string;
  quantity: number;
  shop: string;
  shopBadge: ShopBadge;
  sellerId: string;
  buyerId: string;
  buyerName: string;
  imageUrl?: string;
  imageUrls?: string[];
  imageKey?: string;
  imageDataUrl?: string;
  price: number;
  shippingFee: number;
  totalPrice: number;
  status: OrderStatus;
  orderedOn: string;
  deliveredOn?: string;
  returnDeadline?: string;
  logisticsTitle: string;
  logisticsNote: string;
  paymentMethod?: string;
  recipient?: {
    name: string;
    phone: string;
    address: string;
  };
  policies: string[];
  returnIssues?: string[];
  canRefund: boolean;
  category: OrderCategory;
};

export const DEFAULT_ISSUES_BY_CATEGORY: Record<OrderCategory, string[]> = {
  cup: ["Vỡ, mẻ", "Nứt men", "Sai màu", "Thiếu phụ kiện"],
  pants: ["Rách, lỗi may", "Sai kích thước / mẫu", "Sai màu", "Bẩn, ố vải"],
  shirt: ["Rách, lỗi may", "Sai kích thước / mẫu", "Sai màu", "Bẩn, ố vải"],
  powerbank: ["Không lên nguồn", "Trầy xước, móp", "Thiếu phụ kiện", "Sai mẫu"],
  flower: ["Héo, hỏng", "Dập cánh", "Thiếu số lượng", "Sai mẫu bó"],
  headphones: ["Lỗi kết nối / âm thanh", "Trầy xước, móp", "Thiếu phụ kiện", "Sai màu"],
};

export const SUGGESTED_RETURN_ISSUES: string[] = [
  "Vỡ, mẻ",
  "Rách, lỗi may",
  "Sai kích thước / mẫu",
  "Sai màu",
  "Héo, hỏng",
  "Thiếu phụ kiện",
  "Bẩn, ố vải",
  "Trầy xước, móp",
  "Không hoạt động",
];

export const getOrderReturnIssues = (order: Pick<Order, "category" | "returnIssues">): string[] =>
  order.returnIssues && order.returnIssues.length > 0
    ? order.returnIssues
    : DEFAULT_ISSUES_BY_CATEGORY[order.category];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Chờ xác nhận",
  shipping: "Đang vận chuyển",
  delivered: "Đã hoàn tất đơn hàng",
  return_review: "Đang xử lý hoàn tiền",
  refunded: "Đã hoàn tiền",
  cancelled: "Đơn hàng đã bị hủy",
};

export const DEFAULT_LOGISTICS: Record<OrderStatus, { title: string; note: string }> = {
  pending: {
    title: "Đơn hàng mới tạo",
    note: "Người bán đang chuẩn bị đóng gói kiện hàng",
  },
  shipping: {
    title: "Đang vận chuyển",
    note: "Kiện hàng đã bàn giao cho đơn vị vận chuyển",
  },
  delivered: {
    title: "Đã giao hàng thành công",
    note: "Kiện hàng đã giao đến người nhận. Mở quyền yêu cầu hoàn tiền",
  },
  return_review: {
    title: "Đang xử lý hoàn tiền",
    note: "Đã tiếp nhận bộ ảnh xác thực CAPTCHA, chờ người bán phản hồi",
  },
  refunded: {
    title: "Đã hoàn tiền thành công",
    note: "Khoản tiền hoàn đã được duyệt và ghi nhận cho người mua",
  },
  cancelled: {
    title: "Đơn hàng đã bị hủy",
    note: "Đã hủy giao hàng theo trạng thái cập nhật",
  },
};

export const SEED_ORDERS: Order[] = [
  {
    id: "DH-240093",
    product: "Áo sơ mi linen tay dài cổ đứng",
    description:
      "Vải linen tưng thoáng mát, khuy gỗ tự nhiên, dáng relaxed fit dễ phối đồ công sở và dạo phố.",
    variant: "Trắng ngà, Size M",
    quantity: 1,
    shop: "Gốm Lam Thủy",
    shopBadge: "Star Shop",
    sellerId: "acc_seller_1",
    buyerId: "*",
    buyerName: "Nguyễn Minh Quân",
    imageDataUrl: "/demo/shirt-code.jpg",
    price: 289_000,
    shippingFee: 15_000,
    totalPrice: 304_000,
    status: "delivered",
    orderedOn: "18/11/2026",
    deliveredOn: "22/11/2026",
    returnDeadline: "07/12/2026",
    logisticsTitle: "22/11 Đã giao hàng",
    logisticsNote: "Giao thành công qua đơn vị SPX Express",
    paymentMethod: "MoMo",
    recipient: {
      name: "Nguyễn Minh Quân",
      phone: "(+84) 81*****66",
      address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
    },
    policies: ["Đổi ý", "Trả hàng miễn phí"],
    canRefund: true,
    category: "shirt",
  },
  {
    id: "DH-240112",
    product: "Quần Jean Ống Suông Xám Bạc Form Rộng",
    description:
      "Chất liệu denim cotton 12oz wash xám bạc, đường may 2 kim chắc chắn, ống suông form rộng hiện đại.",
    variant: "Xám Bạc - Premium, Size 30",
    quantity: 1,
    shop: "Gốm Lam Thủy",
    shopBadge: "Star Shop",
    sellerId: "acc_seller_1",
    buyerId: "*",
    buyerName: "Nguyễn Minh Quân",
    imageDataUrl: "/demo/jeans-product.jpg",
    price: 205_000,
    shippingFee: 0,
    totalPrice: 205_000,
    status: "delivered",
    orderedOn: "19/11/2026",
    deliveredOn: "22/11/2026",
    returnDeadline: "07/12/2026",
    logisticsTitle: "22/11 Đã giao hàng",
    logisticsNote: "Kiện hàng của bạn đã được giao. Người nhận: Quân",
    paymentMethod: "MoMo",
    recipient: {
      name: "Nguyễn Minh Quân",
      phone: "(+84) 81*****66",
      address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
    },
    policies: ["Đổi ý", "Trả hàng miễn phí"],
    canRefund: true,
    category: "pants",
  },
  {
    id: "DH-240117",
    product: "Cốc sứ men lam thủ công 350 ml",
    description:
      "Cốc sứ Bát Tràng tráng men lam ngọc nung nhiệt cao, quai cầm vừa tay, đóng gói xốp chống sốc 2 lớp.",
    variant: "Màu lam ngọc, có quai",
    quantity: 1,
    shop: "Gốm Lam Thủy",
    shopBadge: "Star Shop",
    sellerId: "acc_seller_1",
    buyerId: "*",
    buyerName: "Nguyễn Minh Quân",
    price: 129_000,
    shippingFee: 0,
    totalPrice: 129_000,
    status: "delivered",
    orderedOn: "20/11/2026",
    deliveredOn: "23/11/2026",
    returnDeadline: "08/12/2026",
    logisticsTitle: "23/11 Đã giao hàng",
    logisticsNote: "Kiện hàng đã được giao đến người nhận",
    paymentMethod: "MoMo",
    recipient: {
      name: "Nguyễn Minh Quân",
      phone: "(+84) 81*****66",
      address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
    },
    policies: ["Đổi ý", "Trả hàng miễn phí"],
    canRefund: true,
    category: "cup",
  },
  {
    id: "DH-240088",
    product: "Tai nghe chụp tai không dây chống ồn ANC",
    description:
      "Tai nghe Bluetooth 5.3 chống ồn chủ động, pin 40 giờ, kèm hộp cứng bảo vệ và cáp sạc Type-C.",
    variant: "Đen nhám, bản kèm hộp cứng",
    quantity: 1,
    shop: "Gốm Lam Thủy",
    shopBadge: "Mall",
    sellerId: "acc_seller_1",
    buyerId: "*",
    buyerName: "Nguyễn Minh Quân",
    price: 690_000,
    shippingFee: 0,
    totalPrice: 690_000,
    status: "shipping",
    orderedOn: "25/11/2026",
    logisticsTitle: "26/11 Đang vận chuyển",
    logisticsNote: "Đơn hàng đã rời kho phân loại Thủ Đức",
    paymentMethod: "MoMo",
    recipient: {
      name: "Nguyễn Minh Quân",
      phone: "(+84) 81*****66",
      address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
    },
    policies: ["Bảo hành 12 tháng", "Trả hàng miễn phí"],
    canRefund: false,
    category: "headphones",
  },
  {
    id: "DH-240081",
    product: "Bó hồng đỏ 20 bông gói giấy kraft",
    description:
      "Hoa hồng Ecuador tươi hái trong ngày, gói giấy kraft tối giản, kèm thiệp chúc mừng.",
    variant: "Giao hỏa tốc trong ngày",
    quantity: 1,
    shop: "Gốm Lam Thủy",
    shopBadge: null,
    sellerId: "acc_seller_1",
    buyerId: "*",
    buyerName: "Nguyễn Minh Quân",
    price: 450_000,
    shippingFee: 0,
    totalPrice: 450_000,
    status: "return_review",
    orderedOn: "24/11/2026",
    deliveredOn: "24/11/2026",
    returnDeadline: "27/11/2026",
    logisticsTitle: "25/11 Đang xem xét hoàn tiền",
    logisticsNote: "Đã tiếp nhận 3 ảnh xác thực CAPTCHA, chờ người bán duyệt",
    paymentMethod: "MoMo",
    recipient: {
      name: "Nguyễn Minh Quân",
      phone: "(+84) 81*****66",
      address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
    },
    policies: ["Hỗ trợ hoàn tiền nhanh"],
    canRefund: true,
    category: "flower",
  },
  {
    id: "DH-240064",
    product: "Pin sạc dự phòng 20000mAh sạc nhanh PD 22.5W",
    description:
      "Dung lượng thực 20000mAh, tích hợp cáp sạc nhanh Type-C và màn hình LED hiển thị phần trăm pin.",
    variant: "Xanh dương nhạt, kèm cáp C",
    quantity: 1,
    shop: "BESTON BATTERY",
    shopBadge: "Mall",
    sellerId: "acc_seller_1",
    buyerId: "*",
    buyerName: "Nguyễn Minh Quân",
    price: 409_000,
    shippingFee: 0,
    totalPrice: 347_650,
    status: "cancelled",
    orderedOn: "21/11/2026",
    logisticsTitle: "22/11 Đã hủy giao hàng",
    logisticsNote: "Đã hủy kiện hàng theo yêu cầu của người mua",
    paymentMethod: "MoMo",
    recipient: {
      name: "Nguyễn Minh Quân",
      phone: "(+84) 81*****66",
      address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
    },
    policies: ["Đã hoàn tiền về ví"],
    canRefund: false,
    category: "powerbank",
  },
  {
    id: "DH-FREE",
    product: "Đồ vật bất kỳ (Thử thách tự do cho giám khảo)",
    description:
      "Đơn mở phục vụ kiểm thử trực tiếp với đồ vật bất kỳ trên bàn. Tín hiệu khớp sản phẩm gốc chuyển sang Không áp dụng.",
    variant: "Kiểm thử tự do",
    quantity: 1,
    shop: "REALLY Demo Sandbox",
    shopBadge: "Mall",
    sellerId: "acc_seller_1",
    buyerId: "*",
    buyerName: "Nguyễn Minh Quân",
    imageDataUrl: "/demo/cup-product.jpg",
    price: 100_000,
    shippingFee: 0,
    totalPrice: 100_000,
    status: "delivered",
    orderedOn: "25/11/2026",
    deliveredOn: "26/11/2026",
    returnDeadline: "11/12/2026",
    logisticsTitle: "26/11 Đã giao hàng",
    logisticsNote: "Sẵn sàng thử thách chụp ảnh tự do với đồ vật bất kỳ",
    paymentMethod: "MoMo",
    recipient: {
      name: "Nguyễn Minh Quân",
      phone: "(+84) 81*****66",
      address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
    },
    policies: ["Đơn thử thách tự do"],
    returnIssues: ["Vỡ, mẻ", "Xước, biến dạng", "Hư hỏng khác"],
    canRefund: true,
    category: "cup",
  },
];

export const DEMO_ORDERS = SEED_ORDERS;

export const formatVnd = (value: number) =>
  `${new Intl.NumberFormat("vi-VN").format(value)}₫`;

export const findOrderFromList = (orders: Order[], id: string | undefined) =>
  orders.find((order) => order.id === id);

export const getOrderImageSrc = (
  order: Pick<Order, "imageUrl" | "imageUrls" | "imageDataUrl">,
): string | undefined => order.imageUrl || order.imageUrls?.[0] || order.imageDataUrl;
