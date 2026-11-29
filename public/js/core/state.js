/* FolioStudio MultiTools — Core State
 * State global, ikon, registry TOOLS/FILTERS, dashboard & filter.
 */

/**
 * FolioStudio MultiTools — Core Client Logic
 * 100% Offline & Private Processing (pdf-lib + pdf.js lokal)
 */

// ==========================================
// 0. ENGINE GLOBALS
// ==========================================
if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js';
}

const state = {
  activeView: 'dashboard',
  activeTool: null,
  filterCat: 'all',
  searchQuery: '',
};

// pdf.js document + raw bytes (reused across PDF tools when re-opened)
const pdfEngine = { bytes: null, name: '', doc: null, page: 1, pageCount: 0 };
// sign tool engine
const signEngine = { bytes: null, name: '', doc: null, page: 1, pageCount: 0 };
const signStamps = [];
let signStampSeq = 0;
let signSource = 'draw';
let signSignatureDataUrl = null;

let mergeFiles = [];
let mergeFileDocs = new Map();   // File -> pdfjs document (cache utk pratinjau)
let mergeDragIndex = null;
let imageFiles = [];
let loadedImgFile = null;
let organizePages = [];
let organizeDragIndex = null;

// ==========================================
// 1. ICONS & TOOL REGISTRY
// ==========================================
const ICONS = {
  editPdf: '<path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>',
  merge: '<path stroke-linecap="round" stroke-linejoin="round" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2"/>',
  split: '<path stroke-linecap="round" stroke-linejoin="round" d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243 4.243 3 3 0 004.243-4.243z"/>',
  sign: '<path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/>',
  compress: '<path stroke-linecap="round" stroke-linejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3"/>',
  img: '<path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>',
  lock: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>',
  organize: '<path stroke-linecap="round" stroke-linejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"/>',
  pdf2img: '<rect x="3" y="3" width="18" height="18" rx="2"/><path stroke-linecap="round" stroke-linejoin="round" d="M8 16l2.5-2.5a1.5 1.5 0 012.12 0L15 16m-1.5-1.5l1-1a1.5 1.5 0 012.12 0L19 15"/><circle cx="9" cy="9" r="1.4"/>',
  img2pdf: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>',
  watermark: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 3v2m6.364.636l-1.414 1.414M21 12h-2m-.636 6.364l-1.414-1.414M12 19v2m-6.364-.636l1.414-1.414M5 12H3m.636-6.364l1.414 1.414M12 8a4 4 0 100 8 4 4 0 000-8z"/>',
  pagenum: '<path stroke-linecap="round" stroke-linejoin="round" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14"/>',
  rotate: '<path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>',
  protect: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>',
  extract: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>',
  receipt: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z"/>',
  sigstudio: '<path stroke-linecap="round" stroke-linejoin="round" d="M4 20h16M4 16l9.586-9.586a2 2 0 112.828 2.828L6 19.828H4V16z"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path stroke-linecap="round" stroke-linejoin="round" d="M14 14h3v3h-3zM20 17v3h-3M17 20h.01"/>',
  imgtools: '<rect x="3" y="3" width="18" height="18" rx="2"/><path stroke-linecap="round" stroke-linejoin="round" d="M8 16l2.5-2.5a1.5 1.5 0 012.12 0L15 16m-1.5-1.5l1-1a1.5 1.5 0 012.12 0L19 15"/><circle cx="9" cy="9" r="1.4"/>',
  diff: '<path stroke-linecap="round" stroke-linejoin="round" d="M8 7h10M8 12h7M8 17h4M4 7h.01M4 12h.01M4 17h.01"/>',
  texttools: '<path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h10M4 18h7"/>',
};

// Duotone icon assets untuk Developer Tools (identik dengan Figma v2.1)
const DEV_TOOL_ICON_ASSETS = {
  'dev-jwt': { title: 'JWT & Bearer Inspector', tag: 'Auth', accent: '#6366F1', bg: '#EEF2FF', border: '#C7D2FE', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="12" r="5" fill="#C7D2FE" stroke="#4F46E5" stroke-width="1.8"/><circle cx="9" cy="12" r="1.6" fill="#4F46E5"/><path d="M14 12H21M18 12V15.5M20.5 12V14.5" stroke="#4F46E5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  'dev-id': { title: 'UUID & Secret Generator', tag: 'Generator', accent: '#10B981', bg: '#ECFDF5', border: '#A7F3D0', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="5" width="18" height="14" rx="2.5" fill="#A7F3D0" stroke="#059669" stroke-width="1.8"/><path d="M7 10H10M7 14H13M14 10H17M16 14H17" stroke="#047857" stroke-width="1.8" stroke-linecap="round"/></svg>' },
  'dev-json': { title: 'JSON Studio & Converter', tag: 'Data', accent: '#D97706', bg: '#FFFBEB', border: '#FDE68A', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="3" fill="#FEF3C7" stroke="#D97706" stroke-width="1.8"/><path d="M9.5 8C8.4 8 8 8.6 8 9.5V10.5C8 11.3 7.4 12 6.5 12C7.4 12 8 12.7 8 13.5V14.5C8 15.4 8.4 16 9.5 16M14.5 8C15.6 8 16 8.6 16 9.5V10.5C16 11.3 16.6 12 17.5 12C16.6 12 16 12.7 16 13.5V14.5C16 15.4 15.6 16 14.5 16" stroke="#B45309" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  'dev-regex': { title: 'Regex Tester & Debugger', tag: 'Pattern', accent: '#E11D48', bg: '#FFF1F2', border: '#FECDD3', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="#FECDD3" stroke="#E11D48" stroke-width="1.8"/><path d="M8.5 8.5L6.5 15.5M17.5 8.5L15.5 15.5M12 9V15M9.5 10.5L14.5 13.5M14.5 10.5L9.5 13.5" stroke="#BE123C" stroke-width="1.7" stroke-linecap="round"/></svg>' },
  'dev-cron': { title: 'Cron Parser & Generator', tag: 'Schedule', accent: '#0284C7', bg: '#F0F9FF', border: '#BAE6FD', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.8"/><path d="M12 7.5V12L15 14" stroke="#0369A1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  'dev-encode': { title: 'Base64, URL & Auth', tag: 'Encoding', accent: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="#DDD6FE" stroke="#7C3AED" stroke-width="1.8"/><path d="M8.5 9L5.5 12L8.5 15M15.5 9L18.5 12L15.5 15M13 8.5L11 15.5" stroke="#5B21B6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  'dev-hash': { title: 'Hash, HMAC & Checksum', tag: 'Crypto', accent: '#334155', bg: '#F1F5F9', border: '#CBD5E1', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 3L19 6V11.5C19 16 16 19.5 12 21C8 19.5 5 16 5 11.5V6L12 3Z" fill="#CBD5E1" stroke="#334155" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 12L11.2 13.8L15 10" stroke="#0F172A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  'dev-time': { title: 'Unix Timestamp & Zone', tag: 'Time', accent: '#0D9488', bg: '#F0FDFA', border: '#99F6E4', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="5" width="18" height="15" rx="2.5" fill="#CCFBF1" stroke="#0D9488" stroke-width="1.8"/><path d="M8 3V7M16 3V7M3 10H21" stroke="#0F766E" stroke-width="1.8" stroke-linecap="round"/><circle cx="15.5" cy="15" r="2.2" fill="#0D9488"/></svg>' },
  'dev-curl': { title: 'cURL Converter & Masker', tag: 'HTTP', accent: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="#DBEAFE" stroke="#2563EB" stroke-width="1.8"/><path d="M7 9.5L10 12L7 14.5M12 14.5H17" stroke="#1D4ED8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  'dev-sql': { title: 'SQL Formatter & Binder', tag: 'Database', accent: '#EA580C', bg: '#FFF7ED', border: '#FED7AA', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><ellipse cx="12" cy="6.5" rx="7.5" ry="3" fill="#FED7AA" stroke="#EA580C" stroke-width="1.8"/><path d="M4.5 6.5V17.5C4.5 19.2 7.9 20.5 12 20.5C16.1 20.5 19.5 19.2 19.5 17.5V6.5" stroke="#EA580C" stroke-width="1.8"/><path d="M4.5 12C4.5 13.7 7.9 15 12 15C16.1 15 19.5 13.7 19.5 12" stroke="#C2410C" stroke-width="1.8"/></svg>' },
  'dev-color': { title: 'Color Picker & Contrast', tag: 'UI / CSS', accent: '#DB2777', bg: '#FDF2F8', border: '#FBCFE8', svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 3.5C7.3 3.5 3.5 7.3 3.5 12C3.5 16.7 7.3 20.5 12 20.5C13.4 20.5 14.5 19.4 14.5 18C14.5 17.4 14.3 16.8 13.9 16.4C13.6 16 13.4 15.5 13.4 15C13.4 13.9 14.3 13 15.4 13H17C19 13 20.5 11.4 20.5 9.5C20.5 6 16.7 3.5 12 3.5Z" fill="#FCE7F3" stroke="#DB2777" stroke-width="1.8"/><circle cx="8" cy="11" r="1.3" fill="#DB2777"/><circle cx="10.5" cy="7.5" r="1.3" fill="#6366F1"/><circle cx="15" cy="7.5" r="1.3" fill="#10B981"/></svg>' },
};

const TOOLS = [
  // PDF Operations (13)
  { id: 'edit-pdf', view: 'edit-pdf', cat: 'pdf', subcat: 'edit', tag: 'Edit', badge: 'BARU', featured: true, accent: '#6366F1', bg: '#EEF2FF', border: '#C7D2FE', icon: 'editPdf', title: 'Edit PDF', desc: 'Tambah teks, highlight, sensor data, bentuk, gambar & stempel langsung di PDF.' },
  { id: 'merge', view: 'pdf', cat: 'pdf', subcat: 'organize', tag: 'Gabung', accent: '#E11D48', bg: '#FFF1F2', border: '#FECDD3', icon: 'merge', title: 'Gabung PDF', desc: 'Satukan beberapa berkas PDF menjadi satu dokumen utuh.' },
  { id: 'split', view: 'pdf', cat: 'pdf', subcat: 'organize', tag: 'Pisah', accent: '#F43F5E', bg: '#FFF1F2', border: '#FECDD3', icon: 'split', title: 'Pisah Halaman', desc: 'Ekstrak rentang halaman tertentu atau pecah per lembar.' },
  { id: 'organize', view: 'pdf', cat: 'pdf', subcat: 'organize', tag: 'Susun', accent: '#EA580C', bg: '#FFF7ED', border: '#FED7AA', icon: 'organize', title: 'Atur Halaman', desc: 'Susun ulang, putar, atau hapus lembar pada dokumen PDF.' },
  { id: 'compress', view: 'pdf', cat: 'pdf', subcat: 'optimize', tag: 'Kompres', accent: '#10B981', bg: '#ECFDF5', border: '#A7F3D0', icon: 'compress', title: 'Kompres Ukuran', desc: 'Kecilkan ukuran berkas agar sesuai batas lampiran email.' },
  { id: 'sign', view: 'sign', cat: 'pdf', subcat: 'edit', tag: 'TTD', accent: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE', icon: 'sign', title: 'Tanda Tangan Dokumen', desc: 'Bubuhkan tanda tangan digital atau stempel pada lembar PDF.' },
  { id: 'pdf2img', view: 'pdf', cat: 'pdf', subcat: 'convert', tag: 'Ke Gambar', accent: '#D97706', bg: '#FFFBEB', border: '#FDE68A', icon: 'pdf2img', title: 'PDF ke Gambar', desc: 'Ekstrak lembar dokumen menjadi gambar JPG atau PNG.' },
  { id: 'img2pdf', view: 'pdf', cat: 'pdf', subcat: 'convert', tag: 'Ke PDF', accent: '#F59E0B', bg: '#FFFBEB', border: '#FDE68A', icon: 'img2pdf', title: 'Gambar ke PDF', desc: 'Gabungkan foto atau hasil scan menjadi satu berkas PDF.' },
  { id: 'watermark', view: 'pdf', cat: 'pdf', subcat: 'edit', tag: 'Cap Air', accent: '#0891B2', bg: '#ECFEFF', border: '#A5F3FC', icon: 'watermark', title: 'Watermark', desc: 'Pasang cap air teks dengan transparansi dan kemiringan.' },
  { id: 'pagenum', view: 'pdf', cat: 'pdf', subcat: 'optimize', tag: 'Nomor', accent: '#0D9488', bg: '#F0FDFA', border: '#99F6E4', icon: 'pagenum', title: 'Nomor Halaman', desc: 'Tambahkan penomoran otomatis di header atau footer.' },
  { id: 'rotate', view: 'pdf', cat: 'pdf', subcat: 'optimize', tag: 'Putar', accent: '#059669', bg: '#ECFDF5', border: '#A7F3D0', icon: 'rotate', title: 'Putar Halaman', desc: 'Putar orientasi lembar 90°, 180°, atau 270°.' },
  { id: 'protect', view: 'pdf', cat: 'pdf', subcat: 'security', tag: 'Kunci', accent: '#334155', bg: '#F1F5F9', border: '#CBD5E1', icon: 'protect', title: 'Proteksi Sandi', desc: 'Kunci dokumen sensitif dengan kata sandi pembuka.' },
  { id: 'extract', view: 'pdf', cat: 'pdf', subcat: 'convert', tag: 'Teks', accent: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE', icon: 'extract', title: 'Ekstrak Teks', desc: 'Salin seluruh teks dari dokumen PDF ke papan klip.' },
  // Office & Administration (6)
  { id: 'receipt', view: 'receipt', cat: 'office', subcat: 'office', tag: 'Kwitansi', accent: '#0284C7', bg: '#F0F9FF', border: '#BAE6FD', icon: 'receipt', title: 'Kwitansi Otomatis', desc: 'Buat kwitansi resmi lengkap dengan konversi kata terbilang.' },
  { id: 'sig-studio', view: 'sig-studio', cat: 'office', subcat: 'office', tag: 'TTD PNG', accent: '#9333EA', bg: '#FAF5FF', border: '#E9D5FF', icon: 'sigstudio', title: 'Studio Tanda Tangan', desc: 'Buat tanda tangan PNG transparan untuk Word atau Excel.' },
  { id: 'qr', view: 'qr', cat: 'office', subcat: 'office', tag: 'QR', accent: '#0F172A', bg: '#F1F5F9', border: '#CBD5E1', icon: 'qr', title: 'QR Code Studio', desc: 'Kode QR resolusi tinggi untuk tautan, WhatsApp, dan Wi-Fi.' },
  { id: 'img-tools', view: 'img-tools', cat: 'office', subcat: 'office', tag: 'Foto', accent: '#DB2777', bg: '#FDF2F8', border: '#FBCFE8', icon: 'imgtools', title: 'Kompresor Foto', desc: 'Perkecil foto dan konversi format PNG, JPG, serta WebP.' },
  { id: 'diff', view: 'diff', cat: 'office', subcat: 'office', tag: 'Bandingkan', accent: '#4F46E5', bg: '#EEF2FF', border: '#C7D2FE', icon: 'diff', title: 'Pembanding Naskah', desc: 'Bandingkan dua draf dokumen dan temukan perubahannya.' },
  { id: 'text-tools', view: 'text-tools', cat: 'office', subcat: 'office', tag: 'Teks', accent: '#B45309', bg: '#FFFBEB', border: '#FDE68A', icon: 'texttools', title: 'Utilitas Teks', desc: 'Hitung kata, ubah huruf, dan bersihkan spasi berlebih.' },
  // Developer Tools (11)
  { id: 'dev-jwt', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Auth', badge: 'POPULER', featured: true, accent: '#6366F1', bg: '#EEF2FF', border: '#C7D2FE', icon: 'dev-jwt', svg: DEV_TOOL_ICON_ASSETS['dev-jwt'].svg, title: 'JWT & Bearer Inspector', desc: 'Dekode header & payload, cek masa berlaku, verifikasi HMAC lokal.' },
  { id: 'dev-id', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Generator', accent: '#10B981', bg: '#ECFDF5', border: '#A7F3D0', icon: 'dev-id', svg: DEV_TOOL_ICON_ASSETS['dev-id'].svg, title: 'UUID & Secret Generator', desc: 'UUID v4/v7, ULID, NanoID, dan API secret sekali klik.' },
  { id: 'dev-json', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Data', accent: '#D97706', bg: '#FFFBEB', border: '#FDE68A', icon: 'dev-json', svg: DEV_TOOL_ICON_ASSETS['dev-json'].svg, title: 'JSON Studio & Converter', desc: 'Format, minify, sort, plus konversi TS, Java, query & CSV.' },
  { id: 'dev-regex', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Pattern', accent: '#E11D48', bg: '#FFF1F2', border: '#FECDD3', icon: 'dev-regex', svg: DEV_TOOL_ICON_ASSETS['dev-regex'].svg, title: 'Regex Tester & Debugger', desc: 'Uji pola, lihat match & grup, replace, plus preset Indonesia.' },
  { id: 'dev-cron', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Schedule', accent: '#0284C7', bg: '#F0F9FF', border: '#BAE6FD', icon: 'dev-cron', svg: DEV_TOOL_ICON_ASSETS['dev-cron'].svg, title: 'Cron Parser & Generator', desc: 'Terjemah 5/6 field ke bahasa manusia + 10 jadwal berikutnya.' },
  { id: 'dev-encode', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Encoding', accent: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE', icon: 'dev-encode', svg: DEV_TOOL_ICON_ASSETS['dev-encode'].svg, title: 'Base64, URL & Auth', desc: 'Encode/decode Base64, editor query, Basic Auth, file data URI.' },
  { id: 'dev-hash', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Crypto', accent: '#334155', bg: '#F1F5F9', border: '#CBD5E1', icon: 'dev-hash', svg: DEV_TOOL_ICON_ASSETS['dev-hash'].svg, title: 'Hash, HMAC & Checksum', desc: 'SHA-1/256/384/512, HMAC, checksum file, dan pembanding.' },
  { id: 'dev-time', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Time', accent: '#0D9488', bg: '#F0FDFA', border: '#99F6E4', icon: 'dev-time', svg: DEV_TOOL_ICON_ASSETS['dev-time'].svg, title: 'Unix Timestamp & Zone', desc: 'Epoch live, konversi WIB/WITA/WIT/UTC, dan relative time.' },
  { id: 'dev-curl', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'HTTP', accent: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE', icon: 'dev-curl', svg: DEV_TOOL_ICON_ASSETS['dev-curl'].svg, title: 'cURL Converter & Masker', desc: 'cURL ke fetch/Axios, ringkasan request, sensor secret 1-klik.' },
  { id: 'dev-sql', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'Database', accent: '#EA580C', bg: '#FFF7ED', border: '#FED7AA', icon: 'dev-sql', svg: DEV_TOOL_ICON_ASSETS['dev-sql'].svg, title: 'SQL Formatter & Binder', desc: 'Rapikan query dan isi parameter ? / $n / :named dengan aman.' },
  { id: 'dev-color', view: 'dev', cat: 'dev', subcat: 'dev', tag: 'UI / CSS', accent: '#DB2777', bg: '#FDF2F8', border: '#FBCFE8', icon: 'dev-color', svg: DEV_TOOL_ICON_ASSETS['dev-color'].svg, title: 'Color Picker & Contrast', desc: 'HEX/RGB/HSL, palet 50–950, dan cek kontras WCAG 2.1.' },
];

const FILTERS = [
  { id: 'all', label: 'Semua Alat', match: () => true },
  { id: 'edit', label: 'Edit & TTD', match: t => t.subcat === 'edit' },
  { id: 'organize', label: 'Atur PDF', match: t => t.subcat === 'organize' },
  { id: 'optimize', label: 'Optimasi', match: t => t.subcat === 'optimize' },
  { id: 'convert', label: 'Konversi', match: t => t.subcat === 'convert' },
  { id: 'security', label: 'Keamanan', match: t => t.subcat === 'security' },
  { id: 'office', label: 'Administrasi Kantor', match: t => t.cat === 'office' },
  { id: 'dev', label: 'Developer Tools', match: t => t.cat === 'dev' },
];

// Ikon garis monokrom (untuk elemen UI kecil)
function svgIcon(name) {
  return `<svg fill="none" viewBox="0 0 24 24" stroke="currentColor"><g stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.texttools}</g></svg>`;
}

// Ikon duotone berkode warna (untuk kartu dashboard)
function svgToolIcon(name) {
  return `<svg fill="none" viewBox="0 0 24 24" stroke="currentColor"><circle cx="12" cy="12" r="11" fill="currentColor" stroke="none" opacity="0.08"/><g stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.texttools}</g></svg>`;
}

function renderDashboard() {
  const cardHtml = (t) => `
    <button type="button" class="tool-card${t.featured ? ' featured' : ''}"
      data-tool="${t.id}" data-cat="${t.cat}" data-subcat="${t.subcat}"
      data-search="${(t.title + ' ' + t.desc + ' ' + (t.tag || '')).toLowerCase()}"
      style="--icon-accent:${t.accent};--icon-bg:${t.bg};--icon-border:${t.border};"
      onclick="openTool('${t.id}')" title="${t.title}">
      <span class="tool-card-icon">${t.svg ? t.svg : svgToolIcon(t.icon)}</span>
      <span class="tool-card-body">
        <span class="tool-card-head"><h3>${t.title}</h3>${t.badge ? `<span class="tool-badge">${t.badge}</span>` : ''}</span>
        <p>${t.desc}</p>
      </span>
    </button>`;
  const pdf = TOOLS.filter(t => t.cat === 'pdf');
  const office = TOOLS.filter(t => t.cat === 'office');
  const dev = TOOLS.filter(t => t.cat === 'dev');
  document.getElementById('grid-pdf').innerHTML = pdf.map(cardHtml).join('');
  document.getElementById('grid-office').innerHTML = office.map(cardHtml).join('');
  const gridDev = document.getElementById('grid-dev');
  if (gridDev) gridDev.innerHTML = dev.map(cardHtml).join('');
  document.getElementById('count-pdf').textContent = pdf.length + ' Tools';
  document.getElementById('count-office').textContent = office.length + ' Tools';
  const countDev = document.getElementById('count-dev');
  if (countDev) countDev.textContent = dev.length + ' Tools';
  renderFilters();
  applyFilters();
}

function renderFilters() {
  const bar = document.getElementById('filter-bar');
  if (!bar) return;
  bar.innerHTML = FILTERS.map(f => {
    const n = TOOLS.filter(f.match).length;
    return `<button type="button" class="filter-pill${f.id === state.filterCat ? ' active' : ''}" data-cat="${f.id}" onclick="setFilter('${f.id}')">${f.label} <span class="cnt">${n}</span></button>`;
  }).join('');
}

function setFilter(cat) {
  state.filterCat = cat;
  renderFilters();
  applyFilters();
}

function applyFilters() {
  const f = FILTERS.find(x => x.id === state.filterCat) || FILTERS[0];
  document.querySelectorAll('.tool-card').forEach(card => {
    const tool = TOOLS.find(t => t.id === card.dataset.tool);
    const inCat = tool ? f.match(tool) : true;
    const hit = !state.searchQuery || (card.dataset.search || '').includes(state.searchQuery);
    card.classList.toggle('hidden', !(inCat && hit));
  });
  document.querySelectorAll('.section[data-section]').forEach(sec => {
    const any = [...sec.querySelectorAll('.tool-card')].some(c => !c.classList.contains('hidden'));
    sec.classList.toggle('hidden', !any);
  });
}

