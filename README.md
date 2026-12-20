# RMS · Modul Pelaporan — ReportSubmissionService

Implementasi Node.js untuk **Modul Pelaporan** pada Repair Management System Departemen Sistem Informasi ITS
(Final Project mata kuliah Pengembangan dan Penerapan Sistem).

**Penanggung jawab modul:** Muhammad Haidar Zamzam Rijaldi · NRP 6026261021.

Service yang diimplementasikan penuh adalah **ReportSubmissionService**, sebuah *task service* yang mengorkestrasi
proses "Buat Laporan" (FR-01.1 dan FR-02.1). Service ini memanggil LocationService, IssueCategoryService,
MediaStorageService, ReportService, TicketNumberService, dan NotificationService.

## Teknologi
- Node.js 18+ dan Express 5
- PostgreSQL 14+ (driver `pg`)
- `multer` untuk unggah foto, `jsonwebtoken` dan `bcryptjs` untuk autentikasi
- Client web berupa HTML, CSS, dan JavaScript (`fetch`), dilayani dari folder `public/`
- Pengujian: `node:test` + `supertest`, koleksi request untuk Insomnia, dan Newman

## Menjalankan
```bash
# 1. Buat database
createdb rms_pelaporan
createdb rms_pelaporan_test        # opsional, untuk npm test

# 2. Konfigurasi
cp .env.example .env               # sesuaikan DATABASE_URL dan JWT_SECRET

# 3. Instal dan isi data awal
npm install
npm run db:reset                   # membuat tabel + data demo

# 4. Jalankan
npm start                          # http://localhost:3000
```
Akun demo (password `password123`):

| Email | Role |
| --- | --- |
| `6026261021@student.its.ac.id` | Pelapor |
| `pelapor2@student.its.ac.id` | Pelapor |
| `sarpras@its.ac.id` | Admin Sarpras |

## Struktur folder (mengikuti lapisan SOA)
```
src/
  gateway/                 API Gateway: routes /api/v1, autentikasi, error handler
  services/
    task/                  ReportSubmissionService (orkestrasi)
    entity/                ReportService, LocationService, IssueCategoryService
    utility/               AuthenticationService, MediaStorageService,
                           TicketNumberService, NotificationService
  config/db.js             pool PostgreSQL + helper transaksi
  utils/                   ApiError dan format respons
db/                        schema.sql + seed.js
public/                    client web (login, buat laporan, riwayat)
tests/                     13 test case otomatis
postman/                   koleksi request (Insomnia/Newman) + berkas uji
```

## Endpoint utama
| Method | Endpoint | Keterangan |
| --- | --- | --- |
| POST | `/api/v1/auth/login` | Login, mengembalikan token JWT |
| GET | `/api/v1/locations/buildings` | Daftar gedung |
| GET | `/api/v1/locations/buildings/:buildingCode/rooms` | Lantai dan ruangan |
| GET | `/api/v1/issue-categories` | Kategori kerusakan |
| POST | `/api/v1/media/photos` | Unggah foto bukti (multipart, field `photo`) |
| **POST** | **`/api/v1/report-submissions`** | **Kirim laporan (task service)** |
| GET | `/api/v1/reports` | Riwayat laporan Pelapor |
| GET | `/api/v1/reports/:reportId` | Detail laporan |
| POST | `/api/v1/reports/:reportId/followers` | Ikuti laporan serupa |
| GET | `/api/v1/notifications` | Notifikasi user yang login |

Format respons:
```json
{ "success": true,  "message": "Laporan berhasil dikirim", "data": { "ticketNo": "RMS-2612-0001" } }
{ "success": false, "message": "Data laporan belum lengkap atau tidak valid",
  "errorCode": "VALIDATION_ERROR", "errors": [{ "field": "description", "message": "Deskripsi wajib diisi" }] }
```

## Pengujian
```bash
npm test                                          # 13 test case otomatis (database tes di-reset)
```

**Insomnia (pengujian manual):**
1. `npm run db:reset`, lalu `npm start`.
2. Insomnia → **Create → Import** → pilih `postman/RMS-Pelaporan.postman_collection.json`
   (format Postman v2.1, didukung Insomnia).
3. Di Environment, isi `baseUrl` = `http://localhost:3000/api/v1`.
4. Kirim **Login Pelapor**, salin `data.token` ke variabel `token`; kirim **Unggah foto**
   (Multipart, field `photo` = `postman/fixtures/ac_bocor.png`), salin `data.photoId` ke `photoId`.
5. Kirim request TC01–TC12 berurutan dan cocokkan status code dengan tabel test case di laporan.

**Newman (pengujian otomatis seluruh koleksi):**
```bash
npm run db:reset && npm start                     # lalu, di terminal lain:
npx newman run postman/RMS-Pelaporan.postman_collection.json
```
