// UTILITY SERVICE: TicketNumberService
// Membuat nomor tiket unik berformat RMS-YYMM-NNNN dari sequence PostgreSQL.
// Sequence bersifat atomik, sehingga dua laporan yang dikirim bersamaan tidak mendapat nomor yang sama.
const { pool } = require('../../config/db');

async function generate(client = pool, now = new Date()) {
  const { rows } = await client.query("SELECT nextval('ticket_seq') AS n");
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `RMS-${yy}${mm}-${String(rows[0].n).padStart(4, '0')}`;
}

module.exports = { generate };
