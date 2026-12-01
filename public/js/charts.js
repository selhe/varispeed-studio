// Tiny canvas charts (no chart library: frameworks/libraries are not allowed).
// Colours come from CSS custom properties so the charts follow the stylesheet.

function setup(canvas) {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || 600;
  const height = canvas.clientHeight || 160;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  ctx.font = '10px Verdana, Tahoma, sans-serif';
  return {
    ctx, width, height,
    accent: color('--chart-accent'), muted: color('--chart-muted'), text: color('--chart-text'), grid: color('--chart-grid'),
  };
}

/** Waveform: min/max of the samples under each pixel column */
export function drawWaveform(canvas, buffer, progress = 0) {
  const { ctx, width, height, accent, muted } = setup(canvas);
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / width));
  const mid = height / 2;
  for (let x = 0; x < width; x++) {
    let min = 1;
    let max = -1;
    for (let i = x * step; i < (x + 1) * step && i < data.length; i++) {
      if (data[i] < min) min = data[i];
      if (data[i] > max) max = data[i];
    }
    ctx.fillStyle = x / width <= progress ? accent : muted;
    ctx.fillRect(x, mid + min * mid, 1, Math.max(1, (max - min) * mid));
  }
}

/** Line chart of {x, y} points, with an optional vertical marker at markX */
export function drawLine(canvas, points, { markX = null, xLabel = '', yLabel = '' } = {}) {
  const { ctx, width, height, accent, muted, text, grid } = setup(canvas);
  if (points.length < 2) return;
  const pad = { l: 36, r: 10, t: 10, b: 24 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(0, ...ys), Math.max(...ys) || 1];
  const px = (x) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (width - pad.l - pad.r);
  const py = (y) => height - pad.b - ((y - y0) / (y1 - y0 || 1)) * (height - pad.t - pad.b);

  axes(ctx, { width, height, pad, grid, text, x0, x1, xLabel, yLabel });
  ctx.strokeStyle = muted;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(px(p.x), py(p.y)) : ctx.moveTo(px(p.x), py(p.y))));
  ctx.stroke();
  if (markX !== null) {
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.moveTo(px(markX), pad.t);
    ctx.lineTo(px(markX), height - pad.b);
    ctx.stroke();
  }
}

/** Bar chart of {label, value} */
export function drawBars(canvas, bars) {
  const { ctx, width, height, accent, text, grid } = setup(canvas);
  const pad = { l: 28, r: 6, t: 10, b: 24 };
  const max = Math.max(1, ...bars.map((b) => b.value));
  const slot = (width - pad.l - pad.r) / bars.length;
  ctx.strokeStyle = grid;
  ctx.beginPath();
  ctx.moveTo(pad.l, height - pad.b);
  ctx.lineTo(width - pad.r, height - pad.b);
  ctx.stroke();
  ctx.fillStyle = text;
  ctx.fillText(String(max), 4, pad.t + 8);
  bars.forEach((bar, i) => {
    const h = (bar.value / max) * (height - pad.t - pad.b);
    ctx.fillStyle = accent;
    ctx.fillRect(pad.l + i * slot + 2, height - pad.b - h, Math.max(1, slot - 4), h);
    if (bars.length <= 12 || i % 2 === 0) {
      ctx.fillStyle = text;
      ctx.fillText(bar.label, pad.l + i * slot + 2, height - 8);
    }
  });
}

/** Scatter plot with a straight line y = intercept + slope * x */
export function drawScatter(canvas, points, line, { xLabel = '', yLabel = '' } = {}) {
  const { ctx, width, height, accent, text, grid, muted } = setup(canvas);
  if (!points.length) return;
  const pad = { l: 36, r: 10, t: 10, b: 24 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs) - 5, Math.max(...xs) + 5];
  const [y0, y1] = [Math.min(...ys) - 0.1, Math.max(...ys) + 0.1];
  const px = (x) => pad.l + ((x - x0) / (x1 - x0)) * (width - pad.l - pad.r);
  const py = (y) => height - pad.b - ((y - y0) / (y1 - y0)) * (height - pad.t - pad.b);

  axes(ctx, { width, height, pad, grid, text, x0, x1, xLabel, yLabel });
  ctx.fillStyle = text;
  ctx.fillText(y1.toFixed(2), 2, pad.t + 8);
  ctx.fillText(y0.toFixed(2), 2, height - pad.b);
  ctx.fillStyle = muted;
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(px(p.x), py(p.y), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (line) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px(x0), py(line.intercept + line.slope * x0));
    ctx.lineTo(px(x1), py(line.intercept + line.slope * x1));
    ctx.stroke();
  }
}

function axes(ctx, { width, height, pad, grid, text, x0, x1, xLabel, yLabel }) {
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, height - pad.b);
  ctx.lineTo(width - pad.r, height - pad.b);
  ctx.stroke();
  ctx.fillStyle = text;
  ctx.fillText(String(Math.round(x0)), pad.l, height - 8);
  ctx.fillText(String(Math.round(x1)), width - pad.r - 24, height - 8);
  if (xLabel) ctx.fillText(xLabel, width / 2 - 20, height - 8);
  if (yLabel) ctx.fillText(yLabel, pad.l + 4, pad.t + 8);
}
