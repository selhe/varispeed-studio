// Audio helpers: file hash, speed render for download, demo loop

export async function sha256(arrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Demo drum loop; seeded random = same file (and hash) every time */
export async function renderDemoLoop(bpm = 96, bars = 8, sampleRate = 44100) {
  const beat = 60 / bpm;
  const seconds = bars * 4 * beat;
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);

  let seed = 12345;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const noise = ctx.createBuffer(1, sampleRate * 0.2, sampleRate);
  const noiseData = noise.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = random();

  const bassNotes = [55, 55, 65.41, 49];  
  for (let b = 0; b < bars * 4; b++) {
    const t = b * beat;
    const kick = ctx.createOscillator();
    const kickGain = ctx.createGain();
    kick.frequency.setValueAtTime(140, t);
    kick.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    kickGain.gain.setValueAtTime(0.9, t);
    kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    kick.connect(kickGain).connect(ctx.destination);
    kick.start(t);
    kick.stop(t + 0.3);
    if (b % 2 === 1) hit(ctx, noise, t, 0.45, 0.15, 1800);
    hit(ctx, noise, t + beat / 2, 0.12, 0.04, 7000);
    if (b % 4 === 0) {
      const bass = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.value = bassNotes[(b / 4) % bassNotes.length];
      bassGain.gain.setValueAtTime(0.12, t);
      bassGain.gain.linearRampToValueAtTime(0.0001, t + beat * 3.8);
      bass.connect(bassGain).connect(ctx.destination);
      bass.start(t);
      bass.stop(t + beat * 4);
    }
  }
  const rendered = await ctx.startRendering();
  return new File([encodeWav(rendered)], `demo-loop-${bpm}bpm.wav`, { type: 'audio/wav' });
}

/** Renders the song at `rate` (speed + pitch, like the player) into a WAV Blob */
export async function renderAtRate(buffer, rate) {
  const length = Math.ceil(buffer.length / rate);
  const ctx = new OfflineAudioContext(buffer.numberOfChannels, length, buffer.sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.connect(ctx.destination);
  source.start();
  const rendered = await ctx.startRendering();
  return new Blob([encodeWav(rendered)], { type: 'audio/wav' });
}

function hit(ctx, noise, time, volume, length, highpass) {
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = noise;
  filter.type = 'highpass';
  filter.frequency.value = highpass;
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + length);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(time);
  source.stop(time + length + 0.01);
}

/** 16-bit WAV encoder (any number of channels) */
function encodeWav(buffer) {
  const channels = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) channels.push(buffer.getChannelData(ch));
  const blockAlign = channels.length * 2;           
  const dataSize = buffer.length * blockAlign;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  const write = (offset, text) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  write(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);                   
  view.setUint16(20, 1, true);                     
  view.setUint16(22, channels.length, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (const data of channels) {
      view.setInt16(offset, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
      offset += 2;
    }
  }
  return view.buffer;
}
