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
const playerEl = document.getElementById('player');

const YOUTUBE_API_KEY = 'AIzaSyBtUGi-DvCTxwkwnwESrsR-hXQoxcKEkx0';

// ✅ Agora só há 1 instância real de fallback
const invidiousInstances = [
  "https://inv.nadeko.net"
];
let currentInstanceIndex = 0;
let useLocalProxy = true; // ✅ Força uso do proxy local, já que ele existe

// ================= Fila de vídeos =================
function updateQueue() {
  queueEl.innerHTML = '';
  queue.forEach((item, index) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <img src="${item.thumbnail}"/> 
      <span class="title">${item.title}</span>
      <div class="queue-controls">
          <button class="up">⬆</button>
          <button class="down">⬇</button>
          <button class="remove">✖</button>
      </div>
    `;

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
        else currentIndex = -1;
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
    currentThumbnailEl.src = '';
    currentTitleEl.textContent = '';
    return;
  }
  const video = queue[currentIndex];
  currentThumbnailEl.src = video.thumbnail;
  currentTitleEl.textContent = video.title;
}

// ================= Reprodução =================
function playVideo(index) {
  if (index < 0 || index >= queue.length) return;
  currentIndex = index;
  updateQueue();
  updateCurrentVideoThumbnail();

  const video = queue[index];
  loadVideo(video.id);
}

// ✅ Simplificado: sempre tenta proxy local, e se falhar, usa o nadeko.net direto
async function loadVideo(videoId) {
  const iframe = document.getElementById('player');

  try {
    // tenta via servidor local primeiro
    iframe.src = `/invidious/embed/${videoId}?autoplay=1`;
    console.log("🎯 Vídeo via proxy local.");
  } catch (e) {
    console.warn("⚠️ Proxy falhou, tentando instância direta...");
    iframe.src = `${invidiousInstances[0]}/embed/${videoId}?autoplay=1`;
  }
}

function playNext() {
  if (currentIndex + 1 < queue.length) playVideo(currentIndex + 1);
}

function playPrev() {
  if (currentIndex - 1 >= 0) playVideo(currentIndex - 1);
}

playBtn.addEventListener('click', () => {
  const iframe = document.getElementById('player');
  iframe.src += '&autoplay=1';
});

pauseBtn.addEventListener('click', () => {
  const iframe = document.getElementById('player');
  iframe.src = iframe.src.replace('&autoplay=1', '');
});

nextBtn.addEventListener('click', playNext);
prevBtn.addEventListener('click', playPrev);

// ================= Modal =================
btnAddVideo.addEventListener('click', () => searchModal.classList.add('show'));
closeSearch.addEventListener('click', () => searchModal.classList.remove('show'));

// ================= Busca =================
btnSearch.addEventListener('click', async () => {
  const query = searchInput.value.trim();
  if (!query) return;

  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&q=${encodeURIComponent(query)}&key=${YOUTUBE_API_KEY}`
    );
    const data = await res.json();

    if (!data.items || data.items.length === 0) {
      alert('Nenhum resultado encontrado ou limite da API atingido.');
      return;
    }

    results.innerHTML = '';
    data.items.forEach(item => {
      const li = document.createElement('li');
      const thumbnail = item.snippet.thumbnails.medium.url;
      const title = item.snippet.title;
      const videoId = item.id.videoId;

      li.innerHTML = `<img src="${thumbnail}"/> ${title} <button>Add</button>`;
      li.querySelector('button').addEventListener('click', () => {
        queue.push({ id: videoId, title, thumbnail });
        updateQueue();
        searchModal.classList.remove('show');
        if (currentIndex === -1) playVideo(0);
      });

      results.appendChild(li);
    });

  } catch (err) {
    alert('Erro ao buscar vídeos: ' + err.message);
  }
});
