// Tempo (BPM) detection (JS algorithm):
// 1. energy of short frames  2. onsets = jumps in loudness
// 3. autocorrelation: find the delay where beats line up  4. prefer ~120 BPM to avoid half/double errors

const HOP = 256;    
const FRAME = 1024;  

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

  // autocorrelation for each lag (delay)
  const scores = new Float64Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < onset.length; i++) {
      sum += onset[i] * onset[i + lag];
    }
    scores[lag] = sum / (onset.length - lag);
  }

  // best lag, weighted toward common tempos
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

  // parabola through the peak = sub-frame precision
  const [a, b, c] = [scores[bestLag - 1], scores[bestLag], scores[bestLag + 1]];
  const denominator = a - 2 * b + c;
  const offset = denominator === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denominator));
  const bpm = (60 * framesPerSecond) / (bestLag + offset);

  // chart data + confidence (how much the peak stands out)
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

/** Onset strength: positive jumps in log energy */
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

/** Weight: 1 at 120 BPM, lower further away */
function tempoPrior(bpm) {
  const octaves = Math.log2(bpm / 120);
  return Math.exp(-0.5 * (octaves / 1.0) ** 2);
}
