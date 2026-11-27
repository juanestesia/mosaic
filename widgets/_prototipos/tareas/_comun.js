// Prototipos del widget de tareas (radar). Motor común: datos, cálculos, radar en canvas,
// paneles, captura en una línea, animaciones y sonido. Solo para previsualizar en el navegador:
// el widget final será un único archivo y guardará con mosaic-store.
// Tareas de ejemplo: `tareas-ejemplo.json` (local, ignorado por git); si falta, se usan tareas de prueba.
// El historial de tareas terminadas (calibración y bitácora) es siempre sintético.
'use strict';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- lo usan las páginas de prototipo
const TRK = (() => {
  const MIN = 60e3, H = 60 * MIN, DAY = 24 * H;
  const AREAS = ['TRABAJO', 'ESTUDIO', 'PERSONAL'];
  const DOW = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const RINGS = [['HOY', 24], ['3 D', 72], ['1 SEM', 168], ['2 SEM', 336], ['1 MES', 720]];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf1 = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  // ---------- estado ----------
  const S = {
    tasks: [], log: [], hoy: [], eng: null, sel: null, seq: 0,
    prefs: { cap: 240, end: 20, sound: false },
    warp: 0, warpT: 0,
  };
  const now = () => Date.now() + S.warp;
  const task = (id) => S.tasks.find((t) => t.id === id);

  // ---------- formato ----------
  function fdur(m) {
    if (m == null || !isFinite(m)) return '—';
    m = Math.max(0, Math.round(m));
    if (m < 60) return m + ' MIN';
    const h = Math.floor(m / 60), r = m % 60;
    return h + ' H' + (r ? ' ' + pad(r) : '');
  }
  const fclock = (ms) => { const s = Math.floor(ms / 1000); return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60); };
  const fdate = (t) => { const d = new Date(t); return DOW[d.getDay()] + ' ' + pad(d.getDate()) + '-' + MES[d.getMonth()]; };
  const ftime = (t) => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  function fleft(ms) {
    if (ms == null) return 'SIN FECHA';
    if (ms < 0) return 'VENCIDA';
    if (ms < H) return Math.round(ms / MIN) + ' MIN';
    if (ms < 48 * H) return Math.round(ms / H) + ' H';
    return Math.round(ms / DAY) + ' D';
  }
  const sod = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const daysBetween = (a, b) => Math.round((sod(b) - sod(a)) / DAY);
  function hash01(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10007) / 10007; }

  // ---------- cálculos ----------
  // Calibración por tipo: real / estimado de las tareas terminadas (mínimo 2 para aplicarla).
  function factor(type) {
    const L = S.log.filter((l) => l.type === type && l.est > 0);
    if (L.length < 2) return { f: 1, n: L.length };
    return { f: L.reduce((s, l) => s + l.real, 0) / L.reduce((s, l) => s + l.est, 0), n: L.length };
  }
  // Minutos de trabajo disponibles entre ahora y la entrega (horas libres por día, hasta la hora de cierre).
  function avail(n, due) {
    const cap = S.prefs.cap, end = S.prefs.end;
    const endToday = new Date(n); endToday.setHours(end, 0, 0, 0);
    let m = Math.max(0, Math.min((Math.min(due, endToday.getTime()) - n) / MIN, cap));
    const d = new Date(sod(n));
    for (let i = 1; i < 400; i++) {
      d.setDate(d.getDate() + 1);
      const start = d.getTime() + (end * 60 - cap) * MIN;
      if (start >= due) break;
      m += Math.min(cap, (due - start) / MIN);
    }
    return m;
  }
  function isSessionDay(t, n) { return (t.days || []).includes(new Date(n).getDay()) && new Date(n).getHours() < S.prefs.end; }
  function sessionsLeft(t, n) {
    let c = 0; const d = new Date(sod(n));
    for (let i = 0; i < 400 && d.getTime() <= t.due; i++, d.setDate(d.getDate() + 1)) {
      if ((t.days || []).includes(d.getDay()) && !(i === 0 && new Date(n).getHours() >= S.prefs.end)) c++;
    }
    return c;
  }
  function info(t, n = now()) {
    const o = { until: t.due ? t.due - n : null, f: factor(t.type), today: 0 };
    if (t.mode === 'diario') {
      const left = t.due ? Math.max(0, daysBetween(n, t.due) + 1) : 1;
      const doneToday = t.doseDay === dayKey(n);
      o.need = t.daily * Math.max(0, left - (doneToday ? 1 : 0));
      o.today = doneToday ? 0 : t.daily;
      o.state = o.until < 0 ? 'vencida' : doneToday ? 'ok' : 'justo';
      o.note = t.daily + ' MIN/DÍA · ' + left + ' DÍAS · DOSIS DE HOY ' + (doneToday ? 'LISTA' : 'PENDIENTE');
    } else if (t.mode === 'dias') {
      const left = t.due ? sessionsLeft(t, n) : 0, done = t.sessions || 0, p = t.progress || 0;
      o.sessions = left;
      o.today = isSessionDay(t, n) ? (t.sessionMin || 0) : 0;
      const dias = (t.days || []).map((d) => DOW[d]).join('/');
      if (done >= 2 && p > 0) {
        const per = p / done, needS = Math.ceil((1 - p) / per);
        o.needS = needS;
        o.state = o.until < 0 ? 'vencida' : needS <= left * 0.75 ? 'ok' : needS <= left ? 'justo' : 'tarde';
        o.note = dias + ' · RITMO ' + Math.round(per * 100) + ' %/SESIÓN · FALTAN ' + needS + ' DE ' + left + ' SESIONES';
      } else {
        o.state = o.until < 0 ? 'vencida' : 'ok';
        o.note = dias + ' · ' + left + ' SESIONES HASTA LA ENTREGA · MIDIENDO TU RITMO';
      }
      o.need = (o.needS ?? left) * (t.sessionMin || 60);
    } else {
      o.need = Math.max(0, (t.est || 30) * o.f.f - (t.spent || 0));
      o.today = S.hoy.includes(t.id) ? o.need : 0;
      if (t.due) {
        const a = avail(n, t.due), r = o.need / Math.max(1, a);
        o.avail = a;
        o.state = o.until < 0 ? 'vencida' : r < 0.6 ? 'ok' : r <= 1 ? 'justo' : 'tarde';
        o.note = 'NECESITAS ' + fdur(o.need) + (o.f.n >= 2 ? ' (CALIBRADO ×' + nf1.format(o.f.f) + ')' : '') + ' · TIENES ' + fdur(a);
      } else { o.state = 'sinfecha'; o.note = 'SIN FECHA · ' + fdur(o.need) + ' DE TRABAJO'; }
    }
    return o;
  }
  const STW = { vencida: 4, tarde: 3, justo: 2, ok: 0.6, sinfecha: 0 };
  function score(t, o) { return t.imp * 1.1 + STW[o.state] + (o.until != null && o.until > 0 ? 2 / (1 + o.until / DAY) : 0); }
  function suggest() {
    const n = now(), pool = S.tasks.filter((t) => !t.dying);
    const inHoy = pool.filter((t) => S.hoy.includes(t.id));
    const list = (inHoy.length ? inHoy : pool).map((t) => [t, score(t, info(t, n))]).sort((a, b) => b[1] - a[1]);
    return list.length ? list[0][0] : null;
  }
  function why(t, o) {
    const r = [];
    if (o.state === 'vencida') r.push('ESTÁ VENCIDA');
    else if (o.state === 'tarde') r.push('EL TIEMPO YA NO TE ALCANZA');
    else if (o.state === 'justo') r.push(t.mode === 'diario' ? 'DOSIS DE HOY PENDIENTE' : 'VAS JUSTO DE TIEMPO');
    if (t.imp === 3) r.push('IMPORTANCIA MÁXIMA');
    if (o.until != null && o.until > 0) r.push('ENTREGA ' + fdate(t.due) + ' ' + ftime(t.due));
    return r.join(' · ') || 'MARGEN AMPLIO';
  }

  // ---------- captura en una línea ----------
  const WD = { dom: 0, domingo: 0, lun: 1, lunes: 1, mar: 2, martes: 2, mie: 3, miercoles: 3, jue: 4, jueves: 4, vie: 5, viernes: 5, sab: 6, sabado: 6 };
  const MO = { ene: 0, enero: 0, feb: 1, febrero: 1, mar: 2, marzo: 2, abr: 3, abril: 3, may: 4, mayo: 4, jun: 5, junio: 5, jul: 6, julio: 6, ago: 7, agosto: 7, sep: 8, sept: 8, septiembre: 8, oct: 9, octubre: 9, nov: 10, noviembre: 10, dic: 11, diciembre: 11 };
  const norm = (w) => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const WDRE = '(?:lun(?:es)?|mar(?:tes)?|mi[eé](?:rcoles)?|jue(?:ves)?|vie(?:rnes)?|s[aá]b(?:ado)?|dom(?:ingo)?)';
  const toMin = (v, u) => { const x = parseFloat(String(v).replace(',', '.')); return /^h/i.test(u) ? Math.round(x * 60) : Math.round(x); };
  function parse(s, n = now()) {
    let txt = ' ' + s.trim() + ' ';
    const r = { imp: 2, area: null, type: null, due: null, mode: 'bloque', est: null, daily: null, days: null, hh: null };
    const take = (re, fn) => { txt = txt.replace(re, (...m) => { fn(...m); return ' '; }); };
    take(/\s(!{1,3})(?=\s)/, (_, b) => { r.imp = b.length; });
    take(/\s#(\S+)/, (_, a) => { r.area = AREAS.find((x) => norm(x).startsWith(norm(a))) || null; });
    take(/\s@(\S+)/, (_, a) => { r.type = a.toUpperCase(); });
    take(/\s(\d+(?:[.,]\d+)?)\s*(h|hrs?|horas?|m|min|minutos?)\s*(?:al\s+d[ií]a|\/\s*d[ií]a|diarios?|por\s+d[ií]a|cada\s+d[ií]a)(?=\s)/i, (_, v, u) => { r.mode = 'diario'; r.daily = toMin(v, u); });
    const dl = (list) => list.split(/\s*(?:,|\sy\s|\se\s)\s*/i).map((w) => WD[norm(w).slice(0, 3)] ?? WD[norm(w)]).filter((x) => x != null);
    take(new RegExp('\\s(?:(?:los|cada)\\s+)?(' + WDRE + '(?:\\s*(?:,|\\sy\\s|\\se\\s)\\s*' + WDRE + ')+)(?:\\s+(?:de\\s+)?cada\\s+semana)?(?=\\s)', 'i'), (_, l) => { r.mode = 'dias'; r.days = dl(l); });
    take(new RegExp('\\scada\\s+(' + WDRE + ')(?=\\s)', 'i'), (_, l) => { r.mode = 'dias'; r.days = dl(l); });
    take(/\s(?:a\s+las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s)/i, (_, h, m, ap) => { let x = +h % 12; if (/p/i.test(ap)) x += 12; r.hh = [x, +(m || 0)]; });
    take(/\s(?:a\s+las\s+)?(\d{1,2}):(\d{2})(?=\s)/, (_, h, m) => { r.hh = [+h, +m]; });
    take(/\s(\d+(?:[.,]\d+)?)\s*(h|hrs?|horas?)(?:\s*(\d{1,2})\s*(?:m|min)?)?(?=\s)/i, (_, v, u, m) => { r.est = toMin(v, 'h') + (+m || 0); });
    take(/\s(\d+)\s*(m|min|minutos?)(?=\s)/i, (_, v) => { r.est = +v; });
    const base = new Date(sod(n));
    let day = null;
    take(/\spasado\s+ma[nñ]ana(?=\s)/i, () => { day = new Date(base); day.setDate(day.getDate() + 2); });
    take(/\sma[nñ]ana(?=\s)/i, () => { day = new Date(base); day.setDate(day.getDate() + 1); });
    take(/\shoy(?=\s)/i, () => { day = new Date(base); });
    take(/\s(\d{1,2})\s*(?:de\s+)?(ene\w*|feb\w*|mar\w*|abr\w*|may\w*|jun\w*|jul\w*|ago\w*|sep\w*|oct\w*|nov\w*|dic\w*)(?=\s)/i, (_, d, m) => {
      const mo = MO[norm(m)] ?? MO[norm(m).slice(0, 3)]; if (mo == null) return;
      day = new Date(base); day.setMonth(mo, +d); if (day.getTime() < base.getTime()) day.setFullYear(day.getFullYear() + 1);
    });
    take(/\s(\d{1,2})[/-](\d{1,2})(?=\s)/, (_, d, m) => { day = new Date(base); day.setMonth(+m - 1, +d); if (day.getTime() < base.getTime()) day.setFullYear(day.getFullYear() + 1); });
    take(new RegExp('\\s(?:el\\s+)?(' + WDRE + ')(?=\\s)', 'i'), (_, w) => {
      const wd = WD[norm(w).slice(0, 3)]; day = new Date(base); let k = (wd - day.getDay() + 7) % 7; if (k === 0) k = 7; day.setDate(day.getDate() + k);
    });
    if (!day && r.hh) day = new Date(base);
    if (day) { const [h, m] = r.hh || [23, 59]; day.setHours(h, m, 0, 0); r.due = day.getTime(); }
    let name = txt.replace(/\s+/g, ' ').trim();
    const STOP = /^(para|el|la|los|las|a|al|de|del|hasta|entrega|antes|y)$/i;
    let w = name.split(' ');
    while (w.length && STOP.test(w[w.length - 1])) w.pop();
    while (w.length && STOP.test(w[0])) w.shift();
    r.name = w.join(' ');
    if (!r.type && r.name) r.type = norm(r.name.split(' ')[0]).toUpperCase();
    if (!r.area) { const prev = S.log.find((l) => l.type === r.type) || S.tasks.find((t) => t.type === r.type); r.area = prev ? prev.area : AREAS[0]; }
    return r;
  }
  function chips(r) {
    const c = [];
    if (r.due) c.push(['ENTREGA', fdate(r.due) + ' ' + ftime(r.due)]); else c.push(['ENTREGA', 'SIN FECHA', 'dim']);
    if (r.mode === 'diario') c.push(['RITMO', r.daily + ' MIN/DÍA']);
    else if (r.mode === 'dias') c.push(['DÍAS', r.days.map((d) => DOW[d]).join(' / ')]);
    else c.push(['ESTIMA', r.est ? fdur(r.est) : '30 MIN (POR DEFECTO)', r.est ? '' : 'dim']);
    c.push(['IMPORTANCIA', '!'.repeat(r.imp)], ['ÁREA', r.area], ['TIPO', r.type || '—']);
    return c;
  }

  // ---------- sonido opcional (generado, sin archivos; apagado por defecto) ----------
  let ac = null;
  function tone(seq, type = 'sine', vol = 0.04) {
    if (!S.prefs.sound) return;
    try {
      ac = ac || new AudioContext();
      if (ac.state === 'suspended') ac.resume();
      let t = ac.currentTime + 0.01;
      for (const [f, d, f2, gap] of seq) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02); t += gap ?? d * 0.7;
      }
    } catch { /* sin audio */ }
  }
  const SND = {
    ping: (st) => tone([[st === 'tarde' || st === 'vencida' ? 1480 : 1120, 0.9, st === 'tarde' || st === 'vencida' ? 1440 : 1090]], 'sine', 0.025),
    pulse: (near) => tone([[620 + near * 500, 0.09]], 'square', 0.012),
    add: () => tone([[300, 0.5, 900, 0.25], [900, 0.7, 1500]], 'triangle', 0.035),
    done: () => tone([[1320, 0.16, 0, 0.14], [1760, 0.16, 0, 0.14], [2200, 0.9, 1100]], 'square', 0.022),
    tick: () => tone([[1800, 0.03]], 'square', 0.01),
    engage: () => tone([[440, 0.07, 0, 0.09], [660, 0.07, 0, 0.09], [880, 0.07, 0, 0.11], [1320, 0.55, 1760]], 'square', 0.028),
    fax: () => tone([[1100, 0.16, 0, 0.19], [2100, 0.16, 0, 0.19], [1300, 0.32, 1900, 0.34], [2400, 0.28, 900, 0.3], [1650, 0.5, 1650]], 'sine', 0.018),
  };

  // ---------- datos de ejemplo ----------
  const FILL = [ // tareas de prueba genéricas para poblar el radar
    { name: 'Pagar cuentas del mes', area: 'PERSONAL', type: 'PAGAR', mode: 'bloque', due: 3, hh: [20, 0], est: 20, imp: 2 },
    { name: 'Preparar demo para cliente', area: 'TRABAJO', type: 'PREPARAR', mode: 'bloque', due: 5, hh: [12, 0], est: 120, imp: 3 },
    { name: 'Renovar licencia de conducir', area: 'PERSONAL', type: 'RENOVAR', mode: 'bloque', due: 15, est: 90, imp: 2 },
    { name: 'Leer paper de agentes', area: 'ESTUDIO', type: 'LEER', mode: 'bloque', due: null, est: 60, imp: 1, age: 20 },
    { name: 'Ordenar fotos del viaje', area: 'PERSONAL', type: 'ORDENAR', mode: 'bloque', due: null, est: 120, imp: 1 },
    { name: 'Informe trimestral', area: 'TRABAJO', type: 'INFORME', mode: 'bloque', due: 26, est: 180, imp: 3 },
  ];
  const DEMO = [ // si no existe tareas-ejemplo.json
    { name: 'Curso online módulo 3', area: 'ESTUDIO', type: 'CURSO', mode: 'diario', due: 7, daily: 30, imp: 2 },
    { name: 'Prototipo de iluminación', area: 'TRABAJO', type: 'POC', mode: 'dias', due: 23, days: [2, 4], imp: 3 },
    { name: 'Mejora de app de voz', area: 'TRABAJO', type: 'MEJORA', mode: 'bloque', due: 0, hh: [18, 0], est: 180, imp: 3 },
  ];
  function fromSpec(x) {
    let due = null;
    if (typeof x.due === 'string') due = new Date(x.due).getTime();
    else if (typeof x.due === 'number') { const d = new Date(sod(Date.now())); d.setDate(d.getDate() + x.due); const [h, m] = x.hh || [23, 59]; d.setHours(h, m, 0, 0); due = d.getTime(); }
    return {
      id: 'TRK-' + pad(++S.seq).padStart(3, '0'), name: x.name, area: x.area || AREAS[0], type: (x.type || norm(x.name.split(' ')[0])).toUpperCase(),
      mode: x.mode || 'bloque', due, est: x.est ?? null, daily: x.daily ?? null, days: x.days ?? null, sessionMin: x.sessionMin ?? null,
      imp: x.imp || 2, spent: 0, sessions: 0, progress: 0, created: Date.now() - (x.age || 1) * DAY, touched: Date.now() - (x.age || 1) * DAY,
    };
  }
  function synthLog() { // ~40 tareas terminadas en 8 semanas con desvíos distintos por tipo
    let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const T = [['INFORME', 'TRABAJO', 120, 1.45], ['MEJORA', 'TRABAJO', 150, 1.3], ['REUNIÓN', 'TRABAJO', 45, 1.1], ['CURSO', 'ESTUDIO', 30, 0.95], ['PAGAR', 'PERSONAL', 20, 1.5], ['POC', 'TRABAJO', 240, 1.7]];
    const out = [];
    for (let i = 0; i < 42; i++) {
      const [type, area, e, f] = T[Math.floor(rnd() * T.length)];
      const est = Math.round(e * (0.6 + rnd() * 0.8) / 15) * 15 || 15;
      out.push({ name: type.toLowerCase() + ' #' + (i + 1), type, area, est, real: Math.round(est * f * (0.8 + rnd() * 0.4)), at: Date.now() - Math.floor(rnd() * 56 + 1) * DAY });
    }
    return out;
  }
  async function loadData() {
    let src = DEMO, real = false;
    try { const r = await fetch('tareas-ejemplo.json', { cache: 'no-store' }); if (r.ok) { src = await r.json(); real = true; } } catch { /* usa DEMO */ }
    S.tasks = src.concat(FILL).map(fromSpec);
    S.log = synthLog();
    S.hoy = [];
    const n = now(), ranked = S.tasks.map((t) => [t, score(t, info(t, n))]).sort((a, b) => b[1] - a[1]);
    S.hoy = ranked.slice(0, 2).map((x) => x[0].id);
    return real;
  }

  // ---------- radar ----------
  // shape: 'circle' (360°) | 'fan' (abanico, tú abajo). mode: 'sweep' (barrido giratorio) | 'pulse' (onda que sale desde ti).
  const R = { blips: new Map(), fx: [], hits: [], mis: [], sparks: [], nextShot: 0, burst: 0, t0: performance.now() };
  let cv, ctx, W = 0, Hh = 0, G, opt, col = {}, fxc, fxx, host, hover = null, lastPulse = -1;
  function readCols() {
    const cs = getComputedStyle(host);
    for (const k of ['ph', 'ph2', 'ph3', 'ph4', 'ok', 'warn', 'hot', 'white', 'acc', 'cy', 'bg0']) col[k] = cs.getPropertyValue('--' + k).trim() || '#9dffc4';
  }
  const stCol = (st) => ({ ok: col.ok, justo: col.warn, tarde: col.hot, vencida: col.hot, sinfecha: col.ph2 })[st];
  function fit() {
    const dpr = devicePixelRatio || 1;
    W = cv.clientWidth; Hh = cv.clientHeight;
    cv.width = W * dpr; cv.height = Hh * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (opt.shape === 'fan') { const Rr = Math.min(W / 2 - 34, Hh - 40); G = { cx: W / 2, cy: Hh - 22, R: Rr, a0: Math.PI + 0.16, span: Math.PI - 0.32 }; }
    else { const Rr = Math.min(W, Hh) / 2 - 34; G = { cx: W / 2, cy: Hh / 2, R: Rr, a0: -Math.PI / 2 - Math.PI / AREAS.length, span: Math.PI * 2 }; }
    if (G.R < 40) G.R = 40;                // panel muy chico o widget oculto: evita radios negativos
    const r = host.getBoundingClientRect();
    fxc.width = r.width * dpr; fxc.height = r.height * dpr; fxx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ringR = (k) => 0.14 + 0.78 * k / RINGS.length;
  function r01(t, o, ts) {
    if (o.until == null) return 0.985;
    const h = o.until / H;
    if (h < 0) return 0.07;
    let prev = 0;
    for (let k = 0; k < RINGS.length; k++) {
      const lim = RINGS[k][1];
      if (h <= lim) return ringR(k) + (ringR(k + 1) - ringR(k)) * ((h - prev) / (lim - prev));
      prev = lim;
    }
    void ts;
    return ringR(RINGS.length) + 0.04 * Math.min(1, (h - 720) / 2160);
  }
  function sector(area) { const i = Math.max(0, AREAS.indexOf(area)), w = G.span / AREAS.length; return [G.a0 + i * w, G.a0 + (i + 1) * w]; }
  function angleOf(t, o, ts) {
    const [s0, s1] = sector(t.area), mid = 0.15 + 0.7 * hash01(t.id);
    if (o.until == null) return s0 + (s1 - s0) * (0.5 + 0.38 * Math.sin(ts / 1000 * 0.04 + hash01(t.id) * 6.28));
    return s0 + (s1 - s0) * mid;
  }
  const P = (r, a) => [G.cx + Math.cos(a) * r * G.R, G.cy + Math.sin(a) * r * G.R];
  function sizeOf(o) { return Math.max(3.5, Math.min(12, 3 + Math.sqrt((o.need || 30) / 60) * 3.2)); }
  // edad (s) desde que el barrido o la onda pasó por el punto
  function ageOf(r, a, ts) {
    const per = opt.period * 1000, ph = (ts - R.t0) % per;
    if (opt.mode === 'pulse') { const at = (r / 1.15) * per; return ((ph - at + per) % per) / 1000; }
    const sw = G.a0 + (ph / per) * Math.PI * 2;
    const d = ((sw - a) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2);
    return d / (Math.PI * 2) * opt.period;
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    if (document.hidden || !G) return;
    const dt = Math.min(0.5, (ts - (R.last || ts)) / 1000); R.last = ts;
    S.warp += (S.warpT - S.warp) * (reduce ? 1 : 1 - Math.exp(-dt / 0.55));
    const n = now();
    ctx.clearRect(0, 0, W, Hh);
    const { cx, cy } = G, Rp = G.R, full = opt.shape !== 'fan';
    ctx.lineWidth = 1; ctx.font = (opt.fs - 1) + 'px "Cascadia Mono", Consolas, monospace'; ctx.textBaseline = 'middle';
    // sectores
    AREAS.forEach((a, i) => {
      const [s0, s1] = sector(a);
      ctx.strokeStyle = col.ph3; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(...P(0.05, s0)); ctx.lineTo(...P(1.02, s0)); ctx.stroke();
      if (!full && i === AREAS.length - 1) { ctx.beginPath(); ctx.moveTo(...P(0.05, s1)); ctx.lineTo(...P(1.02, s1)); ctx.stroke(); }
      ctx.setLineDash([]);
      const m = (s0 + s1) / 2, [lx, ly] = P(1.09, m);
      ctx.fillStyle = col.ph2; ctx.textAlign = 'center'; ctx.font = opt.fs + 'px "Cascadia Mono", Consolas, monospace';
      ctx.fillText(a, lx, ly); ctx.font = (opt.fs - 1) + 'px "Cascadia Mono", Consolas, monospace';
    });
    // anillos
    const ar0 = full ? 0 : G.a0, ar1 = full ? Math.PI * 2 : G.a0 + G.span;
    RINGS.forEach(([lb], k) => {
      const rr = ringR(k + 1) * Rp;
      ctx.strokeStyle = k === 0 ? col.ph2 : col.ph3; ctx.beginPath(); ctx.arc(cx, cy, rr, ar0, ar1); ctx.stroke();
      ctx.fillStyle = col.ph2; ctx.textAlign = 'left';
      const la = full ? -Math.PI / 2 + 0.035 : G.a0 + G.span + 0.02;
      const [tx, ty] = [cx + Math.cos(la) * rr + 3, cy + Math.sin(la) * rr - (full ? 0 : 6)];
      ctx.fillText(lb, tx, ty);
    });
    ctx.strokeStyle = col.ph3; ctx.setLineDash([1, 5]); ctx.beginPath(); ctx.arc(cx, cy, 0.985 * Rp, ar0, ar1); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = col.ph2; ctx.beginPath(); ctx.arc(cx, cy, ringR(0) * Rp, ar0, ar1); if (!full) ctx.closePath(); ctx.stroke();
    // barrido / onda
    const per = opt.period * 1000, ph = ((ts - R.t0) % per) / per;
    if (!reduce) {
      if (opt.mode === 'sweep') {
        const sw = G.a0 + ph * Math.PI * 2, trail = 0.9;
        const g = ctx.createConicGradient(sw - trail, cx, cy);
        g.addColorStop(0, 'transparent'); g.addColorStop(trail / (Math.PI * 2), col.ph4.replace(/[\d.]+\)$/, '0.32)')); g.addColorStop(trail / (Math.PI * 2) + 0.001, 'transparent'); g.addColorStop(1, 'transparent');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = col.ph; ctx.shadowColor = col.ph; ctx.shadowBlur = 10; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...P(1, sw)); ctx.stroke(); ctx.shadowBlur = 0;
      } else {
        const rw = ph * 1.15;
        if (rw <= 1.02) {
          const band = ctx.createRadialGradient(cx, cy, Math.max(0, (rw - 0.12) * Rp), cx, cy, rw * Rp);
          band.addColorStop(0, 'transparent'); band.addColorStop(1, col.ph4.replace(/[\d.]+\)$/, '0.3)'));
          ctx.fillStyle = band; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, rw * Rp, ar0, ar1); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = col.ph; ctx.shadowColor = col.ph; ctx.shadowBlur = 12; ctx.globalAlpha = 1 - rw * 0.6;
          ctx.beginPath(); ctx.arc(cx, cy, rw * Rp, ar0, ar1); ctx.stroke(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
        }
        const k = Math.floor((ts - R.t0) / per);
        if (k !== lastPulse) { lastPulse = k; let near = 0; S.tasks.forEach((t) => { const o = info(t, n); if (o.until != null) near = Math.max(near, 1 - r01(t, o, ts)); }); SND.pulse(near); }
      }
    }
    // centro
    ctx.fillStyle = col.ph; ctx.shadowColor = col.ph; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(cx, cy, 3 + (reduce ? 0 : Math.sin(ts / 400) * 0.8), 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.textAlign = 'center'; ctx.fillText('TÚ', cx, cy + (full ? 13 : -12));
    // puntos
    const k = reduce ? 1 : 1 - Math.exp(-dt / 0.8), jobs = [];
    R.focus = (R.focus || 0) + ((S.eng ? 1 : 0) - (R.focus || 0)) * (reduce ? 1 : 1 - Math.exp(-dt / 0.4));
    for (const t of S.tasks) {
      const o = info(t, n); let b = R.blips.get(t.id);
      const rT = r01(t, o, ts), aT = angleOf(t, o, ts);
      if (t.pending) continue;
      if (!b) { b = { r: reduce ? rT : 1.18, a: aT, al: reduce ? 1 : 0, born: ts + R.blips.size * 260, prevAge: 99 }; R.blips.set(t.id, b); }
      if (ts < b.born) continue;
      if (t.dying) continue;
      b.r += (rT - b.r) * (b.r > 1.0 ? 1 - Math.exp(-dt / 0.9) : k); b.a += (aT - b.a) * k; b.al = Math.min(1, b.al + dt / 1.2);
      const [x, y] = P(b.r, b.a); b.x = x; b.y = y;
      const age = reduce ? 0 : ageOf(b.r, b.a, ts);
      if (age < b.prevAge - 0.5 && ts - b.born > 900) { R.hits.push({ x, y, t0: ts, c: stCol(o.state) }); if (o.state === 'tarde' || o.state === 'vencida' || S.sel === t.id) SND.ping(o.state); }
      b.prevAge = age;
      let I = reduce ? 1 : Math.max(0.14, Math.exp(-age / 2.4));
      if (o.state === 'vencida') I = Math.max(I, 0.55 + 0.45 * Math.sin(ts / 180));
      if (hover === t.id || S.sel === t.id || S.eng?.id === t.id) I = Math.max(I, 0.85);
      const c = stCol(o.state); let sz = sizeOf(o);
      if (b.pop) { const p = (ts - b.pop) / 850; if (p >= 1) b.pop = 0; else { sz *= p < 0.22 ? 0.2 + p / 0.22 * 2.4 : 2.6 - (p - 0.22) / 0.78 * 1.6; I = 1; } }
      // con una tarea enganchada, las demás se apagan y encogen
      const dim = S.eng && S.eng.id !== t.id ? R.focus : 0, al = b.al * (1 - 0.75 * dim);
      sz *= 1 - 0.35 * dim; if (dim) I = Math.min(I, 1 - 0.5 * dim);
      ctx.globalAlpha = al;
      // estela de aproximación
      if (o.until != null && b.r < 0.95) {
        const [tx, ty] = P(Math.min(0.985, b.r + 0.07), b.a);
        const gr = ctx.createLinearGradient(tx, ty, x, y); gr.addColorStop(0, 'transparent'); gr.addColorStop(1, c);
        ctx.strokeStyle = gr; ctx.globalAlpha = al * 0.35 * (0.4 + I); ctx.lineWidth = sz * 0.9; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke(); ctx.lineWidth = 1;
      }
      ctx.globalAlpha = al * I;
      ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 6 + 14 * I;
      ctx.beginPath(); ctx.arc(x, y, sz, 0, Math.PI * 2);
      if (o.state === 'sinfecha') { ctx.strokeStyle = c; ctx.stroke(); } else ctx.fill();
      ctx.shadowBlur = 0;
      if (t.imp === 3) { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(x, y, sz + 4, 0, Math.PI * 2); ctx.stroke(); }
      // etiqueta: se dibuja después de todos los puntos (ver más abajo)
      jobs.push({ t, o, b, x, y, sz, c, I, dim, chars: reduce ? 99 : Math.floor((ts - b.born - 500) / 45) });
      // enganche: mira giratoria + línea al centro
      if (S.eng?.id === t.id) {
        ctx.strokeStyle = col.white; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -ts / 40;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
        ctx.save(); ctx.translate(x, y); ctx.rotate(reduce ? 0 : ts / 900); const q = sz + 9;
        for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(q, -4); ctx.lineTo(q, 4); ctx.moveTo(q, 0); ctx.lineTo(q - 4, 0); ctx.stroke(); }
        ctx.restore();
      } else if (S.sel === t.id) {
        ctx.strokeStyle = col.white; const q = sz + 7;
        ctx.strokeRect(x - q, y - q, q * 2, q * 2);
      }
    }
    drawLabels(jobs);
    // ecos del barrido
    R.hits = R.hits.filter((h) => ts - h.t0 < 900);
    for (const h of R.hits) { const p = (ts - h.t0) / 900; ctx.strokeStyle = h.c; ctx.globalAlpha = (1 - p) * 0.6; ctx.beginPath(); ctx.arc(h.x, h.y, 4 + p * 16, 0, Math.PI * 2); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // enganche: duelo de cohetes entre tú y la tarea mientras corre el cronómetro (sin sonido)
    const et = S.eng && S.eng.run ? task(S.eng.id) : null, eb = et && !et.dying ? R.blips.get(et.id) : null;
    if (eb && eb.x != null && !reduce) {
      if (ts >= R.nextShot) {
        R.mis.push({ t0: ts, dur: 700 + Math.random() * 500, you: Math.random() < 0.55, bend: (Math.random() < 0.5 ? -1 : 1) * (0.22 + Math.random() * 0.4) });
        R.nextShot = ts + (R.burst > 0 ? (R.burst--, 140) : 380 + Math.random() * 700);
      }
      drawMissiles(ts, eb, stCol(info(et, n).state));
    } else R.mis = [];
    drawSparks(ts);
    drawFx(ts);
  }
  // Etiquetas legibles: placa oscura detrás, sin taparse entre sí ni tapar puntos.
  // Prueba a la derecha y a la izquierda del punto, desplazándose arriba/abajo; si se aleja, la une con una línea.
  function drawLabels(jobs) {
    // obstáculos: los puntos (los apagados por el foco no cuentan, para que la tarea enganchada tenga sitio)
    const obst = jobs.filter((j) => j.dim < 0.5).map((j) => [j.x - j.sz - 3, j.y - j.sz - 3, (j.sz + 3) * 2, (j.sz + 3) * 2]);
    const hit = (r) => obst.some((q) => r[0] < q[0] + q[2] && r[0] + r[2] > q[0] && r[1] < q[1] + q[3] && r[1] + r[3] > q[1]);
    const pri = (j) => (S.eng?.id === j.t.id ? -20 : 0) + (S.sel === j.t.id || hover === j.t.id ? -9 : 0) + j.b.r;
    jobs.sort((a, b) => pri(a) - pri(b));
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    for (const j of jobs) {
      // escala: cerca de la entrega (centro) ×1; lejos (borde) ×0,5. La enganchada crece; las demás encogen.
      const near = 1 - 0.5 * Math.min(1, Math.max(0, (j.b.r - 0.07) / 0.92));
      const sc = near * (S.eng?.id === j.t.id ? 1 + 0.15 * R.focus : 1 - 0.25 * j.dim);
      const fs = Math.max(4, opt.fs * sc), lh = fs * 1.3;
      const F1 = fs.toFixed(1) + 'px "Cascadia Mono", Consolas, monospace', F2 = (fs * 0.88).toFixed(1) + 'px "Cascadia Mono", Consolas, monospace';
      const nm = j.t.name.toUpperCase(), s1 = nm.length > 24 ? nm.slice(0, 23) + '…' : nm;
      const s2 = j.t.id + ' · ' + fleft(j.o.until) + ' · ' + fdur(j.o.need);
      ctx.font = F1; const w1 = ctx.measureText(s1).width; ctx.font = F2; const w2 = ctx.measureText(s2).width;
      const pad = fs * 0.6, w = Math.max(w1, w2) + pad * 2, h = lh * 2 + 4;
      const prefR = j.x < W * 0.62, sides = prefR ? [1, -1] : [-1, 1];
      let best = null;
      outer: for (const sd of sides) {
        for (const k of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
          const rx = sd > 0 ? j.x + j.sz + 6 : j.x - j.sz - 6 - w, ry = j.y - h / 2 + k * h * 0.58;
          if (rx < 2 || rx + w > W - 2 || ry < 2 || ry + h > Hh - 20) continue;
          const r = [rx, ry, w, h];
          if (!hit(r)) { best = r; break outer; }
        }
      }
      // radar angosto: probar encima y debajo del punto, centrada
      if (!best) {
        const cxr = Math.max(2, Math.min(W - w - 2, j.x - w / 2));
        for (const ry of [j.y - j.sz - 6 - h, j.y + j.sz + 6, j.y - j.sz - 6 - h * 1.6, j.y + j.sz + 6 + h * 0.6]) {
          if (ry < 2 || ry + h > Hh - 20) continue;
          const r = [cxr, ry, w, h];
          if (!hit(r)) { best = r; break; }
        }
      }
      if (!best) {                              // sin hueco: se queda junto al punto, pero siempre dentro del radar
        const fx = prefR ? j.x + j.sz + 6 : j.x - j.sz - 6 - w;
        best = [Math.max(2, Math.min(W - w - 2, fx)), Math.max(2, Math.min(Hh - h - 20, j.y - h / 2)), w, h];
      }
      obst.push(best);
      const [rx, ry] = best, a = j.b.al * (1 - 0.7 * j.dim), Ia = 0.55 + 0.45 * j.I;
      if (Math.abs(ry + h / 2 - j.y) > 2) {
        ctx.strokeStyle = j.c; ctx.globalAlpha = a * 0.5; ctx.beginPath(); ctx.moveTo(j.x, j.y);
        ctx.lineTo(rx < j.x ? rx + w : rx, ry + h / 2); ctx.stroke();
      }
      ctx.globalAlpha = a * 0.8; ctx.fillStyle = col.bg0; ctx.fillRect(rx, ry, w, h);
      ctx.globalAlpha = a * Ia; ctx.fillStyle = j.c; ctx.fillRect(rx, ry, Math.max(2, fs * 0.18), h);
      if (S.eng?.id === j.t.id) { ctx.globalAlpha = R.focus; ctx.strokeStyle = j.c; ctx.strokeRect(rx + 0.5, ry + 0.5, w - 1, h - 1); }
      ctx.globalAlpha = a * Ia;
      ctx.font = F1; ctx.fillStyle = col.white; ctx.fillText(s1.slice(0, Math.max(0, j.chars)), rx + pad, ry + 2 + lh / 2);
      if (j.chars > nm.length) { ctx.font = F2; ctx.fillStyle = j.c; ctx.fillText(s2, rx + pad, ry + 2 + lh * 1.5); }
    }
    ctx.globalAlpha = 1;
  }
  function drawMissiles(ts, eb, ec) {
    const ax = G.cx, ay = G.cy;
    R.mis = R.mis.filter((m) => !m.hit);
    for (const m of R.mis) {
      const p = Math.min(1, (ts - m.t0) / m.dur); if (p < 0) continue;
      const [sx, sy, tx, ty] = m.you ? [ax, ay, eb.x, eb.y] : [eb.x, eb.y, ax, ay];
      const dx = tx - sx, dy = ty - sy;
      const qx = (sx + tx) / 2 - dy * m.bend, qy = (sy + ty) / 2 + dx * m.bend;
      const B = (u) => [(1 - u) * (1 - u) * sx + 2 * (1 - u) * u * qx + u * u * tx, (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * qy + u * u * ty];
      const u = Math.pow(p, 1.45), c = m.you ? col.white : ec;
      ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.globalAlpha = 0.2; ctx.beginPath();
      for (let k = 0; k <= 10; k++) { const [x, y] = B(Math.max(0, u - 0.3 + k * 0.025)); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
      const [hx, hy] = B(u), [bx, by] = B(Math.max(0, u - 0.04)), L = Math.hypot(hx - bx, hy - by) || 1;
      ctx.globalAlpha = 1; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.shadowColor = c; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(hx - (hx - bx) / L * 9, hy - (hy - by) / L * 9); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.shadowBlur = 0; ctx.lineWidth = 1; ctx.lineCap = 'butt';
      if (p >= 1) {
        m.hit = true; R.hits.push({ x: tx, y: ty, t0: ts, c });
        for (let i = 0; i < 7; i++) { const a = Math.random() * 6.283, sp = 25 + Math.random() * 45; R.sparks.push({ x: tx, y: ty, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: ts, c }); }
      }
    }
  }
  function drawSparks(ts) {
    R.sparks = R.sparks.filter((s) => ts - s.t0 < 450);
    for (const s of R.sparks) {
      const p = (ts - s.t0) / 450, x = s.x + s.vx * p, y = s.y + s.vy * p;
      ctx.strokeStyle = s.c; ctx.globalAlpha = 1 - p; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - s.vx * 0.07, y - s.vy * 0.07); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }
  // efectos sobre todo el widget: ondas de alta, partículas al terminar, sellos
  function drawFx(ts) {
    const r = host.getBoundingClientRect();
    fxx.clearRect(0, 0, r.width, r.height);
    R.fx = R.fx.filter((f) => ts - f.t0 < f.dur);
    for (const f of R.fx) {
      if (ts < f.t0) continue;
      const p = Math.min(1, (ts - f.t0) / f.dur);
      if (f.k === 'ring') {
        fxx.strokeStyle = f.c; fxx.globalAlpha = (1 - p) * 0.8; fxx.lineWidth = 2 * (1 - p) + 0.5;
        fxx.beginPath(); fxx.arc(f.x, f.y, 6 + p * f.size, 0, Math.PI * 2); fxx.stroke();
      } else if (f.k === 'part') {
        // fase 1: explosión; fase 2: viaje curvo hasta la bitácora
        const e = Math.min(1, p / 0.3), q = Math.max(0, (p - 0.3) / 0.7), qe = q * q * (3 - 2 * q);
        const bx = f.x + f.vx * (1 - Math.pow(1 - e, 3)), by = f.y + f.vy * (1 - Math.pow(1 - e, 3));
        const mx = (bx + f.tx) / 2 + f.cv, my = Math.min(by, f.ty) - 60;
        const x = (1 - qe) * (1 - qe) * bx + 2 * (1 - qe) * qe * mx + qe * qe * f.tx, y = (1 - qe) * (1 - qe) * by + 2 * (1 - qe) * qe * my + qe * qe * f.ty;
        fxx.fillStyle = f.c; fxx.globalAlpha = 1 - q * 0.3; fxx.shadowColor = f.c; fxx.shadowBlur = 8;
        fxx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4); fxx.shadowBlur = 0;
      } else if (f.k === 'implode') {
        fxx.strokeStyle = f.c; fxx.globalAlpha = 1 - p; fxx.lineWidth = 1.5;
        fxx.beginPath(); fxx.arc(f.x, f.y, (1 - p) * 26, 0, Math.PI * 2); fxx.stroke();
        fxx.fillStyle = f.c; fxx.globalAlpha = (1 - p) * 0.9; fxx.beginPath(); fxx.arc(f.x, f.y, 2 + (1 - p) * 4, 0, Math.PI * 2); fxx.fill();
      }
    }
    fxx.globalAlpha = 1; fxx.lineWidth = 1;
  }
  const relHost = (x, y) => { const a = cv.getBoundingClientRect(), b = host.getBoundingClientRect(); return [x + a.left - b.left, y + a.top - b.top]; };
  function burstTo(b, c, targetEl) {
    const [x, y] = relHost(b.x, b.y), hb = host.getBoundingClientRect();
    let tx = x, ty = y - 100;
    if (targetEl) { const tr = targetEl.getBoundingClientRect(); tx = tr.left - hb.left + tr.width / 2; ty = tr.top - hb.top + tr.height / 2; }
    const ts = performance.now();
    R.fx.push({ k: 'implode', x, y, c, t0: ts, dur: 500 });
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, s = 14 + Math.random() * 46;
      R.fx.push({ k: 'part', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, tx: tx + (Math.random() - 0.5) * 10, ty: ty + (Math.random() - 0.5) * 6, cv: (Math.random() - 0.5) * 160, c, t0: ts + i * 6, dur: 1700 + Math.random() * 500 });
    }
  }
  function hitTest(e) {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 16;
    for (const t of S.tasks) { const b = R.blips.get(t.id); if (!b || t.dying || b.x == null) continue; const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = t.id; } }
    return best;
  }

  // ---------- paneles ----------
  const $ = (id) => host.querySelector('#' + id);
  const head = (t, sub) => `<div class="sec"><span>${t}</span></div><p class="hint">${sub}</p>`;
  function renderNow() {
    const el = $('now'); if (!el) return;
    const eng = S.eng && task(S.eng.id), t = eng || suggest();
    if (!t) { el.innerHTML = head('AHORA', 'UNA SOLA TAREA A LA VEZ') + '<p class="empty">SIN CONTACTOS · ESCRIBE UNA TAREA ABAJO</p>'; return; }
    const o = info(t);
    el.innerHTML = head('AHORA', eng ? 'ENGANCHADA · EL CRONÓMETRO MIDE TU TIEMPO REAL' : 'SUGERENCIA · LO MÁS IMPORTANTE QUE TODAVÍA CABE') +
      `<div class="now-name st-${o.state}"><small>${t.id}</small>${esc(t.name)}</div><div class="now-why">${why(t, o)}</div>` +
      (eng ? `<div class="clock num" id="clock">${fclock(elapsed())}</div><div class="btns"><button data-act="pause">${S.eng.run ? 'PAUSAR' : 'SEGUIR'}</button><button class="pri" data-act="finish" data-id="${t.id}">${doneLabel(t)}</button></div>`
        : `<div class="btns"><button class="pri" data-act="engage" data-id="${t.id}">ENGANCHAR ▸</button><button data-act="select" data-id="${t.id}">VER EN RADAR</button></div>`);
  }
  const doneLabel = (t) => t.mode === 'diario' ? 'DOSIS HECHA ✓' : t.mode === 'dias' ? 'SESIÓN HECHA ✓' : 'TERMINAR ✓';
  const elapsed = () => S.eng ? S.eng.acc + (S.eng.run ? Date.now() - S.eng.start : 0) : 0;
  function renderHoy() {
    const el = $('hoy'); if (!el) return;
    const n = now(), rows = S.hoy.map(task).filter(Boolean);
    el.innerHTML = head('HOY', 'MÁXIMO 3 · LO QUE NO ENTRA, ESPERA EN EL RADAR') + '<ol class="hoy">' +
      [0, 1, 2].map((i) => {
        const t = rows[i]; if (!t) return `<li class="slot">— LIBRE · ELIGE UN PUNTO DEL RADAR</li>`;
        const o = info(t, n);
        return `<li class="st-${o.state}${S.eng?.id === t.id ? ' on' : ''}"><button class="lnk" data-act="select" data-id="${t.id}">${esc(t.name)}</button><span class="num">${fleft(o.until)} · ${fdur(t.mode === 'diario' ? t.daily : o.need)}</span><button class="x" data-act="unhoy" data-id="${t.id}" title="Quitar de hoy">×</button></li>`;
      }).join('') + '</ol>';
  }
  function renderCap() {
    const el = $('cap'); if (!el) return;
    const n = now(), cap = S.prefs.cap, items = [];
    S.tasks.forEach((t) => {
      if (t.dying) return; const o = info(t, n);
      const m = t.mode === 'bloque' ? (S.hoy.includes(t.id) ? o.need : 0) : o.today;
      if (m > 0) items.push([t, m, o.state]);
    });
    const tot = items.reduce((s, x) => s + x[1], 0), scale = Math.max(cap, tot), over = tot > cap;
    el.innerHTML = head('CAPACIDAD DE HOY', 'HORAS COMPROMETIDAS (TAREAS DE HOY + DOSIS) FRENTE A TUS HORAS LIBRES') +
      `<div class="capbar${over ? ' over' : ''}"><div class="capfill">${items.map(([t, m, st]) => `<i class="st-${st}" style="width:${m / scale * 100}%" title="${esc(t.name)} · ${fdur(m)}"></i>`).join('')}</div>` +
      `<b class="caplim" style="left:${cap / scale * 100}%"></b></div>` +
      `<div class="capnum"><span class="num ${over ? 'hot' : ''}">${fdur(tot)}</span> DE <span class="num">${fdur(cap)}</span> LIBRES` +
      `<span class="capadj"><button data-act="cap" data-v="-30" title="Menos horas libres">−</button><button data-act="cap" data-v="30" title="Más horas libres">+</button></span></div>` +
      (over ? `<p class="warnline">SOBRECARGA · ${fdur(tot - cap)} NO CABEN HOY</p>` : '');
  }
  function weekStart(t) { const d = new Date(sod(t)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }
  function renderLog() {
    const el = $('log'); if (!el) return;
    const w0 = weekStart(now()), weeks = [];
    for (let i = 7; i >= 0; i--) { const ws = w0 - i * 7 * DAY; weeks.push([ws, S.log.filter((l) => l.at >= ws && l.at < ws + 7 * DAY).length]); }
    const mx = 10;
    el.innerHTML = head('BITÁCORA', 'TAREAS TERMINADAS POR SEMANA · CADA SEGMENTO = 1 TAREA') +
      '<div class="vfd">' + weeks.map(([ws, c], i) => {
        const d = new Date(ws), cur = i === weeks.length - 1;
        return `<div class="wk${cur ? ' cur' : ''}"><div class="seg">${Array.from({ length: mx }, (_, s) => `<i class="${s < c ? 'on' : ''}${s >= 7 && s < c ? ' hi' : ''}"></i>`).join('')}</div><span class="num">${c}</span><small>${pad(d.getDate())}-${MES[d.getMonth()].slice(0, 3)}</small></div>`;
      }).join('') + '</div><p class="hint">EJE HORIZONTAL: SEMANA QUE EMPIEZA EL LUNES INDICADO · HISTORIAL DE PRUEBA</p>';
  }
  function renderCalib() {
    const el = $('calib'); if (!el) return;
    const types = [...new Set(S.log.map((l) => l.type))].map((ty) => {
      const L = S.log.filter((l) => l.type === ty), e = L.reduce((s, l) => s + l.est, 0) / L.length, r = L.reduce((s, l) => s + l.real, 0) / L.length;
      return { ty, n: L.length, e, r, f: r / e };
    }).sort((a, b) => b.n - a.n);
    el.innerHTML = head('CALIBRACIÓN', 'CUÁNTO TARDAS DE VERDAD FRENTE A LO QUE ESTIMAS · ×1,4 = 40 % MÁS') +
      '<table class="cal"><thead><tr><th>TIPO</th><th>N</th><th>ESTIMAS</th><th>TARDAS</th><th>DESVÍO</th></tr></thead><tbody>' +
      types.map((x) => `<tr data-ty="${esc(x.ty)}"><td>${esc(x.ty)}</td><td class="num">${x.n}</td><td class="num">${fdur(x.e)}</td><td class="num">${fdur(x.r)}</td><td><span class="fbar"><i style="left:${Math.min(100, Math.max(0, (x.f - 0.5) / 1.5 * 100))}%" class="${x.f > 1.25 ? 'hot' : x.f < 0.9 ? 'ok' : ''}"></i></span><span class="num">×${nf1.format(x.f)}</span></td></tr>`).join('') +
      '</tbody></table><div class="btns"><button data-act="report">INFORME PARA JEFATURA</button></div><textarea id="report" hidden readonly></textarea>';
  }
  function report() {
    const types = [...new Set(S.log.map((l) => l.type))];
    const lines = ['TIEMPOS REALES MEDIDOS · ' + fdate(now()) + ' · ÚLTIMAS 8 SEMANAS', ''];
    types.forEach((ty) => {
      const L = S.log.filter((l) => l.type === ty), e = L.reduce((s, l) => s + l.est, 0) / L.length, r = L.reduce((s, l) => s + l.real, 0) / L.length;
      lines.push(`${ty}: ${L.length} tareas · estimado medio ${fdur(e).toLowerCase()} · real medio ${fdur(r).toLowerCase()} (×${nf1.format(r / e)})`);
    });
    lines.push('', 'Medido con cronómetro por tarea; el desvío es real ÷ estimado.');
    return lines.join('\n');
  }
  function hideAnim(el) {
    if (!el || el.hidden || el.classList.contains('out')) return;
    if (reduce) { el.hidden = true; return; }
    el.classList.add('out');
    clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, 240);
  }
  function showAnim(el) { clearTimeout(el._t); el.classList.remove('out'); el.hidden = false; }
  function renderSel() {
    const el = $('sel'); if (!el) return;
    const t = S.sel && task(S.sel);
    if (!t || t.dying) { hideAnim(el); return; }
    const o = info(t), inHoy = S.hoy.includes(t.id);
    showAnim(el);
    el.innerHTML = `<div class="sel-h st-${o.state}"><small>${t.id} · ${t.area} · ${esc(t.type)} · ${'!'.repeat(t.imp)}</small><b>${esc(t.name)}</b></div>` +
      `<div class="sel-l">${t.due ? 'ENTREGA ' + fdate(t.due) + ' ' + ftime(t.due) + ' · FALTAN ' + fleft(o.until) : 'SIN FECHA · ÓRBITA EXTERIOR'}</div><div class="sel-l">${o.note}</div>` +
      `<div class="sel-l dim">ESTADO: ${({ ok: 'TE SOBRA TIEMPO', justo: 'VAS JUSTO', tarde: 'NO TE ALCANZA', vencida: 'VENCIDA', sinfecha: 'SIN PRESIÓN DE FECHA' })[o.state]}</div>` +
      `<div class="btns"><button class="pri" data-act="engage" data-id="${t.id}">ENGANCHAR ▸</button><button data-act="${inHoy ? 'unhoy' : 'tohoy'}" data-id="${t.id}">${inHoy ? 'QUITAR DE HOY' : 'A HOY'}</button>` +
      `<button data-act="finish" data-id="${t.id}">${doneLabel(t)}</button><button data-act="drop" data-id="${t.id}" title="Soltarla también es decidir">SOLTAR</button><button class="x" data-act="close">×</button></div>`;
  }
  function renderHud() {
    const el = $('hud'); if (!el) return;
    const n = now(), d = new Date(n), stale = S.tasks.filter((t) => !t.dying && n - t.touched > 14 * DAY).length;
    const crit = S.tasks.filter((t) => !t.dying && ['tarde', 'vencida'].includes(info(t, n).state)).length;
    el.innerHTML = `<span>${fdate(n)} ${ftime(n)}${S.warp > 60e3 ? ' <b class="warp">+' + Math.round(S.warp / DAY) + ' D SIMULADO</b>' : ''}</span>` +
      `<span>CONTACTOS ${pad(S.tasks.filter((t) => !t.dying).length)} · CRÍTICOS <b class="${crit ? 'hot' : ''}">${pad(crit)}</b> · ESTANCADAS ${pad(stale)}</span>` +
      `<span class="dim">${opt.mode === 'sweep' ? 'BARRIDO' : 'PULSO'} ${nf1.format(opt.period)} S · GANANCIA 0${(d.getSeconds() % 7) + 2} · DERIVA 0,0${d.getMinutes() % 9}°</span>`;
  }
  function toast(html, cls = '', ms = 2800) {
    const el = $('toast'); if (!el) return;
    el.className = 'toast ' + cls; el.innerHTML = html; el.hidden = false;
    void el.offsetWidth; el.classList.add('in');
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.classList.remove('in'); setTimeout(() => (el.hidden = true), 500); }, ms);
  }
  function renderAll() { renderNow(); renderHoy(); renderCap(); renderLog(); renderCalib(); renderSel(); renderHud(); }

  // ---------- acciones ----------
  function dialog(t) {
    const el = $('dlg'); if (!el) return;
    const ms = elapsed(), measured = S.eng?.id === t.id && ms > 60e3, m = Math.round(ms / MIN);
    let body = '';
    if (t.mode === 'dias') {
      const p = Math.round((t.progress || 0) * 100);
      body = `<p>SESIÓN DE <b>${esc(t.name)}</b>. ¿CUÁNTO LLEVAS DEL TOTAL?</p><div class="chips">` +
        [5, 10, 15, 20, 30].map((d) => Math.min(100, p + d)).concat([100]).filter((v, i, a) => a.indexOf(v) === i)
          .map((v) => `<button data-act="session" data-id="${t.id}" data-p="${v}" data-m="${measured ? m : t.sessionMin || 120}">${v} %</button>`).join('') + '</div>' +
        `<p class="dim">${measured ? 'CRONÓMETRO: ' + fdur(m) : 'SIN CRONÓMETRO · SE ANOTAN ' + fdur(t.sessionMin || 120)} · CON 2 SESIONES EL WIDGET CALCULA TU RITMO</p>`;
    } else if (t.mode === 'diario') {
      body = `<p>DOSIS DE HOY DE <b>${esc(t.name)}</b></p><div class="chips">` +
        [measured ? m : null, t.daily, t.daily + 15, t.daily * 2].filter((v, i, a) => v && a.indexOf(v) === i).map((v) => `<button data-act="dose" data-id="${t.id}" data-m="${v}">${fdur(v)}</button>`).join('') +
        `</div><p class="dim">LA ÚLTIMA DOSIS ANTES DE LA ENTREGA LA DA POR TERMINADA</p><div class="chips"><button data-act="complete" data-id="${t.id}" data-m="${measured ? m : t.daily}">TERMINAR CURSO COMPLETO</button></div>`;
    } else {
      const opts = measured ? [m, m - 15, m + 15].filter((v) => v > 0) : [15, 30, 45, 60, 90, 120, 180, 240];
      body = `<p>¿CUÁNTO TARDASTE REALMENTE EN <b>${esc(t.name)}</b>?</p><div class="chips">` +
        opts.map((v, i) => `<button ${measured && i === 0 ? 'class="pri" ' : ''}data-act="complete" data-id="${t.id}" data-m="${v}">${fdur(v)}</button>`).join('') +
        `</div><p class="dim">${measured ? 'MEDIDO CON EL CRONÓMETRO · ' : ''}ESTIMASTE ${fdur(t.est || 30)} · ESTO ALIMENTA TU CALIBRACIÓN</p>`;
    }
    el.innerHTML = body + '<button class="x" data-act="dlgclose">×</button>';
    showAnim(el);
  }
  function complete(t, real) {
    const b = R.blips.get(t.id), o = info(t), c = stCol(o.state);
    const est = t.mode === 'bloque' ? (t.est || 30) : t.mode === 'diario' ? t.daily : (t.sessionMin || 120);
    t.dying = true;
    S.log.push({ name: t.name, type: t.type, area: t.area, est, real: real + (t.mode === 'bloque' ? (t.spent || 0) : 0), at: now() });
    S.hoy = S.hoy.filter((x) => x !== t.id); if (S.eng?.id === t.id) S.eng = null; if (S.sel === t.id) S.sel = null;
    renderLog();
    const target = host.querySelector('#log .wk.cur .seg');
    if (b && b.x != null && !reduce) burstTo(b, c, target);
    SND.done();
    const f = (real + (t.spent || 0)) / est;
    toast(`<b>OBJETIVO NEUTRALIZADO</b><span>${esc(t.name.toUpperCase())}</span><span class="num">REAL ${fdur(real)} / ESTIMADO ${fdur(est)} · ×${nf1.format(f)}</span>`, 'big');
    setTimeout(() => {
      S.tasks = S.tasks.filter((x) => x !== t); R.blips.delete(t.id);
      renderAll();
      host.querySelector('#log .wk.cur')?.classList.add('flash');
      host.querySelector(`#calib tr[data-ty="${CSS.escape(t.type)}"]`)?.classList.add('flash');
    }, reduce ? 0 : 1900);
    renderNow(); renderHoy(); renderCap(); renderSel();
  }
  function act(e) {
    const btn = e.target.closest('[data-act]'); if (!btn || !host.contains(btn)) return;
    const a = btn.dataset.act, t = btn.dataset.id && task(btn.dataset.id), m = +btn.dataset.m;
    if (a === 'select') { S.sel = t.id; }
    else if (a === 'close') S.sel = null;
    else if (a === 'engage') {
      if (S.eng && S.eng.id !== t.id) { const prev = task(S.eng.id); if (prev && prev.mode === 'bloque') prev.spent = (prev.spent || 0) + elapsed() / MIN; }
      if (!S.eng || S.eng.id !== t.id) S.eng = { id: t.id, start: Date.now(), acc: 0, run: true };
      t.touched = Date.now(); if (!S.hoy.includes(t.id) && S.hoy.length < 3) S.hoy.push(t.id);
      R.burst = 6; R.nextShot = 0; SND.engage(); toast(`<b>ENGANCHADO</b><span>${esc(t.name.toUpperCase())}</span><span>CRONÓMETRO EN MARCHA</span>`);
    } else if (a === 'pause') { if (S.eng.run) { S.eng.acc += Date.now() - S.eng.start; S.eng.run = false; } else { S.eng.start = Date.now(); S.eng.run = true; } }
    else if (a === 'finish') { dialog(t); return; }
    else if (a === 'dlgclose') { hideAnim($('dlg')); return; }
    else if (a === 'complete') { hideAnim($('dlg')); complete(t, m); return; }
    else if (a === 'dose') {
      hideAnim($('dlg')); t.doseDay = dayKey(now()); t.touched = Date.now(); S.log.push({ name: t.name, type: t.type, area: t.area, est: t.daily, real: m, at: now() });
      if (S.eng?.id === t.id) S.eng = null;
      if (t.due && daysBetween(now(), t.due) <= 0) { complete(t, 0); return; }
      const b = R.blips.get(t.id); if (b) R.fx.push({ k: 'ring', ...Object.fromEntries(['x', 'y'].map((k, i) => [k, relHost(b.x, b.y)[i]])), c: col.ok, size: 40, t0: performance.now(), dur: 1200 });
      SND.done(); toast(`<b>DOSIS REGISTRADA</b><span>${esc(t.name.toUpperCase())} · ${fdur(m)}</span>`);
    } else if (a === 'session') {
      hideAnim($('dlg')); t.sessions = (t.sessions || 0) + 1; t.progress = +btn.dataset.p / 100; t.sessionMin = t.sessionMin ? Math.round((t.sessionMin + m) / 2) : m; t.touched = Date.now();
      S.log.push({ name: t.name, type: t.type, area: t.area, est: m, real: m, at: now() });
      if (S.eng?.id === t.id) S.eng = null;
      if (t.progress >= 1) { complete(t, 0); return; }
      SND.done(); toast(`<b>SESIÓN ${t.sessions} REGISTRADA</b><span>${esc(t.name.toUpperCase())} · ${Math.round(t.progress * 100)} %</span><span>${info(t).note}</span>`);
    } else if (a === 'tohoy') {
      if (S.hoy.length >= 3) { toast('<b>HOY YA TIENE 3</b><span>QUITA UNA ANTES DE SUMAR OTRA</span>', 'warn'); return; }
      S.hoy.push(t.id);
    } else if (a === 'unhoy') S.hoy = S.hoy.filter((x) => x !== t.id);
    else if (a === 'drop') {
      const b = R.blips.get(t.id); t.dying = true; S.hoy = S.hoy.filter((x) => x !== t.id); if (S.eng?.id === t.id) S.eng = null; S.sel = null;
      if (b && b.x != null) { const [x, y] = relHost(b.x, b.y); R.fx.push({ k: 'implode', x, y, c: col.ph2, t0: performance.now(), dur: 900 }); }
      toast('<b>TAREA SOLTADA</b><span>SOLTAR TAMBIÉN ES DECIDIR</span>');
      setTimeout(() => { S.tasks = S.tasks.filter((x) => x !== t); R.blips.delete(t.id); renderAll(); }, 700);
    } else if (a === 'cap') S.prefs.cap = Math.max(30, Math.min(720, S.prefs.cap + +btn.dataset.v));
    else if (a === 'report') { const ta = $('report'); ta.hidden = !ta.hidden; ta.value = report(); if (!ta.hidden) { ta.focus(); ta.select(); } return; }
    renderAll();
  }
  function addTask(text) {
    const r = parse(text); if (!r.name) return false;
    const t = fromSpec({ name: r.name, area: r.area, type: r.type, mode: r.mode, est: r.est, daily: r.daily, days: r.days, imp: r.imp });
    t.due = r.due; t.created = t.touched = Date.now();
    if (t.mode === 'diario' && !t.daily) t.daily = 30;
    S.tasks.push(t);
    if ($('fax') && !reduce) t.pending = true;
    else requestAnimationFrame(() => {
      const ts = performance.now(), o = info(t), aT = angleOf(t, o, ts);
      R.blips.set(t.id, { r: reduce ? r01(t, o, ts) : 1.2, a: aT, al: reduce ? 1 : 0, born: ts + 300, prevAge: 99 });
      const [x, y] = relHost(...P(1.02, aT));
      R.fx.push({ k: 'ring', x, y, c: col.ph, size: 70, t0: ts, dur: 1600 }, { k: 'ring', x, y, c: col.ph, size: 40, t0: ts + 250, dur: 1400 });
    });
    SND.add();
    toast(`<b>ALERTA DE NUEVA TAREA</b><span>${esc(t.name.toUpperCase())} · ${t.id}</span><span class="blink">ENVIANDO DETALLES AL TERMINAL…</span>`, 'alert', 2300);
    if ($('fax')) setTimeout(() => faxPrint(t), reduce ? 0 : 2500);
    renderAll();
    return true;
  }
  function mountCapture() {
    const f = $('capture'); if (!f) return;
    const inp = f.querySelector('input'), prev = $('capPrev');
    const show = () => {
      const v = inp.value.trim();
      if (!v) { prev.innerHTML = '<span class="dim">EJ.: <b>Informe banco !! vie 1h</b> · <b>Curso 4 dic 30 min al día</b> · <b>PoC 20 dic martes y jueves</b> · <b>#personal</b> · <b>@tipo</b></span>'; return; }
      const r = parse(v);
      prev.innerHTML = `<span class="pname">${esc(r.name || '…')}</span>` + chips(r).map(([k, val, c]) => `<span class="chip ${c || ''}"><small>${k}</small>${esc(val)}</span>`).join('');
    };
    inp.addEventListener('input', show);
    f.addEventListener('submit', (e) => { e.preventDefault(); if (addTask(inp.value)) { inp.value = ''; show(); } });
    show();
  }

  // el fax entrega la tarea: aparece en el radar con un pop (anillos + destello)
  function reveal(t) {
    t.pending = false;
    if (!S.tasks.includes(t)) return;
    const ts = performance.now(), o = info(t);
    const b = { r: r01(t, o, ts), a: angleOf(t, o, ts), al: 1, born: ts - 500, prevAge: 99, pop: ts };
    R.blips.set(t.id, b);
    const [x, y] = relHost(...P(b.r, b.a));
    [0, 160, 340].forEach((d, i) => R.fx.push({ k: 'ring', x, y, c: i ? col.ph : col.white, size: 46 + i * 34, t0: ts + d, dur: 1000 + i * 250 }));
    SND.ping('ok');
    renderAll();
  }
  // ---------- fax: ficha impresa de cada tarea nueva (vista cenital) ----------
  const FAX = { busy: false, q: [] };
  function mountFax() {
    const el = $('fax'); if (!el) return;
    el.innerHTML = '<div class="fax-out"></div><div class="fax-mach"><div class="fax-slot"><i class="fax-head"></i></div>' +
      '<div class="fax-grill"></div><div class="fax-lcd"><span id="faxLcd">EN ESPERA</span></div><div class="fax-keys">' + '<i></i>'.repeat(12) + '</div>' +
      '<div class="fax-brand">T-07 · TELEFAX</div><i class="fax-led"></i></div>';
  }
  function faxPrint(t) {
    const el = $('fax'); if (!el) return;
    if (FAX.busy) { FAX.q.push(t); return; }
    FAX.busy = true;
    const first = !el.classList.contains('on');
    el.classList.add('on');
    const out = el.querySelector('.fax-out'), lcd = el.querySelector('#faxLcd');
    const old = out.querySelector('.fax-paper:not(.gone)');
    if (old) { old.classList.add('gone'); setTimeout(() => old.remove(), 900); }
    const paper = document.createElement('div'); paper.className = 'fax-paper';
    paper.innerHTML = faxDoc(t); out.appendChild(paper);
    const H = 392; let h = 0, n = 0;
    lcd.textContent = 'ENLAZANDO…';
    const done = () => {
      paper.classList.add('done'); el.classList.remove('printing'); lcd.textContent = 'RX OK · 1 PÁG · ' + t.id;
      const fin = () => { paper.remove(); el.classList.remove('on'); FAX.busy = false; if (FAX.q.length) setTimeout(() => faxPrint(FAX.q.shift()), 600); };
      if (reduce) { reveal(t); fin(); return; }
      setTimeout(() => {                       // 2 s para leer; luego la hoja se va hacia el radar
        paper.classList.add('away');
        setTimeout(() => reveal(t), 500);
        setTimeout(fin, 1150);
      }, 2000 + 1100);
    };
    setTimeout(() => {
      SND.fax(); el.classList.add('printing');
      if (reduce) { paper.style.height = H + 'px'; done(); return; }
      const step = () => {
        n++; h = Math.min(H, h + 3 + Math.random() * 4);
        paper.style.height = h + 'px';
        lcd.textContent = 'RX ' + t.id + ' · ' + Math.round(h / H * 100) + ' %';
        if (n % 8 === 0) SND.tick();
        if (h >= H) { done(); return; }
        setTimeout(step, n % 16 === 0 ? 240 : 40);
      };
      setTimeout(step, 1300);
    }, reduce ? 0 : (first ? 1100 : 300) + (old ? 600 : 0));
  }
  const svgOrbit = (r) => `<svg viewBox="0 0 130 90"><path class="th" d="M0 90 Q65 42 130 90"/>${Array.from({ length: 14 }, (_, i) => { const x = 5 + i * 9, y = 90 - 24 * Math.sin(x / 130 * Math.PI); return `<line x1="${x}" y1="${y + 1}" x2="${x - 4}" y2="${y + 8}"/>`; }).join('')}<ellipse cx="65" cy="46" rx="58" ry="20" stroke-dasharray="3 3"/><g transform="translate(${30 + r() * 70} ${26 + r() * 10}) rotate(${r() * 60 - 30})"><rect x="-6" y="-3" width="12" height="6"/><line x1="-14" y1="0" x2="14" y2="0"/><rect x="-18" y="-4" width="5" height="8" class="blk"/><rect x="13" y="-4" width="5" height="8" class="blk"/></g></svg>`;
  const svgCapsule = (r) => `<svg viewBox="0 0 130 90"><g transform="rotate(${-25 + r() * 50} 65 45)"><path d="M47 70 L56 26 L74 26 L83 70 Z"/><path d="M56 26 L60 14 L70 14 L74 26"/><rect x="59" y="34" width="12" height="9"/><line class="th" x1="45" y1="70" x2="85" y2="70"/><path d="M52 73 L46 86 M65 73 L65 88 M78 73 L84 86" stroke-dasharray="2 2"/><circle cx="65" cy="10" r="3"/></g><line x1="12" y1="18" x2="44" y2="38"/><rect x="2" y="10" width="11" height="11" class="blk"/></svg>`;
  const svgRadar = (r) => `<svg viewBox="0 0 130 90"><path d="M10 85 A55 55 0 0 1 120 85"/><path d="M28 85 A37 37 0 0 1 102 85" stroke-dasharray="2 3"/><path d="M46 85 A19 19 0 0 1 84 85"/><line x1="65" y1="85" x2="${65 + Math.cos(-0.5 - r() * 2) * 55}" y2="${85 + Math.sin(-0.5 - r() * 2) * 55}" class="th"/><circle cx="${40 + r() * 50}" cy="${45 + r() * 25}" r="3" class="blk"/><circle cx="${30 + r() * 70}" cy="${40 + r() * 30}" r="2" class="blk"/><line x1="0" y1="85" x2="130" y2="85"/></svg>`;
  const svgHorizon = (r) => `<svg viewBox="0 0 130 90"><path class="th" d="M4 80 Q60 ${20 + r() * 20} 126 8"/>${Array.from({ length: 16 }, (_, i) => { const u = i / 15, x = 4 + u * 122, y = (1 - u) * (1 - u) * 80 + 2 * (1 - u) * u * 30 + u * u * 8; return `<line x1="${x}" y1="${y}" x2="${x - 5}" y2="${y - 7}"/>`; }).join('')}<path d="M70 70 l-14 -6 l6 -12 l14 6 z"/><line x1="70" y1="70" x2="84" y2="80"/><circle cx="86" cy="82" r="2.5"/></svg>`;
  function faxDoc(t) {
    let seed = Math.floor(hash01(t.id + t.name) * 1e6) + 1;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const o = info(t), n = now(), num = t.id.replace(/\D/g, '').padStart(4, '0');
    const est = t.mode === 'diario' ? t.daily + ' MIN/DÍA' : t.mode === 'dias' ? (t.days || []).map((d) => DOW[d]).join(' + ') : fdur(t.est || 30);
    const due = t.due ? fdate(t.due) + ' · ' + ftime(t.due) : 'SIN FECHA';
    const mg = ({ ok: 'TE SOBRA TIEMPO', justo: 'VAS JUSTO', tarde: 'NO TE ALCANZA', vencida: 'VENCIDA', sinfecha: 'SIN PRESIÓN DE FECHA' })[o.state];
    const ill = [svgOrbit, svgCapsule, svgRadar, svgHorizon], A = ill.splice(Math.floor(rnd() * 4), 1)[0], B = ill[Math.floor(rnd() * 3)];
    const fig = 2 + Math.floor(rnd() * 8), pg = 40 + Math.floor(rnd() * 50), days = o.until != null ? Math.max(0, o.until / DAY) : null;
    const ticks = Array.from({ length: 31 }, (_, i) => `<line x1="${4 + i * 4}" y1="${i % 5 ? 10 : 5}" x2="${4 + i * 4}" y2="14"/>`).join('');
    const mark = days == null ? '' : `<path class="blk" d="M${4 + Math.min(30, days) * 4} 15 l-3 6 h6 z"/>`;
    const codes = Array.from({ length: 4 }, () => ['P', 'R', 'V', 'Y'][Math.floor(rnd() * 4)] + Math.floor(rnd() * 90 + 10) + ' ' + ['ALIGN', 'UPDATE', 'LOAD', 'PAD', 'SYNC'][Math.floor(rnd() * 5)]);
    return '<div class="doc">' +
      '<i class="hole" style="top:15%"></i><i class="hole" style="top:50%"></i><i class="hole" style="top:85%"></i>' +
      `<div class="d-hd"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/><path d="M2 10 h16 M10 2 q-6 8 0 16 q6 -8 0 -16"/></svg><b>CONTACTO NUEVO</b><span>SEDR ${pg}0</span></div>` +
      `<table class="d-lb"><tr><td colspan="2"><small>NOMBRE</small><b class="d-name">${esc(t.name.toUpperCase())}</b></td><td class="d-no"><small>CONTACTO</small><b class="d-red">Nº ${num}</b></td></tr>` +
      `<tr><td><small>ÁREA</small>${t.area}</td><td><small>TIPO</small>${esc(t.type)}</td><td><small>IMPORTANCIA</small><b class="d-red">${'!'.repeat(t.imp)}</b></td></tr>` +
      `<tr><td colspan="2"><small>ENTREGA</small>${due}</td><td><small>${t.mode === 'bloque' ? 'ESTIMACIÓN' : 'RITMO'}</small>${est}</td></tr></table>` +
      `<div class="d-body"><div class="d-fig" style="rotate:${(rnd() * 8 - 4).toFixed(1)}deg">${A(rnd)}<span class="d-call" style="left:${10 + rnd() * 60}%;top:${10 + rnd() * 40}%">${1 + Math.floor(rnd() * 9)}</span><span class="d-call" style="left:${20 + rnd() * 60}%;top:${50 + rnd() * 30}%">${10 + Math.floor(rnd() * 9)}</span></div>` +
      `<div class="d-txt"><b>INSTRUCCIONES:</b> (1) CONTACTO ${t.id} DETECTADO EN SECTOR ${t.area}. ${o.until != null ? 'ENTRA EN PERÍMETRO EN ' + fleft(o.until) + '.' : 'ÓRBITA LIBRE, SIN FECHA.'} (2) TRABAJO REQUERIDO: ${fdur(o.need)}. (3) MARGEN: ${mg}.</div></div>` +
      `<div class="d-row"><div class="d-evt"><small>TIEMPO EST.</small><b>${t.mode === 'bloque' ? fdur(o.need) : est}</b></div>` +
      `<div class="d-tl"><small>HOY</small><svg viewBox="0 0 130 24">${ticks}<line x1="4" y1="14" x2="124" y2="14"/>${mark}</svg><small>+30 D</small></div>` +
      `<div class="d-codes">${codes.map((c) => `<span>${c}</span>`).join('')}</div></div>` +
      `<div class="d-fig2" style="rotate:${(rnd() * 10 - 5).toFixed(1)}deg">${B(rnd)}</div>` +
      `<div class="d-stamp" style="rotate:${(-16 + rnd() * 10).toFixed(1)}deg">RECIBIDO<small>${fdate(n)} ${ftime(n)}</small></div>` +
      '<svg class="d-check" viewBox="0 0 30 20"><path d="M2 10 l7 7 l18 -15"/></svg>' +
      `<table class="d-ft"><tr><th>FIGURA</th><th>FECHA</th><th>HORA</th><th>HOJA</th></tr><tr><td>3-${fig} APROXIMACIÓN</td><td>${fdate(n)}</td><td>${ftime(n)}</td><td>3-${pg}</td></tr></table>` +
      '</div>';
  }

  // ---------- arranque ----------
  function boot(w, lines, done) {
    const box = w.querySelector('.boot'), pre = [...w.querySelectorAll('.pre')];
    pre.forEach((e) => e.classList.remove('b-in'));
    if (reduce) { box.classList.add('gone'); pre.forEach((e) => e.classList.add('b-in')); if (done) done(); return; }
    box.innerHTML = lines.map((l) => `<p>${l}</p>`).join('') + '<div class="bar"><i></i></div>';
    box.classList.remove('gone', 'run');
    const ps = [...box.querySelectorAll('p')];
    ps.forEach((p, i) => setTimeout(() => p.classList.add('in'), 180 + i * 300));
    setTimeout(() => box.classList.add('run'), 200);
    const t0 = 200 + Math.max(ps.length * 300, 1600) + 300;
    setTimeout(() => box.classList.add('gone'), t0);
    pre.forEach((e, i) => setTimeout(() => e.classList.add('b-in'), t0 + 120 + i * 160));
    setTimeout(() => done && done(), t0 + 120 + pre.length * 160);
  }
  function previewBar(current, realData) {
    const bar = document.createElement('div');
    bar.className = 'pv';
    const pages = [['A-sonar.html', 'A · Sonar circular'], ['B-detector.html', 'B · Detector de movimiento'], ['C-consola.html', 'C · Sonar + consola']];
    bar.innerHTML = '<b>Prototipos Tareas</b>' + pages.map(([f, nm]) => `<a href="${f}"${f === current ? ' aria-current="page"' : ''}>${nm}</a>`).join('') +
      '<span class="sp"></span><button type="button" id="pvWarp">Avanzar 1 día ▸</button><button type="button" id="pvNow">Volver a hoy</button><button type="button" id="pvSnd">Sonido: no</button><button type="button" id="pvCrt">Efecto tubo: sí</button><button type="button" id="pvBoot">Repetir arranque</button>' +
      `<small>${realData ? 'tus tareas de ejemplo (archivo local) + 6 de prueba' : 'tareas de prueba'} · historial sintético · nada se guarda</small>`;
    document.body.prepend(bar);
    bar.querySelector('#pvCrt').addEventListener('click', (e) => { const w = document.querySelector('.wa'), on = w.dataset.crt !== 'off'; w.dataset.crt = on ? 'off' : 'on'; e.target.textContent = 'Efecto tubo: ' + (on ? 'no' : 'sí'); });
    bar.querySelector('#pvSnd').addEventListener('click', (e) => { S.prefs.sound = !S.prefs.sound; e.target.textContent = 'Sonido: ' + (S.prefs.sound ? 'sí' : 'no'); SND.tick(); });
    bar.querySelector('#pvWarp').addEventListener('click', () => { S.warpT += DAY; setTimeout(renderAll, 700); });
    bar.querySelector('#pvNow').addEventListener('click', () => { S.warpT = 0; setTimeout(renderAll, 700); });
    return bar;
  }
  async function mount(w, o) {
    host = w; opt = Object.assign({ shape: 'circle', mode: 'sweep', period: 4, fs: 10 }, o);
    const box = w.querySelector('#radar');
    cv = box.querySelector('canvas'); ctx = cv.getContext('2d');
    fxc = document.createElement('canvas'); fxc.className = 'fx'; w.appendChild(fxc); fxx = fxc.getContext('2d');
    readCols();
    const real = await loadData();
    previewBar(o.page, real);
    const run = () => {
      w.classList.remove('booted'); R.blips.clear(); S.sel = null;
      boot(w, o.boot, () => { w.classList.add('booted'); fit(); });
    };
    document.getElementById('pvBoot').addEventListener('click', run);
    new ResizeObserver(() => G && fit()).observe(box);
    cv.addEventListener('pointermove', (e) => { hover = hitTest(e); cv.style.cursor = hover ? 'pointer' : 'crosshair'; });
    cv.addEventListener('pointerleave', () => { hover = null; });
    cv.addEventListener('click', (e) => { const id = hitTest(e); S.sel = id && id === S.sel ? null : id; if (S.sel) SND.tick(); renderSel(); });
    w.addEventListener('click', act);
    w.addEventListener('pointerdown', () => { if (S.prefs.sound && ac && ac.state === 'suspended') ac.resume(); }, { passive: true });
    mountCapture();
    mountFax();
    renderAll();
    setInterval(() => { const c = $('clock'); if (c) c.textContent = fclock(elapsed()); }, 1000);
    setInterval(() => { renderHud(); renderHoy(); renderCap(); if (!S.eng) renderNow(); }, 15000);
    setInterval(renderHud, 1000);
    run();
    requestAnimationFrame(frame);
  }
  return { mount, parse };
})();
