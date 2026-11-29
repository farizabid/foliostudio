/* FolioStudio MultiTools — UI Utilities
 * Toast, unduhan blob, format ukuran, timestamp, data QR.
 */

// ==========================================
// 3. TOAST & HELPERS
// ==========================================
let toastTimer = null;
function showToast(msg, isSuccess = true) {
  const toast = document.getElementById('toast');
  document.getElementById('toast-msg').textContent = msg;
  toast.classList.toggle('error', !isSuccess);
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3400);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function fmtSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function tsName(base, ext) {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${base}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.${ext}`;
}

function getQrData() {
  const type = document.querySelector('input[name="qr-type"]:checked')?.value || 'link';
  if (type === 'wa') {
    const phone = (document.getElementById('qr-wa-phone')?.value || '').replace(/[^0-9]/g, '');
    const msg = encodeURIComponent(document.getElementById('qr-wa-msg')?.value || '');
    return `https://wa.me/${phone}?text=${msg}`;
  }
  if (type === 'wifi') {
    const ssid = document.getElementById('qr-wifi-ssid')?.value || '';
    const pass = document.getElementById('qr-wifi-pass')?.value || '';
    const auth = document.getElementById('qr-wifi-auth')?.value || 'WPA';
    return `WIFI:S:${ssid};T:${auth};P:${pass};;`;
  }
  return document.getElementById('qr-input-link')?.value || '';
}

