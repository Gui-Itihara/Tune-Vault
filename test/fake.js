'use strict';
// Dados SINTÉTICOS no formato documentado do MusicBrainz. Não provam que a API real responde.
const ID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const AR = ID(1), RG = ID(2), REL = ID(3), REC = ID(4);
const credit = [{ name: "Banda d'Teste", artist: { id: AR, name: "Banda d'Teste" } }];
const group = { id: RG, title: 'Primeiro Disco', 'primary-type': 'Album', 'first-release-date': '1997-05-21', 'artist-credit': credit };
const recording = (id, extra = {}) => ({
  id, title: 'Canção Um', length: 200000, 'artist-credit': credit,
  releases: [{ status: 'Official', date: '1997', 'release-group': group }], ...extra,
});
const release = {
  id: REL, title: 'Primeiro Disco', status: 'Official', date: '1997-05-21', 'cover-art-archive': { front: true },
  'label-info': [{ label: { name: 'Selo Teste' } }],
  media: [{ position: 1, tracks: [{ position: 1, title: 'Canção Um', length: 200000, recording: { id: REC } }] }],
};

function route(url) {
  const { pathname: p, searchParams: s } = new URL(url);
  if (p === '/ws/2/artist') return { artists: [{ id: AR, name: "Banda d'Teste" }] };
  if (p === `/ws/2/artist/${AR}`) return { id: AR, name: "Banda d'Teste", genres: [{ name: 'rock', count: 3 }], relations: [] };
  if (p === '/ws/2/release-group') {
    return { 'release-groups': [group], 'release-group-count': 1, offset: Number(s.get('offset') || 0) };
  }
  if (p === `/ws/2/release-group/${RG}`) return group;
  if (p === '/ws/2/release') return { releases: [release], 'release-count': 1 };
  if (p === '/ws/2/recording') {
    return { recordings: [recording(REC), recording(ID(5)), recording(ID(6), { disambiguation: 'live' })] };
  }
  return null;
}

const json = (body, status = 200) => ({ ok: status < 300, status, headers: new Map(), json: async () => body });
const fakeFetch = async (url) => { const b = route(url); return b ? json(b) : json({}, 404); };

module.exports = { fakeFetch, json, AR, RG, REL, REC };
