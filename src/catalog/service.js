'use strict';
const n = require('./normalize');

const DAY = 24 * 60 * 60 * 1000;

function createCatalog({ mb, cache, itunes = null, lastfm = null, wikimedia = null }) {
  const cached = (key, ttl, loader) => cache.wrap(key, ttl, loader);
  // Complementos nunca derrubam a resposta principal.
  const optional = (promise) => promise.catch((e) => { console.warn(e.message); return null; });

  const finders = {
    artists: async (q, limit) => (await mb.search('artist', q, limit)).artists.map(n.artist),
    albums: async (q, limit) => n.uniqueById((await mb.search('release-group', q, limit))['release-groups'].map(n.album)),
    tracks: async (q, limit) =>
      n.dedupeTracks((await mb.search('recording', q, limit * 3)).recordings.map(n.track)).slice(0, limit),
  };

  async function withPhotos(artists) {
    if (!wikimedia || !artists.length) return artists;
    const ids = artists.map((a) => a.id);
    const photos = await optional(cached(`photos:${ids.join(',')}`, 7 * DAY, () => wikimedia.artistImages(ids)));
    return artists.map((a) => (photos?.[a.id]
      ? { ...a, images: [{ url: photos[a.id].url }], image_page: photos[a.id].page }
      : a));
  }

  async function search(q, types = Object.keys(finders), limit = 10) {
    const result = { warnings: [] };
    const errors = [];
    await Promise.all(types.map(async (type) => {
      try {
        const items = await cached(`search:${type}:${limit}:${n.fold(q) || q}`, DAY, () => finders[type](q, limit));
        result[type] = { items: type === 'artists' ? await withPhotos(items) : items };
      } catch (err) {
        errors.push(err);
        console.warn(`Busca de ${type} falhou: ${err.message}`);
        result[type] = { items: [] };
        result.warnings.push(type);
      }
    }));
    if (errors.length === types.length) throw errors[0];
    return result;
  }

  async function artist(id) {
    const raw = await cached(`artist:${id}`, 7 * DAY, () => mb.artist(id));
    let out = n.artist(raw);
    const rels = raw.relations || [];
    out.links = rels.filter((r) => r.url && ['official homepage', 'streaming', 'free streaming', 'wikidata'].includes(r.type))
      .map((r) => ({ type: r.type, url: r.url.resource }));
    out.related = n.uniqueById(rels.filter((r) => r.type === 'member of band' && r.artist)
      .map((r) => ({ id: r.artist.id, name: r.artist.name })));
    const qid = out.links.find((l) => l.type === 'wikidata')?.url.split('/').pop();
    if (qid && wikimedia) {
      const photo = await optional(cached(`photo:${qid}`, 30 * DAY, () => wikimedia.artistImage(qid)));
      if (photo) { out.images = [{ url: photo.url }]; out.image_page = photo.page; }
    }
    if (!out.images.length) [out] = await withPhotos([out]);
    if (!out.genres.length && lastfm) {
      out.genres = (await optional(cached(`tags:${id}`, 7 * DAY, () => lastfm.artistTags(id)))) || [];
    }
    return out;
  }

  async function discography(artistId, maxPages = 5) {
    return cached(`discography:${artistId}`, DAY, async () => {
      const items = [];
      let total = 0;
      for (let page = 0; page < maxPages; page++) {
        const data = await mb.releaseGroups(artistId, page * 100);
        total = data['release-group-count'] || 0;
        items.push(...data['release-groups'].map(n.album));
        if (items.length >= total || !data['release-groups'].length) break;
      }
      const sorted = n.uniqueById(items).sort((a, b) => (b.release_date || '').localeCompare(a.release_date || ''));
      return { items: sorted, total, truncated: total > items.length };
    });
  }

  async function album(id, editionId) {
    const group = await cached(`rg:${id}`, 7 * DAY, () => mb.releaseGroup(id));
    const data = await cached(`releases:${id}`, 7 * DAY, () => mb.releases(id));
    const releases = n.sortReleases(data.releases || []);
    const chosen = releases.find((r) => r.id === editionId) || releases[0];
    const out = n.album(group);
    out.editions = releases.map((r) => ({
      id: r.id, name: r.title, date: r.date || '', country: r.country || '',
      disambiguation: r.disambiguation || '', tracks: n.trackCount(r),
    }));
    out.edition = chosen?.id || null;
    out.editions_truncated = (data['release-count'] || 0) > releases.length;
    out.labels = [...new Set((chosen?.['label-info'] || []).map((l) => l.label?.name).filter(Boolean))];
    out.tracks = { items: (chosen ? n.releaseTracks(chosen, out.id) : [])
      .map((t) => (t.artists.length ? t : { ...t, artists: out.artists })) };
    const hasCover = releases.some((r) => r['cover-art-archive']?.front);
    if (!hasCover && itunes && out.artists[0]) {
      const fallback = await optional(cached(`itunes:${id}`, DAY, () => itunes.cover(out.name, out.artists[0].name, n.fold)));
      if (fallback) { out.images = [{ url: fallback.url }]; out.cover_credit = fallback; }
    }
    return out;
  }

  /** Converte um álbum salvo com ID do Spotify: só aceita título e artista idênticos. */
  async function resolveAlbum(name, artistName) {
    const data = await cached(`resolve:${n.fold(name)}:${n.fold(artistName)}`, 7 * DAY, () => mb.searchAlbum(name, artistName));
    const wanted = n.fold(artistName.split(',')[0]);
    const clean = (s) => n.fold(String(s).replace(/\s*[([].*?(remaster|deluxe|edition|expanded|anniversary).*?[)\]]/gi, ''));
    const hit = data['release-groups'].map(n.album).find((a) =>
      clean(a.name) === clean(name) && (!wanted || a.artists.some((x) => n.fold(x.name) === wanted)));
    return { album: hit || null };
  }

  return { search, artist, discography, album, resolveAlbum };
}

module.exports = { createCatalog };
