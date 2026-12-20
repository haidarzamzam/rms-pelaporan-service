// UTILITY SERVICE: AuthenticationService
// Login, pembuatan token JWT, dan validasi token + role. Dipakai API Gateway (middleware).
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../../config/db');
const ApiError = require('../../utils/ApiError');

const SECRET = () => process.env.JWT_SECRET || 'dev-secret';

async function login(email, password) {
  const errors = [];
  if (!email) errors.push({ field: 'email', message: 'Email wajib diisi' });
  if (!password) errors.push({ field: 'password', message: 'Password wajib diisi' });
  if (errors.length) throw ApiError.badRequest('Data login belum lengkap', errors);

  const { rows } = await pool.query(
    'SELECT id, name, email, password_hash, role, is_active FROM users WHERE email = $1',
    [String(email).trim().toLowerCase()]
  );
  const user = rows[0];
  const valid = user && user.is_active && (await bcrypt.compare(password, user.password_hash));
  if (!valid) throw ApiError.unauthorized('Email atau password salah');

  const token = jwt.sign({ sub: user.id, role: user.role, name: user.name }, SECRET(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });
  return { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}

// Memeriksa token dari header Authorization; mengembalikan { id, role, name }.
function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw ApiError.unauthorized('Token tidak ditemukan, silakan login');
  }
  try {
    const payload = jwt.verify(authHeader.slice(7), SECRET());
    return { id: payload.sub, role: payload.role, name: payload.name };
  } catch {
    throw ApiError.unauthorized('Token tidak valid atau sudah kedaluwarsa');
  }
}

module.exports = { login, verifyToken };
