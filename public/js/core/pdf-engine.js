/* FolioStudio MultiTools — PDF Engine
 * Wrapper pdf.js: render kanvas, preview, paginasi.
 */

// ==========================================
// 6. PDF.JS PREVIEW ENGINE
// ==========================================
async function renderPageToCanvas(doc, pageNum, canvas, targetWidth) {
  const page = await doc.getPage(pageNum);
  const baseVp = page.getViewport({ scale: 1 });
  const scale = targetWidth / baseVp.width;
  const vp = page.getViewport({ scale });
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(vp.width * dpr);
  canvas.height = Math.floor(vp.height * dpr);
  canvas.style.width = Math.floor(vp.width) + 'px';
  canvas.style.height = 'auto';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
}

async function loadPdfIntoEngine(file) {
  if (window.pdfjsLib && !pdfEngine.doc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js';
  }
  if (file.size > 50 * 1024 * 1024) {
    showToast('Berkas ' + fmtSize(file.size) + ' (> 50 MB). Operasi rasterisasi (Kompres / PDF→Gambar / Flatten) bisa berat & memakan RAM.', false);
  }
  pdfEngine.bytes = await file.arrayBuffer();
  pdfEngine.name = file.name;
  pdfEngine.doc = await pdfjsLib.getDocument({ data: pdfEngine.bytes.slice(0) }).promise;
  pdfEngine.page = 1;
  pdfEngine.pageCount = pdfEngine.doc.numPages;
}

function pdfChrome() {
  document.getElementById('pdf-file-name').textContent = pdfEngine.name ? '• ' + pdfEngine.name : '';
  document.getElementById('pdf-page-label').textContent = `Hal ${pdfEngine.page} / ${pdfEngine.pageCount || 1}`;
}

// Sembunyikan/tampilkan navigasi halaman (dipakai mode pratinjau multi-berkas)
function pdfSetNav(show) {
  const nav = document.querySelector('#pdf-studio .page-nav');
  if (nav) nav.style.display = show ? '' : 'none';
}

async function pdfRenderPreview() {
  if (!pdfEngine.doc) return;
  const canvas = document.getElementById('pdf-preview');
  document.getElementById('pdf-empty').classList.add('hidden');
  canvas.classList.remove('hidden');
  await renderPageToCanvas(pdfEngine.doc, pdfEngine.page, canvas, 440);
  pdfChrome();
}

function pdfPrevPage() { if (pdfEngine.doc && pdfEngine.page > 1) { pdfEngine.page--; pdfRenderPreview(); } }
function pdfNextPage() { if (pdfEngine.doc && pdfEngine.page < pdfEngine.pageCount) { pdfEngine.page++; pdfRenderPreview(); } }

// Reset state tool PDF saat keluar view (QA-02).
function resetPdfWorkspace() {
  pdfEngine.bytes = null;
  pdfEngine.name = '';
  pdfEngine.doc = null;
  pdfEngine.page = 1;
  pdfEngine.pageCount = 0;
  if (typeof mergeFiles !== 'undefined') mergeFiles.length = 0;
  if (typeof mergeFileDocs !== 'undefined' && mergeFileDocs.clear) mergeFileDocs.clear();
  if (typeof imageFiles !== 'undefined') imageFiles.length = 0;
  if (typeof organizePages !== 'undefined') organizePages.length = 0;

  const empty = document.getElementById('pdf-empty');
  if (empty) empty.classList.remove('hidden');
  const preview = document.getElementById('pdf-preview');
  if (preview) {
    preview.classList.add('hidden');
    const cx = preview.getContext('2d');
    if (cx) cx.clearRect(0, 0, preview.width, preview.height);
  }
  const fn = document.getElementById('pdf-file-name');
  if (fn) fn.textContent = '';
  restoreViewDefaults('pdf');
}

