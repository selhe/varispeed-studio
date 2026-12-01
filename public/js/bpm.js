// The JavaScript algorithm: tempo (BPM) detection from raw audio samples.
//
// 1. Mix to mono and measure the energy of short overlapping frames.
// 2. Onset strength = how much louder each frame is than the previous one
//    (beats are sudden jumps in energy).
// 3. Autocorrelation of the onset signal: for every lag (delay) between
//    60 and 200 BPM, multiply the signal with a delayed copy of itself.
//    The lag where beats line up best is the beat period.
// 4. A mild preference for tempos near 120 BPM reduces half/double-tempo
//    mistakes, and parabolic interpolation refines the peak between frames.

const HOP = 256;     // samples between frames (~5.8 ms at 44.1 kHz)
const FRAME = 1024;  // samples per frame

/**
 * @param {AudioBuffer} buffer decoded audio
 * @returns {{bpm:number, confidence:number, curve:{bpm:number,strength:number}[]}}
 */
export function detectBpm(buffer, { minBpm = 60, maxBpm = 200, maxSeconds = 60 } = {}) {
  const onset = onsetStrength(buffer, maxSeconds);
  const framesPerSecond = buffer.sampleRate / HOP;

  const minLag = Math.floor((60 * framesPerSecond) / maxBpm);
  const maxLag = Math.ceil((60 * framesPerSecond) / minBpm);
  if (onset.length < maxLag * 4) {
    throw new Error('The audio is too short to detect a tempo.');
  }

  // raw autocorrelation for each lag (normalised by how many products were summed)
  const scores = new Float64Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < onset.length; i++) {
      sum += onset[i] * onset[i + lag];
    }
    scores[lag] = sum / (onset.length - lag);
  }

  // pick the best lag, weighted towards common tempos (log-normal prior centred on 120 BPM)
  let bestLag = minLag;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * framesPerSecond) / lag;
    const weighted = scores[lag] * tempoPrior(bpm);
    if (weighted > bestScore) {
      bestScore = weighted;
      bestLag = lag;
    }
  }

  // parabolic interpolation through the peak and its neighbours gives a sub-frame lag
  const [a, b, c] = [scores[bestLag - 1], scores[bestLag], scores[bestLag + 1]];
  const denominator = a - 2 * b + c;
  const offset = denominator === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denominator));
  const bpm = (60 * framesPerSecond) / (bestLag + offset);

  // curve for the chart, and a 0..1 confidence: how much the peak stands out
  const curve = [];
  let max = 0;
  let total = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    max = Math.max(max, scores[lag]);
    total += scores[lag];
  }
  const mean = total / (maxLag - minLag + 1);
  for (let lag = maxLag; lag >= minLag; lag--) {
    curve.push({ bpm: (60 * framesPerSecond) / lag, strength: max > 0 ? scores[lag] / max : 0 });
  }
  const confidence = max > 0 ? Math.max(0, Math.min(1, (scores[bestLag] - mean) / (max - mean || 1))) : 0;

  return { bpm: Math.round(bpm * 10) / 10, confidence, curve };
}

/** Half-wave-rectified difference of log energy, with its mean removed */
function onsetStrength(buffer, maxSeconds) {
  const length = Math.min(buffer.length, Math.floor(buffer.sampleRate * maxSeconds));
  const channels = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  const frames = Math.max(0, Math.floor((length - FRAME) / HOP));
  const onset = new Float64Array(frames);
  let previous = 0;
  let sum = 0;
  for (let f = 0; f < frames; f++) {
    let energy = 0;
    const start = f * HOP;
    for (let i = start; i < start + FRAME; i++) {
      let sample = 0;
      for (const data of channels) sample += data[i];
      sample /= channels.length;
      energy += sample * sample;
    }
    const logEnergy = Math.log(1e-10 + energy);
    onset[f] = f === 0 ? 0 : Math.max(0, logEnergy - previous);
    previous = logEnergy;
    sum += onset[f];
  }
  const mean = frames ? sum / frames : 0;
  for (let f = 0; f < frames; f++) onset[f] -= mean;
  return onset;
}

/** Gentle preference for tempos near 120 BPM (1 at 120, ~0.6 one octave away) */
function tempoPrior(bpm) {
  const octaves = Math.log2(bpm / 120);
  return Math.exp(-0.5 * (octaves / 1.0) ** 2);
}
