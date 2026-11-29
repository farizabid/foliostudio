/* FolioStudio MultiTools — Dropzone
 * Penanganan drop & berkas cepat dari dashboard.
 */

// ==========================================
// 5. QUICK FILE / DROP
// ==========================================
function handleDrop(e) {
  e.preventDefault();
  document.getElementById('main-dropzone').classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) handleQuickFile(file);
}

function handleQuickFile(file) {
  if (!file) return;
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) {
    if (typeof loadEditPdfFile === 'function') {
      openTool('edit-pdf');
      loadEditPdfFile(file);
      showToast('PDF dimuat ke Edit PDF Studio.');
    } else {
      openTool('merge');
      addMergeFiles([file]);
      showToast('Berkas PDF dimuat. Pilih alat lanjutan bila perlu.');
    }
  } else if (file.type.startsWith('image/')) {
    openTool('img-tools');
    loadImgFile(file);
    showToast('Gambar dimuat ke Kompresor Foto.');
  } else {
    openTool('text-tools');
    const ta = document.getElementById('text-tool-input');
    const reader = new FileReader();
    reader.onload = e => { ta.value = e.target.result; analyzeText(); showToast('Teks dimuat.'); };
    reader.readAsText(file);
  }
  document.getElementById('quick-file').value = '';
}

