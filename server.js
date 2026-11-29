const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT || 4747;
const HOST = process.env.HOST || '0.0.0.0';
const ENABLE_CORS = process.env.CORS === '1';
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
};

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

const server = http.createServer((req, res) => {
  // Security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');

  // CORS hanya jika diaktifkan eksplisit (opt-in) via env CORS=1
  if (ENABLE_CORS) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(ENABLE_CORS ? 204 : 405);
    res.end();
    return;
  }

  let reqPath = decodeURIComponent(req.url.split('?')[0]);
  if (reqPath === '/' || reqPath === '') {
    reqPath = '/index.html';
  }

  let filePath = path.join(PUBLIC_DIR, reqPath);

  // Allow serving node_modules if present
  if (reqPath.startsWith('/node_modules/')) {
    filePath = path.join(__dirname, reqPath);
  }

  // Prevent directory traversal
  const normalizedFilePath = path.normalize(filePath);
  if (!normalizedFilePath.startsWith(PUBLIC_DIR) && !normalizedFilePath.startsWith(path.join(__dirname, 'node_modules'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(normalizedFilePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to index.html
      const fallbackPath = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(fallbackPath, (errFallback, content) => {
        if (errFallback) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, must-revalidate' });
          res.end(content);
        }
      });
      return;
    }

    const ext = path.extname(normalizedFilePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    // Kode aplikasi (html/js/css) tidak boleh dicache browser — supaya setiap
    // perbaikan langsung terlihat tanpa hard-refresh. Aset statis lain boleh
    // revalidasi normal.
    const noStore = ext === '.html' || ext === '.js' || ext === '.mjs' || ext === '.css';

    fs.readFile(normalizedFilePath, (readErr, content) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('500 Internal Server Error');
        return;
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': noStore ? 'no-store, must-revalidate' : 'no-cache'
      });
      res.end(content);
    });
  });
});

server.listen(PORT, HOST, () => {
  const localIp = getLocalIp();
  const lanLabel = (HOST === '127.0.0.1' || HOST === 'localhost') ? 'Dimatikan (HOST=127.0.0.1)' : `http://${localIp}:${PORT}`;
  console.log('========================================================');
  console.log('       🏢 FOLIOSTUDIO MULTITOOLS (100% LOKAL & PRIVAT)      ');
  console.log('========================================================');
  console.log(`  > Akses Laptop Anda   : http://localhost:${PORT}`);
  console.log(`  > Akses Rekan Kantor  : ${lanLabel}`);
  console.log('--------------------------------------------------------');
  console.log('  [Status: Aktif] Dokumen Anda aman dan tidak dikirim ke internet.');
  console.log('========================================================\n');
});
