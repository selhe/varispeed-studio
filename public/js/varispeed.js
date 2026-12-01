// Varispeed math: speed and pitch change together.
// Playing at rate r shifts pitch by 12 * log2(r) semitones (0.5x = one octave down).

/** Semitones of pitch shift caused by playing at `rate` */
export function semitones(rate) {
  return 12 * Math.log2(rate);
}

/** Rate that produces a given pitch shift (inverse of semitones) */
export function rateForSemitones(shift) {
  return 2 ** (shift / 12);
}

/** "+1.25 st" / "-3.86 st" */
export function formatSemitones(rate) {
  const s = semitones(rate);
  return `${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(2)} st`;
}

export function formatRate(rate) {
  return `${Number(rate).toFixed(2)}×`;
}

/** 254 -> "4:14" */
export function formatDuration(seconds) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
