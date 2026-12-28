// Live Golden Signals panel. The data is simulated: four related series driven by one clock.
// Without JS, the static SVG traces in the page stay in place.
(function () {
  'use strict';
  const panel = document.querySelector('.signals');
  if (!panel) return;
  const rows = [...panel.querySelectorAll('.signal')];
  const es = document.documentElement.lang === 'es';
  const locale = es ? 'es-CO' : 'en-US';

  const SPEED = 15;        // Simulated seconds per real second.
  const STEP = 5;          // One sample every 5 simulated seconds.
  const CYCLE = 780;       // One degradation per 13 simulated minutes.
  const CLOCK = 9 * 3600;  // The simulated day starts at 09:00.

  // ---- Simulation: every value is a pure function of time, so nothing is stored.
  const hash = (n, seed) => {
    let h = Math.imul(n | 0, 374761393) + Math.imul(seed, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x, seed) => {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return (hash(i, seed) * (1 - u) + hash(i + 1, seed) * u) * 2 - 1;
  };
  const ramp = (a, b, x) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); };
  // Fault intensity 0..1: builds up, holds unevenly, then recovers quickly.
  const fault = (t, lag) => {
    const n = Math.floor(t / CYCLE), s = t - n * CYCLE - lag - 330 - hash(n, 91) * 90;
    const length = 110 + hash(n, 92) * 70;
    return ramp(0, 45, s) * (1 - ramp(length, length + 40, s)) * (.75 + hash(n, 93) * .25);
  };
  const load = t => 1180 + 150 * noise(t / 420, 11) + 60 * noise(t / 70, 12);
  const series = {
    // Saturation leads, latency follows, errors come last, and traffic drops as requests fail.
    traffic: (i, t) => load(t) * (1 - .3 * fault(t, 40)) + 75 * (hash(i, 13) - .5),
    saturation: (i, t) => 38 + (load(t) - 1180) * .05 + (t % 95) / 95 * 7 + 5 * (hash(i, 31) - .5) + 47 * fault(t, 0),
    latency: (i, t) => {
      const blip = hash(i, 22) > .965 ? 70 * hash(i, 23) : 0;
      const f = fault(t, 18);
      return 148 + (load(t) - 1180) * .09 + 26 * (hash(i, 21) - .5) + blip + f * (330 + 130 * (hash(i, 24) - .5));
    },
    errors: (i, t) => {
      const f = fault(t, 34);
      return .12 + .16 * hash(i, 41) ** 3 + (hash(i, 42) > .97 ? .35 : 0) + f * (2.7 + 1.2 * (hash(i, 43) - .5));
    }
  };
  const specs = [
    { of: series.latency, max: 600, limit: 300, unit: 'ms p95', digits: 0 },
    { of: series.traffic, max: 1700, limit: 0, unit: 'req/s', digits: 0 },
    { of: series.errors, max: 4, limit: 1, unit: '%', digits: 2 },
    { of: series.saturation, max: 100, limit: 80, unit: '% CPU', digits: 0 }
  ];
  const sample = (spec, i) => spec.of(i, i * STEP);
  const valueAt = (spec, t) => {
    const i = Math.floor(t / STEP), f = t / STEP - i;
    return sample(spec, i) * (1 - f) + sample(spec, i + 1) * f;
  };
  const clock = (t, seconds) => {
    const s = Math.floor(CLOCK + t) % 86400, two = n => String(n).padStart(2, '0');
    return two(Math.floor(s / 3600)) + ':' + two(Math.floor(s / 60) % 60) + (seconds ? ':' + two(s % 60) : '');
  };

  // ---- DOM
  const make = (tag, className, parent) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    parent.append(el);
    return el;
  };
  rows.forEach((row, n) => {
    const spec = specs[n], label = row.querySelector('span');
    const reading = make('span', 'reading', label);
    reading.setAttribute('aria-hidden', 'true');
    spec.number = make('b', '', reading);
    make('small', '', reading).textContent = spec.unit;
    spec.reading = reading;
    spec.format = new Intl.NumberFormat(locale, { minimumFractionDigits: spec.digits, maximumFractionDigits: spec.digits });
    spec.canvas = make('canvas', '', row);
    spec.canvas.setAttribute('aria-hidden', 'true');
    spec.ctx = spec.canvas.getContext('2d');
  });
  const axisRow = document.createElement('div');
  axisRow.className = 'signal time-axis';
  axisRow.setAttribute('aria-hidden', 'true');
  rows[rows.length - 1].after(axisRow);
  const now = make('span', '', axisRow);
  const axis = make('canvas', '', axisRow), axisCtx = axis.getContext('2d');
  const controls = make('div', 'film-controls', panel);
  const button = make('button', 'film-pause', controls);
  button.type = 'button';
  panel.classList.add('live');

  // ---- Drawing
  const styles = getComputedStyle(document.documentElement);
  const BONE = styles.getPropertyValue('--bone').trim(), FAULT = styles.getPropertyValue('--fault').trim(), MUTED = styles.getPropertyValue('--muted').trim();
  let width = 0, height = 0, axisHeight = 0, span = 600, time = 1840, pointer = null;

  function fit() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = specs[0].canvas.clientWidth; height = specs[0].canvas.clientHeight; axisHeight = axis.clientHeight;
    span = width < 420 ? 300 : 600; // Fewer minutes on narrow screens keeps the same pace.
    for (const [c, ctx, h] of [...specs.map(s => [s.canvas, s.ctx, height]), [axis, axisCtx, axisHeight]]) {
      c.width = Math.round(width * ratio); c.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
  }
  function trace(spec, start, right, y) {
    const { ctx } = spec, first = Math.floor(start / STEP), last = Math.floor(time / STEP);
    ctx.beginPath();
    for (let i = first; i <= last; i++) ctx.lineTo((i * STEP - start) / span * right, y(sample(spec, i)));
    ctx.lineTo(right, y(valueAt(spec, time)));
  }
  function drawRow(spec, right, start, at) {
    const { ctx } = spec, pad = 8;
    const y = v => height - pad - Math.min(1, Math.max(0, v / spec.max)) * (height - pad * 2);
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    ctx.beginPath();
    for (let m = Math.ceil(start / 60) * 60; m <= time; m += 60) {
      const x = Math.round((m - start) / span * right) + .5;
      ctx.moveTo(x, 0); ctx.lineTo(x, height);
    }
    ctx.stroke();

    const paint = (stroke, fill) => {
      trace(spec, start, right, y);
      ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.stroke();
      ctx.lineTo(right, height); ctx.lineTo(0, height); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
    };
    const limit = spec.limit ? y(spec.limit) : 0;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, limit, width, height - limit); ctx.clip();
    paint(BONE, 'rgba(232,234,234,.07)');
    ctx.restore();
    if (spec.limit) {
      // Whatever sits above the threshold is a fault, so it is drawn in red.
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, width, limit); ctx.clip();
      paint(FAULT, 'rgba(255,74,54,.22)');
      ctx.restore();
      ctx.setLineDash([3, 5]); ctx.lineWidth = 1; ctx.strokeStyle = '#7b8489';
      ctx.beginPath(); ctx.moveTo(0, Math.round(limit) + .5); ctx.lineTo(right, Math.round(limit) + .5); ctx.stroke();
      ctx.setLineDash([]);
    }
    const value = valueAt(spec, at), over = spec.limit > 0 && value > spec.limit;
    const x = (at - start) / span * right;
    if (pointer !== null) {
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    ctx.fillStyle = over ? FAULT : '#fff';
    ctx.beginPath(); ctx.arc(x, y(value), 3.2, 0, Math.PI * 2); ctx.fill();
    // Readings change once per sample, like a real panel, unless a moment is being inspected.
    const shown = pointer === null ? sample(spec, Math.floor(time / STEP)) : value;
    const text = spec.format.format(shown);
    if (spec.number.textContent !== text) spec.number.textContent = text;
    spec.reading.classList.toggle('over', spec.limit > 0 && shown > spec.limit);
  }
  function draw() {
    if (!width) return;
    const right = width - 5, start = time - span;
    const at = pointer === null ? time : start + Math.min(1, Math.max(0, pointer / right)) * span;
    specs.forEach(spec => drawRow(spec, right, start, at));
    axisCtx.clearRect(0, 0, width, axisHeight);
    axisCtx.font = '13px Archivo, Arial, sans-serif';
    axisCtx.textAlign = 'center'; axisCtx.textBaseline = 'middle'; axisCtx.fillStyle = MUTED;
    const every = width / (span / 60) < 58 ? 120 : 60;
    for (let m = Math.ceil(start / every) * every; m <= time; m += every) {
      const x = (m - start) / span * right;
      axisCtx.globalAlpha = Math.min(1, Math.max(0, Math.min(x - 18, right - x - 14) / 16));
      axisCtx.fillText(clock(m), x, axisHeight / 2);
    }
    axisCtx.globalAlpha = 1;
    now.textContent = clock(at, true);
  }

  // ---- Playback
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reduced.matches, visible = false, raf = 0, last = 0;
  function frame(stamp) {
    time += Math.min(last ? (stamp - last) / 1000 : 0, .1) * SPEED;
    last = stamp;
    draw();
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    const run = playing && visible && !document.hidden;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    button.classList.toggle('paused', !playing);
    button.setAttribute('aria-label', es ? (playing ? 'Pausar la gráfica' : 'Reproducir la gráfica') : (playing ? 'Pause chart' : 'Play chart'));
  }
  const redraw = () => { if (!raf) draw(); };
  button.addEventListener('click', () => { playing = !playing; sync(); });
  reduced.addEventListener('change', e => { playing = !e.matches; sync(); });
  document.addEventListener('visibilitychange', sync);
  panel.addEventListener('pointermove', e => {
    const box = specs[0].canvas.getBoundingClientRect(), x = e.clientX - box.left;
    pointer = e.pointerType === 'mouse' && x >= 0 && x <= box.width && !controls.contains(e.target) ? x : null;
    redraw();
  });
  panel.addEventListener('pointerleave', () => { pointer = null; redraw(); });
  const sized = new ResizeObserver(() => { fit(); draw(); });
  sized.observe(specs[0].canvas);
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  seen.observe(panel);
  if (document.fonts) document.fonts.ready.then(redraw);
  fit(); draw(); sync();
}());
