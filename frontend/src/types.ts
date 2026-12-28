export type Role = "admin" | "operator" | "viewer";
export interface User { id: number; username: string; full_name: string; role: Role; is_active: boolean; has_history?: boolean }
export interface Category { id: number; code: string; name: string; keywords: string[]; is_active: boolean }
export interface Paged<T> { items: T[]; page: number; size: number; total: number }
export interface Company { id: number; name: string; nokol: string[] }
export interface Nokol { nokol: string; company_id: number; company_name: string; is_active: boolean }
export type ItemStatus =
  | "pending_classification" | "ready" | "duplicate" | "invalid" | "queued" | "processing" | "success" | "failed" | "skipped";
export interface Item {
  id: string; original_filename: string; relative_path: string; size_bytes: number;
  category_id: number | null; category: string | null; month: number | null; year: number | null;
  nokol: string | null; company: string | null; proposed_filename: string | null; target_folder: string | null;
  label: string | null; status: ItemStatus; message: string | null; document_id: string | null;
}
export interface Batch {
  id: string; source: string; status: "open" | "cancelled"; total: number;
  counts: Partial<Record<ItemStatus, number>>; stored_bytes: number; in_progress: number;
}
export interface DocumentRow {
  id: string; doc_code: string; filename: string; original_filename: string; category: string;
  month: number; year: number; nokol: string; company: string; size_bytes: number;
  uploaded_by: string; uploaded_by_npp?: string | null; uploaded_at: string; category_id: number; label: string;
}
