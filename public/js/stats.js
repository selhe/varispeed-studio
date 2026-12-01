// Stats view: shows the statistics and regression computed by StatsService (PHP).
import { api } from './api.js';
import { el, showError } from './ui.js';
import { drawBars, drawScatter } from './charts.js';
import { formatRate, formatSemitones } from './varispeed.js';

export async function loadStats() {
  try {
    const s = await api.get('/stats');
    const cards = document.getElementById('stat-cards');
    const card = (label, value) => el('div', { className: 'card' }, el('span', { className: 'muted' }, label), el('strong', {}, value));
    if (s.plays === 0) {
      cards.replaceChildren(card('Plays', '0'), el('p', {}, 'Play some tracks from your library to see statistics.'));
    } else {
      cards.replaceChildren(
        card('Plays', s.plays),
        card('Average speed', `${formatRate(s.mean_rate)} (${formatSemitones(s.mean_rate)})`),
        card('Median speed', formatRate(s.median_rate)),
        card('Std. deviation', s.std_dev.toFixed(3)),
        card('Slowed / sped up', `${s.slowed_pct}% / ${s.sped_up_pct}%`),
      );
    }

    drawBars(document.getElementById('rate-chart'),
      s.rate_histogram.map((b) => ({ label: b.from.toFixed(1), value: b.count })));
    drawBars(document.getElementById('bpm-chart'),
      s.bpm_histogram.map((b) => ({ label: String(b.from), value: b.count })));

    const regressionText = document.getElementById('regression-text');
    const scatter = document.getElementById('regression-chart');
    if (s.regression) {
      const r = s.regression;
      const per10 = r.slope * 10;
      regressionText.textContent =
        `speed = ${r.intercept.toFixed(3)} ${r.slope >= 0 ? '+' : '−'} ${Math.abs(r.slope).toFixed(5)} × BPM   (r² = ${r.r2}). ` +
        `Every +10 BPM, you ${per10 < 0 ? 'slow tracks down' : 'speed tracks up'} by ${Math.abs(per10 * 100).toFixed(1)} percentage points.`;
      drawScatter(scatter, r.points.map((p) => ({ x: p.bpm, y: p.rate })), r, { xLabel: 'track BPM', yLabel: 'speed' });
    } else {
      regressionText.textContent = 'Need at least 3 plays of tracks with different BPMs.';
      scatter.getContext('2d').clearRect(0, 0, scatter.width, scatter.height);
    }

    document.querySelector('#top-table tbody').replaceChildren(...s.top_tracks.map((t) => el('tr', {},
      el('td', {}, t.title, el('div', { className: 'muted' }, t.artist || '—')),
      el('td', { className: 'num' }, t.plays),
      el('td', { className: 'num' }, formatRate(t.favourite_rate)),
    )));
  } catch (error) {
    showError(error);
  }
}
