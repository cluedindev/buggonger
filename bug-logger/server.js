// Bug logger server: static HTTP + WebSocket sync + JSON-file persistence
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'bugs.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------- Persistence ----------
let bugs = [];
try {
  if (fs.existsSync(DATA_FILE)) {
    bugs = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    console.log(`Loaded ${bugs.length} bugs from disk`);
  }
} catch (e) {
  console.warn('Could not load bugs.json, starting fresh:', e.message);
  bugs = [];
}

let saveTimer = null;
function persist() {
  // Debounce writes so rapid logging doesn't thrash disk
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.writeFile(DATA_FILE, JSON.stringify(bugs, null, 2), (err) => {
      if (err) console.error('Save failed:', err);
    });
  }, 200);
}

// ---------- Static file server ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  // Simple export endpoint
  if (req.url === '/export.json') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="bugs-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json"`
    });
    res.end(JSON.stringify(bugs, null, 2));
    return;
  }
  if (req.url === '/export.csv') {
    const headers = ['id', 'timestamp', 'reporter', 'title', 'severity', 'area', 'description'];
    const esc = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [headers.join(',')];
    [...bugs].sort((a, b) => b.ts - a.ts).forEach(b => {
      lines.push([
        b.id, new Date(b.ts).toISOString(), b.reporter || '', b.title,
        b.severity, b.area || '', b.description || ''
      ].map(esc).join(','));
    });
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="bugs-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.csv"`
    });
    res.end(lines.join('\n'));
    return;
  }

  // Static files
  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.join(PUBLIC_DIR, filePath.split('?')[0]);

  // Prevent directory traversal
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

// ---------- WebSocket ----------
const wss = new WebSocketServer({ server });

function broadcast(message, exceptClient) {
  const data = JSON.stringify(message);
  wss.clients.forEach(client => {
    if (client !== exceptClient && client.readyState === 1) {
      client.send(data);
    }
  });
}

wss.on('connection', (ws) => {
  console.log(`Client connected. Total: ${wss.clients.size}`);

  // Send current state on connect
  ws.send(JSON.stringify({ type: 'init', bugs, clientCount: wss.clients.size }));

  // Tell everyone the client count changed
  broadcast({ type: 'clients', count: wss.clients.size }, ws);

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (e) {
      return;
    }

    if (msg.type === 'add-bug' && msg.bug && typeof msg.bug.title === 'string') {
      const bug = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        title: String(msg.bug.title).slice(0, 200),
        reporter: String(msg.bug.reporter || 'anonymous').slice(0, 80),
        severity: ['low', 'medium', 'high'].includes(msg.bug.severity) ? msg.bug.severity : 'medium',
        area: String(msg.bug.area || '').slice(0, 80),
        description: String(msg.bug.description || '').slice(0, 2000),
        ts: Date.now()
      };
      bugs.push(bug);
      persist();
      // Tell the sender first (with mine:true so their client doesn't double-gong)
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'bug-added', bug, mine: true }));
      // Then broadcast to everyone else
      broadcast({ type: 'bug-added', bug }, ws);
    } else if (msg.type === 'clear-all') {
      bugs = [];
      persist();
      broadcast({ type: 'cleared' });
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'cleared' }));
    }
  });

  ws.on('close', () => {
    console.log(`Client disconnected. Total: ${wss.clients.size}`);
    broadcast({ type: 'clients', count: wss.clients.size });
  });
});

server.listen(PORT, () => {
  console.log(`\n🐛 Bug logger running at http://localhost:${PORT}`);
  console.log(`   WebSocket on the same port (ws://localhost:${PORT})`);
  console.log(`   Data file: ${DATA_FILE}\n`);
});
