// API GATEWAY: satu pintu masuk /api/v1.
// Tugasnya hanya: autentikasi, mengambil parameter dari request, memanggil service, dan
// mengirim respons. Logika bisnis ada di service (task/entity/utility).
const express = require('express');
const multer = require('multer');
const { authenticate, requireRole } = require('./middleware/auth');
const { ok, created } = require('../utils/response');
const ApiError = require('../utils/ApiError');

const authService = require('../services/utility/authService');
const mediaStorageService = require('../services/utility/mediaStorageService');
const ticketNumberService = require('../services/utility/ticketNumberService');
const notificationService = require('../services/utility/notificationService');
const locationService = require('../services/entity/locationService');
const issueCategoryService = require('../services/entity/issueCategoryService');
const reportService = require('../services/entity/reportService');
const reportSubmissionService = require('../services/task/reportSubmissionService');

const router = express.Router();
// Batas multer sedikit di atas 2 MB; pengecekan pasti dilakukan MediaStorageService.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: mediaStorageService.MAX_BYTES() + 1 } });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const toId = (value, name) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw ApiError.badRequest(`${name} tidak valid`, [{ field: name, message: 'Harus bilangan bulat positif' }]);
  return n;
};

// ---------- AuthenticationService ----------
router.post('/auth/login', wrap(async (req, res) => {
  const result = await authService.login(req.body.email, req.body.password); // parameter dari body JSON
  ok(res, result, 'Login berhasil');
}));
router.get('/auth/me', authenticate, (req, res) => ok(res, req.user));

// Semua endpoint di bawah ini wajib token
router.use(authenticate);

// ---------- LocationService & IssueCategoryService ----------
router.get('/locations/buildings', wrap(async (_req, res) => ok(res, await locationService.listBuildings())));
router.get('/locations/buildings/:buildingCode/rooms', wrap(async (req, res) => {
  const rooms = await locationService.listRooms(req.params.buildingCode); // parameter dari path
  if (!rooms.length) throw ApiError.notFound('Gedung tidak ditemukan');
  ok(res, rooms);
}));
router.get('/locations/rooms/:roomId', wrap(async (req, res) => {
  const room = await locationService.getRoom(toId(req.params.roomId, 'roomId'));
  if (!room) throw ApiError.notFound('Ruangan tidak ditemukan');
  ok(res, room);
}));
router.get('/issue-categories', wrap(async (_req, res) => ok(res, await issueCategoryService.list())));

// ---------- MediaStorageService ----------
router.post('/media/photos', requireRole('PELAPOR'), upload.single('photo'), wrap(async (req, res) => {
  const photo = await mediaStorageService.savePhoto(req.user.id, req.file); // parameter dari multipart/form-data
  created(res, photo, 'Foto berhasil diunggah');
}));

// ---------- ReportSubmissionService (task) ----------
router.post('/report-submissions', requireRole('PELAPOR'), wrap(async (req, res) => {
  const receipt = await reportSubmissionService.submitReport(req.user, req.body); // reporterId dari token, bukan body
  created(res, receipt, 'Laporan berhasil dikirim');
}));

// ---------- ReportService (entity) ----------
router.get('/reports', requireRole('PELAPOR'), wrap(async (req, res) => {
  const { status, dateFrom, dateTo } = req.query; // parameter dari query string
  ok(res, await reportService.listByReporter(req.user.id, { status, dateFrom, dateTo }));
}));
router.get('/reports/similar', wrap(async (req, res) => {
  ok(res, await reportService.findSimilarActive(toId(req.query.roomId, 'roomId'), toId(req.query.categoryId, 'categoryId')));
}));
router.get('/reports/:reportId', requireRole('PELAPOR'), wrap(async (req, res) => {
  ok(res, await reportService.getDetailForReporter(toId(req.params.reportId, 'reportId'), req.user.id));
}));
router.post('/reports/:reportId/followers', requireRole('PELAPOR'), wrap(async (req, res) => {
  const result = await reportService.follow(toId(req.params.reportId, 'reportId'), req.user.id);
  created(res, result, `Anda mengikuti laporan ${result.ticketNo}`);
}));

// ---------- TicketNumberService & NotificationService ----------
router.post('/ticket-numbers', requireRole('ADMIN_SARPRAS', 'ADMINISTRATOR'), wrap(async (_req, res) => {
  created(res, { ticketNo: await ticketNumberService.generate() });
}));
router.get('/notifications', wrap(async (req, res) => ok(res, await notificationService.listForUser(req.user.id))));

module.exports = router;
