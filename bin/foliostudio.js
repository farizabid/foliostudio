#!/usr/bin/env node
'use strict';

/**
 * FolioStudio MultiTools — Command Line Manager
 * Menu interaktif untuk menjalankan, menyembunyikan, dan menghentikan server lokal.
 *
 *   foliostudio              Menu interaktif (start otomatis bila belum jalan)
 *   foliostudio start        Jalankan di latar belakang
 *   foliostudio stop         Hentikan server
 *   foliostudio restart      Mulai ulang
 *   foliostudio status       Tampilkan status
 *   foliostudio logs         Tampilkan log terakhir
 *   foliostudio --port 4747  Tentukan port lain
 */

const { spawn, execSync } = require('child_process');
const readline = require('readline');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const STATE_DIR = path.join(os.homedir(), '.foliostudio');
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const LOG_FILE = path.join(STATE_DIR, 'server.log');
const VERSION = '1.0.0';

const C = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
  cyan: '\x1b[36m', gray: '\x1b[90m',
};

// ==================================================
// UTILITAS
// ==================================================
function ensureDir() { fs.mkdirSync(STATE_DIR, { recursive: true }); }
function readState() { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return null; } }
function writeState(s) { ensureDir(); fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)); }
function clearState() { try { fs.unlinkSync(STATE_FILE); } catch {} }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function isAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; }
  catch (e) { return e.code === 'EPERM'; }
}

function pidsOnPort(port) {
  const pids = new Set();
  try {
    if (process.platform === 'win32') {
      const out = execSync('netstat -ano -p tcp', { encoding: 'utf8' });
      for (const line of out.split(/\r?\n/)) {
        if (!/LISTENING/.test(line)) continue;
        const m = line.match(/:(\d+)\s+\S+\s+LISTENING\s+(\d+)/);
        if (m && Number(m[1]) === port) pids.add(m[2]);
      }
    } else {
      const out = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: 'utf8' });
      out.split(/\s+/).filter(Boolean).forEach(p => pids.add(p));
    }
  } catch {}
  return [...pids];
}

function killPid(pid) {
  try {
    if (process.platform === 'win32') execSync(`taskkill /PID ${pid} /F /T`, { stdio: 'ignore' });
    else process.kill(Number(pid), 'SIGKILL');
  } catch {}
}

function waitForPort(port, timeout = 10000) {
  return new Promise(resolve => {
    const start = Date.now();
    const attempt = () => {
      const sock = net.connect({ port, host: '127.0.0.1' });
      sock.once('connect', () => { sock.destroy(); resolve(true); });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() - start > timeout) resolve(false);
        else setTimeout(attempt, 200);
      });
    };
    attempt();
  });
}

function getLocalIp() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) return iface.address;
    }
  }
  return null;
}

function openBrowser(url) {
  try {
    if (process.platform === 'win32') execSync(`start "" "${url}"`, { stdio: 'ignore', shell: true });
    else if (process.platform === 'darwin') execSync(`open "${url}"`, { stdio: 'ignore' });
    else execSync(`xdg-open "${url}"`, { stdio: 'ignore' });
  } catch {}
}

function uptime(startedAt) {
  if (!startedAt) return '\u2014';
  let s = Math.floor((Date.now() - startedAt) / 1000);
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  return (h ? h + 'j ' : '') + (m ? m + 'm ' : '') + s + 'd';
}

function portFromArgs() {
  const args = process.argv;
  const i = args.indexOf('--port');
  if (i > -1 && args[i + 1]) return Number(args[i + 1]);
  const j = args.indexOf('-p');
  if (j > -1 && args[j + 1]) return Number(args[j + 1]);
  if (process.env.PORT) return Number(process.env.PORT);
  return 4747;
}

// ==================================================
// KONTROL SERVER
// ==================================================
function startServer(port) {
  ensureDir();
  const fd = fs.openSync(LOG_FILE, 'a');
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    detached: true,
    stdio: ['ignore', fd, fd],
    env: { ...process.env, PORT: String(port) },
  });
  child.unref();
  try { fs.closeSync(fd); } catch {}
  writeState({ pid: child.pid, port, startedAt: Date.now() });
  return child.pid;
}

async function stopServer() {
  const st = readState();
  const port = st?.port || portFromArgs();
  const pids = new Set();
  if (st?.pid && isAlive(st.pid)) pids.add(String(st.pid));
  pidsOnPort(port).forEach(p => pids.add(p));
  if (!pids.size) { clearState(); return false; }
  [...pids].forEach(killPid);
  await sleep(600);
  clearState();
  return true;
}

function currentStatus() {
  const st = readState();
  const port = st?.port || portFromArgs();
  const onPort = pidsOnPort(port);
  const trackedAlive = st?.pid ? isAlive(st.pid) : false;
  const running = trackedAlive || onPort.length > 0;
  const pid = trackedAlive ? st.pid : (onPort[0] ? Number(onPort[0]) : null);
  return { running, pid, port, startedAt: st?.startedAt };
}

// ==================================================
// TAMPILAN
// ==================================================
const W = 58;
function rule(ch = '\u2500') { return C.gray + '  ' + ch.repeat(W) + C.reset; }

function banner() {
  console.log('');
  console.log('  ' + C.bold + C.cyan + '\uD83C\uDFE2  FolioStudio MultiTools' + C.reset + C.dim + '   \u00b7 Local Office Suite' + C.reset);
  console.log(rule());
}

function statusLine() {
  const s = currentStatus();
  if (s.running) {
    console.log('  ' + C.dim + 'Status   ' + C.reset + C.green + '\u25cf Aktif' + C.reset + C.gray + '  (PID ' + s.pid + ')' + C.reset);
    console.log('  ' + C.dim + 'Lokal    ' + C.reset + C.cyan + 'http://localhost:' + s.port + C.reset);
    const ip = getLocalIp();
    if (ip) console.log('  ' + C.dim + 'Jaringan ' + C.reset + C.cyan + 'http://' + ip + ':' + s.port + C.reset);
    console.log('  ' + C.dim + 'Uptime   ' + C.reset + uptime(s.startedAt));
  } else {
    console.log('  ' + C.dim + 'Status   ' + C.reset + C.red + '\u25cb Berhenti' + C.reset);
    console.log('  ' + C.dim + 'Port     ' + C.reset + s.port);
  }
  console.log(rule());
  return s;
}

function printStatus() { banner(); statusLine(); console.log(''); }

function printLog() {
  banner();
  console.log('  ' + C.bold + 'Log terakhir' + C.reset + C.gray + '  ' + LOG_FILE + C.reset);
  console.log('');
  let lines = [];
  try { lines = fs.readFileSync(LOG_FILE, 'utf8').split(/\r?\n/).filter(Boolean).slice(-18); } catch {}
  if (lines.length) console.log('  ' + lines.join('\n  '));
  else console.log('  ' + C.gray + '(belum ada log)' + C.reset);
  console.log('');
}

// ==================================================
// MENU INTERAKTIF
// ==================================================
function menu() {
  const stdin = process.stdin;
  readline.emitKeypressEvents(stdin);
  if (stdin.isTTY) stdin.setRawMode(true);
  stdin.resume();

  let sel = 0;
  let mode = 'menu';        // 'menu' | 'log'
  let busy = false;
  let notice = '';
  let uptimeRow = -1;

  const items = (running) => ([
    { id: 'open', label: 'Buka di browser' },
    { id: 'toggle', label: running ? 'Stop server' : 'Start server' },
    { id: 'logs', label: 'Lihat log terakhir' },
    { id: 'refresh', label: 'Segarkan info' },
    { id: 'hide', label: 'Sembunyikan (biarkan tetap berjalan)' },
    { id: 'quit', label: 'Keluar' },
  ]);

  // Tulis ulang setiap baris di tempat tanpa membersihkan seluruh layar
  // (mencegah kedipan). \x1b[2K menghapus satu baris, \x1b[J menghapus sisa di bawah.
  const eol = (s) => '\x1b[2K' + s;

  const buildFrame = () => {
    const s = currentStatus();
    const list = items(s.running);
    const ip = getLocalIp();
    const lines = [];
    lines.push('');
    lines.push('  ' + C.bold + C.cyan + '\uD83C\uDFE2  FolioStudio MultiTools' + C.reset + C.dim + '   \u00b7 Local Office Suite' + C.reset);
    lines.push(rule());
    lines.push('  ' + C.dim + 'Status   ' + C.reset + (s.running
      ? C.green + '\u25cf Aktif' + C.reset + C.gray + '  (PID ' + s.pid + ')' + C.reset
      : C.red + '\u25cb Berhenti' + C.reset));
    lines.push('  ' + C.dim + 'Lokal    ' + C.reset + (s.running ? C.cyan + 'http://localhost:' + s.port + C.reset : C.gray + '\u2014' + C.reset));
    lines.push('  ' + C.dim + 'Jaringan ' + C.reset + (s.running && ip ? C.cyan + 'http://' + ip + ':' + s.port + C.reset : C.gray + '\u2014' + C.reset));
    lines.push('  ' + C.dim + 'Uptime   ' + C.reset + (s.running ? uptime(s.startedAt) : C.gray + '\u2014' + C.reset));
    uptimeRow = 6;
    lines.push(rule());
    lines.push('');
    list.forEach((it, i) => {
      lines.push(i === sel
        ? '  ' + C.cyan + '\u276f' + C.reset + ' ' + C.bold + it.label + C.reset
        : '    ' + it.label);
    });
    lines.push('');
    lines.push(notice ? '  ' + notice : '');
    lines.push('  ' + C.gray + '\u2191/\u2193 pilih  \u00b7  Enter jalankan  \u00b7  Ctrl+C keluar' + C.reset);
    return lines;
  };

  const drawFull = () => {
    const lines = buildFrame();
    process.stdout.write('\x1b[H' + lines.map(eol).join('\n') + '\x1b[J');
  };

  const drawLog = () => {
    const lines = [];
    lines.push('');
    lines.push('  ' + C.bold + C.cyan + '\uD83C\uDFE2  FolioStudio MultiTools' + C.reset + C.dim + '   \u00b7 Local Office Suite' + C.reset);
    lines.push(rule());
    lines.push('  ' + C.bold + 'Log terakhir' + C.reset + C.gray + '  ' + LOG_FILE + C.reset);
    lines.push('');
    let logs = [];
    try { logs = fs.readFileSync(LOG_FILE, 'utf8').split(/\r?\n/).filter(Boolean).slice(-16); } catch {}
    if (logs.length) logs.forEach(l => lines.push('  ' + l));
    else lines.push('  ' + C.gray + '(belum ada log)' + C.reset);
    lines.push('');
    lines.push('  ' + C.gray + 'Tekan tombol apa saja untuk kembali' + C.reset);
    process.stdout.write('\x1b[H' + lines.map(eol).join('\n') + '\x1b[J');
  };

  process.stdout.write('\x1b[2J\x1b[H');
  drawFull();

  // Hanya perbarui baris Uptime tiap detik (tanpa redraw penuh)
  const tick = setInterval(() => {
    if (mode !== 'menu' || busy || uptimeRow < 0) return;
    const s = currentStatus();
    const text = '  ' + C.dim + 'Uptime   ' + C.reset + (s.running ? uptime(s.startedAt) : C.gray + '\u2014' + C.reset);
    process.stdout.write('\x1b[' + (uptimeRow + 1) + ';1H\x1b[2K' + text);
  }, 1000);

  const cleanup = () => {
    clearInterval(tick);
    if (stdin.isTTY) stdin.setRawMode(false);
    stdin.pause();
  };

  const exitWith = (msg) => {
    cleanup();
    process.stdout.write('\x1b[2J\x1b[H');
    banner();
    if (msg) console.log('  ' + msg);
    console.log('');
    console.log('  ' + C.gray + 'Panggil lagi dengan perintah: ' + C.reset + C.cyan + 'foliostudio' + C.reset);
    console.log('');
    process.exit(0);
  };

  const activate = async (id) => {
    if (busy) return;
    const s = currentStatus();
    if (id === 'open') { openBrowser('http://localhost:' + s.port); return; }
    if (id === 'refresh') { drawFull(); return; }
    if (id === 'logs') { mode = 'log'; drawLog(); return; }
    if (id === 'hide') return exitWith('Server disembunyikan & tetap berjalan di latar.');
    if (id === 'quit') return exitWith('Keluar.');
    if (id === 'toggle') {
      busy = true;
      notice = s.running ? 'Menghentikan server\u2026' : 'Menjalankan server\u2026';
      drawFull();
      try {
        if (s.running) {
          await stopServer();
          notice = C.red + '\u25a0 Server dihentikan.' + C.reset;
        } else {
          const pid = startServer(s.port);
          const ok = await waitForPort(s.port);
          notice = ok
            ? C.green + '\u25cf Server aktif' + C.reset + C.gray + '  (PID ' + pid + ')' + C.reset
            : C.red + 'Gagal menjalankan server. Cek menu Log.' + C.reset;
        }
      } catch (err) {
        notice = C.red + 'Gagal: ' + (err.message || err) + C.reset;
      }
      busy = false;
      drawFull();
      setTimeout(() => { notice = ''; if (mode === 'menu' && !busy) drawFull(); }, 1600);
    }
  };

  stdin.on('keypress', (str, key) => {
    if (!key) return;
    if (key.ctrl && key.name === 'c') return exitWith('Keluar. Server tetap berjalan.');
    if (key.name === 'escape') return exitWith('Keluar.');
    if (busy) return;
    if (mode === 'log') { mode = 'menu'; drawFull(); return; }

    const s = currentStatus();
    const list = items(s.running);
    if (key.name === 'up') { sel = (sel - 1 + list.length) % list.length; drawFull(); return; }
    if (key.name === 'down') { sel = (sel + 1) % list.length; drawFull(); return; }
    if (key.name === 'return' || key.name === 'enter') { activate(list[sel].id); return; }

    const ch = (key.name || str || '').toLowerCase();
    if (ch === 'q') return exitWith('Keluar.');
    if (ch === 'h') return exitWith('Server disembunyikan & tetap berjalan di latar.');
  });

  process.stdout.on('resize', drawFull);
}

// ==================================================
// SUBCOMMAND
// ==================================================
async function cmdStart() {
  const s = currentStatus();
  banner();
  if (s.running) {
    console.log('  ' + C.yellow + 'Server sudah berjalan.' + C.reset);
    statusLine();
    console.log('');
    return;
  }
  const port = portFromArgs();
  startServer(port);
  process.stdout.write('  ' + C.gray + 'Menjalankan server\u2026' + C.reset);
  const ok = await waitForPort(port);
  process.stdout.write('\r' + ' '.repeat(40) + '\r');
  if (ok) {
    const st = readState();
    console.log('  ' + C.green + '\u25cf Server aktif' + C.reset + C.gray + '  (PID ' + (st?.pid || '-') + ')' + C.reset);
    console.log('  ' + C.dim + 'Lokal    ' + C.reset + C.cyan + 'http://localhost:' + port + C.reset);
    const ip = getLocalIp();
    if (ip) console.log('  ' + C.dim + 'Jaringan ' + C.reset + C.cyan + 'http://' + ip + ':' + port + C.reset);
    console.log('');
    console.log('  ' + C.gray + 'Hentikan dengan: ' + C.reset + C.cyan + 'foliostudio stop' + C.reset);
  } else {
    console.log('  ' + C.red + 'Gagal menjalankan server. Cek log: ' + LOG_FILE + C.reset);
  }
  console.log('');
}

async function cmdStop() {
  banner();
  const s = currentStatus();
  if (!s.running) { console.log('  ' + C.yellow + 'Tidak ada server yang berjalan.' + C.reset + '\n'); return; }
  const ok = await stopServer();
  console.log(ok
    ? '  ' + C.red + '\u25a0 Server dihentikan.' + C.reset
    : '  ' + C.yellow + 'Tidak ada proses yang bisa dihentikan.' + C.reset);
  console.log('');
}

async function cmdRestart() {
  banner();
  await stopServer();
  const port = portFromArgs();
  startServer(port);
  const ok = await waitForPort(port);
  console.log(ok
    ? '  ' + C.green + '\u25cf Server dimulai ulang di http://localhost:' + port + C.reset
    : '  ' + C.red + 'Gagal memulai ulang server.' + C.reset);
  console.log('');
}

function cmdLogs() { printLog(); }

function cmdHelp() {
  banner();
  console.log('  ' + C.bold + 'Penggunaan' + C.reset);
  console.log('');
  console.log('    ' + C.cyan + 'foliostudio' + C.reset + '               Menu interaktif');
  console.log('    ' + C.cyan + 'foliostudio start' + C.reset + '         Jalankan di latar belakang');
  console.log('    ' + C.cyan + 'foliostudio stop' + C.reset + '          Hentikan server');
  console.log('    ' + C.cyan + 'foliostudio restart' + C.reset + '       Mulai ulang server');
  console.log('    ' + C.cyan + 'foliostudio status' + C.reset + '        Tampilkan status');
  console.log('    ' + C.cyan + 'foliostudio logs' + C.reset + '          Tampilkan log terakhir');
  console.log('    ' + C.cyan + 'foliostudio --port 4747' + C.reset + '   Tentukan port lain');
  console.log('    ' + C.cyan + 'foliostudio --help' + C.reset + '        Bantuan ini');
  console.log('');
}

// ==================================================
// MAIN
// ==================================================
async function main() {
  const cmd = (process.argv[2] || '').toLowerCase();

  if (cmd === '--help' || cmd === '-h' || cmd === 'help') return cmdHelp();
  if (cmd === '--version' || cmd === '-v') return console.log('foliostudio ' + VERSION);
  if (cmd === 'stop') return cmdStop();
  if (cmd === 'status') return printStatus();
  if (cmd === 'logs') return cmdLogs();
  if (cmd === 'restart') return cmdRestart();
  if (cmd === 'start') return cmdStart();

  // default: menu interaktif — pastikan server aktif lebih dulu
  const s = currentStatus();
  if (!s.running) {
    const port = portFromArgs();
    startServer(port);
    const ok = await waitForPort(port);
    if (!ok) {
      banner();
      console.log('  ' + C.red + 'Gagal menjalankan server pada port ' + port + '.' + C.reset);
      console.log('  ' + C.gray + 'Cek log: ' + LOG_FILE + C.reset + '\n');
      return;
    }
  }
  menu();
}

process.on('uncaughtException', (err) => {
  if (err && err.code === 'EPIPE') process.exit(0);
  console.error(C.red + 'Terjadi kesalahan: ' + (err.message || err) + C.reset);
  process.exit(1);
});

main();
