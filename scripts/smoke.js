'use strict';
// Consulta as APIs REAIS: npm run smoke -- "nome do artista"
require('dotenv').config();
const { fromEnv } = require('../src/catalog');

(async () => {
  const catalog = fromEnv();
  const q = process.argv[2] || 'Radiohead';
  const found = await catalog.search(q);
  if (found.warnings.length) throw new Error(`Busca falhou em: ${found.warnings}`);
  const artist = found.artists.items[0];
  if (!artist || !found.tracks.items.length) throw new Error('Busca sem resultados');
  console.log('Artista:', (await catalog.artist(artist.id)).name);
  const disco = await catalog.discography(artist.id);
  console.log('Discografia:', disco.items.length, 'de', disco.total);
  const first = disco.items.find((a) => a.category === 'album') || disco.items[0];
  const album = await catalog.album(first.id);
  console.log('Álbum:', album.name, '-', album.tracks.items.length, 'faixas');
  const cover = await fetch(album.images[0].url);
  console.log('Capa: HTTP', cover.status);
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
