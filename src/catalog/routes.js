'use strict';
const express = require('express');

const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = ['artists', 'albums', 'tracks'];

function catalogRouter(catalog) {
  const router = express.Router();
  const handle = (fn) => async (req, res) => {
    try {
      const body = await fn(req);
      if (body === null) return res.status(404).json({ error: 'Não encontrado' });
      res.json(body);
    } catch (err) {
      const status = err.status === 400 || err.status === 404 ? err.status : err.status === 429 ? 429 : 502;
      if (status === 502) console.error(err.message);
      const message = { 400: 'Pedido inválido', 404: 'Não encontrado', 429: 'Muitas consultas, tente em instantes' }[status];
      res.status(status).json({ error: message || 'Catálogo temporariamente indisponível' });
    }
  };
  const bad = () => { throw Object.assign(new Error('bad request'), { status: 400 }); };
  const text = (v) => (typeof v === 'string' && v.trim() && v.length <= 200 ? v.trim() : bad());
  const id = (v) => (MBID.test(v) ? v : bad());

  router.get('/search', handle((req) => {
    const types = String(req.query.types || TYPES.join(',')).split(',').filter((t) => TYPES.includes(t));
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 25);
    return catalog.search(text(req.query.q), types.length ? types : bad(), limit);
  }));
  router.get('/artists/:id', handle((req) => catalog.artist(id(req.params.id))));
  router.get('/artists/:id/albums', handle((req) => catalog.discography(id(req.params.id))));
  router.get('/albums/:id', handle((req) => catalog.album(id(req.params.id), req.query.edition)));
  router.get('/resolve-album', handle((req) =>
    catalog.resolveAlbum(text(req.query.name), text(req.query.artist))));
  return router;
}

module.exports = { catalogRouter };
