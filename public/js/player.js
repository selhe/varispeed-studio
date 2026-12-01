// Player view: load a local file (or the demo loop), detect its tempo,
// play it with varispeed, save presets, and add the file to the library.
import { api } from './api.js';
import { el, showStatus, showError, formValues, parseTags } from './ui.js';
import { detectBpm } from './bpm.js';
import { sha256, renderDemoLoop, renderAtRate } from './audio-files.js';
import { saveAudio, loadAudio } from './audio-cache.js';
import { drawWaveform, drawLine } from './charts.js';
import { formatSemitones, formatRate, formatDuration } from './varispeed.js';

const audio = document.getElementById('audio');
const fileInput = document.getElementById('file-input');
const rateInput = document.getElementById('rate');
const waveform = document.getElementById('waveform');
const tempoChart = document.getElementById('tempo-chart');
const addForm = document.getElementById('add-track-form');
const presetList = document.getElementById('preset-list');
const presetForm = document.getElementById('preset-form');

// what is loaded right now
const current = { file: null, hash: '', buffer: null, track: null, detected: null, objectUrl: '' };
let presets = [];
let regression = null;   // from the stats page: predicts a speed from a BPM
let loggedThisPlay = false;

export function initPlayer() {
  // varispeed = change speed WITHOUT keeping the pitch (like a tape or turntable)
  audio.preservesPitch = false;
  audio.mozPreservesPitch = false;
  audio.webkitPreservesPitch = false;

  fileInput.addEventListener('change', () => fileInput.files[0] && loadFile(fileInput.files[0]));
  document.getElementById('demo-loop').addEventListener('click', loadDemo);
  rateInput.addEventListener('input', () => setRate(Number(rateInput.value)));
  document.getElementById('rate-reset').addEventListener('click', () => setRate(1));
  document.getElementById('download').addEventListener('click', downloadAtRate);
  document.getElementById('bpm-double').addEventListener('click', () => adjustDetected(2));
  document.getElementById('bpm-half').addEventListener('click', () => adjustDetected(0.5));
  addForm.addEventListener('submit', addToLibrary);
  presetForm.addEventListener('submit', savePreset);

  audio.addEventListener('play', logPlay);
  audio.addEventListener('ended', () => { loggedThisPlay = false; });
  audio.addEventListener('timeupdate', () => current.buffer && drawWaveform(waveform, current.buffer, audio.currentTime / audio.duration));
  waveform.addEventListener('click', (event) => {
    if (!current.buffer || !audio.duration) return;
    audio.currentTime = (event.offsetX / waveform.clientWidth) * audio.duration;   // click to seek
  });
  setRate(1);
}

/** Called after login: load presets and the regression line for speed suggestions */
export async function refreshPlayerData() {
  try {
    const [presetData, stats] = await Promise.all([
      api.get('/presets', null, { loading: false }),
      api.get('/stats', null, { loading: false }),
    ]);
    presets = presetData.presets;
    regression = stats.regression;
    renderPresets();
    renderTrackInfo();
  } catch (error) {
    showError(error);
  }
}

async function loadDemo() {
  try {
    showStatus('Rendering the demo loop…', 'loading');
    await loadFile(await renderDemoLoop(96));
  } catch (error) {
    showError(error);
  }
}

/** Library "Play" button: plays the copy saved in this browser */
export async function playSaved(track) {
  const file = await loadAudio(track.file_hash);
  if (!file) {
    showStatus(`"${track.title}" isn't saved in this browser yet. Open the file once with "Open an audio file".`, 'error');
    return;
  }
  await loadFile(file);
}

/** Saves the loaded song, played at the current speed, as a WAV file */
async function downloadAtRate() {
  if (!current.buffer) return;
  const button = document.getElementById('download');
  const rate = Number(rateInput.value);
  const name = (current.track ? current.track.title : current.file.name.replace(/\.[^.]+$/, ''))
    .replace(/[\\/:*?"<>|]/g, '_');   // characters not allowed in file names
  button.disabled = true;
  showStatus(`Rendering at ${formatRate(rate)}… (long songs take a few seconds)`, 'loading');
  try {
    const wav = await renderAtRate(current.buffer, rate);
    const link = el('a', { href: URL.createObjectURL(wav), download: `${name} (${rate.toFixed(2)}x).wav` });
    document.body.append(link);
    link.click();                                     // starts the browser download
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    showStatus(`Downloaded "${link.download}" (${(wav.size / 1048576).toFixed(1)} MB).`, 'success');
  } catch (error) {
    showStatus('Could not render the file. Try a shorter song or reload the page.', 'error');
  } finally {
    button.disabled = false;
  }
}

/** Hash, decode and analyse a local audio file; it never leaves the browser */
async function loadFile(file) {
  try {
    showStatus(`Analysing "${file.name}"…`, 'loading');
    const bytes = await file.arrayBuffer();
    const hash = await sha256(bytes);
    const context = new AudioContext();
    const buffer = await context.decodeAudioData(bytes.slice(0));   // decode a copy; decoding detaches the buffer
    context.close();

    if (current.objectUrl) URL.revokeObjectURL(current.objectUrl);
    Object.assign(current, { file, hash, buffer, track: null, detected: null, objectUrl: URL.createObjectURL(file) });
    audio.src = current.objectUrl;
    loggedThisPlay = false;

    current.detected = detectBpm(buffer);
    drawWaveform(waveform, buffer, 0);
    drawTempoCurve();

    // is this exact file already in the library?
    const { track } = await api.get('/tracks/lookup', { hash }, { loading: false });
    current.track = track;
    if (track) await saveAudio(hash, file);   // keep a copy in this browser for next time
    document.getElementById('player-empty').hidden = true;
    document.getElementById('player-loaded').hidden = false;
    renderTrackInfo();
    showStatus(track ? `Loaded "${track.title}" from your library.` : `Detected ${current.detected.bpm} BPM. Add it to your library to save plays.`, 'success');
  } catch (error) {
    showError(error.name === 'EncodingError' ? new Error('This file could not be decoded as audio.') : error);
  }
}

/** The track's BPM: the saved one if it's in the library, otherwise the detected one */
function baseBpm() {
  return current.track?.bpm ?? current.detected?.bpm ?? null;
}

function setRate(rate) {
  const clamped = Math.min(2, Math.max(0.5, rate));
  rateInput.value = clamped;
  audio.playbackRate = clamped;
  document.getElementById('rate-value').textContent = formatRate(clamped);
  document.getElementById('pitch-value').textContent = formatSemitones(clamped);
  const bpm = baseBpm();
  document.getElementById('effective-bpm').textContent = bpm ? `${(bpm * clamped).toFixed(1)} BPM` : '—';
  for (const button of presetList.querySelectorAll('button[data-rate]')) {
    button.setAttribute('aria-pressed', String(Math.abs(Number(button.dataset.rate) - clamped) < 0.001));
  }
}

function adjustDetected(factor) {
  if (!current.detected) return;
  current.detected.bpm = Math.round(current.detected.bpm * factor * 10) / 10;
  addForm.elements.bpm.value = current.detected.bpm;
  renderTrackInfo();
  drawTempoCurve();
}

function drawTempoCurve() {
  const { curve, bpm } = current.detected;
  drawLine(tempoChart, curve.map((p) => ({ x: p.bpm, y: p.strength })), { markX: bpm, xLabel: 'BPM', yLabel: 'beat strength' });
}

function renderTrackInfo() {
  if (!current.buffer) return;
  const { track, detected, file, buffer } = current;
  document.getElementById('now-title').textContent = track ? track.title : file.name;
  document.getElementById('now-artist').textContent = track ? track.artist || 'Unknown artist' : 'Not in your library yet';
  document.getElementById('now-duration').textContent = formatDuration(buffer.duration);
  document.getElementById('detected-bpm').textContent =
    `${detected.bpm} BPM (confidence ${Math.round(detected.confidence * 100)}%)`;
  document.getElementById('saved-bpm').textContent = track?.bpm ? `${track.bpm} BPM` : '—';

  // suggestion from the regression on the Stats page: rate = intercept + slope * bpm
  const suggestion = document.getElementById('suggestion');
  suggestion.replaceChildren();
  const bpm = baseBpm();
  if (regression && bpm) {
    const rate = Math.min(2, Math.max(0.5, regression.intercept + regression.slope * bpm));
    suggestion.append(
      `Your habits suggest ${formatRate(rate)} for a ${bpm} BPM track. `,
      el('button', { type: 'button', className: 'link', onclick: () => setRate(rate) }, 'Apply'),
    );
  }

  addForm.hidden = Boolean(track);
  if (!track) {
    addForm.elements.title.value = file.name.replace(/\.[^.]+$/, '');
    addForm.elements.bpm.value = detected.bpm;
  }
  setRate(Number(rateInput.value));
}

function renderPresets() {
  presetList.replaceChildren(...presets.map((preset) => el('li', {},
    el('button', {
      type: 'button',
      dataset: { rate: preset.rate },
      onclick: () => setRate(preset.rate),
      title: formatSemitones(preset.rate),
    }, `${preset.name} · ${formatRate(preset.rate)}`),
    el('button', {
      type: 'button',
      className: 'icon',
      'aria-label': `Delete preset ${preset.name}`,
      onclick: () => deletePreset(preset),
    }, '×'),
  )));
  setRate(Number(rateInput.value));
}

async function savePreset(event) {
  event.preventDefault();
  try {
    const data = await api.post('/presets', { name: presetForm.elements.name.value, rate: Number(rateInput.value) }, { loading: 'Saving preset…' });
    presets.push(data.preset);
    presets.sort((a, b) => a.rate - b.rate);
    presetForm.reset();
    renderPresets();
    showStatus(data.message, 'success');
  } catch (error) {
    showError(error);
  }
}

async function deletePreset(preset) {
  if (!confirm(`Delete the preset "${preset.name}"?`)) return;
  try {
    const data = await api.delete(`/presets/${preset.id}`, { loading: 'Deleting…' });
    presets = presets.filter((p) => p.id !== preset.id);
    renderPresets();
    showStatus(data.message, 'success');
  } catch (error) {
    showError(error);
  }
}

async function addToLibrary(event) {
  event.preventDefault();
  const values = formValues(addForm);
  try {
    const data = await api.post('/tracks', {
      title: values.title,
      artist: values.artist,
      bpm: values.bpm,
      tags: parseTags(values.tags),
      file_hash: current.hash,
      duration_sec: Math.round(current.buffer.duration * 100) / 100,
    }, { loading: 'Adding to library…' });
    current.track = data.track;
    const saved = await saveAudio(current.hash, current.file);
    addForm.reset();
    renderTrackInfo();
    showStatus(saved ? `${data.message} The audio is saved in this browser.` : data.message, 'success');
  } catch (error) {
    showError(error);
  }
}

/** Saves one play per press of Play (only for tracks in the library) */
async function logPlay() {
  if (!current.track || loggedThisPlay) return;
  loggedThisPlay = true;
  const rate = Number(rateInput.value);
  const preset = presets.find((p) => Math.abs(p.rate - rate) < 0.001);
  try {
    await api.post('/plays', { track_id: current.track.id, rate, preset_id: preset?.id ?? null }, { loading: false });
  } catch (error) {
    showError(error);
  }
}
