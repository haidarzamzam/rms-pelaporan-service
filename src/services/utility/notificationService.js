// UTILITY SERVICE: NotificationService
// Mencatat notifikasi in-app untuk user tertentu atau semua user dengan role tertentu.
const { pool } = require('../../config/db');

async function send({ recipientIds = [], role = null, type, reportId = null, message }, client = pool) {
  let ids = recipientIds;
  if (role) {
    const { rows } = await client.query('SELECT id FROM users WHERE role = $1 AND is_active', [role]);
    ids = ids.concat(rows.map((r) => r.id));
  }
  for (const id of new Set(ids)) {
    await client.query(
      'INSERT INTO notifications (recipient_id, type, report_id, message) VALUES ($1, $2, $3, $4)',
      [id, type, reportId, message]
    );
  }
  return { sent: new Set(ids).size };
}

async function listForUser(userId) {
  const { rows } = await pool.query(
    `SELECT id, type, report_id AS "reportId", message, is_read AS "isRead", created_at AS "createdAt"
       FROM notifications WHERE recipient_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [userId]
  );
  return rows;
}

module.exports = { send, listForUser };
