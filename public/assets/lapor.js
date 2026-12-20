// Client-side Modul Pelaporan: memanggil service lewat API Gateway dan
// menerjemahkan setiap status code (201/400/409/413/500) menjadi tampilan untuk Pelapor.
if (!Session.token) window.location.href = '/index.html';
document.getElementById('userName').textContent = Session.user?.name || '';

const $ = (id) => document.getElementById(id);
let rooms = [];          // daftar ruangan untuk gedung terpilih
let uploadedPhotoId = null;
let lastSimilar = null;  // laporan serupa dari respons 409

// ---------- Navigasi antar tampilan ----------
const TITLES = { form: ['Buat Laporan Kerusakan', 'Field bertanda * wajib diisi'], receipt: ['Laporan Terkirim', 'Tanda terima laporan'], history: ['Riwayat Laporan', 'Diurutkan dari yang terbaru'] };
function show(view) {
  ['form', 'receipt', 'history'].forEach((v) => $(`view-${v}`).classList.toggle('hidden', v !== view));
  document.querySelectorAll('.nav a[data-view]').forEach((a) => a.classList.toggle('active', a.dataset.view === (view === 'receipt' ? 'form' : view)));
  [$('pageTitle').textContent, $('pageSub').textContent] = TITLES[view];
  if (view === 'history') loadHistory();
}
document.querySelectorAll('.nav a[data-view]').forEach((a) => a.addEventListener('click', () => show(a.dataset.view)));
$('logout').addEventListener('click', () => { Session.clear(); location.href = '/index.html'; });

// ---------- Tampilan error ----------
function clearErrors() {
  document.querySelectorAll('.field').forEach((f) => { f.classList.remove('has-error'); const e = f.querySelector('.field-error'); if (e) e.textContent = ''; });
  $('formAlert').classList.remove('show'); $('formSuccess').classList.remove('show');
}
function showFieldErrors(errors) {
  errors.forEach(({ field, message }) => {
    const f = document.querySelector(`[data-field="${field}"]`);
    if (f) { f.classList.add('has-error'); f.querySelector('.field-error').textContent = message; }
  });
}
function showAlert(message, type = 'error') {
  const box = type === 'error' ? $('formAlert') : $('formSuccess');
  box.textContent = message; box.classList.add('show');
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ---------- Data master: gedung → lantai → ruangan, kategori ----------
const option = (value, text) => `<option value="${value}">${text}</option>`;
async function loadMaster() {
  try {
    const [buildings, categories] = await Promise.all([apiCall('GET', '/locations/buildings'), apiCall('GET', '/issue-categories')]);
    $('building').innerHTML = option('', 'Pilih gedung') + buildings.data.map((b) => option(b.code, b.name)).join('');
    $('category').innerHTML = option('', 'Pilih kategori') + categories.data.map((c) => option(c.categoryId, c.name)).join('');
  } catch (err) { showAlert(`Data master gagal dimuat: ${err.message}`); }
}
$('building').addEventListener('change', async () => {
  $('floor').innerHTML = ''; $('room').innerHTML = ''; $('floor').disabled = $('room').disabled = true;
  if (!$('building').value) return;
  const res = await apiCall('GET', `/locations/buildings/${encodeURIComponent($('building').value)}/rooms`);
  rooms = res.data;
  const floors = [...new Set(rooms.map((r) => r.floor))];
  $('floor').innerHTML = option('', 'Pilih lantai') + floors.map((f) => option(f, `Lantai ${f}`)).join('');
  $('floor').disabled = false;
});
$('floor').addEventListener('change', () => {
  const list = rooms.filter((r) => String(r.floor) === $('floor').value);
  $('room').innerHTML = option('', 'Pilih ruangan') + list.map((r) => option(r.roomId, r.roomName)).join('');
  $('room').disabled = !list.length;
});
$('description').addEventListener('input', () => { $('descCount').textContent = $('description').value.length; });

// ---------- Unggah foto (MediaStorageService) ----------
$('photo').addEventListener('change', async () => {
  const file = $('photo').files[0];
  uploadedPhotoId = null; $('preview').classList.add('hidden');
  const field = document.querySelector('[data-field="photoId"]');
  field.classList.remove('has-error'); field.querySelector('.field-error').textContent = '';
  if (!file) return;
  const fd = new FormData(); fd.append('photo', file);
  try {
    const res = await apiCall('POST', '/media/photos', { formData: fd });   // 201
    uploadedPhotoId = res.data.photoId;
    $('previewImg').src = res.data.url; $('previewName').textContent = file.name;
    const size = file.size >= 1024 * 1024 ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    $('previewInfo').textContent = `${size} · berhasil diunggah`;
    $('preview').classList.remove('hidden');
  } catch (err) {                                                          // 400 format / 413 ukuran
    showFieldErrors([{ field: 'photoId', message: err.message }]);
    $('photo').value = '';
  }
});

// ---------- Kirim laporan (ReportSubmissionService) ----------
function formPayload(confirmDuplicate = false) {
  return {
    roomId: $('room').value ? Number($('room').value) : undefined,
    categoryId: $('category').value ? Number($('category').value) : undefined,
    description: $('description').value,
    urgency: document.querySelector('input[name="urgency"]:checked')?.value,
    photoId: uploadedPhotoId ?? undefined,
    confirmDuplicate,
  };
}

async function submitReport(confirmDuplicate = false) {
  clearErrors();
  const btn = $('submitBtn'); btn.disabled = true; btn.textContent = 'Mengirim…';
  try {
    const res = await apiCall('POST', '/report-submissions', { json: formPayload(confirmDuplicate) });
    showReceipt(res.data);                                    // 201 SUKSES
  } catch (err) {
    if (err.status === 409 && err.errorCode === 'SIMILAR_REPORT_EXISTS') {
      openSimilarDialog(err.data.similarReports[0]);          // 409: tawarkan Ikuti / Tetap Kirim
    } else if (err.status === 400) {
      showFieldErrors(err.errors);                            // 400: tandai field bermasalah
      showAlert(err.message);
    } else {
      showAlert(err.message);                                 // 500 / jaringan: pesan umum, data form tetap
    }
  } finally {
    btn.disabled = false; btn.textContent = 'Kirim Laporan';
  }
}
$('reportForm').addEventListener('submit', (e) => { e.preventDefault(); submitReport(false); });
$('reportForm').addEventListener('reset', () => { clearErrors(); uploadedPhotoId = null; $('preview').classList.add('hidden'); $('descCount').textContent = '0'; $('floor').disabled = $('room').disabled = true; });

// ---------- Dialog laporan serupa ----------
function openSimilarDialog(report) {
  lastSimilar = report;
  const date = new Date(report.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  $('similarInfo').innerHTML = `<b>${report.ticketNo}</b> <span class="badge ${report.status}">${report.status}</span>
    <div class="hint">${report.categoryName} · ${report.buildingName} Lt ${report.floor} ${report.roomName}</div>
    <div class="hint">Dilaporkan ${date} · ${report.followerCount} orang mengikuti</div>`;
  $('similarModal').classList.add('show');
}
$('forceSubmit').addEventListener('click', () => { $('similarModal').classList.remove('show'); submitReport(true); });
$('followReport').addEventListener('click', async () => {
  $('similarModal').classList.remove('show');
  try {
    const res = await apiCall('POST', `/reports/${lastSimilar.reportId}/followers`);
    $('reportForm').reset();
    showAlert(`${res.message}. Anda akan menerima notifikasi perkembangannya.`, 'success');
  } catch (err) { showAlert(err.message); }
});

// ---------- Tanda terima ----------
function showReceipt(d) {
  $('rTicket').textContent = d.ticketNo;
  $('rTime').textContent = new Date(d.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) + ' WIB';
  $('rLocation').textContent = d.location; $('rCategory').textContent = d.category; $('rStatus').textContent = d.status;
  $('rFlagRow').classList.toggle('hidden', !d.flags.includes('POSSIBLE_DUPLICATE'));
  $('reportForm').reset();
  show('receipt');
}
$('copyTicket').addEventListener('click', () => navigator.clipboard?.writeText($('rTicket').textContent));
$('newReport').addEventListener('click', () => show('form'));
$('toHistory').addEventListener('click', () => show('history'));

// ---------- Riwayat (ReportService) ----------
async function loadHistory() {
  try {
    const res = await apiCall('GET', '/reports');
    $('historyEmpty').classList.toggle('hidden', res.data.length > 0);
    $('historyBody').innerHTML = res.data.map((r) => `<tr>
      <td><b>${r.ticketNo}</b>${r.flags.length ? ' <span class="badge flag">Duplikat?</span>' : ''}</td>
      <td>${new Date(r.createdAt).toLocaleDateString('id-ID', { dateStyle: 'medium' })}</td>
      <td>${r.buildingName} Lt ${r.floor} ${r.roomName}</td><td>${r.categoryName}</td>
      <td><span class="badge ${r.status}">${r.status}</span></td></tr>`).join('');
  } catch (err) { $('historyBody').innerHTML = `<tr><td colspan="5">${err.message}</td></tr>`; }
}

loadMaster();
