// Penanganan error terpusat: semua error diubah menjadi respons JSON berformat sama.
const multer = require('multer');
const ApiError = require('../../utils/ApiError');
const { fail } = require('../../utils/response');

function notFoundRoute(req, res) {
  return fail(res, 404, 'ROUTE_NOT_FOUND', `Endpoint ${req.method} ${req.originalUrl} tidak tersedia`);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return fail(res, err.status, err.errorCode, err.message, err.errors, err.data);
  }
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    return fail(res, 413, 'FILE_TOO_LARGE', 'Ukuran foto melebihi 2 MB', [{ field: 'photo', message: 'Maksimal 2 MB' }]);
  }
  if (err.type === 'entity.parse.failed') {
    return fail(res, 400, 'INVALID_JSON', 'Body request bukan JSON yang valid');
  }
  // Error tak terduga (mis. database mati): detail hanya dicatat di server, tidak dikirim ke klien.
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  return fail(res, 500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server, silakan coba lagi');
}

module.exports = { errorHandler, notFoundRoute };
