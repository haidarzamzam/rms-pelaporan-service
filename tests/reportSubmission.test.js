// Pengujian ReportSubmissionService lewat API Gateway (skenario SUKSES dan GAGAL).
// Jalankan: npm test   (database DATABASE_URL_TEST, atau DATABASE_URL bila kosong, akan di-reset!)
require('dotenv').config();
process.env.NODE_ENV = 'test';
if (process.env.DATABASE_URL_TEST) process.env.DATABASE_URL = process.env.DATABASE_URL_TEST; // database khusus tes
process.env.UPLOAD_DIR = process.env.UPLOAD_DIR_TEST || 'uploads-test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');
const { resetDatabase } = require('../db/seed');

const API = '/api/v1';
const results = []; // dipakai untuk tabel "Actual Result" di laporan
let pelaporToken, pelapor2Token, adminToken;

// Membuat PNG valid kecil di memori (tanpa file eksternal).
function makePng() {
  const crc = (buf) => { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (type, data) => { const t = Buffer.from(type); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(4, 0); ihdr.writeUInt32BE(4, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(4 * (1 + 4 * 3));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

async function login(email) {
  const res = await request(app).post(`${API}/auth/login`).send({ email, password: 'password123' });
  return res.body.data.token;
}
async function uploadPhoto(token) {
  const res = await request(app).post(`${API}/media/photos`).set('Authorization', `Bearer ${token}`)
    .attach('photo', makePng(), { filename: 'ac_bocor.png', contentType: 'image/png' });
  return res.body.data.photoId;
}
function record(no, scenario, req, expected, res, note) {
  results.push({ no, scenario, request: req, expectedStatus: expected, actualStatus: res.status, actualMessage: res.body.message, passed: res.status === expected, note });
}
const validBody = (photoId, extra = {}) => ({
  roomId: 4, categoryId: 1, description: 'AC di depan kelas meneteskan air dan tidak dingin', urgency: 'MENGGANGGU', photoId, ...extra,
});

before(async () => {
  await resetDatabase();
  pelaporToken = await login('6026261021@student.its.ac.id');
  pelapor2Token = await login('pelapor2@student.its.ac.id');
  adminToken = await login('sarpras@its.ac.id');
});

after(async () => {
  fs.mkdirSync(path.join(__dirname, '..', 'docs'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'test-results.json'), JSON.stringify(results, null, 2));
  fs.rmSync(path.resolve(process.env.UPLOAD_DIR), { recursive: true, force: true });
  await pool.end();
});

test('TC01 - Mengirim laporan valid', async () => {
  const photoId = await uploadPhoto(pelaporToken);
  const res = await request(app).post(`${API}/report-submissions`).set('Authorization', `Bearer ${pelaporToken}`).send(validBody(photoId));
  record(1, 'Mengirim laporan valid (AC, R. 203)', 'POST /report-submissions', 201, res, `ticketNo ${res.body.data?.ticketNo}, status ${res.body.data?.status}`);
  assert.equal(res.status, 201);
  assert.match(res.body.data.ticketNo, /^RMS-\d{4}-\d{4}$/);
  assert.equal(res.body.data.status, 'DITERIMA');
  const notif = await pool.query("SELECT COUNT(*)::int AS n FROM notifications WHERE type = 'NEW_REPORT'");
  assert.equal(notif.rows[0].n, 1, 'Admin Sarpras menerima notifikasi');
});

test('TC02 - Mengirim laporan tanpa token', async () => {
  const res = await request(app).post(`${API}/report-submissions`).send(validBody(1));
  record(2, 'Mengirim laporan tanpa login (tanpa token)', 'POST /report-submissions', 401, res);
  assert.equal(res.status, 401);
});

test('TC03 - Field wajib kosong', async () => {
  const res = await request(app).post(`${API}/report-submissions`).set('Authorization', `Bearer ${pelaporToken}`)
    .send({ roomId: 4, categoryId: 1 });
  const fields = res.body.errors.map((e) => e.field);
  record(3, 'Deskripsi, urgensi, dan foto tidak diisi', 'POST /report-submissions', 400, res, `field ditandai: ${fields.join(', ')}`);
  assert.equal(res.status, 400);
  assert.deepEqual(fields.sort(), ['description', 'photoId', 'urgency']);
});

test('TC04 - Nilai input tidak valid', async () => {
  const res = await request(app).post(`${API}/report-submissions`).set('Authorization', `Bearer ${pelaporToken}`)
    .send(validBody(1, { description: 'AC rusak', urgency: 'SANGAT_PENTING', roomId: -3 }));
  record(4, 'Deskripsi < 10 karakter, urgensi di luar pilihan, roomId negatif', 'POST /report-submissions', 400, res, res.body.errors.map((e) => e.message).join('; '));
  assert.equal(res.status, 400);
  assert.equal(res.body.errors.length, 3);
});

test('TC05 - Ruangan tidak ada di data master', async () => {
  const photoId = await uploadPhoto(pelaporToken);
  const res = await request(app).post(`${API}/report-submissions`).set('Authorization', `Bearer ${pelaporToken}`).send(validBody(photoId, { roomId: 999 }));
  record(5, 'roomId tidak ada di data master lokasi', 'POST /report-submissions', 400, res, res.body.errors[0]?.message);
  assert.equal(res.status, 400);
  assert.equal(res.body.errors[0].field, 'roomId');
});

test('TC06 - Laporan serupa masih aktif', async () => {
  const photoId = await uploadPhoto(pelapor2Token);
  const res = await request(app).post(`${API}/report-submissions`).set('Authorization', `Bearer ${pelapor2Token}`).send(validBody(photoId));
  record(6, 'Pelapor lain melaporkan AC di R. 203 yang sudah dilaporkan', 'POST /report-submissions', 409, res, `laporan serupa: ${res.body.data?.similarReports?.[0]?.ticketNo}`);
  assert.equal(res.status, 409);
  assert.equal(res.body.errorCode, 'SIMILAR_REPORT_EXISTS');
  assert.equal(res.body.data.similarReports.length, 1);
});

test('TC07 - Tetap kirim laporan serupa (confirmDuplicate)', async () => {
  const photoId = await uploadPhoto(pelapor2Token);
  const res = await request(app).post(`${API}/report-submissions`).set('Authorization', `Bearer ${pelapor2Token}`)
    .send(validBody(photoId, { confirmDuplicate: true }));
  record(7, 'Memilih "Tetap Kirim" (confirmDuplicate = true)', 'POST /report-submissions', 201, res, `flags: ${res.body.data?.flags?.join(', ')}`);
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.data.flags, ['POSSIBLE_DUPLICATE']);
});

test('TC08 - Mengikuti laporan serupa', async () => {
  const res = await request(app).post(`${API}/reports/1/followers`).set('Authorization', `Bearer ${pelapor2Token}`);
  record(8, 'Memilih "Ikuti Laporan Ini" pada laporan RMS-…-0001', 'POST /reports/1/followers', 201, res, res.body.message);
  assert.equal(res.status, 201);
});

test('TC09 - Foto dipakai dua kali', async () => {
  const used = await pool.query('SELECT photo_id FROM issues_report WHERE id = 1');
  const res = await request(app).post(`${API}/report-submissions`).set('Authorization', `Bearer ${pelaporToken}`)
    .send(validBody(used.rows[0].photo_id, { roomId: 7, categoryId: 3 }));
  record(9, 'photoId yang sudah dipakai laporan lain', 'POST /report-submissions', 400, res, res.body.errors[0]?.message);
  assert.equal(res.status, 400);
});

test('TC10 - Unggah foto bukan JPG/PNG', async () => {
  const res = await request(app).post(`${API}/media/photos`).set('Authorization', `Bearer ${pelaporToken}`)
    .attach('photo', Buffer.from('%PDF-1.4 bukan gambar'), { filename: 'foto.jpg', contentType: 'image/jpeg' });
  record(10, 'Unggah berkas PDF yang diberi nama .jpg', 'POST /media/photos', 400, res, res.body.message);
  assert.equal(res.status, 400);
});

test('TC11 - Unggah foto lebih dari 2 MB', async () => {
  const big = Buffer.concat([makePng(), Buffer.alloc(2 * 1024 * 1024 + 10)]);
  const res = await request(app).post(`${API}/media/photos`).set('Authorization', `Bearer ${pelaporToken}`)
    .attach('photo', big, { filename: 'besar.png', contentType: 'image/png' });
  record(11, 'Unggah foto berukuran 2,1 MB', 'POST /media/photos', 413, res, res.body.message);
  assert.equal(res.status, 413);
});

test('TC12 - Role bukan Pelapor', async () => {
  const res = await request(app).post(`${API}/report-submissions`).set('Authorization', `Bearer ${adminToken}`).send(validBody(1));
  record(12, 'Admin Sarpras mencoba membuat laporan', 'POST /report-submissions', 403, res, res.body.message);
  assert.equal(res.status, 403);
});

test('TC13 - Nomor tiket tetap unik saat dikirim bersamaan', async () => {
  const photos = await Promise.all([uploadPhoto(pelaporToken), uploadPhoto(pelaporToken), uploadPhoto(pelaporToken)]);
  const rooms = [1, 2, 3];
  const responses = await Promise.all(photos.map((photoId, i) => request(app).post(`${API}/report-submissions`)
    .set('Authorization', `Bearer ${pelaporToken}`).send(validBody(photoId, { roomId: rooms[i], categoryId: 2 }))));
  const tickets = responses.map((r) => r.body.data.ticketNo);
  record(13, '3 laporan dikirim bersamaan', 'POST /report-submissions ×3', 201, responses[0], `tiket: ${tickets.join(', ')}`);
  responses.forEach((r) => assert.equal(r.status, 201));
  assert.equal(new Set(tickets).size, 3);
});
