'use strict';
// Modelo único do Tune Vault. Mantém o formato que o frontend já consumia
// (id, name, artists[], images[], album, release_date, tracks.items).

const fold = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const coverImages = (rgId) => rgId
  ? [{ url: `https://coverartarchive.org/release-group/${rgId}/front-500` }]
  : [];

const credits = (list) => (list || []).map((c) => ({ id: c.artist?.id, name: c.name || c.artist?.name }));

const genres = (x) => [...(x.genres?.length ? x.genres : x.tags || [])]
  .sort((a, b) => (b.count || 0) - (a.count || 0)).slice(0, 6).map((g) => g.name);

function category(rg) {
  const secondary = rg['secondary-types'] || [];
  if (secondary.includes('Live')) return 'live';
  if (secondary.includes('Compilation')) return 'compilation';
  if (secondary.length) return 'other';
  return { Album: 'album', EP: 'ep', Single: 'single' }[rg['primary-type']] || 'other';
}

const artist = (a) => ({
  id: a.id, name: a.name, images: [], type: a.type || null,
  disambiguation: a.disambiguation || '', country: a.country || null, genres: genres(a),
});

const album = (rg) => ({
  id: rg.id, name: rg.title, artists: credits(rg['artist-credit']),
  images: coverImages(rg.id), release_date: rg['first-release-date'] || '',
  category: category(rg), disambiguation: rg.disambiguation || '', genres: genres(rg),
});

const officialScore = (r) => {
  const rg = r['release-group'] || {};
  return (r.status === 'Official' ? 4 : 0) + ((rg['secondary-types'] || []).length ? 0 : 2)
    + (rg['primary-type'] === 'Album' ? 1 : 0);
};

function track(rec) {
  const best = [...(rec.releases || [])].sort((a, b) =>
    officialScore(b) - officialScore(a) || String(a.date || '9999').localeCompare(String(b.date || '9999')))[0];
  const rg = best?.['release-group'];
  return {
    id: rec.id, name: rec.title, artists: credits(rec['artist-credit']),
    duration_ms: rec.length || null, disambiguation: rec.disambiguation || '',
    album: rg ? { id: rg.id, name: rg.title, images: coverImages(rg.id) } : null,
  };
}

/** Remove repetidos sem misturar versões: a desambiguação (ao vivo, demo...) faz parte da chave. */
function dedupeTracks(tracks) {
  const seen = new Map();
  for (const t of tracks) {
    const key = [fold(t.name), t.artists.map((a) => a.id || fold(a.name)).join('+'), fold(t.disambiguation)].join('|');
    const list = seen.get(key) || [];
    // Durações muito diferentes indicam gravações distintas.
    const twin = list.find((o) => !o.duration_ms || !t.duration_ms || Math.abs(o.duration_ms - t.duration_ms) <= 7000);
    if (!twin) list.push(t);
    else if (!twin.album && t.album) twin.album = t.album;
    seen.set(key, list);
  }
  return [...seen.values()].flat();
}

const uniqueById = (items) => [...new Map(items.map((i) => [i.id, i])).values()];

/** Edição de referência: oficial, a mais antiga; o restante fica em "editions". */
function sortReleases(releases) {
  return [...releases].sort((a, b) =>
    (b.status === 'Official') - (a.status === 'Official')
    || String(a.date || '9999').localeCompare(String(b.date || '9999'))
    || trackCount(a) - trackCount(b));
}

const trackCount = (r) => (r.media || []).reduce((n, m) => n + (m['track-count'] || m.tracks?.length || 0), 0);

function releaseTracks(release, rgId) {
  const multi = (release.media || []).length > 1;
  return (release.media || []).flatMap((m) => (m.tracks || []).map((t) => ({
    id: t.recording?.id || t.id,
    name: t.title,
    track_number: multi ? `${m.position}-${t.position}` : t.position,
    duration_ms: t.length || t.recording?.length || null,
    artists: credits(t['artist-credit'] || t.recording?.['artist-credit'] || release['artist-credit']),
    album: { id: rgId, images: coverImages(rgId) },
  })));
}

module.exports = {
  fold, coverImages, credits, genres, category, artist, album, track,
  dedupeTracks, uniqueById, sortReleases, trackCount, releaseTracks,
};
