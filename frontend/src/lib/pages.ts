import type { Role } from "../types";

/** Menu aplikasi dan role yang boleh membukanya. Izin sebenarnya tetap diperiksa di backend. */
export const PAGES: { path: string; label: string; roles: Role[] }[] = [
  { path: "upload", label: "Upload Documents", roles: ["admin", "operator"] },
  { path: "history", label: "Riwayat Upload", roles: ["admin", "operator"] },
  { path: "documents", label: "Dokumen", roles: ["admin", "operator", "viewer"] },
  { path: "nokol", label: "Management Nokol", roles: ["admin", "operator"] },
  { path: "categories", label: "Kategori", roles: ["admin"] },
  { path: "users", label: "Pengguna", roles: ["admin"] },
];

export const ROLES: Record<Role, { label: string; description: string }> = {
  admin: { label: "Administrator", description: "Akses penuh, termasuk mengelola pengguna dan kategori." },
  operator: { label: "Operator", description: "Mengunggah dan mengedit." },
  viewer: { label: "Viewer", description: "Hanya melihat, tidak bisa mengubah apa pun." },
};

export const menusFor = (role: Role) => PAGES.filter((p) => p.roles.includes(role)).map((p) => p.label);
