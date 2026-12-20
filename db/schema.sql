-- =====================================================================
-- Repair Management System - Modul Pelaporan (PostgreSQL)
-- Nama tabel mengikuti data store di DFD/CRUD matrix Final Project PPS
-- =====================================================================

DROP TABLE IF EXISTS notifications, report_flags, report_followers, issues_report,
  image_storage, issues_category, locations, users CASCADE;
DROP SEQUENCE IF EXISTS ticket_seq;
DROP TYPE IF EXISTS user_role, report_status, urgency_level, report_flag_type CASCADE;

CREATE TYPE user_role        AS ENUM ('PELAPOR', 'ADMIN_SARPRAS', 'TEKNISI', 'PIMPINAN', 'ADMINISTRATOR');
CREATE TYPE report_status    AS ENUM ('DITERIMA', 'DIVERIFIKASI', 'DITUGASKAN', 'DIKERJAKAN', 'SELESAI');
CREATE TYPE urgency_level    AS ENUM ('MENGGANGGU', 'TIDAK_MENGGANGGU');
CREATE TYPE report_flag_type AS ENUM ('POSSIBLE_DUPLICATE', 'NEEDS_REWORK');

-- users (dikelola Modul Administrator; dipakai AuthenticationService)
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role          user_role    NOT NULL,
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- locations: satu baris = satu ruangan (gedung > lantai > ruangan)
CREATE TABLE locations (
  id            SERIAL PRIMARY KEY,
  building_code VARCHAR(10)  NOT NULL,
  building_name VARCHAR(100) NOT NULL,
  floor         SMALLINT     NOT NULL,
  room_name     VARCHAR(100) NOT NULL,
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  UNIQUE (building_code, floor, room_name)
);

-- issues_category: kategori kerusakan
CREATE TABLE issues_category (
  id        SERIAL PRIMARY KEY,
  code      VARCHAR(20)  NOT NULL UNIQUE,
  name      VARCHAR(60)  NOT NULL,
  is_active BOOLEAN      NOT NULL DEFAULT TRUE
);

-- image_storage: foto bukti (MediaStorageService)
CREATE TABLE image_storage (
  id            SERIAL PRIMARY KEY,
  owner_id      INT          NOT NULL REFERENCES users(id),
  original_name VARCHAR(200) NOT NULL,
  stored_name   VARCHAR(200) NOT NULL UNIQUE,
  mime_type     VARCHAR(40)  NOT NULL,
  size_bytes    INT          NOT NULL,
  report_id     INT,                       -- terisi saat foto dipakai laporan
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- issues_report: laporan kerusakan (ReportService)
CREATE TABLE issues_report (
  id           SERIAL PRIMARY KEY,
  ticket_no    VARCHAR(20)   NOT NULL UNIQUE,
  reporter_id  INT           NOT NULL REFERENCES users(id),
  location_id  INT           NOT NULL REFERENCES locations(id),
  category_id  INT           NOT NULL REFERENCES issues_category(id),
  description  VARCHAR(500)  NOT NULL,
  urgency      urgency_level NOT NULL,
  photo_id     INT           NOT NULL REFERENCES image_storage(id),
  status       report_status NOT NULL DEFAULT 'DITERIMA',
  rating_score SMALLINT CHECK (rating_score BETWEEN 1 AND 5),
  rating_feedback VARCHAR(500),
  rated_at     TIMESTAMPTZ,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
ALTER TABLE image_storage ADD CONSTRAINT fk_image_report
  FOREIGN KEY (report_id) REFERENCES issues_report(id) ON DELETE SET NULL;
CREATE INDEX idx_report_similar ON issues_report (location_id, category_id, status);
CREATE INDEX idx_report_reporter ON issues_report (reporter_id, created_at DESC);

-- report_followers: pelapor yang memilih "Ikuti Laporan Ini"
CREATE TABLE report_followers (
  report_id  INT NOT NULL REFERENCES issues_report(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (report_id, user_id)
);

-- report_flags: penanda Kemungkinan Duplikat / Perlu Pengerjaan Ulang
CREATE TABLE report_flags (
  id         SERIAL PRIMARY KEY,
  report_id  INT NOT NULL REFERENCES issues_report(id) ON DELETE CASCADE,
  flag       report_flag_type NOT NULL,
  note       VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (report_id, flag)
);

-- notifications (NotificationService)
CREATE TABLE notifications (
  id             SERIAL PRIMARY KEY,
  recipient_id   INT          NOT NULL REFERENCES users(id),
  type           VARCHAR(40)  NOT NULL,
  report_id      INT          REFERENCES issues_report(id) ON DELETE CASCADE,
  message        VARCHAR(300) NOT NULL,
  is_read        BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- penomoran tiket (TicketNumberService)
CREATE SEQUENCE ticket_seq START 1;
