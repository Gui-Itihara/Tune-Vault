require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const { AbortController } = global;
const cors = require('cors');
const path = require('path');
const app = express();
const PORT = Number(process.env.PORT) || 3008;

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const DEFAULT_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const EFFECTIVE_ORIGINS = ALLOWED_ORIGINS.length ? ALLOWED_ORIGINS : DEFAULT_ORIGINS;
const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
const API_KEY = process.env.API_KEY;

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
app.use(express.static('public'));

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

// ===== Token Spotify (cache em memória, uso interno do servidor) =====
let spotifyServerToken = null;
let spotifyServerTokenExpiresAt = 0;

async function getServerSpotifyToken() {
  if (spotifyServerToken && Date.now() < spotifyServerTokenExpiresAt) {
    return spotifyServerToken;
  }
  if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET) return null;

  const resp = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization:
        'Basic ' + Buffer.from(SPOTIFY_CLIENT_ID + ':' + SPOTIFY_CLIENT_SECRET).toString('base64'),
    },
    body: 'grant_type=client_credentials',
  });
  if (!resp.ok) return null;
  const data = await resp.json();
  spotifyServerToken = data.access_token;
  spotifyServerTokenExpiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000 - 30000;
  return spotifyServerToken;
}

// ===== Proxy para a Web API do Spotify (evita CORS/expor credenciais no navegador) =====
app.get(
  '/api/spotify/*',
  rateLimit({ windowMs: 60 * 1000, max: 60 }),
  async (req, res) => {
    try {
      const token = await getServerSpotifyToken();
      if (!token) return res.status(500).send('Spotify auth failed');

      const spotifyPath = req.params[0];
      const queryIndex = req.originalUrl.indexOf('?');
      const qs = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';
      const url = `https://api.spotify.com/v1/${spotifyPath}${qs}`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const text = await readResponseTextWithLimit(response, 2 * 1024 * 1024);
      res.status(response.status).type('application/json').send(text);
    } catch (err) {
      console.error(err);
      res.status(500).send('Erro no proxy Spotify');
    }
  }
);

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

// ===== Proxy para Token Spotify =====
app.get('/spotify-token', rateLimit({ windowMs: 10 * 60 * 1000, max: 30 }), async (req, res) => {
  if (!API_KEY) return res.status(500).send('Server not configured');
  if (req.get('x-api-key') !== API_KEY) return res.status(401).send('Unauthorized');
  if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET) {
    return res.status(500).send('Spotify credentials missing');
  }

  try {
    const tokenResp = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization:
          'Basic ' +
          Buffer.from(SPOTIFY_CLIENT_ID + ':' + SPOTIFY_CLIENT_SECRET).toString('base64'),
      },
      body: 'grant_type=client_credentials',
    });

    const data = await tokenResp.json();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).send('Erro ao obter token Spotify');
  }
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