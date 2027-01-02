/* app.js - versão corrigida e completa (substitua todo o arquivo atual) */
document.addEventListener('DOMContentLoaded', () => {
  init();
});

async function init(){
  // elementos
  const searchBtn = document.getElementById("search-btn");
  const searchInput = document.getElementById("search-input");
  const logo = document.getElementById("logo");
  const avatarContainer = document.getElementById('avatar-container');
  const avatarMenu = document.getElementById('avatar-menu');
  const addFavBtn = document.getElementById('add-favorite-album-btn');
  const albumSearchModal = document.getElementById('album-search-modal');
  const albumSearchBtn = document.getElementById('album-search-btn');
  const closeAlbumSearchBtn = document.getElementById('close-album-search');
  const sortToggleBtn = document.getElementById('sort-toggle-btn');
  const sortMenu = document.getElementById('sort-menu');

  // Avatar menu hover (mantive sua UX)
  avatarContainer.addEventListener('mouseenter', () => avatarMenu.style.display = 'flex');
  avatarContainer.addEventListener('mouseleave', () => avatarMenu.style.display = 'none');

  // Menu items
  avatarMenu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const action = link.textContent.trim();
      avatarMenu.style.display = 'none';
      if(action === 'Home') openHome();
      else if(action === 'Perfil') openProfilePage();
      else if(action === 'Meus Álbuns') openMyAlbumsPage();
      else if(action === 'Sync Station') window.location.href = '/sync-station';
      else if(action === 'Minhas Tabs') {
        window.location.href = '/minhas-tabs';
      }
    });
  });

  // eventos globais
  searchBtn.onclick = () => searchArtist(true);
  searchInput.addEventListener('keypress', e => { if(e.key === "Enter") searchArtist(true); });
  logo.addEventListener('click', () => openHome(true));

  addFavBtn && (addFavBtn.onclick = () => openAlbumSearchModal(true));
  albumSearchBtn && (albumSearchBtn.onclick = () => albumSearch());
  closeAlbumSearchBtn && (closeAlbumSearchBtn.onclick = () => { openProfilePage(true); });

  // sort menu
  sortToggleBtn && (sortToggleBtn.onclick = (e) => {
    e.stopPropagation();
    sortMenu.style.display = sortMenu.style.display === 'flex' ? 'none' : 'flex';
  });
  // fechar sort menu ao clicar fora
  document.addEventListener('click', ()=>{ if(sortMenu) sortMenu.style.display='none'; });

  // sort options
  if(sortMenu){
    sortMenu.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        const sort = btn.dataset.sort;
        renderMyAlbums(sort);
        sortMenu.style.display = 'none';
      });
    });
  }

  // avatar uploader bindings (edit profile) - delegação segura se existirem
  const avatarFileInput = document.getElementById('edit-avatar-file');
  const avatarDropArea = document.getElementById('avatar-drop-area');
  const avatarPreview = document.getElementById('avatar-preview');

  if(avatarFileInput){
    avatarFileInput.addEventListener('change', e => {
      const f = e.target.files[0];
      if(f) handleAvatarFile(f);
    });
  }
  if(avatarDropArea){
    ['dragenter','dragover'].forEach(ev => avatarDropArea.addEventListener(ev, e=>{ e.preventDefault(); avatarDropArea.classList.add('dragover'); }));
    ['dragleave','drop'].forEach(ev => avatarDropArea.addEventListener(ev, e=>{ e.preventDefault(); avatarDropArea.classList.remove('dragover'); }));
    avatarDropArea.addEventListener('drop', e=>{
      const f = e.dataTransfer.files[0];
      if(f) handleAvatarFile(f);
    });
  }

  // salvar perfil
  const saveProfileBtn = document.getElementById('save-profile-btn');
  if(saveProfileBtn) saveProfileBtn.addEventListener('click', saveProfile);

  // inicializações
  updateHeaderAvatar();
  handleInitialRoute();
}

/* ---------------------------
   Catálogo: o backend (/api/catalog) esconde os provedores
   --------------------------- */
async function fetchCatalog(path){
  try{
    const r = await fetch(`/api/catalog/${path}`);
    const body = await r.json();
    if(!r.ok) throw new Error(body.error || `Erro ${r.status}`);
    return body;
  }catch(e){ console.error(e); alert(e.message); return null; }
}
// Os dados do catálogo são editáveis pela comunidade: sempre escapar antes de usar em innerHTML.
function esc(v){ return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
const PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#282828"/><text x="50" y="62" font-size="38" text-anchor="middle" fill="#888">♪</text></svg>');
// Capa inexistente ou URL vazia: mostra o placeholder.
document.addEventListener('error', e => {
  const el = e.target;
  if(el.tagName === 'IMG' && el.src !== PLACEHOLDER) el.src = PLACEHOLDER;
}, true);
const artistNames = x => (x.artists || []).map(a => a.name).join(', ');

/* ---------------------------
   UTIL: navegação / SPA
   --------------------------- */
function hideAll(){ document.querySelectorAll(".fade-container").forEach(el => el.classList.remove('active')); }
function showContainer(el){ hideAll(); el.classList.add('active'); window.scrollTo(0,0); }

function pushStateIfNeeded(page, stateObj, url){
  // usa pushState para navegação do usuário (não em popstate)
  stateObj = stateObj || {};
  stateObj.page = page;
  try { history.pushState(stateObj, "", url || `?page=${page}`); } catch(e){ /* ignore */ }
}

/* ---------------------------
   ROTAS / VIEWS
   --------------------------- */

function openHome(push=true){
  showContainer(document.getElementById('main-content'));
  document.getElementById("search-input").value = '';
  document.getElementById("search-results").innerHTML = '';
  if(push) pushStateIfNeeded('home', {}, "/");
}

/* ===========================
   NOVA BUSCA ESTILO SPOTIFY
   =========================== */
/* ===========================
   BUSCA ESTILO SPOTIFY (COM BANNER)
   Substituir a função searchArtist existente por esta
   =========================== */
/* ---------------------------
   BUSCA ESTILO SPOTIFY (com hero dinâmico)
   --------------------------- */
async function searchArtist(push = true) {
  const q = document.getElementById("search-input").value.trim();
  if (!q) return;

  const resultsDiv0 = document.getElementById("search-results");
  showContainer(document.getElementById("main-content"));
  resultsDiv0.textContent = "Pesquisando…";
  const data = await fetchCatalog(`search?q=${encodeURIComponent(q)}&limit=10`);
  // Ignora respostas de uma busca que já foi substituída.
  if (q !== document.getElementById("search-input").value.trim()) return;
  if (!data) { resultsDiv0.textContent = ""; return; }

  const resultsDiv = document.getElementById("search-results");
  resultsDiv.innerHTML = "";
  if (data.warnings?.length) resultsDiv.textContent = "Alguns resultados não puderam ser carregados. Tente novamente.";

  const lowerQ = q.toLowerCase();
  let priority = "track";

  if (
    data.albums?.items?.some(a => a.name.toLowerCase() === lowerQ) &&
    !(data.tracks?.items?.some(t => t.name.toLowerCase() === lowerQ))
  ) {
    priority = "album";
  } else if (data.artists?.items?.some(a => a.name.toLowerCase() === lowerQ)) {
    priority = "artist";
  }

  // ==== HERO destaque ====
  let heroItem = null;
  if (priority === "album" && data.albums?.items?.length) {
    heroItem = data.albums.items[0];
  } else if (priority === "artist" && data.artists?.items?.length) {
    heroItem = data.artists.items[0];
  } else if (priority === "track" && data.tracks?.items?.length) {
    heroItem = data.tracks.items[0];
  }

  if (heroItem) {
    const hero = document.createElement("div");
    hero.className = "search-hero";

    // Define tipo do hero
    let heroType = priority === "track" ? "Música" : priority === "album" ? "Álbum" : "Artista";
    let heroImage = "";
    let heroTitle = "";
    let heroSubtitle = "";
    let heroBg = "";

    if (priority === "track") {
      heroImage = heroItem.album?.images?.[0]?.url || PLACEHOLDER;
      heroTitle = heroItem.name;
      heroSubtitle = heroItem.artists.map(a => a.name).join(", ");
      heroBg = heroImage;
    } else if (priority === "album") {
      heroImage = heroItem.images?.[0]?.url || "";
      heroTitle = heroItem.name;
      heroSubtitle = heroItem.artists.map(a => a.name).join(", ");
      heroBg = heroImage;
    } else if (priority === "artist") {
      heroImage = heroItem.images?.[0]?.url || PLACEHOLDER;
      heroTitle = heroItem.name;
      heroSubtitle = heroItem.disambiguation || "";
      heroBg = heroImage;
    }

    hero.style.backgroundImage = heroBg
      ? `linear-gradient(to right, rgba(0,0,0,0.7), rgba(0,0,0,0.5)), url("${heroBg}")`
      : "";

    hero.innerHTML = `
      <div class="hero-left">
        <img src="${heroImage}" class="${
      priority === "artist" ? "hero-img-artist" : "hero-img-album"
    }" alt="${esc(heroTitle)}">
      </div>
      <div class="hero-right">
        <div class="hero-type">${heroType}</div>
        <div class="hero-title">${esc(heroTitle)}</div>
        <div class="hero-subtitle">${esc(heroSubtitle)}</div>
        <div class="hero-actions">
          <button class="hero-btn">${
            priority === "artist"
              ? "Ver artista"
              : priority === "album"
              ? "Ver álbum"
              : "Tocar música"
          }</button>
        </div>
      </div>
    `;

    const heroBtn = hero.querySelector(".hero-btn");
    heroBtn.onclick = () => {
      if (priority === "artist") openArtist(heroItem.id);
      else if (priority === "album") openAlbum(heroItem.id);
      else if (priority === "track") playSingleTrack(heroItem, 0);
    };

    resultsDiv.appendChild(hero);
  }

  // ==== Cria seções ====
  const makeSection = (title, className) => {
    const section = document.createElement("div");
    section.className = "search-section";
    const h3 = document.createElement("h3");
    h3.textContent = title;
    section.appendChild(h3);
    const content = document.createElement("div");
    content.className = className;
    section.appendChild(content);
    resultsDiv.appendChild(section);
    return content;
  };

  const order =
    priority === "album"
      ? ["album", "track", "artist"]
      : priority === "artist"
      ? ["artist", "album", "track"]
      : ["track", "artist", "album"];

  for (const type of order) {
    if (type === "track" && data.tracks?.items?.length) {
      const container = makeSection("Músicas", "");
      data.tracks.items.forEach((t) => {
        const row = document.createElement("div");
        row.className = "spotify-track-row";

        const img = document.createElement("img");
        img.src = t.album?.images?.[0]?.url || PLACEHOLDER;
        img.className = "track-thumb";

        const info = document.createElement("div");
        info.className = "track-info";
        info.innerHTML = `
          <div class="track-title">${esc(t.name)}${t.disambiguation ? ` <small>(${esc(t.disambiguation)})</small>` : ""}</div>
          <div class="track-artist">${esc(artistNames(t))}${t.album ? ` · ${esc(t.album.name)}` : ""}</div>
        `;

        const actions = document.createElement("div");
        actions.className = "track-actions";
        const playBtn = document.createElement("button");
        playBtn.textContent = "▶";
        playBtn.onclick = () => playSingleTrack(t, 0);
        const tabBtn = document.createElement("button");
        tabBtn.textContent = "Tab";
        tabBtn.onclick = () => navigateToTab(t.id, t.name, t.artists[0].name);
        actions.appendChild(playBtn);
        actions.appendChild(tabBtn);

        row.appendChild(img);
        row.appendChild(info);
        row.appendChild(actions);
        container.appendChild(row);
      });
    }

    if (type === "artist" && data.artists?.items?.length) {
      const container = makeSection("Artistas", "spotify-grid-artists");
      data.artists.items.forEach((a) => {
        const card = document.createElement("div");
        card.className = "spotify-artist-card";
        card.innerHTML = `
          <img src="${a.images[0]?.url || PLACEHOLDER}" alt="${esc(a.name)}">
          <div>${esc(a.name)}${a.disambiguation ? `<br><small>${esc(a.disambiguation)}</small>` : ""}</div>
        `;
        card.onclick = () => openArtist(a.id);
        container.appendChild(card);
      });
    }

    if (type === "album" && data.albums?.items?.length) {
      const container = makeSection("Álbuns", "spotify-grid-albums");
      data.albums.items.forEach((a) => {
        const card = document.createElement("div");
        card.className = "spotify-album-card";
        card.innerHTML = `
          <img src="${a.images[0]?.url || PLACEHOLDER}" alt="${esc(a.name)}">
          <div class="album-meta">
            <div class="album-title"><strong>${esc(a.name)}</strong></div>
            <div class="album-artist">${esc(artistNames(a))}${a.release_date ? ` · ${esc(a.release_date.slice(0,4))}` : ""}</div>
          </div>
        `;
        card.onclick = () => openAlbum(a.id);
        container.appendChild(card);
      });
    }
  }

  document.querySelector("#main-content h2").textContent = `Resultados para "${q}"`;
  if (push) pushStateIfNeeded("search", { q }, `?search=${encodeURIComponent(q)}`);
}

async function openArtist(artistId, push=true){
  const div = document.getElementById('artist-details');
  showContainer(div);
  const back = `<button onclick="goBack()">⬅ Voltar</button>`;
  div.innerHTML = back + '<p>Carregando…</p>';
  if(push) pushStateIfNeeded('artist',{artistId}, `?artist=${encodeURIComponent(artistId)}`);
  const artist = await fetchCatalog(`artists/${encodeURIComponent(artistId)}`);
  if(!artist) return;
  const photo = artist.images[0] ? `<img src="${esc(artist.images[0].url)}" style="width:200px;border-radius:12px;margin-top:10px;"><br><small><a href="${esc(artist.image_page)}" target="_blank" rel="noopener">Crédito da foto (Wikimedia Commons)</a></small>` : '';
  const links = artist.links.filter(l => /^https?:/.test(l.url) && l.type !== 'wikidata')
    .map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(new URL(l.url).hostname.replace('www.',''))}</a>`).join(' · ');
  div.innerHTML = `${back}<h2>${esc(artist.name)}</h2>${photo}<p>${esc(artist.genres.join(', '))}</p><p>${links}</p>`;
  if(artist.related.length){
    const p = document.createElement('p');
    p.textContent = 'Integrantes / bandas: ';
    artist.related.forEach(r => {
      const b = document.createElement('button'); b.textContent = r.name; b.onclick = () => openArtist(r.id);
      p.appendChild(b);
    });
    div.appendChild(p);
  }
  const loading = document.createElement('p'); loading.textContent = 'Carregando discografia…'; div.appendChild(loading);
  const albums = await fetchCatalog(`artists/${encodeURIComponent(artistId)}/albums`);
  loading.remove();
  if(!albums) return;
  const sections = { album:'Álbuns', ep:'EPs', single:'Singles', live:'Ao vivo', compilation:'Compilações', other:'Outros' };
  Object.entries(sections).forEach(([key, title]) => {
    const items = albums.items.filter(a => a.category === key);
    if(!items.length) return;
    const h3 = document.createElement('h3'); h3.textContent = title; div.appendChild(h3);
    const grid = document.createElement('div'); grid.className='grid';
    items.forEach(a => {
      const cd = document.createElement('div');
      cd.className='card';
      cd.innerHTML = `<img loading="lazy" src="${a.images[0]?.url || PLACEHOLDER}" alt="${esc(a.name)}"><p>${esc(a.name)}<br><small>${esc(a.release_date.slice(0,4))}</small></p>`;
      cd.onclick = ()=> openAlbum(a.id);
      grid.appendChild(cd);
    });
    div.appendChild(grid);
  });
  if(albums.truncated){
    const p = document.createElement('p');
    p.textContent = `Mostrando ${albums.items.length} de ${albums.total} lançamentos.`;
    div.appendChild(p);
  }
}

/* IDs antigos (Spotify) salvos no navegador: troca pelo MBID ao abrir. */
const MBID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
async function migrateAlbumId(oldId){
  const saved = [...getListenedAlbums(), ...getFavoriteAlbums()].filter(x => x.id === oldId);
  const name = saved.find(x => x.name)?.name;
  const artist = saved.find(x => x.artist)?.artist;
  if(!name) return null;
  let hit = null;
  if(artist) hit = (await fetchCatalog(`resolve-album?name=${encodeURIComponent(name)}&artist=${encodeURIComponent(artist)}`))?.album;
  if(!hit){
    // Sem artista salvo (favoritos antigos): leva à busca para o usuário escolher.
    document.getElementById('search-input').value = name;
    searchArtist(true);
    return null;
  }
  const update = list => list.map(x => x.id === oldId ? { ...x, id: hit.id, spotifyId: oldId } : x);
  saveListenedAlbums(update(getListenedAlbums()));
  saveFavoriteAlbums(update(getFavoriteAlbums()));
  return hit.id;
}

async function openAlbum(albumId, push=true, edition=''){
  if(!MBID.test(albumId)){
    albumId = await migrateAlbumId(albumId);
    if(!albumId) return;
  }
  const div = document.getElementById('album-details');
  showContainer(div);
  div.innerHTML = `<button onclick="goBack()">⬅ Voltar</button>`;
  const album = await fetchCatalog(`albums/${albumId}${edition ? `?edition=${encodeURIComponent(edition)}` : ''}`);
  if(!album) return;
  const top = document.createElement('div'); top.style.display='flex'; top.style.gap='20px';
  const img = document.createElement('img'); img.src = album.images[0]?.url || PLACEHOLDER; img.style.width='200px'; img.style.borderRadius='12px';
  const info = document.createElement('div');
  info.innerHTML = `<h2>${esc(album.name)}</h2><p>${esc(artistNames(album))}</p>
    <p><small>${esc([album.release_date, album.labels.join(', '), album.genres.join(', ')].filter(Boolean).join(' · '))}</small></p>`;
  if(album.cover_credit) info.innerHTML += `<p><a href="${esc(album.cover_credit.link)}" target="_blank" rel="noopener">Capa: Apple Music</a></p>`;
  if(album.editions.length > 1){
    const select = document.createElement('select');
    album.editions.forEach(e => {
      const label = [e.date.slice(0,4), e.country, e.disambiguation, `${e.tracks} faixas`].filter(Boolean).join(' · ');
      select.add(new Option(label, e.id, false, e.id === album.edition));
    });
    select.onchange = () => openAlbum(album.id, false, select.value);
    info.appendChild(select);
    if(album.editions_truncated) info.insertAdjacentHTML('beforeend', '<br><small>Há mais edições no MusicBrainz.</small>');
  }
  // botão escutado moderno
  const escBtn = document.createElement('div');
  escBtn.className = 'album-escutado-badge';
  const isEsc = isAlbumEscutado(album.id);
  escBtn.textContent = isEsc ? "✔ Escutado" : "+ Marcar como Escutado";
  if(isEsc) escBtn.classList.add('active');
  escBtn.onclick = (ev) => {
    ev.stopPropagation();
    toggleEscutado(album);
    const nowIs = isAlbumEscutado(album.id);
    escBtn.classList.toggle('active', nowIs);
    escBtn.textContent = nowIs ? "✔ Escutado" : "+ Marcar como Escutado";
    // atualiza lista de Meus Álbuns
    renderMyAlbums(currentSort);
  };
  info.appendChild(escBtn);
  top.appendChild(img);
  top.appendChild(info);
  div.appendChild(top);
  const albumTracks = album.tracks.items || [];
  if(albumTracks.length){
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px';
    [['▶ Tocar em ordem', false], ['🔀 Ordem aleatória', true]].forEach(([label, shuffle]) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = () => playQueue(albumTracks, shuffle);
      actions.appendChild(button);
    });
    info.appendChild(actions);
  }
  // faixas
  const tracksDiv = document.createElement('div');
  (album.tracks.items||[]).forEach((t,i)=>{
    const row = document.createElement('div');
    row.className='track-card';
    row.innerHTML = `<span>${esc(t.track_number)}. ${esc(t.name)}</span>
      <div style="display:flex;gap:8px;">
        <div class="tabs">
          <a href="https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(t.name)}" target="_blank">Ultimate Guitar</a>
          <a href="#" class="custom-tab">Tab personalizada</a>
        </div>
        <button onclick="this.previousElementSibling.style.display=this.previousElementSibling.style.display==='flex'?'none':'flex'">Ver Tabs</button>
        <button class="btn-play">▶ Play</button>
      </div>`;
    row.querySelector('.custom-tab').addEventListener('click', ev => {
      ev.preventDefault();
      navigateToTab(t.id, t.name, album.artists[0]?.name || '');
    });
    row.querySelector('.btn-play').addEventListener('click', ()=> playSingleTrack(t, i));
    tracksDiv.appendChild(row);
  });
  div.appendChild(tracksDiv);
  if(push) pushStateIfNeeded('album',{albumId}, `?album=${albumId}`);
  // (a troca de edição não cria entrada nova no histórico)
}

/* ---------------------------
   Favoritos (Meus Álbuns Favoritos)
   --------------------------- */
function getFavoriteAlbums(){ return JSON.parse(localStorage.getItem('favorite-albums') || '[]'); }
function saveFavoriteAlbums(arr){ localStorage.setItem('favorite-albums', JSON.stringify(arr)); }
function renderFavoriteAlbums(){
  const container = document.getElementById('favorite-albums');
  if(!container) return;
  container.innerHTML = '';
  const arr = getFavoriteAlbums();
  arr.forEach((a,i)=>{
    const div = document.createElement('div'); div.className='favorite-album';
    div.innerHTML = `<img src="${esc(a.image)}" alt="${esc(a.name)}"><button class="remove-album">✖</button>`;
    div.querySelector('.remove-album').onclick = (ev)=>{ ev.stopPropagation(); arr.splice(i,1); saveFavoriteAlbums(arr); renderFavoriteAlbums(); };
    // opcional: clicar na imagem abre album no spotify
    div.querySelector('img').onclick = ()=> openAlbum(a.id);
    container.appendChild(div);
  });
}

/* ---------------------------
   Adicionar favorito (modal)
   --------------------------- */
function openAlbumSearchModal(push=true){
  showContainer(document.getElementById('album-search-modal'));
  if(push) pushStateIfNeeded('album-search', {}, '?album-search');
}
async function albumSearch(){
  const q = document.getElementById('album-search-input').value.trim();
  if(!q) return;
  const data = await fetchCatalog(`search?q=${encodeURIComponent(q)}&types=albums&limit=12`);
  if(!data) return;
  const container = document.getElementById('album-search-results'); container.innerHTML = '';
  (data.albums.items||[]).forEach(a=>{
    const div = document.createElement('div'); div.className='card';
    div.innerHTML = `<img src="${a.images[0]?.url || PLACEHOLDER}" alt="${esc(a.name)}"><p>${esc(a.name)}<br><small>${esc(artistNames(a))}</small></p>`;
    div.onclick = ()=>{
      const favs = getFavoriteAlbums();
      // evita duplicados
      if(!favs.some(x=>x.id===a.id)) {
        favs.push({ id:a.id, name:a.name, image: a.images[0]?.url || '', artist: artistNames(a) });
        saveFavoriteAlbums(favs);
      }
      renderFavoriteAlbums();
      openProfilePage(true);
    };
    container.appendChild(div);
  });
}

/* ---------------------------
   "Escutado" (My Albums)
   --------------------------- */
function getListenedAlbums(){ return JSON.parse(localStorage.getItem('albums-escutados') || '[]'); } // array of {id,name,image,artist,release_date,added}
function saveListenedAlbums(arr){ localStorage.setItem('albums-escutados', JSON.stringify(arr)); }

function isAlbumEscutado(id){ return getListenedAlbums().some(x=>x.id===id); }

function toggleEscutado(albumObj){
  // albumObj: full Spotify album object OR minimal {id,name,image,artists,release_date}
  const list = getListenedAlbums();
  const idx = list.findIndex(x=>x.id === albumObj.id);
  if(idx >= 0){
    list.splice(idx,1);
  }else{
    list.push({
      id: albumObj.id,
      name: albumObj.name,
      image: albumObj.images?.[0]?.url || albumObj.image || '',
      artist: (albumObj.artists && albumObj.artists.map(a=>a.name).join(', ')) || albumObj.artist || '',
      release_date: albumObj.release_date || albumObj.release_date || '',
      added: Date.now()
    });
  }
  saveListenedAlbums(list);
}
let currentSort = 'added-recent';

function renderMyAlbums(sort = 'added-recent') {
  currentSort = sort || currentSort;
  const container = document.getElementById('my-albums-container');
  if (!container) return;
  container.innerHTML = '';

  const list = getListenedAlbums().slice(); // clone da lista

  if (list.length === 0) {
    container.innerHTML = '<p>Nenhum álbum marcado como escutado ainda.</p>';
    return;
  }

  if (currentSort === 'artist-grouped') {
    // Agrupa por artista
    const grouped = {};
    list.forEach(a => {
      const artist = a.artist || 'Desconhecido';
      if (!grouped[artist]) grouped[artist] = [];
      grouped[artist].push(a);
    });

    const artistsSorted = Object.keys(grouped).sort((a, b) => a.localeCompare(b));

    artistsSorted.forEach(artistName => {
      // Subtítulo do artista
      const subtitle = document.createElement('h3');
      subtitle.textContent = artistName;
      subtitle.style.marginTop = '20px';
      subtitle.style.marginBottom = '10px';
      container.appendChild(subtitle);

      // Wrapper em grid para os álbuns do artista
      const artistWrapper = document.createElement('div');
      artistWrapper.className = 'my-albums-grid';
      container.appendChild(artistWrapper);

      grouped[artistName].forEach(a => {
        const div = document.createElement('div');
        div.className = 'my-album card card-album';
        div.style.position = 'relative';
        div.innerHTML = `
          <img src="${esc(a.image)}" alt="${esc(a.name)}">
          <div class="album-meta">
            <div class="album-title"><strong>${esc(a.name)}</strong> (${esc(String(a.release_date || '').slice(0,4) || '?')})</div>
            <div class="album-artist">${esc(a.artist)}</div>
          </div>`;
        div.onclick = () => openAlbum(a.id);
        artistWrapper.appendChild(div);
      });
    });

    return;
  }

  // Sorts normais
  list.sort((a, b) => {
    switch (currentSort) {
      case 'artist-asc': return (a.artist || '').localeCompare(b.artist || '');
      case 'artist-desc': return (b.artist || '').localeCompare(a.artist || '');
      case 'name-asc': return (a.name || '').localeCompare(b.name || '');
      case 'name-desc': return (b.name || '').localeCompare(a.name || '');
      case 'added-recent': return (b.added || 0) - (a.added || 0);
      case 'added-old': return (a.added || 0) - (b.added || 0);
      case 'release-recent': return new Date(b.release_date || 0) - new Date(a.release_date || 0);
      case 'release-old': return new Date(a.release_date || 0) - new Date(b.release_date || 0);
      default: return 0;
    }
  });

  // Cria um wrapper grid para todos os albums
  const albumsWrapper = document.createElement('div');
  albumsWrapper.className = 'my-albums-grid';
  container.appendChild(albumsWrapper);

  list.forEach(a => {
    const div = document.createElement('div');
    div.className = 'my-album card card-album';
    div.style.position = 'relative';
    div.innerHTML = `
      <img src="${esc(a.image)}" alt="${esc(a.name)}">
      <div class="album-meta">
        <div class="album-title"><strong>${esc(a.name)}</strong> (${esc(String(a.release_date || '').slice(0,4) || '?')})</div>
        <div class="album-artist">${esc(a.artist)}</div>
      </div>`;
    div.onclick = () => openAlbum(a.id);
    albumsWrapper.appendChild(div);
  });
}

function openMyAlbumsPage(push=true){
  showContainer(document.getElementById('my-albums-page'));
  renderMyAlbums(currentSort);
  if(push) pushStateIfNeeded('my-albums', {}, '?my-albums');
}

/* ---------------------------
   Tab Editor (mínimo)
   --------------------------- */
// Reaproveita uma tab já salva da mesma música (ex.: salva com ID do Spotify).
function findSavedTabId(name, artist){
  const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  for(let i = 0; i < localStorage.length; i++){
    const key = localStorage.key(i);
    if(!key.startsWith('tab-meta-')) continue;
    try{
      const meta = JSON.parse(localStorage.getItem(key));
      const id = key.slice('tab-meta-'.length);
      if(same(meta.name, name) && same(meta.artist, artist) && localStorage.getItem(`tab-${id}`)) return id;
    }catch(e){ /* meta corrompida: ignora */ }
  }
  return null;
}

function navigateToTab(trackId, trackName, artistName) {
  if (!localStorage.getItem(`tab-${trackId}`)) trackId = findSavedTabId(trackName, artistName) || trackId;
  // Fallback para IDs inválidos
  if (!trackId || trackId === "undefined" || trackId === "null") {
    trackId = `${artistName}-${trackName}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  }
  
  // Redireciona para o editor
  const url = `/editor?track=${trackId}&name=${encodeURIComponent(trackName)}&artist=${encodeURIComponent(artistName)}`;
  window.location.href = url;
}

function openTabEditor(trackId,trackName,artistName){
  const c = document.getElementById('tab-editor-container');
  showContainer(c);
  document.getElementById('song-title').textContent = `${artistName||''} - ${trackName||'Tab'}`;
  const saved = localStorage.getItem(`tab-${trackId}`) || '';
  document.getElementById('tab-editor').value = saved;
  document.getElementById('save-btn').onclick = () => { localStorage.setItem(`tab-${trackId}`, document.getElementById('tab-editor').value); alert('Tab salva!'); };
  document.getElementById('close-tab-editor').onclick = () => goBack();
}

/* ---------------------------
   Player (simples)
   --------------------------- */
let queue = [], currentIndex = -1;
const floatingPlayer = document.getElementById('floating-player');
const playerThumb = document.getElementById('player-thumb');
const playerTitle = document.getElementById('player-track-title');
const playerContainer = document.getElementById('player-iframe-container');
// Player oficial do YouTube, com a mesma busca da Sync Station.
let ytReady = null, ytPlayer = null, ytPlayerReady = false, playRequest = 0, candidates = [];

function loadYouTubeApi(){
  if(ytReady) return ytReady;
  ytReady = new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = resolve;
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { ytReady = null; script.remove(); reject(new Error('Não foi possível carregar o player do YouTube.')); };
    document.head.appendChild(script);
  });
  return ytReady;
}

function playerStatus(text){
  let el = document.getElementById('player-status');
  if(!el){
    el = document.createElement('p'); el.id = 'player-status'; el.setAttribute('role','status');
    playerContainer.after(el);
  }
  el.textContent = text;
}

// Vídeo bloqueado fora do YouTube: tenta o próximo resultado.
function playNextCandidate(){
  const video = candidates.shift();
  if(!video) return skipTrack('Nenhum vídeo desta música pode ser tocado aqui.');
  playerStatus('');
  ytPlayer.loadVideoById(video.id);
}

function showVideo(){
  // Reaproveita o player entre faixas (o navegador permite continuar tocando em segundo plano).
  if(ytPlayer && ytPlayerReady) return playNextCandidate();
  closeVideo(true);
  const target = document.createElement('div');
  playerContainer.replaceChildren(target);
  const first = candidates.shift();
  ytPlayer = new YT.Player(target, {
    width: '100%', height: '200', videoId: first.id,
    playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
    events: {
      onReady: () => { ytPlayerReady = true; },
      onError: () => playNextCandidate(),
      onStateChange: e => { if(e.data === 0) playAt(currentIndex + 1); }, // 0 = terminou
    },
  });
}

// Vídeo escolhido pelo usuário para cada música (salvo no navegador).
let currentTrack = null;
const linkInput = document.getElementById('player-link');
const linkClear = document.getElementById('player-link-clear');
const choiceKey = track => `yt-choice-${track.id}`;

document.getElementById('player-link-save').onclick = () => {
  if(!currentTrack) return;
  const id = youtubeIdFromLink(linkInput.value.trim());
  if(!id) return playerStatus('Esse não parece um link de vídeo do YouTube.');
  localStorage.setItem(choiceKey(currentTrack), id);
  linkInput.value = '';
  playTrack(currentTrack);
};
linkInput.addEventListener('keydown', e => { if(e.key === 'Enter') document.getElementById('player-link-save').click(); });
linkClear.onclick = () => {
  localStorage.removeItem(choiceKey(currentTrack));
  playTrack(currentTrack);
};

async function findVideos(track){
  const saved = localStorage.getItem(choiceKey(track));
  if(saved) return [{ id: saved }];
  const query = `${track.artists?.[0]?.name || ''} ${track.name}`.trim().slice(0, 200);
  const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`);
  const data = await res.json();
  if(!res.ok) throw new Error(`${data.error || 'Não foi possível buscar o vídeo.'}. Você pode colar o link abaixo.`);
  return data.items.slice(0, 3);
}

// Fila do álbum. Cada vídeo só é procurado quando a faixa vai tocar, para poupar a cota.
const prevButton = document.getElementById('player-prev');
const nextButton = document.getElementById('player-next');

function playAt(index){
  if(index < 0 || index >= queue.length) return;
  currentIndex = index;
  playTrack(queue[index]);
}
function playQueue(tracks, shuffle){
  queue = [...tracks];
  if(shuffle){
    // Fisher-Yates
    for(let i = queue.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
  }
  playAt(0);
}
function playSingleTrack(track){
  queue = [track];
  playAt(0);
}
function skipTrack(message){
  playerStatus(message);
  const request = playRequest;
  if(currentIndex + 1 < queue.length) setTimeout(() => { if(request === playRequest) playAt(currentIndex + 1); }, 2000);
}
prevButton.onclick = () => playAt(currentIndex - 1);
nextButton.onclick = () => playAt(currentIndex + 1);

async function playTrack(track){
  const request = ++playRequest;
  floatingPlayer.style.display = 'flex';
  document.getElementById('player-queue').hidden = queue.length < 2;
  document.getElementById('player-position').textContent = `Faixa ${currentIndex + 1} de ${queue.length}`;
  prevButton.disabled = currentIndex === 0;
  nextButton.disabled = currentIndex === queue.length - 1;
  currentTrack = track;
  linkInput.value = '';
  linkClear.hidden = !localStorage.getItem(choiceKey(track));
  playerTitle.textContent = track.name;
  playerThumb.src = track.album?.images?.[0]?.url || PLACEHOLDER;
  candidates = [];
  if(ytPlayerReady) ytPlayer.stopVideo();
  else closeVideo();
  playerStatus('Procurando o vídeo…');
  try{
    const videos = await findVideos(track);
    await loadYouTubeApi();
    // O usuário já clicou em outra música ou fechou o player.
    if(request !== playRequest) return;
    candidates = videos;
    if(!candidates.length) return skipTrack('Nenhum vídeo encontrado.');
    playerStatus('');
    showVideo();
  }catch(e){
    if(request === playRequest) playerStatus(e.message);
  }
}
function closeVideo(keepCandidates){
  if(!keepCandidates) candidates = [];
  ytPlayer?.destroy?.();
  ytPlayer = null;
  ytPlayerReady = false;
  playerContainer.replaceChildren();
}
document.getElementById('player-close').onclick = ()=>{ playRequest++; floatingPlayer.style.display='none'; closeVideo(); };

/* ---------------------------
   Perfil & Avatar upload/drag-drop handling
   --------------------------- */
const defaultAvatar = 'https://i.pravatar.cc/80';

function updateHeaderAvatar(){
  const headerAvatar = document.getElementById('avatar');
  headerAvatar.src = localStorage.getItem('profile-avatar') || defaultAvatar;
}

function openProfilePage(push=true){
  const profilePage = document.getElementById('profile-page');
  showContainer(profilePage);
  document.getElementById('profile-name').textContent = localStorage.getItem('profile-username') || 'Nome do Usuário';
  document.getElementById('profile-avatar').src = localStorage.getItem('profile-avatar') || defaultAvatar;
  document.getElementById('profile-bio').textContent = localStorage.getItem('profile-bio') || 'Bio do usuário';
  renderFavoriteAlbums();
  if(push) pushStateIfNeeded('profile', {}, '?profile');
}

function openEditProfile(push=true){
  const edit = document.getElementById('edit-profile-page');
  showContainer(edit);
  document.getElementById('edit-username').value = localStorage.getItem('profile-username') || '';
  document.getElementById('edit-avatar').value = localStorage.getItem('profile-avatar') || '';
  document.getElementById('edit-bio').value = localStorage.getItem('profile-bio') || '';
  // preview
  const prev = document.getElementById('avatar-preview');
  if(prev) prev.src = localStorage.getItem('profile-avatar') || defaultAvatar;
  if(push) pushStateIfNeeded('edit-profile', {}, '?edit-profile');
}

document.addEventListener('click', (e) => {
  // delegação: abrir editar perfil se clicar no botão (em caso de binding perdido)
  if(e.target && e.target.id === 'edit-profile-btn') { openEditProfile(true); }
});

/* Avatar file handling (save base64 to localStorage) */
let _uploadedAvatarDataUrl = null;
function handleAvatarFile(file){
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    _uploadedAvatarDataUrl = reader.result; // dataURL
    const prev = document.getElementById('avatar-preview');
    if(prev) prev.src = _uploadedAvatarDataUrl;
    // limpa campo URL
    const urlInput = document.getElementById('edit-avatar');
    if(urlInput) urlInput.value = '';
  };
  reader.readAsDataURL(file);
}

function saveProfile(){
  const username = (document.getElementById('edit-username')?.value || '').trim() || 'Nome do Usuário';
  const avatarUrlInput = (document.getElementById('edit-avatar')?.value || '').trim();
  const bio = (document.getElementById('edit-bio')?.value || '').trim() || '';
  let avatarToSave = defaultAvatar;
  if(_uploadedAvatarDataUrl) avatarToSave = _uploadedAvatarDataUrl;
  else if(avatarUrlInput) avatarToSave = avatarUrlInput;
  localStorage.setItem('profile-username', username);
  localStorage.setItem('profile-avatar', avatarToSave);
  localStorage.setItem('profile-bio', bio);
  _uploadedAvatarDataUrl = null;
  updateHeaderAvatar();
  alert('Perfil salvo com sucesso!');
  openProfilePage(true);
}

/* ---------------------------
   Back / popstate handling
   --------------------------- */
function goBack(){ history.back(); }

window.addEventListener('popstate', (e) => {
  const s = e.state;
  if(!s || !s.page){ openHome(false); return; }
  switch(s.page){
    case 'home': openHome(false); break;
    case 'search': 
      // se tinha query, restaura
      if(s.q){ document.getElementById('search-input').value = s.q; searchArtist(false); } else openHome(false);
      break;
    case 'artist': openArtist(s.artistId, false); break;
    case 'album': openAlbum(s.albumId, false); break;
    case 'profile': openProfilePage(false); break;
    case 'edit-profile': openEditProfile(false); break;
    case 'my-albums': openMyAlbumsPage(false); break;
    case 'album-search': openAlbumSearchModal(false); break;
    default: openHome(false);
  }
});

/* ---------------------------
   Inicial route (ao carregar a página diretamente)
   --------------------------- */
function handleInitialRoute(){
  const params = new URLSearchParams(location.search);
  if(params.has('album')) { openAlbum(params.get('album'), false); return; }
  if(params.has('artist')){ openArtist(params.get('artist'), false); return; }
  if(params.has('search')){ document.getElementById('search-input').value = params.get('search'); searchArtist(false); return; }
  if(params.has('profile')){ openProfilePage(false); return; }
  if(params.has('edit-profile')){ openEditProfile(false); return; }
  if(params.has('my-albums')){ openMyAlbumsPage(false); return; }
  // default
  openHome(false);
}

/* ---------------------------
   Inicialização do Avatar no header
   --------------------------- */
function updateHeaderAvatar(){ const el = document.getElementById('avatar'); if(el) el.src = localStorage.getItem('profile-avatar') || defaultAvatar; }

/* ===========================
   Export pequenas funções para debug global (opcional)
   ========================= */
window.openProfilePage = openProfilePage;
window.openEditProfile = openEditProfile;
window.openAlbum = openAlbum;
window.openArtist = openArtist;
window.openMyAlbumsPage = openMyAlbumsPage;
window.openAlbumSearchModal = openAlbumSearchModal;
window.goBack = goBack;
window.saveProfile = saveProfile;