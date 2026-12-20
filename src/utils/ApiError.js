// Error terkontrol yang membawa HTTP status code, kode error, dan detail per field.
class ApiError extends Error {
  constructor(status, errorCode, message, { errors = [], data = null } = {}) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
    this.errors = errors; // [{ field, message }]
    this.data = data;     // data tambahan, mis. daftar laporan serupa pada 409
  }

  static badRequest(message, errors) {
    return new ApiError(400, 'VALIDATION_ERROR', message, { errors });
  }
  static unauthorized(message = 'Sesi tidak valid, silakan login kembali') {
    return new ApiError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'Anda tidak memiliki akses ke fitur ini') {
    return new ApiError(403, 'FORBIDDEN', message);
  }
  static notFound(message = 'Data tidak ditemukan') {
    return new ApiError(404, 'NOT_FOUND', message);
  }
}

module.exports = ApiError;
