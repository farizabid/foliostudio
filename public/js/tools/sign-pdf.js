/* FolioStudio MultiTools — Sign PDF
 * Workspace Tanda Tangan Dokumen (canvas, stempel drag/resize/hapus, export).
 */

// ==========================================
// 8. SIGN PDF (Figma workspace)
// ==========================================
let signCanvas, signCtx, signDrawing = false, signInk = '#18181B';

function initSignTool() {
  if (!signCanvas) {
    signCanvas = document.getElementById('sign-draw-canvas');
    signCtx = signCanvas.getContext('2d');
    signCtx.lineCap = 'round';
    signCtx.lineJoin = 'round';
    signCtx.strokeStyle = signInk;
    signCtx.lineWidth = 2.5;
    attachDraw(signCanvas, signCtx, () => signDrawing, v => signDrawing = v);
  }
  setSignSource(signSource);
}

function attachDraw(canvas, ctx, getDrawing, setDrawing) {
  const pos = e => {
    const r = canvas.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return { x: (t.clientX - r.left) * (canvas.width / r.width), y: (t.clientY - r.top) * (canvas.height / r.height) };
  };
  const start = e => { e.preventDefault(); setDrawing(true); const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
  const move = e => { if (!getDrawing()) return; e.preventDefault(); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); signSignatureDataUrl = null; };
  const end = e => { setDrawing(false); };
  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);
  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end);
}

function setSignSource(src) {
  signSource = src;
  document.getElementById('sign-src-draw').classList.toggle('active', src === 'draw');
  document.getElementById('sign-src-upload').classList.toggle('active', src === 'upload');
  document.getElementById('sign-pane-draw').classList.toggle('hidden', src !== 'draw');
  document.getElementById('sign-pane-upload').classList.toggle('hidden', src !== 'upload');
}

function clearSignPad() { if (signCtx && signCanvas) signCtx.clearRect(0, 0, signCanvas.width, signCanvas.height); signSignatureDataUrl = null; }

function setSignInk(color, btn) {
  signInk = color;
  if (signCtx) signCtx.strokeStyle = color;
  document.querySelectorAll('#sign-pane-draw .ink-dot').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

async function loadSignFile(file) {
  if (!file) return;
  try {
    signEngine.bytes = await file.arrayBuffer();
    signEngine.name = file.name;
    signEngine.doc = await pdfjsLib.getDocument({ data: signEngine.bytes.slice(0) }).promise;
    signEngine.page = 1;
    signEngine.pageCount = signEngine.doc.numPages;
    document.getElementById('sign-file-name').textContent = '• ' + file.name;
    document.getElementById('sign-empty').classList.add('hidden');
    const canvas = document.getElementById('sign-preview');
    canvas.classList.remove('hidden');
    signStamps.length = 0;
    document.getElementById('sign-stamp-layer').classList.add('hidden');
    await signRenderPage();
    await signRenderThumbs();
    const inp = document.getElementById('sign-file-input');
    if (inp) inp.value = '';
    showToast('Dokumen dimuat.');
  } catch (err) { console.error(err); showToast('Gagal membaca PDF: ' + err.message, false); }
}

// Reset seluruh progres Sign PDF (dipanggil saat keluar view; QA-02/QA-07).
function resetSignTool() {
  signEngine.bytes = null;
  signEngine.name = '';
  signEngine.doc = null;
  signEngine.page = 1;
  signEngine.pageCount = 0;
  signStamps.length = 0;
  signSignatureDataUrl = null;

  const layer = document.getElementById('sign-stamp-layer');
  if (layer) { layer.classList.add('hidden'); layer.innerHTML = ''; }
  const empty = document.getElementById('sign-empty');
  if (empty) empty.classList.remove('hidden');
  const preview = document.getElementById('sign-preview');
  if (preview) { preview.classList.add('hidden'); const cx = preview.getContext('2d'); if (cx) cx.clearRect(0, 0, preview.width, preview.height); }
  const nameEl = document.getElementById('sign-file-name');
  if (nameEl) nameEl.textContent = 'Belum ada berkas';
  const pageLabel = document.getElementById('sign-page-label');
  if (pageLabel) pageLabel.textContent = 'Hal 1 / 1';
  const cap = document.getElementById('sign-caption');
  if (cap) cap.textContent = 'A4 Portrait • 210 × 297 mm';
  const stp = document.getElementById('sign-stamp-page');
  if (stp) stp.textContent = '1';
  const thumbs = document.getElementById('sign-thumbs');
  if (thumbs) thumbs.innerHTML = '';
  const up = document.getElementById('sign-upload-input');
  if (up) up.value = '';
  clearSignPad();
}

async function signRenderPage() {
  if (!signEngine.doc) return;
  await renderPageToCanvas(signEngine.doc, signEngine.page, document.getElementById('sign-preview'), 440);
  document.getElementById('sign-page-label').textContent = `Hal ${signEngine.page} / ${signEngine.pageCount}`;
  document.getElementById('sign-caption').textContent = `A4 Portrait • ${signEngine.name || 'Dokumen'}`;
  document.getElementById('sign-stamp-page').textContent = signEngine.page;
  signUpdateActiveThumb();
  renderSignStamps();
}

function signPrevPage() { if (signEngine.doc && signEngine.page > 1) { signEngine.page--; signRenderPage(); } }
function signNextPage() { if (signEngine.doc && signEngine.page < signEngine.pageCount) { signEngine.page++; signRenderPage(); } }

function signGotoPage(p) {
  if (!signEngine.doc) return;
  signEngine.page = Math.min(Math.max(1, p), signEngine.pageCount);
  signRenderPage();
}
function signUpdateActiveThumb() {
  document.querySelectorAll('#sign-thumbs .sign-thumb').forEach(el => {
    el.classList.toggle('active', Number(el.dataset.page) === signEngine.page);
  });
}

// ------------------------------------------------------------
// THUMBNAILS + PAGE REORDER (QA-01)
// ------------------------------------------------------------
async function signRenderThumbs() {
  const wrap = document.getElementById('sign-thumbs');
  if (!wrap) return;
  wrap.innerHTML = '';
  const doc = signEngine.doc;
  if (!doc) return;
  for (let i = 1; i <= signEngine.pageCount; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sign-thumb' + (i === signEngine.page ? ' active' : '');
    btn.dataset.page = i;
    btn.onclick = () => {
      if (signThumbDrag.suppress) { signThumbDrag.suppress = false; return; }
      signGotoPage(i);
    };
    const grip = document.createElement('span');
    grip.className = 'sign-thumb-grip';
    grip.title = 'Geser untuk ubah urutan halaman';
    grip.setAttribute('aria-hidden', 'true');
    grip.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>';
    grip.addEventListener('pointerdown', e => signThumbGripDown(e, i));
    grip.addEventListener('pointermove', signThumbGripMove);
    grip.addEventListener('pointerup', signThumbGripUp);
    grip.addEventListener('pointercancel', signThumbGripUp);
    const canvas = document.createElement('canvas');
    const label = document.createElement('div');
    label.className = 'sign-thumb-label';
    label.innerHTML = `<span>Hal ${i}</span><span class="sign-count" data-count="${i}"></span>`;
    btn.appendChild(grip);
    btn.appendChild(canvas);
    btn.appendChild(label);
    wrap.appendChild(btn);
    try {
      const page = await doc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = 118 / vp1.width;
      const vp = page.getViewport({ scale });
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    } catch (e) { /* ignore thumb error */ }
  }
  signUpdateThumbCounts();
}
function signUpdateThumbCounts() {
  const counts = {};
  signStamps.forEach(s => { counts[s.page] = (counts[s.page] || 0) + 1; });
  document.querySelectorAll('#sign-thumbs [data-count]').forEach(el => {
    const n = counts[el.dataset.count] || 0;
    el.textContent = n ? `${n} TTD` : '';
  });
}

const signThumbDrag = { active: false, from: 0, grip: null, targetEl: null, suppress: false };

function signThumbGripDown(e, page) {
  if (!signEngine.doc || signEngine.pageCount < 2) return;
  e.preventDefault();
  e.stopPropagation();
  signThumbDrag.active = true;
  signThumbDrag.from = page;
  signThumbDrag.grip = e.currentTarget;
  signThumbDrag.targetEl = null;
  signThumbDrag.suppress = true;
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) {}
  const thumb = e.currentTarget.closest('.sign-thumb');
  if (thumb) thumb.classList.add('dragging');
}

function signThumbCoord(el) {
  const wrap = document.getElementById('sign-thumbs');
  const thumbs = wrap ? wrap.querySelectorAll('.sign-thumb') : [];
  if (thumbs.length > 1) {
    const a = thumbs[0].getBoundingClientRect(), b = thumbs[1].getBoundingClientRect();
    if (Math.abs(a.top - b.top) < 4) return 'x';
  }
  return 'y';
}

function signThumbGripMove(e) {
  if (!signThumbDrag.active) return;
  e.preventDefault();
  const thumbs = Array.from(document.querySelectorAll('#sign-thumbs .sign-thumb'));
  if (!thumbs.length) return;
  const axis = signThumbCoord(thumbs[0]);
  const srcThumb = signThumbDrag.grip ? signThumbDrag.grip.closest('.sign-thumb') : null;
  let target = thumbs[thumbs.length - 1];
  for (const t of thumbs) {
    const r = t.getBoundingClientRect();
    const before = axis === 'x' ? e.clientX < r.left + r.width / 2 : e.clientY < r.top + r.height / 2;
    if (before) { target = t; break; }
  }
  thumbs.forEach(t => t.classList.toggle('drop-target', t === target && t !== srcThumb));
  signThumbDrag.targetEl = target;
}

async function signThumbGripUp() {
  if (!signThumbDrag.active) return;
  signThumbDrag.active = false;
  const thumbs = Array.from(document.querySelectorAll('#sign-thumbs .sign-thumb'));
  thumbs.forEach(t => t.classList.remove('drop-target', 'dragging'));
  const from = signThumbDrag.from;
  const target = signThumbDrag.targetEl;
  signThumbDrag.grip = null;
  signThumbDrag.targetEl = null;
  setTimeout(() => { signThumbDrag.suppress = false; }, 0);
  if (!target) return;
  const to = Number(target.dataset.page) || from;
  if (to !== from) await signMovePage(from, to);
}

async function signMovePage(from, to) {
  const n = signEngine.pageCount;
  if (!signEngine.doc || n < 2 || from === to) return;
  from = Math.min(Math.max(1, from), n);
  to = Math.min(Math.max(1, to), n);
  try {
    const { PDFDocument } = PDFLib;
    const doc = await PDFDocument.load(signEngine.bytes.slice(0), { ignoreEncryption: true });
    const order = [];
    for (let i = 0; i < n; i++) order.push(i);
    const [moved] = order.splice(from - 1, 1);
    order.splice(to - 1, 0, moved);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(doc, order);
    copied.forEach(p => out.addPage(p));
    const saved = await out.save();
    signEngine.bytes = saved.buffer.slice(saved.byteOffset, saved.byteOffset + saved.byteLength);
    const remap = {};
    order.forEach((oldIdx, newIdx) => { remap[oldIdx + 1] = newIdx + 1; });
    signStamps.forEach(s => { if (remap[s.page]) s.page = remap[s.page]; });
    signEngine.page = to;
    const reloaded = await pdfjsLib.getDocument({ data: signEngine.bytes.slice(0) }).promise;
    signEngine.doc = reloaded;
    await signRenderThumbs();
    await signRenderPage();
    showToast('Urutan halaman diperbarui.');
  } catch (err) {
    console.error(err);
    showToast('Gagal memindahkan halaman: ' + err.message, false);
  }
}

function loadSignStamp(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    signSignatureDataUrl = e.target.result;
    showToast('Gambar tanda tangan siap ditempel.');
  };
  reader.readAsDataURL(file);
  const inp = document.getElementById('sign-upload-input');
  if (inp) inp.value = '';
}

function stampSignatureToDoc() {
  if (!signEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  let dataUrl = signSignatureDataUrl;
  if (signSource === 'draw') {
    if (!signCanvas) return;
    dataUrl = hasInk(signCanvas) ? signCanvas.toDataURL('image/png') : null;
    signSignatureDataUrl = dataUrl;
  }
  if (!dataUrl) return showToast('Buat atau unggah tanda tangan terlebih dahulu.', false);
  signStamps.push({ id: ++signStampSeq, page: signEngine.page, x: 0.5, y: 0.5, w: 0.38, dataUrl });
  renderSignStamps();
  showToast(`Tanda tangan ditempelkan di halaman ${signEngine.page}.`);
}

function hasInk(canvas) {
  const ctx = canvas.getContext('2d');
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 0) return true;
  return false;
}

function renderSignStamps() {
  const layer = document.getElementById('sign-stamp-layer');
  const paper = document.getElementById('sign-paper');
  const stamps = signStamps.filter(s => s.page === signEngine.page);
  if (!stamps.length) { layer.classList.add('hidden'); layer.innerHTML = ''; signUpdateThumbCounts(); return; }
  layer.classList.remove('hidden');
  layer.style.pointerEvents = 'none';
  layer.innerHTML = stamps.map(s => `
    <div class="sign-stamp-item${s.moved ? ' moved' : ''}" data-id="${s.id}"
      style="left:${s.x * 100}%;top:${s.y * 100}%;width:${(s.w || 0.38) * 100}%;">
      <img src="${s.dataUrl}" alt="Tanda tangan" draggable="false">
      <button class="sign-stamp-del" title="Hapus" data-act="del">&times;</button>
      <span class="sign-stamp-resize" title="Ubah ukuran" data-act="resize"></span>
    </div>`).join('');
  layer.querySelectorAll('.sign-stamp-item').forEach(el => {
    const s = stamps.find(x => String(x.id) === el.dataset.id);
    if (s && paper) attachSignStamp(el, s, paper);
  });
  signUpdateThumbCounts();
}

function attachSignStamp(el, s, paper) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const setPos = () => { el.style.left = s.x * 100 + '%'; el.style.top = s.y * 100 + '%'; el.style.width = (s.w || 0.38) * 100 + '%'; };
  el.addEventListener('pointerdown', e => {
    if (e.target.dataset && e.target.dataset.act === 'del') {
      e.preventDefault(); e.stopPropagation();
      const idx = signStamps.indexOf(s);
      if (idx >= 0) signStamps.splice(idx, 1);
      renderSignStamps();
      return;
    }
    const mode = (e.target.dataset && e.target.dataset.act === 'resize') ? 'resize' : 'move';
    e.preventDefault(); e.stopPropagation();
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    el.classList.add('dragging');
    const r = paper.getBoundingClientRect();
    const move = ev => {
      if (mode === 'move') {
        s.x = clamp((ev.clientX - r.left) / r.width, 0.05, 0.95);
        s.y = clamp((ev.clientY - r.top) / r.height, 0.05, 0.95);
        s.moved = true;
      } else {
        const halfW = Math.abs(ev.clientX - (r.left + s.x * r.width));
        s.w = clamp((halfW * 2) / r.width, 0.10, 0.85);
      }
      setPos();
    };
    const up = () => {
      try { el.releasePointerCapture(e.pointerId); } catch (_) {}
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.classList.remove('dragging');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });
}

async function signDownload() {
  if (!signEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  if (!signStamps.length) return showToast('Belum ada tanda tangan ditempel.', false);
  try {
    const { PDFDocument } = PDFLib;
    const doc = await PDFDocument.load(signEngine.bytes.slice(0), { ignoreEncryption: true });
    const pages = doc.getPages();
    for (const s of signStamps) {
      const png = await doc.embedPng(s.dataUrl);
      const page = pages[s.page - 1];
      const { width, height } = page.getSize();
      const w = width * (s.w || 0.38);
      const h = w * (png.height / png.width);
      page.drawImage(png, { x: s.x * width - w / 2, y: (1 - s.y) * height - h / 2, width: w, height: h });
    }
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), tsName('Bertanda_Tangan', 'pdf'));
    showToast('PDF bertanda tangan berhasil diunduh.');
  } catch (err) { console.error(err); showToast('Gagal menyimpan: ' + err.message, false); }
}

