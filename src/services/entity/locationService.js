// ENTITY SERVICE: LocationService (milik Modul Administrator, dipakai ulang Modul Pelaporan)
const { pool } = require('../../config/db');

async function listBuildings() {
  const { rows } = await pool.query(
    `SELECT building_code AS code, building_name AS name, COUNT(*)::int AS "roomCount"
       FROM locations WHERE is_active GROUP BY building_code, building_name ORDER BY building_name`
  );
  return rows;
}

async function listRooms(buildingCode) {
  const { rows } = await pool.query(
    `SELECT id AS "roomId", floor, room_name AS "roomName"
       FROM locations WHERE building_code = $1 AND is_active ORDER BY floor, room_name`,
    [buildingCode]
  );
  return rows;
}

async function getRoom(roomId, client = pool) {
  const { rows } = await client.query(
    `SELECT id AS "roomId", building_code AS "buildingCode", building_name AS "buildingName",
            floor, room_name AS "roomName"
       FROM locations WHERE id = $1 AND is_active`,
    [roomId]
  );
  return rows[0] || null;
}

module.exports = { listBuildings, listRooms, getRoom };
