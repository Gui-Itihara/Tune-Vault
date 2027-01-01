'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { youtubeSearch } = require('../src/youtube');
const { createCache } = require('../src/catalog/cache');

const call = async (handler, q) => {
  const out = { code: 200 };
  await handler({ query: { q } }, { status(c) { out.code = c; return this; }, json(b) { out.body = b; } });
  return out;
};

test('Sync Station: chave só no cabeçalho, títulos decodificados, cache e cota', async () => {
  let calls = 0;
  const fetchImpl = async (url, opts) => {
    calls++;
    assert.ok(!url.includes('segredo') && opts.headers['X-Goog-Api-Key'] === 'segredo');
    return { ok: true, json: async () => ({ items: [{ id: { videoId: 'abc' },
      snippet: { title: 'A &amp; B', thumbnails: { medium: { url: 't' } } } }] }) };
  };
  const handler = youtubeSearch('segredo', { fetchImpl, cache: createCache() });
  assert.strictEqual((await call(handler, 'x')).body.items[0].title, 'A & B');
  await call(handler, 'X');
  assert.strictEqual(calls, 1);
  assert.strictEqual((await call(youtubeSearch('', { cache: createCache() }), 'x')).code, 503);
  const full = async () => ({ ok: false, status: 403, json: async () => ({ error: { errors: [{ reason: 'quotaExceeded' }] } }) });
  assert.strictEqual((await call(youtubeSearch('k', { fetchImpl: full, cache: createCache() }), 'x')).code, 429);
});

test('links colados: aceita os formatos do YouTube e rejeita o resto', () => {
  const { youtubeIdFromLink } = require('../public/youtube-link');
  const id = 'dQw4w9WgXcQ';
  for (const link of [`https://youtu.be/${id}?t=3`, `www.youtube.com/watch?v=${id}&list=x`,
    `https://music.youtube.com/watch?v=${id}`, `https://youtube.com/shorts/${id}`]) {
    assert.strictEqual(youtubeIdFromLink(link), id, link);
  }
  for (const bad of ['radiohead creep', `https://evil.com/watch?v=${id}`, 'https://youtu.be/curto', '']) {
    assert.strictEqual(youtubeIdFromLink(bad), null, bad);
  }
});
