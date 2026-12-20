// ENTITY SERVICE: IssueCategoryService (milik Modul Administrator, dipakai ulang Modul Pelaporan)
const { pool } = require('../../config/db');

async function list() {
  const { rows } = await pool.query(
    'SELECT id AS "categoryId", code, name FROM issues_category WHERE is_active ORDER BY name'
  );
  return rows;
}

async function getById(categoryId, client = pool) {
  const { rows } = await client.query(
    'SELECT id AS "categoryId", code, name FROM issues_category WHERE id = $1 AND is_active',
    [categoryId]
  );
  return rows[0] || null;
}

module.exports = { list, getById };
