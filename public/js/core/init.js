/* FolioStudio MultiTools — Init
 * Bootstrap DOMContentLoaded + pintasan keyboard.
 */

// ==========================================
// 14. INIT
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  renderDashboard();
  renderReceipt();
  snapshotAllViewDefaults();
});

// Keyboard: Esc returns to dashboard, Ctrl/Cmd+K focuses search
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && state.activeView !== 'dashboard') {
    if (state.activeView === 'edit-pdf') return; // studio menangani Esc sendiri
    switchView('dashboard');
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (state.activeView !== 'dashboard') switchView('dashboard');
    document.getElementById('global-search')?.focus();
  }
});

