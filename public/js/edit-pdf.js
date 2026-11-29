/**
 * FolioStudio MultiTools — Edit PDF Studio (v2.0)
 * 100% client-side. Menggambar anotasi di overlay canvas dengan koordinat
 * ternormalisasi (0..1) agar stabil terhadap zoom & resize, lalu mengekspor
 * lewat pdf-lib (vector) atau composite raster (secure flatten).
 *
 * Dimuat setelah app.js. Semua fungsi publik memakai awalan editPdf* agar
 * tidak bentrok dengan registry app.js.
 */
'use strict';

const editPdfState = {
  bytes: null,
  name: '',
  fileSize: 0,
  pdfDoc: null,
  pageCount: 0,
  currentPage: 1,
  zoom: 1.0,
  activeTool: 'select',
  selectedId: null,
  annotations: [],
  history: [],
  historyIndex: -1,
  flattenOnExport: true,
  stampIncludeDate: true,
  dirty: false,
  initialized: false,
  pageInfo: {},
  imgCache: {},       // dataUrl -> HTMLImageElement
  viewW: 0,
  viewH: 0,
  defaults: {
    fontFamily: 'Helvetica',
    fontSize: 14,
    bold: false,
    italic: false,
    align: 'left',
    color: '#1E1B4B',
    whiteout: false,
    highlightColor: '#FDE047',
    highlightOpacity: 0.5,
    strokeColor: '#2563EB',
    strokeWidth: 2.5,
    shapeType: 'rect',
    shapeFill: 'transparent',
  },
};

const EDIT_TEXT_COLORS = ['#1E1B4B', '#0F172A', '#DC2626', '#2563EB', '#059669', '#B45309'];
const EDIT_HIGHLIGHT_COLORS = ['#FDE047', '#86EFAC', '#FBCFE8', '#BAE6FD'];
const EDIT_STROKE_COLORS = ['#2563EB', '#0F172A', '#DC2626', '#059669', '#D97706'];
const EDIT_STAMP_PRESETS = {
  DISETUJUI: { color: '#059669', bg: '#ECFDF5' },
  LUNAS: { color: '#2563EB', bg: '#EFF6FF' },
  RAHASIA: { color: '#DC2626', bg: '#FEF2F2' },
  DRAFT: { color: '#D97706', bg: '#FFFBEB' },
  SALINAN: { color: '#475569', bg: '#F1F5F9' },
};

// ============================================================
// HELPERS
// ============================================================
const epEl = id => document.getElementById(id);
const epClamp = (v, a, b) => Math.max(a, Math.min(b, v));
let epUidN = 1;
const epUid = () => 'a' + (epUidN++) + '_' + Date.now().toString(36).slice(-4);
const epFmt = (b) => (typeof fmtSize === 'function' ? fmtSize(b) : b + ' B');

function epPageInfo() {
  return editPdfState.pageInfo[editPdfState.currentPage] || { w: 595, h: 842, rotation: 0 };
}
function epViewSize() {
  return { W: editPdfState.viewW || 1, H: editPdfState.viewH || 1 };
}
function epGetSelected() {
  return editPdfState.annotations.find(a => a.id === editPdfState.selectedId) || null;
}
function epAnnBBox(a) {
  if (a.type === 'draw' && a.points && a.points.length) {
    const xs = a.points.map(p => p.x), ys = a.points.map(p => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  if (a.type === 'shape' && (a.shapeType === 'line' || a.shapeType === 'arrow')) {
    return {
      x: Math.min(a.x, a.x + a.w), y: Math.min(a.y, a.y + a.h),
      w: Math.abs(a.w), h: Math.abs(a.h),
    };
  }
  return { x: a.x, y: a.y, w: a.w, h: a.h };
}
function epTypeLabel(a) {
  const map = { text: 'Teks', highlight: 'Stabilo', redact: 'Sensor', draw: 'Coretan', shape: 'Bentuk', image: 'Gambar', stamp: 'Stempel' };
  let s = map[a.type] || a.type;
  if (a.type === 'text' && a.text) s += ' · ' + a.text.slice(0, 16);
  if (a.type === 'stamp') s += ' · ' + a.presetText;
  return s;
}

function hexToRgb01(hex) {
  hex = String(hex || '#000000').replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const n = parseInt(hex, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

function wrapLines(ctx, text, maxW) {
  const out = [];
  String(text == null ? '' : text).split('\n').forEach(para => {
    if (!para) { out.push(''); return; }
    const words = para.split(/\s+/);
    let line = '';
    words.forEach(w => {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; }
      else line = test;
    });
    out.push(line);
  });
  return out;
}

function wrapForPdf(font, text, size, maxW) {
  const out = [];
  String(text == null ? '' : text).split('\n').forEach(para => {
    if (!para) { out.push(''); return; }
    const words = para.split(/\s+/);
    let line = '';
    words.forEach(w => {
      const test = line ? line + ' ' + w : w;
      if (font.widthOfTextAtSize(test, size) > maxW && line) { out.push(line); line = w; }
      else line = test;
    });
    out.push(line);
  });
  return out;
}

// ============================================================
// INIT
// ============================================================
function initEditPdfStudio() {
  const wrap = epEl('edit-stage-wrap');
  if (wrap) wrap.classList.add('tool-' + editPdfState.activeTool);

  if (!editPdfState.initialized) {
    editPdfState.initialized = true;

    document.querySelectorAll('#edit-toolbar .edit-tool').forEach(btn => {
      btn.addEventListener('click', () => editPdfSetTool(btn.dataset.tool));
    });

    const overlay = epEl('edit-annot-canvas');
    overlay.addEventListener('pointerdown', epOnPointerDown);
    overlay.addEventListener('pointermove', epOnPointerMove);
    overlay.addEventListener('pointerup', epOnPointerUp);
    overlay.addEventListener('pointercancel', epOnPointerUp);
    overlay.addEventListener('dblclick', epOnDoubleClick);

    const ta = epEl('edit-text-inline');
    ta.addEventListener('blur', epCommitInlineText);
    ta.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); epCommitInlineText(); }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); epCommitInlineText(); }
    });

    const fl = epEl('edit-flatten');
    if (fl) fl.checked = editPdfState.flattenOnExport;

    document.addEventListener('keydown', epHandleKey);
  }

  editPdfSetTool(editPdfState.activeTool, true);
  epUpdateUndoRedo();
  epRenderInspector();
  epRenderLayers();
  epUpdateZoomLabel();

  if (editPdfState.pdfDoc) {
    epShowStage(true);
    epRenderPage();
    epRenderThumbs();
  } else {
    epShowStage(false);
  }
}

function epShowStage(hasDoc) {
  epEl('edit-empty').classList.toggle('hidden', hasDoc);
  epEl('edit-stage-scroll').classList.toggle('hidden', !hasDoc);
  epEl('edit-pager').classList.toggle('hidden', !hasDoc);
  epEl('edit-file-name').textContent = hasDoc ? (editPdfState.name || 'Dokumen') : 'Belum ada berkas';
  epEl('edit-file-meta').innerHTML = hasDoc
    ? `<span class="m">${epFmt(editPdfState.fileSize)}</span><span class="m">${editPdfState.pageCount} halaman</span>`
    : '';
}

// ============================================================
// LOAD PDF
// ============================================================
async function loadEditPdfFile(file) {
  if (!file) return;
  const okPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
  if (!okPdf) return showToast('Berkas harus PDF.', false);
  if (editPdfState.dirty && editPdfState.annotations.length) {
    if (!confirm('Ada anotasi yang belum diunduh. Ganti berkas dan buang perubahan?')) return;
  }
  try {
    if (window.pdfjsLib && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js';
    }
    const bytes = await file.arrayBuffer();
    const doc = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;

    editPdfState.bytes = bytes;
    editPdfState.name = file.name;
    editPdfState.fileSize = file.size;
    editPdfState.pdfDoc = doc;
    editPdfState.pageCount = doc.numPages;
    editPdfState.currentPage = 1;
    editPdfState.zoom = 1.0;
    editPdfState.annotations = [];
    editPdfState.selectedId = null;
    editPdfState.pageInfo = {};
    editPdfState.imgCache = {};
    editPdfState.dirty = false;
    editPdfState.activeTool = 'select';
    editPdfState.history = [];
    editPdfState.historyIndex = -1;

    epResetHistory();
    epShowStage(true);
    epUpdateZoomLabel();
    epUpdateUndoRedo();
    await epRenderPage();
    await epRenderThumbs();
    epRenderInspector();
    epRenderLayers();
    const fi = epEl('edit-file-input');
    if (fi) fi.value = '';
    showToast('PDF dimuat. Pilih alat anotasi untuk mulai.');
  } catch (err) {
    console.error(err);
    showToast('Gagal membaca PDF: ' + err.message, false);
  }
}

// ============================================================
// HISTORY
// ============================================================
function epSnapshot() { return JSON.stringify(editPdfState.annotations); }
function epResetHistory() {
  editPdfState.history = [epSnapshot()];
  editPdfState.historyIndex = 0;
  epUpdateUndoRedo();
}
let epHistTimer = null;
function epMarkDirty() {
  editPdfState.dirty = true;
  clearTimeout(epHistTimer);
  epHistTimer = setTimeout(() => epPushHistory(), 350);
}
function epPushHistory() {
  clearTimeout(epHistTimer);
  const snap = epSnapshot();
  if (editPdfState.history[editPdfState.historyIndex] === snap) return;
  editPdfState.history.splice(editPdfState.historyIndex + 1);
  editPdfState.history.push(snap);
  if (editPdfState.history.length > 50) editPdfState.history.shift();
  editPdfState.historyIndex = editPdfState.history.length - 1;
  editPdfState.dirty = true;
  epUpdateUndoRedo();
}
function epUpdateUndoRedo() {
  const u = epEl('edit-undo'), r = epEl('edit-redo');
  if (u) u.disabled = editPdfState.historyIndex <= 0;
  if (r) r.disabled = editPdfState.historyIndex >= editPdfState.history.length - 1;
}
function editPdfUndo() {
  if (editPdfState.historyIndex <= 0) return;
  epCommitInlineText();
  editPdfState.historyIndex--;
  editPdfState.annotations = JSON.parse(editPdfState.history[editPdfState.historyIndex]);
  editPdfState.selectedId = null;
  epUpdateUndoRedo();
  epRedrawOverlay();
  epRenderInspector();
  epRenderLayers();
  epUpdateThumbCounts();
  epMarkDirty();
}
function editPdfRedo() {
  if (editPdfState.historyIndex >= editPdfState.history.length - 1) return;
  epCommitInlineText();
  editPdfState.historyIndex++;
  editPdfState.annotations = JSON.parse(editPdfState.history[editPdfState.historyIndex]);
  editPdfState.selectedId = null;
  epUpdateUndoRedo();
  epRedrawOverlay();
  epRenderInspector();
  epRenderLayers();
  epUpdateThumbCounts();
  epMarkDirty();
}

// ============================================================
// RENDER PAGE
// ============================================================
let epRenderSeq = 0;
async function epRenderPage() {
  const doc = editPdfState.pdfDoc;
  if (!doc) return;
  const seq = ++epRenderSeq;
  const curPage = editPdfState.currentPage;
  const page = await doc.getPage(curPage);
  if (seq !== epRenderSeq) return;
  const vp1 = page.getViewport({ scale: 1 });
  editPdfState.pageInfo[curPage] = { w: vp1.width, h: vp1.height, rotation: page.rotate || 0 };

  const zoom = editPdfState.zoom;
  const vp = page.getViewport({ scale: zoom });
  const dpr = window.devicePixelRatio || 1;
  const c = epEl('edit-pdf-canvas');
  c.width = Math.floor(vp.width * dpr);
  c.height = Math.floor(vp.height * dpr);
  c.style.width = Math.round(vp.width) + 'px';
  c.style.height = Math.round(vp.height) + 'px';
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vp.width, vp.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  if (seq !== epRenderSeq) return;

  const o = epEl('edit-annot-canvas');
  o.width = c.width; o.height = c.height;
  o.style.width = c.style.width; o.style.height = c.style.height;
  editPdfState.viewW = vp.width;
  editPdfState.viewH = vp.height;

  const wrap = epEl('edit-stage-wrap');
  wrap.style.width = c.style.width;
  wrap.style.height = c.style.height;

  epRedrawOverlay();
  epUpdatePager();
}

function epUpdatePager() {
  const p = editPdfState.currentPage, n = editPdfState.pageCount || 1;
  const label = epEl('edit-pager-label');
  if (label) label.textContent = `Hal ${p} / ${n}`;
  const prev = epEl('edit-prev'), next = epEl('edit-next');
  if (prev) prev.disabled = p <= 1;
  if (next) next.disabled = p >= n;
  epUpdateZoomLabel();
}

function epUpdateZoomLabel() {
  const z = epEl('edit-zoom-label');
  if (z) z.textContent = Math.round(editPdfState.zoom * 100) + '%';
}

function editPdfPage(delta) {
  const n = editPdfState.pageCount;
  if (!n) return;
  const p = epClamp(editPdfState.currentPage + delta, 1, n);
  if (p === editPdfState.currentPage) return;
  epCommitInlineText();
  editPdfState.currentPage = p;
  editPdfState.selectedId = null;
  epUpdateThumbsActive();
  epRenderPage();
  epRenderInspector();
  epRenderLayers();
}
function editPdfGoto(p) {
  if (!editPdfState.pdfDoc) return;
  epCommitInlineText();
  editPdfState.currentPage = epClamp(p, 1, editPdfState.pageCount);
  editPdfState.selectedId = null;
  const rail = epEl('edit-rail');
  if (rail && rail.classList.contains('is-open') && window.innerWidth <= 920) rail.classList.remove('is-open');
  epUpdateThumbsActive();
  epRenderPage();
  epRenderInspector();
  epRenderLayers();
}
function epUpdateThumbsActive() {
  document.querySelectorAll('#edit-thumbs .edit-thumb').forEach(el => {
    el.classList.toggle('active', Number(el.dataset.page) === editPdfState.currentPage);
  });
}

function editPdfZoom(delta) {
  if (!editPdfState.pdfDoc) return;
  editPdfState.zoom = epClamp(Math.round((editPdfState.zoom + delta) * 10) / 10, 0.4, 2.5);
  epUpdateZoomLabel();
  epRenderPage();
}
function editPdfFit() {
  if (!editPdfState.pdfDoc) return;
  const info = epPageInfo();
  const stage = epEl('edit-stage');
  const avail = Math.max(200, (stage ? stage.clientWidth : 800) - 70);
  editPdfState.zoom = epClamp(avail / info.w, 0.4, 2.5);
  epUpdateZoomLabel();
  epRenderPage();
}

// ============================================================
// THUMBNAILS
// ============================================================
async function epRenderThumbs() {
  const wrap = epEl('edit-thumbs');
  if (!wrap) return;
  wrap.innerHTML = '';
  const doc = editPdfState.pdfDoc;
  if (!doc) return;
  const cnt = epEl('edit-page-count');
  if (cnt) cnt.textContent = editPdfState.pageCount + ' hal';

  for (let i = 1; i <= editPdfState.pageCount; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'edit-thumb' + (i === editPdfState.currentPage ? ' active' : '');
    btn.dataset.page = i;
    btn.onclick = () => {
      if (epThumbDrag.suppress) { epThumbDrag.suppress = false; return; }
      editPdfGoto(i);
    };
    const grip = document.createElement('span');
    grip.className = 'edit-thumb-grip';
    grip.title = 'Geser untuk ubah urutan halaman';
    grip.setAttribute('aria-hidden', 'true');
    grip.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>';
    grip.addEventListener('pointerdown', e => epThumbGripDown(e, i));
    grip.addEventListener('pointermove', epThumbGripMove);
    grip.addEventListener('pointerup', epThumbGripUp);
    grip.addEventListener('pointercancel', epThumbGripUp);
    const canvas = document.createElement('canvas');
    const label = document.createElement('div');
    label.className = 'edit-thumb-label';
    label.innerHTML = `<span>Hal ${i}</span><span class="edit-count" data-count="${i}"></span>`;
    btn.appendChild(grip);
    btn.appendChild(canvas);
    btn.appendChild(label);
    wrap.appendChild(btn);
    try {
      const page = await doc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = 138 / vp1.width;
      const vp = page.getViewport({ scale });
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    } catch (e) { /* ignore thumb error */ }
  }
  epUpdateThumbCounts();
}
function epUpdateThumbCounts() {
  const counts = {};
  editPdfState.annotations.forEach(a => { counts[a.page] = (counts[a.page] || 0) + 1; });
  document.querySelectorAll('#edit-thumbs [data-count]').forEach(el => {
    const n = counts[el.dataset.count] || 0;
    el.textContent = n ? `${n} edit` : '';
  });
}

// ------------------------------------------------------------
// PAGE REORDER (drag & drop via grip handle)
// ------------------------------------------------------------
const epThumbDrag = { active: false, from: 0, grip: null, targetEl: null, suppress: false };

function editPdfTogglePages() {
  const rail = epEl('edit-rail');
  if (rail) rail.classList.toggle('is-open');
}

function epThumbGripDown(e, page) {
  if (!editPdfState.pdfDoc || editPdfState.pageCount < 2) return;
  e.preventDefault();
  e.stopPropagation();
  epThumbDrag.active = true;
  epThumbDrag.from = page;
  epThumbDrag.grip = e.currentTarget;
  epThumbDrag.targetEl = null;
  epThumbDrag.suppress = true;
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) {}
  const thumb = e.currentTarget.closest('.edit-thumb');
  if (thumb) thumb.classList.add('dragging');
  document.body.classList.add('ep-reordering');
}

function epThumbGripMove(e) {
  if (!epThumbDrag.active) return;
  e.preventDefault();
  const thumbs = Array.from(document.querySelectorAll('#edit-thumbs .edit-thumb'));
  if (!thumbs.length) return;
  const srcThumb = epThumbDrag.grip ? epThumbDrag.grip.closest('.edit-thumb') : null;
  let target = thumbs[thumbs.length - 1];
  for (const t of thumbs) {
    const r = t.getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) { target = t; break; }
  }
  thumbs.forEach(t => t.classList.toggle('drop-target', t === target && t !== srcThumb));
  epThumbDrag.targetEl = target;
}

async function epThumbGripUp() {
  if (!epThumbDrag.active) return;
  epThumbDrag.active = false;
  const thumbs = Array.from(document.querySelectorAll('#edit-thumbs .edit-thumb'));
  thumbs.forEach(t => t.classList.remove('drop-target', 'dragging'));
  document.body.classList.remove('ep-reordering');
  const from = epThumbDrag.from;
  const target = epThumbDrag.targetEl;
  epThumbDrag.grip = null;
  epThumbDrag.targetEl = null;
  setTimeout(() => { epThumbDrag.suppress = false; }, 0);
  if (!target) return;
  const to = Number(target.dataset.page) || from;
  if (to !== from) await editPdfMovePage(from, to);
}

async function editPdfMovePage(from, to) {
  const n = editPdfState.pageCount;
  if (!editPdfState.pdfDoc || n < 2 || from === to) return;
  from = epClamp(from, 1, n);
  to = epClamp(to, 1, n);
  try {
    const { PDFDocument } = PDFLib;
    const doc = await PDFDocument.load(editPdfState.bytes.slice(0), { ignoreEncryption: true });
    const order = [];
    for (let i = 0; i < n; i++) order.push(i);
    const [moved] = order.splice(from - 1, 1);
    order.splice(to - 1, 0, moved);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(doc, order);
    copied.forEach(p => out.addPage(p));
    const saved = await out.save();
    editPdfState.bytes = saved.buffer.slice(saved.byteOffset, saved.byteOffset + saved.byteLength);
    const remap = {};
    order.forEach((oldIdx, newIdx) => { remap[oldIdx + 1] = newIdx + 1; });
    editPdfState.annotations.forEach(a => { if (remap[a.page]) a.page = remap[a.page]; });
    editPdfState.pageCount = n;
    editPdfState.pageInfo = {};
    editPdfState.currentPage = to;
    editPdfState.selectedId = null;
    editPdfState.dirty = true;
    const reloaded = await pdfjsLib.getDocument({ data: editPdfState.bytes.slice(0) }).promise;
    editPdfState.pdfDoc = reloaded;
    await epRenderThumbs();
    await epRenderPage();
    epRenderLayers();
    epRenderInspector();
    showToast('Urutan halaman diperbarui.');
  } catch (err) {
    console.error(err);
    showToast('Gagal memindahkan halaman: ' + err.message, false);
  }
}

// ============================================================
// DRAWING (preview + export composite)
// ============================================================
function epDrawAnnotation(ctx, a, W, H, preview, info) {
  info = info || epPageInfo();
  const scale = W / (info.w || W || 1);
  const x = a.x * W, y = a.y * H, w = a.w * W, h = a.h * H;

  if (a.type === 'highlight') {
    ctx.save();
    ctx.globalAlpha = a.opacity != null ? a.opacity : 0.5;
    ctx.fillStyle = a.color || '#FDE047';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    return;
  }

  if (a.type === 'redact') {
    ctx.save();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x, y, w, h);
    if (preview) {
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(x + 0.75, y + 0.75, Math.max(0, w - 1.5), Math.max(0, h - 1.5));
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = '600 9px Inter, Arial, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('SENSOR', x + 5, y + h / 2);
    }
    ctx.restore();
    return;
  }

  if (a.type === 'text') {
    const fontPx = Math.max(4, (a.fontSize || 13) * scale);
    const padX = Math.max(1, fontPx * 0.12);
    const padY = Math.max(1, fontPx * 0.1);
    if (a.whiteout) {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = a.color || '#1E1B4B';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `${a.italic ? 'italic ' : ''}${a.bold ? '600' : '400'} ${fontPx}px Helvetica, Arial, sans-serif`;
    const lines = wrapLines(ctx, a.text || '', Math.max(10, w - padX * 2));
    const lh = fontPx * 1.25;
    lines.forEach((ln, i) => {
      ctx.fillText(ln, x + padX, y + padY + i * lh);
    });
    ctx.restore();
    return;
  }

  if (a.type === 'draw') {
    if (!a.points || !a.points.length) return;
    ctx.save();
    ctx.strokeStyle = a.color || '#2563EB';
    ctx.lineWidth = Math.max(1, (a.strokeWidth || 2.5) * scale * 0.75);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    a.points.forEach((p, i) => {
      const px = p.x * W, py = p.y * H;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (a.type === 'shape') {
    const sw = Math.max(1, (a.strokeWidth || 2.5) * scale * 0.75);
    ctx.save();
    ctx.strokeStyle = a.strokeColor || '#2563EB';
    ctx.lineWidth = sw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (a.shapeType === 'line' || a.shapeType === 'arrow') {
      const x1 = a.x * W, y1 = a.y * H, x2 = (a.x + a.w) * W, y2 = (a.y + a.h) * H;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (a.shapeType === 'arrow') {
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const len = Math.max(8, sw * 3.2);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - len * Math.cos(ang - Math.PI / 6), y2 - len * Math.sin(ang - Math.PI / 6));
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - len * Math.cos(ang + Math.PI / 6), y2 - len * Math.sin(ang + Math.PI / 6));
        ctx.stroke();
      }
    } else {
      if (a.fillColor && a.fillColor !== 'transparent') {
        ctx.fillStyle = a.fillColor;
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeRect(x + sw / 2, y + sw / 2, Math.max(0, w - sw), Math.max(0, h - sw));
    }
    ctx.restore();
    return;
  }

  if (a.type === 'image') {
    const img = editPdfState.imgCache[a.dataUrl];
    if (img && img.complete && img.naturalWidth) {
      try { ctx.drawImage(img, x, y, w, h); } catch (e) { /* ignore */ }
    } else {
      ctx.save();
      ctx.fillStyle = 'rgba(99,102,241,0.12)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#6366F1';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }
    return;
  }

  if (a.type === 'stamp') {
    epDrawStamp(ctx, a, x, y, w, h, scale);
    return;
  }
}

function epDrawStamp(ctx, a, x, y, w, h, scale) {
  const colors = EDIT_STAMP_PRESETS[a.presetText] || { color: '#059669', bg: '#ECFDF5' };
  const color = a.color || colors.color;
  const bg = a.bgColor || colors.bg;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-6 * Math.PI / 180);
  const bw = w, bh = h;
  ctx.fillStyle = bg;
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, Math.min(bw, bh) * 0.045);
  ctx.strokeRect(-bw / 2 + 2, -bh / 2 + 2, bw - 4, bh - 4);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fs = Math.max(8, Math.min(bh * 0.42, bw * 0.16));
  ctx.font = `800 ${fs}px Helvetica, Arial, sans-serif`;
  ctx.fillText(a.presetText || 'STEMPEL', 0, -fs * 0.28);
  if (a.subText) {
    ctx.font = `500 ${Math.max(6, fs * 0.42)}px Helvetica, Arial, sans-serif`;
    ctx.fillText(a.subText, 0, fs * 0.62);
  }
  ctx.restore();
}

function epRedrawOverlay() {
  const o = epEl('edit-annot-canvas');
  if (!o) return;
  const dpr = window.devicePixelRatio || 1;
  const W = editPdfState.viewW || (o.width / dpr) || 1;
  const H = editPdfState.viewH || (o.height / dpr) || 1;
  const ctx = o.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const info = epPageInfo();

  editPdfState.annotations
    .filter(a => a.page === editPdfState.currentPage && !a.hidden)
    .forEach(a => epDrawAnnotation(ctx, a, W, H, true, info));

  const sel = epGetSelected();
  if (sel && sel.page === editPdfState.currentPage && !sel.hidden) {
    const b = epAnnBBox(sel);
    const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
    ctx.save();
    ctx.strokeStyle = '#4F46E5';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    if (sel.type !== 'draw' && !(sel.type === 'shape' && (sel.shapeType === 'line' || sel.shapeType === 'arrow'))) {
      const hs = 7;
      [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(([hx, hy]) => {
        ctx.fillStyle = '#fff';
        ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
        ctx.strokeStyle = '#4F46E5';
        ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
      });
    }
    ctx.restore();
  }
}

// ============================================================
// POINTER INTERACTION
// ============================================================
const epDrag = { mode: null, startX: 0, startY: 0, ann: null, handle: null, startAnn: null };

function epEventPoint(e) {
  const o = epEl('edit-annot-canvas');
  const r = o.getBoundingClientRect();
  const W = editPdfState.viewW || r.width || 1;
  const H = editPdfState.viewH || r.height || 1;
  return {
    x: (e.clientX - r.left) * (W / (r.width || W)),
    y: (e.clientY - r.top) * (H / (r.height || H)),
    nx: (e.clientX - r.left) / (r.width || W),
    ny: (e.clientY - r.top) / (r.height || H),
  };
}

function epHandleHit(mx, my) {
  const sel = epGetSelected();
  if (!sel) return null;
  const b = epAnnBBox(sel);
  const hs = 10;
  const pts = {
    nw: [b.x * editPdfState.viewW, b.y * editPdfState.viewH],
    ne: [(b.x + b.w) * editPdfState.viewW, b.y * editPdfState.viewH],
    sw: [b.x * editPdfState.viewW, (b.y + b.h) * editPdfState.viewH],
    se: [(b.x + b.w) * editPdfState.viewW, (b.y + b.h) * editPdfState.viewH],
  };
  for (const k of Object.keys(pts)) {
    if (Math.abs(mx - pts[k][0]) <= hs && Math.abs(my - pts[k][1]) <= hs) return k;
  }
  return null;
}

function epHitTest(nx, ny) {
  const list = editPdfState.annotations.filter(a => a.page === editPdfState.currentPage && !a.hidden);
  const padX = 9 / (editPdfState.viewW || 800);
  const padY = 9 / (editPdfState.viewH || 1000);
  for (let i = list.length - 1; i >= 0; i--) {
    const b = epAnnBBox(list[i]);
    const thin = list[i].type === 'shape' && (list[i].shapeType === 'line' || list[i].shapeType === 'arrow');
    const pX = thin ? padX : 0, pY = thin ? padY : 0;
    if (nx >= b.x - pX && nx <= b.x + b.w + pX && ny >= b.y - pY && ny <= b.y + b.h + pY) return list[i];
  }
  return null;
}

function epOnPointerDown(e) {
  if (!editPdfState.pdfDoc) return;
  if (epEl('edit-text-inline') && !epEl('edit-text-inline').classList.contains('hidden')) return;
  const p = epEventPoint(e);
  const tool = editPdfState.activeTool;
  e.preventDefault();
  try { epEl('edit-annot-canvas').setPointerCapture?.(e.pointerId); } catch (_) {}

  if (tool === 'select') {
    const handle = epHandleHit(p.x, p.y);
    if (handle) {
      const sel = epGetSelected();
      epDrag.mode = 'resize';
      epDrag.ann = sel;
      epDrag.handle = handle;
      epDrag.startAnn = JSON.parse(JSON.stringify(sel));
      epDrag.startX = p.nx; epDrag.startY = p.ny;
      return;
    }
    const hit = epHitTest(p.nx, p.ny);
    if (hit) {
      editPdfState.selectedId = hit.id;
      epDrag.mode = 'move';
      epDrag.ann = hit;
      epDrag.startAnn = JSON.parse(JSON.stringify(hit));
      epDrag.startX = p.nx; epDrag.startY = p.ny;
      epRenderInspector();
      epRenderLayers();
      epRedrawOverlay();
    } else {
      editPdfState.selectedId = null;
      epRenderInspector();
      epRenderLayers();
      epRedrawOverlay();
    }
    return;
  }

  if (tool === 'image') { editPdfPickImage(); return; }
  if (tool === 'stamp') { showToast('Pilih preset stempel di panel kanan.', false); return; }

  const base = {
    id: epUid(), page: editPdfState.currentPage, x: p.nx, y: p.ny, w: 0, h: 0,
    rotation: 0, opacity: 1, hidden: false,
  };

  if (tool === 'text') {
    const a = Object.assign(base, {
      type: 'text', w: 0.34, h: 0.055,
      text: 'Teks baru', fontFamily: editPdfState.defaults.fontFamily,
      fontSize: editPdfState.defaults.fontSize, bold: editPdfState.defaults.bold,
      italic: editPdfState.defaults.italic, align: editPdfState.defaults.align,
      color: editPdfState.defaults.color, whiteout: editPdfState.defaults.whiteout,
    });
    if (a.x + a.w > 1) a.x = Math.max(0, 1 - a.w);
    if (a.y + a.h > 1) a.y = Math.max(0, 1 - a.h);
    editPdfState.annotations.push(a);
    editPdfState.selectedId = a.id;
    editPdfState.activeTool = 'select';
    epUpdateToolbar();
    epMarkDirty();
    epRedrawOverlay();
    epRenderLayers();
    epStartInlineEdit(a);
    return;
  }

  if (tool === 'draw') {
    const a = Object.assign(base, {
      type: 'draw', points: [{ x: p.nx, y: p.ny }],
      color: editPdfState.defaults.strokeColor,
      strokeWidth: editPdfState.defaults.strokeWidth,
    });
    editPdfState.annotations.push(a);
    editPdfState.selectedId = a.id;
    epDrag.mode = 'draw';
    epDrag.ann = a;
    epRedrawOverlay();
    return;
  }

  if (tool === 'highlight' || tool === 'redact' || tool === 'shape') {
    const a = Object.assign(base, {});
    if (tool === 'highlight') {
      a.type = 'highlight';
      a.color = editPdfState.defaults.highlightColor;
      a.opacity = editPdfState.defaults.highlightOpacity;
    } else if (tool === 'redact') {
      a.type = 'redact'; a.label = 'SENSOR';
    } else {
      a.type = 'shape';
      a.shapeType = editPdfState.defaults.shapeType;
      a.strokeColor = editPdfState.defaults.strokeColor;
      a.strokeWidth = editPdfState.defaults.strokeWidth;
      a.fillColor = editPdfState.defaults.shapeFill;
    }
    editPdfState.annotations.push(a);
    editPdfState.selectedId = a.id;
    epDrag.mode = 'create';
    epDrag.ann = a;
    epDrag.startX = p.nx; epDrag.startY = p.ny;
    epRedrawOverlay();
    return;
  }
}

function epOnPointerMove(e) {
  if (!epDrag.mode) return;
  const p = epEventPoint(e);
  const a = epDrag.ann;

  if (epDrag.mode === 'draw' && a) {
    const last = a.points[a.points.length - 1];
    const dx = (p.nx - last.x) * editPdfState.viewW;
    const dy = (p.ny - last.y) * editPdfState.viewH;
    if (Math.hypot(dx, dy) > 2) a.points.push({ x: p.nx, y: p.ny });
    epRedrawOverlay();
    return;
  }

  if (epDrag.mode === 'create' && a) {
    a.x = epDrag.startX; a.y = epDrag.startY;
    a.w = p.nx - epDrag.startX;
    a.h = p.ny - epDrag.startY;
    epRedrawOverlay();
    return;
  }

  if (epDrag.mode === 'move' && a && epDrag.startAnn) {
    const dx = p.nx - epDrag.startX, dy = p.ny - epDrag.startY;
    a.x = epDrag.startAnn.x + dx;
    a.y = epDrag.startAnn.y + dy;
    if (a.type === 'draw' && epDrag.startAnn.points) {
      a.points = epDrag.startAnn.points.map(pt => ({ x: pt.x + dx, y: pt.y + dy }));
    }
    epRedrawOverlay();
    return;
  }

  if (epDrag.mode === 'resize' && a && epDrag.startAnn) {
    const s = epDrag.startAnn;
    const dx = p.nx - epDrag.startX, dy = p.ny - epDrag.startY;
    let x1 = s.x, y1 = s.y, x2 = s.x + s.w, y2 = s.y + s.h;
    if (epDrag.handle.includes('w')) x1 = s.x + dx;
    if (epDrag.handle.includes('e')) x2 = s.x + s.w + dx;
    if (epDrag.handle.includes('n')) y1 = s.y + dy;
    if (epDrag.handle.includes('s')) y2 = s.y + s.h + dy;

    const lockRatio = (a.type === 'image' || a.type === 'stamp' || e.shiftKey) && s.w > 0 && s.h > 0;
    if (lockRatio) {
      const ratio = s.w / s.h;
      let w, h;
      if (Math.abs(dx) >= Math.abs(dy)) { w = Math.abs(x2 - x1); h = w / ratio; }
      else { h = Math.abs(y2 - y1); w = h * ratio; }
      const growW = epDrag.handle.includes('w');
      const growN = epDrag.handle.includes('n');
      const ax = growW ? s.x + s.w : s.x;
      const ay = growN ? s.y + s.h : s.y;
      a.w = w; a.h = h;
      a.x = growW ? ax - w : ax;
      a.y = growN ? ay - h : ay;
      epRedrawOverlay();
      return;
    }

    a.x = Math.min(x1, x2); a.y = Math.min(y1, y2);
    a.w = Math.abs(x2 - x1); a.h = Math.abs(y2 - y1);
    epRedrawOverlay();
  }
}

function epOnPointerUp() {
  if (!epDrag.mode) return;
  const mode = epDrag.mode;
  const a = epDrag.ann;
  if (a) {
    if (mode === 'create') {
      if (a.type === 'highlight' || a.type === 'redact' || (a.type === 'shape' && a.shapeType === 'rect')) {
        if (a.w < 0) { a.x += a.w; a.w = -a.w; }
        if (a.h < 0) { a.y += a.h; a.h = -a.h; }
        if (a.w < 0.012 || a.h < 0.006) { a.w = Math.max(a.w, 0.15); a.h = Math.max(a.h, 0.05); }
      }
    }
    if (a.type === 'draw') {
      const xs = a.points.map(p => p.x), ys = a.points.map(p => p.y);
      const x = Math.min(...xs), y = Math.min(...ys);
      a.x = x; a.y = y;
      a.w = Math.max(0.001, Math.max(...xs) - x);
      a.h = Math.max(0.001, Math.max(...ys) - y);
    }
    // clamp to page
    a.x = epClamp(a.x, 0, 1);
    a.y = epClamp(a.y, 0, 1);
    a.w = Math.min(a.w, 1 - a.x);
    a.h = Math.min(a.h, 1 - a.y);
  }
  epDrag.mode = null; epDrag.ann = null; epDrag.handle = null; epDrag.startAnn = null;
  epPushHistory();
  epRedrawOverlay();
  epRenderLayers();
  epUpdateThumbCounts();
  epRenderInspector();
}

function epOnDoubleClick(e) {
  const p = epEventPoint(e);
  const hit = epHitTest(p.nx, p.ny);
  if (hit && hit.type === 'text') {
    editPdfState.selectedId = hit.id;
    editPdfState.activeTool = 'select';
    epUpdateToolbar();
    epStartInlineEdit(hit);
  }
}

// ============================================================
// INLINE TEXT EDIT
// ============================================================
let epEditingId = null;

function epStartInlineEdit(a) {
  const ta = epEl('edit-text-inline');
  const info = epPageInfo();
  const { W, H } = epViewSize();
  const scale = W / (info.w || W || 1);
  ta.dataset.annId = a.id;
  ta.value = a.text || '';
  ta.style.left = (a.x * W) + 'px';
  ta.style.top = (a.y * H) + 'px';
  ta.style.width = Math.max(70, a.w * W) + 'px';
  ta.style.height = Math.max(26, a.h * H) + 'px';
  ta.style.fontSize = Math.max(8, a.fontSize * scale) + 'px';
  ta.style.fontWeight = a.bold ? '600' : '400';
  ta.style.fontStyle = a.italic ? 'italic' : 'normal';
  ta.style.color = a.color || '#1E1B4B';
  ta.style.textAlign = a.align || 'left';
  ta.classList.remove('hidden');
  epEditingId = a.id;
  setTimeout(() => { ta.focus(); ta.select(); }, 0);
}

function epCommitInlineText() {
  const ta = epEl('edit-text-inline');
  if (!ta || ta.classList.contains('hidden')) return;
  const id = epEditingId || ta.dataset.annId;
  const a = editPdfState.annotations.find(x => x.id === id);
  ta.classList.add('hidden');
  epEditingId = null;
  if (!a) return;
  const val = ta.value;
  if (!val.trim()) {
    editPdfState.annotations = editPdfState.annotations.filter(x => x.id !== id);
    editPdfState.selectedId = null;
  } else {
    a.text = val;
    epAutoSizeText(a);
  }
  editPdfState.dirty = true;
  epPushHistory();
  epRedrawOverlay();
  epRenderLayers();
  epRenderInspector();
  epUpdateThumbCounts();
}

function epAutoSizeText(a) {
  const info = epPageInfo();
  const { W, H } = epViewSize();
  if (!W || !H) return;
  const scale = W / (info.w || W);
  const fontPx = Math.max(4, a.fontSize * scale);
  const c = epEl('edit-annot-canvas');
  const ctx = c.getContext('2d');
  ctx.font = `${a.italic ? 'italic ' : ''}${a.bold ? '600' : '400'} ${fontPx}px Helvetica, Arial, sans-serif`;
  const lines = wrapLines(ctx, a.text || '', Math.max(10, a.w * W - fontPx * 0.24));
  a.h = epClamp((lines.length * fontPx * 1.25 + fontPx * 0.4) / H, 0.02, 0.6);
}

// ============================================================
// TOOLBAR / TOOLS
// ============================================================
const EP_TOOL_TITLES = {
  select: 'Pilih & Geser', text: 'Tambah Teks', highlight: 'Stabilo',
  draw: 'Coret Bebas', shape: 'Bentuk', redact: 'Sensor Data',
  image: 'Sisip Gambar', stamp: 'Stempel Kantor',
};

function epUpdateToolbar() {
  document.querySelectorAll('#edit-toolbar .edit-tool').forEach(b => {
    b.classList.toggle('active', b.dataset.tool === editPdfState.activeTool);
  });
  const wrap = epEl('edit-stage-wrap');
  if (wrap) wrap.className = 'edit-stage-wrap tool-' + editPdfState.activeTool;
}

function editPdfSetTool(tool, silent) {
  if (!tool) return;
  editPdfState.activeTool = tool;
  if (tool !== 'select') editPdfState.selectedId = null;
  if (tool === 'image') {
    epUpdateToolbar();
    epRenderInspector();
    return;
  }
  epUpdateToolbar();
  epRenderInspector();
  if (!silent) {
    if (tool === 'stamp') showToast('Pilih preset stempel pada panel kanan.');
    else if (tool === 'text') showToast('Klik pada halaman untuk menambah teks.');
  }
}

// ============================================================
// INSPECTOR
// ============================================================
function epSwatches(key, colors, cur) {
  const c0 = String(cur || '').toLowerCase();
  return `<div class="edit-swatches">${colors.map(c =>
    `<button type="button" class="edit-swatch${c.toLowerCase() === c0 ? ' active' : ''}" style="background:${c}" title="${c}" onclick="editPdfSetColor('${key}','${c}')"></button>`
  ).join('')}</div>`;
}

function epRenderInspector() {
  const panel = epEl('edit-props-panel');
  if (!panel) return;
  const sel = epGetSelected();
  const type = sel ? sel.type : (editPdfState.activeTool === 'select' ? 'none' : editPdfState.activeTool);
  const d = editPdfState.defaults;
  let h = '';

  const title = sel ? epTypeLabel(sel) : (EP_TOOL_TITLES[editPdfState.activeTool] || 'Properti');
  h += `<div class="edit-sec-title">${sel ? 'Objek Terpilih' : title}</div>`;

  if (sel) {
    h += `<div class="edit-row">
      <button class="edit-btn" style="flex:1" onclick="editPdfDuplicateSelected()">Duplikat</button>
      <button class="edit-btn" style="color:#E11D48;border-color:#FECDD3;background:#FFF1F2;" onclick="editPdfDeleteSelected()">Hapus</button>
    </div>`;
  }
  if (sel && sel.page !== editPdfState.currentPage) {
    h += `<div class="edit-note">Objek berada di halaman ${sel.page}. <button class="btn-ghost" onclick="editPdfGoto(${sel.page})">Buka halaman</button></div>`;
  }

  if (type === 'none') {
    h += `<div class="edit-note">Pilih alat di toolbar untuk menambah anotasi, atau klik objek pada halaman untuk mengatur propertinya.</div>
      <div class="edit-note">Pintasan: <b>V</b> pilih · <b>T</b> teks · <b>H</b> stabilo · <b>D</b> coret · <b>R</b> bentuk · <b>X</b> sensor · <b>I</b> gambar · <b>S</b> stempel.</div>`;
    panel.innerHTML = h;
    return;
  }

  if (type === 'text') {
    const cur = sel || d;
    if (sel) {
      h += `<div class="edit-field"><label>Teks</label>
        <textarea class="edit-input" rows="2" oninput="editPdfLiveText(this.value)" onchange="editPdfCommit()">${(cur.text || '').replace(/</g, '&lt;')}</textarea></div>`;
    }
    h += `<div class="edit-row">
      <div class="edit-field"><label>Font</label>
        <select class="edit-input" onchange="editPdfSetProp('fontFamily',this.value);editPdfCommit()">
          ${['Helvetica', 'TimesRoman', 'Courier'].map(f => `<option value="${f}"${cur.fontFamily === f ? ' selected' : ''}>${f}</option>`).join('')}
        </select>
      </div>
      <div class="edit-field" style="max-width:82px;"><label>Ukuran</label>
        <input type="number" class="edit-input" min="8" max="48" value="${cur.fontSize || 13}" oninput="editPdfSetProp('fontSize',this.value,1);editPdfCommit()">
      </div>
    </div>`;
    h += `<div class="edit-row">
      <button class="edit-btn" style="font-weight:800;${cur.bold ? 'border-color:#4F46E5;color:#4F46E5;' : ''}" onclick="editPdfToggleStyle('bold')">B</button>
      <button class="edit-btn" style="font-style:italic;${cur.italic ? 'border-color:#4F46E5;color:#4F46E5;' : ''}" onclick="editPdfToggleStyle('italic')">I</button>
      <div class="edit-seg" style="flex:1;">
        ${['left', 'center', 'right'].map(al => `<button type="button" class="${cur.align === al ? 'active' : ''}" onclick="editPdfSetAlign('${al}')">${al === 'left' ? 'Kiri' : al === 'center' ? 'Tengah' : 'Kanan'}</button>`).join('')}
      </div>
    </div>`;
    h += `<div class="edit-field"><span class="lbl">Warna Teks</span>${epSwatches('color', EDIT_TEXT_COLORS, cur.color)}</div>`;
    h += `<label class="edit-check"><input type="checkbox"${cur.whiteout ? ' checked' : ''} onchange="editPdfSetProp('whiteout', this.checked);editPdfCommit()"><span><b>Latar Putih (Whiteout)</b> — menutup teks lama di belakangnya.</span></label>`;
  }

  if (type === 'highlight') {
    const cur = sel || d;
    h += `<div class="edit-field"><span class="lbl">Warna Stabilo</span>${epSwatches('highlightColor', EDIT_HIGHLIGHT_COLORS, cur.highlightColor)}</div>`;
    h += `<div class="edit-field"><label>Opasitas ${Math.round((cur.highlightOpacity || 0.5) * 100)}%</label>
      <input type="range" min="0.25" max="0.7" step="0.05" value="${cur.highlightOpacity || 0.5}" oninput="editPdfSetProp('highlightOpacity',this.value,1);editPdfCommit()"></div>`;
  }

  if (type === 'redact') {
    h += `<div class="edit-warn">Area ini akan dicetak hitam pekat. Aktifkan <b>Flatten</b> saat export agar teks di bawahnya benar-benar hilang dan tidak bisa disalin.</div>`;
    if (!editPdfState.flattenOnExport) {
      h += `<div class="edit-warn">Flatten sedang NONAKTIF. Dokumen dengan sensor wajib di-flatten — sistem akan otomatis mem-flatten halaman sensor saat export.</div>`;
    }
  }

  if (type === 'draw') {
    const cur = sel || d;
    h += `<div class="edit-field"><span class="lbl">Warna Coretan</span>${epSwatches('strokeColor', EDIT_STROKE_COLORS, cur.strokeColor)}</div>`;
    h += `<div class="edit-field"><label>Tebal ${cur.strokeWidth || 2.5}px</label>
      <input type="range" min="1" max="12" step="0.5" value="${cur.strokeWidth || 2.5}" oninput="editPdfSetProp('strokeWidth',this.value,1);editPdfCommit()"></div>`;
  }

  if (type === 'shape') {
    const cur = sel || d;
    const st = cur.shapeType || 'rect';
    h += `<div class="edit-field"><span class="lbl">Jenis Bentuk</span>
      <div class="edit-seg">
        ${[['rect', 'Kotak'], ['line', 'Garis'], ['arrow', 'Panah']].map(([k, v]) => `<button type="button" class="${st === k ? 'active' : ''}" onclick="editPdfSetShapeType('${k}')">${v}</button>`).join('')}
      </div></div>`;
    h += `<div class="edit-field"><span class="lbl">Warna Garis</span>${epSwatches('strokeColor', EDIT_STROKE_COLORS, cur.strokeColor)}</div>`;
    h += `<div class="edit-field"><label>Tebal ${cur.strokeWidth || 2.5}px</label>
      <input type="range" min="1" max="12" step="0.5" value="${cur.strokeWidth || 2.5}" oninput="editPdfSetProp('strokeWidth',this.value,1);editPdfCommit()"></div>`;
    if (st === 'rect') {
      h += `<div class="edit-field"><label>Warna Isi</label>
        <select class="edit-input" onchange="editPdfSetProp('shapeFill',this.value);editPdfCommit()">
          ${[['transparent', 'Tanpa isi'], ['#FFFFFF', 'Putih'], ['#F1F5F9', 'Abu muda'], ['#FEF3C7', 'Krem']].map(([v, l]) => `<option value="${v}"${cur.shapeFill === v ? ' selected' : ''}>${l}</option>`).join('')}
        </select></div>`;
    }
  }

  if (type === 'image') {
    h += `<button class="edit-btn" style="width:100%;justify-content:center;" onclick="editPdfPickImage()">Pilih Gambar (PNG/JPG)</button>
      <div class="edit-note">Gambar disisipkan di tengah halaman dengan rasio aspek terjaga. Setelah itu pilih alat <b>Pilih</b> untuk menggeser.</div>`;
  }

  if (type === 'stamp') {
    h += `<div class="edit-field"><span class="lbl">Preset Stempel</span>
      <div class="edit-stamp-grid">
        ${Object.keys(EDIT_STAMP_PRESETS).map(k => `<button class="edit-stamp-btn" style="color:${EDIT_STAMP_PRESETS[k].color};background:${EDIT_STAMP_PRESETS[k].bg};border-color:${EDIT_STAMP_PRESETS[k].color}33;" onclick="editPdfInsertStamp('${k}')">${k}</button>`).join('')}
      </div></div>
      <label class="edit-check"><input type="checkbox"${editPdfState.stampIncludeDate ? ' checked' : ''} onchange="editPdfState.stampIncludeDate=this.checked"><span>Sertakan tanggal hari ini.</span></label>
      <div class="edit-note">Stempel ditempatkan di tengah halaman. Geser & atur ukurannya dengan alat Pilih.</div>`;
  }

  panel.innerHTML = h;
}

function editPdfSetProp(key, val, numeric) {
  const sel = epGetSelected();
  const t = sel || editPdfState.defaults;
  t[key] = numeric ? Number(val) : val;
  if (sel) epMarkDirty();
  if (sel && sel.type === 'text') { /* autosize handled on commit */ }
  epRedrawOverlay();
}
// Discrete segmented controls need an inspector re-render so the active state
// (and conditional fields such as "Warna Isi") update immediately.
function editPdfSetSeg(key, val) {
  const sel = epGetSelected();
  const t = sel || editPdfState.defaults;
  if (t[key] === val) return;
  t[key] = val;
  if (sel) epMarkDirty();
  epRedrawOverlay();
  epRenderInspector();
  epRenderLayers();
  epPushHistory();
}
function editPdfSetShapeType(k) { editPdfSetSeg('shapeType', k); }
function editPdfSetAlign(al) { editPdfSetSeg('align', al); }
function editPdfSetColor(key, val) {
  const sel = epGetSelected();
  (sel || editPdfState.defaults)[key] = val;
  if (sel) epMarkDirty();
  epRedrawOverlay();
  epRenderInspector();
  epPushHistory();
}
function editPdfToggleStyle(key) {
  const sel = epGetSelected();
  const t = sel || editPdfState.defaults;
  t[key] = !t[key];
  if (sel) {
    epAutoSizeText(sel);
    epMarkDirty();
  }
  epRedrawOverlay();
  epRenderInspector();
  epPushHistory();
}
function editPdfLiveText(v) {
  const a = epGetSelected();
  if (!a || a.type !== 'text') return;
  a.text = v;
  epMarkDirty();
  epRedrawOverlay();
}
function editPdfCommit() {
  const a = epGetSelected();
  if (a && a.type === 'text') epAutoSizeText(a);
  epPushHistory();
  epRedrawOverlay();
  epRenderLayers();
  epUpdateThumbCounts();
}
function editPdfDeleteSelected() {
  const a = epGetSelected();
  if (!a) return;
  editPdfState.annotations = editPdfState.annotations.filter(x => x.id !== a.id);
  editPdfState.selectedId = null;
  epPushHistory();
  epRedrawOverlay();
  epRenderInspector();
  epRenderLayers();
  epUpdateThumbCounts();
  showToast('Objek dihapus.');
}
function editPdfDuplicateSelected() {
  const a = epGetSelected();
  if (!a) return;
  const c = JSON.parse(JSON.stringify(a));
  c.id = epUid();
  c.x = epClamp(c.x + 0.02, 0, 1); c.y = epClamp(c.y + 0.02, 0, 1);
  editPdfState.annotations.push(c);
  editPdfState.selectedId = c.id;
  epPushHistory();
  epRedrawOverlay();
  epRenderInspector();
  epRenderLayers();
  epUpdateThumbCounts();
}

// ============================================================
// LAYERS
// ============================================================
function epRenderLayers() {
  const list = epEl('edit-layers-list');
  if (!list) return;
  const anns = editPdfState.annotations
    .filter(a => a.page === editPdfState.currentPage)
    .slice().reverse();
  if (!anns.length) {
    list.innerHTML = `<div class="edit-note">Belum ada anotasi di halaman ini.</div>`;
    return;
  }
  list.innerHTML = anns.map(a => `
    <div class="edit-layer${a.id === editPdfState.selectedId ? ' active' : ''}" onclick="editPdfSelectLayer('${a.id}')">
      <span class="ly-name" style="${a.hidden ? 'opacity:.45;text-decoration:line-through;' : ''}">${epTypeLabel(a).replace(/</g, '&lt;')}</span>
      <button class="ly-btn" title="${a.hidden ? 'Tampilkan' : 'Sembunyikan'}" onclick="event.stopPropagation();editPdfToggleHidden('${a.id}')">
        ${a.hidden
          ? '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A9.8 9.8 0 0112 5c5 0 9 4.5 9 7a11 11 0 01-3 4M6.2 6.2C4.2 7.8 3 9.6 3 12c0 2.5 4 7 9 7a10 10 0 004.1-.9"/></svg>'
          : '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/></svg>'}
      </button>
      <button class="ly-btn" title="Hapus" onclick="event.stopPropagation();editPdfDeleteLayer('${a.id}')">
        <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M6 7h12M9 7V5h6v2m-8 0l1 12h8l1-12"/></svg>
      </button>
    </div>`).join('');
}
function editPdfSelectLayer(id) {
  const a = editPdfState.annotations.find(x => x.id === id);
  if (!a) return;
  if (a.page !== editPdfState.currentPage) editPdfGoto(a.page);
  editPdfState.selectedId = id;
  if (editPdfState.activeTool !== 'select') editPdfSetTool('select');
  epRedrawOverlay();
  epRenderInspector();
  epRenderLayers();
}
function editPdfToggleHidden(id) {
  const a = editPdfState.annotations.find(x => x.id === id);
  if (!a) return;
  a.hidden = !a.hidden;
  epPushHistory();
  epRedrawOverlay();
  epRenderLayers();
  epUpdateThumbCounts();
}
function editPdfDeleteLayer(id) {
  editPdfState.annotations = editPdfState.annotations.filter(x => x.id !== id);
  if (editPdfState.selectedId === id) editPdfState.selectedId = null;
  epPushHistory();
  epRedrawOverlay();
  epRenderInspector();
  epRenderLayers();
  epUpdateThumbCounts();
}

// ============================================================
// IMAGE & STAMP
// ============================================================
let epImgInput = null;
function editPdfPickImage() {
  if (!epImgInput) {
    epImgInput = document.createElement('input');
    epImgInput.type = 'file';
    epImgInput.accept = 'image/png,image/jpeg,image/webp';
    epImgInput.className = 'hidden';
    epImgInput.addEventListener('change', () => {
      const f = epImgInput.files[0];
      if (f) epInsertImageFile(f);
      epImgInput.value = '';
    });
    document.body.appendChild(epImgInput);
  }
  epImgInput.click();
}

function epInsertImageFile(file) {
  if (!editPdfState.pdfDoc) return showToast('Muat PDF terlebih dahulu.', false);
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      editPdfState.imgCache[dataUrl] = img;
      const info = epPageInfo();
      const wN = 0.32;
      const hN = epClamp((wN * info.w * (img.naturalHeight / (img.naturalWidth || 1))) / info.h, 0.03, 0.9);
      const a = {
        id: epUid(), page: editPdfState.currentPage, type: 'image',
        x: (1 - wN) / 2, y: (1 - hN) / 2, w: wN, h: hN,
        rotation: 0, opacity: 1, hidden: false, dataUrl,
        naturalW: img.naturalWidth, naturalH: img.naturalHeight,
      };
      editPdfState.annotations.push(a);
      editPdfState.selectedId = a.id;
      editPdfSetTool('select');
      epPushHistory();
      epRedrawOverlay();
      epRenderInspector();
      epRenderLayers();
      epUpdateThumbCounts();
      showToast('Gambar disisipkan.');
    };
    img.onerror = () => showToast('Gagal membaca gambar.', false);
    img.src = dataUrl;
  };
  reader.onerror = () => showToast('Gagal membaca berkas gambar.', false);
  reader.readAsDataURL(file);
}

function editPdfInsertStamp(preset) {
  if (!editPdfState.pdfDoc) return showToast('Muat PDF terlebih dahulu.', false);
  const cfg = EDIT_STAMP_PRESETS[preset] || EDIT_STAMP_PRESETS.DISETUJUI;
  const d = new Date();
  const sub = editPdfState.stampIncludeDate
    ? d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase()
    : '';
  const a = {
    id: epUid(), page: editPdfState.currentPage, type: 'stamp',
    x: 0.35, y: 0.44, w: 0.3, h: 0.12, rotation: 0, opacity: 1, hidden: false,
    presetText: preset, subText: sub, color: cfg.color, bgColor: cfg.bg,
  };
  editPdfState.annotations.push(a);
  editPdfState.selectedId = a.id;
  editPdfSetTool('select');
  epPushHistory();
  epRedrawOverlay();
  epRenderInspector();
  epRenderLayers();
  epUpdateThumbCounts();
  showToast('Stempel ' + preset + ' ditambahkan.');
}

// ============================================================
// BLANK PAGE
// ============================================================
async function editPdfAddBlankPage() {
  if (!editPdfState.pdfDoc) return showToast('Muat PDF terlebih dahulu.', false);
  try {
    const { PDFDocument } = PDFLib;
    const doc = await PDFDocument.load(editPdfState.bytes.slice(0), { ignoreEncryption: true });
    const info = epPageInfo();
    const insertAt = editPdfState.currentPage; // after current (0-based index = current)
    doc.insertPage(insertAt, [info.w, info.h]);
    const bytes = await doc.save();
    editPdfState.bytes = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    editPdfState.pageCount = doc.getPageCount();
    editPdfState.annotations.forEach(a => { if (a.page > editPdfState.currentPage) a.page += 1; });
    const reloaded = await pdfjsLib.getDocument({ data: editPdfState.bytes.slice(0) }).promise;
    editPdfState.pdfDoc = reloaded;
    epPushHistory();
    await epRenderThumbs();
    await epRenderPage();
    epRenderLayers();
    showToast('Halaman kosong disisipkan.');
  } catch (err) {
    console.error(err);
    showToast('Gagal menambah halaman: ' + err.message, false);
  }
}

// ============================================================
// VIEW CONTROLS
// ============================================================
function editPdfGoHome() {
  if (editPdfState.pdfDoc) {
    editPdfState.dirty = editPdfState.annotations.length > 0;
    if (editPdfState.dirty && !confirm('Ada anotasi yang belum diunduh. Kembali ke beranda dan buang perubahan?')) return;
    epResetStudio();
  }
  switchView('dashboard');
}

// Reset seluruh progres Edit PDF (dipanggil saat kembali ke beranda).
function epResetStudio() {
  editPdfState.bytes = null;
  editPdfState.name = '';
  editPdfState.fileSize = 0;
  editPdfState.pdfDoc = null;
  editPdfState.pageCount = 0;
  editPdfState.currentPage = 1;
  editPdfState.zoom = 1.0;
  editPdfState.activeTool = 'select';
  editPdfState.selectedId = null;
  editPdfState.annotations = [];
  editPdfState.history = [];
  editPdfState.historyIndex = -1;
  editPdfState.dirty = false;
  editPdfState.pageInfo = {};
  editPdfState.imgCache = {};
  editPdfState.viewW = 0;
  editPdfState.viewH = 0;

  const thumbs = epEl('edit-thumbs'); if (thumbs) thumbs.innerHTML = '';
  const cnt = epEl('edit-page-count'); if (cnt) cnt.textContent = '0';
  const layers = epEl('edit-layers-list'); if (layers) layers.innerHTML = '';
  const props = epEl('edit-props-panel'); if (props) props.innerHTML = '';
  [['edit-pdf-canvas'], ['edit-annot-canvas']].forEach(([id]) => {
    const cv = epEl(id);
    if (cv) { const cx = cv.getContext('2d'); if (cx) cx.clearRect(0, 0, cv.width, cv.height); }
  });
  const ta = epEl('edit-text-inline'); if (ta) ta.classList.add('hidden');
  const rail = epEl('edit-rail'); if (rail) rail.classList.remove('is-open');

  epShowStage(false);
  epUpdateZoomLabel();
  epUpdateUndoRedo();
  const fi = epEl('edit-file-input');
  if (fi) fi.value = '';
}
function editPdfToggleFlatten(v) {
  editPdfState.flattenOnExport = !!v;
  if (!v && editPdfState.annotations.some(a => a.type === 'redact')) {
    showToast('Sensor tetap akan di-flatten otomatis demi keamanan.', false);
  }
  epRenderInspector();
}
function editPdfDrop(e) {
  e.preventDefault();
  const el = epEl('edit-empty');
  if (el) el.classList.remove('drag-over');
  const f = e.dataTransfer.files[0];
  if (f) loadEditPdfFile(f);
}

// ============================================================
// KEYBOARD
// ============================================================
function epHandleKey(e) {
  if (typeof state === 'undefined' || state.activeView !== 'edit-pdf') return;
  const t = e.target;
  const tag = (t && t.tagName ? t.tagName : '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable);

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    if (typing) return;
    e.preventDefault();
    if (e.shiftKey) editPdfRedo(); else editPdfUndo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    if (typing) return;
    e.preventDefault(); editPdfRedo(); return;
  }
  if (typing) return;

  if (e.key === 'Escape') {
    if (!epEl('edit-text-inline').classList.contains('hidden')) { epCommitInlineText(); return; }
    if (editPdfState.selectedId) { editPdfState.selectedId = null; epRedrawOverlay(); epRenderInspector(); epRenderLayers(); return; }
    if (editPdfState.activeTool !== 'select') { editPdfSetTool('select'); return; }
    editPdfGoHome();
    return;
  }

  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (editPdfState.selectedId) { e.preventDefault(); editPdfDeleteSelected(); }
    return;
  }

  if (e.key.startsWith('Arrow') && editPdfState.selectedId) {
    e.preventDefault();
    const a = epGetSelected();
    if (!a) return;
    const step = e.shiftKey ? 10 : 1;
    const dx = step / (editPdfState.viewW || 1);
    const dy = step / (editPdfState.viewH || 1);
    if (e.key === 'ArrowLeft') a.x -= dx;
    if (e.key === 'ArrowRight') a.x += dx;
    if (e.key === 'ArrowUp') a.y -= dy;
    if (e.key === 'ArrowDown') a.y += dy;
    if (a.type === 'draw' && a.points) {
      const ox = e.key === 'ArrowLeft' ? -dx : e.key === 'ArrowRight' ? dx : 0;
      const oy = e.key === 'ArrowUp' ? -dy : e.key === 'ArrowDown' ? dy : 0;
      a.points.forEach(p => { p.x += ox; p.y += oy; });
    }
    epMarkDirty();
    epRedrawOverlay();
    return;
  }

  const k = e.key.toLowerCase();
  if (['v', 't', 'h', 'd', 'r', 'x', 'i', 's'].includes(k)) {
    const map = { v: 'select', t: 'text', h: 'highlight', d: 'draw', r: 'shape', x: 'redact', i: 'image', s: 'stamp' };
    e.preventDefault();
    editPdfSetTool(map[k]);
    return;
  }
  if (e.key === '+' || e.key === '=') { e.preventDefault(); editPdfZoom(0.1); }
  if (e.key === '-' || e.key === '_') { e.preventDefault(); editPdfZoom(-0.1); }
  if (e.key === '0') { e.preventDefault(); editPdfState.zoom = 1; epUpdateZoomLabel(); epRenderPage(); }
}

// ============================================================
// EXPORT
// ============================================================
async function epEnsureImages() {
  const imgs = editPdfState.annotations.filter(a => a.type === 'image' && a.dataUrl);
  await Promise.all(imgs.map(a => new Promise(resolve => {
    if (editPdfState.imgCache[a.dataUrl]) return resolve();
    const im = new Image();
    im.onload = () => { editPdfState.imgCache[a.dataUrl] = im; resolve(); };
    im.onerror = () => resolve();
    im.src = a.dataUrl;
  })));
}

function epFontKey(a) {
  return `${a.fontFamily}|${a.bold ? 1 : 0}|${a.italic ? 1 : 0}`;
}
async function epGetPdfFont(doc, a, cache, StandardFonts) {
  const key = epFontKey(a);
  if (cache[key]) return cache[key];
  const fam = a.fontFamily || 'Helvetica';
  let name;
  if (fam === 'TimesRoman') {
    name = a.bold && a.italic ? StandardFonts.TimesRomanBoldItalic
      : a.bold ? StandardFonts.TimesRomanBold
        : a.italic ? StandardFonts.TimesRomanItalic : StandardFonts.TimesRoman;
  } else if (fam === 'Courier') {
    name = a.bold && a.italic ? StandardFonts.CourierBoldOblique
      : a.bold ? StandardFonts.CourierBold
        : a.italic ? StandardFonts.CourierOblique : StandardFonts.Courier;
  } else {
    name = a.bold && a.italic ? StandardFonts.HelveticaBoldOblique
      : a.bold ? StandardFonts.HelveticaBold
        : a.italic ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica;
  }
  const f = await doc.embedFont(name);
  cache[key] = f;
  return f;
}

function epStampDataUrl(a) {
  const ratio = a.h / a.w;
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = Math.max(120, Math.round(640 * ratio));
  const ctx = c.getContext('2d');
  epDrawStamp(ctx, a, 0, 0, c.width, c.height, 1);
  return c.toDataURL('image/png');
}

async function epDrawVectorAnnotation(outDoc, page, a, fontCache, PL) {
  const { rgb, degrees, StandardFonts } = PL;
  const { width: pw, height: ph } = page.getSize();
  const x = a.x * pw, w = a.w * pw, h = a.h * ph;
  const y = ph - (a.y * ph) - h; // flip Y

  if (a.type === 'highlight') {
    page.drawRectangle({ x, y, width: w, height: h, color: rgb(hexToRgb01(a.color).r, hexToRgb01(a.color).g, hexToRgb01(a.color).b), opacity: a.opacity != null ? a.opacity : 0.5 });
    return;
  }
  if (a.type === 'redact') {
    page.drawRectangle({ x, y, width: w, height: h, color: rgb(0.06, 0.09, 0.16) });
    return;
  }
  if (a.type === 'text') {
    if (a.whiteout) page.drawRectangle({ x, y, width: w, height: h, color: rgb(1, 1, 1) });
    const font = await epGetPdfFont(outDoc, a, fontCache, StandardFonts);
    const size = a.fontSize || 13;
    const c = hexToRgb01(a.color || '#1E1B4B');
    const lines = wrapForPdf(font, a.text || '', size, Math.max(5, w - 2));
    const lh = size * 1.25;
    const topY = ph - a.y * ph;
    lines.forEach((ln, i) => {
      const tw = font.widthOfTextAtSize(ln, size);
      let tx = x;
      if (a.align === 'center') tx = x + (w - tw) / 2;
      if (a.align === 'right') tx = x + w - tw;
      page.drawText(ln, { x: tx, y: topY - size * 0.95 - i * lh, size, font, color: rgb(c.r, c.g, c.b) });
    });
    return;
  }
  if (a.type === 'draw' && a.points && a.points.length) {
    const c = hexToRgb01(a.color || '#2563EB');
    const th = Math.max(0.6, (a.strokeWidth || 2.5) * 0.75);
    const pts = a.points.map(p => ({ x: p.x * pw, y: ph - p.y * ph }));
    for (let i = 1; i < pts.length; i++) {
      page.drawLine({ start: pts[i - 1], end: pts[i], thickness: th, color: rgb(c.r, c.g, c.b), lineCap: 1 });
    }
    return;
  }
  if (a.type === 'shape') {
    const c = hexToRgb01(a.strokeColor || '#2563EB');
    const sw = Math.max(0.6, (a.strokeWidth || 2.5) * 0.75);
    if (a.shapeType === 'line' || a.shapeType === 'arrow') {
      const p1 = { x: a.x * pw, y: ph - a.y * ph };
      const p2 = { x: (a.x + a.w) * pw, y: ph - (a.y + a.h) * ph };
      page.drawLine({ start: p1, end: p2, thickness: sw, color: rgb(c.r, c.g, c.b), lineCap: 1 });
      if (a.shapeType === 'arrow') {
        const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const len = Math.max(6, sw * 3.4);
        page.drawLine({ start: p2, end: { x: p2.x - len * Math.cos(ang - Math.PI / 6), y: p2.y - len * Math.sin(ang - Math.PI / 6) }, thickness: sw, color: rgb(c.r, c.g, c.b) });
        page.drawLine({ start: p2, end: { x: p2.x - len * Math.cos(ang + Math.PI / 6), y: p2.y - len * Math.sin(ang + Math.PI / 6) }, thickness: sw, color: rgb(c.r, c.g, c.b) });
      }
    } else {
      const fill = a.fillColor && a.fillColor !== 'transparent' ? hexToRgb01(a.fillColor) : null;
      page.drawRectangle({
        x, y, width: w, height: h,
        borderColor: rgb(c.r, c.g, c.b), borderWidth: sw,
        color: fill ? rgb(fill.r, fill.g, fill.b) : undefined,
      });
    }
    return;
  }
  if (a.type === 'image' && a.dataUrl) {
    const png = await outDoc.embedPng(a.dataUrl);
    page.drawImage(png, { x, y, width: w, height: h });
    return;
  }
  if (a.type === 'stamp') {
    const png = await outDoc.embedPng(epStampDataUrl(a));
    page.drawImage(png, { x, y, width: w, height: h });
    return;
  }
}

async function epCompositePage(outDoc, pageIndex, anns, PL) {
  const page = await editPdfState.pdfDoc.getPage(pageIndex);
  const vp = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const info = editPdfState.pageInfo[pageIndex] || { w: vp.width / 2, h: vp.height / 2, rotation: page.rotate || 0 };
  anns.forEach(a => epDrawAnnotation(ctx, a, canvas.width, canvas.height, false, info));
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const jpg = await outDoc.embedJpg(dataUrl);
  const p = outDoc.addPage([canvas.width, canvas.height]);
  p.drawImage(jpg, { x: 0, y: 0, width: canvas.width, height: canvas.height });
}

async function exportEditedPdf() {
  if (!editPdfState.pdfDoc) return showToast('Muat PDF terlebih dahulu.', false);
  const visible = editPdfState.annotations.filter(a => !a.hidden);
  if (!visible.length) return showToast('Belum ada anotasi untuk diekspor.', false);
  epCommitInlineText();

  const btn = epEl('edit-btn-export');
  const old = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Memproses…'; }
  showToast('Menyiapkan PDF…');

  try {
    await epEnsureImages();
    const PL = PDFLib;
    const { PDFDocument } = PL;
    const src = await PDFDocument.load(editPdfState.bytes.slice(0), { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const fontCache = {};

    for (let i = 1; i <= editPdfState.pageCount; i++) {
      const pageAnns = visible.filter(a => a.page === i);
      const srcPage = src.getPage(i - 1);
      const rot = (srcPage.getRotation && srcPage.getRotation().angle) || 0;
      const hasRedact = pageAnns.some(a => a.type === 'redact');

      if (!pageAnns.length) {
        const [cp] = await out.copyPages(src, [i - 1]);
        out.addPage(cp);
        continue;
      }

      const mustFlatten = editPdfState.flattenOnExport || hasRedact || (rot % 360 !== 0);
      if (mustFlatten) {
        await epCompositePage(out, i, pageAnns, PL);
      } else {
        const [cp] = await out.copyPages(src, [i - 1]);
        const added = out.addPage(cp);
        for (const a of pageAnns) {
          try { await epDrawVectorAnnotation(out, added, a, fontCache, PL); }
          catch (e) { console.warn('vector annot skip', a.type, e); }
        }
      }
    }

    const bytes = await out.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), tsName('Edit_PDF', 'pdf'));
    editPdfState.dirty = false;
    showToast('PDF berhasil disimpan & diunduh.');
  } catch (err) {
    console.error(err);
    showToast('Gagal mengekspor: ' + err.message, false);
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = old; }
  }
}