'use strict';
/* ===== CONFIG: ganti alamat ini dengan alamat Worker Cloudflare kamu ===== */
const WORKER = 'https://clipperku.absenvijaya.workers.dev';
/* Tools Video: ambil frame dari video, semuanya di perangkat (tanpa server). */
let FPS = 30;            // diganti otomatis sesuai video
const EPS = 0.01;        // jarak dari ujung video supaya yang terambil memang frame paling akhir
const $ = id => document.getElementById(id);
const el = {};
['drop','privasi','panelVideo','v','btnReset','btnPlay','btnFull','waktu','rng','btnMundur','btnMaju','btnPilih','btnAmbil','err','hasil','hasilKosong','img','dim','posisi','btnSimpan','ios','berkas','toast','btnMenu','menu','btnPasang','infoPasang'].forEach(i => el[i] = $(i));

let durasi = 0, tCari = 0, urlVideo = '', urlHasil = '', namaDasar = 'video', namaFile = 'frame.png', tToast = 0, tReset = 0, sudahSimpan = true, promptPasang = null;
const akhir = () => tCari >= durasi - EPS - 1e-6;

/* ---------- bantu ---------- */
/* getar seperti CapCut: Android bergetar; iPhone/iPad (tidak bisa bergetar) dapat bunyi tik kecil */
let aCtx = null;
const audioCtx = () => aCtx || (aCtx = new (window.AudioContext || window.webkitAudioContext)());
function getar(ms = 10, elKedip) {
  if (navigator.vibrate) navigator.vibrate(ms);
  else try { const c = audioCtx(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 1800; g.gain.setValueAtTime(0.05, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.03); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.035); } catch (e) {}
  if (elKedip) { elKedip.classList.remove('kedip'); void elKedip.offsetWidth; elKedip.classList.add('kedip'); }
}
const fmt = t => { t = Math.max(0, t); const m = Math.floor(t / 60); return m + ':' + (t - m * 60).toFixed(1).padStart(4, '0'); };
const frameSiap = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
function pesan(teks) { clearTimeout(tToast); el.toast.textContent = teks; el.toast.hidden = false; tToast = setTimeout(() => el.toast.hidden = true, 3200); }
function galat(teks) { el.err.textContent = teks; el.err.hidden = !teks; }
function sibuk(btn, on, teks) {
  const s = btn.querySelector('span');
  if (on) { btn._t = s.textContent; s.textContent = teks; btn.classList.add('busy'); btn.disabled = true; }
  else { s.textContent = btn._t || s.textContent; btn.classList.remove('busy'); btn.disabled = false; }
}
function ikon(btn, id) { btn.querySelector('use').setAttribute('href', '#' + id); }

/* ---------- tampilan ---------- */
function segarkan() {
  const v = el.v, akh = akhir();
  const nilai = akh ? 1000 : Math.min(999, Math.round(tCari / durasi * 1000));
  el.rng.value = nilai;
  el.rng.style.setProperty('--p', (nilai / 10) + '%');
  el.waktu.textContent = fmt(tCari) + ' / ' + fmt(durasi);
  if (!el.btnAmbil.classList.contains('busy')) el.btnAmbil.querySelector('span').textContent = akh ? 'Ambil frame terakhir' : 'Ambil frame ini';
  const main = !v.paused;
  el.btnPlay.classList.toggle('main', main);
  ikon(el.btnPlay, main ? 'i-pause' : 'i-play');
  el.btnPlay.setAttribute('aria-label', main ? 'Jeda' : 'Putar');
}

/* ---------- pindah posisi video ---------- */
function cari(t) {
  const v = el.v;
  t = Math.min(Math.max(0, t), Math.max(0, durasi - EPS));
  tCari = t;
  return new Promise((ok, gagal) => {
    if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2 && !v.seeking) return ok();
    let timer;
    const bersih = () => { clearTimeout(timer); v.removeEventListener('seeked', b); v.removeEventListener('error', e); };
    const b = () => { bersih(); ok(); }, e = () => { bersih(); gagal(new Error('cari')); };
    v.addEventListener('seeked', b); v.addEventListener('error', e);
    timer = setTimeout(() => { bersih(); gagal(new Error('lama')); }, 10000);
    v.currentTime = t;
  });
}

/* ---------- buka video ---------- */
async function bukaVideo(file) {
  galat('');
  if (!file) return;
  const ok = /^video\//.test(file.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name);
  if (!ok) return galat('Itu bukan file video. Pilih video MP4, MOV, atau WebM.');
  sibuk(el.btnPilih, true, 'Membuka video...');
  try {
    el.v.pause();
    if (urlVideo) URL.revokeObjectURL(urlVideo);
    urlVideo = URL.createObjectURL(file);
    el.v.src = urlVideo;
    await new Promise((ok, gagal) => {
      const t = setTimeout(() => gagal(new Error('lama')), 20000);
      el.v.onloadedmetadata = () => { clearTimeout(t); ok(); };
      el.v.onerror = () => { clearTimeout(t); gagal(new Error('rusak')); };
    });
    el.v.onloadedmetadata = el.v.onerror = null;
    if (!isFinite(el.v.duration) || el.v.duration <= 0 || !el.v.videoWidth) throw new Error('kosong');
    durasi = el.v.duration;
    namaDasar = file.name.replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '_').slice(0, 40) || 'video';
    FPS = await ukurFps();
    await cari(durasi);          // tampilkan frame paling akhir lebih dulu
    el.drop.hidden = el.privasi.hidden = true;
    el.panelVideo.hidden = false;
    el.btnAmbil.disabled = false;
    el.btnReset.hidden = false;
    kosongkanHasil();
    segarkan();
  } catch (e) {
    el.v.onloadedmetadata = el.v.onerror = null;
    galat('Video ini tidak bisa dibuka. Coba video MP4 hasil unduhan dari Flow.');
    ulang(false);
  } finally {
    sibuk(el.btnPilih, false);
    el.berkas.value = '';
  }
}

function kosongkanHasil() {
  if (urlHasil) URL.revokeObjectURL(urlHasil);
  urlHasil = ''; el.img.removeAttribute('src');
  el.hasil.hidden = true; el.hasilKosong.hidden = false;
}

function ulang(bersih = true) {
  el.v.pause(); el.v.removeAttribute('src'); el.v.load();
  if (urlVideo) URL.revokeObjectURL(urlVideo);
  urlVideo = ''; durasi = tCari = 0;
  kosongkanHasil();
  el.panelVideo.hidden = true; el.drop.hidden = el.privasi.hidden = false;
  el.btnAmbil.disabled = true; el.btnAmbil.querySelector('span').textContent = 'Ambil frame terakhir';
  el.btnReset.hidden = true; batalReset();
  if (bersih) galat('');
}

/* ---------- ambil frame ---------- */
async function ambil() {
  galat('');
  sibuk(el.btnAmbil, true, 'Mengambil frame...');
  el.btnReset.disabled = true;
  try {
    el.v.pause();
    const akh = akhir(), t = tCari;
    await cari(t);
    await frameSiap();
    const w = el.v.videoWidth, h = el.v.videoHeight;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(el.v, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    if (!blob) throw new Error('png');
    if (urlHasil) URL.revokeObjectURL(urlHasil);
    urlHasil = URL.createObjectURL(blob);
    el.img.src = urlHasil;
    el.dim.textContent = w + ' x ' + h + ' px';
    el.posisi.textContent = akh ? 'Frame paling akhir video' : 'Detik ke-' + t.toFixed(2).replace('.', ',');
    namaFile = namaDasar + (akh ? '_frame_akhir' : '_frame_' + t.toFixed(2).replace('.', '_')) + '.png';
    sudahSimpan = false;
    el.hasil.hidden = false; el.hasilKosong.hidden = true;
    el.hasil.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) {
    galat('Frame gagal diambil. Coba sekali lagi, atau geser sedikit ke frame sebelumnya.');
  } finally {
    sibuk(el.btnAmbil, false);
    el.btnReset.disabled = false;
    segarkan();
  }
}

function simpan() {
  if (!urlHasil) return;
  const a = document.createElement('a');
  a.href = urlHasil; a.download = namaFile;
  document.body.appendChild(a); a.click(); a.remove();
  sudahSimpan = true;
  pesan('Gambar dikirim ke unduhan: ' + namaFile);
}

/* ---------- reset: kalau ada frame yang belum disimpan, minta tekan sekali lagi ---------- */
const labelReset = t => el.btnReset.querySelector('span').textContent = t;
function batalReset() { clearTimeout(tReset); tReset = 0; labelReset('Reset, pilih video lain'); }
function reset() {
  if (urlHasil && !sudahSimpan && !tReset) {
    labelReset('Frame belum disimpan. Tekan lagi untuk reset');
    tReset = setTimeout(batalReset, 4000);
    return;
  }
  batalReset(); ulang();
  pesan('Sudah direset. Silakan pilih video baru.');
}

/* ---------- pemutar ---------- */
function putar() {
  const v = el.v;
  if (v.paused) {
    if (akhir()) v.currentTime = 0;
    v.play().catch(() => galat('Video tidak bisa diputar di sini, tapi frame tetap bisa diambil.'));
  } else v.pause();
}
/* ukur fps asli video (Chrome/Android punya requestVideoFrameCallback) */
async function ukurFps() {
  const v = el.v; if (!v.requestVideoFrameCallback) return 30;
  const t = []; let id;
  const cb = (now, m) => { t.push(m.mediaTime); if (t.length < 8) id = v.requestVideoFrameCallback(cb); };
  try { v.currentTime = 0; id = v.requestVideoFrameCallback(cb); await v.play(); await new Promise(r => setTimeout(r, 600)); } catch (e) {}
  v.pause(); if (id) v.cancelVideoFrameCallback(id);
  const d = t.slice(1).map((x, i) => x - t[i]).filter(x => x > 0.005 && x < 0.2).sort((a, b) => a - b);
  const f = d.length ? Math.round(1 / d[d.length >> 1]) : 30; return f >= 10 && f <= 120 ? f : 30;
}
let sedangGeser = false;
async function geserFrame(arah) {
  if (sedangGeser || !durasi) return; sedangGeser = true; el.v.pause();
  try {
    const awal = el.v.currentTime; await cari(awal + arah / FPS);
    if (Math.abs(el.v.currentTime - awal) < 0.5 / FPS) await cari(awal + arah * 1.5 / FPS);  // kalau mendarat di frame yang sama
    tCari = Math.min(el.v.currentTime, durasi); getar(8); segarkan();
  } catch (e) {} finally { sedangGeser = false; }
}
/* tahan tombol = jalan terus */
function tahan(btn, fn) {
  let t1 = 0, t2 = 0; const stop = () => { clearTimeout(t1); clearInterval(t2); };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); fn(); t1 = setTimeout(() => t2 = setInterval(fn, 110), 380); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => btn.addEventListener(n, stop));
  btn.addEventListener('click', e => { if (e.detail === 0) fn(); });   // keyboard
}

/* ---------- pasang kejadian ---------- */
el.btnPilih.onclick = () => el.berkas.click();
el.berkas.onchange = () => bukaVideo(el.berkas.files[0]);
el.btnReset.onclick = reset;
el.btnAmbil.onclick = ambil;
el.btnSimpan.onclick = simpan;
el.btnPlay.onclick = el.v.onclick = putar;
tahan(el.btnMundur, () => geserFrame(-1));
tahan(el.btnMaju, () => geserFrame(1));
el.btnFull.onclick = () => { const v = el.v; (v.requestFullscreen || v.webkitEnterFullscreen || (() => {})).call(v); };
el.rng.oninput = () => {
  el.v.pause();
  const n = +el.rng.value;
  cari(n >= 1000 ? durasi : n / 1000 * durasi).then(segarkan).catch(() => {});
  el.rng.style.setProperty('--p', (n / 10) + '%');
  el.waktu.textContent = fmt(tCari) + ' / ' + fmt(durasi);
};
el.v.onplay = el.v.onpause = segarkan;
el.v.ontimeupdate = () => { if (!el.v.paused) { tCari = el.v.currentTime; segarkan(); } };
el.v.onended = () => { tCari = durasi; segarkan(); };

/* tarik file ke kotak (laptop) */
['dragenter', 'dragover'].forEach(n => el.drop.addEventListener(n, e => { e.preventDefault(); el.drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(n => el.drop.addEventListener(n, e => { e.preventDefault(); el.drop.classList.remove('over'); }));
el.drop.addEventListener('drop', e => bukaVideo(e.dataTransfer.files[0]));
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => e.preventDefault());

/* ---------- menu dan pasang aplikasi ---------- */
const tutupMenu = () => { el.menu.hidden = true; el.btnMenu.setAttribute('aria-expanded', 'false'); };
el.btnMenu.onclick = e => { e.stopPropagation(); const buka = el.menu.hidden; el.menu.hidden = !buka; el.btnMenu.setAttribute('aria-expanded', String(buka)); };
document.addEventListener('click', e => { if (!el.menu.contains(e.target)) tutupMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') tutupMenu(); });

const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const terpasang = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
el.ios.hidden = !iOS;
if (terpasang) el.infoPasang.textContent = 'Aplikasi sudah terpasang di perangkat ini.';
else if (iOS) el.infoPasang.textContent = 'Buka lewat Safari, tekan tombol Bagikan, lalu pilih Tambah ke Layar Utama.';
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); promptPasang = e;
  el.btnPasang.hidden = false;
  el.infoPasang.textContent = 'Pasang supaya terbuka seperti aplikasi biasa.';
});
el.btnPasang.onclick = async () => {
  if (!promptPasang) return;
  sibuk(el.btnPasang, true, 'Memasang...');
  try { promptPasang.prompt(); await promptPasang.userChoice; } catch (e) {}
  promptPasang = null; el.btnPasang.hidden = true; sibuk(el.btnPasang, false); tutupMenu();
};
window.addEventListener('appinstalled', () => { el.btnPasang.hidden = true; el.infoPasang.textContent = 'Aplikasi sudah terpasang di perangkat ini.'; });

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

/* =====================================================================
   CLIPPERKU: tempel link YouTube, tandai bagian, kasih efek, jadi MP4 9:16.
   ===================================================================== */
const FF = 'https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/umd/', FU = 'https://unpkg.com/@ffmpeg/util@0.12.1/dist/umd/index.js', FC = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/';
let W = 720, H = 1280, EW = 720, EH = 1280;   // W/H: ukuran hasil Clipper (ikut sumber), EW/EH: ukuran proyek Edit Video (ikut video pertama)
const POTONG = 8 * 1024 * 1024, MAKS = 250 * 1024 * 1024;
const EFEK = { none: 'Tanpa efek', freeze: 'Freeze + Zoom', ulang: 'Ulang 3x', lambat: 'Lambat', putus: 'Potong mendadak' };
const SUARA = { dum: 'Dum dum dum', jangkrik: 'Jangkrik', bruh: 'Bruh', diam: 'Tanpa suara' };
const c = {}; ['btnReset','garis','garisTot','dlg','dlgTeks','dlgBatal','dlgYa','btnTempel','btnMundurYT','btnMajuYT','pinBox','pin','btnPin','clipIsi','link','btnTampil','kuota','panelClip','yt','jam','btnMulai','btnSelesai','tanda','jml','daftar','modePisah','modeGabung','btnProses','status','statusTeks','pita','errClip','hasilClip','btnGantiPin'].forEach(i => c[i] = $(i));
let pin = '', player = null, vid = '', bag = [], mulai = null, gabung = true, ff = null, hasilUrl = [], sibukProses = false;
try { pin = localStorage.getItem('ck_pin') || ''; } catch (e) {}

const galatC = t => { c.errClip.textContent = t; c.errClip.hidden = !t; };
let tLama = 0;
function status(t, p) {
  c.status.hidden = !t; c.statusTeks.textContent = t || '';
  if (p != null) c.pita.style.width = Math.round(p * 100) + '%';
  clearTimeout(tLama); if (t) tLama = setTimeout(() => c.statusTeks.textContent = t + ' Masih diproses, mohon tunggu sebentar.', 8000);
}
const fmt1 = t => { const m = Math.floor(t / 60); return m + ':' + (t - m * 60).toFixed(1).padStart(4, '0'); };
const esc = s => String(s).replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k]));

/* ---------- pindah layar: beranda / clipper / edit / frame ---------- */
const V = { home: $('vHome'), clip: $('vClip'), edit: $('vEdit'), frame: $('vFrame') }, JUDUL = { clip: 'Clipper Manual', auto: 'Clipper Otomatis', edit: 'Edit Video', frame: 'Ambil Frame' };
let clipAI = false;
function bukaLayar(k) {
  const v = k === 'auto' ? 'clip' : k;   // Clipper Manual & Otomatis memakai layar yang sama, beda alat yang tampil
  Object.entries(V).forEach(([n, e]) => e.hidden = n !== v);
  if (v === 'clip') { clipAI = k === 'auto'; $('aiBox').hidden = !clipAI; $('manualBox').hidden = clipAI; $('garisKet').textContent = clipAI ? 'Ungu = saran AI · Oranye = pilihanmu' : 'Oranye = sudah dipakai'; }
  $('btnKembali').hidden = k === 'home'; $('logo').style.display = k === 'home' ? '' : 'none';
  $('judul').innerHTML = k === 'home' ? 'Clipper<span class="aksen">Ku</span>' : JUDUL[k];
  if (k !== 'clip' && player && player.pauseVideo) player.pauseVideo();
  if (k !== 'edit') try { jeda(); } catch (er) {}
  window.scrollTo(0, 0);
}
document.querySelectorAll('[data-ke]').forEach(b => b.onclick = () => bukaLayar(b.dataset.ke));
$('btnKembali').onclick = () => bukaLayar('home');

/* ---------- Mulai baru (ikon putar): selalu tanya dulu ---------- */
c.btnReset.onclick = () => {
  if (sibukProses) return pesan('Tunggu proses selesai dulu.');
  c.dlgTeks.textContent = hasilBlob.length && !hasilAman ? hasilBlob.length + ' hasil belum diunduh atau dikirim ke Edit Video. Kalau dibersihkan, hasil ini hilang.' : 'Bersihkan link dan bagian yang ditandai?';
  c.dlg.hidden = false; c.dlgBatal.focus();
};
c.dlgBatal.onclick = () => c.dlg.hidden = true;
c.dlg.onclick = ev => { if (ev.target === c.dlg) c.dlg.hidden = true; };
c.dlgYa.onclick = () => {
  c.dlg.hidden = true; bag = []; kartuAI = []; aiTulis(''); mulai = null; vid = ''; c.link.value = ''; galatC('');
  if (player && player.stopVideo) player.stopVideo();
  c.panelClip.hidden = true; c.status.hidden = true; c.status.classList.remove('gagal');
  hasilUrl.forEach(URL.revokeObjectURL); hasilUrl = []; hasilBlob = []; hasilAman = true; c.hasilClip.innerHTML = '';
  c.tanda.classList.remove('errtanda'); c.tanda.textContent = 'Putar videonya, lalu tekan Mulai di sini dan Selesai di sini.';
  gambarDaftar(); getar(GETAR.mulai); c.link.focus(); pesan('Clipper sudah bersih. Tempel link baru.');
};

/* ---------- server (Worker) ---------- */
async function api(path, body) {
  const r = await fetch(WORKER + path, { method: body ? 'POST' : 'GET', headers: { 'X-PIN': pin, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({ ok: false, pesan: 'Server tidak menjawab dengan benar.' }));
  if (r.status === 401 && /PIN salah/.test(d.pesan || '')) { simpanPin(''); tampilPin(); }
  if (!d.ok) throw new Error(d.pesan || 'Gagal menghubungi server.');
  return d.data;
}
const tulisKuota = s => c.kuota.textContent = 'Sisa jatah: ' + s.hari + ' hari ini, ' + s.bulan + ' bulan ini';
function simpanPin(p) { pin = p; try { p ? localStorage.setItem('ck_pin', p) : localStorage.removeItem('ck_pin'); } catch (e) {} }
function tampilPin() { c.pinBox.hidden = false; c.clipIsi.hidden = true; c.pin.value = ''; }
c.btnPin.onclick = async () => {
  const p = c.pin.value.trim(); galatC('');
  if (p.length < 4) return galatC('PIN terlalu pendek.');
  sibuk(c.btnPin, true, 'Mengecek PIN...'); pin = p;
  try { tulisKuota(await api('/cek')); simpanPin(p); c.pinBox.hidden = true; c.clipIsi.hidden = false; }
  catch (e) { pin = ''; galatC(e.message === 'Failed to fetch' ? 'Tidak bisa terhubung ke server. Cek internet atau alamat Worker.' : e.message); }
  finally { sibuk(c.btnPin, false); }
};
c.pin.onkeydown = e => { if (e.key === 'Enter') c.btnPin.click(); };
c.btnGantiPin.onclick = () => { simpanPin(''); tutupMenu(); bukaLayar('clip'); tampilPin(); };

/* ---------- pemutar YouTube ---------- */
const idDari = s => { const m = String(s).trim().match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/) || String(s).trim().match(/^([\w-]{11})$/); return m ? m[1] : ''; };
let ytSiap;
const muatYT = () => ytSiap || (ytSiap = new Promise((ok, no) => {
  window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = no; document.head.appendChild(s);
}));
c.btnTampil.onclick = async () => {
  galatC(''); const id = idDari(c.link.value);
  if (!id) return galatC('Link YouTube tidak dikenali. Contoh: youtube.com/shorts/xxxx');
  sibuk(c.btnTampil, true, 'Membuka...');
  try {
    await muatYT(); vid = id; bag = []; kartuAI = []; aiTulis(''); mulai = null; gambarDaftar();
    c.panelClip.hidden = false;
    c.yt.parentNode.classList.toggle('tegak', /shorts\//.test(c.link.value));
    ucapan = null; $('aiLangkah').hidden = true;
    $('rasioInfo').textContent = 'Rasio: ' + (/shorts\//.test(c.link.value) ? '9:16 tegak' : '16:9 mendatar (dicek lagi saat diunduh)') + ' · hasil ikut sumber, gambar penuh';
    if (player && player.loadVideoById) player.loadVideoById(id);
    else { if (player && player.destroy) try { player.destroy(); } catch (x) {}   // pemutar lama belum siap: buat ulang
      if (!$('yt')) { const d = document.createElement('div'); d.id = 'yt'; c.yt.parentNode.appendChild(d); } c.yt = $('yt');
      player = new YT.Player('yt', { videoId: id, playerVars: { playsinline: 1, rel: 0, modestbranding: 1 } }); }
  } catch (e) { galatC('Pemutar YouTube gagal dimuat. Cek internet lalu coba lagi. [' + String(e && e.message || e).slice(0, 60) + ']'); }
  finally { sibuk(c.btnTampil, false); }
};
/* tombol Tempel: baca link yang disalin lalu langsung tampilkan */
c.btnTempel.onclick = async () => {
  galatC('');
  try { const t = await navigator.clipboard.readText(); if (!idDari(t)) return galatC('Yang tersalin bukan link YouTube. Salin link dari YouTube dulu.'); c.link.value = t.trim(); c.btnTampil.click(); }
  catch (er) { c.link.focus(); galatC('Izin membaca salinan ditolak. Tekan lama kolom link lalu pilih Tempel.'); }
};
c.link.addEventListener('paste', () => setTimeout(() => { if (idDari(c.link.value)) c.btnTampil.click(); }, 50));
/* dibagikan dari aplikasi YouTube (Android, aplikasi terpasang): dijalankan setelah semua kode siap */
setTimeout(() => {
  const q = new URLSearchParams(location.search), teks = [q.get('url'), q.get('text'), q.get('title')].filter(Boolean).join(' ');
  if (!teks) return;
  history.replaceState(null, '', location.pathname);
  const m = teks.match(/https?:\/\/\S+/g) || [], link = m.find(x => idDari(x)) || (idDari(teks) ? teks : '');
  if (!link) return;
  bukaLayar('clip'); c.link.value = link;
  if (pin) c.btnTampil.click(); else galatC('Masukkan PIN dulu, lalu tekan Tampilkan.');
}, 0);
setInterval(() => { if (player && player.getCurrentTime && !c.panelClip.hidden) c.jam.textContent = fmt1(player.getCurrentTime() || 0) + (mulai != null ? '  (mulai ' + fmt1(mulai) + ')' : ''); }, 200);
const kini = () => (player && player.getCurrentTime ? +player.getCurrentTime().toFixed(2) : 0);
const geserYT = d => { if (!player || !player.seekTo) return; player.pauseVideo(); player.seekTo(Math.max(0, kini() + d), true); getar(8); };
tahan(c.btnMundurYT, () => geserYT(-0.1)); tahan(c.btnMajuYT, () => geserYT(0.1));
/* getar: Mulai 1x, Selesai 2x, salah getar panjang (ditambah kedip tombol) */
const GETAR = { mulai: 70, selesai: [60, 90, 60], salah: 350 };
const bagDi = t => bag.findIndex(b => t >= b.s - 0.05 && t < b.e - 0.05);
c.btnMulai.onclick = () => {
  const t = kini(), i = bagDi(t); c.tanda.classList.remove('errtanda');
  if (i >= 0) { getar(GETAR.salah, c.btnMulai); return pesanTanda('Detik ' + fmt1(t) + ' sudah dipakai di bagian ' + (i + 1) + '. Geser ke detik yang belum oranye.'); }
  mulai = t; getar(GETAR.mulai, c.btnMulai); c.tanda.textContent = 'Mulai di ' + fmt1(mulai) + '. Sekarang tekan Selesai di sini.'; gambarGaris();
};
/* garis waktu: bagian yang sudah dipakai diwarnai oranye + nomor */
function gambarGaris() {
  const d = player && player.getDuration ? player.getDuration() : 0; c.garisTot.textContent = fmt1(d || 0).replace(/\.\d$/, '');
  if (!d) { c.garis.innerHTML = ''; return; }
  const pct = x => Math.max(0, Math.min(100, x / d * 100)).toFixed(2) + '%';
  c.garis.innerHTML = bag.map((b, i) => '<i class="seg' + (b.ai ? ' ai' : '') + '" data-l="' + pct(b.s) + '" data-w="' + pct(b.e - b.s) + '">' + (i + 1) + '</i>').join('') +
    (mulai != null ? '<i class="seg baru" data-l="' + pct(mulai) + '" data-w="0.8%"></i>' : '') + '<i class="kepala" id="kepala"></i>';
  c.garis.querySelectorAll('[data-l]').forEach(x => { x.style.left = x.dataset.l; x.style.width = x.dataset.w; });   // lewat CSSOM (aman untuk CSP)
}
setInterval(() => { const k = $('kepala'), d = player && player.getDuration ? player.getDuration() : 0; if (k && d) k.style.left = Math.min(100, kini() / d * 100) + '%'; }, 250);
/* pesan tandai tampil di dekat tombol (bukan di atas layar) supaya kelihatan */
const pesanTanda = t => { c.tanda.textContent = t; c.tanda.classList.add('errtanda'); getar(350, c.tanda); return false; };
c.btnSelesai.onclick = () => {
  let s = kini(); c.tanda.classList.remove('errtanda');
  const dur = player && player.getDuration ? player.getDuration() : 0;
  // video Shorts otomatis mengulang dari awal saat habis: kalau posisi kembali ke awal atau sudah selesai, pakai akhir video
  if (dur && (s <= mulai || (player.getPlayerState && player.getPlayerState() === 0) || dur - s < 0.4)) s = +dur.toFixed(2);
  if (mulai == null) return pesanTanda('Tekan Mulai di sini dulu.');
  if (s - mulai < 0.5) return pesanTanda('Bagian terlalu pendek. Putar video sampai akhir bagian, lalu tekan Selesai di sini.');
  if (s - mulai > 180) return pesanTanda('Satu bagian maksimal 3 menit. Pecah jadi beberapa bagian.');
  const tabrak = bag.findIndex(b => mulai < b.e - 0.05 && s > b.s + 0.05);
  if (tabrak >= 0) return pesanTanda('Bagian ini menabrak bagian ' + (tabrak + 1) + ' yang sudah dipakai. Pilih detik selesai sebelum bagian oranye.');
  getar(GETAR.selesai, c.btnSelesai); galatC(''); bag.push({ s: mulai, e: s, efek: 'none', suara: 'dum' }); bag.sort((a, b) => a.s - b.s); mulai = null;
  c.tanda.textContent = 'Bagian tersimpan. Tandai bagian lain kalau perlu.'; gambarDaftar();
};
function gambarDaftar() {
  gambarGaris();
  c.jml.textContent = bag.length; c.btnProses.disabled = !bag.length;
  c.btnProses.querySelector('span').textContent = bag.length ? 'Ambil ' + bag.length + ' bagian · pakai 1 jatah' : 'Ambil bagian';
  const opsi = (o, v) => Object.entries(o).map(([k, t]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + t + '</option>').join('');
  c.daftar.innerHTML = bag.map((b, i) => '<li class="bag"><span class="no">' + (i + 1) + '</span><span class="wkt">' + fmt1(b.s) + ' – ' + fmt1(b.e) + ' <small>· ' + (b.e - b.s).toFixed(1) + ' dtk</small>' + (b.ket ? '<small class="ket">' + (b.nilai ? '<b class="nil">' + b.nilai + '</b>' : '') + esc(b.ket) + (b.alasan ? '<i>' + esc(b.alasan) + '</i>' : '') + '</small>' : '') + '</span>' +
    '<button class="hapus" type="button" data-h="' + i + '" aria-label="Hapus bagian ' + (i + 1) + '"><svg><use href="#i-x"/></svg></button>' +
    '<div class="efek"><select data-e="' + i + '" aria-label="Efek bagian ' + (i + 1) + '">' + opsi(EFEK, b.efek) + '</select>' +
    '<select data-s="' + i + '" aria-label="Suara bagian ' + (i + 1) + '"' + (/freeze|putus/.test(b.efek) ? '' : ' hidden') + '>' + opsi(SUARA, b.suara) + '</select></div></li>').join('');
}
c.daftar.onclick = e => { const b = e.target.closest('[data-h]'); if (b && !sibukProses) { bag.splice(+b.dataset.h, 1); gambarDaftar(); } };
c.daftar.onchange = e => { const t = e.target; if (t.dataset.e) { bag[+t.dataset.e].efek = t.value; gambarDaftar(); } if (t.dataset.s) bag[+t.dataset.s].suara = t.value; };
function pilihMode(g) { gabung = g; c.modeGabung.classList.toggle('on', g); c.modePisah.classList.toggle('on', !g); c.modeGabung.setAttribute('aria-pressed', g); c.modePisah.setAttribute('aria-pressed', !g); }
c.modeGabung.onclick = () => pilihMode(true); c.modePisah.onclick = () => pilihMode(false);

/* ---------- Cari otomatis ala AutoClip: suara → tulisan → pilih & nilai (mode visual kalau tanpa omongan) ---------- */
let ikutWajah = false, aiKat = 'lucu', aiPjg = 0, aiBentuk = 'sumber', pudar = false, kartuAI = [], ucapan = null;
const pilihChip = (box, b) => box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
const aiTulis = (t, k = '') => { const p = $('aiInfo'); p.textContent = t || 'AI mengubah ucapan jadi tulisan, lalu memilih dan menilai bagian terbaik. Mencari memakai 1 jatah unduh; Ambil video yang sama hari ini tidak dipotong lagi.'; p.className = 'kecil' + (k ? ' ' + k : ''); };
$('aiKat').onclick = ev => { const b = ev.target.closest('[data-k]'); if (!b) return; aiKat = b.dataset.k; pilihChip($('aiKat'), b); $('aiTeks').hidden = aiKat !== 'sendiri'; if (aiKat === 'sendiri') $('aiTeks').focus(); };
$('aiPjg').onclick = ev => { const b = ev.target.closest('[data-p]'); if (b) { aiPjg = +b.dataset.p; pilihChip($('aiPjg'), b); } };
$('aiBentuk').onclick = ev => { const b = ev.target.closest('[data-b]'); if (b) { aiBentuk = b.dataset.b; pilihChip($('aiBentuk'), b); } };
$('trClip').onclick = ev => { const b = ev.target.closest('[data-t]'); if (b) { pudar = b.dataset.t === '1'; pilihChip($('trClip'), b); } };
let LANGKAH = [];
function tahap(i, ganti) {   // daftar langkah yang dicentang satu per satu
  if (ganti) LANGKAH[i] = ganti;
  const ol = $('aiLangkah'); ol.hidden = false;
  ol.innerHTML = LANGKAH.map((t, j) => '<li class="' + (j < i ? 'ok' : j === i ? 'jalan' : 'nanti') + '">' + IK(j < i ? 'i-cek' : j === i ? 'i-jam' : 'i-titik') + '<span>' + esc(t) + '</span></li>').join('');
}
/* geser ke awal & akhir kalimat memakai tulisan ucapan (waktu asli video) */
function snapKalimat(i, segs, dur) {
  const b = bag[i], prev = bag[i - 1], next = bag[i + 1], akhir = [], mulai = [];
  segs.filter(x => x.b >= b.s - 4 && x.a <= b.e + 9).forEach(x => { akhir.push(x.b); mulai.push(x.a);
    (x.kata || []).forEach((k, n, arr) => { if (/[.?!…]["')]*$/.test(String(k.w).trim())) { akhir.push(k.b); if (arr[n + 1]) mulai.push(arr[n + 1].a); } }); });
  if (!akhir.length) return false;
  const e1 = akhir.filter(t => t >= b.e - 1 && t <= b.e + 8).sort((x, y) => x - y)[0];
  if (e1 != null) b.e = +Math.min(e1 + 0.25, next ? next.s - 0.05 : 1e9, dur).toFixed(2);
  const s1 = mulai.filter(t => t <= b.s + 1 && t >= b.s - 3).sort((x, y) => y - x)[0];
  if (s1 != null) b.s = +Math.max(prev ? prev.e + 0.05 : 0, s1 - 0.15).toFixed(2);
  return true;
}
async function kirimSuara(nama) {
  const data = await ff.readFile(nama);
  if (data.length > 19.5 * 1048576) return null;   // terlalu panjang untuk diubah jadi tulisan sekali kirim → mode visual
  const fd = new FormData(); fd.append('file', new Blob([data.buffer], { type: 'audio/mp4' }), 'a.m4a');
  const r = await fetch(WORKER + '/transkrip', { method: 'POST', headers: { 'X-PIN': pin }, body: fd }), d = await r.json().catch(() => ({ ok: false }));
  return d.ok ? d.data : null;
}
$('btnCari').onclick = async () => {
  if (!vid || sibukProses) return;
  const teks = $('aiTeks').value.trim();
  if (aiKat === 'sendiri' && teks.length < 3) return aiTulis('Tulis dulu bagian seperti apa yang dicari.', 'gagal');
  const b = $('btnCari'); sibukProses = true; sibuk(b, true, 'Sedang mencari...'); aiTulis('Biasanya 1–2 menit untuk video 30 menit. Jangan tutup aplikasi.');
  LANGKAH = ['Mengunduh suara video', 'Mengubah ucapan jadi tulisan', 'Memilih dan menilai bagian', 'Merapikan ke awal dan akhir kalimat'];
  try {
    await siapFF(); tahap(0);
    let ia = simpananInfo[vid + ':a'];   // suara saja (mp3); kalau ditolak layanan, pakai video 720 (jatah tetap 1)
    if (!ia || Date.now() - ia.t > 3600e3) { ia = { t: Date.now(), d: await api('/info', { id: vid, fmt: 'mp3' }).catch(() => api('/info', { id: vid })) }; simpananInfo[vid + ':a'] = ia; simpanInfo(); tulisKuota(ia.d.sisa); }
    await unduh(await tungguOlah(ia.d.kode), 'a.src', 'Mengunduh suara video...', 0.05, 0.35);
    tahap(1); status('Mengubah ucapan jadi tulisan...', 0.4);
    await jalan(['-i', 'a.src', '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'aac', '-b:a', '32k', 'ucap.m4a']);
    const segs = await kirimSuara('ucap.m4a'), dur = player && player.getDuration ? player.getDuration() : 0;
    const kataN = (segs || []).reduce((n, x) => n + String(x.teks || '').split(/\s+/).filter(Boolean).length, 0), bicara = segs && kataN >= Math.max(30, (dur || 60) / 60 * 15);
    let d, mode;
    if (bicara) { ucapan = segs; mode = 'ucap'; tahap(2); status('Memilih dan menilai bagian...', 0.7);
      d = await api('/pilih', { kat: aiKat, teks, pjg: aiPjg, baris: segs.map(x => '[' + x.a.toFixed(1) + '-' + x.b.toFixed(1) + '] ' + x.teks).join('\n') }); }
    else { ucapan = null; mode = 'visual'; LANGKAH[3] = 'Dirapikan ke pergantian adegan saat Ambil'; tahap(2, 'Hampir tidak ada omongan: AI menonton video (mode visual)'); status('AI menonton video...', 0.7);
      d = await api('/pindai', { id: vid, kat: aiKat, teks, pjg: aiPjg }); }
    const baru = d.bagian.map(x => ({ s: x.a, e: dur ? Math.min(x.b, +dur.toFixed(2)) : x.b, u: x.u, ket: x.ket, nilai: x.nilai, alasan: x.alasan, mode, ai: 1, efek: 'none', suara: 'dum' })).filter(x => x.e - x.s >= 1);
    bag = bag.filter(x => !x.ai); let lewat = 0; for (const x of baru) if (!bag.some(y => x.s < y.e - 0.05 && x.e > y.s + 0.05)) bag.push(x); else lewat++;   // bagian manual tetap, saran AI yang menabrak dilewati
    bag.sort((p, q) => p.s - q.s);
    if (mode === 'ucap') { tahap(3); bag.forEach((x, i) => { if (x.ai) snapKalimat(i, ucapan, dur || 1e9); }); }
    tahap(4); kartuAI = d.kartu || []; gambarDaftar(); status('');
    if (!baru.length) return aiTulis(d.alasan || 'AI tidak menemukan bagian yang cocok. Coba kategori lain atau pakai Clipper Manual.', 'gagal');
    pilihMode(d.saran === 'gabung');
    aiTulis((mode === 'ucap' ? 'Video berisi omongan, dipotong per kalimat. ' : 'Mode visual (tanpa omongan). ') + 'Saran: ' + (d.saran === 'gabung' ? 'gabung' : 'pisah') + '. ' + d.alasan + ' Ketemu ' + (baru.length - lewat) + ' bagian' + (lewat ? ' (' + lewat + ' dilewati karena menabrak pilihanmu)' : '') + (kartuAI.length ? ' + ' + kartuAI.length + ' kartu info' : '') + '. Sisa Cari otomatis hari ini: ' + d.sisa + '.', 'saran');
    getar(GETAR.selesai); c.daftar.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (er) { status(''); aiTulis(er.message === 'Failed to fetch' ? 'Koneksi terputus. Cek internet lalu coba lagi.' : er.message, 'gagal'); getar(GETAR.salah); }
  finally { sibukProses = false; sibuk(b, false); }
};
/* cadangan saat Ambil: geser ke jeda suara atau pergantian adegan (video tanpa omongan) */
async function jeda2(dari, lama) { logFF = ''; await ff.exec(['-hide_banner', '-ss', '' + dari, '-t', '' + lama, '-i', 'g.mp4', '-vn', '-af', 'silencedetect=n=-30dB:d=0.25', '-f', 'null', '-']).catch(() => {});
  return { mulai: [...logFF.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => dari + Math.max(0, +m[1])), akhir: [...logFF.matchAll(/silence_end: ([\d.]+)/g)].map(m => dari + +m[1]) }; }
async function adegan(dari, lama) { logFF = ''; await ff.exec(['-hide_banner', '-ss', '' + dari, '-t', '' + lama, '-i', 'g.mp4', '-an', '-vf', "scale=160:-2,select='gt(scene,0.3)',showinfo", '-f', 'null', '-']).catch(() => {});
  return [...logFF.matchAll(/pts_time:([\d.]+)/g)].map(m => dari + +m[1]); }
async function rapikanVisual(i) {
  const b = bag[i], prev = bag[i - 1], next = bag[i + 1];
  const e0 = Math.max(b.s + 1, b.e - 1), ce = (await adegan(e0, 4)).find(x => x >= b.e - 0.3);
  if (ce != null) b.e = +Math.min(ce - 0.05, next ? next.s - 0.05 : 1e9).toFixed(2);
  else { const j = await jeda2(e0, 4), e1 = j.mulai.find(x => x >= b.e - 0.3); if (e1 != null) b.e = +Math.min(e1 + 0.1, next ? next.s - 0.05 : 1e9).toFixed(2); }
  const s0 = Math.max(prev ? prev.e : 0, b.s - 2), cs = (await adegan(s0, b.s + 0.3 - s0)).filter(x => x <= b.s + 0.3).pop();
  if (cs != null) b.s = +Math.max(s0, cs + 0.05).toFixed(2);
}
async function rapikanSemua() {
  const dur = player && player.getDuration ? player.getDuration() : 1e9;
  for (let i = 0; i < bag.length; i++) { const b = bag[i]; if (!b.ai) continue;
    if (b.mode === 'ucap' && ucapan) snapKalimat(i, ucapan, dur); else { status('Merapikan ke pergantian adegan...', 0.5); await rapikanVisual(i); } }
}
/* 9:16 ikuti wajah: deteksi wajah ringan di HP (MediaPipe), 1 kali per detik, bingkai bergeser halus */
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
let detektor = null, srcW = 0, srcH = 0;
async function siapWajah() {
  if (detektor) return detektor;
  const v = await import(MP + '/vision_bundle.mjs'), fs = await v.FilesetResolver.forVisionTasks(MP + '/wasm');
  detektor = await v.FaceDetector.createFromOptions(fs, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', delegate: 'CPU' }, runningMode: 'IMAGE' });
  return detektor;
}
async function jalurWajah(b) {   // hasil: awalan filter crop untuk bagian ini
  const cw = Math.round(srcH * 9 / 16 / 2) * 2, maxX = srcW - cw, d = +(b.e - b.s).toFixed(2), tengah = Math.round(maxX / 2);
  let xs = [];
  try {
    const det = await siapWajah();
    await jalan(['-ss', '' + b.s, '-t', '' + d, '-i', 'g.mp4', '-an', '-vf', 'fps=1,scale=320:-2', '-q:v', '6', 'w%03d.jpg']);
    let last = 0.5;
    for (let k = 1; k <= Math.ceil(d) + 1; k++) {
      const nm = 'w' + String(k).padStart(3, '0') + '.jpg'; let data; try { data = await ff.readFile(nm); } catch (x) { break; }
      const bmp = await createImageBitmap(new Blob([data.buffer], { type: 'image/jpeg' })), r = det.detect(bmp).detections || [];
      if (r.length) { const f = r.map(x => x.boundingBox).sort((p, q) => q.width * q.height - p.width * p.height)[0]; last = (f.originX + f.width / 2) / bmp.width; }
      bmp.close(); xs.push(last); ff.deleteFile(nm).catch(() => {});
    }
  } catch (er) { xs = []; }   // alat wajah gagal dimuat: bingkai di tengah
  if (!xs.length) return { pre: 'crop=' + cw + ':' + srcH + ':' + tengah + ':0,', akhirX: tengah };
  const hal = xs.map((_, i) => xs.slice(Math.max(0, i - 1), i + 2).reduce((p, q) => p + q, 0) / xs.slice(Math.max(0, i - 1), i + 2).length);   // dihaluskan supaya tidak goyang
  const titik = []; hal.forEach((c0, i) => { const x = Math.round(Math.min(maxX, Math.max(0, c0 * srcW - cw / 2))), t = Math.min(d, i + 0.5);
    if (!titik.length || Math.abs(x - titik[titik.length - 1][1]) > srcW * 0.04 || i === hal.length - 1) titik.push([t, x]); });
  while (titik.length > 30) titik.splice(1, 1);
  let ex = '' + titik[titik.length - 1][1];
  for (let i = titik.length - 2; i >= 0; i--) { const [t0, x0] = titik[i], [t1, x1] = titik[i + 1]; ex = 'if(lt(t,' + t1 + '),' + x0 + '+(' + (x1 - x0) + ')*max(0,t-' + t0 + ')/' + Math.max(0.1, t1 - t0).toFixed(2) + ',' + ex + ')'; }
  return { pre: "crop=" + cw + ':' + srcH + ":x='" + ex + "':y=0,", akhirX: titik[titik.length - 1][1] };
}
/* lama bagian di video hasil (ikut efek), dan kartu info yang jatuh di dalamnya */
const lamaBag = b => { const d = b.e - b.s; return d * (b.efek === 'ulang' ? 3 : b.efek === 'lambat' ? 2 : 1) + (b.efek === 'freeze' ? 2.5 : b.efek === 'putus' ? 2 : 0); };
const kartuBag = (b, mulaiDi) => kartuAI.filter(k => k.t >= b.s && k.t < b.e).map(k => { const x = b.efek === 'lambat' ? 2 : 1; return { t: mulaiDi + (k.t - b.s) * x, d: k.d * x, jenis: k.jenis, isi: k.isi }; });

/* ---------- efek suara buatan sendiri (tanpa file dari luar) ---------- */
async function buatSuara(jenis, dtk) {
  const sr = 44100, ctx = new OfflineAudioContext(2, Math.ceil(sr * dtk), sr), g0 = ctx.createGain(); g0.connect(ctx.destination); g0.gain.value = 0.5;
  const nada = (f, t, d, tipe = 'square', f2) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipe; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(g0); o.start(t); o.stop(t + d); };
  if (jenis === 'dum') { nada(98, 0.05, 0.35, 'sawtooth'); nada(92, 0.5, 0.35, 'sawtooth'); nada(73, 0.95, 1.2, 'sawtooth'); }
  if (jenis === 'jangkrik') for (let t = 0.2; t < dtk - 0.2; t += 0.55) for (let k = 0; k < 3; k++) nada(4400, t + k * 0.06, 0.045, 'sine');
  if (jenis === 'bruh') { nada(140, 0.1, 0.25, 'sawtooth', 110); nada(110, 0.3, 0.6, 'sawtooth', 70); }
  const b = await ctx.startRendering(), n = b.length, buf = new DataView(new ArrayBuffer(44 + n * 4)), L = b.getChannelData(0), R = b.getChannelData(1);
  const tulis = (o, s) => [...s].forEach((ch, i) => buf.setUint8(o + i, ch.charCodeAt(0)));
  tulis(0, 'RIFF'); buf.setUint32(4, 36 + n * 4, true); tulis(8, 'WAVEfmt '); buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 2, true);
  buf.setUint32(24, sr, true); buf.setUint32(28, sr * 4, true); buf.setUint16(32, 4, true); buf.setUint16(34, 16, true); tulis(36, 'data'); buf.setUint32(40, n * 4, true);
  for (let i = 0, o = 44; i < n; i++, o += 4) { buf.setInt16(o, Math.max(-1, Math.min(1, L[i])) * 32767, true); buf.setInt16(o + 2, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  return new Uint8Array(buf.buffer);
}
const gambarHitam = () => new Promise(r => { const k = document.createElement('canvas'); k.width = W; k.height = H; k.getContext('2d').fillRect(0, 0, W, H); k.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/png'); });

/* ---------- alat pemotong (ffmpeg di browser) ---------- */
const muatSkrip = src => new Promise((ok, no) => { if (document.querySelector('script[src="' + src + '"]')) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('skrip')); }; document.head.appendChild(s); });
/* alat pemotong (ffmpeg.wasm). Dicoba 2 cara: inti versi biasa (UMD), lalu versi modul (ESM) */
async function siapkanFF() {
  if (ff) return ff;
  const lapor = (t, p) => (typeof eStat === 'function' && !e.eStatus.hidden ? eStat : status)(t, p);
  lapor('Mengunduh alat pemotong (sekali saja, sekitar 30 MB)...', 0.02);
  try { await muatSkrip(FF + 'ffmpeg.js'); await muatSkrip(FU); }
  catch (er) { throw new Error('Alat pemotong gagal diunduh. Cek internet (coba data seluler), lalu ulangi. [kode A]'); }
  const { toBlobURL } = FFmpegUtil, kerja = await toBlobURL(FF + '814.ffmpeg.js', 'text/javascript'), wasm = await toBlobURL(FC + 'ffmpeg-core.wasm', 'application/wasm');
  let akhir = '';
  for (const inti of [FC, FC.replace('/umd/', '/esm/')]) {
    const f = new FFmpegWASM.FFmpeg();
    try { await f.load({ classWorkerURL: kerja, coreURL: await toBlobURL(inti + 'ffmpeg-core.js', 'text/javascript'), wasmURL: wasm }); return ff = f; }
    catch (er) { akhir = (er && (er.message || er)) + ''; try { f.terminate(); } catch (x) {} }
  }
  throw new Error('Alat pemotong tidak bisa dijalankan di perangkat ini. [kode B: ' + akhir.slice(0, 80) + ']');
}
/* info video disimpan 1 jam: kalau proses gagal lalu diulang, jatah tidak terpotong lagi */
let simpananInfo = {}; try { simpananInfo = JSON.parse(localStorage.getItem('ck_info2') || '{}'); } catch (er) {}
const simpanInfo = () => { try { const t = Date.now(); Object.keys(simpananInfo).forEach(k => { if (t - simpananInfo[k].t > 3600e3) delete simpananInfo[k]; }); localStorage.setItem('ck_info2', JSON.stringify(simpananInfo)); } catch (er) {} };
/* unduh file hasil olahan server: coba langsung dari HP dulu, kalau ditolak lewat Worker */
async function unduh(url, nama, label, p0, p1) {
  let r = null;
  try { r = await fetch(url); if (!r.ok) r = null; } catch (er) { r = null; }
  if (!r) { r = await fetch(WORKER + '/ambil?u=' + encodeURIComponent(url), { headers: { 'X-PIN': pin } }); if (!r.ok) throw new Error('Video gagal diunduh (kode ' + r.status + '). Coba lagi sebentar. [kode D]'); }
  const total = +r.headers.get('Content-Length') || 0, baca = r.body.getReader(), bag2 = []; let pos = 0;
  while (true) { const { done, value } = await baca.read(); if (done) break; bag2.push(value); pos += value.length;
    if (pos > MAKS) { baca.cancel(); throw new Error('Video terlalu besar. Pilih video yang lebih pendek (di bawah sekitar 10 menit).'); }
    status(label + ' ' + (total ? Math.round(pos / total * 100) + '%' : (pos / 1048576).toFixed(1) + ' MB'), total ? p0 + (p1 - p0) * pos / total : p0); }
  await ff.writeFile(nama, new Uint8Array(await new Blob(bag2).arrayBuffer()));
}
/* tunggu server selesai mengolah video (cek tiap 3 detik, maksimal sekitar 4 menit) */
async function tungguOlah(kode) {
  for (let i = 0; i < 80; i++) {
    const p = await api('/progres?id=' + encodeURIComponent(kode));
    if (p.pesan) throw new Error(p.pesan);
    if (p.selesai) return p.url;
    status('Server sedang menyiapkan video... ' + Math.round(p.persen) + '%', 0.04 + 0.1 * p.persen / 100);
    await new Promise(r => setTimeout(r, 3000));
  }
  throw new Error('Server terlalu lama menyiapkan video. Coba lagi beberapa menit lagi (jatah tidak terpotong lagi selama 1 jam).');
}
const KELUAR = ['-r', '30', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '44100', '-ac', '2', '-b:a', '128k', '-video_track_timescale', '15360'];
const potongVF = z => { const w = Math.round(W * z / 2) * 2, h = Math.round(H * z / 2) * 2; return 'scale=' + w + ':' + h + ':force_original_aspect_ratio=increase,crop=' + W + ':' + H + ',setsar=1'; };
const pasVF = () => 'scale=' + EW + ':' + EH + ':force_original_aspect_ratio=decrease,pad=' + EW + ':' + EH + ':(ow-iw)/2:(oh-ih)/2,setsar=1';   // Edit: video beda rasio diberi pinggir hitam, tidak terpotong
const ukuranDari = (w, h) => w > h * 1.1 ? [1280, 720] : h > w * 1.1 ? [720, 1280] : [720, 720];
let urut = 0;
async function jalan(args) { const kode = await ff.exec(args); if (kode !== 0) throw new Error('Proses video gagal. Coba bagian yang lebih pendek.'); }
async function klip(hd, s, d, z = 1, lambat = false, fd = false, pre = '') {
  const out = 'k' + (urut++) + '.mp4', inp = hd ? ['-ss', '' + s, '-t', '' + d, '-i', 'v.mp4', '-ss', '' + s, '-t', '' + d, '-i', 'a.m4a', '-map', '0:v', '-map', '1:a']
    : ['-ss', '' + s, '-t', '' + d, '-i', 'g.mp4', '-map', '0:v', '-map', '0:a'];
  const L = d * (lambat ? 2 : 1), F = 0.25, af = [lambat ? 'atempo=0.5' : '', fd ? 'afade=t=in:d=' + F + ',afade=t=out:st=' + (L - F).toFixed(2) + ':d=' + F : 'afade=t=out:st=' + Math.max(0, L - 0.12).toFixed(2) + ':d=0.12'].filter(Boolean).join(',');   // ujung suara dipudarkan sangat cepat supaya tidak putus kasar
  await jalan([...inp, '-vf', pre + potongVF(z) + (lambat ? ',setpts=2*PTS' : '') + (fd ? ',fade=t=in:d=' + F + ',fade=t=out:st=' + (L - F).toFixed(2) + ':d=' + F : ''), ...(af ? ['-af', af] : []), ...KELUAR, out]);
  return out;
}
async function diam(gambar, suara, d, zoom, pre = '') {
  const out = 'k' + (urut++) + '.mp4', wav = 's' + urut + '.wav';
  await ff.writeFile(wav, await buatSuara(suara, d));
  const vf = zoom ? pre + potongVF(1) + ",zoompan=z='min(zoom+0.006,1.5)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=" + W + 'x' + H + ':fps=30' : pre + potongVF(1);
  await jalan(['-loop', '1', '-framerate', '30', '-t', '' + d, '-i', gambar, '-i', wav, '-map', '0:v', '-map', '1:a', '-vf', vf, '-t', '' + d, ...KELUAR, out]);
  return out;
}
async function buatBagian(b, hd, fd = false) {
  const d = +(b.e - b.s).toFixed(2), segs = [], wj = ikutWajah ? await jalurWajah(b) : { pre: '', akhirX: 0 }, pre = wj.pre;
  if (b.efek === 'ulang') for (const z of [1, 1.2, 1.45]) segs.push(await klip(hd, b.s, d, z, false, false, pre));
  else segs.push(await klip(hd, b.s, d, 1, b.efek === 'lambat', fd && !/freeze|putus/.test(b.efek), pre));   // pudar halus hanya di bagian tanpa efek tambahan
  if (b.efek === 'freeze') {
    const png = 'f' + urut + '.png';
    await jalan(['-ss', '' + Math.max(b.s, b.e - 0.08), '-i', hd ? 'v.mp4' : 'g.mp4', '-frames:v', '1', png]);
    segs.push(await diam(png, b.suara, 2.5, true, ikutWajah ? 'crop=' + Math.round(srcH * 9 / 16 / 2) * 2 + ':' + srcH + ':' + wj.akhirX + ':0,' : ''));
  }
  if (b.efek === 'putus') { await ff.writeFile('hitam.png', await gambarHitam()); segs.push(await diam('hitam.png', b.suara, 2, false)); }
  return segs;
}
async function satukan(segs, nama) {
  if (segs.length === 1) return ff.readFile(segs[0]);
  await ff.writeFile('daftar.txt', segs.map(s => "file '" + s + "'").join('\n'));
  await jalan(['-f', 'concat', '-safe', '0', '-i', 'daftar.txt', '-c', 'copy', nama]);
  return ff.readFile(nama);
}
let hasilBlob = [], hasilAman = true;
function tampilHasil(berkas) {
  hasilUrl.forEach(URL.revokeObjectURL); hasilUrl = []; hasilBlob = []; hasilAman = !berkas.length;
  c.hasilClip.innerHTML = (berkas.length > 1 ? '<button class="btn gold" type="button" data-kirim="semua"><svg><use href="#i-edit"/></svg><span>Kirim semua ke Edit Video</span></button>' : '') +
    berkas.map(([data, nama, kartu], i) => { const b = new Blob([data.buffer], { type: 'video/mp4' }), u = URL.createObjectURL(b); hasilUrl.push(u); hasilBlob.push([b, nama, kartu || []]);
    return '<div class="hasilv"><video src="' + u + '" controls playsinline></video><button class="btn gold small" type="button" data-kirim="' + i + '"><svg><use href="#i-edit"/></svg><span>Kirim ke Edit Video</span></button><a class="btn ghost small" href="' + u + '" download="' + esc(nama) + '"><svg><use href="#i-down"/></svg><span>Unduh ke galeri</span></a></div>'; }).join('') +
    (iOS ? '<p class="kecil">Di iPhone/iPad: kalau tidak tersimpan, putar videonya, tekan Bagikan, lalu Simpan Video.</p>' : '');
}
c.hasilClip.onclick = async e => {
  if (e.target.closest('a[download]')) hasilAman = true;
  const b = e.target.closest('[data-kirim]'); if (!b) return;
  const daftar = b.dataset.kirim === 'semua' ? hasilBlob : [hasilBlob[+b.dataset.kirim]];
  sibuk(b, true, 'Mengirim...');
  try { for (const [blob, nama, kartu] of daftar) await tambahKlip(blob, nama, kartu); hasilAman = true; bukaLayar('edit'); const nk = daftar.reduce((n, x) => n + (x[2] || []).length, 0); if (nk) bukaAlat('info'); pesan(daftar.length + ' video masuk ke Edit Video' + (nk ? ' + ' + nk + ' kartu info. Cek isinya di menu Info.' : '.')); }
  catch (er) { galatC('Gagal mengirim video ke Edit Video.'); } finally { sibuk(b, false); }
};
c.btnProses.onclick = async () => {
  if (!bag.length || sibukProses) return;
  galatC(''); sibukProses = true; sibuk(c.btnProses, true, 'Sedang memproses...'); c.btnTampil.disabled = true;
  c.status.classList.remove('gagal'); status('Memulai...', 0.01); c.status.scrollIntoView({ behavior: 'smooth', block: 'center' });
  try {
    await siapFF();   // siapkan alat dulu: kalau gagal, jatah tidak terpakai
    let info = simpananInfo[vid];
    if (!info || Date.now() - info.t > 3600e3) { status('Meminta link video ke server...', 0.03); info = { t: Date.now(), d: await api('/info', { id: vid }) }; simpananInfo[vid] = info; simpanInfo(); tulisKuota(info.d.sisa); }
    info = info.d;
    const hd = false;    // file dari server sudah berisi gambar + suara (720p)
    await unduh(await tungguOlah(info.kode), 'g.mp4', 'Mengunduh video...', 0.15, 0.5);
    logFF = ''; await ff.exec(['-hide_banner', '-i', 'g.mp4']).catch(() => {});
    const uk = logFF.match(/Video:.*?\b(\d{3,5})x(\d{3,5})\b/); [srcW, srcH] = uk ? [+uk[1], +uk[2]] : [720, 1280]; [W, H] = ukuranDari(srcW, srcH);   // hasil ikut rasio video asli
    ikutWajah = clipAI && aiBentuk === 'wajah' && srcW > srcH * 1.1; if (ikutWajah) { W = 720; H = 1280; }   // pilihan 9:16 ikuti wajah (khusus video mendatar)
    $('rasioInfo').textContent = 'Rasio: ' + (ikutWajah ? '9:16 tegak, bingkai mengikuti wajah' : (W > H ? '16:9 mendatar' : W < H ? '9:16 tegak' : '1:1 kotak') + ' · hasil ikut sumber, gambar penuh');
    if (ikutWajah) status('Menyiapkan pendeteksi wajah...', 0.5);
    if (bag.some(b => b.ai)) { await rapikanSemua(); gambarDaftar(); }
    const dasar = (info.judul.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 30) || 'klip'), semua = [], berkas = [];
    const urutan = gabung ? bag.map((b, i) => [b, i]).sort((x, y) => ((x[0].u ?? 99) - (y[0].u ?? 99)) || x[1] - y[1]).map(x => x[0]) : bag;   // gabung: ikut urutan saran AI (paling kuat di akhir)
    const kartuGab = []; let t = 0;
    for (let i = 0; i < urutan.length; i++) {
      status('Memotong bagian ' + (i + 1) + ' dari ' + urutan.length + '...', 0.5 + 0.45 * i / urutan.length);
      const b = urutan[i], segs = await buatBagian(b, hd, pudar && gabung);
      if (gabung) { semua.push(...segs); kartuGab.push(...kartuBag(b, t)); t += lamaBag(b); }
      else berkas.push([await satukan(segs, 'b' + i + '.mp4'), dasar + '_bagian' + (i + 1) + '.mp4', kartuBag(b, 0)]);
    }
    if (gabung) { status('Menggabungkan semua bagian...', 0.96); berkas.push([await satukan(semua, 'hasil.mp4'), dasar + '_ClipperKu.mp4', kartuGab]); }
    tampilHasil(berkas);
    status('Berhasil! Video siap disimpan.', 1);
    clearTimeout(tLama);
  } catch (e) {
    // pesan gagal ditampilkan di kartu proses, tepat di bawah tombol Ambil (bukan di atas layar)
    clearTimeout(tLama); c.status.hidden = false; c.status.classList.add('gagal'); c.pita.style.width = '0';
    c.statusTeks.textContent = 'Gagal: ' + (e.message === 'Failed to fetch' ? 'Koneksi terputus. Cek internet lalu coba lagi.' : (e.message || 'Gagal memproses video. [kode C: ' + String(e).slice(0, 60) + ']'));
    c.status.scrollIntoView({ behavior: 'smooth', block: 'center' }); getar(60);
  } finally {
    try { for (const f of await ff?.listDir('/') || []) if (!f.isDir) await ff.deleteFile(f.name); } catch (e) {}
    sibukProses = false; sibuk(c.btnProses, false); c.btnTampil.disabled = false; gambarDaftar();
  }
};

/* ---------- mulai ---------- */
if (pin) { c.clipIsi.hidden = false; api('/cek').then(tulisKuota).catch(e => c.kuota.textContent = 'Sisa jatah: ' + e.message); }
else tampilPin();

/* =====================================================================
   EDIT VIDEO: gabung, potong, transisi, subtitle, suara, watermark.
   Semua diproses di perangkat; hanya subtitle otomatis yang mengirim suara ke server.
   ===================================================================== */
const e = {}; ['eInfo','btnSimpanEdit','prev','layar','ev','lapis','ePlay','eKosong','eJam','eRng','eTot','strip','eBerkas','panel','alat','eStatus','eStatusTeks','ePita','eErr','eHasil','fLogo','fSuara'].forEach(i => e[i] = $(i));
const TD = 0.5;                                   // lama transisi (detik)
const S = { klip: [], tr: [], subs: [], kartu: [], gaya: 'tiktok', posSub: 0.78, suara: [], wm: { teks: '', logo: null, logoImg: null, alfa: 0.75, kunci: [{ t: 0, x: 0.72, y: 0.9 }], aktif: false } };
let pilih = 0, pilihSb = -1, alatAktif = 'potong', gWaktu = 0, main = false, katTr = 'Populer', katSnd = 'Ketawa', nid = 1;
const galatE = t => { e.eErr.textContent = t; e.eErr.hidden = !t; };
let tLamaE = 0;
function eStat(t, p) { e.eStatus.hidden = !t; e.eStatusTeks.textContent = t || ''; if (p != null) e.ePita.style.width = Math.round(p * 100) + '%'; clearTimeout(tLamaE); if (t) tLamaE = setTimeout(() => e.eStatusTeks.textContent = t + ' Masih diproses, mohon tunggu sebentar.', 8000); }
try { const w = JSON.parse(localStorage.getItem('ck_wm') || '{}'); if (w.teks != null) S.wm.teks = w.teks; if (w.alfa) S.wm.alfa = w.alfa; } catch (er) {}
const simpanWm = () => { try { localStorage.setItem('ck_wm', JSON.stringify({ teks: S.wm.teks, alfa: S.wm.alfa })); } catch (er) {} };

/* ---------- daftar transisi (nama ffmpeg xfade) ---------- */
const TR = [
  ['Populer', [['none','Potong langsung','Tanpa efek, langsung ganti'],['smoothleft','Whip pan','Geser cepat ke kiri'],['zoomin','Zoom masuk','Masuk ke tengah'],['fadewhite','Kilat putih','Layar putih sekejap'],['fade','Fade','Pudar halus'],['pixelize','Glitch piksel','Pecah jadi kotak-kotak'],['circleopen','Lingkaran buka','Terbuka dari tengah']]],
  ['Dasar', [['fade','Fade','Pudar halus'],['fadeblack','Fade hitam','Gelap lalu terang, kesan film'],['fadewhite','Fade putih','Terang lalu muncul'],['fadegrays','Pudar abu-abu','Jadi hitam putih dulu'],['dissolve','Larut','Butiran bercampur'],['distance','Bayangan','Pudar dengan bayangan']]],
  ['Geser', [['slideleft','Geser kiri','Didorong ke kiri'],['slideright','Geser kanan','Didorong ke kanan'],['slideup','Geser atas','Didorong ke atas'],['slidedown','Geser bawah','Didorong ke bawah'],['smoothleft','Halus kiri','Geser lembut ke kiri'],['smoothright','Halus kanan','Geser lembut ke kanan'],['smoothup','Halus atas','Geser lembut ke atas'],['smoothdown','Halus bawah','Geser lembut ke bawah']]],
  ['Sapu', [['wipeleft','Sapu kiri','Disapu dari kanan'],['wiperight','Sapu kanan','Disapu dari kiri'],['wipeup','Sapu atas','Disapu dari bawah'],['wipedown','Sapu bawah','Disapu dari atas'],['wipetl','Sapu sudut kiri atas','Dari sudut'],['wipetr','Sapu sudut kanan atas','Dari sudut'],['wipebl','Sapu sudut kiri bawah','Dari sudut'],['wipebr','Sapu sudut kanan bawah','Dari sudut']]],
  ['Zoom & Bentuk', [['zoomin','Zoom masuk','Masuk ke tengah'],['circleopen','Lingkaran buka','Terbuka dari tengah'],['circleclose','Lingkaran tutup','Menutup ke tengah'],['circlecrop','Lingkaran potong','Lingkaran mengecil lalu membesar'],['rectcrop','Kotak potong','Kotak mengecil lalu membesar'],['vertopen','Tirai buka','Terbuka ke samping'],['vertclose','Tirai tutup','Menutup dari samping'],['horzopen','Pintu buka','Terbuka atas bawah'],['horzclose','Pintu tutup','Menutup atas bawah'],['radial','Putar jam','Berputar seperti jarum jam'],['squeezeh','Peras samping','Diperas ke samping'],['squeezev','Peras atas bawah','Diperas ke tengah']]],
  ['Efek', [['pixelize','Glitch piksel','Pecah jadi kotak-kotak'],['hblur','Blur','Kabur lalu jelas'],['hlslice','Irisan kiri','Diiris ke kiri'],['hrslice','Irisan kanan','Diiris ke kanan'],['vuslice','Irisan atas','Diiris ke atas'],['vdslice','Irisan bawah','Diiris ke bawah'],['hlwind','Angin kiri','Tertiup ke kiri'],['hrwind','Angin kanan','Tertiup ke kanan'],['diagtl','Diagonal kiri atas','Miring dari sudut'],['diagbr','Diagonal kanan bawah','Miring dari sudut']]]];
const namaTr = k => { for (const [, l] of TR) for (const x of l) if (x[0] === k) return x[1]; return k; };

/* ---------- gaya subtitle ---------- */
const GAYA = { tiktok: 'TikTok Kuning', garis: 'Putih Garis', kotak: 'Kotak Hitam', menyala: 'Kata Menyala', komik: 'Komik', neon: 'Neon' };
const FONT = '"Montserrat","Arial Black","Segoe UI",system-ui,sans-serif';
function bungkus(ctx, teks, maks) { const k = teks.split(/\s+/), b = []; let l = ''; for (const w of k) { const c2 = l ? l + ' ' + w : w; if (ctx.measureText(c2).width > maks && l) { b.push(l); l = w; } else l = c2; } if (l) b.push(l); return b; }
function gambarSub(ctx, s, t) {
  const g = S.gaya, up = /tiktok|komik|menyala/.test(g), teks = up ? s.teks.toUpperCase() : s.teks, fs = g === 'komik' ? 70 : 60;
  ctx.save(); ctx.font = (g === 'kotak' ? '700 ' : '900 ') + fs + 'px ' + (g === 'komik' ? 'Impact,' : '') + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const baris = bungkus(ctx, teks, EW - 100), lh = fs * 1.2, y0 = S.posSub * EH - (baris.length - 1) * lh / 2;
  let kataAktif = -1;
  if (g === 'menyala') { const kt = s.kata && s.kata.length ? s.kata : teks.split(/\s+/).map((w, i, a) => ({ w, a: s.a + (s.b - s.a) * i / a.length, b: s.a + (s.b - s.a) * (i + 1) / a.length })); kataAktif = kt.findIndex(k => t >= k.a && t < k.b); }
  let idx = 0;
  baris.forEach((bl, i) => {
    const y = y0 + i * lh;
    if (g === 'kotak') { const w = ctx.measureText(bl).width + 36; ctx.fillStyle = 'rgba(0,0,0,.82)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(EW / 2 - w / 2, y - lh / 2, w, lh, 14) : ctx.rect(EW / 2 - w / 2, y - lh / 2, w, lh); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(bl, EW / 2, y); return; }
    if (g === 'neon') { ctx.shadowColor = '#5CF'; ctx.shadowBlur = 24; ctx.fillStyle = '#BFF4FF'; ctx.fillText(bl, EW / 2, y); ctx.shadowBlur = 0; return; }
    ctx.lineWidth = g === 'komik' ? 12 : 10; ctx.strokeStyle = '#000';
    if (g === 'menyala') {                     // tiap kata digambar sendiri supaya kata yang sedang diucapkan menyala
      const kata = bl.split(' '), sp = ctx.measureText(' ').width, lebar = kata.reduce((a, w) => a + ctx.measureText(w).width, 0) + sp * (kata.length - 1); let x = EW / 2 - lebar / 2;
      ctx.textAlign = 'left'; kata.forEach(w => { ctx.strokeText(w, x, y); ctx.fillStyle = idx === kataAktif ? '#FFD400' : '#fff'; ctx.fillText(w, x, y); x += ctx.measureText(w).width + sp; idx++; }); ctx.textAlign = 'center'; return;
    }
    ctx.strokeText(bl, EW / 2, y); ctx.fillStyle = g === 'tiktok' ? '#FFD400' : g === 'komik' ? '#FFF27A' : '#fff'; ctx.fillText(bl, EW / 2, y);
  });
  ctx.restore();
}
/* ---------- watermark ---------- */
const kunciAktif = t => S.wm.kunci.reduce((a, k) => k.t <= t + 1e-6 ? k : a, S.wm.kunci[0]);
function ukuranWm(ctx) { ctx.font = '800 38px ' + FONT; const tw = S.wm.teks ? ctx.measureText(S.wm.teks).width : 0, lw = S.wm.logoImg ? 64 * S.wm.logoImg.width / S.wm.logoImg.height : 0; return { w: lw + tw + (lw && tw ? 12 : 0), h: 64, lw, tw }; }
function gambarWm(ctx, t, garis) {
  if (!S.wm.teks && !S.wm.logoImg) return null;
  const k = kunciAktif(t), u = ukuranWm(ctx), x = Math.max(0, Math.min(EW - u.w, k.x * EW - u.w / 2)), y = Math.max(0, Math.min(EH - u.h, k.y * EH - u.h / 2));
  ctx.save(); ctx.globalAlpha = S.wm.alfa;
  if (S.wm.logoImg) ctx.drawImage(S.wm.logoImg, x, y, u.lw, 64);
  if (S.wm.teks) { ctx.font = '800 38px ' + FONT; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 8; ctx.fillStyle = '#fff'; ctx.fillText(S.wm.teks, x + u.lw + (u.lw ? 12 : 0), y + 32); }
  ctx.restore();
  if (garis) { ctx.save(); ctx.setLineDash([10, 8]); ctx.strokeStyle = '#FF8A5B'; ctx.lineWidth = 4; ctx.strokeRect(x - 8, y - 8, u.w + 16, u.h + 16); ctx.restore(); }
  return { x, y, w: u.w, h: u.h };
}

/* ---------- efek suara (dibuat sendiri dengan kode, bukan rekaman orang) ---------- */
function suaraKit(ctx, out) {
  const T = (f0, f1, t, d, tipe = 'sine', v = 0.5) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipe; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.02, d / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02); };
  const N = (t, d, v = 0.4, f = 2000, tipe = 'lowpass', f1) => { const n = Math.ceil(ctx.sampleRate * d), b = ctx.createBuffer(1, n, ctx.sampleRate), c2 = b.getChannelData(0); for (let i = 0; i < n; i++) c2[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; fl.type = tipe; fl.frequency.setValueAtTime(f, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(fl).connect(g).connect(out); s.start(t); };
  const HA = (p, t, d = 0.16, v = 0.35, form = 900) => { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(p * 1.15, t); o.frequency.exponentialRampToValueAtTime(p * 0.85, t + d);
    f.type = 'bandpass'; f.frequency.value = form; f.Q.value = 1.4; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + d + 0.02); N(t, d * 0.8, v * 0.25, 3000, 'bandpass'); };
  const TAWA = (p, n, gap, t = 0.05, turun = 0.97, form = 900, v = 0.35) => { for (let i = 0; i < n; i++) HA(p * Math.pow(turun, i) * (1 + (Math.random() - 0.5) * 0.06), t + i * gap * (1 + (Math.random() - 0.5) * 0.15), gap * 0.75, v, form); };
  const RAMAI = (d, v = 0.3) => { for (let k = 0; k < 9; k++) TAWA(140 + Math.random() * 220, Math.floor(d / 0.22), 0.2 + Math.random() * 0.08, Math.random() * 0.2, 0.99, 700 + Math.random() * 600, v * 0.45); N(0, d, v * 0.15, 1500); };
  return { T, N, HA, TAWA, RAMAI };
}
const SND = [
  ['Ketawa', 'sitkom', 'Penonton sitkom', 'Tawa ramai satu ruangan', 2.6, k => k.RAMAI(2.4)],
  ['Ketawa', 'ngakak', 'Ngakak', 'Tawa keras sampai napas habis', 2.2, k => { k.TAWA(260, 10, 0.17, 0.05, 0.98, 1000, 0.45); k.N(1.9, 0.3, 0.3, 1200); }],
  ['Ketawa', 'jahat', 'Muahaha jahat', 'Tawa jahat berat', 2.6, k => { k.HA(110, 0.05, 0.6, 0.45, 600); k.TAWA(130, 7, 0.26, 0.7, 0.96, 650, 0.45); }],
  ['Ketawa', 'cempreng', 'Hihihi cempreng', 'Tawa kecil melengking', 1.4, k => k.TAWA(620, 7, 0.13, 0.05, 1.01, 2200, 0.35)],
  ['Ketawa', 'bayi', 'Tawa bayi', 'Gemas, cocok momen lucu', 1.6, k => k.TAWA(480, 6, 0.2, 0.05, 1.03, 1600, 0.35)],
  ['Ketawa', 'kucing', 'Tawa kucing', 'Seperti meme kucing tertawa', 1.6, k => { for (let i = 0; i < 4; i++) k.T(700, 420, 0.05 + i * 0.32, 0.25, 'sawtooth', 0.22); }],
  ['Ketawa', 'tahan', 'Tawa ditahan', 'Pfft... nahan ketawa', 1.5, k => { k.N(0.05, 0.25, 0.4, 900, 'bandpass'); k.N(0.45, 0.2, 0.35, 900, 'bandpass'); k.TAWA(200, 3, 0.15, 0.8, 0.95, 700, 0.25); }],
  ['Ketawa', 'penyihir', 'Tawa penyihir', 'Hehehe nyaring dan panjang', 2.2, k => k.TAWA(520, 12, 0.15, 0.05, 1.005, 1800, 0.35)],
  ['Ketawa', 'robot', 'Tawa robot', 'Ha. Ha. Ha. datar', 1.6, k => { for (let i = 0; i < 4; i++) k.T(220, 220, 0.05 + i * 0.35, 0.22, 'square', 0.25); }],
  ['Ketawa', 'streamer', 'Tawa streamer', 'Tawa heboh naik turun', 2.4, k => { k.TAWA(300, 6, 0.15, 0.05, 1.06, 1300, 0.45); k.TAWA(420, 6, 0.15, 1, 0.94, 1500, 0.45); }],
  ['Reaksi', 'boom', 'Boom', 'Dentuman meme', 1.4, k => { k.T(90, 40, 0.02, 1.2, 'sine', 0.9); k.N(0.02, 0.4, 0.6, 400); }],
  ['Reaksi', 'bruh', 'Bruh', 'Suara berat kecewa', 1, k => { k.T(150, 95, 0.05, 0.7, 'sawtooth', 0.4); k.N(0.05, 0.2, 0.2, 800, 'bandpass'); }],
  ['Reaksi', 'hah', 'Hah?', 'Bingung, nada naik', 0.7, k => k.T(180, 360, 0.05, 0.45, 'sawtooth', 0.35)],
  ['Reaksi', 'wow', 'Wow', 'Kagum, nada melengkung', 1, k => { k.T(200, 420, 0.05, 0.35, 'sawtooth', 0.35); k.T(420, 260, 0.4, 0.4, 'sawtooth', 0.3); }],
  ['Reaksi', 'ehem', 'Ehem', 'Batuk kecil menyindir', 0.8, k => { k.N(0.05, 0.12, 0.5, 700, 'bandpass'); k.N(0.3, 0.18, 0.5, 600, 'bandpass'); }],
  ['Reaksi', 'tepuk', 'Tepuk tangan', 'Tepuk tangan ramai', 2.5, k => { for (let i = 0; i < 40; i++) k.N(Math.random() * 2.2, 0.05, 0.4, 2500, 'bandpass'); }],
  ['Reaksi', 'sorak', 'Sorakan', 'Penonton bersorak', 2.5, k => { k.N(0.05, 2.3, 0.35, 1200, 'bandpass'); for (let i = 0; i < 6; i++) k.T(300 + i * 40, 500 + i * 30, 0.1 + i * 0.1, 1.5, 'sawtooth', 0.05); }],
  ['Reaksi', 'nooo', 'Nooo', 'Tidaaak panjang turun', 1.6, k => k.T(330, 160, 0.05, 1.4, 'sawtooth', 0.35)],
  ['Reaksi', 'ding', 'Ding benar', 'Tanda benar', 0.9, k => { k.T(1320, 1320, 0.02, 0.6, 'sine', 0.4); k.T(1760, 1760, 0.08, 0.6, 'sine', 0.25); }],
  ['Reaksi', 'pop', 'Pop', 'Muncul tiba-tiba', 0.4, k => k.T(900, 200, 0.01, 0.12, 'sine', 0.6)],
  ['Kaget', 'dum', 'Dum dum dum', 'Kejutan dramatis', 2.4, k => { k.T(98, 98, 0.05, 0.35, 'sawtooth', 0.5); k.T(92, 92, 0.5, 0.35, 'sawtooth', 0.5); k.T(73, 73, 0.95, 1.3, 'sawtooth', 0.55); }],
  ['Kaget', 'jantung', 'Jantung berdetak', 'Deg-degan', 2.4, k => { for (let i = 0; i < 3; i++) { k.T(70, 40, 0.1 + i * 0.75, 0.15, 'sine', 0.8); k.T(70, 40, 0.3 + i * 0.75, 0.15, 'sine', 0.6); } }],
  ['Kaget', 'kaca', 'Kaca pecah', 'Prang!', 1.2, k => { k.N(0.02, 1, 0.6, 6000, 'highpass'); for (let i = 0; i < 12; i++) k.T(3000 + Math.random() * 4000, 0, 0.05 + Math.random() * 0.6, 0.15, 'sine', 0.12); }],
  ['Kaget', 'piring', 'Piring jatuh', 'Klontang!', 1.2, k => { for (let i = 0; i < 5; i++) k.T(1800 - i * 200, 1500 - i * 200, 0.05 + i * 0.13, 0.25, 'triangle', 0.3); }],
  ['Kaget', 'petir', 'Petir', 'Gelegar', 2, k => { k.N(0.02, 0.15, 0.9, 5000); k.N(0.1, 1.8, 0.6, 300); }],
  ['Kaget', 'dor', 'Dor!', 'Kaget pendek', 0.6, k => { k.N(0.01, 0.25, 0.9, 1500); k.T(120, 50, 0.01, 0.3, 'sine', 0.7); }],
  ['Kaget', 'rem', 'Rem mendadak', 'Ciiit!', 1.2, k => k.T(2400, 1800, 0.05, 1, 'sawtooth', 0.15)],
  ['Kaget', 'jerit', 'Jeritan pendek', 'Aaa! melengking', 0.9, k => k.T(900, 1200, 0.03, 0.7, 'sawtooth', 0.25)],
  ['Kaget', 'gong', 'Gong', 'Dengung panjang', 3, k => { k.T(110, 105, 0.02, 2.8, 'sine', 0.6); k.T(220, 210, 0.02, 2, 'sine', 0.25); k.T(330, 320, 0.02, 1.4, 'sine', 0.15); }],
  ['Kaget', 'cicit', 'Cicit kaget', 'Iiip! kecil', 0.4, k => k.T(1500, 2600, 0.02, 0.2, 'sine', 0.4)],
  ['Dramatis', 'zoomdra', 'Zoom dramatis', 'Nada naik tegang', 2, k => { k.T(200, 800, 0.05, 1.8, 'sawtooth', 0.25); k.N(0.05, 1.8, 0.2, 400, 'lowpass', 4000); }],
  ['Dramatis', 'tegang', 'Ketegangan', 'Senar bergetar', 3, k => { for (let i = 0; i < 3; i++) k.T(185 * (1 + i * 0.5), 0, 0.05, 2.8, 'sawtooth', 0.12); }],
  ['Dramatis', 'paparazzi', 'Kamera paparazzi', 'Cekrek cekrek', 1.6, k => { for (let i = 0; i < 6; i++) k.N(0.05 + i * 0.22, 0.06, 0.6, 3000, 'bandpass'); }],
  ['Dramatis', 'jam', 'Detak jam', 'Tik tok menunggu', 3, k => { for (let i = 0; i < 6; i++) k.T(i % 2 ? 1200 : 900, 0, 0.1 + i * 0.5, 0.05, 'square', 0.3); }],
  ['Dramatis', 'angin', 'Angin sepi', 'Hening canggung', 3, k => k.N(0.05, 2.9, 0.25, 600, 'bandpass', 900)],
  ['Dramatis', 'misteri', 'Nada misteri', 'Penasaran', 2.6, k => { [220, 261, 311, 392].forEach((f, i) => k.T(f, 0, 0.05 + i * 0.5, 1.2, 'triangle', 0.25)); }],
  ['Dramatis', 'lambat', 'Slow motion', 'Suara melambat', 2, k => k.T(400, 60, 0.05, 1.8, 'sawtooth', 0.3)],
  ['Dramatis', 'sirine', 'Sirine', 'Wiu wiu', 2.4, k => { for (let i = 0; i < 4; i++) k.T(i % 2 ? 1000 : 700, i % 2 ? 700 : 1000, i * 0.6, 0.6, 'sawtooth', 0.15); }],
  ['Dramatis', 'sedih', 'Nada sedih', 'Piano sedih', 3, k => { [392, 349, 311, 294].forEach((f, i) => k.T(f, 0, 0.05 + i * 0.6, 1.2, 'triangle', 0.3)); }],
  ['Dramatis', 'menang', 'Nada menang', 'Tadaa!', 1.8, k => { [523, 659, 784, 1046].forEach((f, i) => k.T(f, 0, 0.05 + i * 0.12, i === 3 ? 1.2 : 0.2, 'square', 0.18)); }],
  ['Kartun', 'boing', 'Boing', 'Memantul', 0.9, k => { const o = 0.05; for (let i = 0; i < 5; i++) k.T(300 + i * 60, 600 + i * 40, o + i * 0.12, 0.1, 'sine', 0.4 - i * 0.06); }],
  ['Kartun', 'badut', 'Klakson badut', 'Tet tot!', 1, k => { k.T(500, 480, 0.05, 0.3, 'sawtooth', 0.3); k.T(380, 360, 0.45, 0.4, 'sawtooth', 0.3); }],
  ['Kartun', 'peluit', 'Peluit naik turun', 'Suiit suuut', 1.4, k => { k.T(800, 2000, 0.05, 0.5, 'sine', 0.35); k.T(2000, 600, 0.6, 0.6, 'sine', 0.35); }],
  ['Kartun', 'jinjit', 'Langkah jinjit', 'Mengendap-endap', 2.2, k => { for (let i = 0; i < 6; i++) k.T(i % 2 ? 660 : 520, 0, 0.05 + i * 0.33, 0.12, 'triangle', 0.35); }],
  ['Kartun', 'kedip', 'Kedip', 'Ting! mata berkedip', 0.5, k => k.T(2400, 2400, 0.02, 0.3, 'sine', 0.3)],
  ['Kartun', 'peleset', 'Terpeleset', 'Wuuut gubrak', 1.4, k => { k.T(1200, 200, 0.05, 0.6, 'sine', 0.35); k.N(0.7, 0.4, 0.7, 500); }],
  ['Kartun', 'lompat', 'Lompat', 'Naik cepat', 0.5, k => k.T(300, 1200, 0.02, 0.3, 'square', 0.25)],
  ['Kartun', 'gigit', 'Gigit', 'Kraus!', 0.5, k => k.N(0.02, 0.2, 0.7, 3000, 'bandpass')],
  ['Kartun', 'swoosh', 'Swoosh', 'Lewat cepat', 0.7, k => k.N(0.02, 0.5, 0.5, 400, 'bandpass', 3000)],
  ['Kartun', 'balon', 'Balon kempes', 'Prrrt terbang', 1.6, k => { for (let i = 0; i < 20; i++) k.T(500 + Math.sin(i) * 200, 0, 0.05 + i * 0.07, 0.08, 'sawtooth', 0.15); }],
  ['Gagal', 'jangkrik', 'Jangkrik', 'Krik krik... hening', 2.4, k => { for (let t = 0.2; t < 2.2; t += 0.55) for (let j = 0; j < 3; j++) k.T(4400, 0, t + j * 0.06, 0.045, 'sine', 0.3); }],
  ['Gagal', 'trombon', 'Trombon sedih', 'Wah wah wah waaah', 2.4, k => { [233, 220, 207].forEach((f, i) => k.T(f, 0, 0.05 + i * 0.45, 0.4, 'sawtooth', 0.3)); k.T(196, 185, 1.4, 0.9, 'sawtooth', 0.3); }],
  ['Gagal', 'gameover', 'Game over', 'Nada kalah', 1.6, k => { [494, 440, 392, 330].forEach((f, i) => k.T(f, 0, 0.05 + i * 0.3, 0.28, 'square', 0.2)); }],
  ['Gagal', 'salah', 'Buzzer salah', 'Teeet!', 0.9, k => k.T(140, 140, 0.02, 0.7, 'square', 0.3)],
  ['Gagal', 'kentut', 'Kentut', 'Prrt', 0.9, k => { for (let i = 0; i < 10; i++) k.T(90 + Math.random() * 40, 0, 0.05 + i * 0.06, 0.07, 'sawtooth', 0.35); }],
  ['Gagal', 'sendok', 'Sendok jatuh', 'Kling kling', 1, k => { [3200, 2800, 3000].forEach((f, i) => k.T(f, 0, 0.05 + i * 0.18, 0.2, 'sine', 0.25)); }],
  ['Gagal', 'ban', 'Ban kempes', 'Pssssh', 1.6, k => k.N(0.05, 1.5, 0.4, 5000, 'highpass')],
  ['Gagal', 'turun', 'Nada turun', 'Piuuu gagal', 1, k => k.T(900, 120, 0.05, 0.9, 'sine', 0.35)],
  ['Gagal', 'error', 'Error', 'Bunyi error komputer', 0.8, k => { k.T(400, 0, 0.02, 0.15, 'square', 0.25); k.T(300, 0, 0.22, 0.3, 'square', 0.25); }],
  ['Gagal', 'lewat', 'Angin lewat', 'Wuuush kosong', 1.5, k => k.N(0.05, 1.4, 0.35, 300, 'bandpass', 1200)],
  ['Hewan', 'kambing', 'Kambing teriak', 'Mbeeek!', 1.2, k => { const o = ctx_ => 0; for (let i = 0; i < 14; i++) k.T(520 + (i % 2) * 60, 0, 0.05 + i * 0.07, 0.07, 'sawtooth', 0.3); }],
  ['Hewan', 'bebek', 'Bebek', 'Kwek kwek', 1, k => { k.T(700, 500, 0.05, 0.18, 'sawtooth', 0.3); k.T(700, 500, 0.35, 0.18, 'sawtooth', 0.3); }],
  ['Hewan', 'ayam', 'Ayam', 'Petok petok', 1.4, k => { for (let i = 0; i < 4; i++) k.T(900, 700, 0.05 + i * 0.25, 0.12, 'square', 0.2); }],
  ['Hewan', 'meong', 'Meong', 'Kucing mengeong', 1, k => { k.T(500, 900, 0.05, 0.3, 'sawtooth', 0.25); k.T(900, 450, 0.35, 0.45, 'sawtooth', 0.25); }],
  ['Hewan', 'guk', 'Guk guk', 'Anjing menggonggong', 1, k => { k.HA(300, 0.05, 0.18, 0.5, 700); k.HA(300, 0.4, 0.18, 0.5, 700); }],
  ['Hewan', 'babi', 'Babi', 'Ngok ngok', 1, k => { k.N(0.05, 0.2, 0.6, 500, 'bandpass'); k.N(0.4, 0.2, 0.6, 500, 'bandpass'); }],
  ['Hewan', 'sapi', 'Sapi', 'Mooo', 1.6, k => k.T(150, 110, 0.05, 1.4, 'sawtooth', 0.35)],
  ['Hewan', 'tokek', 'Tokek', 'To-kek!', 1, k => { k.T(400, 300, 0.05, 0.2, 'square', 0.3); k.T(300, 200, 0.4, 0.3, 'square', 0.3); }],
  ['Hewan', 'burung', 'Burung', 'Cuit cuit', 1, k => { for (let i = 0; i < 4; i++) k.T(2500, 4000, 0.05 + i * 0.2, 0.1, 'sine', 0.25); }],
  ['Hewan', 'kuda', 'Kuda', 'Hiiihiii', 1.6, k => { for (let i = 0; i < 10; i++) k.T(900 - i * 50, 0, 0.05 + i * 0.12, 0.1, 'sawtooth', 0.22); }]];
const KAT_SND = [...new Set(SND.map(x => x[0]))].concat('Punyaku');
const bufCache = {};
async function bufSuara(id) {
  if (bufCache[id]) return bufCache[id];
  const p = punyaku.find(x => x.id === id);
  if (p) return bufCache[id] = await audioCtx().decodeAudioData(await p.blob.arrayBuffer());
  const r = SND.find(x => x[1] === id); if (!r) throw new Error('suara');
  const ctx = new OfflineAudioContext(2, Math.ceil(44100 * r[4]), 44100), g = ctx.createGain(); g.gain.value = 0.8; g.connect(ctx.destination);
  r[5](suaraKit(ctx, g)); return bufCache[id] = await ctx.startRendering();
}
function putarBuf(b) { const c2 = audioCtx(), go = () => { const s = c2.createBufferSource(); s.buffer = b; s.connect(c2.destination); s.start(); }; c2.state === 'running' ? go() : c2.resume().then(go).catch(() => {}); }
function keWav(b) {
  const n = b.length, ch = b.numberOfChannels, L = b.getChannelData(0), R = ch > 1 ? b.getChannelData(1) : L, dv = new DataView(new ArrayBuffer(44 + n * 4));
  const w = (o, s) => [...s].forEach((c2, i) => dv.setUint8(o + i, c2.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, b.sampleRate, true); dv.setUint32(28, b.sampleRate * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 4, true);
  for (let i = 0, o = 44; i < n; i++, o += 4) { dv.setInt16(o, Math.max(-1, Math.min(1, L[i])) * 32767, true); dv.setInt16(o + 2, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  return new Uint8Array(dv.buffer);
}
/* suara punyaku: tersimpan di perangkat (IndexedDB) */
let punyaku = [];
const db = () => new Promise((ok, no) => { const r = indexedDB.open('clipperku', 1); r.onupgradeneeded = () => r.result.createObjectStore('suara', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const dbAksi = (mode, fn) => db().then(d => new Promise((ok, no) => { const t = d.transaction('suara', mode), st = t.objectStore('suara'), r = fn(st); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }));
dbAksi('readonly', st => st.getAll()).then(a => punyaku = a || []).catch(() => {});
e.fSuara.onchange = async () => {
  const f = e.fSuara.files[0]; e.fSuara.value = ''; if (!f) return;
  if (f.size > 5 * 1024 * 1024) return galatE('File suara maksimal 5 MB.');
  try { const x = { id: 'p' + Date.now(), nama: f.name.replace(/\.[^.]+$/, '').slice(0, 40), blob: f }; await bufSuaraCoba(x); await dbAksi('readwrite', st => st.put(x)); punyaku.push(x); katSnd = 'Punyaku'; panelSuara(); pesan('Suara tersimpan di perangkat ini.'); }
  catch (er) { galatE('File itu tidak bisa dibaca sebagai suara.'); }
};
async function bufSuaraCoba(x) { await audioCtx().decodeAudioData(await x.blob.arrayBuffer()); }

/* ---------- waktu gabungan ---------- */
const durK = k => k.out - k.in;
const lamaTr = i => S.tr[i] && S.tr[i] !== 'none' ? Math.min(TD, durK(S.klip[i]) / 2, durK(S.klip[i + 1]) / 2) : 0;
function awal() { const a = []; let t = 0; S.klip.forEach((k, i) => { a.push(t); t += durK(k) - (i < S.klip.length - 1 ? lamaTr(i) : 0); }); return a; }
const total = () => { const a = awal(); return S.klip.length ? a[a.length - 1] + durK(S.klip[S.klip.length - 1]) : 0; };
function klipDi(g) { const a = awal(); let i = 0; for (let j = 0; j < a.length; j++) if (g >= a[j] - 1e-6) i = j; return { i, lokal: g - a[i] }; }

/* ---------- tambah video ---------- */
async function tambahKlip(blob, nama, kartu) {
  const url = URL.createObjectURL(blob), v = document.createElement('video'); v.preload = 'metadata'; v.src = url;
  const d = await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('lama')), 15000); v.onloadedmetadata = () => { clearTimeout(t); ok(v.duration); }; v.onerror = () => { clearTimeout(t); no(new Error('rusak')); }; });
  if (!isFinite(d) || d <= 0) throw new Error('kosong');
  if (!S.klip.length && v.videoWidth) aturRasio(v.videoWidth, v.videoHeight);
  if (S.klip.length) S.tr.push('none');
  S.klip.push({ id: nid++, sumber: url, blob, nama: (nama || 'video').slice(0, 30), in: 0, out: d });
  const st = awal()[S.klip.length - 1];   // kartu info dari Cari otomatis ikut pindah ke garis waktu Edit
  (kartu || []).forEach(k => S.kartu.push({ u: nid++, a: +(st + k.t).toFixed(2), b: +(st + Math.min(k.t + k.d, d)).toFixed(2), jenis: k.jenis, isi: k.isi.slice() }));
  gambarStrip(); if (S.klip.length === 1) await lompat(0); bukaAlat(alatAktif);
}
e.eBerkas.onchange = async () => {
  const fs = [...e.eBerkas.files]; e.eBerkas.value = ''; galatE('');
  for (const f of fs) { if (!/^video\//.test(f.type) && !/\.(mp4|mov|m4v|webm)$/i.test(f.name)) { galatE('Ada file yang bukan video, dilewati.'); continue; }
    try { eStat('Membuka ' + f.name + '...', 0); await tambahKlip(f, f.name.replace(/\.[^.]+$/, '')); } catch (er) { galatE('Video ' + f.name + ' tidak bisa dibuka.'); } }
  eStat('');
};

/* ---------- strip klip ---------- */
function gambarStrip() {
  const a = awal();
  e.strip.innerHTML = S.klip.map((k, i) => '<button type="button" class="kl' + (i === pilih && pilihSb < 0 ? ' on' : '') + '" data-k="' + i + '"><span>' + (i + 1) + '</span><small>' + esc(k.nama.slice(0, 9)) + '<br>' + fmt1(durK(k)) + '</small></button>' +
    (i < S.klip.length - 1 ? '<button type="button" class="sb' + (pilihSb === i ? ' on' : '') + '" data-s="' + i + '" aria-label="Sambungan ' + (i + 1) + ' ke ' + (i + 2) + ': ' + esc(namaTr(S.tr[i])) + '">' + (S.tr[i] === 'none' ? '⇄' : '✦') + '</button>' : '')).join('') +
    '<button type="button" class="tambah" id="btnTambah" aria-label="Tambah video">+</button>';
  e.eInfo.textContent = S.klip.length ? S.klip.length + ' klip · ' + fmt1(total()) + ' · ' + (e.eInfo.dataset.r || '9:16') : 'Belum ada video';
  e.btnSimpanEdit.disabled = !S.klip.length; e.eKosong.hidden = !!S.klip.length; e.layar.hidden = !S.klip.length;
}
e.strip.onclick = ev => {
  const t = ev.target.closest('button'); if (!t) return;
  if (t.id === 'btnTambah') return e.eBerkas.click();
  if (t.dataset.k != null) { pilih = +t.dataset.k; pilihSb = -1; lompat(awal()[pilih] + 0.01); if (alatAktif === 'transisi') bukaAlat('potong'); }
  if (t.dataset.s != null) { pilihSb = +t.dataset.s; lompat(Math.max(0, awal()[pilihSb + 1] - 1)); bukaAlat('transisi'); }
  gambarStrip(); bukaAlat(alatAktif);
};

/* ---------- pemutar pratinjau ---------- */
const ctxL = e.lapis.getContext('2d');
function aturRasio(w, h) { [EW, EH] = ukuranDari(w, h); e.lapis.width = EW; e.lapis.height = EH; e.layar.style.aspectRatio = EW + ' / ' + EH; e.layar.classList.toggle('lebar', EW > EH); e.eInfo.dataset.r = EW > EH ? '16:9' : EW < EH ? '9:16' : '1:1'; }
function gambarLapis() {
  ctxL.clearRect(0, 0, EW, EH);
  const s = S.subs.find(x => gWaktu >= x.a && gWaktu < x.b); if (s) gambarSub(ctxL, s, gWaktu);
  S.kartu.forEach(k => { if (gWaktu >= k.a && gWaktu < k.b) gambarKartu(ctxL, k, gWaktu); });
  gambarWm(ctxL, gWaktu, alatAktif === 'watermark' && !main);
}
function segarE() {
  try { efekTr(); } catch (er) {}
  const tt = total(); e.eTot.textContent = fmt1(tt); e.eJam.textContent = fmt1(gWaktu);
  const p = tt ? gWaktu / tt * 1000 : 0; e.eRng.value = p; e.eRng.style.setProperty('--p', p / 10 + '%');
  e.ePlay.classList.toggle('main', main); e.ePlay.querySelector('use').setAttribute('href', main ? '#i-pause' : '#i-play');
  gambarLapis();
}
function pasangVideo(i, lokal) {
  const k = S.klip[i]; if (!k) return Promise.resolve();
  return new Promise(ok => {
    const set = () => { e.ev.currentTime = k.in + Math.max(0, Math.min(lokal, durK(k) - 0.01)); };
    if (e.ev.dataset.src !== k.sumber) { e.ev.dataset.src = k.sumber; e.ev.src = k.sumber; e.ev.onloadedmetadata = () => { e.ev.onloadedmetadata = null; set(); ok(); }; }
    else { set(); ok(); }
  });
}
let klipMain = 0, sudahBunyi = new Set();
async function lompat(g) { gWaktu = Math.max(0, Math.min(g, total())); const { i, lokal } = klipDi(gWaktu); klipMain = i; await pasangVideo(i, lokal); segarE(); }
function jeda() { main = false; e.ev.pause(); e.ev2.pause(); segarE(); }
/* ---------- pratinjau transisi: video ke-2 di atas video utama, digerakkan dengan CSS ---------- */
e.ev2 = $('ev2');
const gayaTr = (id, p) => {   // [gaya video keluar, gaya video masuk] — tiruan mendekati hasil akhir ffmpeg
  const q = 1 - p, pc = x => (x * 100).toFixed(1) + '%', A = {}, B = { opacity: 1 };
  const geser = (x, y) => { B.transform = 'translate(' + pc(x * q) + ',' + pc(y * q) + ')'; A.transform = 'translate(' + pc(-x * p) + ',' + pc(-y * p) + ')'; };
  if (/^(fade|dissolve|distance)$/.test(id)) B.opacity = p;
  else if (id === 'fadeblack') { A.filter = 'brightness(' + Math.max(0, 1 - 2 * p) + ')'; B.opacity = p > .5 ? 1 : 0; B.filter = 'brightness(' + Math.max(0, 2 * p - 1) + ')'; }
  else if (id === 'fadewhite') { A.filter = 'brightness(' + (1 + 4 * Math.min(p, .5)) + ')'; B.opacity = p > .5 ? 1 : 0; B.filter = 'brightness(' + (1 + 4 * Math.max(0, 1 - p) ) + ')'; }
  else if (id === 'fadegrays') { A.filter = 'grayscale(' + Math.min(1, 2 * p) + ')'; B.opacity = p; B.filter = 'grayscale(' + q + ')'; }
  else if (/^(slide|smooth)left$/.test(id)) geser(1, 0); else if (/^(slide|smooth)right$/.test(id)) geser(-1, 0);
  else if (/^(slide|smooth)up$/.test(id)) geser(0, 1); else if (/^(slide|smooth)down$/.test(id)) geser(0, -1);
  else if (/^(wipeleft|hlslice|hlwind)$/.test(id)) B.clipPath = 'inset(0 0 0 ' + pc(q) + ')';
  else if (/^(wiperight|hrslice|hrwind)$/.test(id)) B.clipPath = 'inset(0 ' + pc(q) + ' 0 0)';
  else if (/^(wipeup|vuslice)$/.test(id)) B.clipPath = 'inset(' + pc(q) + ' 0 0 0)';
  else if (/^(wipedown|vdslice)$/.test(id)) B.clipPath = 'inset(0 0 ' + pc(q) + ' 0)';
  else if (/^(wipetl|diagtl)$/.test(id)) B.clipPath = 'polygon(0 0,' + pc(2 * p) + ' 0,0 ' + pc(2 * p) + ')';
  else if (/^(wipebr|diagbr)$/.test(id)) B.clipPath = 'polygon(100% 100%,' + pc(1 - 2 * p) + ' 100%,100% ' + pc(1 - 2 * p) + ')';
  else if (id === 'wipetr') B.clipPath = 'polygon(100% 0,' + pc(1 - 2 * p) + ' 0,100% ' + pc(2 * p) + ')';
  else if (id === 'wipebl') B.clipPath = 'polygon(0 100%,' + pc(2 * p) + ' 100%,0 ' + pc(1 - 2 * p) + ')';
  else if (/^circle(open|crop)$/.test(id)) B.clipPath = 'circle(' + pc(p * .75) + ' at 50% 50%)';
  else if (id === 'circleclose') { A.clipPath = 'circle(' + pc(q * .75) + ' at 50% 50%)'; A.zIndex = 2; }
  else if (id === 'rectcrop' || id === 'vertopen') B.clipPath = id === 'rectcrop' ? 'inset(' + pc(q / 2) + ')' : 'inset(0 ' + pc(q / 2) + ')';
  else if (id === 'vertclose') { A.clipPath = 'inset(0 ' + pc(p / 2) + ')'; A.zIndex = 2; }
  else if (id === 'horzopen') B.clipPath = 'inset(' + pc(q / 2) + ' 0)';
  else if (id === 'horzclose') { A.clipPath = 'inset(' + pc(p / 2) + ' 0)'; A.zIndex = 2; }
  else if (id === 'zoomin') { A.transform = 'scale(' + (1 + p) + ')'; A.opacity = q; B.opacity = p; }
  else if (id === 'radial') B.maskImage = B.webkitMaskImage = 'conic-gradient(#000 ' + (p * 360).toFixed(0) + 'deg, transparent 0)';
  else if (id === 'pixelize' || id === 'hblur') { const k = 1 - Math.abs(2 * p - 1); A.filter = 'blur(' + (k * 14).toFixed(1) + 'px)'; B.filter = A.filter; B.opacity = p > .5 ? 1 : 0; }
  else if (id === 'squeezeh') { A.transform = 'scaleX(' + Math.max(.01, 1 - 2 * p) + ')'; B.transform = 'scaleX(' + Math.max(.01, 2 * p - 1) + ')'; B.opacity = p > .5 ? 1 : 0; }
  else if (id === 'squeezev') { A.transform = 'scaleY(' + Math.max(.01, 1 - 2 * p) + ')'; B.transform = 'scaleY(' + Math.max(.01, 2 * p - 1) + ')'; B.opacity = p > .5 ? 1 : 0; }
  else B.opacity = p;
  return [A, B];
};
const KOSONG = { opacity: '', transform: '', filter: '', clipPath: '', maskImage: '', webkitMaskImage: '', zIndex: '' };
function efekTr() {
  const a = awal(); let j = -1;
  for (let i = 0; i < S.klip.length - 1; i++) { const D = lamaTr(i); if (D && gWaktu >= a[i + 1] && gWaktu < a[i + 1] + D && klipMain === i) { j = i; break; } }
  if (j < 0) { if (!e.ev2.hidden) { e.ev2.hidden = true; e.ev2.pause(); Object.assign(e.ev.style, KOSONG); Object.assign(e.ev2.style, KOSONG); } return; }
  const k = S.klip[j + 1], D = lamaTr(j), p = Math.max(0, Math.min(1, (gWaktu - a[j + 1]) / D)), t = k.in + (gWaktu - a[j + 1]);
  if (e.ev2.dataset.src !== k.sumber) { e.ev2.dataset.src = k.sumber; e.ev2.src = k.sumber; }
  if (Math.abs(e.ev2.currentTime - t) > 0.25) try { e.ev2.currentTime = t; } catch (er) {}
  if (main && e.ev2.paused) e.ev2.play().catch(() => {}); if (!main && !e.ev2.paused) e.ev2.pause();
  e.ev2.hidden = false; const [A, B] = gayaTr(S.tr[j], p);
  Object.assign(e.ev.style, KOSONG, A); Object.assign(e.ev2.style, KOSONG, B);
}
async function putarE() {
  if (!S.klip.length) return;
  if (main) return jeda();
  if (gWaktu >= total() - 0.05) await lompat(0);
  main = true; sudahBunyi = new Set(S.suara.filter(x => x.t < gWaktu).map(x => x.u)); audioCtx().resume?.();
  try { await e.ev.play(); } catch (er) { main = false; }
  segarE(); requestAnimationFrame(langkah);
}
async function langkah() {
  if (!main) return;
  const k = S.klip[klipMain], a = awal();
  if (e.ev.currentTime >= k.out - 0.03 || e.ev.ended) {
    if (klipMain >= S.klip.length - 1) { gWaktu = total(); return jeda(); }
    klipMain++; await pasangVideo(klipMain, a[klipMain] < gWaktu ? gWaktu - a[klipMain] : 0); try { await e.ev.play(); } catch (er) {}
  }
  gWaktu = a[klipMain] + (e.ev.currentTime - S.klip[klipMain].in);
  for (const s of S.suara) if (s.t <= gWaktu && !sudahBunyi.has(s.u)) { sudahBunyi.add(s.u); bufSuara(s.id).then(putarBuf).catch(() => {}); }
  segarE(); requestAnimationFrame(langkah);
}
e.ePlay.onclick = putarE;
/* geser dengan magnet: menempel ke awal klip, sambungan, subtitle, suara, titik watermark (dan bergetar) */
let magnetTerakhir = -1;
const titikMagnet = () => [...awal(), total(), ...S.subs.flatMap(s => [s.a, s.b]), ...S.suara.map(s => s.t), ...S.wm.kunci.map(k => k.t), ...S.kartu.map(k => k.a)];
e.eRng.oninput = () => {
  if (main) jeda();
  let g = +e.eRng.value / 1000 * total(); const jarak = Math.max(0.12, total() * 0.012);
  const m = titikMagnet().find(x => Math.abs(x - g) < jarak);
  if (m != null) { g = m; if (m !== magnetTerakhir) { magnetTerakhir = m; getar(12); } } else magnetTerakhir = -1;
  lompat(g);
};
const geserE = d => { if (main) jeda(); lompat(gWaktu + d); getar(8); };

/* ---------- alat ---------- */
function bukaAlat(a) {
  alatAktif = a; e.alat.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a === a));
  e.layar.classList.toggle('seret', a === 'watermark');
  ({ potong: panelPotong, transisi: panelTransisi, subtitle: panelSubtitle, suara: panelSuara, watermark: panelWm, info: panelInfo })[a](); segarE();
}
e.alat.onclick = ev => { const b = ev.target.closest('button'); if (b) bukaAlat(b.dataset.a); };
const P = h => e.panel.innerHTML = h;
const IK = id => '<svg><use href="#' + id + '"/></svg>';
function panelPotong() {
  if (!S.klip.length) return P('<h3>Potong</h3><p class="muted">Tambah video dulu dengan tombol + di atas.</p>');
  const { i } = klipDi(gWaktu);
  P('<h3>Potong klip ' + (i + 1) + '</h3><div class="baris3"><button class="btn ghost small" id="pMun" aria-label="Mundur 1 frame">' + IK('i-prev') + '</button><button class="btn gold small" id="pPot">' + IK('i-cut') + '<span>Potong di sini</span></button><button class="btn ghost small" id="pMaj" aria-label="Maju 1 frame">' + IK('i-next') + '</button></div>' +
    '<div class="dua"><button class="btn ghost small" id="pNaik"><span>Pindah ke kiri</span></button><button class="btn ghost small" id="pTurun"><span>Pindah ke kanan</span></button></div>' +
    '<button class="btn ghost small merahbtn" id="pHapus"><span>Hapus klip ' + (i + 1) + '</span></button>' +
    '<p class="muted kecil">Potong di awal dan akhir bagian jelek, ketuk potongannya di baris atas, lalu tekan Hapus.</p>');
  tahan($('pMun'), () => geserE(-1 / 30)); tahan($('pMaj'), () => geserE(1 / 30));
  $('pPot').onclick = () => {
    const { i, lokal } = klipDi(gWaktu), k = S.klip[i], t = k.in + lokal;
    if (t - k.in < 0.15 || k.out - t < 0.15) return pesan('Terlalu dekat dengan ujung klip.');
    S.klip.splice(i, 1, { ...k, id: nid++, out: t }, { ...k, id: nid++, in: t }); S.tr.splice(i, 0, 'none'); pilih = i + 1; getar(20, $('pPot')); gambarStrip(); panelPotong(); segarE();
  };
  const tukar = d => { const i = pilih, j = i + d; if (j < 0 || j >= S.klip.length) return; [S.klip[i], S.klip[j]] = [S.klip[j], S.klip[i]]; pilih = j; gambarStrip(); lompat(awal()[j] + 0.01).then(panelPotong); };
  $('pNaik').onclick = () => tukar(-1); $('pTurun').onclick = () => tukar(1);
  $('pHapus').onclick = () => {
    const { i } = klipDi(gWaktu); S.klip.splice(i, 1); S.tr.splice(Math.max(0, i - (i === S.klip.length ? 1 : 0)), 1); if (!S.klip.length) S.tr = [];
    pilih = Math.min(i, S.klip.length - 1); gambarStrip(); lompat(S.klip.length ? awal()[Math.max(0, pilih)] : 0).then(panelPotong); getar(20);
  };
}
function panelTransisi() {
  if (S.klip.length < 2) return P('<h3>Transisi</h3><p class="muted">Butuh minimal 2 klip. Tambah video dengan tombol + di atas.</p>');
  if (pilihSb < 0) pilihSb = 0;
  const kat = TR.find(x => x[0] === katTr) || TR[0];
  P('<h3>Sambungan klip ' + (pilihSb + 1) + ' → ' + (pilihSb + 2) + ': ' + esc(namaTr(S.tr[pilihSb])) + '</h3><div class="chips">' + TR.map(([n]) => '<button class="chip2' + (n === katTr ? ' on' : '') + '" data-c="' + n + '">' + n + '</button>').join('') + '</div>' +
    '<div class="daftar2">' + kat[1].map(([id, n, d]) => '<div class="br' + (S.tr[pilihSb] === id ? ' on' : '') + '"><button class="bulat" data-coba="' + id + '" aria-label="Coba ' + n + '">' + IK('i-play') + '</button><span class="tx"><b>' + n + '</b><small>' + d + '</small></span><button class="kecilbtn' + (S.tr[pilihSb] === id ? ' on' : '') + '" data-t="' + id + '">' + (S.tr[pilihSb] === id ? 'Dipakai' : 'Pakai') + '</button></div>').join('') + '</div>' +
    '<button class="btn ghost small" id="trSemua"><span>Pakai di semua sambungan</span></button><p class="muted kecil">Tekan ▶ untuk mencoba di video. Bentuk di pratinjau mendekati hasil akhir.</p>');
  e.panel.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { katTr = b.dataset.c; panelTransisi(); });
  e.panel.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { clearTimeout(tCoba); S.tr[pilihSb] = b.dataset.t; getar(10); gambarStrip(); panelTransisi(); segarE(); });
  $('trSemua').onclick = () => { S.tr = S.tr.map(() => S.tr[pilihSb]); gambarStrip(); pesan('Dipakai di semua sambungan.'); };
  e.panel.querySelectorAll('[data-coba]').forEach(b => b.onclick = () => cobaTr(b.dataset.coba));
}
/* coba transisi: putar 1 detik sebelum sambungan sampai 1,5 detik sesudahnya, lalu kembali ke pilihan semula */
let tCoba = 0;
async function cobaTr(id) {
  const j = pilihSb, lama = S.tr[j]; clearTimeout(tCoba); if (main) jeda();
  S.tr[j] = id; const a = awal(); getar(10); e.prev.scrollIntoView({ behavior: 'smooth', block: 'start' });   // video pratinjau harus kelihatan saat mencoba
  await lompat(Math.max(0, a[j + 1] - 1)); await putarE();
  tCoba = setTimeout(() => { jeda(); S.tr[j] = lama; segarE(); }, 2600);
}
function panelSubtitle() {
  P('<div class="dua"><button class="btn gold small" id="sAuto"><span>Buat otomatis</span></button><button class="btn ghost small" id="sTambah"><span>+ Ketik di detik ini</span></button></div>' +
    '<div class="daftar2" id="sList">' + (S.subs.length ? S.subs.map((s, i) => '<div class="sub-r"><span>' + fmt1(s.a) + '</span><input class="isian s" data-i="' + i + '" value="' + esc(s.teks) + '" maxlength="120" aria-label="Teks subtitle ' + (i + 1) + '"><button class="hapus" data-h="' + i + '" aria-label="Hapus subtitle ' + (i + 1) + '">' + IK('i-x') + '</button></div>').join('') : '<p class="muted kecil">Belum ada subtitle.</p>') + '</div>' +
    '<h3>Gaya</h3><div class="chips">' + Object.entries(GAYA).map(([k, n]) => '<button class="gaya' + (S.gaya === k ? ' on' : '') + '" data-g="' + k + '"><i class="g-' + k + '">Halo</i>' + n + '</button>').join('') + '</div>' +
    '<div class="chips">' + [['Atas', 0.2], ['Tengah', 0.5], ['Bawah', 0.78]].map(([n, v]) => '<button class="chip2' + (S.posSub === v ? ' on' : '') + '" data-p="' + v + '">' + n + '</button>').join('') + '</div>');
  e.panel.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { S.gaya = b.dataset.g; panelSubtitle(); segarE(); });
  e.panel.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { S.posSub = +b.dataset.p; panelSubtitle(); segarE(); });
  $('sList').oninput = ev => { const i = ev.target.dataset.i; if (i != null) { S.subs[+i].teks = ev.target.value; S.subs[+i].kata = null; segarE(); } };
  $('sList').onclick = ev => { const b = ev.target.closest('[data-h]'); if (b) { S.subs.splice(+b.dataset.h, 1); panelSubtitle(); segarE(); } else { const r = ev.target.closest('.sub-r'); if (r && ev.target.tagName !== 'INPUT') lompat(S.subs[+r.querySelector('input').dataset.i].a); } };
  $('sTambah').onclick = () => { if (!S.klip.length) return; const a = gWaktu, b = Math.min(total(), a + 2); S.subs.push({ a, b, teks: 'Ketik teks di sini', kata: null }); S.subs.sort((x, y) => x.a - y.a); panelSubtitle(); segarE(); };
  $('sAuto').onclick = subOtomatis;
}
function panelSuara() {
  const isi = katSnd === 'Punyaku' ? punyaku.map(p => [p.id, p.nama, 'Suara milikmu']) : SND.filter(x => x[0] === katSnd).map(x => [x[1], x[2], x[3]]);
  P('<h3>Pasang di detik ' + fmt1(gWaktu) + '</h3><div class="chips">' + KAT_SND.map(n => '<button class="chip2' + (n === katSnd ? ' on' : '') + '" data-c="' + n + '">' + n + '</button>').join('') + '</div>' +
    '<div class="daftar2">' + (isi.length ? isi.map(([id, n, d]) => '<div class="br"><button class="bulat" data-d="' + id + '" aria-label="Dengarkan ' + esc(n) + '">' + IK('i-play') + '</button><span class="tx"><b>' + esc(n) + '</b><small>' + esc(d) + '</small></span><button class="kecilbtn" data-p="' + id + '" data-n="' + esc(n) + '">Pasang</button></div>').join('') : '<p class="muted kecil">Belum ada suara milikmu.</p>') + '</div>' +
    (katSnd === 'Punyaku' ? '<button class="btn ghost small" id="sndTambah"><span>+ Tambah suara sendiri (MP3)</span></button>' : '') +
    (S.suara.length ? '<h3>Terpasang</h3><div class="chips">' + S.suara.map((s, i) => '<button class="chip2" data-x="' + i + '">' + fmt1(s.t) + ' · ' + esc(s.nama) + ' ✕</button>').join('') + '</div>' : ''));
  e.panel.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { katSnd = b.dataset.c; panelSuara(); });
  e.panel.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { audioCtx().resume().catch(() => {});   // nyalakan suara TEPAT saat disentuh (aturan HP)
    bufSuara(b.dataset.d).then(putarBuf).catch(() => galatE('Suara gagal diputar. Pastikan HP tidak dalam mode senyap.')); });
  e.panel.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { if (!S.klip.length) return pesan('Tambah video dulu.'); S.suara.push({ u: nid++, t: +gWaktu.toFixed(2), id: b.dataset.p, nama: b.dataset.n }); getar(15); panelSuara(); pesan(b.dataset.n + ' dipasang di ' + fmt1(gWaktu)); });
  e.panel.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { S.suara.splice(+b.dataset.x, 1); panelSuara(); });
  const t = $('sndTambah'); if (t) t.onclick = () => e.fSuara.click();
}
function panelWm() {
  P('<input class="isian s" id="wTeks" placeholder="Teks watermark, mis. @nyalakan.ai" maxlength="40" value="' + esc(S.wm.teks) + '">' +
    '<div class="dua"><button class="btn ghost small" id="wLogo"><span>' + (S.wm.logoImg ? 'Ganti logo' : '+ Pilih logo') + '</span></button><button class="btn ghost small" id="wHapusLogo"' + (S.wm.logoImg ? '' : ' disabled') + '><span>Hapus logo</span></button></div>' +
    '<label class="muted kecil labelrng">Transparan<input class="rng" id="wAlfa" type="range" min="20" max="100" value="' + Math.round(S.wm.alfa * 100) + '"></label>' +
    '<h3>Posisi (tahan & geser watermark di video)</h3><div class="chips">' + S.wm.kunci.map((k, i) => '<button class="chip2' + (k === kunciAktif(gWaktu) ? ' on' : '') + '" data-k="' + i + '">' + fmt1(k.t) + (i ? ' ✕' : '') + '</button>').join('') + '</div>' +
    '<button class="btn ghost small" id="wPindah"><span>+ Pindah posisi mulai detik ' + fmt1(gWaktu) + '</span></button><p class="muted kecil">Kalau watermark menutupi gambar di detik tertentu: putar ke detik itu, tekan tombol di atas, lalu geser watermark ke tempat kosong.</p>');
  $('wTeks').oninput = ev => { S.wm.teks = ev.target.value; simpanWm(); segarE(); };
  $('wAlfa').oninput = ev => { S.wm.alfa = +ev.target.value / 100; simpanWm(); segarE(); };
  $('wLogo').onclick = () => e.fLogo.click();
  $('wHapusLogo').onclick = () => { S.wm.logoImg = null; S.wm.logo = null; panelWm(); segarE(); };
  $('wPindah').onclick = () => { const t = +gWaktu.toFixed(2), k = kunciAktif(t); if (Math.abs(k.t - t) < 0.2) return pesan('Sudah ada titik di detik ini. Geser saja watermark-nya.'); S.wm.kunci.push({ t, x: k.x, y: k.y }); S.wm.kunci.sort((a, b) => a.t - b.t); getar(15); panelWm(); segarE(); };
  e.panel.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const i = +b.dataset.k; if (i && confirmHapusKunci(i)) return; lompat(S.wm.kunci[i].t).then(panelWm); });
}
/* ---------- kartu info (muncul bergerak di layar) ---------- */
const JENIS = { banding: ['Perbandingan', 'Rp16.000 | = | $1'], angka: ['Angka naik', '1.000.000 | penonton'], poin: ['Daftar poin', 'Judul | poin 1 | poin 2'], kata: ['Kata meletup', 'WOW'] };
let jenisBaru = 'banding';
function kotakBulat(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function hurufPas(ctx, teks, berat, ukuran, maks) { let u = ukuran; do { ctx.font = berat + ' ' + u + 'px ' + FONT; } while (ctx.measureText(teks).width > maks && (u -= 2) > 14); }
function gambarKartu(ctx, k, t) {
  const p = Math.min(1, Math.max(0, (t - k.a) / 0.36)), e2 = 1 - Math.pow(1 - p, 3), keluar = Math.min(1, Math.max(0, (k.b - t) / 0.2)), isi = k.isi;
  ctx.save(); ctx.globalAlpha = Math.min(e2, keluar); ctx.translate(EW / 2, EH * 0.3 + (1 - e2) * 60); ctx.scale(0.8 + 0.2 * e2, 0.8 + 0.2 * e2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (k.jenis === 'kata') {
    hurufPas(ctx, isi[0], '900', 96, 640); ctx.lineJoin = 'round'; ctx.lineWidth = 16; ctx.strokeStyle = '#111'; ctx.strokeText(isi[0], 0, 0); ctx.fillStyle = '#FFD23F'; ctx.fillText(isi[0], 0, 0);
    ctx.restore(); return;
  }
  const h = k.jenis === 'poin' ? 90 + 60 * (isi.length - 1) : 170;
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.fillStyle = 'rgba(255,255,255,.96)'; kotakBulat(ctx, -310, -h / 2, 620, h, 28); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#FF8A5B'; kotakBulat(ctx, -310, -h / 2, 12, h, 6); ctx.fill(); ctx.fillStyle = '#16161B';
  if (k.jenis === 'banding') {
    hurufPas(ctx, isi[0] || '', '800', 46, 250); ctx.fillText(isi[0] || '', -165, 0); hurufPas(ctx, isi[2] || '', '800', 46, 250); ctx.fillText(isi[2] || '', 165, 0);
    ctx.font = '900 48px ' + FONT; ctx.fillStyle = '#FF8A5B'; ctx.fillText(isi[1] || 'vs', 0, 0);
  } else if (k.jenis === 'angka') {
    const m = (isi[0] || '').match(/^(\D*)([\d.,]+)(.*)$/), n = m ? +m[2].replace(/[.,]/g, '') : NaN;
    const tampil = m && isFinite(n) && n < 1e12 ? m[1] + Math.round(n * e2).toLocaleString('id-ID') + m[3] : isi[0] || '';   // angka berjalan naik
    hurufPas(ctx, tampil, '900', 72, 560); ctx.fillText(tampil, 0, -18); ctx.font = '700 30px ' + FONT; ctx.fillStyle = '#555'; ctx.fillText(isi[1] || '', 0, 46);
  } else {
    ctx.textAlign = 'left'; hurufPas(ctx, isi[0] || '', '900', 40, 540); ctx.fillText(isi[0] || '', -270, -h / 2 + 50);
    isi.slice(1).forEach((x, i) => { hurufPas(ctx, '• ' + x, '700', 34, 540); ctx.fillText('• ' + x, -270, -h / 2 + 110 + 60 * i); });
  }
  ctx.restore();
}
function panelInfo() {
  P('<h3>Kartu info</h3><div class="chips">' + Object.entries(JENIS).map(([k, [n]]) => '<button class="chip2' + (k === jenisBaru ? ' on' : '') + '" data-j="' + k + '">' + n + '</button>').join('') + '</div>' +
    '<button class="btn ghost small" id="kTambah"><span>+ Kartu di detik ' + fmt1(gWaktu) + '</span></button>' +
    '<div class="daftar2" id="kList">' + (S.kartu.length ? S.kartu.map((k, i) => '<div class="sub-r kartu-r"><span>' + fmt1(k.a) + '</span><input class="isian s" data-i="' + i + '" value="' + esc(k.isi.join(' | ')) + '" maxlength="100" aria-label="Isi kartu ' + (i + 1) + '"><button class="hapus" data-h="' + i + '" aria-label="Hapus kartu ' + (i + 1) + '">' + IK('i-x') + '</button></div>').join('') : '<p class="muted kecil">Belum ada kartu. Kartu dari Cari otomatis muncul di sini.</p>') + '</div>' +
    '<p class="muted kecil">Pisahkan isi dengan tanda | . Ketuk jam untuk lompat ke kartu. Angka dari AI (mis. kurs) bisa salah atau sudah lama, cek dulu.</p>');
  e.panel.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { jenisBaru = b.dataset.j; panelInfo(); });
  $('kTambah').onclick = () => { if (!S.klip.length) return pesan('Tambah video dulu.'); const a = +gWaktu.toFixed(2); S.kartu.push({ u: nid++, a, b: +Math.min(total(), a + 2.5).toFixed(2), jenis: jenisBaru, isi: JENIS[jenisBaru][1].split(' | ') }); S.kartu.sort((x, y) => x.a - y.a); getar(15); panelInfo(); segarE(); };
  $('kList').oninput = ev => { const i = ev.target.dataset.i; if (i != null) { S.kartu[+i].isi = ev.target.value.split('|').map(x => x.trim()).filter(Boolean).slice(0, 4); if (!S.kartu[+i].isi.length) S.kartu[+i].isi = [' ']; segarE(); } };
  $('kList').onclick = ev => { const b = ev.target.closest('[data-h]'); if (b) { S.kartu.splice(+b.dataset.h, 1); panelInfo(); segarE(); } else { const r = ev.target.closest('.kartu-r'); if (r && ev.target.tagName !== 'INPUT') lompat(S.kartu[+r.querySelector('input').dataset.i].a + 0.4); } };
}
function confirmHapusKunci(i) { if (Math.abs(S.wm.kunci[i].t - gWaktu) < 0.05) { S.wm.kunci.splice(i, 1); panelWm(); segarE(); return true; } return false; }
e.fLogo.onchange = () => {
  const f = e.fLogo.files[0]; e.fLogo.value = ''; if (!f) return;
  if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 3 * 1024 * 1024) return galatE('Logo harus PNG, JPG, atau WebP, maksimal 3 MB.');
  const img = new Image(); img.onload = () => { S.wm.logoImg = img; S.wm.logo = f; panelWm(); segarE(); }; img.onerror = () => galatE('Logo tidak bisa dibuka.'); img.src = URL.createObjectURL(f);
};
/* seret watermark di video */
let seret = null;
const posKanvas = ev => { const r = e.lapis.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width * EW, y: (ev.clientY - r.top) / r.height * EH }; };
e.lapis.addEventListener('pointerdown', ev => {
  if (alatAktif !== 'watermark') return; const p = posKanvas(ev), kotak = gambarWm(ctxL, gWaktu, false); segarE();
  if (kotak && p.x > kotak.x - 30 && p.x < kotak.x + kotak.w + 30 && p.y > kotak.y - 30 && p.y < kotak.y + kotak.h + 30) { if (main) jeda(); seret = { dx: p.x - (kotak.x + kotak.w / 2), dy: p.y - (kotak.y + kotak.h / 2) }; e.lapis.setPointerCapture(ev.pointerId); }
});
e.lapis.addEventListener('pointermove', ev => {
  if (!seret) return; const p = posKanvas(ev), k = kunciAktif(gWaktu);
  let x = (p.x - seret.dx) / EW, y = (p.y - seret.dy) / EH;
  for (const m of [0.1, 0.5, 0.9]) { if (Math.abs(x - m) < 0.02) x = m; if (Math.abs(y - m) < 0.015) y = m; }   // magnet ke pinggir dan tengah
  if ((x === 0.5 || y === 0.9 || y === 0.1) && (k.x !== x || k.y !== y)) getar(6);
  k.x = Math.max(0, Math.min(1, x)); k.y = Math.max(0, Math.min(1, y)); segarE();
});
['pointerup', 'pointercancel'].forEach(n => e.lapis.addEventListener(n, () => seret = null));

/* ---------- ffmpeg: siapkan file sumber ---------- */
let logFF = '';
async function tulisSumber(sudah) {
  for (const k of S.klip) if (!sudah[k.sumber]) {
    const nama = 'src' + Object.keys(sudah).length + '.mp4'; await ff.writeFile(nama, new Uint8Array(await k.blob.arrayBuffer()));
    logFF = ''; await ff.exec(['-hide_banner', '-i', nama]).catch(() => {}); sudah[k.sumber] = { nama, suara: /Audio:/.test(logFF) };
  }
  return sudah;
}
async function normalkan(sumber, suaraSaja, p0, p1) {
  const keluar = [];
  for (let i = 0; i < S.klip.length; i++) {
    const k = S.klip[i], s = sumber[k.sumber], d = durK(k).toFixed(3), out = (suaraSaja ? 'na' : 'n') + i + (suaraSaja ? '.m4a' : '.mp4');
    eStat((suaraSaja ? 'Mengambil suara klip ' : 'Menyiapkan klip ') + (i + 1) + ' dari ' + S.klip.length + '...', p0 + (p1 - p0) * i / S.klip.length);
    const masuk = ['-ss', '' + k.in, '-t', d, '-i', s.nama]; let diam2 = [];
    if (!s.suara) { await ff.writeFile('diam' + i + '.wav', keWav(new AudioBuffer({ length: Math.ceil(44100 * (+d + 0.5)), sampleRate: 44100, numberOfChannels: 2 }))); diam2 = ['-i', 'diam' + i + '.wav']; }
    if (suaraSaja) await jalan([...masuk, ...diam2, '-map', s.suara ? '0:a:0' : '1:a:0', '-ac', '1', '-ar', '16000', '-c:a', 'aac', '-b:a', '48k', '-t', d, out]);
    else await jalan([...masuk, ...diam2, '-map', '0:v:0', '-map', s.suara ? '0:a:0' : '1:a:0', '-vf', pasVF() + ',fps=30', '-af', 'aresample=44100', '-t', d, ...KELUAR, out]);
    keluar.push(out);
  }
  return keluar;
}
/* rangkai: concat untuk "langsung", xfade/acrossfade untuk transisi */
function rangkai(n, suaraSaja) {
  const f = []; for (let i = 0; i < n; i++) { if (!suaraSaja) f.push('[' + i + ':v]settb=AVTB,fps=30,format=yuv420p[v' + i + ']'); f.push('[' + i + ':a]aformat=sample_rates=' + (suaraSaja ? 16000 : 44100) + ':channel_layouts=' + (suaraSaja ? 'mono' : 'stereo') + '[a' + i + ']'); }
  let vl = '[v0]', al = '[a0]', len = durK(S.klip[0]);
  for (let i = 1; i < n; i++) {
    const tr = S.tr[i - 1], D = lamaTr(i - 1);
    if (!D) { if (!suaraSaja) f.push(vl + '[v' + i + ']concat=n=2:v=1:a=0[x' + i + ']'); f.push(al + '[a' + i + ']concat=n=2:v=0:a=1[y' + i + ']'); len += durK(S.klip[i]); }
    else { if (!suaraSaja) f.push(vl + '[v' + i + ']xfade=transition=' + tr + ':duration=' + D.toFixed(3) + ':offset=' + (len - D).toFixed(3) + '[x' + i + ']'); f.push(al + '[a' + i + ']acrossfade=d=' + D.toFixed(3) + '[y' + i + ']'); len += durK(S.klip[i]) - D; }
    vl = '[x' + i + ']'; al = '[y' + i + ']';
  }
  return { f, vl, al };
}
async function siapFF() { await siapkanFF(); if (!ff._log) { ff.on('log', ({ message }) => logFF += message + '\n'); ff._log = 1; } }
async function bersihFF() { try { for (const f of await ff.listDir('/')) if (!f.isDir) await ff.deleteFile(f.name); } catch (er) {} }

/* ---------- subtitle otomatis ---------- */
async function subOtomatis() {
  if (!S.klip.length) return pesan('Tambah video dulu.');
  if (!pin) return galatE('Isi PIN dulu di menu Clipper supaya subtitle otomatis bisa dipakai.');
  const b = $('sAuto'); sibuk(b, true, 'Mendengarkan...'); galatE('');
  try {
    await siapFF(); const src = await tulisSumber({}), na = await normalkan(src, true, 0.05, 0.4), r = rangkai(na.length, true);
    eStat('Menggabungkan suara...', 0.45);
    await jalan([...na.flatMap(x => ['-i', x]), '-filter_complex', r.f.join(';'), '-map', r.al, '-c:a', 'aac', '-b:a', '48k', 'suara.m4a']);
    const data = await ff.readFile('suara.m4a'); if (data.length > 20 * 1024 * 1024) throw new Error('Suara video terlalu panjang untuk subtitle otomatis.');
    eStat('Mengubah suara jadi tulisan...', 0.7);
    const fd = new FormData(); fd.append('file', new Blob([data.buffer], { type: 'audio/mp4' }), 'a.m4a');
    const res = await fetch(WORKER + '/transkrip', { method: 'POST', headers: { 'X-PIN': pin }, body: fd }), d = await res.json().catch(() => ({ ok: false }));
    if (!d.ok) throw new Error(d.pesan || 'Subtitle otomatis gagal.');
    const potong = [];  // pecah kalimat panjang jadi maksimal 5 kata supaya enak dibaca di HP
    for (const s of d.data) { const kata = s.kata && s.kata.length ? s.kata : null;
      if (kata && kata.length > 5) for (let i = 0; i < kata.length; i += 5) { const g = kata.slice(i, i + 5); potong.push({ a: g[0].a, b: g[g.length - 1].b, teks: g.map(x => x.w.trim()).join(' '), kata: g }); }
      else potong.push({ a: s.a, b: s.b, teks: s.teks, kata }); }
    S.subs = potong.filter(s => s.teks); eStat('Subtitle selesai. Ketuk kalimat untuk mengubah.', 1); setTimeout(() => eStat(''), 2500);
    panelSubtitle(); segarE();
  } catch (er) { eStat(''); galatE(er.message === 'Failed to fetch' ? 'Koneksi terputus. Cek internet lalu coba lagi.' : er.message); }
  finally { await bersihFF(); const b2 = $('sAuto'); if (b2) sibuk(b2, false); }
}

/* ---------- simpan video akhir ---------- */
const kePng = async kanvas => new Uint8Array(await (await new Promise(r => kanvas.toBlob(r, 'image/png'))).arrayBuffer());
async function simpanEdit() {
  if (!S.klip.length) return; jeda(); galatE(''); e.eHasil.innerHTML = '';
  sibuk(e.btnSimpanEdit, true, 'Memproses...');
  try {
    await siapFF(); eStat('Menyiapkan...', 0.03);
    const src = await tulisSumber({}), nv = await normalkan(src, false, 0.05, 0.55), n = nv.length, r = rangkai(n, false), masuk = nv.flatMap(x => ['-i', x]);
    let idx = n, vl = r.vl; const kan = document.createElement('canvas'); kan.width = EW; kan.height = EH; const cx = kan.getContext('2d');
    eStat('Menyiapkan subtitle dan watermark...', 0.6);
    const lapisan = [];   // [mulai, selesai, gambar]
    for (const s of S.subs) {
      if (S.gaya === 'menyala') { const kt = s.kata && s.kata.length ? s.kata : s.teks.split(/\s+/).map((w, i, a) => ({ a: s.a + (s.b - s.a) * i / a.length, b: s.a + (s.b - s.a) * (i + 1) / a.length }));
        for (const k of kt) { cx.clearRect(0, 0, EW, EH); gambarSub(cx, s, (k.a + k.b) / 2); lapisan.push([k.a, k.b, await kePng(kan)]); } }
      else { cx.clearRect(0, 0, EW, EH); gambarSub(cx, s, s.a); lapisan.push([s.a, s.b, await kePng(kan)]); }
    }
    for (const k of S.kartu) {   // kartu info: 4 gambar untuk gerakan muncul, lalu gambar penuh
      const titik = [0.09, 0.18, 0.27, 0.36];
      for (let j = 0; j < titik.length; j++) { cx.clearRect(0, 0, EW, EH); gambarKartu(cx, k, k.a + titik[j]); lapisan.push([k.a + (j ? titik[j - 1] : 0), Math.min(k.b, k.a + titik[j]), await kePng(kan)]); }
      cx.clearRect(0, 0, EW, EH); gambarKartu(cx, k, (k.a + k.b) / 2); lapisan.push([k.a + 0.36, k.b, await kePng(kan)]);
    }
    if (S.wm.teks || S.wm.logoImg) for (let i = 0; i < S.wm.kunci.length; i++) { const k = S.wm.kunci[i], b = S.wm.kunci[i + 1] ? S.wm.kunci[i + 1].t : total() + 1; cx.clearRect(0, 0, EW, EH); gambarWm(cx, k.t, false); lapisan.push([k.t, b, await kePng(kan)]); }
    for (const L of lapisan) { const nama = 'L' + idx + '.png'; await ff.writeFile(nama, L[2]); masuk.push('-i', nama);
      r.f.push(vl + '[' + idx + ':v]overlay=0:0:enable=\'between(t,' + L[0].toFixed(3) + ',' + L[1].toFixed(3) + ')\'[o' + idx + ']'); vl = '[o' + idx + ']'; idx++; }
    let al = r.al;
    if (S.suara.length) { const lbl = [];
      for (const s of S.suara) { const nama = 'S' + idx + '.wav'; await ff.writeFile(nama, keWav(await bufSuara(s.id))); masuk.push('-i', nama); const ms = Math.round(s.t * 1000);
        r.f.push('[' + idx + ':a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=' + ms + '|' + ms + '[s' + idx + ']'); lbl.push('[s' + idx + ']'); idx++; }
      r.f.push(al + lbl.join('') + 'amix=inputs=' + (lbl.length + 1) + ':duration=first:dropout_transition=0,volume=' + (lbl.length + 1) + '[am]'); al = '[am]'; }
    eStat('Membuat video akhir... (bagian paling lama)', 0.7);
    ff.on('progress', pr); logFF = '';
    try { await jalan([...masuk, '-filter_complex', r.f.join(';'), '-map', vl, '-map', al, ...KELUAR, '-movflags', '+faststart', 'hasil.mp4']); }
    catch (er) { const m = logFF.match(/transition[^\n]*?'?(\w+)'?/i); throw new Error(m && /not|invalid|unable/i.test(logFF) ? 'Ada transisi yang belum didukung alat pemotong ini. Ganti dengan transisi lain (mis. Fade), lalu simpan lagi.' : 'Video gagal dibuat. Coba kurangi jumlah klip atau subtitle, lalu simpan lagi.'); }
    ff.off('progress', pr);
    const data = await ff.readFile('hasil.mp4'), blob = new Blob([data.buffer], { type: 'video/mp4' }), u = URL.createObjectURL(blob), nama = 'ClipperKu_' + new Date().toISOString().slice(0, 16).replace(/\D/g, '') + '.mp4';
    e.eHasil.innerHTML = '<div class="hasilv"><h3>Video siap · ' + (blob.size / 1048576).toFixed(1) + ' MB</h3><video src="' + u + '" controls playsinline></video><a class="btn gold" href="' + u + '" download="' + nama + '"><svg><use href="#i-down"/></svg><span>Unduh ke galeri</span></a>' +
      (iOS ? '<p class="kecil">Di iPhone/iPad: putar videonya, tekan Bagikan, lalu Simpan Video.</p>' : '') + '</div>';
    eStat('Berhasil! Video siap diunduh.', 1); clearTimeout(tLamaE); e.eHasil.scrollIntoView({ behavior: 'smooth' });
  } catch (er) { try { ff.off('progress', pr); } catch (x) {} eStat(''); galatE(er.message || 'Gagal membuat video.'); }
  finally { await bersihFF(); sibuk(e.btnSimpanEdit, false); }
}
function pr({ progress }) { if (progress > 0 && progress <= 1) eStat('Membuat video akhir... ' + Math.round(progress * 100) + '%', 0.7 + 0.29 * progress); }
e.btnSimpanEdit.onclick = simpanEdit;
gambarStrip(); bukaAlat('potong');
