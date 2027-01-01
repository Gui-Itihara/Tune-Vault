let queue = [];
let currentIndex = -1;

const queueEl = document.getElementById('queue');
const btnAddVideo = document.getElementById('btnAddVideo');
const searchModal = document.getElementById('search-modal');
const closeSearch = document.getElementById('close-search');

const searchInput = document.getElementById('search');
const btnSearch = document.getElementById('btnSearch');
const results = document.getElementById('results');

const playBtn = document.getElementById('play');
const pauseBtn = document.getElementById('pause');
const nextBtn = document.getElementById('next');
const prevBtn = document.getElementById('prev');
const currentThumbnailEl = document.getElementById('current-thumbnail');
const currentTitleEl = document.getElementById('current-title');
const statusEl = document.getElementById('status');

// ================= Fila de vídeos =================
function updateQueue() {
  queueEl.innerHTML = '';
  try { localStorage.setItem('sync-station-queue', JSON.stringify(queue)); } catch (e) { /* armazenamento cheio ou bloqueado */ }
  queue.forEach((item, index) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <img alt=""/>
      <span class="title"></span>
      <div class="queue-controls">
          <button class="up">⬆</button>
          <button class="down">⬇</button>
          <button class="remove">✖</button>
      </div>
    `;

    // textContent/propriedades: título vindo de fora nunca é interpretado como HTML.
    li.querySelector('img').src = item.thumbnail;
    li.querySelector('.title').textContent = item.title;

    if (index === currentIndex) li.style.fontWeight = 'bold';

    li.addEventListener('dblclick', () => playVideo(index));

    li.querySelector('.up').addEventListener('click', () => {
      if (index > 0) {
        [queue[index - 1], queue[index]] = [queue[index], queue[index - 1]];
        if (currentIndex === index) currentIndex--;
        else if (currentIndex === index - 1) currentIndex++;
        updateQueue();
      }
    });

    li.querySelector('.down').addEventListener('click', () => {
      if (index < queue.length - 1) {
        [queue[index + 1], queue[index]] = [queue[index], queue[index + 1]];
        if (currentIndex === index) currentIndex++;
        else if (currentIndex === index + 1) currentIndex--;
        updateQueue();
      }
    });

    li.querySelector('.remove').addEventListener('click', () => {
      queue.splice(index, 1);
      if (currentIndex === index) {
        if (queue.length > 0) playVideo(Math.min(index, queue.length - 1));
        else { currentIndex = -1; player?.stopVideo(); updateCurrentVideoThumbnail(); }
      } else if (currentIndex > index) {
        currentIndex--;
      }
      updateQueue();
    });

    queueEl.appendChild(li);
  });
}

function updateCurrentVideoThumbnail() {
  if (currentIndex < 0) {
    currentThumbnailEl.removeAttribute('src');
    currentTitleEl.textContent = '';
    return;
  }
  const video = queue[currentIndex];
  currentThumbnailEl.src = video.thumbnail;
  currentTitleEl.textContent = video.title;
}

// ================= Reprodução (player oficial do YouTube) =================
let player = null;
let playerReady = false;
let pendingId = null;

window.onYouTubeIframeAPIReady = () => {
  player = new YT.Player('player', {
    width: '100%',
    height: '100%',
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: () => { playerReady = true; if (pendingId) loadVideo(pendingId); },
      onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED) playNext(); },
      onError: (e) => {
        statusEl.textContent = [101, 150].includes(e.data)
          ? 'O dono deste vídeo não permite tocá-lo fora do YouTube. Escolha outra versão.'
          : `Não foi possível tocar este vídeo (erro ${e.data}).`;
      },
    },
  });
};
const apiScript = document.createElement('script');
apiScript.src = 'https://www.youtube.com/iframe_api';
apiScript.onerror = () => { statusEl.textContent = 'Não foi possível carregar o player do YouTube.'; };
document.head.appendChild(apiScript);

function playVideo(index) {
  if (index < 0 || index >= queue.length) return;
  currentIndex = index;
  updateQueue();
  updateCurrentVideoThumbnail();
  loadVideo(queue[index].id);
}

function loadVideo(videoId) {
  statusEl.textContent = '';
  if (!playerReady) { pendingId = videoId; return; }
  pendingId = null;
  player.loadVideoById(videoId);
}

function playNext() {
  if (currentIndex + 1 < queue.length) playVideo(currentIndex + 1);
}

function playPrev() {
  if (currentIndex - 1 >= 0) playVideo(currentIndex - 1);
}

playBtn.addEventListener('click', () => {
  if (currentIndex === -1) playVideo(0);
  else if (playerReady) player.playVideo();
});
pauseBtn.addEventListener('click', () => { if (playerReady) player.pauseVideo(); });
nextBtn.addEventListener('click', playNext);
prevBtn.addEventListener('click', playPrev);

// ================= Modal =================
btnAddVideo.addEventListener('click', () => { searchModal.classList.add('show'); searchInput.focus(); });
closeSearch.addEventListener('click', () => searchModal.classList.remove('show'));

function addToQueue(video) {
  queue.push(video);
  updateQueue();
  searchModal.classList.remove('show');
  if (currentIndex === -1) playVideo(queue.length - 1);
}

// Link colado: não usa a busca. O título vem do oEmbed, que não gasta cota.
async function addLink(id) {
  searchInput.value = '';
  results.textContent = 'Adicionando…';
  let title = `Vídeo do YouTube (${id})`;
  try {
    const res = await fetch(`/api/youtube/title?id=${id}`);
    if (res.ok) title = (await res.json()).title;
  } catch (e) { /* sem título: adiciona mesmo assim */ }
  results.textContent = '';
  addToQueue({ id, title, thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` });
}

// ================= Busca (a chave fica no servidor) =================
async function search() {
  const query = searchInput.value.trim();
  if (!query) return;
  const linkId = youtubeIdFromLink(query);
  if (linkId) return addLink(linkId);
  results.textContent = 'Pesquisando…';
  try {
    const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    results.textContent = data.items.length ? '' : 'Nenhum resultado encontrado.';
    data.items.forEach(video => {
      const li = document.createElement('li');
      const img = document.createElement('img');
      img.src = video.thumbnail;
      const title = document.createElement('span');
      title.textContent = video.title;
      const add = document.createElement('button');
      add.textContent = 'Add';
      add.addEventListener('click', () => addToQueue(video));
      li.append(img, title, add);
      results.appendChild(li);
    });
  } catch (err) {
    results.textContent = err.message || 'Erro ao buscar vídeos.';
  }
}
btnSearch.addEventListener('click', search);
searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') search(); });

// Restaura a fila salva (sem tocar sozinha).
try {
  queue = JSON.parse(localStorage.getItem('sync-station-queue') || '[]');
  updateQueue();
} catch (e) { queue = []; }
