/**
 * FolioStudio MultiTools — Developer Tools Suite (v2.1)
 * 11 alat developer, 100% lokal. Zero network, zero dependency.
 * Dimuat setelah app.js. Memakai token CSS yang sama dengan dashboard.
 */
'use strict';

const DEV_TOOLS = {
  'dev-jwt': { title: 'JWT & Bearer Inspector', tag: 'Auth' },
  'dev-id': { title: 'UUID & Secret Generator', tag: 'Generator' },
  'dev-json': { title: 'JSON Studio & Converter', tag: 'Data' },
  'dev-regex': { title: 'Regex Tester & Debugger', tag: 'Pattern' },
  'dev-cron': { title: 'Cron Parser & Generator', tag: 'Schedule' },
  'dev-encode': { title: 'Base64, URL & Auth', tag: 'Encoding' },
  'dev-hash': { title: 'Hash, HMAC & Checksum', tag: 'Crypto' },
  'dev-time': { title: 'Unix Timestamp & Zone', tag: 'Time' },
  'dev-curl': { title: 'cURL Converter & Masker', tag: 'HTTP' },
  'dev-sql': { title: 'SQL Formatter & Binder', tag: 'Database' },
  'dev-color': { title: 'Color Picker & Contrast', tag: 'UI / CSS' },
};
const DEV_MENU_GROUPS = [
  { label: 'Keamanan & Data', ids: ['dev-jwt', 'dev-encode', 'dev-hash', 'dev-json'] },
  { label: 'Pola & Waktu', ids: ['dev-regex', 'dev-cron', 'dev-time'] },
  { label: 'Jaringan & Basis Data', ids: ['dev-curl', 'dev-sql'] },
  { label: 'Utilitas', ids: ['dev-id', 'dev-color'] },
];

let devActive = 'dev-jwt';
let devTimers = [];
let devCopyFn = null;
let devSampleFn = null;
let devClearFn = null;

const devEl = id => document.getElementById(id);
const devQ = sel => document.querySelector('#dev-stage ' + sel);
const devQA = sel => Array.from(document.querySelectorAll('#dev-stage ' + sel));

const DEV_COPY_SVG = '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="11" height="11" rx="2"/><path stroke-linecap="round" d="M5 15V5a2 2 0 012-2h8"/></svg>';

function devEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function devSetInterval(fn, ms) { const t = setInterval(fn, ms); devTimers.push(t); return t; }
function stopDevTimers() { devTimers.forEach(t => clearInterval(t)); devTimers = []; }
function devCopyText(text, label) {
  const t = String(text == null ? '' : text);
  if (!t) return showToast('Belum ada output untuk disalin.', false);
  navigator.clipboard.writeText(t).then(
    () => showToast((label || 'Output') + ' disalin ke papan klip.'),
    () => { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); showToast((label || 'Output') + ' disalin ke papan klip.'); }
  );
}
function devBytes(n) { return (typeof fmtSize === 'function') ? fmtSize(n) : n + ' B'; }
function devIcon(id) {
  const a = (typeof DEV_TOOL_ICON_ASSETS !== 'undefined') ? DEV_TOOL_ICON_ASSETS[id] : null;
  return a ? a.svg : '';
}
function devAccent(id) {
  const a = (typeof DEV_TOOL_ICON_ASSETS !== 'undefined') ? DEV_TOOL_ICON_ASSETS[id] : null;
  return a ? { accent: a.accent, bg: a.bg, border: a.border } : { accent: '#4F46E5', bg: '#EEF2FF', border: '#C7D2FE' };
}
function devOutBtn(id, label) {
  return `<button class="dev-copy1" title="Salin" onclick="devCopyTextById('${id}')">${DEV_COPY_SVG}</button>`;
}
function devCopyTextById(id) {
  const el = devEl(id);
  if (!el) return;
  const text = ('value' in el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) ? el.value : el.textContent;
  devCopyText(text, 'Nilai');
}
function devTabBind(root, onSelect) {
  const tabs = Array.from(root.querySelectorAll('.dev-tab'));
  tabs.forEach(tab => tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.toggle('active', t === tab));
    onSelect(tab.dataset.tab);
  }));
}

// ============================================================
// SHELL — rail, header, dispatch, sample/clear/copy
// ============================================================
function renderDevMenu() {
  const menu = devEl('dev-menu');
  if (!menu) return;
  const itemHtml = id => {
    const m = DEV_TOOLS[id]; const a = devAccent(id);
    const on = id === devActive;
    return `<button type="button" class="dev-menu-item${on ? ' active' : ''}" role="option" aria-selected="${on}" data-tool="${id}"
      style="--icon-bg:${a.bg};--icon-border:${a.border};" onclick="devPickTool('${id}')">
      <span class="di-ico">${devIcon(id)}</span>
      <span class="di-label">${devEsc(m.title)}</span>
      <span class="di-tag">${devEsc(m.tag || '')}</span>
    </button>`;
  };
  menu.innerHTML = DEV_MENU_GROUPS.map(g => {
    const items = g.ids.filter(id => DEV_TOOLS[id]).map(itemHtml).join('');
    return `<div class="dev-menu-group">${devEsc(g.label)}</div>${items}`;
  }).join('');
}

function devToggleMenu(force) {
  const menu = devEl('dev-menu'); const btn = devEl('dev-switch-btn');
  if (!menu || !btn) return;
  const open = force === undefined ? menu.classList.contains('hidden') : force;
  menu.classList.toggle('hidden', !open);
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    const active = menu.querySelector('.dev-menu-item.active') || menu.querySelector('.dev-menu-item');
    if (active) active.focus();
  }
}
function devPickTool(id) {
  devToggleMenu(false);
  openDevTool(id);
}
function devSwitchKeydown(e) {
  if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); devToggleMenu(true); }
  else if (e.key === 'Escape') { devToggleMenu(false); }
}
function devMenuKeydown(e) {
  const menu = devEl('dev-menu');
  if (!menu) return;
  const items = Array.from(menu.querySelectorAll('.dev-menu-item'));
  const idx = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(idx + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(idx - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
  else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); devToggleMenu(false); const b = devEl('dev-switch-btn'); if (b) b.focus(); }
}

function updateDevHeader(id) {
  const m = DEV_TOOLS[id] || DEV_TOOLS[devActive]; const a = devAccent(id);
  const icon = devEl('dev-tool-icon');
  if (icon) { icon.style.setProperty('--icon-bg', a.bg); icon.style.setProperty('--icon-border', a.border); icon.innerHTML = devIcon(id); }
  const t = devEl('dev-tool-title'); if (t) t.textContent = m.title;
  const tag = devEl('dev-tool-tag'); if (tag) tag.textContent = (m.tag || 'Tool').toUpperCase() + ' · LOCAL · ZERO UPLOAD';
  renderDevMenu();
}

function renderDevTool(id) {
  stopDevTimers();
  devCopyFn = null; devSampleFn = null; devClearFn = null;
  const stage = devEl('dev-stage');
  if (!stage) return;
  const fn = DEV_RENDER[id] || DEV_RENDER['dev-jwt'];
  stage.innerHTML = fn();
  if (!(window.isSecureContext && window.crypto && window.crypto.subtle)) {
    const w = document.createElement('div');
    w.className = 'dev-err';
    w.style.marginBottom = '14px';
    w.textContent = 'Sebagian alat (Hash, HMAC, JWT) memerlukan konteks aman. Buka lewat http://localhost:3000 atau https:// agar crypto.subtle tersedia.';
    stage.prepend(w);
  }
  const init = DEV_INIT[id];
  if (init) { try { init(); } catch (err) { console.error('[dev]', id, err); } }
  updateDevHeader(id);
}

function initDevWorkspace() {
  if (!DEV_TOOLS[devActive]) devActive = 'dev-jwt';
  const menu = devEl('dev-menu');
  if (menu) menu.onkeydown = devMenuKeydown;
  if (!initDevWorkspace._bound) {
    document.addEventListener('click', function (e) {
      const sw = devEl('dev-switch');
      if (sw && !sw.contains(e.target)) devToggleMenu(false);
    });
    initDevWorkspace._bound = true;
  }
  devToggleMenu(false);
  renderDevTool(devActive);
}

function openDevTool(id) {
  if (!DEV_TOOLS[id]) id = 'dev-jwt';
  devActive = id;
  if (typeof state !== 'undefined') state.activeTool = id;
  if (typeof state !== 'undefined' && state.activeView === 'dev') {
    renderDevTool(id);
  } else if (typeof switchView === 'function') {
    switchView('dev');
  } else {
    initDevWorkspace();
  }
}

function devLoadSample() {
  if (typeof devSampleFn === 'function') devSampleFn();
  else showToast('Contoh tidak tersedia untuk alat ini.', false);
}
function devClear() {
  if (typeof devClearFn === 'function') devClearFn();
  else renderDevTool(devActive);
}
function devCopyOutput() {
  if (typeof devCopyFn === 'function') { const t = devCopyFn(); if (t != null) return devCopyText(t, 'Output'); }
  const el = devQ('#dev-output');
  if (!el) return showToast('Belum ada output utama untuk disalin.', false);
  const text = ('value' in el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) ? el.value : el.textContent;
  devCopyText(text, 'Output');
}

// Dispatch map — diisi di akhir berkas setelah seluruh alat didefinisikan.
const DEV_RENDER = {};
const DEV_INIT = {};

// ============================================================
// 1. JWT & Bearer Inspector
// ============================================================
const DEV_JWT_SAMPLE = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkJ1ZGkgU2FudG9zbyIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjo5OTk5OTk5OTk5fQ.dH9BwB6IAOdNPIe6OKVhu_2sQb3GuQMcRnpxdNQjCpc';

function devB64UrlToBytes(s) {
  s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function devB64UrlToString(s) {
  try { return new TextDecoder().decode(devB64UrlToBytes(s)); } catch (e) { return ''; }
}
function devBytesToB64Url(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function devFmtTime(sec) {
  if (!isFinite(sec)) return '—';
  return new Date(sec * 1000).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' });
}
function devRelTime(sec) {
  const diff = sec - Date.now() / 1000;
  const abs = Math.abs(diff);
  const units = [['tahun', 31536000], ['hari', 86400], ['jam', 3600], ['menit', 60], ['detik', 1]];
  for (const [name, v] of units) {
    if (abs >= v) { const n = Math.floor(abs / v); return `${n} ${name} ${diff >= 0 ? 'lagi' : 'lalu'}`; }
  }
  return 'sekarang';
}

function devJwtRender() {
  return `
    <div class="dev-panel">
      <h3>Bearer Token <span class="dev-badge info">HS / JWT</span></h3>
      <div class="dev-field">
        <label class="dev-label">Token atau header Authorization <span class="dev-hint">Tempel "Bearer eyJ..." atau token polos</span></label>
        <textarea class="dev-textarea" id="jwt-in" spellcheck="false" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...."></textarea>
      </div>
      <div class="dev-grid2">
        <div class="dev-field">
          <label class="dev-label">Rahasia HMAC (opsional)</label>
          <input class="dev-input dev-mono" id="jwt-secret" type="password" placeholder="secret-key" autocomplete="off">
        </div>
        <div class="dev-field">
          <label class="dev-label">Algoritma</label>
          <select class="dev-select" id="jwt-alg">
            <option value="auto">Deteksi otomatis (header)</option>
            <option value="HS256">HS256</option>
            <option value="HS384">HS384</option>
            <option value="HS512">HS512</option>
          </select>
        </div>
      </div>
      <div class="dev-row">
        <button class="dev-btn primary" id="jwt-verify">Verifikasi Tanda Tangan</button>
        <button class="dev-btn" onclick="devCopyTextById('jwt-out')">Salin Hasil</button>
      </div>
    </div>
    <div class="dev-panel"><h3>Status</h3><div id="jwt-status" class="dev-empty">Menunggu token.</div></div>
    <div class="dev-grid2">
      <div class="dev-panel"><h3>Header</h3><div class="dev-out light" id="jwt-header">—</div></div>
      <div class="dev-panel"><h3>Payload</h3><div class="dev-out light" id="jwt-payload">—</div></div>
    </div>
    <div class="dev-panel"><h3>Ringkasan <span style="margin-left:auto">${devOutBtn('jwt-out', '')}</span></h3><pre class="dev-pre dev-mono" id="jwt-out">—</pre></div>`;
}
function devJwtDecode() {
  const raw = (devQ('#jwt-in') ? devQ('#jwt-in').value : '').trim().replace(/^Bearer\s+/i, '');
  const statusEl = devQ('#jwt-status'), headEl = devQ('#jwt-header'), payEl = devQ('#jwt-payload'), outEl = devQ('#jwt-out');
  if (!raw) { statusEl.className = 'dev-empty'; statusEl.textContent = 'Menunggu token.'; headEl.textContent = '—'; payEl.textContent = '—'; outEl.textContent = '—'; return; }
  const parts = raw.split('.');
  if (parts.length !== 3) { statusEl.className = 'dev-err'; statusEl.textContent = 'Struktur tidak valid: JWT harus 3 bagian dipisah titik.'; return; }
  let header, payload;
  try { header = JSON.parse(devB64UrlToString(parts[0])); } catch (e) { statusEl.className = 'dev-err'; statusEl.textContent = 'Header bukan JSON valid.'; return; }
  try { payload = JSON.parse(devB64UrlToString(parts[1])); } catch (e) { statusEl.className = 'dev-err'; statusEl.textContent = 'Payload bukan JSON valid.'; return; }
  headEl.textContent = JSON.stringify(header, null, 2);
  payEl.textContent = JSON.stringify(payload, null, 2);
  const now = Date.now() / 1000;
  const badges = [];
  let exp = null;
  if (payload.exp != null) {
    exp = Number(payload.exp);
    if (exp < now) badges.push(`<span class="dev-badge bad">KEDALUWARSA ${devRelTime(exp)}</span>`);
    else badges.push(`<span class="dev-badge ok">BERLAKU s.d. ${devEsc(devFmtTime(exp))} (${devEsc(devRelTime(exp))})</span>`);
  } else badges.push('<span class="dev-badge warn">TANPA exp</span>');
  if (payload.nbf != null) {
    const nbf = Number(payload.nbf);
    badges.push(nbf > now ? `<span class="dev-badge warn">nbf aktif ${devEsc(devRelTime(nbf))}</span>` : '<span class="dev-badge ok">nbf OK</span>');
  }
  if (payload.iat != null) badges.push(`<span class="dev-badge info">iat ${devEsc(devFmtTime(Number(payload.iat)))}</span>`);
  statusEl.className = 'dev-row';
  statusEl.innerHTML = badges.join('');
  const rows = [];
  rows.push(`alg=${header.alg || '?'} typ=${header.typ || '-'}`);
  if (payload.sub != null) rows.push(`sub=${payload.sub}`);
  if (payload.iss != null) rows.push(`iss=${payload.iss}`);
  if (payload.aud != null) rows.push(`aud=${Array.isArray(payload.aud) ? payload.aud.join(',') : payload.aud}`);
  rows.push(`signature=${parts[2].slice(0, 16)}… (${devB64UrlToBytes(parts[2]).length} byte)`);
  rows.push(exp != null ? (exp < now ? 'STATUS: TOKEN KEDALUWARSA' : 'STATUS: token masih berlaku') : 'STATUS: tanpa masa berlaku');
  outEl.textContent = rows.join('\n');
}
async function devJwtVerify() {
  const statusEl = devQ('#jwt-status');
  const raw = (devQ('#jwt-in').value || '').trim().replace(/^Bearer\s+/i, '');
  const secret = devQ('#jwt-secret').value;
  const algSel = devQ('#jwt-alg').value;
  const parts = raw.split('.');
  if (parts.length !== 3) return showToast('Token tidak valid.', false);
  if (!secret) return showToast('Isi rahasia HMAC untuk memverifikasi.', false);
  let header = {}; try { header = JSON.parse(devB64UrlToString(parts[0])); } catch (e) {}
  const alg = algSel === 'auto' ? (header.alg || 'HS256') : algSel;
  const hashMap = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };
  const hash = hashMap[alg];
  if (!hash) { statusEl.className = 'dev-err'; statusEl.textContent = `Algoritma ${alg} tidak didukung verifikasi lokal (hanya HS*).`; return; }
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(parts[0] + '.' + parts[1]));
    const expect = devBytesToB64Url(sig);
    const ok = expect === parts[2];
    statusEl.className = 'dev-row';
    statusEl.innerHTML = (ok
      ? '<span class="dev-badge ok">TANDA TANGAN VALID</span>'
      : '<span class="dev-badge bad">TANDA TANGAN TIDAK COCOK</span>') + `<span class="dev-badge info">${alg}</span>`;
    showToast(ok ? 'Tanda tangan cocok.' : 'Tanda tangan tidak cocok.', ok);
  } catch (err) { statusEl.className = 'dev-err'; statusEl.textContent = 'Verifikasi gagal: ' + err.message; }
}
function devJwtInit() {
  const input = devQ('#jwt-in');
  input.addEventListener('input', devJwtDecode);
  devQ('#jwt-verify').addEventListener('click', devJwtVerify);
  devCopyFn = () => devQ('#jwt-out').textContent;
  devSampleFn = () => { input.value = DEV_JWT_SAMPLE; devQ('#jwt-secret').value = 'your-256-bit-secret'; devJwtDecode(); };
  devClearFn = () => { input.value = ''; devQ('#jwt-secret').value = ''; devJwtDecode(); };
}

// ============================================================
// 2. UUID & Secret Generator
// ============================================================
const DEV_ID_ALPHABET = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict';
function devRandBytes(n) { const b = new Uint8Array(n); crypto.getRandomValues(b); return b; }
function devUuidV7() {
  const b = devRandBytes(16);
  const ts = BigInt(Date.now());
  for (let i = 0; i < 6; i++) b[i] = Number((ts >> BigInt((5 - i) * 8)) & 0xffn);
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function devUlid() {
  const enc = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const rand = devRandBytes(10);
  let r = 0n; for (const x of rand) r = (r << 8n) | BigInt(x);
  let n = (BigInt(Date.now()) << 80n) | r;
  let s = '';
  for (let i = 0; i < 26; i++) { s = enc[Number(n & 31n)] + s; n >>= 5n; }
  return s;
}
function devNanoId(len, alphabet) {
  alphabet = alphabet || DEV_ID_ALPHABET;
  const b = devRandBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[b[i] % alphabet.length];
  return s;
}
function devHexSecret(len) { return Array.from(devRandBytes(len), x => x.toString(16).padStart(2, '0')).join(''); }
function devB64Secret(len) { let s = ''; devRandBytes(len).forEach(x => s += String.fromCharCode(x)); return btoa(s).replace(/=+$/, ''); }
function devPassword(len) {
  const lower = 'abcdefghijkmnpqrstuvwxyz', upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ', num = '23456789', sym = '!@#$%^&*-_=+?';
  const all = lower + upper + num + sym;
  const pick = set => set[devRandBytes(1)[0] % set.length];
  let out = [pick(lower), pick(upper), pick(num), pick(sym)];
  for (let i = out.length; i < len; i++) out.push(pick(all));
  for (let i = out.length - 1; i > 0; i--) { const j = devRandBytes(1)[0] % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
}
function devIdGenOne(type, len) {
  switch (type) {
    case 'uuid4': return crypto.randomUUID();
    case 'uuid7': return devUuidV7();
    case 'ulid': return devUlid();
    case 'nanoid': return devNanoId(len);
    case 'hex': return devHexSecret(Math.ceil(len / 2));
    case 'base64': return devB64Secret(len);
    case 'password': return devPassword(len);
    default: return crypto.randomUUID();
  }
}
function devIdRender() {
  const opts = [['uuid4', 'UUID v4'], ['uuid7', 'UUID v7'], ['ulid', 'ULID'], ['nanoid', 'NanoID'], ['hex', 'Hex Secret'], ['base64', 'Base64 Secret'], ['password', 'Kata Sandi Kuat']];
  return `
    <div class="dev-panel">
      <h3>Generator Identitas</h3>
      <div class="dev-grid2">
        <div class="dev-field">
          <label class="dev-label">Jenis</label>
          <select class="dev-select" id="id-type">${opts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</select>
        </div>
        <div class="dev-field">
          <label class="dev-label">Jumlah <span class="dev-hint">1–100</span></label>
          <input class="dev-input" id="id-count" type="number" min="1" max="100" value="5">
        </div>
      </div>
      <div class="dev-field" id="id-len-wrap">
        <label class="dev-label">Panjang</label>
        <input class="dev-input" id="id-len" type="number" min="4" max="128" value="21">
      </div>
      <div class="dev-row">
        <button class="dev-btn primary" id="id-gen">Buat Sekarang</button>
        <button class="dev-btn" onclick="devCopyTextById('id-out')">Salin Semua</button>
      </div>
    </div>
    <div class="dev-panel">
      <h3>Hasil <span class="dev-badge info" id="id-badge">UUID v4</span></h3>
      <div id="id-list"><div class="dev-empty">Tekan "Buat Sekarang".</div></div>
      <textarea class="dev-textarea dev-mono" id="id-out" style="margin-top:12px;min-height:80px" spellcheck="false" readonly placeholder="Hasil akan tampil di sini..."></textarea>
    </div>`;
}
function devIdGenerate() {
  const type = devQ('#id-type').value;
  const count = Math.max(1, Math.min(100, parseInt(devQ('#id-count').value, 10) || 1));
  const len = Math.max(4, Math.min(128, parseInt(devQ('#id-len').value, 10) || 21));
  const vals = Array.from({ length: count }, () => devIdGenOne(type, len));
  devQ('#id-list').innerHTML = vals.map(v =>
    `<div class="dev-list-row"><span class="txt">${devEsc(v)}</span><button class="dev-copy1" title="Salin">${DEV_COPY_SVG}</button></div>`).join('');
  devQA('#id-list .dev-copy1').forEach((btn, i) => { btn.onclick = () => devCopyText(vals[i], 'Nilai'); });
  devQ('#id-out').value = vals.join('\n');
  devQ('#id-badge').textContent = devQ('#id-type').selectedOptions[0].textContent;
}
function devIdInit() {
  const typeSel = devQ('#id-type'), lenWrap = devQ('#id-len-wrap');
  const toggleLen = () => { lenWrap.style.display = ['nanoid', 'hex', 'base64', 'password'].includes(typeSel.value) ? '' : 'none'; };
  typeSel.addEventListener('change', toggleLen); toggleLen();
  devQ('#id-gen').addEventListener('click', devIdGenerate);
  devCopyFn = () => devQ('#id-out') ? devQ('#id-out').value : '';
  devSampleFn = () => { devIdGenerate(); showToast('Contoh dibuat.'); };
  devClearFn = () => { devQ('#id-list').innerHTML = '<div class="dev-empty">Tekan "Buat Sekarang".</div>'; devQ('#id-out').value = ''; };
  devIdGenerate();
}

// ============================================================
// 3. JSON Studio & Converter
// ============================================================
const DEV_JSON_SAMPLE = '{"id":42,"name":"FolioStudio","active":true,"tags":["pdf","office"],"owner":{"email":"admin@foliostudio.id","tier":"pro"},"score":9.5,"deleted":null}';
function devPascal(s) { return String(s).replace(/[^a-zA-Z0-9]+(.)?/g, (m, c) => c ? c.toUpperCase() : '').replace(/^./, c => c.toUpperCase()); }
function devTsType(v, hint, out, depth) {
  if (v === null) return 'any';
  if (Array.isArray(v)) { if (!v.length) return 'any[]'; return devTsType(v[0], hint, out, depth) + '[]'; }
  if (typeof v === 'object') { devTsInterface(v, devPascal(hint), out, depth); return devPascal(hint); }
  if (typeof v === 'number') return Number.isInteger(v) ? 'number' : 'number';
  if (typeof v === 'boolean') return 'boolean';
  return 'string';
}
function devTsInterface(obj, name, out, depth) {
  const pad = '  '.repeat(depth);
  const lines = [`${pad}export interface ${name} {`];
  Object.keys(obj).forEach(k => {
    const opt = obj[k] === null ? '?' : '';
    lines.push(`${pad}  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${opt}: ${devTsType(obj[k], k, out, depth + 1)};`);
  });
  lines.push(`${pad}}`);
  out.push(lines.join('\n'));
}
function devJsonToTs(data) {
  const out = [];
  if (Array.isArray(data)) { devTsInterface(data[0] || {}, 'Item', out, 0); out.push('export type Root = Item[];'); }
  else if (data && typeof data === 'object') devTsInterface(data, 'Root', out, 0);
  else out.push('export type Root = ' + devTsType(data, 'Root', out, 0) + ';');
  return out.join('\n\n');
}
function devJsonToJava(data, className) {
  const obj = Array.isArray(data) ? (data[0] || {}) : (data || {});
  const cls = className || 'Root';
  const typeOf = v => Array.isArray(v) ? 'List<Object>' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'double') : typeof v === 'boolean' ? 'boolean' : 'String';
  const f = k => '  private ' + typeOf(obj[k]) + ' ' + k + ';';
  const g = k => `  public ${typeOf(obj[k])} get${devPascal(k)}() { return ${k}; }`;
  const s = k => `  public void set${devPascal(k)}(${typeOf(obj[k])} ${k}) { this.${k} = ${k}; }`;
  const body = Object.keys(obj).map(f).join('\n');
  const acc = Object.keys(obj).map(k => `\n${g(k)}\n${s(k)}`).join('\n');
  return `import java.util.List;\n\npublic class ${cls} {\n${body}\n${acc}\n}`;
}
function devJsonToCsv(data) {
  if (!Array.isArray(data)) throw new Error('CSV memerlukan array of object.');
  const rows = data.filter(x => x && typeof x === 'object' && !Array.isArray(x));
  if (!rows.length) throw new Error('Tidak ada objek untuk dijadikan baris CSV.');
  const cols = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
  const cell = v => v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
  const esc = v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  return [cols.join(','), ...rows.map(r => cols.map(c => esc(cell(r[c]))).join(','))].join('\n');
}
function devJsonToSql(data, table) {
  const rows = Array.isArray(data) ? data : [data];
  const valid = rows.filter(x => x && typeof x === 'object' && !Array.isArray(x));
  if (!valid.length) throw new Error('SQL memerlukan objek.');
  const cols = Array.from(new Set(valid.flatMap(r => Object.keys(r))));
  const t = (table || 'my_table').replace(/[^\w.]/g, '');
  const lit = v => v == null ? 'NULL' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : "'" + String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''") + "'";
  const head = `INSERT INTO ${t} (${cols.join(', ')}) VALUES`;
  return valid.map(r => `  (${cols.map(c => lit(r[c])).join(', ')})`).join(',\n') + ';';
}
function devJsonRender() {
  return `
    <div class="dev-panel">
      <h3>Input JSON</h3>
      <div class="dev-field">
        <textarea class="dev-textarea" id="json-in" spellcheck="false" style="min-height:170px" placeholder='{"nama":"FolioStudio","versi":2.1}'></textarea>
      </div>
      <div class="dev-row">
        <button class="dev-btn primary" data-mode="format">Format (Pretty)</button>
        <button class="dev-btn" data-mode="minify">Minify</button>
        <button class="dev-btn" data-mode="sort">Urutkan Kunci</button>
        <button class="dev-btn" data-mode="ts">Ke TypeScript</button>
        <button class="dev-btn" data-mode="java">Ke Java</button>
        <button class="dev-btn" data-mode="csv">Ke CSV</button>
        <button class="dev-btn" data-mode="sql">Ke SQL INSERT</button>
      </div>
    </div>
    <div class="dev-panel">
      <h3>Hasil <span class="dev-badge info" id="json-badge">siap</span> <span style="margin-left:auto">${devOutBtn('json-out', '')}</span></h3>
      <div id="json-err"></div>
      <pre class="dev-pre dev-mono dev-out" id="json-out" style="margin-top:8px;max-height:520px">Menunggu input JSON.</pre>
    </div>`;
}
function devJsonSort(o) {
  if (Array.isArray(o)) return o.map(devJsonSort);
  if (o && typeof o === 'object') { const r = {}; Object.keys(o).sort().forEach(k => r[k] = devJsonSort(o[k])); return r; }
  return o;
}
function devJsonRun(mode) {
  const errEl = devQ('#json-err'), outEl = devQ('#json-out'), badge = devQ('#json-badge');
  errEl.innerHTML = '';
  const raw = devQ('#json-in').value.trim();
  if (!raw) { badge.className = 'dev-badge warn'; badge.textContent = 'kosong'; outEl.textContent = 'Menunggu input JSON.'; return; }
  let data;
  try { data = JSON.parse(raw); }
  catch (e) { badge.className = 'dev-badge bad'; badge.textContent = 'error'; errEl.innerHTML = `<div class="dev-err">JSON tidak valid: ${devEsc(e.message)}</div>`; return; }
  try {
    let out;
    if (mode === 'format') out = JSON.stringify(data, null, 2);
    else if (mode === 'minify') out = JSON.stringify(data);
    else if (mode === 'sort') out = JSON.stringify(devJsonSort(data), null, 2);
    else if (mode === 'ts') out = devJsonToTs(data);
    else if (mode === 'java') out = devJsonToJava(data);
    else if (mode === 'csv') out = devJsonToCsv(data);
    else if (mode === 'sql') out = devJsonToSql(data);
    else out = JSON.stringify(data, null, 2);
    outEl.textContent = out;
    badge.className = 'dev-badge ok'; badge.textContent = mode;
  } catch (e) { badge.className = 'dev-badge bad'; badge.textContent = 'gagal'; errEl.innerHTML = `<div class="dev-err">${devEsc(e.message)}</div>`; }
}
function devJsonInit() {
  const ta = devQ('#json-in');
  devQA('[data-mode]').forEach(b => b.addEventListener('click', () => devJsonRun(b.dataset.mode)));
  ta.addEventListener('input', () => devJsonRun('format'));
  devCopyFn = () => devQ('#json-out').textContent;
  devSampleFn = () => { ta.value = DEV_JSON_SAMPLE; devJsonRun('format'); };
  devClearFn = () => { ta.value = ''; devQ('#json-out').textContent = 'Menunggu input JSON.'; devQ('#json-err').innerHTML = ''; devQ('#json-badge').className = 'dev-badge info'; devQ('#json-badge').textContent = 'siap'; };
  if (!ta.value) { ta.value = DEV_JSON_SAMPLE; devJsonRun('format'); }
}

// ============================================================
// 4. Regex Tester & Debugger
// ============================================================
const DEV_REGEX_SAMPLE = 'Hubungi saya di 0812-3456-7890 atau admin@foliostudio.id. NIK 3273012501900001, kode pos 40123. Server 192.168.1.10 aktif.';
const DEV_REGEX_PRESETS = [
  { name: 'Email', pat: '[\\w.+-]+@[\\w-]+\\.[\\w.]+', flags: 'g' },
  { name: 'No. HP Indonesia', pat: '(?:\\+62|62|0)8[1-9][0-9]{6,10}', flags: 'g' },
  { name: 'NIK (16 digit)', pat: '\\b\\d{16}\\b', flags: 'g' },
  { name: 'NPWP', pat: '\\b\\d{2}\\.\\d{3}\\.\\d{3}\\.\\d-\\d{3}\\.\\d{3}\\b', flags: 'g' },
  { name: 'Kode Pos', pat: '\\b\\d{5}\\b', flags: 'g' },
  { name: 'Plat Nomor', pat: '\\b[A-Z]{1,2}\\s?\\d{1,4}\\s?[A-Z]{0,3}\\b', flags: 'g' },
  { name: 'URL', pat: 'https?:\\/\\/[^\\s]+', flags: 'g' },
  { name: 'IPv4', pat: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b', flags: 'g' },
  { name: 'Tanggal (DD/MM/YYYY)', pat: '\\b\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}\\b', flags: 'g' },
  { name: 'Password kuat', pat: '(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w]).{8,}', flags: 'g' },
];
function devRegexRender() {
  const flagBtns = ['g', 'i', 'm', 's', 'u'].map(f => `<button class="dev-chip dev-flag" data-flag="${f}">${f}</button>`).join('');
  return `
    <div class="dev-panel">
      <h3>Pola &amp; Opsi</h3>
      <div class="dev-field">
        <label class="dev-label">Pola RegExp <span class="dev-hint">tanpa garis miring pembuka/penutup</span></label>
        <input class="dev-input dev-mono" id="rx-pattern" spellcheck="false" placeholder="[\\w.+-]+@[\\w-]+\\.[\\w.]+">
      </div>
      <div class="dev-field">
        <label class="dev-label">Flag</label>
        <div class="dev-chips">${flagBtns}</div>
      </div>
      <div class="dev-field">
        <label class="dev-label">Teks Uji</label>
        <textarea class="dev-textarea" id="rx-text" spellcheck="false" style="min-height:120px" placeholder="Tempel teks..."></textarea>
      </div>
      <div class="dev-field">
        <label class="dev-label">Ganti dengan <span class="dev-hint">untuk uji replace, mis. &lt;$1&gt;</span></label>
        <input class="dev-input dev-mono" id="rx-replace" spellcheck="false" placeholder="$&">
      </div>
    </div>
    <div class="dev-panel">
      <h3>Preset Indonesia</h3>
      <div class="dev-chips">${DEV_REGEX_PRESETS.map((p, i) => `<button class="dev-chip" data-preset="${i}">${devEsc(p.name)}</button>`).join('')}</div>
    </div>
    <div class="dev-panel"><h3>Pratinjau Sorotan</h3><div id="rx-err"></div><div class="dev-out light dev-mono" id="rx-preview" style="max-height:280px">Menunggu pola.</div></div>
    <div class="dev-grid2">
      <div class="dev-panel"><h3>Daftar Match <span class="dev-badge info" id="rx-count">0</span></h3><div class="dev-table-wrap" style="max-height:320px;overflow:auto"><table class="dev-table"><thead><tr><th>#</th><th>Indeks</th><th>Nilai</th><th>Grup</th></tr></thead><tbody id="rx-rows"></tbody></table></div></div>
      <div class="dev-panel"><h3>Hasil Replace <span style="margin-left:auto">${devOutBtn('rx-replaced', '')}</span></h3><pre class="dev-pre dev-mono dev-out light" id="rx-replaced" style="max-height:320px">—</pre></div>
    </div>`;
}
function devRegexFlags() { return devQA('.dev-flag.active').map(b => b.dataset.flag).join(''); }
function devRegexRun() {
  const errEl = devQ('#rx-err'), prevEl = devQ('#rx-preview'), rowsEl = devQ('#rx-rows'), countEl = devQ('#rx-count'), repEl = devQ('#rx-replaced');
  const pattern = devQ('#rx-pattern').value, text = devQ('#rx-text').value, flags = devRegexFlags();
  errEl.innerHTML = '';
  if (!pattern) { prevEl.textContent = 'Menunggu pola.'; rowsEl.innerHTML = ''; countEl.textContent = '0'; return; }
  let re;
  try { re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g'); }
  catch (e) { errEl.innerHTML = `<div class="dev-err">Pola tidak valid: ${devEsc(e.message)}</div>`; prevEl.textContent = 'Menunggu pola.'; return; }
  const spans = [];
  let m, guard = 0, html = '', last = 0;
  while ((m = re.exec(text)) !== null && guard++ < 2000) {
    spans.push({ index: m.index, value: m[0], groups: m.slice(1) });
    if (m[0] === '') re.lastIndex++;
    else if (!flags.includes('g')) break;
  }
  spans.forEach((s, i) => {
    html += devEsc(text.slice(last, s.index)) + `<span class="dev-mark${i % 2 ? ' alt' : ''}">${devEsc(s.value) || '∅'}</span>`;
    last = s.index + s.value.length;
  });
  html += devEsc(text.slice(last));
  prevEl.innerHTML = spans.length ? html : '<span class="dev-hint">Tidak ada kecocokan.</span>';
  rowsEl.innerHTML = spans.map((s, i) => `<tr><td>${i + 1}</td><td>${s.index}</td><td>${devEsc(s.value)}</td><td>${s.groups.map(g => devEsc(g == null ? '—' : g)).join(' · ') || '—'}</td></tr>`).join('');
  countEl.textContent = spans.length;
  let repl = '—';
  try { repl = text.replace(new RegExp(pattern, flags), devQ('#rx-replace').value); } catch (e) { repl = '—'; }
  repEl.textContent = repl;
}
function devRegexInit() {
  devQA('.dev-flag').forEach(b => {
    if (b.dataset.flag === 'g') b.classList.add('active');
    b.addEventListener('click', () => { b.classList.toggle('active'); devRegexRun(); });
  });
  devQA('[data-preset]').forEach(b => b.addEventListener('click', () => {
    const p = DEV_REGEX_PRESETS[+b.dataset.preset];
    devQ('#rx-pattern').value = p.pat;
    devQA('.dev-flag').forEach(f => f.classList.toggle('active', p.flags.includes(f.dataset.flag)));
    devRegexRun();
  }));
  ['#rx-pattern', '#rx-text', '#rx-replace'].forEach(s => devQ(s).addEventListener('input', devRegexRun));
  devCopyFn = () => {
    const rows = devQA('#rx-rows tr').map(tr => Array.from(tr.children).map(td => td.textContent).join('\t'));
    return rows.join('\n');
  };
  devSampleFn = () => {
    devQ('#rx-pattern').value = DEV_REGEX_PRESETS[0].pat;
    devQA('.dev-flag').forEach(f => f.classList.toggle('active', f.dataset.flag === 'g'));
    devQ('#rx-text').value = DEV_REGEX_SAMPLE;
    devRegexRun();
  };
  devClearFn = () => { devQ('#rx-pattern').value = ''; devQ('#rx-text').value = ''; devQ('#rx-replace').value = ''; devRegexRun(); };
  if (!devQ('#rx-text').value) devSampleFn();
}

// ============================================================
// 5. Cron Parser & Generator
// ============================================================
const DEV_CRON_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DEV_CRON_DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DEV_CRON_DOW_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DEV_CRON_PRESETS = [
  { label: 'Tiap 5 menit', expr: '*/5 * * * *' },
  { label: 'Tiap jam', expr: '0 * * * *' },
  { label: 'Tiap hari 09:00', expr: '0 9 * * *' },
  { label: 'Hari kerja 08:30', expr: '30 8 * * 1-5' },
  { label: 'Setiap Senin 07:00', expr: '0 7 * * 1' },
  { label: 'Awal bulan 00:00', expr: '0 0 1 * *' },
  { label: 'Tiap 15 menit (6 field)', expr: '0 */15 * * * *' },
  { label: 'Tiap 30 detik', expr: '*/30 * * * * *' },
];
function devCronParseField(raw, min, max, names) {
  raw = String(raw).trim().toLowerCase();
  const res = { any: raw === '*' || raw === '?', step: null, set: new Set() };
  const norm = v => {
    if (names) { const i = names.indexOf(v); if (i >= 0) return names === DEV_CRON_MONTHS ? i + 1 : i; }
    return parseInt(v, 10);
  };
  for (const chunk of raw.split(',')) {
    let step = 1, body = chunk;
    const slash = chunk.split('/');
    if (slash.length === 2) { body = slash[0]; step = parseInt(slash[1], 10) || 1; }
    let start, end;
    if (body === '*' || body === '?') { start = min; end = max; }
    else if (body.includes('-')) { const p = body.split('-'); start = norm(p[0]); end = norm(p[1]); }
    else { start = norm(body); end = (slash.length === 2) ? max : start; }
    if (isNaN(start) || isNaN(end)) throw new Error('Nilai field tidak valid: ' + chunk);
    if (step > 1) res.step = step;
    for (let v = start; v <= end; v += step) {
      let val = v;
      if (max === 6 && names === DEV_CRON_DOWS && val === 7) val = 0;
      res.set.add(val);
    }
  }
  return res;
}
function devCronFieldText(p, min, max, type) {
  if (p.any) return null;
  const vals = Array.from(p.set).sort((a, b) => a - b);
  if (type === 'minute' && p.step && p.step > 1) return `setiap ${p.step} menit`;
  if (type === 'second' && p.step && p.step > 1) return `setiap ${p.step} detik`;
  if (type === 'hour' && p.step && p.step > 1) return `setiap ${p.step} jam`;
  return null;
}
function devCronDescribe(fields, hasSec) {
  const [s, mi, h, dom, mon, dow] = hasSec ? [fields[0], fields[1], fields[2], fields[3], fields[4], fields[5]] : [null, fields[0], fields[1], fields[2], fields[3], fields[4]];
  const ps = s ? devCronParseField(s, 0, 59) : null;
  const pmi = devCronParseField(mi, 0, 59), ph = devCronParseField(h, 0, 23);
  const pdom = devCronParseField(dom, 1, 31), pmon = devCronParseField(mon, 1, 12, DEV_CRON_MONTHS), pdow = devCronParseField(dow, 0, 6, DEV_CRON_DOWS);
  const seg = [];
  const secStep = ps && devCronFieldText(ps, 0, 59, 'second');
  const minStep = devCronFieldText(pmi, 0, 59, 'minute');
  const hrStep = devCronFieldText(ph, 0, 23, 'hour');
  if (secStep) seg.push(secStep);
  if (minStep) seg.push(minStep);
  if (hrStep) seg.push(hrStep);
  if (!seg.length) {
    const hVals = ph.any ? null : Array.from(ph.set).sort((a, b) => a - b);
    const mVals = pmi.any ? null : Array.from(pmi.set).sort((a, b) => a - b);
    if (hVals && mVals) seg.push('pukul ' + mVals.map(m => hVals.map(hh => `${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}`).join(', ')).join(', '));
    else if (hVals && pmi.any) seg.push('setiap menit di jam ' + hVals.map(hh => String(hh).padStart(2, '0')).join(', '));
    else if (mVals) seg.push('menit ke-' + mVals.join(', ') + ' tiap jam');
    else seg.push('setiap menit');
  } else {
    const mVals = pmi.any ? null : Array.from(pmi.set).sort((a, b) => a - b);
    const hVals = ph.any ? null : Array.from(ph.set).sort((a, b) => a - b);
    if (hVals && mVals && !minStep && !hrStep && !secStep) { seg.length = 0; seg.push('pukul ' + mVals.map(m => hVals.map(hh => `${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}`).join(', ')).join(', ')); }
  }
  if (!pmon.any) seg.push('pada bulan ' + Array.from(pmon.set).sort((a, b) => a - b).map(m => DEV_CRON_MONTHS[m - 1]).join(', '));
  if (!pdom.any && pdow.any) seg.push('tanggal ' + Array.from(pdom.set).sort((a, b) => a - b).join(', '));
  else if (pdom.any && !pdow.any) seg.push('pada ' + Array.from(pdow.set).sort((a, b) => a - b).map(d => DEV_CRON_DOW_ID[d]).join(', '));
  else if (!pdom.any && !pdow.any) seg.push('tanggal ' + Array.from(pdom.set).sort((a, b) => a - b).join(', ') + ' atau hari ' + Array.from(pdow.set).sort((a, b) => a - b).map(d => DEV_CRON_DOW_ID[d]).join(', '));
  return 'Jalan ' + seg.join(' · ') + '.';
}
function devCronNext(fields, hasSec, limit) {
  const [s, mi, h, dom, mon, dow] = hasSec ? [fields[0], fields[1], fields[2], fields[3], fields[4], fields[5]] : ['0', fields[0], fields[1], fields[2], fields[3], fields[4]];
  const ps = devCronParseField(s, 0, 59), pmi = devCronParseField(mi, 0, 59), ph = devCronParseField(h, 0, 23);
  const pdom = devCronParseField(dom, 1, 31), pmon = devCronParseField(mon, 1, 12, DEV_CRON_MONTHS), pdow = devCronParseField(dow, 0, 6, DEV_CRON_DOWS);
  const domAny = pdom.any, dowAny = pdow.any;
  const d = new Date(); d.setMilliseconds(0);
  if (!hasSec) d.setSeconds(0);
  else d.setSeconds(d.getSeconds() + 1);
  const out = []; let guard = 0;
  const stepMs = hasSec ? 1000 : 60000;
  while (out.length < limit && guard++ < 700000) {
    if (!hasSec) d.setTime(d.getTime() + stepMs);
    const sec = d.getSeconds(), mn = d.getMinutes(), hr = d.getHours(), day = d.getDate(), mo = d.getMonth() + 1, wd = d.getDay();
    const dayOk = (domAny && dowAny) ? true : (domAny ? pdow.set.has(wd) : (dowAny ? pdom.set.has(day) : (pdom.set.has(day) || pdow.set.has(wd))));
    if (ps.set.has(sec) && pmi.set.has(mn) && ph.set.has(hr) && pmon.set.has(mo) && dayOk) out.push(new Date(d));
    if (hasSec) d.setTime(d.getTime() + 1000);
  }
  return out;
}
function devCronRender() {
  return `
    <div class="dev-panel">
      <h3>Ekspresi Cron</h3>
      <div class="dev-field">
        <label class="dev-label">Cron <span class="dev-hint">5 field (m h dom mon dow) atau 6 field (+detik)</span></label>
        <input class="dev-input dev-mono" id="cron-in" spellcheck="false" placeholder="0 9 * * 1-5">
      </div>
      <div class="dev-row">
        <button class="dev-btn primary" id="cron-parse">Terjemahkan</button>
        <button class="dev-btn" onclick="devCopyTextById('cron-out','Ringkasan')">Salin Ringkasan</button>
      </div>
    </div>
    <div class="dev-panel">
      <h3>Preset Cepat</h3>
      <div class="dev-chips">${DEV_CRON_PRESETS.map((p, i) => `<button class="dev-chip" data-preset="${i}">${devEsc(p.label)}</button>`).join('')}</div>
    </div>
    <div class="dev-panel"><h3>Terjemahan</h3><div id="cron-err"></div><div class="dev-out dev-mono" id="cron-desc">—</div></div>
    <div class="dev-grid2">
      <div class="dev-panel"><h3>Format Field</h3><div class="dev-kv" id="cron-fields"></div></div>
      <div class="dev-panel"><h3>10 Jadwal Berikutnya</h3><table class="dev-table"><tbody id="cron-next"></tbody></table></div>
    </div>
    <div class="dev-panel"><h3>Ringkasan <span style="margin-left:auto">${devOutBtn('cron-out', '')}</span></h3><pre class="dev-pre dev-mono" id="cron-out">—</pre></div>`;
}
function devCronRun() {
  const errEl = devQ('#cron-err'), descEl = devQ('#cron-desc'), fieldsEl = devQ('#cron-fields'), nextEl = devQ('#cron-next'), outEl = devQ('#cron-out');
  errEl.innerHTML = '';
  const raw = devQ('#cron-in').value.trim();
  if (!raw) { descEl.textContent = '—'; fieldsEl.innerHTML = ''; nextEl.innerHTML = ''; outEl.textContent = '—'; return; }
  const fields = raw.split(/\s+/);
  if (fields.length !== 5 && fields.length !== 6) { errEl.innerHTML = '<div class="dev-err">Cron harus 5 atau 6 field.</div>'; descEl.textContent = '—'; return; }
  const hasSec = fields.length === 6;
  const labels = hasSec ? ['Detik', 'Menit', 'Jam', 'Tanggal', 'Bulan', 'Hari'] : ['Menit', 'Jam', 'Tanggal', 'Bulan', 'Hari'];
  try {
    const desc = devCronDescribe(fields, hasSec);
    descEl.textContent = desc;
    fieldsEl.innerHTML = fields.map((f, i) => `<span class="k">${labels[i]}</span><span class="v">${devEsc(f)}</span>`).join('');
    const next = devCronNext(fields, hasSec, 10);
    nextEl.innerHTML = next.length ? next.map(d => `<tr><td>${devEsc(d.toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'medium' }))}</td></tr>`).join('') : '<tr><td class="dev-hint">Tidak ditemukan dalam rentang penelusuran.</td></tr>';
    outEl.textContent = desc + '\n\nBerikutnya:\n' + next.map(d => '- ' + d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' })).join('\n');
  } catch (e) { errEl.innerHTML = `<div class="dev-err">${devEsc(e.message)}</div>`; descEl.textContent = '—'; fieldsEl.innerHTML = ''; nextEl.innerHTML = ''; outEl.textContent = '—'; }
}
function devCronInit() {
  devQ('#cron-in').addEventListener('input', devCronRun);
  devQ('#cron-parse').addEventListener('click', devCronRun);
  devQA('[data-preset]').forEach(b => b.addEventListener('click', () => { devQ('#cron-in').value = DEV_CRON_PRESETS[+b.dataset.preset].expr; devCronRun(); }));
  devCopyFn = () => devQ('#cron-out').textContent;
  devSampleFn = () => { devQ('#cron-in').value = '30 8 * * 1-5'; devCronRun(); };
  devClearFn = () => { devQ('#cron-in').value = ''; devCronRun(); };
  if (!devQ('#cron-in').value) devSampleFn();
}

// ============================================================
// 6. Base64, URL & Auth
// ============================================================
const DEV_ENC_TABS = [['base64', 'Base64'], ['url', 'URL'], ['query', 'Query Editor'], ['basic', 'Basic Auth'], ['datauri', 'File → Data URI']];
let devEncActive = 'base64';
function devB64Enc(str) { const b = new TextEncoder().encode(str); let bin = ''; b.forEach(x => bin += String.fromCharCode(x)); return btoa(bin); }
function devB64Dec(b64) { const bin = atob(String(b64).replace(/\s/g, '')); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); }
function devEncRender() {
  return `
    <div class="dev-panel" style="padding-bottom:12px">
      <div class="dev-tabs" id="enc-tabs">
        ${DEV_ENC_TABS.map(t => `<button class="dev-tab${t[0] === devEncActive ? ' active' : ''}" data-etab="${t[0]}">${devEsc(t[1])}</button>`).join('')}
      </div>
      <div id="enc-stage"></div>
    </div>`;
}
function devEncBase64Html() {
  return `
    <div class="dev-field"><label class="dev-label">Teks / Base64</label><textarea class="dev-textarea" id="b64-in" spellcheck="false" style="min-height:130px"></textarea></div>
    <div class="dev-row">
      <button class="dev-btn primary" id="b64-enc">Encode →</button>
      <button class="dev-btn" id="b64-dec">← Decode</button>
      <button class="dev-btn" onclick="devCopyTextById('b64-out','Hasil')">Salin Hasil</button>
    </div>
    <div class="dev-field" style="margin-top:12px"><label class="dev-label">Hasil</label><textarea class="dev-textarea dev-mono" id="b64-out" spellcheck="false" readonly style="min-height:130px"></textarea></div>`;
}
function devEncUrlHtml() {
  return `
    <div class="dev-field"><label class="dev-label">Teks / URL</label><textarea class="dev-textarea" id="url-in" spellcheck="false" style="min-height:130px"></textarea></div>
    <div class="dev-row">
      <button class="dev-btn primary" id="url-enc">Encode (URI Component)</button>
      <button class="dev-btn" id="url-dec">Decode</button>
      <button class="dev-btn" onclick="devCopyTextById('url-out','Hasil')">Salin Hasil</button>
    </div>
    <div class="dev-field" style="margin-top:12px"><label class="dev-label">Hasil</label><textarea class="dev-textarea dev-mono" id="url-out" spellcheck="false" readonly style="min-height:130px"></textarea></div>`;
}
function devEncQueryHtml() {
  return `
    <div class="dev-field"><label class="dev-label">URL atau query string</label><input class="dev-input dev-mono" id="q-in" spellcheck="false" placeholder="https://api.foliostudio.id/v1/items?page=1&limit=20&q=pdf"></div>
    <div class="dev-row" style="margin-bottom:12px"><button class="dev-btn primary" id="q-parse">Urai</button><button class="dev-btn" id="q-build">Bangun Ulang</button></div>
    <div id="q-rows"></div>
    <div class="dev-field" style="margin-top:12px"><label class="dev-label">Hasil URL</label><input class="dev-input dev-mono" id="q-out" readonly></div>`;
}
function devEncBasicHtml() {
  return `
    <div class="dev-grid2">
      <div class="dev-field"><label class="dev-label">Username</label><input class="dev-input dev-mono" id="auth-user" autocomplete="off" placeholder="admin"></div>
      <div class="dev-field"><label class="dev-label">Password</label><input class="dev-input dev-mono" id="auth-pass" type="password" autocomplete="off" placeholder="rahasia"></div>
    </div>
    <div class="dev-field"><label class="dev-label">Header Authorization ${devOutBtn('auth-out', '')}</label><textarea class="dev-textarea dev-mono" id="auth-out" readonly style="min-height:64px"></textarea></div>
    <div class="dev-row"><button class="dev-btn primary" id="auth-gen">Buat Header</button></div>`;
}
function devEncDataUriHtml() {
  return `
    <div class="dev-field"><label class="dev-label">Pilih berkas (tetap di browser)</label><input class="dev-input" type="file" id="du-file"></div>
    <div id="du-info" class="dev-hint" style="margin-bottom:12px">Belum ada berkas.</div>
    <div class="dev-field"><label class="dev-label">Data URI ${devOutBtn('du-out', '')}</label><textarea class="dev-textarea dev-mono" id="du-out" readonly style="min-height:130px"></textarea></div>`;
}
function devEncTab(tab) {
  devEncActive = tab;
  const stage = devQ('#enc-stage');
  devQA('#enc-tabs .dev-tab').forEach(t => t.classList.toggle('active', t.dataset.etab === tab));
  devCopyFn = null;
  if (tab === 'base64') {
    stage.innerHTML = devEncBase64Html();
    const run = enc => { try { devQ('#b64-out').value = enc ? devB64Enc(devQ('#b64-in').value) : devB64Dec(devQ('#b64-in').value); } catch (e) { devQ('#b64-out').value = 'Error: ' + e.message; } };
    devQ('#b64-enc').onclick = () => run(true); devQ('#b64-dec').onclick = () => run(false);
    devCopyFn = () => devQ('#b64-out').value;
  } else if (tab === 'url') {
    stage.innerHTML = devEncUrlHtml();
    const run = enc => { try { devQ('#url-out').value = enc ? encodeURIComponent(devQ('#url-in').value) : decodeURIComponent(devQ('#url-in').value); } catch (e) { devQ('#url-out').value = 'Error: ' + e.message; } };
    devQ('#url-enc').onclick = () => run(true); devQ('#url-dec').onclick = () => run(false);
    devCopyFn = () => devQ('#url-out').value;
  } else if (tab === 'query') {
    stage.innerHTML = devEncQueryHtml();
    const parse = () => {
      const raw = devQ('#q-in').value.trim();
      let base = '', params;
      try { const u = new URL(raw); base = u.origin + u.pathname; params = u.searchParams; }
      catch (e) { params = new URLSearchParams(raw.replace(/^[?]/, '')); }
      const rows = [];
      params.forEach((v, k) => rows.push({ k, v }));
      if (!rows.length) { devQ('#q-rows').innerHTML = '<div class="dev-empty">Tidak ada parameter.</div>'; return; }
      devQ('#q-rows').innerHTML = rows.map((r, i) => `<div class="dev-list-row"><input class="dev-input dev-mono" data-qk="${i}" value="${devEsc(r.k)}" style="max-width:180px"><input class="dev-input dev-mono" data-qv="${i}" value="${devEsc(r.v)}"><button class="dev-btn sm" data-qdel="${i}">Hapus</button></div>`).join('');
      devQA('[data-qdel]').forEach(b => b.onclick = () => { b.parentElement.remove(); devEncBuild(base); });
      devQA('[data-qk],[data-qv]').forEach(inp => inp.oninput = () => devEncBuild(base));
      devEncBuild(base);
    };
    const build = base => devEncBuild(base);
    devQ('#q-parse').onclick = parse;
    devQ('#q-build').onclick = () => devEncBuild('');
    parse();
    devCopyFn = () => devQ('#q-out').value;
  } else if (tab === 'basic') {
    stage.innerHTML = devEncBasicHtml();
    const gen = () => {
      const u = devQ('#auth-user').value, p = devQ('#auth-pass').value;
      try { devQ('#auth-out').value = 'Authorization: Basic ' + devB64Enc(u + ':' + p); } catch (e) { devQ('#auth-out').value = 'Error: ' + e.message; }
    };
    devQ('#auth-gen').onclick = gen;
    devQ('#auth-user').oninput = gen; devQ('#auth-pass').oninput = gen;
    gen();
    devCopyFn = () => devQ('#auth-out').value;
  } else {
    stage.innerHTML = devEncDataUriHtml();
    devQ('#du-file').onchange = e => {
      const f = e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = ev => { const uri = ev.target.result; devQ('#du-out').value = uri; devQ('#du-info').innerHTML = `<strong>${devEsc(f.name)}</strong> · ${devEsc(f.type || 'tipe tidak diketahui')} · ukuran berkas ${devBytes(f.size)} · Data URI ${devBytes(uri.length)}`; };
      r.readAsDataURL(f);
    };
    devCopyFn = () => devQ('#du-out').value;
  }
}
function devEncBuild(base) {
  const params = new URLSearchParams();
  devQA('[data-qk]').forEach(kInp => {
    const i = kInp.dataset.qk;
    const vInp = devQ(`[data-qv="${i}"]`);
    if (kInp.value) params.append(kInp.value, vInp ? vInp.value : '');
  });
  const qs = params.toString();
  devQ('#q-out').value = base ? base + (qs ? '?' + qs : '') : qs;
}
function devEncInit() {
  devQA('#enc-tabs .dev-tab').forEach(t => t.onclick = () => devEncTab(t.dataset.etab));
  devEncTab(devEncActive);
  devCopyFn = () => { const el = devQ('#enc-stage textarea[readonly]'); return el ? el.value : ''; };
  devSampleFn = () => { devEncActive = 'base64'; devEncTab('base64'); devQ('#b64-in').value = 'Nama: Budi Santoso, Kota: Jakarta'; devQ('#b64-out').value = devB64Enc(devQ('#b64-in').value); };
  devClearFn = () => { devEncTab(devEncActive); };
}

// ============================================================
// 7. Hash, HMAC & Checksum
// ============================================================
const DEV_HASH_ALGOS = [['SHA-1', 'SHA-1'], ['SHA-256', 'SHA-256'], ['SHA-384', 'SHA-384'], ['SHA-512', 'SHA-512']];
function devHex(buf) { return Array.from(new Uint8Array(buf), x => x.toString(16).padStart(2, '0')).join(''); }
function devCrc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) { c ^= bytes[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); }
  return ((c ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
}
async function devHashText() {
  const txt = devQ('#hash-in').value;
  const bytes = new TextEncoder().encode(txt);
  const algos = [['sha1', 'SHA-1'], ['sha256', 'SHA-256'], ['sha384', 'SHA-384'], ['sha512', 'SHA-512']];
  for (const [id, alg] of algos) {
    const el = devQ('#hash-' + id); if (!el) continue;
    if (!txt) { el.textContent = '—'; continue; }
    try { el.textContent = devHex(await crypto.subtle.digest(alg, bytes)); } catch (e) { el.textContent = 'error'; }
  }
}
async function devHashHmac() {
  const key = devQ('#hmac-key').value, msg = devQ('#hmac-msg').value, alg = devQ('#hmac-alg').value;
  const outEl = devQ('#hmac-out');
  if (!key && !msg) { outEl.textContent = '—'; return; }
  try {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: alg }, false, ['sign']);
    outEl.textContent = devHex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)));
  } catch (e) { outEl.textContent = 'Error: ' + e.message; }
}
async function devHashFile() {
  const f = devQ('#hash-file').files[0];
  const info = devQ('#hash-file-info'), out = devQ('#hash-file-out');
  if (!f) { info.textContent = 'Belum ada berkas.'; out.textContent = '—'; return; }
  const buf = await f.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const sha256 = devHex(await crypto.subtle.digest('SHA-256', buf));
  const sha1 = devHex(await crypto.subtle.digest('SHA-1', buf));
  const crc = devCrc32(bytes);
  info.innerHTML = `<strong>${devEsc(f.name)}</strong> · ${devBytes(f.size)}`;
  out.textContent = `SHA-256 : ${sha256}\nSHA-1   : ${sha1}\nCRC-32  : ${crc}`;
}
function devHashCompare() {
  const a = devQ('#cmp-a').value.trim().toLowerCase(), b = devQ('#cmp-b').value.trim().toLowerCase();
  const el = devQ('#cmp-out');
  if (!a || !b) { el.innerHTML = ''; return; }
  el.innerHTML = a === b ? '<span class="dev-badge ok">IDENTIK</span>' : '<span class="dev-badge bad">BERBEDA</span>';
}
function devHashRender() {
  return `
    <div class="dev-panel">
      <h3>Teks → Hash</h3>
      <div class="dev-field"><textarea class="dev-textarea" id="hash-in" spellcheck="false" style="min-height:90px" placeholder="Tempel teks yang ingin di-hash..."></textarea></div>
    </div>
    <div class="dev-grid2">
      <div class="dev-panel"><h3>SHA-1</h3><div class="dev-out dev-mono" id="hash-sha1" style="max-height:60px">—</div></div>
      <div class="dev-panel"><h3>SHA-256</h3><div class="dev-out dev-mono" id="hash-sha256" style="max-height:60px">—</div></div>
      <div class="dev-panel"><h3>SHA-384</h3><div class="dev-out dev-mono" id="hash-sha384" style="max-height:60px">—</div></div>
      <div class="dev-panel"><h3>SHA-512</h3><div class="dev-out dev-mono" id="hash-sha512" style="max-height:60px">—</div></div>
    </div>
    <div class="dev-panel">
      <h3>HMAC</h3>
      <div class="dev-grid2">
        <div class="dev-field"><label class="dev-label">Kunci Rahasia</label><input class="dev-input dev-mono" id="hmac-key" placeholder="secret"></div>
        <div class="dev-field"><label class="dev-label">Algoritma</label><select class="dev-select" id="hmac-alg">${DEV_HASH_ALGOS.map(a => `<option>${a[1]}</option>`).join('')}</select></div>
      </div>
      <div class="dev-field"><label class="dev-label">Pesan</label><textarea class="dev-textarea" id="hmac-msg" spellcheck="false" style="min-height:70px"></textarea></div>
      <div class="dev-field"><label class="dev-label">HMAC ${devOutBtn('hmac-out', '')}</label><div class="dev-out dev-mono" id="hmac-out" style="max-height:70px">—</div></div>
    </div>
    <div class="dev-grid2">
      <div class="dev-panel"><h3>Checksum Berkas</h3><div class="dev-field"><input class="dev-input" type="file" id="hash-file"></div><div class="dev-hint" id="hash-file-info">Belum ada berkas.</div><pre class="dev-pre dev-mono" id="hash-file-out" style="margin-top:10px">—</pre></div>
      <div class="dev-panel"><h3>Bandingkan Hash</h3><div class="dev-field"><input class="dev-input dev-mono" id="cmp-a" placeholder="hash A"></div><div class="dev-field"><input class="dev-input dev-mono" id="cmp-b" placeholder="hash B"></div><div id="cmp-out"></div></div>
    </div>`;
}
function devHashInit() {
  devQ('#hash-in').addEventListener('input', devHashText);
  ['#hmac-key', '#hmac-msg'].forEach(s => devQ(s).addEventListener('input', devHashHmac));
  devQ('#hmac-alg').addEventListener('change', devHashHmac);
  devQ('#hash-file').addEventListener('change', devHashFile);
  ['#cmp-a', '#cmp-b'].forEach(s => devQ(s).addEventListener('input', devHashCompare));
  devCopyFn = () => ['SHA-1: ' + devQ('#hash-sha1').textContent, 'SHA-256: ' + devQ('#hash-sha256').textContent, 'SHA-384: ' + devQ('#hash-sha384').textContent, 'SHA-512: ' + devQ('#hash-sha512').textContent].join('\n');
  devSampleFn = () => { devQ('#hash-in').value = 'FolioStudio MultiTools'; devHashText(); devQ('#hmac-key').value = 'rahasia'; devQ('#hmac-msg').value = 'payload'; devHashHmac(); };
  devClearFn = () => { devQ('#hash-in').value = ''; devQ('#hmac-key').value = ''; devQ('#hmac-msg').value = ''; devQ('#cmp-a').value = ''; devQ('#cmp-b').value = ''; devHashText(); devHashHmac(); devHashCompare(); };
  devSampleFn();
}

// ============================================================
// 8. Unix Timestamp & Zone
// ============================================================
const DEV_DAY_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DEV_ZONES = [['UTC', 0], ['WIB', 7], ['WITA', 8], ['WIT', 9]];
function devFmtInZone(ms, offsetHours, label) {
  const d = new Date(ms + offsetHours * 3600000);
  const iso = d.toISOString();
  const day = DEV_DAY_ID[d.getUTCDay()];
  return `${day}, ${iso.slice(0, 10)} ${iso.slice(11, 19)} ${label}`;
}
function devEpochToMs(v) {
  const n = Number(String(v).trim());
  if (!isFinite(n)) return NaN;
  return Math.abs(n) >= 1e12 ? n : n * 1000;
}
function devTimeLive() {
  const now = Date.now();
  const e = devEl('time-live');
  if (!e) return;
  e.innerHTML = `
    <div class="dev-kv">
      <span class="k">Epoch (detik)</span><span class="v">${Math.floor(now / 1000)}</span>
      <span class="k">Epoch (milidetik)</span><span class="v">${now}</span>
      <span class="k">ISO 8601</span><span class="v">${new Date(now).toISOString()}</span>
      ${DEV_ZONES.map(z => `<span class="k">${z[0]} (UTC${z[1] >= 0 ? '+' : ''}${z[1]})</span><span class="v">${devEsc(devFmtInZone(now, z[1], z[0]))}</span>`).join('')}
    </div>`;
}
function devTimeRender() {
  return `
    <div class="dev-panel"><h3>Waktu Sekarang <span class="dev-badge ok" style="margin-left:auto">LIVE</span></h3><div id="time-live" class="dev-out light"></div></div>
    <div class="dev-grid2">
      <div class="dev-panel">
        <h3>Epoch → Tanggal</h3>
        <div class="dev-field"><label class="dev-label">Epoch (detik atau ms) <span class="dev-hint">deteksi otomatis</span></label><input class="dev-input dev-mono" id="time-epoch" placeholder="1700000000"></div>
        <div id="time-epoch-out" class="dev-kv"></div>
      </div>
      <div class="dev-panel">
        <h3>Tanggal → Epoch</h3>
        <div class="dev-field"><label class="dev-label">Tanggal &amp; waktu (waktu lokal)</label><input class="dev-input" type="datetime-local" id="time-date"></div>
        <div class="dev-field"><label class="dev-label">Hasil</label><div class="dev-out dev-mono" id="time-date-out" style="max-height:120px">—</div></div>
      </div>
    </div>
    <div class="dev-panel">
      <h3>Relative Time</h3>
      <div class="dev-field"><label class="dev-label">Epoch acuan</label><input class="dev-input dev-mono" id="time-rel" placeholder="1700000000"></div>
      <div class="dev-out dev-mono" id="time-rel-out" style="max-height:60px">—</div>
    </div>`;
}
function devTimeEpoch() {
  const ms = devEpochToMs(devQ('#time-epoch').value);
  const out = devQ('#time-epoch-out');
  if (!isFinite(ms)) { out.innerHTML = ''; return; }
  out.innerHTML = DEV_ZONES.map(z => `<span class="k">${z[0]}</span><span class="v">${devEsc(devFmtInZone(ms, z[1], z[0]))}</span>`).join('') + `<span class="k">ISO</span><span class="v">${new Date(ms).toISOString()}</span>`;
}
function devTimeRel() {
  const ms = devEpochToMs(devQ('#time-rel').value);
  const out = devQ('#time-rel-out');
  if (!isFinite(ms)) { out.textContent = '—'; return; }
  out.textContent = devRelTime(ms / 1000);
}
function devTimeDate() {
  const v = devQ('#time-date').value;
  const out = devQ('#time-date-out');
  if (!v) { out.textContent = '—'; return; }
  const ms = new Date(v).getTime();
  if (!isFinite(ms)) { out.textContent = 'Tanggal tidak valid.'; return; }
  out.textContent = `Epoch detik : ${Math.floor(ms / 1000)}\nEpoch ms    : ${ms}\nUTC         : ${devFmtInZone(ms, 0, 'UTC')}`;
}
function devTimeInit() {
  devTimeLive();
  devSetInterval(devTimeLive, 1000);
  devQ('#time-epoch').addEventListener('input', devTimeEpoch);
  devQ('#time-date').addEventListener('input', devTimeDate);
  devQ('#time-rel').addEventListener('input', devTimeRel);
  devCopyFn = () => devQ('#time-live').textContent.trim();
  devSampleFn = () => { const now = Math.floor(Date.now() / 1000); devQ('#time-epoch').value = String(now); devQ('#time-rel').value = String(now); devTimeEpoch(); devTimeRel(); };
  devClearFn = () => { devQ('#time-epoch').value = ''; devQ('#time-date').value = ''; devQ('#time-rel').value = ''; devTimeEpoch(); devTimeDate(); devTimeRel(); };
  devSampleFn();
}

// ============================================================
// 9. cURL Converter & Masker
// ============================================================
const DEV_CURL_SAMPLE = `curl -X POST 'https://api.foliostudio.id/v1/documents' \\\n  -H 'Authorization: Bearer sk_live_9f8e7d6c5b4a' \\\n  -H 'Content-Type: application/json' \\\n  -H 'X-Api-Key: 12345-SECRET' \\\n  -d '{"title":"Laporan","pages":12}'`;
const DEV_SECRET_HEADERS = /^(authorization|cookie|set-cookie|x-api-key|api-key|apikey|x-auth-token|x-access-token|token|proxy-authorization)$/i;
function devShellTokens(input) {
  const s = String(input).replace(/\\\r?\n/g, ' ').replace(/\r?\n/g, ' ');
  const toks = []; let cur = '', q = null, started = false, i = 0;
  while (i < s.length) {
    const c = s[i];
    if (q) {
      if (c === '\\' && q === '"' && i + 1 < s.length) { cur += s[i + 1]; i += 2; continue; }
      if (c === q) { q = null; i++; continue; }
      cur += c; i++; continue;
    }
    if (c === '"' || c === "'") { q = c; started = true; i++; continue; }
    if (/\s/.test(c)) { if (started || cur) { toks.push(cur); cur = ''; started = false; } i++; continue; }
    cur += c; i++;
  }
  if (started || cur) toks.push(cur);
  return toks;
}
function devCurlParse(cmd) {
  const toks = devShellTokens(cmd);
  const out = { method: 'GET', url: '', headers: [], body: null, auth: null, form: [], errors: [] };
  let i = 1;
  if (toks[0] && !/^curl$/i.test(toks[0])) i = 0;
  const need = () => { if (i + 1 >= toks.length) { out.errors.push('Argumen tidak lengkap: ' + toks[i]); return null; } return toks[++i]; };
  for (; i < toks.length; i++) {
    const t = toks[i];
    if (t === '-X' || t === '--request') { const v = need(); if (v) out.method = v.toUpperCase(); }
    else if (t === '-H' || t === '--header') { const v = need(); if (v) { const idx = v.indexOf(':'); if (idx > 0) out.headers.push([v.slice(0, idx).trim(), v.slice(idx + 1).trim()]); } }
    else if (t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary' || t === '--data-urlencode') { const v = need(); if (v != null) { out.body = out.body == null ? v : out.body + '&' + v; if (out.method === 'GET') out.method = 'POST'; } }
    else if (t === '-u' || t === '--user') { const v = need(); if (v != null) out.auth = v; }
    else if (t === '-b' || t === '--cookie') { const v = need(); if (v != null) out.headers.push(['Cookie', v]); }
    else if (t === '-F' || t === '--form') { const v = need(); if (v != null) { out.form.push(v); if (out.method === 'GET') out.method = 'POST'; } }
    else if (t === '--url') { const v = need(); if (v != null) out.url = v; }
    else if (t === '-A' || t === '--user-agent') { const v = need(); if (v != null) out.headers.push(['User-Agent', v]); }
    else if (/^https?:\/\//i.test(t)) { out.url = t; }
    else if (t.startsWith('-')) { /* flag tanpa nilai: abaikan */ }
  }
  return out;
}
function devCurlMask(v) { if (!v) return v; return '<REDACTED>'; }
function devCurlHeaderObj(p, mask) {
  const obj = {};
  p.headers.forEach(([k, v]) => { obj[k] = (mask && DEV_SECRET_HEADERS.test(k)) ? devCurlMask(v) : v; });
  if (p.auth) obj['Authorization'] = (mask ? 'Basic ' + devCurlMask(p.auth) : 'Basic ' + devB64Enc(p.auth));
  return obj;
}
function devCurlGenCurl(p, mask) {
  const lines = [`curl -X ${p.method} '${p.url}'`];
  p.headers.forEach(([k, v]) => lines.push(`  -H '${k}: ${mask && DEV_SECRET_HEADERS.test(k) ? devCurlMask(v) : v}'`));
  if (p.auth) lines.push(`  -u '${mask ? devCurlMask(p.auth) : p.auth}'`);
  if (p.body != null) lines.push(`  -d '${p.body.replace(/'/g, "'\\''")}'`);
  p.form.forEach(f => lines.push(`  -F '${f}'`));
  return lines.join(' \\\n');
}
function devCurlGenFetch(p, mask) {
  const h = devCurlHeaderObj(p, mask);
  const opt = [`  method: '${p.method}'`];
  if (Object.keys(h).length) opt.push('  headers: ' + JSON.stringify(h, null, 2).replace(/\n/g, '\n  '));
  if (p.body != null) {
    let b = p.body;
    try { b = JSON.parse(p.body); opt.push('  body: JSON.stringify(' + JSON.stringify(b).replace(/"/g, "'").replace(/:/g, ': ').replace(/,/g, ', ') + ')'); }
    catch (e) { opt.push(`  body: ${JSON.stringify(p.body)}`); }
  }
  if (p.form.length) opt.push(`  // catatan: gunakan FormData untuk multipart (${p.form.length} field)`);
  return `const res = await fetch('${p.url}', {\n${opt.join(',\n')}\n});\nconst data = await res.json();`;
}
function devCurlGenAxios(p, mask) {
  const h = devCurlHeaderObj(p, mask);
  let args = [`method: '${p.method.toLowerCase()}'`, `url: '${p.url}'`];
  if (Object.keys(h).length) args.push('headers: ' + JSON.stringify(h));
  if (p.body != null) { try { args.push('data: ' + JSON.stringify(JSON.parse(p.body))); } catch (e) { args.push('data: ' + JSON.stringify(p.body)); } }
  return `import axios from 'axios';\n\nconst { data } = await axios({\n  ${args.join(',\n  ')}\n});`;
}
function devCurlGenPy(p, mask) {
  const h = devCurlHeaderObj(p, mask);
  const hLines = Object.keys(h).length ? `, headers=${JSON.stringify(h).replace(/true/g, 'True').replace(/false/g, 'False')}` : '';
  let body = '';
  if (p.body != null) { try { body = `, json=${JSON.stringify(JSON.parse(p.body))}`; } catch (e) { body = `, data=${JSON.stringify(p.body)}`; } }
  let auth = '';
  if (p.auth) { const parts = p.auth.split(':'); const pw = parts.slice(1).join(':'); auth = `, auth=(${JSON.stringify(parts[0])}, ${JSON.stringify(mask ? devCurlMask(pw) : pw)})`; }
  return `import requests\n\nres = requests.${p.method.toLowerCase()}(${JSON.stringify(p.url)}${hLines}${body}${auth})\nprint(res.status_code, res.json())`;
}
function devCurlGenHttpie(p, mask) {
  return `http ${p.method} ${p.url} \\\n  ` + p.headers.map(([k, v]) => `${k}:${mask && DEV_SECRET_HEADERS.test(k) ? devCurlMask(v) : v}`).join(' \\\n  ') + (p.body != null ? ` \\\n  <<< '${p.body}'` : '');
}
function devCurlRender() {
  return `
    <div class="dev-panel">
      <h3>Perintah cURL</h3>
      <div class="dev-field"><textarea class="dev-textarea" id="curl-in" spellcheck="false" style="min-height:150px" placeholder="curl -X GET https://api.example.com -H 'Authorization: Bearer ...'"></textarea></div>
      <div class="dev-row">
        <button class="dev-btn primary" id="curl-convert">Konversi</button>
        <label class="dev-chip" style="cursor:pointer"><input type="checkbox" id="curl-mask" checked style="margin-right:6px;vertical-align:middle">Sensor Rahasia</label>
        <button class="dev-btn" onclick="devCopyTextById('curl-out','Output')">Salin Output</button>
      </div>
    </div>
    <div class="dev-panel"><h3>Ringkasan Request</h3><div id="curl-summary" class="dev-kv"></div></div>
    <div class="dev-panel">
      <div class="dev-tabs" id="curl-tabs">
        ${['fetch', 'axios', 'python', 'httpie', 'curl'].map((t, i) => `<button class="dev-tab${i === 0 ? ' active' : ''}" data-ctab="${t}">${t === 'python' ? 'Python' : t === 'httpie' ? 'HTTPie' : t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
      </div>
      <pre class="dev-pre dev-mono dev-out" id="curl-out" style="max-height:400px">—</pre>
    </div>`;
}
let devCurlTab = 'fetch';
function devCurlRun() {
  const cmd = devQ('#curl-in').value.trim();
  const mask = devQ('#curl-mask').checked;
  const sumEl = devQ('#curl-summary'), outEl = devQ('#curl-out');
  if (!cmd) { sumEl.innerHTML = ''; outEl.textContent = '—'; return; }
  const p = devCurlParse(cmd);
  sumEl.innerHTML = `
    <span class="k">Metode</span><span class="v">${devEsc(p.method)}</span>
    <span class="k">URL</span><span class="v">${devEsc(p.url || '(tidak terdeteksi)')}</span>
    <span class="k">Header</span><span class="v">${p.headers.length}</span>
    <span class="k">Body</span><span class="v">${p.body != null ? devEsc(String(p.body).slice(0, 80)) : '—'}</span>
    ${p.auth ? '<span class="k">Auth</span><span class="v">Basic ' + devEsc(mask ? devCurlMask(p.auth) : p.auth) + '</span>' : ''}
    ${p.errors.length ? '<span class="k">Catatan</span><span class="v">' + p.errors.map(devEsc).join('; ') + '</span>' : ''}`;
  const gen = { fetch: devCurlGenFetch, axios: devCurlGenAxios, python: devCurlGenPy, httpie: devCurlGenHttpie, curl: devCurlGenCurl }[devCurlTab];
  try { outEl.textContent = gen(p, mask); } catch (e) { outEl.textContent = 'Error: ' + e.message; }
}
function devCurlInit() {
  devQ('#curl-in').addEventListener('input', devCurlRun);
  devQ('#curl-convert').addEventListener('click', devCurlRun);
  devQ('#curl-mask').addEventListener('change', devCurlRun);
  devQA('[data-ctab]').forEach(b => b.addEventListener('click', () => { devCurlTab = b.dataset.ctab; devQA('[data-ctab]').forEach(x => x.classList.toggle('active', x === b)); devCurlRun(); }));
  devCopyFn = () => devQ('#curl-out').textContent;
  devSampleFn = () => { devQ('#curl-in').value = DEV_CURL_SAMPLE; devQ('#curl-mask').checked = true; devCurlRun(); };
  devClearFn = () => { devQ('#curl-in').value = ''; devCurlRun(); };
  if (!devQ('#curl-in').value) devQ('#curl-in').value = DEV_CURL_SAMPLE;
  devCurlRun();
}

// ============================================================
// 10. SQL Formatter & Binder
// ============================================================
const DEV_SQL_SAMPLE = "select u.id, u.name, u.email, o.total from users u inner join orders o on o.user_id = u.id where u.status = $1 and o.total > $2 order by o.total desc limit 10";
const DEV_SQL_PARAM_SAMPLE = "active\n1000";
function devSqlMapOutsideStrings(sql, fn) {
  return String(sql).split(/('(?:[^']|'')*')/).map((p, i) => i % 2 ? p : fn(p)).join('');
}
function devSqlFormat(sql) {
  return devSqlMapOutsideStrings(sql, seg => {
    let s = seg.replace(/\s+/g, ' ');
    const multi = /\b(inner join|left join|right join|left outer join|right outer join|full join|cross join|group by|order by|union all|insert into|delete from|create table|alter table)\b/gi;
    s = s.replace(multi, m => '\n' + m.toUpperCase());
    s = s.replace(/\b(select|from|where|having|limit|offset|values|set|union|returning|on|update|into)\b/gi, m => '\n' + m.toUpperCase());
    s = s.replace(/\b(join)\b/gi, m => '\n' + m.toUpperCase());
    s = s.replace(/\b(and|or)\b/gi, m => '\n  ' + m.toUpperCase());
    return s;
  }).replace(/\n\s*\n/g, '\n').replace(/^\s*\n/, '').trim();
}
function devSqlDetect(sql) {
  const names = [];
  const named = devSqlMapOutsideStrings(sql, seg => { (seg.match(/:([A-Za-z_][A-Za-z0-9_]*)/g) || []).forEach(m => names.push(m)); return seg; });
  if (names.length) return { style: 'named', count: names.length, names: names.map(n => n.slice(1)) };
  let maxPh = 0;
  devSqlMapOutsideStrings(sql, seg => { (seg.match(/\$(\d+)/g) || []).forEach(m => { maxPh = Math.max(maxPh, parseInt(m.slice(1), 10)); }); return seg; });
  if (maxPh) return { style: 'dollar', count: maxPh, names: Array.from({ length: maxPh }, (_, i) => '$' + (i + 1)) };
  const q = (devSqlMapOutsideStrings(sql, seg => seg).match(/\?/g) || []).length;
  if (q) return { style: 'qmark', count: q, names: Array.from({ length: q }, (_, i) => '?' + (i + 1)) };
  return { style: 'none', count: 0, names: [] };
}
function devSqlLit(v, forceStr) {
  v = String(v).trim();
  if (v === '' || /^null$/i.test(v)) return 'NULL';
  if (!forceStr && /^-?\d+(\.\d+)?$/.test(v)) return v;
  if (!forceStr && /^(true|false)$/i.test(v)) return v.toUpperCase();
  return "'" + v.replace(/'/g, "''") + "'";
}
function devSqlBind(rawSql, values, forceStr) {
  const vals = values.slice();
  let vi = 0;
  let out = devSqlMapOutsideStrings(rawSql, seg => {
    seg = seg.replace(/\$(\d+)/g, (m, n) => devSqlLit(vals[parseInt(n, 10) - 1] != null ? vals[parseInt(n, 10) - 1] : '', forceStr));
    seg = seg.replace(/:[A-Za-z_][A-Za-z0-9_]*/g, () => devSqlLit(vals[vi++] != null ? vals[vi - 1] : '', forceStr));
    seg = seg.replace(/\?/g, () => devSqlLit(vals[vi++] != null ? vals[vi - 1] : '', forceStr));
    return seg;
  });
  return out;
}
function devSqlRender() {
  return `
    <div class="dev-panel">
      <h3>Query SQL</h3>
      <div class="dev-field"><textarea class="dev-textarea" id="sql-in" spellcheck="false" style="min-height:140px" placeholder="SELECT * FROM users WHERE id = :id"></textarea></div>
      <div class="dev-row">
        <button class="dev-btn primary" id="sql-format">Rapikan</button>
        <button class="dev-btn" id="sql-minify">Minify</button>
        <button class="dev-btn" id="sql-detect">Deteksi Placeholder</button>
        <span class="dev-badge info" id="sql-style">—</span>
      </div>
    </div>
    <div class="dev-panel">
      <h3>Nilai Parameter <span class="dev-hint">satu nilai per baris, sesuai urutan</span></h3>
      <div class="dev-field"><textarea class="dev-textarea" id="sql-params" spellcheck="false" style="min-height:90px" placeholder="123&#10;Zaki&#10;admin@foliostudio.id"></textarea></div>
      <div class="dev-row" id="sql-param-labels"></div>
      <div class="dev-row" style="margin-top:8px">
        <button class="dev-btn primary" id="sql-bind">Isi Parameter (Bind)</button>
        <button class="dev-btn" onclick="devCopyTextById('sql-out','Output')">Salin Output</button>
      </div>
    </div>
    <div class="dev-panel"><h3>Output <span class="dev-badge info" id="sql-out-style">—</span></h3><div id="sql-err"></div><pre class="dev-pre dev-mono dev-out" id="sql-out" style="max-height:380px">—</pre></div>`;
}
function devSqlDetectShow() {
  const sql = devQ('#sql-in').value;
  const d = devSqlDetect(sql);
  devQ('#sql-style').textContent = d.style === 'none' ? 'tanpa placeholder' : `${d.style} × ${d.count}`;
  devQ('#sql-param-labels').innerHTML = d.names.map((n, i) => `<span class="dev-chip">${i + 1}. ${devEsc(n)}</span>`).join('');
  devQ('#sql-out-style').textContent = d.style;
  return d;
}
function devSqlFormatRun(minify) {
  const errEl = devQ('#sql-err'), outEl = devQ('#sql-out');
  errEl.innerHTML = '';
  const sql = devQ('#sql-in').value;
  if (!sql.trim()) { outEl.textContent = '—'; return; }
  try { outEl.textContent = minify ? devSqlMapOutsideStrings(sql, s => s.replace(/\s+/g, ' ')).trim() : devSqlFormat(sql); }
  catch (e) { errEl.innerHTML = `<div class="dev-err">${devEsc(e.message)}</div>`; }
}
function devSqlBindRun() {
  const errEl = devQ('#sql-err'), outEl = devQ('#sql-out');
  errEl.innerHTML = '';
  const sql = devQ('#sql-in').value;
  if (!sql.trim()) return;
  const values = devQ('#sql-params').value.split('\n').map(v => v.replace(/\r$/, ''));
  try { outEl.textContent = devSqlBind(sql, values, false); devSqlDetectShow(); }
  catch (e) { errEl.innerHTML = `<div class="dev-err">${devEsc(e.message)}</div>`; }
}
function devSqlInit() {
  devQ('#sql-format').onclick = () => devSqlFormatRun(false);
  devQ('#sql-minify').onclick = () => devSqlFormatRun(true);
  devQ('#sql-detect').onclick = devSqlDetectShow;
  devQ('#sql-bind').onclick = devSqlBindRun;
  devQ('#sql-in').addEventListener('input', devSqlDetectShow);
  devCopyFn = () => devQ('#sql-out').textContent;
  devSampleFn = () => { devQ('#sql-in').value = DEV_SQL_SAMPLE; devQ('#sql-params').value = DEV_SQL_PARAM_SAMPLE; devSqlDetectShow(); devSqlBindRun(); };
  devClearFn = () => { devQ('#sql-in').value = ''; devQ('#sql-params').value = ''; devQ('#sql-out').textContent = '—'; devSqlDetectShow(); };
  if (!devQ('#sql-in').value) devQ('#sql-in').value = DEV_SQL_SAMPLE;
  devSqlDetectShow();
  devSqlBindRun();
}

// ============================================================
// 11. Color Picker & Contrast
// ============================================================
const DEV_COLOR_LEVELS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const DEV_COLOR_PRESETS = ['#4F46E5', '#EF4444', '#10B981', '#F59E0B', '#3B82F6', '#DB2777', '#0F172A', '#14B8A6'];
function devHexToRgb(hex) {
  let h = String(hex).trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function devRgbToHex(rgb) { return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase(); }
function devRgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}
function devRelLum([r, g, b]) {
  const a = [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}
function devContrast(c1, c2) { const l1 = devRelLum(c1), l2 = devRelLum(c2); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); }
function devMix(c, t, k) { return c.map((v, i) => v + (t[i] - v) * k); }
function devColorPalette(rgb) {
  return DEV_COLOR_LEVELS.map(l => {
    if (l === 500) return { l, hex: devRgbToHex(rgb) };
    if (l < 500) return { l, hex: devRgbToHex(devMix(rgb, [255, 255, 255], (500 - l) / 500 * 0.9)) };
    return { l, hex: devRgbToHex(devMix(rgb, [0, 0, 0], (l - 500) / 500 * 0.85)) };
  });
}
function devContrastBadge(ratio, size) {
  const aa = size === 'large' ? 3 : 4.5, aaa = size === 'large' ? 4.5 : 7;
  if (ratio >= aaa) return '<span class="dev-badge ok">AAA</span>';
  if (ratio >= aa) return '<span class="dev-badge ok">AA</span>';
  if (ratio >= 3) return '<span class="dev-badge warn">AA Large</span>';
  return '<span class="dev-badge bad">Gagal</span>';
}
function devColorUpdate() {
  const hexIn = devQ('#color-hex').value.trim();
  const rgb = devHexToRgb(hexIn);
  const errEl = devQ('#color-err'), convEl = devQ('#color-conv'), palEl = devQ('#color-palette'), conEl = devQ('#color-contrast');
  if (!rgb) { errEl.innerHTML = '<div class="dev-err">Format HEX tidak valid (contoh #4F46E5).</div>'; convEl.innerHTML = ''; palEl.innerHTML = ''; conEl.innerHTML = ''; return; }
  errEl.innerHTML = '';
  devQ('#color-pick').value = devRgbToHex(rgb).toLowerCase();
  const hsl = devRgbToHsl(rgb);
  convEl.innerHTML = `
    <span class="k">HEX</span><span class="v">${devRgbToHex(rgb)}</span>
    <span class="k">RGB</span><span class="v">rgb(${rgb.join(', ')})</span>
    <span class="k">HSL</span><span class="v">hsl(${hsl[0]}, ${hsl[1]}%, ${hsl[2]}%)</span>
    <span class="k">CSS var</span><span class="v">--brand: ${devRgbToHex(rgb)};</span>`;
  palEl.innerHTML = devColorPalette(rgb).map(s => `<button class="dev-swatch2" style="background:${s.hex};color:${devRelLum(devHexToRgb(s.hex)) > 0.5 ? '#0F172A' : '#fff'}" data-hex="${s.hex}" title="${s.l} · ${s.hex}">${s.l}</button>`).join('');
  devQA('#color-palette .dev-swatch2').forEach(b => b.onclick = () => devCopyText(b.dataset.hex + ' (' + b.title + ')', 'Warna'));
  const white = [255, 255, 255], black = [0, 0, 0];
  const cw = devContrast(rgb, white), cb = devContrast(rgb, black);
  conEl.innerHTML = `
    <div class="dev-list-row"><span class="txt">Teks putih di latar ini</span><span class="dev-badge info">${cw.toFixed(2)}:1</span>${devContrastBadge(cw)}</div>
    <div class="dev-list-row"><span class="txt">Teks hitam di latar ini</span><span class="dev-badge info">${cb.toFixed(2)}:1</span>${devContrastBadge(cb)}</div>`;
}
function devColorRender() {
  return `
    <div class="dev-grid2">
      <div class="dev-panel">
        <h3>Pilih Warna</h3>
        <div class="dev-field">
          <label class="dev-label">Pemilih warna</label>
          <div class="dev-color-big"><input type="color" id="color-pick" value="#4f46e5"></div>
        </div>
        <div class="dev-field">
          <label class="dev-label">HEX</label>
          <input class="dev-input dev-mono" id="color-hex" value="#4F46E5" spellcheck="false">
        </div>
        <div class="dev-field">
          <label class="dev-label">Preset</label>
          <div class="dev-chips">${DEV_COLOR_PRESETS.map(c => `<button class="dev-chip" style="border-color:${c};color:${c}" data-hex="${c}">${c}</button>`).join('')}</div>
        </div>
        <button class="dev-btn block" style="margin-top:10px" onclick="devCopyTextById('color-conv','Konversi warna')">Salin Konversi</button>
      </div>
      <div class="dev-panel">
        <h3>Konversi</h3>
        <div id="color-err"></div>
        <div class="dev-kv" id="color-conv"></div>
      </div>
    </div>
    <div class="dev-panel"><h3>Palet 50–950</h3><div class="dev-swatches2" id="color-palette"></div><div class="dev-hint" style="margin-top:10px">Klik swatch untuk menyalin kode HEX.</div></div>
    <div class="dev-panel"><h3>Kontras WCAG 2.1 <span class="dev-hint">ambang AA 4.5:1 (3:1 teks besar), AAA 7:1</span></h3><div id="color-contrast"></div></div>`;
}
function devColorInit() {
  devQ('#color-pick').addEventListener('input', () => { devQ('#color-hex').value = devQ('#color-pick').value.toUpperCase(); devColorUpdate(); });
  devQ('#color-hex').addEventListener('input', devColorUpdate);
  devQA('[data-hex]').forEach(b => b.addEventListener('click', e => {
    if (b.classList.contains('dev-swatch2')) return;
    devQ('#color-hex').value = b.dataset.hex.toUpperCase(); devColorUpdate();
  }));
  devCopyFn = () => devQ('#color-conv').textContent.trim();
  devSampleFn = () => { devQ('#color-hex').value = '#4F46E5'; devColorUpdate(); };
  devClearFn = () => { devQ('#color-hex').value = '#4F46E5'; devColorUpdate(); };
  devColorUpdate();
}

// ============================================================
// DISPATCH REGISTRATION
// ============================================================
Object.assign(DEV_RENDER, {
  'dev-jwt': devJwtRender,
  'dev-id': devIdRender,
  'dev-json': devJsonRender,
  'dev-regex': devRegexRender,
  'dev-cron': devCronRender,
  'dev-encode': devEncRender,
  'dev-hash': devHashRender,
  'dev-time': devTimeRender,
  'dev-curl': devCurlRender,
  'dev-sql': devSqlRender,
  'dev-color': devColorRender,
});
Object.assign(DEV_INIT, {
  'dev-jwt': devJwtInit,
  'dev-id': devIdInit,
  'dev-json': devJsonInit,
  'dev-regex': devRegexInit,
  'dev-cron': devCronInit,
  'dev-encode': devEncInit,
  'dev-hash': devHashInit,
  'dev-time': devTimeInit,
  'dev-curl': devCurlInit,
  'dev-sql': devSqlInit,
  'dev-color': devColorInit,
});

