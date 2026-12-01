import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/admin/admin-workspace";

export const metadata: Metadata = { title: "Admin Demo Controller · REALLY!" };

export default function AdminPage() {
  return <AdminWorkspace />;
}
