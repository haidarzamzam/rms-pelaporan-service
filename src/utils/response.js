// Format respons yang seragam untuk semua endpoint (envelope JSON).
//   Sukses : { success: true,  message, data }
//   Gagal  : { success: false, message, errorCode, errors: [{ field, message }], data? }

function ok(res, data, message = 'OK', status = 200) {
  return res.status(status).json({ success: true, message, data });
}

function created(res, data, message = 'Data berhasil dibuat') {
  return ok(res, data, message, 201);
}

function fail(res, status, errorCode, message, errors = [], data = null) {
  const body = { success: false, message, errorCode, errors };
  if (data) body.data = data;
  return res.status(status).json(body);
}

module.exports = { ok, created, fail };
