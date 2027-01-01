require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { fromEnv } = require('./src/catalog');
const { catalogRouter } = require('./src/catalog/routes');
const { youtubeSearch, youtubeTitle } = require('./src/youtube');
const app = express();
const PORT = Number(process.env.PORT) || 3008;

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const DEFAULT_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const EFFECTIVE_ORIGINS = ALLOWED_ORIGINS.length ? ALLOWED_ORIGINS : DEFAULT_ORIGINS;

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (EFFECTIVE_ORIGINS.includes(origin)) return cb(null, true);
      return cb(new Error('Not allowed by CORS'));
    },
  })
);
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function rateLimit({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.connection?.remoteAddress || 'unknown';
    const entry = hits.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }
    entry.count += 1;
    hits.set(key, entry);
    if (entry.count > max) {
      return res.status(429).send('Too many requests');
    }
    return next();
  };
}

async function readResponseTextWithLimit(res, maxBytes) {
  let size = 0;
  const chunks = [];
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Response too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// ===== Catálogo musical (MusicBrainz + complementos) =====
app.use('/api/catalog', rateLimit({ windowMs: 60 * 1000, max: 60 }), catalogRouter(fromEnv()));

// ===== Busca de vídeos da Sync Station =====
app.get('/api/youtube/search', rateLimit({ windowMs: 60 * 1000, max: 10 }),
  youtubeSearch(process.env.YOUTUBE_API_KEY));

app.get('/api/youtube/title', rateLimit({ windowMs: 60 * 1000, max: 30 }), youtubeTitle());

// ===== Proxy para Yewtu.be =====
app.get('/yewtube', rateLimit({ windowMs: 10 * 60 * 1000, max: 60 }), async (req, res) => {
  try {
    const query = req.query.url;
    if (!query) return res.status(400).send('Missing query');
    if (String(query).length > 200) return res.status(400).send('Query too long');

    const url = `https://yewtu.be/embed?search_query=${encodeURIComponent(query)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    const html = await readResponseTextWithLimit(response, 1024 * 1024);
    res.send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send('Erro no proxy YewTube');
  }
});

app.get('/sync-station', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'sync-station.html'));
});

// ===== NOVA ROTA PARA O EDITOR DE TABS =====
app.get('/editor', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'editor.html'));
});

// ===== NOVA ROTA PARA MINHAS TABS =====
app.get('/minhas-tabs', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'minhas-tabs.html'));
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});