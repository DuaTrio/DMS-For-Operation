# 2. Database Schema / ERD

```mermaid
erDiagram
  users ||--o{ user_category_access : punya
  categories ||--o{ user_category_access : dibatasi
  companies ||--o{ collective_numbers : memiliki
  categories ||--o{ documents : mengelompokkan
  collective_numbers ||--o{ documents : terkait
  users ||--o{ documents : mengunggah
  upload_batches ||--o{ upload_items : berisi
  upload_items |o--o| documents : menghasilkan
  documents ||--o{ document_events : tercatat
  users ||--o{ document_events : melakukan
```

## DDL (PostgreSQL)

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE users (
  id            bigserial PRIMARY KEY,
  username      text NOT NULL UNIQUE,
  full_name     text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('admin','operator','viewer')),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id        serial PRIMARY KEY,
  code      text NOT NULL UNIQUE,          -- BUREKOL, SETORAN, ...
  keywords  text[] NOT NULL DEFAULT '{}',  -- alias untuk klasifikasi otomatis
  is_active boolean NOT NULL DEFAULT true  -- "hapus" = nonaktif jika sudah dipakai
);

CREATE TABLE user_category_access (
  user_id     bigint REFERENCES users(id) ON DELETE CASCADE,
  category_id int    REFERENCES categories(id),
  PRIMARY KEY (user_id, category_id)
);

CREATE TABLE companies (
  id   bigserial PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE collective_numbers (
  id         bigserial PRIMARY KEY,
  nokol      text NOT NULL UNIQUE,   -- teks, agar angka 0 di depan tidak hilang
  company_id bigint NOT NULL REFERENCES companies(id)
);

CREATE TABLE upload_batches (
  id           uuid PRIMARY KEY,
  created_by   bigint NOT NULL REFERENCES users(id),
  source       text NOT NULL CHECK (source IN ('files','folder','zip')),
  status       text NOT NULL,        -- receiving, preview, processing, done
  created_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE documents (
  id                uuid PRIMARY KEY,
  doc_code          text NOT NULL UNIQUE,     -- DOC-2026-000001
  category_id       int    NOT NULL REFERENCES categories(id),
  collective_id     bigint NOT NULL REFERENCES collective_numbers(id),
  period_month      smallint NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  period_year       smallint NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),
  original_filename text NOT NULL,
  current_filename  text NOT NULL,
  storage_path      text NOT NULL,
  extension         text NOT NULL,
  size_bytes        bigint NOT NULL,
  sha256            char(64) NOT NULL,
  status            text NOT NULL CHECK (status IN ('storing','stored','moving','trashed','missing')),
  uploaded_by       bigint NOT NULL REFERENCES users(id),
  uploaded_at       timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  version           int NOT NULL DEFAULT 1     -- cegah dua pengguna saling menimpa
);

-- Satu path hanya boleh dimiliki satu dokumen (tanpa beda huruf besar/kecil)
CREATE UNIQUE INDEX documents_path_uq ON documents (lower(storage_path));
CREATE INDEX documents_filter_idx ON documents (category_id, period_year, period_month);
CREATE INDEX documents_collective_idx ON documents (collective_id);
CREATE INDEX documents_uploaded_idx ON documents (uploaded_at DESC);
CREATE INDEX documents_sha_idx ON documents (sha256);
CREATE INDEX documents_name_trgm ON documents USING gin (current_filename gin_trgm_ops);
CREATE INDEX companies_name_trgm ON companies USING gin (name gin_trgm_ops);

-- Dokumen Pending Classification tinggal di sini sampai metadatanya lengkap
CREATE TABLE upload_items (
  id                uuid PRIMARY KEY,
  batch_id          uuid NOT NULL REFERENCES upload_batches(id),
  original_filename text NOT NULL,
  relative_path     text,
  size_bytes        bigint NOT NULL,
  sha256            char(64),
  staging_path      text,
  category_id       int REFERENCES categories(id),
  collective_id     bigint REFERENCES collective_numbers(id),
  period_month      smallint,
  period_year       smallint,
  proposed_filename text,
  target_path       text,
  status            text NOT NULL CHECK (status IN
    ('received','pending_classification','ready','duplicate','invalid',
     'queued','processing','success','failed','skipped')),
  error_message     text,
  attempts          int NOT NULL DEFAULT 0,
  document_id       uuid UNIQUE REFERENCES documents(id)  -- kunci anti-ganda saat retry
);
CREATE INDEX upload_items_batch_idx ON upload_items (batch_id, status);

CREATE TABLE document_events (
  id            bigserial PRIMARY KEY,
  document_id   uuid REFERENCES documents(id),
  batch_id      uuid REFERENCES upload_batches(id),
  actor_id      bigint REFERENCES users(id),   -- NULL = sistem
  action        text NOT NULL,   -- uploaded, classified, renamed, moved, stored,
                                 -- metadata_changed, downloaded, trashed, restored
  before_value  jsonb,
  after_value   jsonb,
  ip_address    inet,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_document_idx ON document_events (document_id, created_at);
CREATE INDEX events_time_idx ON document_events (created_at DESC);

CREATE TABLE jobs (
  id         bigserial PRIMARY KEY,
  kind       text NOT NULL,
  payload    jsonb NOT NULL,
  status     text NOT NULL DEFAULT 'queued',
  attempts   int NOT NULL DEFAULT 0,
  locked_at  timestamptz,
  run_after  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX jobs_pick_idx ON jobs (status, run_after);

CREATE TABLE settings (
  key   text PRIMARY KEY,   -- storage, folder_template, filename_template, limits
  value jsonb NOT NULL
);
```

## Catatan relasi

- Satu perusahaan dapat memiliki banyak nomor kolektif; satu nomor kolektif hanya milik satu perusahaan.
- Perusahaan tidak disimpan ulang di `documents`; diambil lewat `collective_id`.
- File fisik tidak pernah disimpan di database.
- Kategori dan tahun tidak di-hardcode. Tahun muncul otomatis dari data.
