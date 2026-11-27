// Prototipos de Bitcoin: datos y gráfico comunes. Solo para previsualizar en el navegador;
// el widget final será un único archivo (sin archivos externos) y guardará preferencias con mosaic-store.
// Fuentes públicas sin clave, con CORS abierto (comprobado 2026-11-27): Coinbase Exchange, CoinGecko, alternative.me.
// Si una fuente falla se usan datos sintéticos y `fake` queda en true para avisarlo en pantalla.
'use strict';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- lo usan las páginas de prototipo que cargan este archivo
const BTC = (() => {
  const CB = 'https://api.exchange.coinbase.com/products/BTC-USD';
  const CG = 'https://api.coingecko.com/api/v3';
  const FNG = 'https://api.alternative.me/fng/?limit=30';

  const PERIODS = {
    '1D': { g: 3600, n: 24, label: '1 VELA = 1 HORA', span: 'ÚLTIMAS 24 HORAS' },
    '1W': { g: 21600, n: 28, label: '1 VELA = 6 HORAS', span: 'ÚLTIMOS 7 DÍAS' },
    '1M': { g: 86400, n: 30, label: '1 VELA = 1 DÍA', span: 'ÚLTIMOS 30 DÍAS' },
    '1Y': { g: 86400, n: 364, week: true, label: '1 VELA = 1 SEMANA', span: 'ÚLTIMAS 52 SEMANAS' },
  };

  // ---- formato (es-CL: punto de miles, coma decimal) ----
  const nf = (d) => new Intl.NumberFormat('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
  const f0 = nf(0), f1 = nf(1), f2 = nf(2);
  const usd = (n) => n == null ? '—' : f2.format(n);
  const int = (n) => n == null ? '—' : f0.format(n);
  const pct = (n, d = 2) => n == null ? '—' : (n >= 0 ? '+' : '−') + nf(d).format(Math.abs(n)) + ' %';
  function big(n) {                       // 1,22 BILLONES (10^12, sentido español)
    if (n == null) return '—';
    if (n >= 1e12) return f2.format(n / 1e12) + ' BILLONES';
    if (n >= 1e9) return f1.format(n / 1e9) + ' MIL MILLONES';
    if (n >= 1e6) return f1.format(n / 1e6) + ' MILLONES';
    return int(n);
  }
  const pad = (n) => String(n).padStart(2, '0');
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const DOW = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  function tlabel(t, p) {
    const d = new Date(t);
    if (p === '1D') return pad(d.getHours()) + ':00';
    if (p === '1W') return DOW[d.getDay()] + ' ' + pad(d.getDate());
    if (p === '1M') return pad(d.getDate()) + '-' + MES[d.getMonth()];
    return MES[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2);
  }
  function tlong(t, p) {
    const d = new Date(t), day = pad(d.getDate()) + '-' + MES[d.getMonth()] + '-' + d.getFullYear();
    if (p === '1D' || p === '1W') return day + ' ' + pad(d.getHours()) + ':00';
    if (p === '1Y') return 'SEMANA DEL ' + day;
    return day;
  }
  function ago(ms) {
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    return s < 60 ? `HACE ${s} S` : s < 3600 ? `HACE ${Math.floor(s / 60)} MIN` : s < 172800 ? `HACE ${Math.floor(s / 3600)} H` : `HACE ${Math.floor(s / 86400)} DÍAS`;
  }

  // ---- red ----
  async function j(url) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(url, { cache: 'no-store', signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(tm); }
  }

  // ---- datos sintéticos (solo si la red falla) ----
  let seed = 11;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  function fakeCandles(n, g, base = 61000) {
    const out = [], now = Math.floor(Date.now() / 1000 / g) * g;
    let c = base * (0.9 + rnd() * 0.1);
    for (let i = n - 1; i >= 0; i--) {
      const o = c, vol = 0.004 * Math.sqrt(g / 3600);
      c = o * (1 + (rnd() - 0.48) * vol * 2);
      out.push({ t: (now - i * g) * 1000, o, c, h: Math.max(o, c) * (1 + rnd() * vol), l: Math.min(o, c) * (1 - rnd() * vol), v: 50 + rnd() * 400 });
    }
    return out;
  }

  // ---- fuentes ----
  // Coinbase: [time, low, high, open, close, volume], más reciente primero.
  const toC = (r) => ({ t: r[0] * 1000, l: r[1], h: r[2], o: r[3], c: r[4], v: r[5] });
  async function candles(p) {
    const P = PERIODS[p];
    try {
      let rows;
      if (!P.week) rows = await j(`${CB}/candles?granularity=${P.g}`);
      else {
        const end = Date.now(), half = 182 * 86400e3, iso = (ms) => new Date(ms).toISOString();
        const [a, b] = await Promise.all([
          j(`${CB}/candles?granularity=86400&start=${iso(end - half)}&end=${iso(end)}`),
          j(`${CB}/candles?granularity=86400&start=${iso(end - 2 * half)}&end=${iso(end - half)}`),
        ]);
        rows = a.concat(b);
      }
      const seen = new Set();
      let list = rows.map(toC).filter((c) => !seen.has(c.t) && seen.add(c.t)).sort((x, y) => x.t - y.t);
      if (P.week) {                      // agrupar por semanas, alineadas para que la última incluya hoy
        const wk = [];
        for (let i = list.length; i > 0; i -= 7) {
          const g = list.slice(Math.max(0, i - 7), i);
          if (g.length < 7 && wk.length) break;
          wk.unshift({ t: g[0].t, o: g[0].o, c: g[g.length - 1].c, h: Math.max(...g.map((x) => x.h)), l: Math.min(...g.map((x) => x.l)), v: g.reduce((s, x) => s + x.v, 0) });
        }
        list = wk.slice(-52);
      } else list = list.slice(-P.n);
      if (!list.length) throw new Error('vacío');
      return { list, fake: false };
    } catch (e) {
      return { list: P.week ? fakeCandles(52, 604800) : fakeCandles(P.n, P.g), fake: true, err: String(e.message || e) };
    }
  }
  async function stats() {
    try {
      const s = await j(`${CB}/stats`);
      const last = +s.last, open = +s.open;
      if (!(last > 0 && open > 0)) throw new Error('datos inválidos');
      return { last, open, high: +s.high, low: +s.low, vol: +s.volume, ch: (last - open) / open * 100, fake: false };
    } catch (e) {
      const last = 61000 + rnd() * 1500, open = last * (0.98 + rnd() * 0.04);
      return { last, open, high: last * 1.01, low: open * 0.99, vol: 6000, ch: (last - open) / open * 100, fake: true, err: String(e.message || e) };
    }
  }
  async function panorama() {
    try {
      const [c, g] = await Promise.all([
        j(`${CG}/coins/bitcoin?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`),
        j(`${CG}/global`),
      ]);
      const m = c.market_data;
      return {
        cap: m.market_cap.usd, ath: m.ath.usd, athDate: m.ath_date.usd, athPct: m.ath_change_percentage.usd,
        supply: m.circulating_supply, max: m.max_supply || 21e6, clp: m.current_price.clp,
        clpCh: m.price_change_percentage_24h_in_currency && m.price_change_percentage_24h_in_currency.clp,
        dom: g.data.market_cap_percentage.btc, fake: false,
      };
    } catch (e) {
      return { cap: 1.22e12, ath: 126000, athDate: '2025-10-06T00:00:00Z', athPct: -51.2, supply: 19.96e6, max: 21e6, clp: 57.4e6, clpCh: 1.1, dom: 58.4, fake: true, err: String(e.message || e) };
    }
  }
  const FNG_ES = { 'Extreme Fear': 'MIEDO EXTREMO', Fear: 'MIEDO', Neutral: 'NEUTRAL', Greed: 'CODICIA', 'Extreme Greed': 'CODICIA EXTREMA' };
  async function fng() {
    try {
      const r = await j(FNG);
      const list = r.data.map((d) => ({ v: +d.value, k: FNG_ES[d.value_classification] || d.value_classification.toUpperCase(), t: +d.timestamp * 1000 })).reverse();
      if (!list.length) throw new Error('vacío');
      return { now: list[list.length - 1], list, fake: false };
    } catch (e) {
      const list = Array.from({ length: 30 }, (_, i) => ({ v: Math.round(20 + 30 * rnd()), k: 'MIEDO', t: Date.now() - (29 - i) * 864e5 }));
      return { now: list[29], list, fake: true, err: String(e.message || e) };
    }
  }

  // ---- gráfico de velas (SVG) ----
  // Velas: verde si cerró más arriba de lo que abrió, rojo si cerró más abajo.
  // Mecha fina = máximo y mínimo; cuerpo = apertura y cierre. Eje derecho = precio en USD; eje inferior = tiempo.
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; };
  function niceStep(range, n) {
    const raw = range / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / mag;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  }
  function chart(svg, list, p, opt = {}) {
    const W = opt.w || 520, H = opt.h || 180, R = opt.right ?? 58, B = 18, VH = opt.vol ? 30 : 0, T = 8;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('height', H);
    svg.textContent = '';
    if (!list.length) return;
    const plotW = W - R, plotH = H - B - VH - T - (VH ? 6 : 0);
    let lo = Math.min(...list.map((c) => c.l)), hi = Math.max(...list.map((c) => c.h));
    const padv = (hi - lo) * 0.06 || hi * 0.01; lo -= padv; hi += padv;
    const y = (v) => T + (hi - v) / (hi - lo) * plotH;
    const step = plotW / list.length, bw = Math.max(1.5, step * (opt.body || 0.62));
    const x = (i) => i * step + step / 2;

    // cuadrícula + eje de precio
    const g0 = el('g', { class: 'c-grid' }, svg);
    const st = niceStep(hi - lo, 4);
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) {
      el('line', { x1: 0, x2: plotW, y1: y(v), y2: y(v) }, g0);
      const tx = el('text', { x: plotW + 6, y: y(v) + 3, class: 'c-ax' }, svg);
      tx.textContent = int(v);
    }
    el('line', { x1: plotW, x2: plotW, y1: T, y2: T + plotH, class: 'c-frame' }, svg);
    // eje de tiempo: ~5 marcas
    const every = Math.max(1, Math.round(list.length / 5));
    for (let i = list.length - 1; i >= 0; i -= every) {
      el('line', { x1: x(i), x2: x(i), y1: T + plotH, y2: T + plotH + 3, class: 'c-frame' }, svg);
      const tx = el('text', { x: x(i), y: H - 4, class: 'c-ax', 'text-anchor': 'middle' }, svg);
      tx.textContent = tlabel(list[i].t, p);
    }
    // volumen (segmentos tipo ecualizador)
    if (VH) {
      const vmax = Math.max(...list.map((c) => c.v)), base = T + plotH + 6 + VH, gv = el('g', { class: 'c-vol' }, svg);
      const segs = 6, sh = VH / segs;
      list.forEach((c, i) => {
        const on = Math.max(1, Math.round(c.v / vmax * segs));
        for (let s = 0; s < segs; s++) el('rect', { x: x(i) - bw / 2, y: base - (s + 1) * sh + 1, width: bw, height: sh - 1.5, class: s < on ? (c.c >= c.o ? 'on up' : 'on dn') : 'off' }, gv);
      });
    }
    // velas
    const gc = el('g', { class: 'c-candles' }, svg);
    list.forEach((c, i) => {
      const up = c.c >= c.o, cls = up ? 'up' : 'dn';
      el('line', { x1: x(i), x2: x(i), y1: y(c.h), y2: y(c.l), class: 'c-wick ' + cls }, gc);
      const top = y(Math.max(c.o, c.c)), hgt = Math.max(1, Math.abs(y(c.o) - y(c.c)));
      el('rect', { x: x(i) - bw / 2, y: top, width: bw, height: hgt, class: 'c-body ' + cls }, gc);
    });
    // último precio
    const last = list[list.length - 1].c;
    el('line', { x1: 0, x2: plotW, y1: y(last), y2: y(last), class: 'c-last' }, svg);
    const lb = el('g', { class: 'c-lastlb' }, svg);
    el('rect', { x: plotW + 1, y: y(last) - 7, width: R - 1, height: 14 }, lb);
    el('text', { x: plotW + 5, y: y(last) + 3.5 }, lb).textContent = int(last);
    // máximo y mínimo del período
    const iH = list.reduce((a, c, i) => (c.h > list[a].h ? i : a), 0), iL = list.reduce((a, c, i) => (c.l < list[a].l ? i : a), 0);
    const mk = (i, v, dy, txt) => { const t = el('text', { x: Math.min(Math.max(x(i), 30), plotW - 30), y: y(v) + dy, class: 'c-mark', 'text-anchor': 'middle' }, svg); t.textContent = txt; };
    mk(iH, list[iH].h, -3, 'MÁX ' + int(list[iH].h));
    mk(iL, list[iL].l, 10, 'MÍN ' + int(list[iL].l));
    // cursor
    const cross = el('g', { class: 'c-cross', visibility: 'hidden' }, svg);
    const cv = el('line', { y1: T, y2: T + plotH }, cross), ch = el('line', { x1: 0, x2: plotW }, cross);
    const hit = el('rect', { x: 0, y: 0, width: plotW, height: H, fill: 'transparent' }, svg);
    hit.addEventListener('pointermove', (ev) => {
      const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W;
      const i = Math.min(list.length - 1, Math.max(0, Math.floor(px / step))), c = list[i];
      cross.setAttribute('visibility', 'visible');
      cv.setAttribute('x1', x(i)); cv.setAttribute('x2', x(i));
      ch.setAttribute('y1', y(c.c)); ch.setAttribute('y2', y(c.c));
      if (opt.onHover) opt.onHover(c, i);
    });
    hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); if (opt.onHover) opt.onHover(null); });
    // aparición rápida de izquierda a derecha (solo cambia el período; no en cada actualización)
    if (opt.reveal) { svg.classList.remove('c-reveal'); void svg.getBoundingClientRect(); svg.classList.add('c-reveal'); }
  }
  function ohlc(c, p) {
    if (!c) return '';
    const ch = (c.c - c.o) / c.o * 100;
    return `${tlong(c.t, p)} · AP ${int(c.o)} · MÁX ${int(c.h)} · MÍN ${int(c.l)} · CIERRE ${int(c.c)} · ${pct(ch)}`;
  }

  // ---- ciclo de actualización ----
  // Precio cada 30 s; velas cada 60 s (1D) o 5 min; panorama cada 5 min; ánimo cada hora.
  function start(h) {
    const st = { p: '1D', stats: null, candles: null, pano: null, fng: null, at: 0 };
    async function loadStats() { st.stats = await stats(); st.at = Date.now(); h.onStats && h.onStats(st.stats, st); }
    async function loadCandles(reveal) { const p = st.p, r = await candles(p); if (p !== st.p) return; st.candles = r; h.onCandles && h.onCandles(r, p, reveal, st); }
    async function loadPano() { st.pano = await panorama(); h.onPano && h.onPano(st.pano, st); }
    async function loadFng() { st.fng = await fng(); h.onFng && h.onFng(st.fng, st); }
    const all = Promise.all([loadStats(), loadCandles(true), loadPano(), loadFng()]);
    setInterval(loadStats, 30e3);
    setInterval(() => loadCandles(false), 60e3);
    setInterval(loadPano, 300e3);
    setInterval(loadFng, 3600e3);
    setInterval(() => h.onTick && h.onTick(st), 1000);
    return { st, ready: all, setPeriod(p) { if (p === st.p) return; st.p = p; loadCandles(true); } };
  }

  // ---- marco de previsualización (NO es parte del widget) ----
  function previewBar(current) {
    const bar = document.createElement('div');
    bar.className = 'pv';
    const pages = [['A-terminal.html', 'A · Terminal vertical'], ['B-consola.html', 'B · Consola dividida'], ['C-osciloscopio.html', 'C · Osciloscopio']];
    bar.innerHTML = '<b>Prototipos Bitcoin</b>' + pages.map(([f, n]) => `<a href="${f}"${f === current ? ' aria-current="page"' : ''}>${n}</a>`).join('') +
      '<span class="sp"></span><button type="button" id="pvCrt">Efecto tubo: sí</button><button type="button" id="pvBoot">Repetir arranque</button><small>datos reales · si falla la red, datos de prueba</small>';
    document.body.prepend(bar);
    bar.querySelector('#pvCrt').addEventListener('click', (e) => {
      const w = document.querySelector('.wa'), on = w.dataset.crt !== 'off';
      w.dataset.crt = on ? 'off' : 'on'; e.target.textContent = 'Efecto tubo: ' + (on ? 'no' : 'sí');
    });
    return bar;
  }

  // ---- arranque animado (~5 s; solo al abrir) ----
  function boot(w, lines, done) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const box = w.querySelector('.boot'), pre = [...w.querySelectorAll('.pre')];
    pre.forEach((e) => e.classList.remove('b-in'));
    if (reduce) { box.classList.add('gone'); pre.forEach((e) => e.classList.add('b-in')); done && done(); return; }
    box.innerHTML = lines.map((l) => `<p>${l}</p>`).join('') + '<div class="bar"><i></i></div>';
    box.classList.remove('gone', 'run');
    const ps = [...box.querySelectorAll('p')];
    ps.forEach((p, i) => setTimeout(() => p.classList.add('in'), 180 + i * 260));
    setTimeout(() => box.classList.add('run'), 200);
    const t0 = 200 + Math.max(ps.length * 260, 1400) + 250;
    setTimeout(() => box.classList.add('gone'), t0);
    pre.forEach((e, i) => setTimeout(() => e.classList.add('b-in'), t0 + 120 + i * 150));
    setTimeout(() => done && done(), t0 + 120 + pre.length * 150);
  }

  return { PERIODS, usd, int, big, pct, f1, f2, tlong, ago, chart, ohlc, start, previewBar, boot };
})();
