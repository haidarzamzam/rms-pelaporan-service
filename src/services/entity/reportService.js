// ENTITY SERVICE: ReportService
// Operasi data laporan (issues_report): cari laporan serupa, buat, riwayat, detail, ikuti, penanda.
const { pool } = require('../../config/db');
const ApiError = require('../../utils/ApiError');

const ACTIVE_STATUSES = ['DITERIMA', 'DIVERIFIKASI', 'DITUGASKAN', 'DIKERJAKAN'];

const REPORT_SELECT = `
  SELECT r.id AS "reportId", r.ticket_no AS "ticketNo", r.status, r.urgency, r.description,
         r.created_at AS "createdAt", r.updated_at AS "updatedAt",
         l.id AS "roomId", l.building_name AS "buildingName", l.floor, l.room_name AS "roomName",
         c.id AS "categoryId", c.name AS "categoryName",
         '/uploads/' || i.stored_name AS "photoUrl", r.reporter_id AS "reporterId",
         COALESCE((SELECT json_agg(f.flag) FROM report_flags f WHERE f.report_id = r.id), '[]') AS flags
    FROM issues_report r
    JOIN locations l ON l.id = r.location_id
    JOIN issues_category c ON c.id = r.category_id
    JOIN image_storage i ON i.id = r.photo_id`;

// Laporan yang belum Selesai dengan ruangan dan kategori yang sama.
async function findSimilarActive(roomId, categoryId, client = pool) {
  const { rows } = await client.query(
    `SELECT r.id AS "reportId", r.ticket_no AS "ticketNo", r.status, r.created_at AS "createdAt",
            l.building_name AS "buildingName", l.floor, l.room_name AS "roomName", c.name AS "categoryName",
            (SELECT COUNT(*)::int FROM report_followers rf WHERE rf.report_id = r.id) AS "followerCount"
       FROM issues_report r
       JOIN locations l ON l.id = r.location_id
       JOIN issues_category c ON c.id = r.category_id
      WHERE r.location_id = $1 AND r.category_id = $2 AND r.status = ANY($3::report_status[])
      ORDER BY r.created_at DESC`,
    [roomId, categoryId, ACTIVE_STATUSES]
  );
  return rows;
}

async function create(data, client = pool) {
  const { rows } = await client.query(
    `INSERT INTO issues_report (ticket_no, reporter_id, location_id, category_id, description, urgency, photo_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id AS "reportId", ticket_no AS "ticketNo", status, created_at AS "createdAt"`,
    [data.ticketNo, data.reporterId, data.roomId, data.categoryId, data.description, data.urgency, data.photoId]
  );
  return rows[0];
}

async function addFlag(reportId, flag, note = null, client = pool) {
  await client.query(
    'INSERT INTO report_flags (report_id, flag, note) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
    [reportId, flag, note]
  );
}

async function listByReporter(reporterId, { status, dateFrom, dateTo } = {}) {
  const where = ['r.reporter_id = $1'];
  const params = [reporterId];
  if (status) { params.push(status); where.push(`r.status = $${params.length}`); }
  if (dateFrom) { params.push(dateFrom); where.push(`r.created_at >= $${params.length}::date`); }
  if (dateTo) { params.push(dateTo); where.push(`r.created_at < ($${params.length}::date + 1)`); }
  const { rows } = await pool.query(`${REPORT_SELECT} WHERE ${where.join(' AND ')} ORDER BY r.created_at DESC`, params);
  return rows;
}

async function getDetailForReporter(reportId, reporterId) {
  const { rows } = await pool.query(`${REPORT_SELECT} WHERE r.id = $1`, [reportId]);
  const report = rows[0];
  // Laporan milik orang lain diperlakukan sama seperti tidak ada (FR-01.2).
  if (!report || report.reporterId !== reporterId) throw ApiError.notFound('Laporan tidak ditemukan');
  return report;
}

async function follow(reportId, userId) {
  const { rows } = await pool.query(
    'SELECT id, ticket_no AS "ticketNo", status, reporter_id FROM issues_report WHERE id = $1',
    [reportId]
  );
  const report = rows[0];
  if (!report || !ACTIVE_STATUSES.includes(report.status)) throw ApiError.notFound('Laporan aktif tidak ditemukan');
  if (report.reporter_id === userId) {
    throw new ApiError(409, 'ALREADY_OWNER', 'Anda adalah pembuat laporan ini');
  }
  const ins = await pool.query(
    'INSERT INTO report_followers (report_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING report_id',
    [reportId, userId]
  );
  if (!ins.rowCount) throw new ApiError(409, 'ALREADY_FOLLOWING', 'Anda sudah mengikuti laporan ini');
  return { reportId: report.id, ticketNo: report.ticketNo, status: report.status };
}

module.exports = { findSimilarActive, create, addFlag, listByReporter, getDetailForReporter, follow, ACTIVE_STATUSES };
