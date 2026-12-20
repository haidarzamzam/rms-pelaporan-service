// Menjalankan schema.sql lalu mengisi data awal (users, lokasi, kategori).
// Pemakaian: npm run db:reset
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/db');

async function resetDatabase() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schema);

  const hash = await bcrypt.hash('password123', 10);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES
      ('Haidar Zamzam',       '6026261021@student.its.ac.id', $1, 'PELAPOR'),
      ('Nurul Fadilah',       'pelapor2@student.its.ac.id',   $1, 'PELAPOR'),
      ('Admin Sarpras SI',    'sarpras@its.ac.id',            $1, 'ADMIN_SARPRAS'),
      ('Budi Santoso',        'teknisi@its.ac.id',            $1, 'TEKNISI')`,
    [hash]
  );

  await pool.query(
    `INSERT INTO locations (building_code, building_name, floor, room_name) VALUES
      ('SI', 'Gedung Sistem Informasi', 1, 'Lobi'),
      ('SI', 'Gedung Sistem Informasi', 1, 'Lab RPL'),
      ('SI', 'Gedung Sistem Informasi', 1, 'R. Dosen'),
      ('SI', 'Gedung Sistem Informasi', 2, 'R. 203 Kelas'),
      ('SI', 'Gedung Sistem Informasi', 2, 'R. 210 Kelas'),
      ('SI', 'Gedung Sistem Informasi', 3, 'R. 305 Kelas'),
      ('SI', 'Gedung Sistem Informasi', 3, 'Toilet Pria'),
      ('TW', 'Gedung Tower 2',          1, 'Ruang Sidang')`
  );

  await pool.query(
    `INSERT INTO issues_category (code, name) VALUES
      ('AC', 'AC'), ('LISTRIK', 'Listrik'), ('SANITASI', 'Sanitasi'),
      ('FURNITURE', 'Furniture'), ('JARINGAN', 'Jaringan')`
  );
}

module.exports = { resetDatabase };

if (require.main === module) {
  resetDatabase()
    .then(() => {
      console.log('Database siap. Akun demo: 6026261021@student.its.ac.id / password123');
      return pool.end();
    })
    .catch((err) => {
      console.error('Gagal menyiapkan database:', err.message);
      process.exit(1);
    });
}
