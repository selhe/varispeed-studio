// node test/bpm.test.mjs : checks detectBpm on synthetic drum patterns
import { detectBpm } from '../public/js/bpm.js';
function fakeBuffer(bpm, seconds = 20, sr = 44100, swingNoise = 0.02) {
  const data = new Float32Array(sr * seconds);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < data.length; i++) data[i] = rnd() * swingNoise;
  const beat = 60 / bpm;
  for (let t = 0; t < seconds; t += beat / 2) {
    const isBeat = Math.abs((t / beat) - Math.round(t / beat)) < 1e-6;
    const start = Math.floor(t * sr);
    for (let i = 0; i < 0.08 * sr && start + i < data.length; i++) {
      const env = Math.exp(-i / (0.02 * sr));
      data[start + i] += (isBeat ? 0.9 : 0.3) * env * Math.sin(2 * Math.PI * (isBeat ? 60 : 4000) * i / sr + (isBeat ? 0 : rnd()));
    }
  }
  return { sampleRate: sr, length: data.length, numberOfChannels: 1, getChannelData: () => data };
}
for (const bpm of [72, 90, 96, 110, 118, 128, 140, 150, 174]) {
  const r = detectBpm(fakeBuffer(bpm));
  console.log(bpm, '->', r.bpm, 'conf', r.confidence.toFixed(2), Math.abs(r.bpm - bpm) < 1.5 ? 'OK' : (Math.abs(r.bpm*2-bpm)<2 || Math.abs(r.bpm/2-bpm)<2 ? 'octave' : 'MISS'));
}
