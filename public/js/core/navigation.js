/* FolioStudio MultiTools — Navigation
 * VIEWS, switchView, openTool, pencarian global.
 */

// ==========================================
// 2. NAVIGATION
// ==========================================
const VIEWS = ['dashboard', 'edit-pdf', 'dev', 'sign', 'receipt', 'pdf', 'qr', 'diff', 'sig-studio', 'img-tools', 'text-tools'];

function switchView(name) {
  const prev = state.activeView;
  if (prev && prev !== name) resetWorkspace(prev);
  state.activeView = name;
  if (prev !== name) snapshotViewDefaults(name);
  VIEWS.forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.classList.toggle('active', v === name);
  });
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (name !== 'dev' && typeof stopDevTimers === 'function') stopDevTimers();
  if (name === 'edit-pdf' && typeof initEditPdfStudio === 'function') initEditPdfStudio();
  if (name === 'dev' && typeof initDevWorkspace === 'function') initDevWorkspace();
  if (name === 'sign') initSignTool();
  if (name === 'sig-studio') initSigStudio();
  if (name === 'receipt') renderReceipt();
  if (name === 'qr') generateQrCode();
}

function openTool(id) {
  const tool = TOOLS.find(t => t.id === id);
  if (!tool) return;
  state.activeTool = id;

  if (tool.view === 'pdf') {
    openPdfTool(id);
  } else if (tool.view === 'dev') {
    if (typeof openDevTool === 'function') openDevTool(id);
    else switchView('dev');
  } else {
    switchView(tool.view);
  }
}

function handleSearch(q) {
  state.searchQuery = (q || '').toLowerCase().trim();
  applyFilters();
}

// ==========================================
// WORKSPACE CLEANUP (QA-02 / QA-07 / QA-08)
// Saat berpindah view, state view sebelumnya dibersihkan terpusat agar tidak
// bocor lewat logo, Esc, atau pencarian — bukan hanya tombol "Beranda".
// ==========================================
const _viewDefaults = {};

function snapshotViewDefaults(view) {
  const el = document.getElementById('view-' + view);
  if (!el || _viewDefaults[view]) return;
  const snap = { fields: {}, radios: {} };
  el.querySelectorAll('input, textarea, select').forEach(inp => {
    if (inp.type === 'file') return;
    if (inp.type === 'radio') {
      if (!(inp.name in snap.radios)) snap.radios[inp.name] = (el.querySelector(`input[name="${inp.name}"]:checked`) || {}).value ?? '';
      return;
    }
    if (!inp.id) return;
    snap.fields[inp.id] = inp.value;
  });
  _viewDefaults[view] = snap;
}

function snapshotAllViewDefaults() {
  VIEWS.forEach(snapshotViewDefaults);
}

function restoreViewDefaults(view) {
  const el = document.getElementById('view-' + view);
  if (!el) return;
  el.querySelectorAll('input[type="file"]').forEach(inp => { inp.value = ''; });
  const snap = _viewDefaults[view];
  if (!snap) return;
  Object.keys(snap.fields).forEach(id => {
    const inp = document.getElementById(id);
    if (inp) inp.value = snap.fields[id];
  });
  Object.keys(snap.radios).forEach(name => {
    el.querySelectorAll(`input[name="${name}"]`).forEach(r => { r.checked = r.value === snap.radios[name]; });
  });
}

function resetWorkspace(view) {
  restoreViewDefaults(view);
  if (view === 'sign' && typeof resetSignTool === 'function') resetSignTool();
  if (view === 'sig-studio' && typeof resetSigStudio === 'function') resetSigStudio();
  if (view === 'img-tools' && typeof resetImgTools === 'function') resetImgTools();
  if (view === 'edit-pdf' && typeof epResetStudio === 'function') epResetStudio();
  if (view === 'diff' && typeof resetDiff === 'function') resetDiff();
  if (view === 'text-tools' && typeof resetTextTools === 'function') resetTextTools();
  if (view === 'qr' && typeof resetQr === 'function') resetQr();
  if (view === 'pdf' && typeof resetPdfWorkspace === 'function') resetPdfWorkspace();
}

