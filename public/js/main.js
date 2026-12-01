// Entry point: decides what to show (login vs app) and switches between views.
import { initAuth, currentUser } from './auth.js';
import { initPlayer, refreshPlayerData, playSaved } from './player.js';
import { initLibrary, loadLibrary } from './library.js';
import { initMix, loadMix } from './mix.js';
import { loadStats } from './stats.js';
import { showError } from './ui.js';

const views = ['player', 'library', 'mix', 'stats'];
const loaders = { player: refreshPlayerData, library: loadLibrary, mix: () => loadMix(), stats: loadStats };

function showView(name, load = true) {
  for (const view of views) {
    document.getElementById(`${view}-view`).hidden = view !== name;
  }
  for (const link of document.querySelectorAll('#main-nav button')) {
    link.setAttribute('aria-current', link.dataset.view === name ? 'page' : 'false');
  }
  if (load) loaders[name]();
}

function setUser(user) {
  document.getElementById('auth-view').hidden = Boolean(user);
  document.getElementById('app').hidden = !user;
  document.getElementById('user-box').hidden = !user;
  document.getElementById('main-nav').hidden = !user;
  document.getElementById('username').textContent = user ? user.username : '';
  if (user) showView('player');
}

for (const button of document.querySelectorAll('#main-nav button')) {
  button.addEventListener('click', () => showView(button.dataset.view));
}

initAuth(setUser);
initPlayer();
initLibrary({
  onMix: (id) => { showView('mix', false); loadMix(id); },
  onPlay: (track) => { showView('player'); playSaved(track); },
});
initMix();

try {
  setUser(await currentUser());
} catch (error) {
  showError(error);
}
