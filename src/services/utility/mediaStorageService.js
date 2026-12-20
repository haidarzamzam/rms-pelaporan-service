// UTILITY SERVICE: MediaStorageService
// Menyimpan foto bukti (maks. 2 MB, jpg/png) ke folder uploads dan mencatatnya di image_storage.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pool } = require('../../config/db');
const ApiError = require('../../utils/ApiError');

const ALLOWED_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png' };
const MAX_BYTES = () => Number(process.env.MAX_PHOTO_BYTES || 2 * 1024 * 1024);
const uploadDir = () => path.resolve(process.env.UPLOAD_DIR || 'uploads');

// Cek isi berkas (magic number), bukan hanya ekstensi/mimetype dari klien.
function detectImageType(buffer) {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length > 8 && buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}

async function savePhoto(ownerId, file) {
  if (!file) {
    throw ApiError.badRequest('Foto bukti wajib diunggah', [{ field: 'photo', message: 'Pilih berkas foto' }]);
  }
  if (file.size > MAX_BYTES()) {
    throw new ApiError(413, 'FILE_TOO_LARGE', 'Ukuran foto melebihi 2 MB', {
      errors: [{ field: 'photo', message: 'Maksimal 2 MB' }],
    });
  }
  const realType = detectImageType(file.buffer);
  if (!realType || !ALLOWED_TYPES[realType]) {
    throw ApiError.badRequest('Format foto harus JPG atau PNG', [{ field: 'photo', message: 'Gunakan JPG atau PNG' }]);
  }

  fs.mkdirSync(uploadDir(), { recursive: true });
  const storedName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ALLOWED_TYPES[realType]}`;
  fs.writeFileSync(path.join(uploadDir(), storedName), file.buffer);

  const { rows } = await pool.query(
    `INSERT INTO image_storage (owner_id, original_name, stored_name, mime_type, size_bytes)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, original_name, stored_name, mime_type, size_bytes`,
    [ownerId, file.originalname.slice(0, 200), storedName, realType, file.size]
  );
  const photo = rows[0];
  return { photoId: photo.id, fileName: photo.original_name, sizeBytes: photo.size_bytes, url: `/uploads/${photo.stored_name}` };
}

// Dipakai task service: memastikan foto ada, milik pelapor, dan belum dipakai laporan lain.
async function getUsablePhoto(photoId, ownerId, client = pool) {
  const { rows } = await client.query('SELECT id, owner_id, report_id FROM image_storage WHERE id = $1', [photoId]);
  const photo = rows[0];
  if (!photo || photo.owner_id !== ownerId) return { ok: false, reason: 'Foto tidak ditemukan, unggah ulang foto bukti' };
  if (photo.report_id) return { ok: false, reason: 'Foto sudah dipakai laporan lain, unggah foto baru' };
  return { ok: true, photo };
}

async function attachToReport(photoId, reportId, client = pool) {
  await client.query('UPDATE image_storage SET report_id = $1 WHERE id = $2', [reportId, photoId]);
}

module.exports = { savePhoto, getUsablePhoto, attachToReport, MAX_BYTES };
