'use strict';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { fakeFetch, json, AR, RG, REC } = require('./fake');
const { createClient } = require('../src/catalog/http');
const { createCache } = require('../src/catalog/cache');
const providers = require('../src/catalog/providers');
const n = require('../src/catalog/normalize');
const { createCatalog } = require('../src/catalog/service');
const { catalogRouter } = require('../src/catalog/routes');

const setup = (fetchImpl = fakeFetch, extra = {}) => createCatalog({
  mb: providers.musicbrainz(createClient({ name: 'MB', minIntervalMs: 0, userAgent: 't', fetchImpl, wait: async () => {} })),
  cache: createCache(), ...extra,
});

test('pesquisa artistas, álbuns e músicas, deduplicando sem perder a versão ao vivo', async () => {
  const r = await setup().search('banda');
  assert.strictEqual(r.artists.items[0].id, AR);
  assert.strictEqual(r.albums.items[0].category, 'album');
  assert.deepStrictEqual(r.tracks.items.map((t) => t.disambiguation), ['', 'live']);
  assert.match(r.albums.items[0].images[0].url, new RegExp(`coverartarchive.org/release-group/${RG}/`));
});

test('artista, discografia, faixas, capa e gravadora', async () => {
  const c = setup();
  assert.deepStrictEqual((await c.artist(AR)).genres, ['rock']);
  assert.strictEqual((await c.discography(AR)).items.length, 1);
  const album = await c.album(RG);
  assert.strictEqual(album.tracks.items[0].id, REC);
  assert.deepStrictEqual(album.labels, ['Selo Teste']);
  assert.ok(album.images[0].url);
});

test('capa do iTunes só aceita artista e título idênticos', async () => {
  const fetchImpl = async () => json({ results: [
    { artistName: 'Outro', collectionName: 'Disco', artworkUrl100: 'x/100x100' },
    { artistName: 'Banda', collectionName: 'Disco', artworkUrl100: 'y/100x100', collectionViewUrl: 'z' },
  ] });
  const it = providers.itunes(createClient({ name: 'it', minIntervalMs: 0, userAgent: 't', fetchImpl }));
  assert.strictEqual((await it.cover('Disco', 'Banda', n.fold)).url, 'y/600x600');
});

test('álbum antigo é resolvido só com correspondência exata', async () => {
  const c = setup();
  assert.strictEqual((await c.resolveAlbum('Primeiro Disco (Deluxe Edition)', "Banda d'Teste")).album.id, RG);
  assert.strictEqual((await c.resolveAlbum('Primeiro Disco', 'Outra')).album, null);
});

test('cache: reaproveita, persiste em disco e serve cópia vencida se o provedor cair', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-'));
  let time = 0, calls = 0;
  const cache = createCache({ dir, now: () => time });
  const load = async () => ++calls;
  await cache.wrap('k', 10, load);
  assert.strictEqual(await cache.wrap('k', 10, load), 1);
  await new Promise((r) => setTimeout(r, 50));
  assert.strictEqual(await createCache({ dir, now: () => time }).wrap('k', 10, load), 1);
  time = 100;
  assert.strictEqual(await cache.wrap('k', 10, async () => { throw new Error('fora'); }), 1);
});

test('limite de requisições: chamadas espaçadas e 503 repetido com espera', async () => {
  let time = 0, calls = 0;
  const stamps = [];
  const client = createClient({
    name: 'x', minIntervalMs: 1100, userAgent: 't', now: () => time, wait: async (ms) => { time += ms; },
    fetchImpl: async () => { stamps.push(time); return ++calls === 1 ? json({}, 503) : json({ ok: 1 }); },
  });
  await Promise.all([client.getJSON('a'), client.getJSON('b')]);
  assert.strictEqual(stamps.length, 3);
  stamps.slice(1).forEach((t, i) => assert.ok(t - stamps[i] >= 1000));
});

test('falha parcial vira aviso; falha total vira 502; id inválido vira 400', async (t) => {
  const partial = setup(async (u) => (u.includes('/recording') ? json({}, 500) : fakeFetch(u)));
  assert.deepStrictEqual((await partial.search('banda')).warnings, ['tracks']);
  const app = express();
  app.use(catalogRouter(setup(async () => { throw new Error('sem rede'); })));
  const server = app.listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.strictEqual((await fetch(`${base}/search?q=a`)).status, 502);
  assert.strictEqual((await fetch(`${base}/albums/abc`)).status, 400);
});

test('a busca traz a foto dos artistas em uma única consulta, e segue sem ela se falhar', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return json({ results: { bindings: [{ mbid: { value: AR }, image: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/Foto%20(1).jpg' } }] } });
  };
  const wikimedia = providers.wikimedia(createClient({ name: 'wd', minIntervalMs: 0, userAgent: 't', fetchImpl }));
  const found = await setup(fakeFetch, { wikimedia }).search('banda', ['artists']);
  assert.match(found.artists.items[0].images[0].url, /^https:.*Foto%20\(1\)\.jpg\?width=500$/);
  assert.strictEqual(calls, 1);
  const broken = { artistImages: async () => { throw new Error('fora'); } };
  assert.deepStrictEqual((await setup(fakeFetch, { wikimedia: broken }).search('banda', ['artists'])).artists.items[0].images, []);
});
