// TASK SERVICE: ReportSubmissionService
// Mengorkestrasi proses "Buat Laporan" (FR-01.1 + FR-02.1) dengan memanggil service di bawahnya.
// Nomor langkah [1]..[8] sama dengan flowchart orkestrasi di laporan (soal 2e).
const { withTransaction } = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const locationService = require('../entity/locationService');
const issueCategoryService = require('../entity/issueCategoryService');
const reportService = require('../entity/reportService');
const mediaStorageService = require('../utility/mediaStorageService');
const ticketNumberService = require('../utility/ticketNumberService');
const notificationService = require('../utility/notificationService');

const URGENCIES = ['MENGGANGGU', 'TIDAK_MENGGANGGU'];

// [1] Validasi input: field wajib, tipe data, panjang, dan nilai yang diizinkan.
function validateInput(body) {
  const errors = [];
  const isPositiveInt = (v) => Number.isInteger(Number(v)) && Number(v) > 0;

  if (body.roomId === undefined || body.roomId === '') errors.push({ field: 'roomId', message: 'Ruangan wajib dipilih' });
  else if (!isPositiveInt(body.roomId)) errors.push({ field: 'roomId', message: 'roomId harus bilangan bulat positif' });

  if (body.categoryId === undefined || body.categoryId === '') errors.push({ field: 'categoryId', message: 'Kategori wajib dipilih' });
  else if (!isPositiveInt(body.categoryId)) errors.push({ field: 'categoryId', message: 'categoryId harus bilangan bulat positif' });

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!description) errors.push({ field: 'description', message: 'Deskripsi wajib diisi' });
  else if (description.length < 10) errors.push({ field: 'description', message: 'Deskripsi minimal 10 karakter' });
  else if (description.length > 500) errors.push({ field: 'description', message: 'Deskripsi maksimal 500 karakter' });

  if (!body.urgency) errors.push({ field: 'urgency', message: 'Tingkat urgensi wajib dipilih' });
  else if (!URGENCIES.includes(body.urgency)) errors.push({ field: 'urgency', message: `Urgensi harus ${URGENCIES.join(' atau ')}` });

  if (body.photoId === undefined || body.photoId === '') errors.push({ field: 'photoId', message: 'Foto bukti wajib diunggah' });
  else if (!isPositiveInt(body.photoId)) errors.push({ field: 'photoId', message: 'photoId harus bilangan bulat positif' });

  if (errors.length) throw ApiError.badRequest('Data laporan belum lengkap atau tidak valid', errors);

  return {
    roomId: Number(body.roomId),
    categoryId: Number(body.categoryId),
    description,
    urgency: body.urgency,
    photoId: Number(body.photoId),
    confirmDuplicate: body.confirmDuplicate === true || body.confirmDuplicate === 'true',
  };
}

async function submitReport(user, body) {
  const input = validateInput(body); // [1]

  // [2] LocationService + IssueCategoryService: referensi master data harus ada.
  const [room, category] = await Promise.all([
    locationService.getRoom(input.roomId),
    issueCategoryService.getById(input.categoryId),
  ]);
  const refErrors = [];
  if (!room) refErrors.push({ field: 'roomId', message: 'Ruangan tidak ditemukan di data master' });
  if (!category) refErrors.push({ field: 'categoryId', message: 'Kategori tidak ditemukan di data master' });
  if (refErrors.length) throw ApiError.badRequest('Lokasi atau kategori tidak valid', refErrors);

  // [3] MediaStorageService: foto harus milik pelapor dan belum dipakai laporan lain.
  const photoCheck = await mediaStorageService.getUsablePhoto(input.photoId, user.id);
  if (!photoCheck.ok) throw ApiError.badRequest('Foto bukti tidak valid', [{ field: 'photoId', message: photoCheck.reason }]);

  // [4] ReportService: cek laporan aktif serupa (ruangan + kategori sama).
  const similar = await reportService.findSimilarActive(input.roomId, input.categoryId);
  if (similar.length && !input.confirmDuplicate) {
    throw new ApiError(409, 'SIMILAR_REPORT_EXISTS', 'Kerusakan serupa sudah dilaporkan', {
      data: { similarReports: similar, hint: 'Ikuti laporan yang ada, atau kirim ulang dengan confirmDuplicate=true' },
    });
  }

  // [5]-[7] Satu transaksi: nomor tiket, simpan laporan, tautkan foto, penanda duplikat, notifikasi.
  const report = await withTransaction(async (tx) => {
    const ticketNo = await ticketNumberService.generate(tx); // [5] TicketNumberService
    const saved = await reportService.create({ ...input, ticketNo, reporterId: user.id }, tx); // [6] ReportService
    await mediaStorageService.attachToReport(input.photoId, saved.reportId, tx);
    if (similar.length) {
      await reportService.addFlag(saved.reportId, 'POSSIBLE_DUPLICATE', `Serupa dengan ${similar[0].ticketNo}`, tx);
    }
    await notificationService.send( // [7] NotificationService
      {
        role: 'ADMIN_SARPRAS',
        type: 'NEW_REPORT',
        reportId: saved.reportId,
        message: `Laporan baru ${ticketNo}: ${category.name} di ${room.buildingName} Lt ${room.floor} ${room.roomName}`,
      },
      tx
    );
    return saved;
  });

  // [8] Tanda terima untuk klien.
  return {
    reportId: report.reportId,
    ticketNo: report.ticketNo,
    status: report.status,
    createdAt: report.createdAt,
    location: `${room.buildingName}, Lantai ${room.floor}, ${room.roomName}`,
    category: category.name,
    urgency: input.urgency,
    flags: similar.length ? ['POSSIBLE_DUPLICATE'] : [],
  };
}

module.exports = { submitReport, validateInput };
