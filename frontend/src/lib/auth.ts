// Định nghĩa tài khoản và phân quyền: Người mua, Người bán, Admin Demo.

export type UserRole = "buyer" | "seller" | "admin";

export type Account = {
  id: string;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  shopName?: string;
  phone?: string;
  address?: string;
};

export type SessionUser = Omit<Account, "password">;

export const ROLE_LABEL: Record<UserRole, string> = {
  buyer: "Người mua",
  seller: "Người bán",
  admin: "Admin Demo",
};

export const ROLE_HOME: Record<UserRole, string> = {
  buyer: "/don-hang",
  seller: "/nguoi-ban",
  admin: "/admin",
};

export const SEED_ACCOUNTS: Account[] = [
  {
    id: "acc_buyer_1",
    email: "buyer@really.vn",
    password: "123456",
    name: "Nguyễn Minh Quân",
    role: "buyer",
    phone: "(+84) 81*****66",
    address: "22A/6 Đ. Thống Nhất, P. Đông Hòa, TP. Hồ Chí Minh",
  },
  {
    id: "acc_seller_1",
    email: "seller@really.vn",
    password: "123456",
    name: "Trần Hải Đăng",
    role: "seller",
    shopName: "Gốm Lam Thủy",
    phone: "(+84) 90*****18",
  },
  {
    id: "acc_admin_1",
    email: "admin@really.vn",
    password: "admin123",
    name: "Admin Demo BTC",
    role: "admin",
    shopName: "Ban Tổ Chức · Hệ thống REALLY!",
  },
];

export function toSessionUser(account: Account): SessionUser {
  return {
    id: account.id,
    email: account.email,
    name: account.name,
    role: account.role,
    shopName: account.shopName,
    phone: account.phone,
    address: account.address,
  };
}
