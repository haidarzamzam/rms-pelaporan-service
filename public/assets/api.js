// Client-side helper untuk memanggil API Gateway dan membaca format respons yang seragam.
// Setiap respons berbentuk { success, message, data } atau { success:false, message, errorCode, errors }.
const API_BASE = '/api/v1';

const Session = {
  get token() { return localStorage.getItem('rms_token'); },
  get user() { try { return JSON.parse(localStorage.getItem('rms_user')); } catch { return null; } },
  save(token, user) { localStorage.setItem('rms_token', token); localStorage.setItem('rms_user', JSON.stringify(user)); },
  clear() { localStorage.removeItem('rms_token'); localStorage.removeItem('rms_user'); },
};

// Melempar ApiCallError untuk status di luar 2xx sehingga pemanggil cukup memakai try/catch.
class ApiCallError extends Error {
  constructor(status, body) {
    super(body.message || 'Terjadi kesalahan');
    this.status = status;
    this.errorCode = body.errorCode;
    this.errors = body.errors || [];
    this.data = body.data;
  }
}

async function apiCall(method, path, { json, formData } = {}) {
  const headers = {};
  if (Session.token) headers.Authorization = `Bearer ${Session.token}`;
  let body;
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (formData) body = formData; // browser mengisi Content-Type multipart sendiri

  let res;
  try {
    res = await fetch(API_BASE + path, { method, headers, body });
  } catch {
    throw new ApiCallError(0, { message: 'Tidak dapat terhubung ke server. Periksa koneksi Anda.' });
  }
  const payload = await res.json().catch(() => ({ message: 'Respons server tidak dapat dibaca' }));

  if (res.status === 401 && !path.startsWith('/auth/login')) {
    Session.clear();
    window.location.href = '/index.html?expired=1';
  }
  if (!res.ok) throw new ApiCallError(res.status, payload);
  return payload; // { success: true, message, data }
}
