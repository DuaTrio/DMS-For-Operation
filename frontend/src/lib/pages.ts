import type { IconName } from "../components/Icon";
import type { Role } from "../types";

/** Menu aplikasi dan role yang boleh membukanya. Izin sebenarnya tetap diperiksa di backend. */
export const PAGES: { path: string; label: string; icon: IconName; group: number; roles: Role[] }[] = [
  { path: "upload", label: "Upload Documents", icon: "upload", group: 1, roles: ["admin", "operator"] },
  { path: "history", label: "Riwayat Upload", icon: "history", group: 1, roles: ["admin", "operator"] },
  { path: "documents", label: "Dokumen", icon: "file", group: 1, roles: ["admin", "operator", "viewer"] },
  { path: "nokol", label: "Management Nokol", icon: "hash", group: 2, roles: ["admin", "operator"] },
  { path: "categories", label: "Kategori", icon: "folder", group: 2, roles: ["admin"] },
  { path: "users", label: "Pengguna", icon: "users", group: 3, roles: ["admin"] },
];

export const ROLES: Record<Role, { label: string }> = {
  admin: { label: "Administrator" },
  operator: { label: "Operator" },
  viewer: { label: "Viewer" },
};

export const menusFor = (role: Role) => PAGES.filter((p) => p.roles.includes(role)).map((p) => p.label);
