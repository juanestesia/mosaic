// Prototipos Pomodoro · Reactor. Motor común: estados (reposo, foco, flowtime, descanso), reloj con
// marcas de tiempo, sonido (avisos obligatorios + ambiente opcional), humo y chispas en un lienzo,
// panel de control, estadísticas sintéticas y arranque. Solo para previsualizar en el navegador:
// el widget final será un único archivo y guardará con mosaic-store. Nada se guarda aquí.
'use strict';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- lo usan las páginas de prototipo
const POMO = (() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MIN = 60000;
  const DURS = [15, 25, 45, 60], BRKS = [3, 5, 10, 15];
  const LONG_EVERY = 4;
  const longMin = () => Math.min(30, S.breakMin * 3); // descanso largo tras 4 ciclos: el triple, máx. 30
  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); };
  const fh = (min) => min < 60 ? Math.round(min) + ' MIN' : Math.floor(min / 60) + ' H ' + pad(Math.round(min % 60));
  const dkey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

  // ---------- reloj virtual (para acelerar la demo; el widget real usa Date.now()) ----------
  let speed = 1, base = Date.now(), p0 = performance.now();
  const now = () => base + (performance.now() - p0) * speed;
  function setSpeed(s) { base = now(); p0 = performance.now(); speed = s; }

  // ---------- estado ----------
  const S = {
    mode: 'idle',          // idle | focus | flow | break
    focusMin: 25, breakMin: 5, isLong: false, cycle: 0, objective: '',
    endAt: 0, dur: 0, startAt: 0,        // fase actual (foco o descanso)
    paused: false, left: 0,              // foco en pausa
    brkLeft: 0, brkDur: 0,               // descanso congelado durante flowtime
    flowStart: 0, flowEnd: 0, flowDur: 0,
    vol: .7, amb: 'off', ambVol: .45,
    // estadísticas sintéticas
    totalMin: 1310, log: {}, rate: { si: 6, parcial: 3, no: 1 },
  };
  (function seed() { const t = new Date(); const back = [0, 50, 75, 0, 120, 25, 90, 0, 60, 100];
    back.forEach((m, i) => { if (m) S.log[dkey(new Date(t.getFullYear(), t.getMonth(), t.getDate() - i))] = m; }); })();
  const need = (L) => 30 * L * (L - 1); // minutos acumulados para llegar al nivel L (2 → 1 h, 3 → 3 h, 5 → 10 h, 10 → 45 h)
  function level() { let L = 1; while (need(L + 1) <= S.totalMin) L++; return { L, from: need(L), to: need(L + 1) }; }
  function credit(min) { if (min <= 0) return; const before = level().L; S.totalMin += min; const k = dkey(new Date()); S.log[k] = (S.log[k] || 0) + min; if (level().L > before) { sfx('level'); emit('level'); } }

  // ---------- eventos ----------
  const subs = { mode: [], tick: [], level: [], closure: [] };
  const on = (ev, fn) => subs[ev].push(fn);
  const emit = (ev, x) => subs[ev].forEach((f) => f(x));
  function setMode(m) { S.mode = m; emit('mode', m); }

  // ---------- acciones ----------
  function start() {
    if (S.mode !== 'idle') return;
    audio();
    S.dur = S.focusMin * MIN; S.startAt = now(); S.endAt = S.startAt + S.dur; S.paused = false;
    sfx('start'); setMode('focus');
  }
  function togglePause() {
    if (S.mode !== 'focus') return;
    if (S.paused) { S.endAt = now() + S.left; S.paused = false; sfx('resume'); }
    else { S.left = S.endAt - now(); S.paused = true; sfx('pause'); }
    setMode('focus');
  }
  function abort() { // corta el foco: cuenta los minutos hechos, no el ciclo
    if (S.mode !== 'focus') return;
    const done = S.paused ? S.dur - S.left : now() - S.startAt;
    credit(Math.floor(done / MIN)); S.paused = false; sfx('abort'); setMode('idle');
  }
  function completeFocus() {
    credit(S.focusMin); S.cycle++;
    const long = S.cycle % LONG_EVERY === 0;
    S.isLong = long; S.brkDur = (long ? longMin() : S.breakMin) * MIN; S.dur = S.brkDur; S.startAt = now(); S.endAt = S.startAt + S.dur;
    sfx('alarm'); setMode('break'); emit('closure');
  }
  function endBreak() { if (S.cycle % LONG_EVERY === 0) S.cycle = 0; sfx('ready'); setMode('idle'); }
  function skipBreak() { if (S.mode === 'break') endBreak(); }
  function flow(min) { // solo desde el descanso; se acumula si ya está en flowtime
    if (S.mode === 'break') {
      S.brkLeft = S.endAt - now(); S.flowStart = now(); S.flowDur = min * MIN; S.flowEnd = S.flowStart + S.flowDur;
      sfx('flow'); setMode('flow');
    } else if (S.mode === 'flow') { S.flowEnd += min * MIN; S.flowDur += min * MIN; sfx('flowAdd'); emit('mode', 'flow'); }
  }
  function endFlow() { // vuelve al descanso donde quedó
    if (S.mode !== 'flow') return;
    credit(Math.round((Math.min(now(), S.flowEnd) - S.flowStart) / MIN));
    S.startAt = now() - (S.brkDur - S.brkLeft); S.dur = S.brkDur; S.endAt = now() + S.brkLeft;
    sfx('flowEnd'); setMode('break');
  }
  function rate(r) { S.rate[r]++; }

  // ---------- lectura del estado (lo usan los reactores) ----------
  function snap() {
    const t = now();
    let left = 0, p = 0, phase = 'REPOSO';
    if (S.mode === 'idle') { left = S.focusMin * MIN; p = 0; }
    else if (S.mode === 'focus') { left = S.paused ? S.left : S.endAt - t; p = 1 - left / S.dur; phase = S.paused ? 'EN PAUSA' : 'FOCO'; }
    else if (S.mode === 'break') { left = S.endAt - t; p = left / S.dur; phase = S.isLong ? 'DESCANSO LARGO' : 'DESCANSO'; }
    else if (S.mode === 'flow') { left = S.flowEnd - t; p = 1 - left / S.flowDur; phase = 'FLOWTIME'; }
    p = Math.max(0, Math.min(1, p));
    // telemetría decorativa: temperatura (K), giro de turbina (RPM), presión
    const wob = Math.sin(t / 900) * 4 + Math.sin(t / 2300) * 3;
    const temp = S.mode === 'idle' ? 296 + wob * .3 : S.mode === 'focus' ? 300 + p * 900 + wob : S.mode === 'flow' ? 1240 + p * 380 + wob * 3 : 318 + p * 700 + wob * .5;
    const rpm = S.mode === 'idle' ? 120 : S.paused ? 400 : S.mode === 'focus' ? 2400 + p * 1800 : S.mode === 'flow' ? 6200 + p * 900 : 600 + p * 900;
    return { mode: S.mode, paused: S.paused, left, p, phase, temp: Math.round(temp), rpm: Math.round(rpm + wob * 9), cycle: S.cycle, long: S.isLong };
  }
  const dots = (c) => Array.from({ length: LONG_EVERY }, (_, i) => i < c ? '●' : '○').join('');

  function loop() {
    const t = now();
    if (S.mode === 'focus' && !S.paused && t >= S.endAt) completeFocus();
    else if (S.mode === 'break' && t >= S.endAt) endBreak();
    else if (S.mode === 'flow' && t >= S.flowEnd) endFlow();
    emit('tick', snap());
  }
  setInterval(loop, 200); // 5 lecturas por segundo; el tiempo sale de marcas, no de contar ticks

  // ---------- sonido ----------
  let ac = null, master = null, ambBus = null, ambNodes = [], tickTimer = 0, tickN = 0;
  function audio() {
    if (!ac) {
      ac = new AudioContext();
      master = ac.createGain(); master.gain.value = S.vol; master.connect(ac.destination);
      ambBus = ac.createGain(); ambBus.gain.value = S.ambVol; ambBus.connect(master);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, t0, d, type = 'sine', g = .25, f2) {
    const o = ac.createOscillator(), e = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(g, t0 + .012); e.gain.exponentialRampToValueAtTime(.0001, t0 + d);
    o.connect(e); e.connect(master); o.start(t0); o.stop(t0 + d + .05);
  }
  let noiseBuf = null;
  function noise() { if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; }
  function whoosh(t0, d, fa, fb, g = .18) {
    const s = ac.createBufferSource(); s.buffer = noise();
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(fa, t0); f.frequency.exponentialRampToValueAtTime(fb, t0 + d);
    const e = ac.createGain(); e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(g, t0 + d * .3); e.gain.exponentialRampToValueAtTime(.0001, t0 + d);
    s.connect(f); f.connect(e); e.connect(master); s.start(t0); s.stop(t0 + d + .05);
  }
  // Avisos de transición: obligatorios (no hay interruptor; el volumen general tiene un mínimo de 20 %).
  function sfx(k) {
    if (!ac) return; const t = ac.currentTime + .02;
    if (k === 'start') { whoosh(t, .9, 180, 2600, .22); [330, 495, 660].forEach((f, i) => tone(f, t + .25 + i * .11, .5, 'triangle', .2)); }
    else if (k === 'alarm') { for (let r = 0; r < 2; r++) [880, 660, 440].forEach((f, i) => tone(f, t + r * .9 + i * .18, .34, 'triangle', .28)); }
    else if (k === 'ready') { tone(523, t, .3, 'square', .07); tone(784, t + .2, .45, 'square', .07); tone(784, t + .2, .45, 'sine', .15); }
    else if (k === 'flow') { whoosh(t, .6, 400, 5000, .16); tone(220, t, .5, 'sawtooth', .07, 880); tone(880, t + .45, .5, 'sine', .2); }
    else if (k === 'flowAdd') { tone(660, t, .12, 'triangle', .16); tone(990, t + .08, .18, 'triangle', .14); }
    else if (k === 'flowEnd') { [660, 523, 660].forEach((f, i) => tone(f, t + i * .2, .35, 'triangle', .22)); }
    else if (k === 'pause') { tone(440, t, .18, 'triangle', .14, 330); }
    else if (k === 'resume') { tone(330, t, .18, 'triangle', .14, 440); }
    else if (k === 'abort') { whoosh(t, .7, 2000, 120, .14); tone(300, t, .5, 'triangle', .14, 110); }
    else if (k === 'level') { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + 1.6 + i * .09, .4, 'triangle', .16)); }
  }
  // Ambiente: solo mientras el reactor trabaja (foco sin pausa o flowtime). Opcional, con volumen propio.
  function ambient() {
    const want = S.amb !== 'off' && ac && (S.mode === 'flow' || (S.mode === 'focus' && !S.paused)) ? S.amb : 'off';
    if (ambient.cur === want) return; ambient.cur = want;
    ambNodes.forEach((n) => { try { n.stop(); } catch { /* ya detenido */ } }); ambNodes = []; clearInterval(tickTimer);
    if (want === 'tic') {
      tickTimer = setInterval(() => { const t0 = ac.currentTime + .03, s = ac.createBufferSource(); s.buffer = noise();
        const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = tickN++ % 2 ? 2400 : 3200; f.Q.value = 8;
        const e = ac.createGain(); e.gain.setValueAtTime(.9, t0); e.gain.exponentialRampToValueAtTime(.001, t0 + .03);
        s.connect(f); f.connect(e); e.connect(ambBus); s.start(t0, Math.random()); s.stop(t0 + .05); }, 1000);
    } else if (want === 'ruido') { // ruido marrón suave
      const b = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = b.getChannelData(0); let l = 0;
      for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.2; }
      const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      s.connect(f); f.connect(ambBus); s.start(); ambNodes.push(s);
    } else if (want === 'zumbido') { // zumbido del reactor: grave con un vaivén lento
      const g = ac.createGain(); g.gain.value = .18; g.connect(ambBus);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .18; lg.gain.value = .07; lfo.connect(lg); lg.connect(g.gain);
      [[55, 'sine', 1], [110, 'triangle', .35], [165.5, 'sine', .12]].forEach(([f, ty, v]) => { const o = ac.createOscillator(), og = ac.createGain(); o.type = ty; o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(g); o.start(); ambNodes.push(o); });
      lfo.start(); ambNodes.push(lfo);
    }
  }
  ambient.cur = 'off';
  on('mode', ambient);
  function setVol(v) { S.vol = Math.max(.2, v); if (master) master.gain.setTargetAtTime(S.vol, ac.currentTime, .05); }
  function setAmb(k) { audio(); S.amb = k; ambient(); }
  function setAmbVol(v) { S.ambVol = v; if (ambBus) ambBus.gain.setTargetAtTime(v, ac.currentTime, .05); }

  // ---------- humo y chispas ----------
  // Emisores: elementos con data-smoke (peso) y data-spark (peso) dentro del widget.
  const SMK = {
    idle:  { rate: 1.2, a: .22, col: [150, 165, 160], vy: 14, grow: 6,  life: 4.5, spark: 0 },
    focus: { rate: 14, a: .42, col: [175, 168, 160], vy: 26, grow: 9,  life: 4.6, spark: 2.2 },
    flow:  { rate: 24, a: .48, col: [185, 170, 210], vy: 36, grow: 11, life: 4.0, spark: 7 },
    break: { rate: 8,  a: .30, col: [205, 230, 242], vy: 30, grow: 10, life: 3.2, spark: 0 }, // vapor
  };
  const FIRE = { idle: [255, 120, 60], focus: [255, 150, 50], flow: [210, 140, 255], break: [120, 210, 255] };
  // Llamas dentro de cada rejilla: partículas aditivas que suben, se encogen y pasan de blanco a rojo.
  // rate = partículas por segundo cada 100 px de ancho; v = velocidad de subida; r = radio inicial.
  const FL = {
    idle:  { c: [[255, 170, 90], [200, 60, 15], [90, 18, 5]],    rate: 20,  v: 20, life: .9,  r: 7 },
    focus: { c: [[255, 240, 185], [255, 140, 30], [190, 35, 10]], rate: 80,  v: 62, life: 1.05, r: 12 },
    flow:  { c: [[255, 255, 255], [205, 130, 255], [90, 30, 210]], rate: 130, v: 95, life: .85, r: 13 },
    break: { c: [[230, 250, 255], [70, 190, 250], [12, 55, 95]],   rate: 36,  v: 32, life: .8,  r: 8 },
  };
  // Bocanada: varias manchas superpuestas con borde suave; da forma de humo en vez de un halo liso.
  function puff(rgb, seed) {
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
    let r = seed * 9301 + 49297; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 16; i++) {
      const a = rnd() * 6.28, d = rnd() * 22, cx = 48 + Math.cos(a) * d, cy = 50 + Math.sin(a) * d * .8, rr = 9 + rnd() * 15;
      const g = x.createRadialGradient(cx - rr * .25, cy - rr * .3, 0, cx, cy, rr);
      g.addColorStop(0, `rgba(${rgb},${.45 + rnd() * .3})`); g.addColorStop(.6, `rgba(${rgb},.22)`); g.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rr, 0, 6.29); x.fill();
    }
    // sombra abajo: la bocanada parece tener volumen
    x.globalCompositeOperation = 'source-atop';
    const sh = x.createLinearGradient(0, 20, 0, 90); sh.addColorStop(0, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(0,0,0,.35)');
    x.fillStyle = sh; x.fillRect(0, 0, 96, 96);
    return c;
  }
  function sprite(rgb, soft) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(soft ? .35 : .2, `rgba(${rgb},.55)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c;
  }
  function smoke(root) {
    if (reduce) return;
    const cv = document.createElement('canvas'); cv.className = 'smoke'; root.prepend(cv);
    const ctx = cv.getContext('2d'); let W = 0, H = 0, dpr = 1;
    const fit = () => { dpr = Math.min(2, devicePixelRatio || 1); W = root.clientWidth; H = root.clientHeight; cv.width = W * dpr; cv.height = H * dpr; };
    new ResizeObserver(fit).observe(root); fit();
    const spr = {}, hot = {};
    for (const m in SMK) { spr[m] = [1, 2, 3, 4, 5].map((k) => puff(SMK[m].col.join(','), k)); hot[m] = sprite(FIRE[m].join(','), false); }
    const fsp = {}; for (const m in FL) fsp[m] = FL[m].c.map((c) => sprite(c.join(','), false));
    const vents = [...root.querySelectorAll('.vent')].map((v) => {
      const c = document.createElement('canvas'); c.className = 'fire'; v.prepend(c);
      const o = { v, c, x: c.getContext('2d'), w: 0, h: 0, P: [], acc: 0 };
      new ResizeObserver(() => { o.w = v.clientWidth; o.h = v.clientHeight; c.width = o.w * dpr; c.height = o.h * dpr; }).observe(v);
      return o;
    });
    const P = [], K = []; let last = performance.now(); const acc = new Map(), accK = new Map();
    (function f(t) {
      const dt = Math.min(.05, (t - last) / 1000); last = t;
      const m = S.mode, cfg = SMK[m], cr = cv.getBoundingClientRect(), k = S.mode === 'focus' && S.paused ? .3 : 1;
      root.querySelectorAll('[data-smoke],[data-spark]').forEach((el) => {
        const r = el.getBoundingClientRect(), x0 = r.left - cr.left, y0 = r.top - cr.top;
        const ws = +el.dataset.smoke || 0, wk = +el.dataset.spark || 0;
        const a = (acc.get(el) || 0) + dt * cfg.rate * ws * k, b = (accK.get(el) || 0) + dt * cfg.spark * wk * k;
        let n = Math.floor(a); acc.set(el, a - n);
        while (n-- > 0 && P.length < 420) P.push({ x: x0 + Math.random() * r.width, y: y0 + r.height * .3, vx: (Math.random() - .5) * 8, vy: -cfg.vy * (.7 + Math.random() * .6), r: 3 + Math.random() * 3, g: cfg.grow * (.55 + Math.random() * .5), l: 0, L: cfg.life * (.75 + Math.random() * .5), s: Math.random() * 6.28, rot: Math.random() * 6.28, sp: (Math.random() - .5) * .9, k: Math.floor(Math.random() * 5), m });
        let ns = Math.floor(b); accK.set(el, b - ns);
        while (ns-- > 0 && K.length < 80) K.push({ x: x0 + Math.random() * r.width, y: y0 + r.height * (.4 + Math.random() * .5), vx: (Math.random() - .5) * 30, vy: -(50 + Math.random() * 70), l: 0, L: .5 + Math.random() * .7, m });
      });
      const fc = FL[m];
      for (const o of vents) {
        const x = o.x; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, o.w, o.h); x.globalCompositeOperation = 'lighter';
        o.acc += dt * fc.rate * k * o.w / 100; let n = Math.floor(o.acc); o.acc -= n;
        const sc = Math.max(1, Math.pow(o.h / 60, .7)); // rejillas altas: llamas más altas y anchas
        while (n-- > 0 && o.P.length < 220) o.P.push({ x: Math.random() * o.w, y: o.h + 4, vx: (Math.random() - .5) * 8, vy: -fc.v * sc * (.6 + Math.random() * .8), r: fc.r * sc * (.6 + Math.random() * .7), l: 0, L: fc.life * (.6 + Math.random() * .8), s: Math.random() * 6.28, m });
        for (let i = o.P.length - 1; i >= 0; i--) {
          const p = o.P[i]; p.l += dt; if (p.l >= p.L) { o.P.splice(i, 1); continue; }
          const u = p.l / p.L, r = p.r * (1 - u * .75), sp = fsp[p.m];
          p.x += (p.vx + Math.sin(p.l * 9 + p.s) * 10) * dt; p.y += p.vy * dt;
          const idx = u < .2 ? 0 : u < .55 ? 1 : 2;
          x.globalAlpha = (1 - u) * .5; x.drawImage(sp[idx], p.x - r, p.y - r, r * 2, r * 2);
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.l += dt; if (p.l >= p.L || p.y < -60) { P.splice(i, 1); continue; }
        const u = p.l / p.L, c = SMK[p.m];
        // sube, frena y se abre; el viento la empuja cada vez más a la derecha y la hace ondular
        p.vy *= .99; p.x += (p.vx + Math.sin(p.l * 1.3 + p.s) * 7 * (.3 + u) + 22 * u * u) * dt; p.y += p.vy * dt; p.r += p.g * dt * (1 - u * .5); p.rot += p.sp * dt;
        const a = c.a * Math.min(1, p.l / .25) * Math.pow(1 - u, 1.6);
        ctx.globalAlpha = a; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.drawImage(spr[p.m][p.k], -p.r, -p.r, p.r * 2, p.r * 2); ctx.restore();
        if (u < .12) { ctx.globalAlpha = a * (1 - u / .12); ctx.drawImage(hot[p.m], p.x - p.r * .6, p.y - p.r * .6, p.r * 1.2, p.r * 1.2); }
      }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = K.length - 1; i >= 0; i--) {
        const s = K[i]; s.l += dt; if (s.l >= s.L) { K.splice(i, 1); continue; }
        s.vx += (Math.random() - .5) * 120 * dt; s.vy += 20 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
        ctx.globalAlpha = 1 - s.l / s.L; ctx.drawImage(hot[s.m], s.x - 3, s.y - 3, 6, 6);
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(f);
    })(last);
  }

  // ---------- panel de control ----------
  let closureEl = null;
  function panel(el, root) {
    el.classList.add('ctl');
    el.innerHTML = `
      <div data-b="1"><div class="title striped">REACTOR DE FOCO</div><div class="sync" style="margin-top:4px"><i></i><span id="pSt">KESTREL SYSTEMS · MK-IV · EN REPOSO</span></div></div>
      <div class="ruler" data-b="1"></div>
      <section class="panel readout" data-b="2"><div class="sec"><b id="pPh">LISTO PARA IGNICIÓN</b><span id="pCy"></span></div>
        <div class="big num" id="pT">25:00</div><div class="sub" id="pSub"></div></section>
      <section class="panel" data-b="3" id="pAct"></section>
      <section class="panel" data-b="4"><div class="sec"><b>NÚCLEO</b><span>MINUTOS DE FOCO ACUMULADOS</span></div>
        <div class="lvl"><span class="num" id="pLv"></span><div style="flex:1"><div class="lvbar" id="pLb"></div><div class="hint" id="pLn" style="margin:3px 0 0"></div></div></div>
        <div class="kp"><div><label>HOY</label><span class="num" id="pHoy"></span></div><div><label>SEMANA</label><span class="num" id="pSem"></span></div><div><label>CUMPLIDOS</label><span class="num" id="pCum"></span></div></div>
        <div class="leds" id="pLed"></div><p class="hint" style="margin:5px 0 0">Días con foco esta semana. Un día sin luz no borra nada.</p></section>
      <section class="panel" data-b="5"><div class="sec"><b>SONIDO</b><span></span></div>
        <div class="row"><span>AVISOS</span><input type="range" id="pVol" min="20" max="100" value="${S.vol * 100}"><span class="val num" id="pVolV"></span><span class="lock">SIEMPRE</span></div>
        <div class="row"><span>AMBIENTE</span><div class="btns" id="pAmb">${['off', 'tic', 'ruido', 'zumbido'].map((k) => `<button data-amb="${k}">${k === 'off' ? 'NO' : k.toUpperCase()}</button>`).join('')}</div></div>
        <div class="row"><span>VOL. AMB.</span><input type="range" id="pAv" min="0" max="100" value="${S.ambVol * 100}"><span class="val num" id="pAvV"></span></div>
        <p class="hint" style="margin:0">El ambiente suena solo mientras el reactor trabaja. Los avisos de inicio, descanso y fin no se pueden apagar.</p></section>`;
    const $ = (id) => el.querySelector('#' + id);
    const sl = (i, v) => { i.style.setProperty('--v', v + '%'); };
    const vol = $('pVol'), av = $('pAv');
    const syncSl = () => { sl(vol, (vol.value - 20) / .8); $('pVolV').textContent = vol.value; sl(av, av.value); $('pAvV').textContent = av.value; };
    vol.oninput = () => { setVol(vol.value / 100); syncSl(); };
    vol.onchange = () => { audio(); sfx('ready'); };
    av.oninput = () => { setAmbVol(av.value / 100); syncSl(); };
    syncSl();
    function act() {
      const m = S.mode, A = $('pAct');
      const objLine = S.objective ? `<p class="objshow"><span>OBJETIVO › </span>${esc(S.objective)}</p>` : '';
      if (m === 'idle') {
        A.innerHTML = `<div class="sec"><b>NUEVO CICLO</b><span>CICLO ${S.cycle + 1} DE ${LONG_EVERY}</span></div>
          <div class="obj"><label>OBJETIVO ›</label><input id="pObj" maxlength="70" placeholder="opcional · qué harás en este bloque" value="${esc(S.objective)}"></div>
          <div class="row"><span>1 · FOCO</span><div class="btns sm">${DURS.map((d) => `<button data-dur="${d}" aria-pressed="${d === S.focusMin}">${d}</button>`).join('')}</div><span class="dim">MIN</span></div>
          <div class="row"><span>2 · DESCANSO</span><div class="btns sm">${BRKS.map((d) => `<button data-brk="${d}" aria-pressed="${d === S.breakMin}">${d}</button>`).join('')}</div><span class="dim">MIN</span></div>
          <div class="btns"><button class="pri grow" id="pGo">INICIAR IGNICIÓN</button></div>`;
        const inp = $('pObj'); inp.oninput = () => { S.objective = inp.value.trim(); };
        inp.onkeydown = (e) => { if (e.key === 'Enter') start(); };
        $('pGo').onclick = start;
      } else if (m === 'focus') {
        A.innerHTML = `<div class="sec"><b>${S.paused ? 'REACTOR EN PAUSA' : 'CARGANDO NÚCLEO'}</b><span>${S.focusMin} MIN</span></div>${objLine}
          <div class="btns"><button class="grow ${S.paused ? 'pri' : ''}" id="pPa">${S.paused ? 'REANUDAR' : 'PAUSA'}</button><button id="pAb">ABORTAR</button></div>
          <p class="hint" style="margin:6px 0 0">Abortar guarda los minutos hechos pero no cuenta el ciclo.</p>`;
        $('pPa').onclick = togglePause; $('pAb').onclick = abort;
      } else if (m === 'break') {
        const long = S.isLong;
        A.innerHTML = `<div class="sec"><b>${long ? 'ENFRIAMIENTO LARGO' : 'ENFRIAMIENTO'}</b><span>${Math.round(S.brkDur / MIN)} MIN</span></div>
          <p class="hint">${long ? 'Cuatro ciclos hechos. Sal de la pantalla: camina, come algo, mira por la ventana.' : 'Levántate, mira algo lejano 20 s, toma agua. Sin pantallas si puedes.'}</p>
          <div class="row"><span>FLOWTIME</span><div class="btns">${[5, 10, 15].map((d) => `<button data-flow="${d}">+${d}</button>`).join('')}</div></div>
          <p class="hint" style="margin:0 0 6px">¿Estabas en racha? Congela el descanso y sigue unos minutos más.</p>
          <div class="btns"><button id="pSk">SALTAR DESCANSO</button></div>`;
        $('pSk').onclick = skipBreak;
      } else if (m === 'flow') {
        A.innerHTML = `<div class="sec"><b class="blink">SOBRECARGA</b><span>DESCANSO CONGELADO <span class="num wht" id="pFz">${fmt(S.brkLeft)}</span></span></div>${objLine}
          <div class="row"><span>AÑADIR</span><div class="btns">${[5, 10, 15].map((d) => `<button data-flow="${d}">+${d}</button>`).join('')}</div></div>
          <div class="btns"><button class="grow" id="pEf">VOLVER AL DESCANSO</button></div>`;
        $('pEf').onclick = endFlow;
      }
    }
    el.addEventListener('click', (e) => {
      audio();
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.dur) { S.focusMin = +b.dataset.dur; act(); }
      else if (b.dataset.brk) { S.breakMin = +b.dataset.brk; act(); }
      else if (b.dataset.flow) flow(+b.dataset.flow);
      else if (b.dataset.amb) { setAmb(b.dataset.amb); stats(); }
    });
    function stats() {
      const lv = level(), k = (S.totalMin - lv.from) / (lv.to - lv.from);
      $('pLv').textContent = 'NV ' + pad(lv.L);
      $('pLb').innerHTML = Array.from({ length: 12 }, (_, i) => `<i class="${i < Math.round(k * 12) ? 'on' : ''}"></i>`).join('');
      $('pLn').textContent = fh(lv.to - S.totalMin) + ' PARA NV ' + pad(lv.L + 1) + ' · TOTAL ' + fh(S.totalMin);
      const t = new Date(), mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - (t.getDay() + 6) % 7);
      let wk = 0, h = '';
      ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach((d, i) => {
        const day = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i), m = S.log[dkey(day)] || 0, fut = day > t;
        if (!fut) wk += m;
        h += `<span class="${m && !fut ? 'on' : ''}${dkey(day) === dkey(t) ? ' td' : ''}${fut ? ' fut' : ''}" title="${m} min">${d}<i></i></span>`;
      });
      $('pLed').innerHTML = h;
      $('pHoy').textContent = fh(S.log[dkey(t)] || 0); $('pSem').textContent = fh(wk);
      const R = S.rate; $('pCum').textContent = R.si + '/' + (R.si + R.parcial + R.no);
      el.querySelectorAll('[data-amb]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.amb === S.amb));
    }
    on('mode', () => { act(); stats(); });
    on('level', stats);
    on('closure', () => closure(root));
    on('tick', (s) => {
      $('pT').textContent = fmt(s.left);
      $('pPh').textContent = s.mode === 'idle' ? 'LISTO PARA IGNICIÓN' : s.phase;
      $('pCy').textContent = 'CICLO ' + dots(s.cycle);
      $('pSub').innerHTML = s.mode === 'idle' ? `FOCO <b>${S.focusMin}</b> · DESCANSO <b>${(S.cycle + 1) % LONG_EVERY === 0 ? longMin() + '</b> (LARGO)' : S.breakMin + '</b>'} MIN`
        : s.mode === 'flow' ? `FLOWTIME <b>+${Math.round(S.flowDur / MIN)}</b> MIN · LUEGO VUELVE EL DESCANSO`
        : s.mode === 'break' ? `NÚCLEO ENFRIÁNDOSE · <b>${Math.round(s.p * 100)}%</b> DE CALOR RESTANTE`
        : `CARGA DEL NÚCLEO <b>${Math.round(s.p * 100)}%</b>`;
      const st = { idle: 'EN REPOSO', focus: S.paused ? 'EN PAUSA' : 'FOCO ACTIVO', flow: 'SOBRECARGA', break: 'ENFRIANDO' }[s.mode];
      $('pSt').textContent = 'KESTREL SYSTEMS · MK-IV · ' + st;
    });
    act(); stats();
  }
  function closure(root) {
    if (closureEl) closureEl.remove();
    const d = document.createElement('div'); d.className = 'dlg'; closureEl = d;
    d.innerHTML = `<header>CICLO COMPLETADO · +${S.focusMin} MIN AL NÚCLEO</header>
      <p>${S.objective ? `¿Cumpliste el objetivo?<br><b>› ${esc(S.objective)}</b>` : '¿Fue un bloque enfocado?'}</p>
      <div class="btns"><button data-r="si" class="grow">SÍ</button><button data-r="parcial" class="grow">PARCIAL</button><button data-r="no" class="grow">NO</button></div>`;
    d.onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; rate(b.dataset.r); S.objective = ''; close(); emit('level'); };
    const close = () => { d.classList.add('out'); setTimeout(() => d.remove(), 220); closureEl = null; };
    root.append(d);
  }

  // ---------- arranque ----------
  function boot(root, lines, done) {
    const blocks = [...root.querySelectorAll('[data-b]')].sort((a, b) => a.dataset.b - b.dataset.b);
    const bt = root.querySelector('.boot');
    const finish = () => { bt.classList.add('gone'); blocks.forEach((b) => { b.classList.remove('pre'); }); done && done(); };
    if (reduce) { finish(); return; }
    blocks.forEach((b) => b.classList.add('pre'));
    bt.innerHTML = lines.map((l) => `<p>${l}</p>`).join('') + '<div class="bar"><i></i></div>';
    bt.classList.remove('gone', 'run'); void bt.offsetWidth; bt.classList.add('run');
    const timers = [], at = (ms, fn) => timers.push(setTimeout(fn, ms));
    [...bt.querySelectorAll('p')].forEach((p, i) => at(60 + i * 300, () => p.classList.add('in')));
    const T = 60 + lines.length * 300 + 350;
    at(T, () => bt.classList.add('gone'));
    blocks.forEach((b, i) => at(T + 120 + i * 220, () => { b.classList.remove('pre'); b.classList.add('b-in'); }));
    at(T + 120 + blocks.length * 220 + 500, () => done && done());
    bt.onclick = () => { timers.forEach(clearTimeout); finish(); };
  }

  // ---------- montaje común de una página ----------
  function mount(root, opts) {
    root.dataset.mode = S.mode;
    on('mode', (m) => {
      const changed = root.dataset.mode !== m; root.dataset.mode = m;
      if (S.paused && m === 'focus') root.dataset.paused = ''; else delete root.dataset.paused;
      if (changed && !reduce) { root.classList.remove('shift'); void root.offsetWidth; root.classList.add('shift'); }
    });
    panel(root.querySelector('#ctl'), root);
    smoke(root);
    boot(root, opts.boot);
    // barra de previsualización: velocidad y saltos de modo
    document.querySelectorAll('[data-speed]').forEach((b) => {
      b.onclick = () => { setSpeed(+b.dataset.speed); document.querySelectorAll('[data-speed]').forEach((x) => x.setAttribute('aria-pressed', x === b)); };
      b.setAttribute('aria-pressed', +b.dataset.speed === speed);
    });
    document.querySelectorAll('[data-jump]').forEach((b) => { b.onclick = () => jump(b.dataset.jump); });
    const crt = document.getElementById('crt'); if (crt) crt.onclick = () => { root.dataset.crt = root.dataset.crt === 'off' ? 'on' : 'off'; };
    const rb = document.getElementById('rb'); if (rb) rb.onclick = () => boot(root, opts.boot);
    emit('tick', snap());
  }
  // Saltos de la demo: lleva el reactor a un modo para comparar el aspecto.
  function jump(m) {
    audio();
    if (m === 'idle') { S.paused = false; setMode('idle'); return; }
    if (S.mode !== 'idle' && m !== 'flow') setMode('idle');
    if (m === 'focus') { start(); S.endAt -= S.dur * .4; S.startAt -= S.dur * .4; }
    else if (m === 'break' || m === 'flow') {
      if (S.mode !== 'break') { S.isLong = false; S.dur = S.breakMin * MIN; S.brkDur = S.dur; S.startAt = now() - S.dur * .3; S.endAt = S.startAt + S.dur; sfx('alarm'); setMode('break'); }
      if (m === 'flow') flow(5);
    }
  }

  return { S, on, mount, snap, dots, fmt, pad, reduce };
})();
