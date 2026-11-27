// Prototipos de Sleep Rhythm: lógica común con DATOS SINTÉTICOS. Solo para previsualizar
// en el navegador; el widget final será un único archivo y guardará con mosaic-store.
'use strict';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- lo usan las páginas de prototipo que cargan este archivo
const SR = (() => {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => new Date(s + 'T12:00:00');
  const move = (s, k) => { const d = parse(s); d.setDate(d.getDate() + k); return iso(d); };
  const today = () => iso(new Date());
  const hm = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const norm = n => ((Math.round(n) % 1440) + 1440) % 1440;
  const clock = n => { n = norm(n); return pad(Math.floor(n / 60)) + ':' + pad(n % 60); };
  const dist = (a, b) => ((a - b + 2160) % 1440) - 720;   // diferencia más corta en el reloj
  const durOf = v => (hm(v.wake) - hm(v.bed) + 1440) % 1440;
  const fmtDur = m => m == null ? '—' : `${Math.floor(m / 60)}H ${pad(Math.round(m % 60))}M`;
  const short = s => { const d = parse(s); return pad(d.getDate()) + '-' + pad(d.getMonth() + 1); };
  const DOW = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];

  // Promedio circular: 23:50 y 00:10 promedian 00:00, no 12:00.
  function cmean(values) {
    if (!values.length) return null;
    const k = 2 * Math.PI / 1440; let x = 0, y = 0;
    for (const v of values) { x += Math.cos(v * k); y += Math.sin(v * k); }
    if (Math.hypot(x, y) < 1e-7) return null;
    return (Math.atan2(y, x) / k + 1440) % 1440;
  }

  // ---- datos sintéticos (semilla fija: siempre los mismos) ----
  function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
  function genData(seed = 7, nights = 190) {
    const r = rng(seed), g = () => (r() + r() + r() + r() - 2) * 1.732, out = {};
    const end = move(today(), -1);
    for (let i = 0; i < nights; i++) {
      const day = move(end, -i), wd = parse(day).getDay();
      if (r() < 0.09) continue;                         // noches sin registrar
      const weekend = wd === 5 || wd === 6;             // viernes y sábado por la noche
      let bed = 25 + (weekend ? 55 : 0) + Math.sin(i / 23) * 22 + g() * 28;
      if (r() < 0.04) bed += 110 + r() * 60;            // noches atípicas
      const dur = 445 + (weekend ? 45 : 0) + g() * 32;
      const b = Math.round(bed / 5) * 5, w = Math.round((bed + dur) / 5) * 5;
      out[day] = { bed: clock(b), wake: clock(w) };
    }
    return out;
  }

  // ---- cálculos ----
  const RANGES = { '7D': 7, '30D': 30, '90D': 90, 'TODO': null };
  function inRange(rec, days) {
    const from = days ? move(today(), -days) : '0000';
    return Object.entries(rec).filter(([d]) => d >= from).sort(([a], [b]) => (a < b ? -1 : 1));
  }
  function summarize(list) {
    const beds = list.map(([, v]) => hm(v.bed)), wakes = list.map(([, v]) => hm(v.wake));
    const durs = list.map(([, v]) => durOf(v));
    const avgBed = cmean(beds), avgWake = cmean(wakes);
    return {
      n: list.length, avgBed, avgWake,
      avgDur: durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : null,
      spread: avgBed == null ? null : Math.round(beds.reduce((s, v) => s + Math.abs(dist(v, avgBed)), 0) / beds.length),
    };
  }
  function streak(rec) {
    let d = rec[today()] ? today() : move(today(), -1), n = 0;
    while (rec[d]) { n++; d = move(d, -1); }
    return n;
  }
  // Diferencia de hora de dormir: fin de semana (vie/sáb) menos días de semana.
  function weekendShift(list) {
    const we = [], wk = [];
    for (const [d, v] of list) { const wd = parse(d).getDay(); (wd === 5 || wd === 6 ? we : wk).push(hm(v.bed)); }
    const a = cmean(we), b = cmean(wk);
    return a == null || b == null ? null : Math.round(dist(a, b));
  }
  function outliers(list, s) {
    if (s.avgBed == null) return [];
    const lim = Math.max(60, 2 * s.spread);
    return list.filter(([, v]) => Math.abs(dist(hm(v.bed), s.avgBed)) > lim).map(([d, v]) => ({ d, v, off: Math.round(dist(hm(v.bed), s.avgBed)) }));
  }
  // Histograma en franjas de `size` minutos desde `start`; lo que cae fuera se suma al borde.
  function histogram(list, field, start, buckets = 14, size = 30) {
    const out = new Array(buckets).fill(0), mid = start + buckets * size / 2;
    for (const [, v] of list) {
      const off = dist(hm(v[field]), mid) + buckets * size / 2;
      out[Math.min(buckets - 1, Math.max(0, Math.floor(off / size)))]++;
    }
    return out;
  }
  function monday(s) { const d = parse(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); }
  function trend(rec, weeks = 26) {
    const start = move(monday(today()), -7 * (weeks - 1)), out = [];
    for (let w = 0; w < weeks; w++) {
      const a = move(start, 7 * w), b = move(a, 6);
      const list = Object.entries(rec).filter(([d]) => d >= a && d <= b);
      out.push({ week: a, bed: cmean(list.map(([, v]) => hm(v.bed))), wake: cmean(list.map(([, v]) => hm(v.wake))) });
    }
    return out;
  }
  function analyze(rec, rangeKey) {
    const list = inRange(rec, RANGES[rangeKey]), s = summarize(list);
    const w7 = summarize(inRange(rec, 7));
    return {
      list, ...s, last7: w7,
      deltaBed: s.avgBed == null || w7.avgBed == null ? null : Math.round(dist(w7.avgBed, s.avgBed)),
      deltaWake: s.avgWake == null || w7.avgWake == null ? null : Math.round(dist(w7.avgWake, s.avgWake)),
      streak: streak(rec), weekend: weekendShift(list), outliers: outliers(list, s), total: Object.keys(rec).length,
    };
  }
  const sign = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);

  // ---- decoración "inútil" (pero real) ----
  function moon() {
    const age = (((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) % 29.530588 + 29.530588) % 29.530588;
    const illum = Math.round((1 - Math.cos(2 * Math.PI * age / 29.530588)) / 2 * 100);
    return { age: age.toFixed(1), illum, waxing: age < 14.77 };
  }
  const hex = (n, len = 4) => (n >>> 0).toString(16).toUpperCase().padStart(len, '0').slice(-len);

  // ---- guardado simulado (mismo ritmo que mosaic-store: 600 ms) ----
  function fakeStore(onStatus) {
    let t = null;
    return { save() { onStatus('guardando'); clearTimeout(t); t = setTimeout(() => onStatus('guardado'), 600); } };
  }
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  return { pad, iso, parse, move, today, hm, clock, dist, durOf, fmtDur, short, DOW, cmean, genData, RANGES,
    inRange, analyze, histogram, trend, sign, moon, hex, fakeStore, reducedMotion, monday };
})();
