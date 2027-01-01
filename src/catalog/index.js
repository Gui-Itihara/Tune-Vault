'use strict';
const path = require('path');
const { createClient } = require('./http');
const { createCache } = require('./cache');
const providers = require('./providers');
const { createCatalog } = require('./service');

function fromEnv(env = process.env, fetchImpl = fetch) {
  const userAgent = `TuneVault/1.1.0 ( ${env.CATALOG_CONTACT || 'https://github.com/Gui-Itihara/Tune-Vault'} )`;
  const client = (name, minIntervalMs) => createClient({ name, minIntervalMs, userAgent, fetchImpl });
  return createCatalog({
    mb: providers.musicbrainz(client('MusicBrainz', 1100)),
    wikimedia: providers.wikimedia(client('Wikidata', 250)),
    itunes: env.ITUNES_COVERS === 'true' ? providers.itunes(client('iTunes', 3100), env.ITUNES_COUNTRY) : null,
    lastfm: env.LASTFM_API_KEY ? providers.lastfm(client('Last.fm', 300), env.LASTFM_API_KEY) : null,
    cache: createCache({ dir: env.CACHE_DIR || path.join(__dirname, '../../.cache') }),
  });
}

module.exports = { fromEnv };
