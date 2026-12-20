"""Membuat koleksi Postman (v2.1) untuk pengujian ReportSubmissionService.
Jalankan ulang skrip ini bila skenario berubah:  python3 postman/build_collection.py
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))

def js(lines):
    return [{"listen": "test", "script": {"type": "text/javascript", "exec": lines}}]

def body_json(obj):
    return {"mode": "raw", "raw": json.dumps(obj, indent=2), "options": {"raw": {"language": "json"}}}

def req(name, method, path, *, token="{{token}}", body=None, tests=None, form_file=None, desc=""):
    headers = [{"key": "Content-Type", "value": "application/json"}] if body is not None else []
    r = {"method": method, "header": headers, "url": {"raw": "{{baseUrl}}" + path, "host": ["{{baseUrl}}"], "path": [p for p in path.split("?")[0].split("/") if p]}, "description": desc}
    r["auth"] = {"type": "bearer", "bearer": [{"key": "token", "value": token, "type": "string"}]} if token else {"type": "noauth"}
    if body is not None:
        r["body"] = body_json(body)
    if form_file:
        r["body"] = {"mode": "formdata", "formdata": [{"key": "photo", "type": "file", "src": form_file}]}
    return {"name": name, "request": r, "event": js(tests or [])}

def expect(status, extra=()):
    return [f"pm.test('Status code {status}', () => pm.response.to.have.status({status}));",
            "const body = pm.response.json();",
            f"pm.test('success = {'true' if status < 300 else 'false'}', () => pm.expect(body.success).to.eql({'true' if status < 300 else 'false'}));",
            *extra]

valid = {"roomId": 4, "categoryId": 1, "description": "AC di depan kelas meneteskan air dan tidak dingin", "urgency": "MENGGANGGU", "photoId": "{{photoId}}"}
def vb(**kw):
    d = dict(valid); d.update(kw); return d

items = [
  {"name": "0. Persiapan", "item": [
    req("Login Pelapor (Haidar)", "POST", "/auth/login", token=None, body={"email": "6026261021@student.its.ac.id", "password": "password123"},
        tests=expect(200, ["pm.collectionVariables.set('token', body.data.token);"])),
    req("Login gagal (password salah)", "POST", "/auth/login", token=None, body={"email": "6026261021@student.its.ac.id", "password": "salah"},
        tests=expect(401)),
    req("Login Pelapor 2 (Nurul)", "POST", "/auth/login", token=None, body={"email": "pelapor2@student.its.ac.id", "password": "password123"},
        tests=expect(200, ["pm.collectionVariables.set('token2', body.data.token);"])),
    req("Login Admin Sarpras", "POST", "/auth/login", token=None, body={"email": "sarpras@its.ac.id", "password": "password123"},
        tests=expect(200, ["pm.collectionVariables.set('adminToken', body.data.token);"])),
    req("Daftar gedung", "GET", "/locations/buildings", tests=expect(200)),
    req("Daftar ruangan Gedung SI", "GET", "/locations/buildings/SI/rooms", tests=expect(200)),
    req("Daftar kategori", "GET", "/issue-categories", tests=expect(200)),
    req("Unggah foto bukti (Pelapor)", "POST", "/media/photos", form_file="postman/fixtures/ac_bocor.png",
        tests=expect(201, ["pm.collectionVariables.set('photoId', body.data.photoId);"])),
    req("Unggah foto bukti (Pelapor 2)", "POST", "/media/photos", token="{{token2}}", form_file="postman/fixtures/ac_bocor.png",
        tests=expect(201, ["pm.collectionVariables.set('photoId2', body.data.photoId);"])),
  ]},
  {"name": "1. Test case ReportSubmissionService", "item": [
    req("TC01 Kirim laporan valid", "POST", "/report-submissions", body=valid,
        tests=expect(201, ["pm.test('Nomor tiket berformat RMS-YYMM-NNNN', () => pm.expect(body.data.ticketNo).to.match(/^RMS-\\d{4}-\\d{4}$/));",
                           "pm.test('Status awal DITERIMA', () => pm.expect(body.data.status).to.eql('DITERIMA'));",
                           "pm.collectionVariables.set('reportId', body.data.reportId);"])),
    req("TC02 Tanpa token", "POST", "/report-submissions", token=None, body=valid, tests=expect(401)),
    req("TC03 Field wajib kosong", "POST", "/report-submissions", body={"roomId": 4, "categoryId": 1},
        tests=expect(400, ["pm.test('3 field ditandai', () => pm.expect(body.errors.map(e => e.field)).to.have.members(['description','urgency','photoId']));"])),
    req("TC04 Nilai input tidak valid", "POST", "/report-submissions", body=vb(description="AC rusak", urgency="SANGAT_PENTING", roomId=-3),
        tests=expect(400, ["pm.test('3 error validasi', () => pm.expect(body.errors).to.have.length(3));"])),
    req("TC05 Ruangan tidak ada di master", "POST", "/report-submissions", body=vb(roomId=999),
        tests=expect(400, ["pm.test('Error pada roomId', () => pm.expect(body.errors[0].field).to.eql('roomId'));"])),
    req("TC06 Laporan serupa masih aktif", "POST", "/report-submissions", token="{{token2}}", body=vb(photoId="{{photoId2}}"),
        tests=expect(409, ["pm.test('errorCode SIMILAR_REPORT_EXISTS', () => pm.expect(body.errorCode).to.eql('SIMILAR_REPORT_EXISTS'));",
                           "pm.test('Daftar laporan serupa dikirim', () => pm.expect(body.data.similarReports).to.have.length.above(0));"])),
    req("TC07 Tetap kirim (confirmDuplicate)", "POST", "/report-submissions", token="{{token2}}", body=vb(photoId="{{photoId2}}", confirmDuplicate=True),
        tests=expect(201, ["pm.test('Diberi penanda POSSIBLE_DUPLICATE', () => pm.expect(body.data.flags).to.include('POSSIBLE_DUPLICATE'));"])),
    req("TC08 Ikuti laporan serupa", "POST", "/reports/{{reportId}}/followers", token="{{token2}}", tests=expect(201)),
    req("TC09 Foto sudah dipakai", "POST", "/report-submissions", body=vb(roomId=7, categoryId=3),
        tests=expect(400, ["pm.test('Error pada photoId', () => pm.expect(body.errors[0].field).to.eql('photoId'));"])),
    req("TC10 Unggah berkas bukan JPG/PNG", "POST", "/media/photos", form_file="postman/fixtures/bukan-gambar.pdf", tests=expect(400)),
    req("TC11 Unggah foto > 2 MB", "POST", "/media/photos", form_file="postman/fixtures/foto-2_1MB.png", tests=expect(413)),
    req("TC12 Role bukan Pelapor", "POST", "/report-submissions", token="{{adminToken}}", body=valid, tests=expect(403)),
  ]},
  {"name": "2. Cek hasil", "item": [
    req("Riwayat laporan Pelapor", "GET", "/reports", tests=expect(200)),
    req("Detail laporan TC01", "GET", "/reports/{{reportId}}", tests=expect(200)),
    req("Notifikasi Admin Sarpras", "GET", "/notifications", token="{{adminToken}}", tests=expect(200)),
  ]},
]

collection = {
  "info": {"name": "RMS - Modul Pelaporan (ReportSubmissionService)",
           "description": "Jalankan berurutan (Run collection) setelah `npm run db:reset`. Variabel token/photoId terisi otomatis.",
           "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},
  "variable": [{"key": k, "value": v} for k, v in [("baseUrl", "http://localhost:3000/api/v1"), ("token", ""), ("token2", ""), ("adminToken", ""), ("photoId", ""), ("photoId2", ""), ("reportId", "")]],
  "item": items,
}
with open(os.path.join(HERE, "RMS-Pelaporan.postman_collection.json"), "w") as f:
    json.dump(collection, f, indent=2)
print("ok")
