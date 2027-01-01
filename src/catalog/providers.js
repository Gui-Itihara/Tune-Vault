'use strict';
const qs = (params) => new URLSearchParams(params).toString();
const escapeLucene = (s) => String(s).replace(/([+\-&|!(){}\[\]^"~*?:\\\/])/g, '\\$1')
  .replace(/\b(AND|OR|NOT)\b/g, (w) => w.toLowerCase());

// "creep radiohead" precisa casar título E artista, não só o título.
function textQuery(field, q) {
  const words = String(q).trim().split(/\s+/).map(escapeLucene);
  const each = words.map((w) => `(${field}:${w} OR artist:${w})`).join(' AND ');
  return `${field}:"${escapeLucene(q)}"^4 OR (${each})`;
}

function musicbrainz(client) {
  const get = (p, params = {}) => client.getJSON(`https://musicbrainz.org/ws/2/${p}?${qs({ ...params, fmt: 'json' })}`);
  return {
    search: (entity, q, limit = 10) => {
      const field = { recording: 'recording', 'release-group': 'releasegroup' }[entity];
      return get(entity, { query: field ? textQuery(field, q) : escapeLucene(q), limit });
    },
    searchAlbum: (name, artistName) => get('release-group', {
      query: `releasegroup:"${escapeLucene(name)}" AND artist:"${escapeLucene(artistName)}"`, limit: 5,
    }),
    artist: (id) => get(`artist/${id}`, { inc: 'genres+tags+url-rels+artist-rels' }),
    releaseGroups: (artistId, offset) => get('release-group', {
      artist: artistId, type: 'album|ep|single', 'release-group-status': 'website-default', limit: 100, offset,
    }),
    releaseGroup: (id) => get(`release-group/${id}`, { inc: 'artist-credits+genres+tags' }),
    releases: (rgId) => get('release', {
      'release-group': rgId, inc: 'recordings+artist-credits+labels+media', limit: 100,
    }),
  };
}

// Opcional: só para capa ausente no Cover Art Archive. A Apple exige link para a loja junto à imagem.
function itunes(client, country = 'BR') {
  return {
    async cover(title, artistName, fold) {
      const data = await client.getJSON(`https://itunes.apple.com/search?${qs({
        term: `${artistName} ${title}`, entity: 'album', limit: 10, country,
      })}`);
      const hit = (data.results || []).find((r) =>
        fold(r.artistName) === fold(artistName) && fold(r.collectionName) === fold(title));
      return hit?.artworkUrl100
        ? { url: hit.artworkUrl100.replace('100x100', '600x600'), link: hit.collectionViewUrl, source: 'Apple Music' }
        : null;
    },
  };
}

// Opcional (exige chave gratuita, uso não comercial): tags quando o MusicBrainz não tem gênero.
function lastfm(client, apiKey) {
  return {
    async artistTags(mbid) {
      const data = await client.getJSON(`https://ws.audioscrobbler.com/2.0/?${qs({
        method: 'artist.gettoptags', mbid, api_key: apiKey, format: 'json',
      })}`);
      return (data.toptags?.tag || []).slice(0, 5).map((t) => t.name);
    },
  };
}

// Foto do artista: imagem livre do Wikimedia Commons indicada no Wikidata (propriedade P18).
function wikimedia(client) {
  return {
    // Uma só consulta para vários artistas, ligando pelo MBID (propriedade P434).
    async artistImages(mbids) {
      const values = mbids.map((id) => `"${id}"`).join(' ');
      const data = await client.getJSON(`https://query.wikidata.org/sparql?${qs({
        query: `SELECT ?mbid ?image WHERE { VALUES ?mbid { ${values} } ?item wdt:P434 ?mbid; wdt:P18 ?image. }`,
        format: 'json',
      })}`);
      const photos = {};
      for (const row of data.results?.bindings || []) {
        const file = row.image.value.split('/').pop();
        photos[row.mbid.value] ||= {
          url: `https://commons.wikimedia.org/wiki/Special:FilePath/${file}?width=500`,
          page: `https://commons.wikimedia.org/wiki/File:${file}`,
        };
      }
      return photos;
    },
    async artistImage(qid) {
      const data = await client.getJSON(`https://www.wikidata.org/w/api.php?${qs({
        action: 'wbgetclaims', entity: qid, property: 'P18', format: 'json',
      })}`);
      const name = data.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      if (!name) return null;
      const file = encodeURIComponent(name.replace(/ /g, '_'));
      return {
        url: `https://commons.wikimedia.org/wiki/Special:FilePath/${file}?width=500`,
        page: `https://commons.wikimedia.org/wiki/File:${file}`,
      };
    },
  };
}

module.exports = { musicbrainz, itunes, lastfm, wikimedia, escapeLucene };
