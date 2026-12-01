// Library view: search, filter by tag, sort, paginate, edit and delete tracks.
import { api } from './api.js';
import { el, showStatus, showError, formValues, parseTags } from './ui.js';
import { formatDuration } from './varispeed.js';
import { savedHashes, removeAudio } from './audio-cache.js';

const form = document.getElementById('library-filters');
const tbody = document.querySelector('#library-table tbody');
const pageInfo = document.getElementById('page-info');
const prev = document.getElementById('page-prev');
const next = document.getElementById('page-next');
const dialog = document.getElementById('edit-dialog');
const editForm = document.getElementById('edit-form');

let page = 1;
let pages = 1;
let searchTimer = null;
let openMix = () => {};   // set by main.js: switches to the Mix view
let openPlayer = () => {};   // set by main.js: plays a saved track on the Player page
let saved = new Set();       // hashes of audio files stored in this browser

export function initLibrary({ onMix, onPlay }) {
  openMix = onMix;
  openPlayer = onPlay;
  // typing waits 300 ms before searching, so we don't send a request per keystroke
  form.elements.q.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { page = 1; loadLibrary(); }, 300);
  });
  form.elements.tag.addEventListener('change', () => { page = 1; loadLibrary(); });
  form.elements.sort.addEventListener('change', () => { page = 1; loadLibrary(); });
  form.addEventListener('submit', (event) => { event.preventDefault(); page = 1; loadLibrary(); });
  prev.addEventListener('click', () => { if (page > 1) { page--; loadLibrary(); } });
  next.addEventListener('click', () => { if (page < pages) { page++; loadLibrary(); } });

  editForm.addEventListener('submit', saveEdit);
  document.getElementById('edit-cancel').addEventListener('click', () => dialog.close());
}

export async function loadLibrary() {
  try {
    const filters = formValues(form);
    const [data, tags, hashes] = await Promise.all([
      api.get('/tracks', { ...filters, page }),
      api.get('/tags', null, { loading: false }),
      savedHashes(),
    ]);
    saved = hashes;
    page = data.page;
    pages = data.pages;
    renderTagOptions(tags.tags, filters.tag);
    renderRows(data.items);
    pageInfo.textContent = `Page ${data.page} of ${data.pages} · ${data.total} track${data.total === 1 ? '' : 's'}`;
    prev.disabled = page <= 1;
    next.disabled = page >= pages;
  } catch (error) {
    showError(error);
  }
}

function renderTagOptions(tags, selected) {
  form.elements.tag.replaceChildren(
    el('option', { value: '' }, 'All tags'),
    ...tags.map((t) => el('option', { value: t.name, selected: t.name === selected }, `${t.name} (${t.tracks})`)),
  );
}

function renderRows(tracks) {
  if (tracks.length === 0) {
    tbody.replaceChildren(el('tr', {}, el('td', { colSpan: 5 }, 'No tracks yet. Open an audio file on the Player page and click "Add track".')));
    return;
  }
  tbody.replaceChildren(...tracks.map((track) => el('tr', {},
    el('td', {}, el('strong', {}, track.title), el('div', { className: 'muted' }, track.artist || '—')),
    el('td', { className: 'num' }, track.bpm ?? '—'),
    el('td', { className: 'num' }, formatDuration(track.duration_sec)),
    el('td', {}, track.tags.map((t) => el('span', { className: 'tag' }, t))),
    el('td', { className: 'actions' },
      el('button', {
        type: 'button',
        onclick: () => openPlayer(track),
        disabled: !saved.has(track.file_hash),
        title: saved.has(track.file_hash) ? 'Play the copy saved in this browser' : 'Open this file once on the Player page to save it here',
      }, '▶ Play'),
      el('button', { type: 'button', onclick: () => openMix(track.id), disabled: track.bpm === null }, 'Find mixes'),
      el('button', { type: 'button', onclick: () => openEdit(track) }, 'Edit'),
      el('button', { type: 'button', className: 'danger', onclick: () => deleteTrack(track) }, 'Delete'),
    ),
  )));
}

function openEdit(track) {
  editForm.elements.id.value = track.id;
  editForm.elements.title.value = track.title;
  editForm.elements.artist.value = track.artist;
  editForm.elements.bpm.value = track.bpm ?? '';
  editForm.elements.tags.value = track.tags.join(', ');
  dialog.showModal();
}

async function saveEdit(event) {
  event.preventDefault();
  const values = formValues(editForm);
  try {
    const data = await api.put(`/tracks/${values.id}`, {
      title: values.title, artist: values.artist, bpm: values.bpm, tags: parseTags(values.tags),
    }, { loading: 'Saving…' });
    dialog.close();
    await loadLibrary();
    showStatus(data.message, 'success');
  } catch (error) {
    showError(error);   // dialog stays open so the user can fix the input
  }
}

async function deleteTrack(track) {
  if (!confirm(`Delete "${track.title}"? Its listening history is deleted too.`)) return;
  try {
    const data = await api.delete(`/tracks/${track.id}`, { loading: 'Deleting…' });
    await removeAudio(track.file_hash);   // also forget the saved audio in this browser
    await loadLibrary();
    showStatus(data.message, 'success');
  } catch (error) {
    showError(error);
  }
}
