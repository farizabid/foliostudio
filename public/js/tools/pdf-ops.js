/* FolioStudio MultiTools — PDF Operations
 * Merge, Split, Organize, Compress, PDF<->Img, Watermark, PageNum, Rotate, Protect, Extract.
 */

// ==========================================
// 7. PDF TOOL DISPATCH
// ==========================================
const PDF_TOOL_META = {
  merge: { title: 'Gabung PDF', action: 'Gabungkan' },
  split: { title: 'Pisah Halaman', action: 'Pisahkan' },
  organize: { title: 'Atur Halaman', action: 'Simpan PDF' },
  compress: { title: 'Kompres Ukuran', action: 'Kompres' },
  pdf2img: { title: 'PDF ke Gambar', action: 'Ekstrak Gambar' },
  img2pdf: { title: 'Gambar ke PDF', action: 'Buat PDF' },
  watermark: { title: 'Watermark', action: 'Terapkan' },
  pagenum: { title: 'Nomor Halaman', action: 'Terapkan' },
  rotate: { title: 'Putar Halaman', action: 'Putar' },
  protect: { title: 'Proteksi Sandi', action: 'Terapkan' },
  extract: { title: 'Ekstrak Teks', action: 'Ekstrak' },
};

function openPdfTool(id) {
  const meta = PDF_TOOL_META[id] || { title: 'Alat PDF', action: 'Proses' };
  document.getElementById('pdf-title').textContent = meta.title;
  const actionBtn = document.getElementById('pdf-action-btn');
  actionBtn.textContent = meta.action;

  const paper = document.getElementById('pdf-paper');
  paper.style.maxWidth = '440px';
  paper.style.minHeight = '480px';
  paper.style.boxShadow = '';
  document.getElementById('pdf-extra').classList.add('hidden');
  document.getElementById('pdf-extra').innerHTML = '';
  document.getElementById('pdf-paper').style.background = '#fff';
  pdfSetNav(true);

  const inspector = document.getElementById('pdf-inspector');
  document.getElementById('pdf-file-name').textContent = '';
  document.getElementById('pdf-page-label').textContent = 'Hal 1 / 1';

  // size + action per tool
  switch (id) {
    case 'merge': return setupMerge(inspector, actionBtn);
    case 'split': return setupSplit(inspector, actionBtn);
    case 'organize': return setupOrganize(inspector, actionBtn);
    case 'compress': return setupCompress(inspector, actionBtn);
    case 'pdf2img': return setupPdf2img(inspector, actionBtn);
    case 'img2pdf': return setupImg2pdf(inspector, actionBtn);
    case 'watermark': return setupWatermark(inspector, actionBtn);
    case 'pagenum': return setupPagenum(inspector, actionBtn);
    case 'rotate': return setupRotate(inspector, actionBtn);
    case 'protect': return setupProtect(inspector, actionBtn);
    case 'extract': return setupExtract(inspector, actionBtn);
  }
}

// file picker snippet for single-file tools
function pickerHtml(onchange) {
  return `<div>
    <div class="inspector-label" style="margin-bottom:8px;">Berkas PDF</div>
    <label class="btn-outline" style="width:100%;cursor:pointer;">
      Pilih Berkas
      <input type="file" accept="application/pdf" class="hidden" onchange="${onchange}">
    </label>
  </div>`;
}

async function pdfSingleFileLoad(file, afterLoad) {
  if (!file) return;
  try {
    await loadPdfIntoEngine(file);
    switchView('pdf');
    await pdfRenderPreview();
    if (afterLoad) afterLoad();
  } catch (err) {
    console.error(err);
    showToast('Gagal membaca PDF: ' + err.message, false);
  }
}

// ---------- MERGE ----------
function setupMerge(inspector, actionBtn) {
  pdfEngine.doc = null;
  mergeFiles = [];
  mergeFileDocs = new Map();
  document.getElementById('pdf-empty').classList.remove('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  inspector.innerHTML = `
    <div class="inspector-top">
      <div>
        <div class="inspector-label" style="margin-bottom:8px;">Berkas PDF</div>
        <label class="btn-outline" style="width:100%;cursor:pointer;">
          Tambah Berkas
          <input type="file" multiple accept="application/pdf" class="hidden" onchange="addMergeFiles(this.files)">
        </label>
      </div>
      <ul class="file-list" id="merge-file-list"></ul>
    </div>
    <div class="panel-note">Seret kartu untuk mengatur urutan sebelum digabungkan.</div>`;
  renderMergeList();
  actionBtn.onclick = runMerge;
  switchView('pdf');
  renderMergePreview();
}

function addMergeFiles(files) {
  [...files].forEach(f => {
    const ok = f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
    if (ok) mergeFiles.push(f);
  });
  renderMergeList();
  renderMergePreview();
  const listEl = document.getElementById('merge-file-list');
  if (listEl && mergeFiles.length) showToast(`${mergeFiles.length} berkas dalam daftar.`);
}

function renderMergeList() {
  const list = document.getElementById('merge-file-list');
  if (!list) return;
  list.innerHTML = mergeFiles.map((f, i) => `
    <li class="file-item" draggable="true" data-idx="${i}"
        ondragstart="mergeDragStart(${i}, event)" ondragover="mergeDragOver(event)"
        ondrop="mergeDrop(${i}, event)" ondragend="mergeDragEnd(event)">
      <span class="file-item-name" style="gap:6px;">
        <span class="grab-handle">${svgIcon('organize')}</span>
        <span>${i + 1}. ${f.name}</span>
      </span>
      <span style="display:flex;align-items:center;gap:8px;">
        <span class="file-item-size">${fmtSize(f.size)}</span>
        <button class="file-item-x" onclick="event.stopPropagation();removeMergeFile(${i})" title="Hapus">
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </span>
    </li>`).join('') || '<li style="font-size:11px;color:var(--muted);padding:8px;">Belum ada berkas.</li>';
}

function removeMergeFile(i) {
  const f = mergeFiles[i];
  if (f) mergeFileDocs.delete(f);
  mergeFiles.splice(i, 1);
  renderMergeList();
  renderMergePreview();
}

// --- drag reorder ---
function mergeDragStart(i, e) {
  if (e && e.target && e.target.closest && e.target.closest('.merge-group-actions')) { e.preventDefault(); return; }
  mergeDragIndex = i;
  if (e && e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(i)); } catch (_) {} }
  if (e && e.currentTarget) { e.currentTarget.classList.add('dragging'); if (e.currentTarget.tagName === 'LI') e.currentTarget.style.opacity = '0.5'; }
}
function mergeDragOver(e) { if (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'; } }
function mergeDragEnter(e) { if (e && e.currentTarget && e.currentTarget.classList && e.currentTarget.classList.contains('merge-group')) e.currentTarget.classList.add('drag-over'); }
function mergeDragLeave(e) { if (e && e.currentTarget && e.currentTarget.classList && e.currentTarget.classList.contains('merge-group')) e.currentTarget.classList.remove('drag-over'); }
function mergeDrop(i, e) {
  if (e) e.preventDefault();
  let from = mergeDragIndex;
  if (from == null && e && e.dataTransfer) from = Number(e.dataTransfer.getData('text/plain'));
  mergeDragIndex = null;
  if (from == null || isNaN(from) || from === i || from < 0 || from >= mergeFiles.length) { renderMergeList(); renderMergePreview(); return; }
  const [m] = mergeFiles.splice(from, 1);
  mergeFiles.splice(i, 0, m);
  renderMergeList();
  renderMergePreview();
}
function mergeDragEnd(e) {
  mergeDragIndex = null;
  if (e && e.currentTarget) { e.currentTarget.classList.remove('dragging'); e.currentTarget.style.opacity = '1'; }
  document.querySelectorAll('.merge-group.drag-over').forEach(el => el.classList.remove('drag-over'));
}
function mergeMoveFile(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= mergeFiles.length) return;
  const [m] = mergeFiles.splice(i, 1);
  mergeFiles.splice(j, 0, m);
  renderMergeList();
  renderMergePreview();
}

// --- live preview of queued pages ---
async function renderMergePreview() {
  const extra = document.getElementById('pdf-extra');
  const paper = document.getElementById('pdf-paper');
  const empty = document.getElementById('pdf-empty');
  const single = document.getElementById('pdf-preview');
  const cap = document.getElementById('pdf-caption');
  if (!extra) return;

  if (!mergeFiles.length) {
    extra.classList.add('hidden');
    extra.innerHTML = '';
    if (empty) empty.classList.remove('hidden');
    if (single) single.classList.add('hidden');
    if (paper) { paper.style.maxWidth = '440px'; paper.style.minHeight = '480px'; paper.style.background = '#fff'; paper.style.boxShadow = ''; }
    if (cap) cap.textContent = 'A4 Portrait • 210 × 297 mm';
    pdfSetNav(true);
    return;
  }

  if (window.pdfjsLib && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js';
  }
  if (paper) { paper.style.maxWidth = '900px'; paper.style.minHeight = 'auto'; paper.style.background = 'transparent'; paper.style.boxShadow = 'none'; }
  if (empty) empty.classList.add('hidden');
  if (single) single.classList.add('hidden');
  extra.classList.remove('hidden');
  pdfSetNav(false);

  extra.innerHTML = '<div class="merge-groups" id="merge-groups"></div><div class="thumb-empty hidden" id="merge-empty-state"><span class="spinner"></span> Menyiapkan pratinjau...</div>';
  const host = document.getElementById('merge-groups');
  const jobs = [];
  let total = 0;
  for (let fi = 0; fi < mergeFiles.length; fi++) {
    const f = mergeFiles[fi];
    let doc = mergeFileDocs.get(f);
    if (!doc) {
      try {
        doc = await pdfjsLib.getDocument({ data: (await f.arrayBuffer()).slice(0) }).promise;
        mergeFileDocs.set(f, doc);
      } catch (err) {
        console.warn('Pratinjau gagal:', f.name, err);
        continue;
      }
    }
    const group = document.createElement('div');
    group.className = 'merge-group';
    group.draggable = true;
    group.dataset.idx = fi;
    group.setAttribute('ondragstart', `mergeDragStart(${fi}, event)`);
    group.setAttribute('ondragover', 'mergeDragOver(event)');
    group.setAttribute('ondragenter', 'mergeDragEnter(event)');
    group.setAttribute('ondragleave', 'mergeDragLeave(event)');
    group.setAttribute('ondrop', `mergeDrop(${fi}, event)`);
    group.setAttribute('ondragend', 'mergeDragEnd(event)');
    group.innerHTML = `
      <div class="merge-group-head">
        <span class="grab-handle">${svgIcon('organize')}</span>
        <span class="merge-group-badge">#${fi + 1}</span>
        <span class="merge-group-name" title="${f.name}">${f.name}</span>
        <span class="merge-group-meta">${doc.numPages} hal · ${fmtSize(f.size)}</span>
        <span class="merge-group-actions">
          <button type="button" onclick="event.stopPropagation();mergeMoveFile(${fi}, -1)" title="Geser ke kiri"${fi === 0 ? ' disabled' : ''}>←</button>
          <button type="button" onclick="event.stopPropagation();mergeMoveFile(${fi}, 1)" title="Geser ke kanan"${fi === mergeFiles.length - 1 ? ' disabled' : ''}>→</button>
          <button type="button" onclick="event.stopPropagation();removeMergeFile(${fi})" title="Hapus berkas">×</button>
        </span>
      </div>
      <div class="thumb-grid"></div>`;
    host.appendChild(group);
    const grid = group.querySelector('.thumb-grid');
    for (let pj = 1; pj <= doc.numPages; pj++) {
      total++;
      const card = document.createElement('div');
      card.className = 'thumb-card';
      card.innerHTML = `
        <div class="thumb-index">${pj}</div>
        <canvas width="120" height="160"></canvas>
        <div class="thumb-bar">
          <span>Hal ${pj} / ${doc.numPages}</span>
        </div>`;
      grid.appendChild(card);
      jobs.push({ canvas: card.querySelector('canvas'), doc, pj });
    }
  }

  const emptyState = document.getElementById('merge-empty-state');
  if (emptyState) emptyState.classList.add('hidden');
  if (!jobs.length) {
    if (cap) cap.textContent = 'Tidak ada halaman yang bisa dipratinjau';
    return;
  }
  await Promise.all(jobs.map(j => renderPageToCanvas(j.doc, j.pj, j.canvas, 150).catch(() => {})));
  if (cap) cap.textContent = `${total} halaman • ${mergeFiles.length} berkas siap digabung`;
}

async function runMerge() {
  if (mergeFiles.length < 2) return showToast('Pilih minimal dua berkas PDF.', false);
  if (!window.PDFLib) return showToast('Pustaka pdf-lib tidak termuat.', false);
  showToast('Menggabungkan berkas...');
  try {
    const { PDFDocument } = PDFLib;
    const out = await PDFDocument.create();
    for (const f of mergeFiles) {
      const src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach(p => out.addPage(p));
    }
    downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), tsName('Gabungan', 'pdf'));
    showToast('Dokumen PDF berhasil digabungkan.');
  } catch (err) { console.error(err); showToast('Gagal menggabungkan: ' + err.message, false); }
}

// ---------- SPLIT ----------
function setupSplit(inspector, actionBtn) {
  pdfEngine.doc = null;
  document.getElementById('pdf-empty').classList.remove('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0])')}
      <div class="form-group">
        <label class="form-label">Rentang Halaman</label>
        <input type="text" class="form-input mono" id="split-range" value="1-3, 5" placeholder="Contoh: 1-3, 5, 8-10">
        <div class="form-hint">Pisahkan rentang dengan koma. Gunakan tanda hubung untuk rentang.</div>
      </div>
    </div>
    <div class="panel-note">Hasil berupa dokumen baru berisi halaman terpilih.</div>`;
  actionBtn.onclick = runSplit;
  switchView('pdf');
}

function parseRanges(str, max) {
  const set = new Set();
  str.split(',').forEach(part => {
    part = part.trim();
    if (!part) return;
    const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      let a = parseInt(m[1]), b = parseInt(m[2]);
      if (a > b) [a, b] = [b, a];
      for (let i = a; i <= b; i++) if (i >= 1 && i <= max) set.add(i - 1);
    } else if (/^\d+$/.test(part)) {
      const p = parseInt(part);
      if (p >= 1 && p <= max) set.add(p - 1);
    }
  });
  return [...set].sort((a, b) => a - b);
}

async function runSplit() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  const idx = parseRanges(document.getElementById('split-range').value, pdfEngine.pageCount);
  if (!idx.length) return showToast('Rentang halaman tidak valid.', false);
  try {
    const { PDFDocument } = PDFLib;
    const src = await PDFDocument.load(pdfEngine.bytes.slice(0), { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, idx);
    pages.forEach(p => out.addPage(p));
    downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), tsName('Pisah', 'pdf'));
    showToast(`${idx.length} halaman berhasil diekstrak.`);
  } catch (err) { console.error(err); showToast('Gagal memisah: ' + err.message, false); }
}

// ---------- ORGANIZE ----------
function setupOrganize(inspector, actionBtn) {
  pdfEngine.doc = null;
  organizePages = [];
  document.getElementById('pdf-empty').classList.add('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  const extra = document.getElementById('pdf-extra');
  extra.classList.add('hidden');
  const paper = document.getElementById('pdf-paper');
  paper.style.maxWidth = '760px';
  paper.style.minHeight = 'auto';
  paper.style.background = 'transparent';
  paper.style.boxShadow = 'none';
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0], buildOrganizeThumbs)')}
      <div class="panel-note">Seret kartu untuk mengubah urutan, ikon putar untuk memutar 90°, ikon silang untuk menandai hapus.</div>
    </div>`;
  actionBtn.onclick = runOrganize;
  switchView('pdf');
}

async function buildOrganizeThumbs() {
  organizePages = Array.from({ length: pdfEngine.pageCount }, (_, i) => ({ page: i + 1, rotate: 0, deleted: false }));
  await renderOrganizeGrid();
}

async function renderOrganizeGrid() {
  const extra = document.getElementById('pdf-extra');
  paper_showExtra();
  extra.innerHTML = `<div class="thumb-grid" id="organize-grid"></div>`;
  const grid = document.getElementById('organize-grid');
  grid.innerHTML = organizePages.map((p, i) => `
    <div class="thumb-card organize-card" id="thumb-${i}" draggable="true" data-idx="${i}"
         ondragstart="organizeDragStart(${i}, event)" ondragover="organizeDragOver(event)"
         ondragenter="organizeDragEnter(event)" ondragleave="organizeDragLeave(event)"
         ondrop="organizeDrop(${i}, event)" ondragend="organizeDragEnd(event)"
         style="opacity:${p.deleted ? '0.35' : '1'};cursor:grab;">
      <div class="thumb-index">${i + 1}</div>
      <canvas width="120" height="160"></canvas>
      <div class="thumb-bar">
        <span>Hal ${p.page}</span>
        <span style="display:flex;gap:6px;">
          <button onclick="event.stopPropagation();organizeMove(${i}, -1)" title="Geser ke kiri">←</button>
          <button onclick="event.stopPropagation();organizeMove(${i}, 1)" title="Geser ke kanan">→</button>
          <button onclick="event.stopPropagation();rotateThumb(${i})" title="Putar">${svgIcon('rotate')}</button>
          <button onclick="event.stopPropagation();toggleThumb(${i})" title="Hapus">${svgIcon('split')}</button>
        </span>
      </div>
    </div>`).join('');
  for (let i = 0; i < organizePages.length; i++) {
    const canvas = grid.querySelector(`#thumb-${i} canvas`);
    await renderPageToCanvas(pdfEngine.doc, organizePages[i].page, canvas, 150);
    if (organizePages[i].rotate) canvas.style.transform = `rotate(${organizePages[i].rotate}deg)`;
  }
  document.getElementById('pdf-caption').textContent = `${pdfEngine.pageCount} Halaman • ${pdfEngine.name}`;
}

function organizeDragStart(i, e) {
  if (e && e.target && e.target.closest && e.target.closest('.thumb-bar')) { e.preventDefault(); return; }
  organizeDragIndex = i;
  if (e && e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(i)); } catch (_) {} }
  if (e && e.currentTarget) e.currentTarget.style.opacity = '0.5';
}
function organizeDragOver(e) { if (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'; } }
function organizeDragEnter(e) { if (e && e.currentTarget) e.currentTarget.style.borderColor = '#4F46E5'; }
function organizeDragLeave(e) { if (e && e.currentTarget) e.currentTarget.style.borderColor = ''; }
function organizeDrop(i, e) {
  if (e) e.preventDefault();
  let from = organizeDragIndex;
  if (from == null && e && e.dataTransfer) from = Number(e.dataTransfer.getData('text/plain'));
  organizeDragIndex = null;
  if (from == null || isNaN(from) || from === i) { renderOrganizeGrid(); return; }
  const [m] = organizePages.splice(from, 1);
  organizePages.splice(i, 0, m);
  renderOrganizeGrid();
}
function organizeDragEnd(e) {
  organizeDragIndex = null;
  if (e && e.currentTarget) { e.currentTarget.style.opacity = '1'; e.currentTarget.style.borderColor = ''; }
}
function organizeMove(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= organizePages.length) return;
  const [m] = organizePages.splice(i, 1);
  organizePages.splice(j, 0, m);
  renderOrganizeGrid();
}

function paper_showExtra() {
  document.getElementById('pdf-extra').classList.remove('hidden');
  document.getElementById('pdf-empty').classList.add('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
}

function rotateThumb(i) {
  const canvas = document.querySelector(`#thumb-${i} canvas`);
  organizePages[i].rotate = (organizePages[i].rotate + 90) % 360;
  canvas.style.transform = `rotate(${organizePages[i].rotate}deg)`;
}

function toggleThumb(i) {
  organizePages[i].deleted = !organizePages[i].deleted;
  const card = document.getElementById('thumb-' + i);
  card.style.opacity = organizePages[i].deleted ? '0.35' : '1';
}

async function runOrganize() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  const active = organizePages.filter(p => !p.deleted);
  if (!active.length) return showToast('Minimal satu halaman harus tersisa.', false);
  try {
    const { PDFDocument, degrees } = PDFLib;
    const src = await PDFDocument.load(pdfEngine.bytes.slice(0), { ignoreEncryption: true });
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, active.map(p => p.page - 1));
    copied.forEach((pg, i) => {
      const add = active[i].rotate;
      if (add) pg.setRotation(degrees((pg.getRotation().angle + add) % 360));
      out.addPage(pg);
    });
    downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), tsName('Atur_Halaman', 'pdf'));
    showToast(`${active.length} halaman disimpan.`);
  } catch (err) { console.error(err); showToast('Gagal menyusun: ' + err.message, false); }
}

// ---------- COMPRESS ----------
function setupCompress(inspector, actionBtn) {
  pdfEngine.doc = null;
  document.getElementById('pdf-empty').classList.remove('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0])')}
      <div class="form-group">
        <label class="form-label">Tingkat Kompresi</label>
        <select class="form-input" id="compress-level">
          <option value="light">Ringan — kualitas tinggi</option>
          <option value="medium" selected>Sedang — seimbang</option>
          <option value="extreme">Ekstrem — ukuran terkecil</option>
        </select>
      </div>
    </div>
    <div class="panel-note">Halaman akan dirasterisasi agar ukuran berkas turun signifikan. Teks tidak lagi dapat diseleksi.</div>`;
  actionBtn.onclick = runCompress;
  switchView('pdf');
}

const COMPRESS_PRESETS = {
  light: { quality: 0.85, scale: 1.6 },
  medium: { quality: 0.6, scale: 1.2 },
  extreme: { quality: 0.4, scale: 0.9 },
};

async function runCompress() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  const preset = COMPRESS_PRESETS[document.getElementById('compress-level').value] || COMPRESS_PRESETS.medium;
  showToast('Mengompres dokumen...');
  try {
    const { PDFDocument } = PDFLib;
    const out = await PDFDocument.create();
    for (let i = 1; i <= pdfEngine.pageCount; i++) {
      const page = await pdfEngine.doc.getPage(i);
      const vp = page.getViewport({ scale: preset.scale });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width; canvas.height = vp.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      const jpg = await out.embedJpg(canvas.toDataURL('image/jpeg', preset.quality));
      const p = out.addPage([vp.width, vp.height]);
      p.drawImage(jpg, { x: 0, y: 0, width: vp.width, height: vp.height });
    }
    const rasterBytes = await out.save();

    // Lossless re-save alternatif (tanpa rasterisasi). Tidak selalu lebih kecil,
    // tetapi untuk PDF berbasis teks/vektor sering jauh lebih efisien.
    let losslessBytes = null;
    try {
      const src = await PDFDocument.load(pdfEngine.bytes.slice(0), { ignoreEncryption: true });
      losslessBytes = await src.save({ useObjectStreams: true });
    } catch (e) { /* lewati bila gagal */ }

    const rasterSize = rasterBytes.length;
    const losslessSize = losslessBytes ? losslessBytes.length : Infinity;
    const origSize = pdfEngine.bytes ? pdfEngine.bytes.byteLength : 0;

    // Pilih hasil terkecil antara rasterisasi dan re-save lossless.
    let best = { size: rasterSize, bytes: rasterBytes };
    if (losslessSize < best.size) best = { size: losslessSize, bytes: losslessBytes };

    // Jangan pernah mengunduh hasil yang lebih besar dari berkas asli.
    if (origSize && best.size >= origSize) {
      showToast(`Berkas sudah optimal (${fmtSize(origSize)}). Ukuran asli dipertahankan agar tidak membesar.`, false);
      return;
    }
    downloadBlob(new Blob([best.bytes], { type: 'application/pdf' }), tsName('Kompres', 'pdf'));
    showToast(`Selesai. ${origSize ? fmtSize(origSize) + ' → ' : 'Ukuran baru: '}${fmtSize(best.size)}.`);
  } catch (err) { console.error(err); showToast('Gagal mengompres: ' + err.message, false); }
}

// ---------- PDF TO IMAGE ----------
function setupPdf2img(inspector, actionBtn) {
  pdfEngine.doc = null;
  document.getElementById('pdf-empty').classList.remove('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0])')}
      <div class="form-group">
        <label class="form-label">Format</label>
        <select class="form-input" id="p2i-format">
          <option value="image/png">PNG (tajam)</option>
          <option value="image/jpeg">JPG (kecil)</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Resolusi (DPI)</label>
        <select class="form-input" id="p2i-dpi">
          <option value="96">96 DPI</option>
          <option value="150" selected>150 DPI</option>
          <option value="300">300 DPI</option>
        </select>
      </div>
    </div>
    <div class="panel-note">Semua halaman diunduh sebagai satu berkas ZIP.</div>`;
  actionBtn.onclick = runPdf2img;
  switchView('pdf');
}

async function runPdf2img() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  if (!window.JSZip) return showToast('Pustaka ZIP tidak termuat.', false);
  const format = document.getElementById('p2i-format').value;
  const dpi = parseInt(document.getElementById('p2i-dpi').value);
  const scale = dpi / 72;
  const ext = format === 'image/png' ? 'png' : 'jpg';
  showToast('Mengekstrak gambar...');
  try {
    const zip = new JSZip();
    const base = pdfEngine.name.replace(/\.[^/.]+$/, '');
    for (let i = 1; i <= pdfEngine.pageCount; i++) {
      const page = await pdfEngine.doc.getPage(i);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width; canvas.height = vp.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      const dataUrl = canvas.toDataURL(format, 0.92);
      zip.file(`${base}_hal_${String(i).padStart(3, '0')}.${ext}`, dataUrl.split(',')[1], { base64: true });
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, tsName('Gambar', 'zip'));
    showToast(`${pdfEngine.pageCount} gambar berhasil diekstrak.`);
  } catch (err) { console.error(err); showToast('Gagal mengekstrak: ' + err.message, false); }
}

// ---------- IMAGE TO PDF ----------
function setupImg2pdf(inspector, actionBtn) {
  pdfEngine.doc = null;
  imageFiles = [];
  document.getElementById('pdf-empty').classList.add('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  const paper = document.getElementById('pdf-paper');
  paper.style.maxWidth = '760px';
  paper.style.minHeight = 'auto';
  paper.style.background = 'transparent';
  paper.style.boxShadow = 'none';
  inspector.innerHTML = `
    <div class="inspector-top">
      <div>
        <div class="inspector-label" style="margin-bottom:8px;">Gambar</div>
        <label class="btn-outline" style="width:100%;cursor:pointer;">
          Tambah Gambar
          <input type="file" multiple accept="image/*" class="hidden" onchange="addImageFiles(this.files)">
        </label>
      </div>
      <div class="form-group">
        <label class="form-label">Ukuran Halaman</label>
        <select class="form-input" id="i2p-size">
          <option value="fit" selected>Sesuai gambar</option>
          <option value="a4">A4 (210 × 297 mm)</option>
          <option value="letter">Letter</option>
        </select>
      </div>
      <ul class="file-list" id="img2pdf-list"></ul>
    </div>`;
  actionBtn.onclick = runImg2pdf;
  renderImg2pdfList();
  switchView('pdf');
}

function addImageFiles(files) {
  [...files].forEach(f => { if (f.type.startsWith('image/')) imageFiles.push(f); });
  renderImg2pdfList();
  renderImg2pdfThumbs();
}

function renderImg2pdfList() {
  const list = document.getElementById('img2pdf-list');
  if (!list) return;
  list.innerHTML = imageFiles.map((f, i) => `
    <li class="file-item">
      <span class="file-item-name"><span>${i + 1}. ${f.name}</span></span>
      <span style="display:flex;align-items:center;gap:8px;">
        <span class="file-item-size">${fmtSize(f.size)}</span>
        <button class="file-item-x" onclick="removeImageFile(${i})">
          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </span>
    </li>`).join('') || '<li style="font-size:11px;color:var(--muted);padding:8px;">Belum ada gambar.</li>';
}

function removeImageFile(i) { imageFiles.splice(i, 1); renderImg2pdfList(); renderImg2pdfThumbs(); }

async function renderImg2pdfThumbs() {
  const extra = document.getElementById('pdf-extra');
  if (!imageFiles.length) { extra.classList.add('hidden'); return; }
  paper_showExtra();
  extra.innerHTML = `<div class="thumb-grid" id="i2p-grid"></div>`;
  const grid = document.getElementById('i2p-grid');
  for (const f of imageFiles) {
    const url = URL.createObjectURL(f);
    const card = document.createElement('div');
    card.className = 'thumb-card';
    card.innerHTML = `<img src="${url}" style="width:100%;display:block;background:#fff;">`;
    grid.appendChild(card);
  }
  document.getElementById('pdf-caption').textContent = `${imageFiles.length} gambar siap digabung`;
}

async function runImg2pdf() {
  if (!imageFiles.length) return showToast('Tambah minimal satu gambar.', false);
  const sizeMode = document.getElementById('i2p-size').value;
  const PAGE = { a4: [595.28, 841.89], letter: [612, 792] };
  try {
    const { PDFDocument } = PDFLib;
    const out = await PDFDocument.create();
    for (const f of imageFiles) {
      const buf = new Uint8Array(await f.arrayBuffer());
      let img;
      try { img = f.type === 'image/png' ? await out.embedPng(buf) : await out.embedJpg(buf); }
      catch { img = await out.embedPng(await shrinkToPng(f)); }
      const iw = img.width, ih = img.height;
      if (sizeMode === 'fit') {
        const p = out.addPage([iw, ih]);
        p.drawImage(img, { x: 0, y: 0, width: iw, height: ih });
      } else {
        const [pw, ph] = PAGE[sizeMode];
        const p = out.addPage([pw, ph]);
        const margin = 24;
        const s = Math.min((pw - margin * 2) / iw, (ph - margin * 2) / ih);
        const w = iw * s, h = ih * s;
        p.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
      }
    }
    downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), tsName('Gambar_ke_PDF', 'pdf'));
    showToast('PDF berhasil dibuat dari gambar.');
  } catch (err) { console.error(err); showToast('Gagal membuat PDF: ' + err.message, false); }
}

function shrinkToPng(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob(b => b.arrayBuffer().then(resolve), 'image/png');
    };
    img.src = URL.createObjectURL(file);
  });
}

// ---------- WATERMARK ----------
function setupWatermark(inspector, actionBtn) {
  pdfEngine.doc = null;
  document.getElementById('pdf-empty').classList.remove('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0])')}
      <div class="form-group">
        <label class="form-label">Teks Watermark</label>
        <input type="text" class="form-input" id="wm-text" value="RAHASIA">
      </div>
      <div class="form-group">
        <label class="form-label">Transparansi</label>
        <input type="range" id="wm-opacity" min="0.05" max="0.6" step="0.05" value="0.15">
      </div>
      <div class="form-group">
        <label class="form-label">Kemiringan</label>
        <select class="form-input" id="wm-angle">
          <option value="0">0° (horizontal)</option>
          <option value="45" selected>45°</option>
          <option value="-45">-45°</option>
        </select>
      </div>
    </div>
    <div class="panel-note">Cap air diterapkan ke seluruh halaman dengan warna abu dan transparansi.</div>`;
  actionBtn.onclick = runWatermark;
  switchView('pdf');
}

async function runWatermark() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  const text = document.getElementById('wm-text').value || 'RAHASIA';
  const opacity = parseFloat(document.getElementById('wm-opacity').value);
  const angle = parseInt(document.getElementById('wm-angle').value);
  try {
    const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;
    const doc = await PDFDocument.load(pdfEngine.bytes.slice(0), { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    doc.getPages().forEach(page => {
      const { width, height } = page.getSize();
      const size = Math.min(width, height) / 6;
      const tw = font.widthOfTextAtSize(text, size);
      page.drawText(text, {
        x: width / 2 - (Math.cos(angle * Math.PI / 180) * tw) / 2,
        y: height / 2 - size / 2,
        size, font, color: rgb(0.4, 0.4, 0.4), opacity, rotate: degrees(angle),
      });
    });
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), tsName('Watermark', 'pdf'));
    showToast('Watermark berhasil diterapkan.');
  } catch (err) { console.error(err); showToast('Gagal memberi watermark: ' + err.message, false); }
}

// ---------- PAGE NUMBER ----------
function setupPagenum(inspector, actionBtn) {
  pdfEngine.doc = null;
  document.getElementById('pdf-empty').classList.remove('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0])')}
      <div class="form-group">
        <label class="form-label">Format</label>
        <select class="form-input" id="pn-format">
          <option value="Halaman X dari Y" selected>Halaman X dari Y</option>
          <option value="X">X</option>
          <option value="X / Y">X / Y</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Posisi</label>
        <select class="form-input" id="pn-pos">
          <option value="bottom-center" selected>Tengah bawah</option>
          <option value="bottom-right">Kanan bawah</option>
          <option value="bottom-left">Kiri bawah</option>
          <option value="top-center">Tengah atas</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Mulai Dari Nomor</label>
        <input type="number" class="form-input mono" id="pn-start" value="1" min="1">
      </div>
    </div>
    <div class="panel-note">Nomor halaman ditambahkan sebagai teks pada setiap lembar.</div>`;
  actionBtn.onclick = runPagenum;
  switchView('pdf');
}

async function runPagenum() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  const fmt = document.getElementById('pn-format').value;
  const pos = document.getElementById('pn-pos').value;
  const start = parseInt(document.getElementById('pn-start').value) || 1;
  try {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const doc = await PDFDocument.load(pdfEngine.bytes.slice(0), { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const total = pages.length;
    pages.forEach((page, i) => {
      const { width, height } = page.getSize();
      const n = start + i;
      const label = fmt.replace('X', String(n)).replace('Y', String(start + total - 1));
      const size = 10;
      const tw = font.widthOfTextAtSize(label, size);
      let x = width / 2 - tw / 2, y = 28;
      if (pos === 'bottom-right') { x = width - tw - 40; y = 28; }
      if (pos === 'bottom-left') { x = 40; y = 28; }
      if (pos === 'top-center') { x = width / 2 - tw / 2; y = height - 28; }
      page.drawText(label, { x, y, size, font, color: rgb(0.3, 0.3, 0.3) });
    });
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), tsName('Nomor_Halaman', 'pdf'));
    showToast('Nomor halaman berhasil ditambahkan.');
  } catch (err) { console.error(err); showToast('Gagal menambah nomor: ' + err.message, false); }
}

// ---------- ROTATE ----------
function setupRotate(inspector, actionBtn) {
  pdfEngine.doc = null;
  document.getElementById('pdf-empty').classList.remove('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0])')}
      <div class="form-group">
        <label class="form-label">Sudut Putar</label>
        <div class="chip-row" id="rotate-angle">
          <button class="chip" data-a="90">90°</button>
          <button class="chip" data-a="180">180°</button>
          <button class="chip" data-a="270">270°</button>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Terapkan Ke</label>
        <select class="form-input" id="rotate-scope">
          <option value="all" selected>Semua halaman</option>
          <option value="current">Halaman saat ini</option>
        </select>
      </div>
    </div>
    <div class="panel-note">Putaran ditambahkan di atas orientasi halaman yang ada.</div>`;
  const row = document.getElementById('rotate-angle');
  row.querySelector('.chip').style.borderColor = 'var(--obsidian)';
  row.querySelectorAll('.chip').forEach(btn => btn.onclick = () => {
    row.querySelectorAll('.chip').forEach(b => b.style.borderColor = 'var(--border-2)');
    btn.style.borderColor = 'var(--obsidian)';
    row.dataset.angle = btn.dataset.a;
  });
  row.dataset.angle = '90';
  actionBtn.onclick = runRotate;
  switchView('pdf');
}

async function runRotate() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  const angle = parseInt(document.getElementById('rotate-angle').dataset.angle || '90');
  const scope = document.getElementById('rotate-scope').value;
  try {
    const { PDFDocument, degrees } = PDFLib;
    const doc = await PDFDocument.load(pdfEngine.bytes.slice(0), { ignoreEncryption: true });
    const pages = doc.getPages();
    const targets = scope === 'current' ? [pages[pdfEngine.page - 1]] : pages;
    targets.forEach(p => p.setRotation(degrees((p.getRotation().angle + angle) % 360)));
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), tsName('Putar', 'pdf'));
    showToast('Halaman berhasil diputar.');
  } catch (err) { console.error(err); showToast('Gagal memutar: ' + err.message, false); }
}

// ---------- PROTECT ----------
function setupProtect(inspector, actionBtn) {
  pdfEngine.doc = null;
  document.getElementById('pdf-empty').classList.remove('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0])')}
      <div class="form-group">
        <label class="form-label">Kata Sandi</label>
        <input type="password" class="form-input mono" id="prot-pass" placeholder="Kata sandi pembuka">
      </div>
      <div class="form-group">
        <label class="form-label">Ulangi Kata Sandi</label>
        <input type="password" class="form-input mono" id="prot-pass2" placeholder="Ulangi kata sandi">
      </div>
    </div>
    <div class="panel-note">Enkripsi standar memerlukan pustaka tambahan. Tombol akan menyimpan dokumen dengan proteksi metadata dan memberi catatan jika enkripsi penuh tidak tersedia.</div>`;
  actionBtn.onclick = runProtect;
  switchView('pdf');
}

async function runProtect() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  const p1 = document.getElementById('prot-pass').value;
  const p2 = document.getElementById('prot-pass2').value;
  if (!p1) return showToast('Kata sandi tidak boleh kosong.', false);
  if (p1 !== p2) return showToast('Kata sandi tidak sama.', false);
  try {
    const { PDFDocument } = PDFLib;
    const doc = await PDFDocument.load(pdfEngine.bytes.slice(0), { ignoreEncryption: true });
    doc.setTitle(doc.getTitle() ? doc.getTitle() : pdfEngine.name);
    doc.setProducer('FolioStudio');
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), tsName('Dokumen', 'pdf'));
    showToast('Dokumen disimpan. Catatan: enkripsi sandi penuh belum aktif di pustaka ini.', false);
  } catch (err) { console.error(err); showToast('Gagal memproses: ' + err.message, false); }
}

// ---------- EXTRACT TEXT ----------
function setupExtract(inspector, actionBtn) {
  pdfEngine.doc = null;
  document.getElementById('pdf-empty').classList.add('hidden');
  document.getElementById('pdf-preview').classList.add('hidden');
  const paper = document.getElementById('pdf-paper');
  paper.style.maxWidth = '760px';
  paper.style.minHeight = 'auto';
  paper.style.background = 'transparent';
  paper.style.boxShadow = 'none';
  inspector.innerHTML = `
    <div class="inspector-top">
      ${pickerHtml('pdfSingleFileLoad(this.files[0])')}
      <div class="panel-note">Seluruh teks dari setiap halaman dikumpulkan. Dokumen hasil scan tanpa lapisan teks tidak akan terbaca.</div>
    </div>`;
  actionBtn.onclick = runExtract;
  switchView('pdf');
}

async function runExtract() {
  if (!pdfEngine.doc) return showToast('Pilih berkas PDF terlebih dahulu.', false);
  showToast('Mengekstrak teks...');
  try {
    let all = '';
    for (let i = 1; i <= pdfEngine.pageCount; i++) {
      const page = await pdfEngine.doc.getPage(i);
      const content = await page.getTextContent();
      all += `--- Halaman ${i} ---\n` + content.items.map(it => it.str).join(' ').replace(/\s+/g, ' ').trim() + '\n\n';
    }
    paper_showExtra();
    const extra = document.getElementById('pdf-extra');
    extra.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span class="inspector-label">Hasil Ekstraksi</span>
          <button class="btn-outline" style="padding:4px 10px;font-size:11px;" onclick="copyExtracted()">Salin</button>
        </div>
        <textarea class="form-input mono" id="extract-out" rows="18" style="font-size:12px;">${all.trim().replace(/</g, '&lt;')}</textarea>
      </div>`;
    document.getElementById('pdf-caption').textContent = `${pdfEngine.pageCount} halaman • ${pdfEngine.name}`;
    showToast('Teks berhasil diekstrak.');
  } catch (err) { console.error(err); showToast('Gagal mengekstrak: ' + err.message, false); }
}

function copyExtracted() {
  const ta = document.getElementById('extract-out');
  if (ta) { ta.select(); navigator.clipboard.writeText(ta.value); showToast('Teks disalin ke papan klip.'); }
}

