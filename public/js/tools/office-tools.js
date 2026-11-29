/* FolioStudio MultiTools — Office Tools
 * Kwitansi/terbilang, Studio TTD, QR Code, Diff Checker, Utilitas Teks, Kompresor Foto.
 */

// ==========================================
// 4. KWITANSI / TERBILANG
// ==========================================
function angkaTerbilang(nilai) {
  nilai = Math.floor(Math.abs(nilai));
  const huruf = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  if (nilai < 12) return ' ' + huruf[nilai];
  if (nilai < 20) return angkaTerbilang(nilai - 10) + ' Belas';
  if (nilai < 100) return angkaTerbilang(Math.floor(nilai / 10)) + ' Puluh' + angkaTerbilang(nilai % 10);
  if (nilai < 200) return ' Seratus' + angkaTerbilang(nilai - 100);
  if (nilai < 1000) return angkaTerbilang(Math.floor(nilai / 100)) + ' Ratus' + angkaTerbilang(nilai % 100);
  if (nilai < 2000) return ' Seribu' + angkaTerbilang(nilai - 1000);
  if (nilai < 1000000) return angkaTerbilang(Math.floor(nilai / 1000)) + ' Ribu' + angkaTerbilang(nilai % 1000);
  if (nilai < 1000000000) return angkaTerbilang(Math.floor(nilai / 1000000)) + ' Juta' + angkaTerbilang(nilai % 1000000);
  if (nilai < 1000000000000) return angkaTerbilang(Math.floor(nilai / 1000000000)) + ' Miliar' + angkaTerbilang(nilai % 1000000000);
  if (nilai < 1000000000000000) return angkaTerbilang(Math.floor(nilai / 1000000000000)) + ' Triliun' + angkaTerbilang(nilai % 1000000000000);
  return '';
}

function renderReceipt() {
  const v = id => document.getElementById(id)?.value || '';
  const no = v('rec-in-no');
  const from = v('rec-in-from');
  const amount = parseFloat(v('rec-in-amount')) || 0;
  const desc = v('rec-in-desc');
  const city = v('rec-in-city');
  const signer = v('rec-in-signer');
  const date = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

  const words = angkaTerbilang(amount).replace(/\s+/g, ' ').trim();
  const wordResult = words ? words.charAt(0).toUpperCase() + words.slice(1) + ' Rupiah' : 'Nol Rupiah';

  const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  set('rec-out-no', no);
  set('rec-in-words', wordResult);
  set('rec-out-from', from);
  set('rec-out-words', wordResult);
  set('rec-out-desc', desc);
  set('rec-out-amount', 'Rp ' + amount.toLocaleString('id-ID') + ',-');
  set('rec-out-city-date', `${city}, ${date}`);
  set('rec-out-signer', signer);
}


// ==========================================
// 9. SIGNATURE STUDIO (transparent PNG)
// ==========================================
let studioCanvas, studioCtx, studioDrawing = false, studioColor = '#18181B', studioWidth = 3;

function initSigStudio() {
  if (studioCanvas) return;
  studioCanvas = document.getElementById('studio-sig-canvas');
  studioCtx = studioCanvas.getContext('2d');
  studioCtx.lineCap = 'round';
  studioCtx.lineJoin = 'round';
  studioCtx.strokeStyle = studioColor;
  studioCtx.lineWidth = studioWidth;
  attachDraw(studioCanvas, studioCtx, () => studioDrawing, v => studioDrawing = v);
}

function clearStudioSig() { if (studioCtx) studioCtx.clearRect(0, 0, studioCanvas.width, studioCanvas.height); }
function resetSigStudio() { clearStudioSig(); }
function setStudioColor(color, btn) {
  studioColor = color;
  if (studioCtx) studioCtx.strokeStyle = color;
  document.querySelectorAll('#view-sig-studio .ink-dot').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}
function setStudioWidth(w) { studioWidth = parseInt(w); if (studioCtx) studioCtx.lineWidth = studioWidth; }

function downloadStudioSig() {
  if (!studioCanvas || !hasInk(studioCanvas)) return showToast('Gambar tanda tangan terlebih dahulu.', false);
  studioCanvas.toBlob(blob => {
    downloadBlob(blob, tsName('Tanda_Tangan_Transparan', 'png'));
    showToast('Tanda tangan transparan diunduh.');
  }, 'image/png');
}

// ==========================================
// 10. QR CODE
// ==========================================
function toggleQrFields() {
  const type = document.querySelector('input[name="qr-type"]:checked')?.value || 'link';
  document.getElementById('qr-fields-link').classList.toggle('hidden', type !== 'link');
  document.getElementById('qr-fields-wa').classList.toggle('hidden', type !== 'wa');
  document.getElementById('qr-fields-wifi').classList.toggle('hidden', type !== 'wifi');
  generateQrCode();
}

let lastQrData = '';
function generateQrCode() {
  const box = document.getElementById('qr-result-box');
  if (!box) return;
  const data = getQrData();
  lastQrData = data;
  box.innerHTML = '';
  if (typeof QRCode !== 'undefined') {
    new QRCode(box, { text: data || ' ', width: 200, height: 200, colorDark: '#18181B', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.H });
  } else {
    box.innerHTML = '<div style="width:200px;height:200px;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:11px;">Pustaka QR tidak termuat</div>';
  }
  const label = document.getElementById('qr-text-preview');
  if (label) label.textContent = data;
}

function downloadQr() {
  const box = document.getElementById('qr-result-box');
  const canvas = box?.querySelector('canvas');
  const img = box?.querySelector('img');
  if (canvas) {
    canvas.toBlob(b => { downloadBlob(b, tsName('QRCode', 'png')); showToast('QR Code diunduh.'); }, 'image/png');
  } else if (img) {
    fetch(img.src).then(r => r.blob()).then(b => { downloadBlob(b, tsName('QRCode', 'png')); showToast('QR Code diunduh.'); });
  } else {
    showToast('Buat QR Code terlebih dahulu.', false);
  }
}

// ==========================================
// 11. DIFF CHECKER
// ==========================================
function compareTexts() {
  const t1 = document.getElementById('diff-text-1').value;
  const t2 = document.getElementById('diff-text-2').value;
  const box = document.getElementById('diff-result-box');
  if (t1.trim() === t2.trim()) {
    box.innerHTML = '<span class="diff-same">Tidak ada perbedaan terdeteksi — kedua naskah identik.</span>';
    showToast('Kedua naskah identik.');
    return;
  }
  const a = t1.split(/\s+/).filter(Boolean);
  const b = t2.split(/\s+/).filter(Boolean);
  let html = '', i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      html += `<span style="color:#3F3F46;">${a[i]} </span>`; i++; j++;
    } else if (i < a.length && !b.slice(j).includes(a[i])) {
      html += `<span class="diff-removed">${a[i]} </span>`; i++;
    } else if (j < b.length) {
      html += `<span class="diff-added">${b[j]} </span>`; j++;
    } else { i++; }
  }
  box.innerHTML = html || '<span style="color:var(--muted);">Tidak ada perbedaan terdeteksi.</span>';
  showToast('Perbandingan selesai.');
}

// ==========================================
// 12. TEXT TOOLS
// ==========================================
function analyzeText() {
  const text = document.getElementById('text-tool-input')?.value || '';
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setV('stat-words', words.toLocaleString('id-ID'));
  setV('stat-chars', text.length.toLocaleString('id-ID'));
  setV('stat-chars-nospace', text.replace(/\s+/g, '').length.toLocaleString('id-ID'));
  setV('stat-lines', (text ? text.split(/\r\n|\r|\n/).length : 0).toLocaleString('id-ID'));
  setV('stat-readtime', `~${Math.ceil(words / 200)} mnt`);
}

function transformText(action) {
  const input = document.getElementById('text-tool-input');
  if (!input) return;
  let t = input.value;
  if (action === 'upper') t = t.toUpperCase();
  else if (action === 'lower') t = t.toLowerCase();
  else if (action === 'title') t = t.replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  else if (action === 'clean-spaces') t = t.replace(/[ \t]+/g, ' ').replace(/^[ \t]+|[ \t]+$/gm, '');
  else if (action === 'clean-lines') t = t.replace(/(\r\n|\r|\n){2,}/g, '\n');
  input.value = t;
  analyzeText();
  showToast('Teks diperbarui.');
}

function copyAnalyzedText() {
  const input = document.getElementById('text-tool-input');
  if (!input || !input.value) return showToast('Belum ada teks.', false);
  navigator.clipboard.writeText(input.value);
  showToast('Teks disalin ke papan klip.');
}

// ==========================================
// 13. IMAGE TOOLS
// ==========================================
function loadImgFile(file) {
  if (!file) return;
  loadedImgFile = file;
  const reader = new FileReader();
  reader.onload = e => {
    const preview = document.getElementById('img-source-preview');
    preview.src = e.target.result;
    preview.classList.remove('hidden');
    document.getElementById('img-source-info').textContent = `${file.name} • ${fmtSize(file.size)}`;
  };
  reader.readAsDataURL(file);
}

function handleImgSelect(e) { loadImgFile(e.target.files[0]); e.target.value = ''; }

function processImageTool() {
  if (!loadedImgFile) return showToast('Pilih berkas gambar terlebih dahulu.', false);
  const quality = parseFloat(document.getElementById('img-quality-slider').value);
  const format = document.getElementById('img-target-format').value;
  const img = new Image();
  const reader = new FileReader();
  reader.onload = evt => {
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(blob => {
        const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
        const name = loadedImgFile.name.replace(/\.[^/.]+$/, '') + `_hasil.${ext}`;
        downloadBlob(blob, name);
        showToast(`Gambar disimpan. Ukuran baru: ${fmtSize(blob.size)}.`);
      }, format, quality);
    };
    img.src = evt.target.result;
  };
  reader.readAsDataURL(loadedImgFile);
}

// Reset view-level state saat keluar view (QA-02 / QA-08).
function resetImgTools() {
  loadedImgFile = null;
  const preview = document.getElementById('img-source-preview');
  if (preview) { preview.removeAttribute('src'); preview.classList.add('hidden'); }
  const info = document.getElementById('img-source-info');
  if (info) info.textContent = 'Belum ada gambar dipilih';
}
function resetDiff() {
  const box = document.getElementById('diff-result-box');
  if (box) box.innerHTML = '<span style="color:var(--muted);">Bandingkan dua naskah untuk melihat perbedaannya.</span>';
}
function resetTextTools() { if (typeof analyzeText === 'function') analyzeText(); }
function resetQr() { if (typeof generateQrCode === 'function') generateQrCode(); }

