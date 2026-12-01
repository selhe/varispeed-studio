// Varispeed math: rate r shifts pitch by 12 * log2(r) semitones

/** Pitch shift for a rate */
export function semitones(rate) {
  return 12 * Math.log2(rate);
}

/** Rate for a pitch shift */
export function rateForSemitones(shift) {
  return 2 ** (shift / 12);
}

/** e.g. "−3.86 st" */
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
