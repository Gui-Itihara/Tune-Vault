'use strict';
const path = require('path');
const { createCache } = require('./catalog/cache');

const DAY = 24 * 60 * 60 * 1000;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const decode = (s) => String(s).replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ENTITIES[e]);

/** Busca no YouTube pelo servidor. A cota gratuita é pequena, por isso o cache de 30 dias. */
function youtubeSearch(apiKey, { fetchImpl = fetch, cache } = {}) {
  const store = cache || createCache({ dir: path.join(__dirname, '../.cache') });

  async function load(q) {
    const params = new URLSearchParams({
      part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '10', q,
    });
    const res = await fetchImpl(`https://www.googleapis.com/youtube/v3/search?${params}`, {
      headers: { 'X-Goog-Api-Key': apiKey },
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    if (!res.ok) {
      const reason = data.error?.errors?.[0]?.reason || `HTTP ${res.status}`;
      throw Object.assign(new Error(reason), { quota: /quota|ratelimit/i.test(reason) });
    }
    return (data.items || []).map((i) => ({
      id: i.id.videoId,
      title: decode(i.snippet.title),
      thumbnail: i.snippet.thumbnails.medium.url,
    }));
  }

  return async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > 200) return res.status(400).json({ error: 'Busca inválida' });
    if (!apiKey) return res.status(503).json({ error: 'Defina YOUTUBE_API_KEY no arquivo .env' });
    try {
      res.json({ items: await store.wrap(`youtube:${q.toLowerCase()}`, 30 * DAY, () => load(q)) });
    } catch (err) {
      console.warn('YouTube:', err.message);
      res.status(err.quota ? 429 : 502).json({
        error: err.quota ? 'Limite diário de buscas do YouTube atingido' : 'Não foi possível buscar no YouTube',
      });
    }
  };
}

/** Título de um vídeo via oEmbed: público, sem chave e fora da cota. */
function youtubeTitle({ fetchImpl = fetch } = {}) {
  return async (req, res) => {
    const id = String(req.query.id || '');
    if (!/^[\w-]{11}$/.test(id)) return res.status(400).json({ error: 'Vídeo inválido' });
    try {
      const url = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
      const reply = await fetchImpl(`https://www.youtube.com/oembed?url=${url}&format=json`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!reply.ok) return res.status(404).json({ error: 'Título indisponível' });
      res.json({ title: (await reply.json()).title });
    } catch (err) {
      res.status(502).json({ error: 'Título indisponível' });
    }
  };
}

module.exports = { youtubeSearch, youtubeTitle };
