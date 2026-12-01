// Mix view: shows the results of the two PHP algorithms (beat-match ranking and set ordering).
import { api } from './api.js';
import { el, showError } from './ui.js';
import { formatRate, formatSemitones } from './varispeed.js';

const matchForm = document.getElementById('match-form');
const matchBody = document.querySelector('#match-table tbody');
const setList = document.getElementById('set-tracks');
const setForm = document.getElementById('set-form');
const setBody = document.querySelector('#set-table tbody');

export function initMix() {
  matchForm.addEventListener('submit', (event) => { event.preventDefault(); findMatches(); });
  matchForm.elements.rate.addEventListener('input', () => {
    document.getElementById('match-rate-value').textContent = formatRate(matchForm.elements.rate.value);
  });
  setForm.addEventListener('submit', orderSet);
}

/** Fills the track pickers (only tracks with a BPM can be beat-matched) */
export async function loadMix(selectedId = null) {
  try {
    const { items } = await api.get('/tracks', { sort: 'title', per_page: 100 });
    const usable = items.filter((t) => t.bpm !== null);
    matchForm.elements.track.replaceChildren(...usable.map((t) =>
      el('option', { value: t.id, selected: t.id === selectedId }, `${t.title} — ${t.bpm} BPM`)));
    setList.replaceChildren(...usable.map((t) => el('li', {},
      el('label', {}, el('input', { type: 'checkbox', name: 'track_ids', value: t.id }), ` ${t.title} (${t.bpm} BPM)`))));
    if (selectedId) await findMatches();
  } catch (error) {
    showError(error);
  }
}

async function findMatches() {
  try {
    const f = matchForm.elements;
    const data = await api.get(`/mix/matches/${f.track.value}`, { rate: f.rate.value, max_shift: f.max_shift.value });
    document.getElementById('match-summary').textContent =
      `"${data.source.title}" at ${formatRate(data.source.rate)} plays at ${data.source.effective_bpm} BPM. ` +
      `${data.matches.length} track(s) can follow it within ±${data.max_shift} semitones.`;
    matchBody.replaceChildren(...data.matches.map((m) => el('tr', {},
      el('td', {}, el('strong', {}, m.title), el('div', { className: 'muted' }, m.artist || '—')),
      el('td', { className: 'num' }, m.bpm),
      el('td', { className: 'num' }, formatRate(m.rate)),
      el('td', { className: 'num' }, formatSemitones(m.rate)),
      el('td', {}, m.relation),
      el('td', {}, el('meter', { min: 0, max: 100, value: m.score, title: `${m.score}/100` }), ` ${m.score}`),
    )));
    if (data.matches.length === 0) {
      matchBody.replaceChildren(el('tr', {}, el('td', { colSpan: 6 }, 'No track is close enough. Try a larger maximum shift.')));
    }
  } catch (error) {
    showError(error);
  }
}

async function orderSet(event) {
  event.preventDefault();
  const ids = [...setForm.querySelectorAll('input[name=track_ids]:checked')].map((box) => Number(box.value));
  try {
    const data = await api.post('/mix/order', { track_ids: ids }, { loading: 'Optimising the order…' });
    const saved = data.original_shift - data.total_shift;
    document.getElementById('set-summary').textContent =
      `Total pitch shift: ${data.total_shift} semitones (in the order you picked: ${data.original_shift}, ` +
      `${saved > 0 ? `${saved.toFixed(2)} less` : 'already optimal'}).`;
    setBody.replaceChildren(...data.steps.map((step, i) => el('tr', {},
      el('td', { className: 'num' }, i + 1),
      el('td', {}, step.title),
      el('td', { className: 'num' }, step.bpm),
      el('td', { className: 'num' }, i === 0 ? 'start' : formatRate(step.rate)),
      el('td', { className: 'num' }, i === 0 ? '—' : formatSemitones(step.rate)),
      el('td', {}, i === 0 ? '—' : step.relation),
    )));
  } catch (error) {
    showError(error);
  }
}
