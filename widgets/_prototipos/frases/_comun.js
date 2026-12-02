// Prototipos Frases (jardín de la mente). Motor común: datos sintéticos, rotación de la frase en
// grande, palitos ("la tuve en mente hoy", uno por día), etapas de crecimiento, camino de días,
// formularios y arranque. Solo para previsualizar en el navegador: los datos viven en memoria.
// El widget final será un único archivo y guardará con mosaic-store.
'use strict';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- lo usan las páginas de prototipo
const FR = (() => {
  const DAY = 864e5;
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const Q = (s, r = document) => r.querySelector(s);
  // La fuente Aeruno (versión de prueba) no trae letras con tilde, ñ ni diéresis: se dibuja la letra
  // base en Aeruno y la marca encima (clase .ac en _preview.css).
  const MARK = { '́': '´', '̃': '~', '̈': '¨' };
  const accOne = (c) => { const d = c.normalize('NFD'); return d.length === 2 && MARK[d[1]] ? `<span class="ac" data-m="${MARK[d[1]]}">${esc(d[0])}</span>` : esc(c); };
  const acc = (s) => [...String(s ?? '')].map(accOne).join('');

  // ---------- fechas locales 'AAAA-MM-DD' ----------
  const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const tkey = () => key(today());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const diff = (a, b) => Math.round((b - a) / DAY);
  const fdate = (k) => { const d = parse(k); return pad(d.getDate()) + '-' + MES[d.getMonth()] + '-' + d.getFullYear(); };
  const fshort = (k) => { const d = parse(k); return pad(d.getDate()) + '-' + MES[d.getMonth()]; };

  // pseudoaleatorio determinista (mismo dibujo en cada carga)
  function rng(seed) { let s = (seed >>> 0) || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
  function hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------- etapas: cada palito hace crecer la planta ----------
  const STAGES = [
    { min: 0, n: 'SEMILLA' }, { min: 1, n: 'BROTE' }, { min: 5, n: 'PLANTA' },
    { min: 12, n: 'ARBUSTO' }, { min: 21, n: 'ÁRBOL' }, { min: 35, n: 'EN FLOR' },
  ];
  const stage = (n) => { let i = 0; STAGES.forEach((s, j) => { if (n >= s.min) i = j; }); return i; };
  const WILT = 4; // días sin marcar para que la planta pierda brillo (nunca muere)

  // ---------- datos sintéticos (relativos a hoy) ----------
  const SEED = [
    { txt: 'Lo simple, hecho a diario, vence a lo perfecto hecho una vez.', src: 'Un reel de Instagram', ago: 150, n: 47, last: 0 },
    { txt: 'Responde, no reacciones.', src: 'Podcast de los lunes', ago: 128, n: 36, last: 1 },
    { txt: 'Una mala hora no es un mal día.', src: 'Conversación con un amigo', ago: 104, n: 24, last: 0 },
    { txt: 'No tienes que tenerlo claro para empezar: tienes que empezar para tenerlo claro.', src: 'Video de YouTube', ago: 86, n: 15, last: 2 },
    { txt: 'El descanso también es parte del trabajo.', src: 'Un libro', ago: 63, n: 9, last: 6 },
    { txt: 'Escucha para entender, no para contestar.', src: 'TikTok', ago: 41, n: 6, last: 0 },
    { txt: 'Pide ayuda antes de necesitarla.', src: 'Charla del trabajo', ago: 22, n: 2, last: 9 },
    { txt: 'Haz hoy lo que tu yo de mañana va a agradecer.', src: 'Un post de X', ago: 3, n: 0, last: null },
  ];
  function seed() {
    const t = today(); let id = 0;
    return SEED.map((o) => {
      const r = rng(hash(o.txt)); const set = new Set();
      if (o.n > 0) { set.add(o.last); const span = o.ago - o.last + 1; while (set.size < Math.min(o.n, span)) set.add(o.last + Math.floor(r() * span)); }
      const days = [...set].sort((a, b) => b - a).map((x) => key(addDays(t, -x)));
      return { id: 'f' + (++id), txt: o.txt, src: o.src, added: key(addDays(t, -o.ago)), days };
    });
  }

  // ---------- estado ----------
  let root, P, S, hist = [], timer = null, boots = [];
  const fresh = () => ({ frases: seed(), prefs: { every: 60, crt: 'on' }, rot: null, paused: null, seq: SEED.length });
  const byId = (id) => S.frases.find((f) => f.id === id);
  const cur = () => byId(S.rot && S.rot.id) || null;
  const count = (f) => f.days.length;
  const hasToday = (f) => f.days.includes(tkey());
  const since = (f) => f.days.length ? diff(parse(f.days[f.days.length - 1]), today()) : null;
  const wilted = (f) => { const s = since(f); return s !== null && s >= WILT; };

  // días con al menos una frase marcada → piedras del camino
  function byDay() { const m = new Map(); S.frases.forEach((f) => f.days.forEach((d) => m.set(d, (m.get(d) || 0) + 1))); return m; }
  // eje de tiempo común: desde la frase más antigua (mín. 30 días, máx. 180) hasta hoy
  function span() {
    const t = today(); let first = t;
    S.frases.forEach((f) => { const a = parse(f.added); if (a < first) first = a; });
    const n = Math.min(180, Math.max(30, diff(first, t) + 1));
    const start = addDays(t, -(n - 1));
    const keys = []; for (let i = 0; i < n; i++) keys.push(key(addDays(start, i)));
    return { n, start, keys, pos: (k) => Math.max(0, Math.min(n - 1, diff(start, parse(k)))) };
  }
  function stats() {
    const t = tkey(), m = byDay();
    return {
      total: S.frases.length,
      hoy: S.frases.filter((f) => f.days.includes(t)).length,
      piedras: m.size,
      grabadas: S.frases.filter((f) => stage(count(f)) >= 4).length,
      palitos: S.frases.reduce((a, f) => a + count(f), 0),
    };
  }

  // ---------- rotación ----------
  // sale más seguido lo que tiene menos palitos y lo que no marcaste hoy
  function pick(ex) {
    const t = tkey(); const c = S.frases.filter((f) => f.id !== ex);
    if (!c.length) return S.frases[0] ? S.frases[0].id : null;
    const w = c.map((f) => (f.days.includes(t) ? 0.35 : 1) / Math.sqrt(1 + count(f)));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < c.length; i++) { if ((r -= w[i]) <= 0) return c[i].id; }
    return c[c.length - 1].id;
  }
  function setCur(id, how) {
    const c = cur(); if (c && c.id !== id) { hist.push(c.id); if (hist.length > 40) hist.shift(); }
    S.rot = { id, at: Date.now() }; if (S.paused !== null) S.paused = 0;
    renderPhrase(how); renderGarden(); updateCd();
  }
  const advance = (how) => setCur(pick(cur() && cur().id), how);
  function back() { while (hist.length && !byId(hist[hist.length - 1])) hist.pop(); if (!hist.length) return; const id = hist.pop(); S.rot = { id, at: Date.now() }; if (S.paused !== null) S.paused = 0; renderPhrase('manual'); renderGarden(); updateCd(); }
  const every = () => S.prefs.every * 60000;
  function left() { if (!S.rot) return 0; const el = S.paused !== null ? S.paused : Date.now() - S.rot.at; return Math.max(0, every() - el); }
  function fmtLeft(ms) { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(x); }
  function tick() {
    if (!S.rot && S.frases.length) { advance('auto'); return; }
    if (S.paused === null && S.rot && Date.now() - S.rot.at >= every()) advance('auto');
    updateCd();
  }
  function togglePause() {
    if (S.paused === null) S.paused = Date.now() - S.rot.at; else { S.rot.at = Date.now() - S.paused; S.paused = null; }
    updateCd();
  }

  // ---------- render ----------
  function fit(len) { return len <= 28 ? 1 : len <= 48 ? 0.84 : len <= 72 ? 0.72 : len <= 110 ? 0.6 : 0.5; }
  function renderPhrase(how) {
    const f = cur(), el = Q('#ph', root);
    if (!f) {
      el.dataset.empty = '1';
      el.innerHTML = '<span class="emp">AÚN NO HAY FRASES. AGREGA LA PRIMERA CON “+ FRASE”.</span>';
      Q('#meta', root).innerHTML = ''; renderTally(); return;
    }
    delete el.dataset.empty;
    const idx = S.frases.indexOf(f) + 1;
    P.phrase(el, f, how || 'init', idx);
    const n = count(f), st = stage(n), nx = STAGES[st + 1];
    Q('#meta', root).innerHTML =
      `<span>FRASE ${idx}/${S.frases.length}</span><span>${STAGES[st].n}</span>` +
      `<span>${n} ${n === 1 ? 'DÍA' : 'DÍAS'} EN MENTE</span>` +
      (nx ? `<span>FALTAN ${nx.min - n} PARA ${nx.n}</span>` : '<span>ETAPA MÁXIMA</span>') +
      `<span class="src">ORIGEN · ${esc(f.src || 'SIN ORIGEN')} · ${fdate(f.added)}</span>`;
    renderTally();
  }
  function renderTally(added) {
    const f = cur(), el = Q('#tally', root), mk = Q('#mark', root);
    if (!f) { el.innerHTML = ''; mk.disabled = true; mk.textContent = 'LA TUVE EN MENTE HOY'; return; }
    mk.disabled = false;
    const on = hasToday(f);
    mk.classList.toggle('on', on); mk.setAttribute('aria-pressed', on);
    mk.innerHTML = on ? '✓ EN MENTE HOY <small>(TOCA PARA DESHACER)</small>' : 'LA TUVE EN MENTE HOY';
    P.tally(el, count(f), !!added);
  }
  function renderGarden() {
    const svg = Q('#garden', root);
    P.garden(svg, { frases: S.frases, cur: cur(), span: span(), byDay: byDay() });
    svg.querySelectorAll('.pl').forEach((g) => { g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); });
  }
  function renderStats() {
    const s = stats(), el = Q('#stats', root); if (!el) return;
    if (P.stats) { el.innerHTML = P.stats(s); return; }
    el.innerHTML = `<span><b>${s.total}</b>FRASES</span><span><b>${s.hoy}</b>EN MENTE HOY</span>` +
      `<span><b>${s.palitos}</b>PALITOS</span><span><b>${s.piedras}</b>PIEDRAS DEL CAMINO</span><span><b>${s.grabadas}</b>ÁRBOLES</span>`;
  }
  function updateCd() {
    const el = Q('#cd', root); if (!el) return;
    if (!S.frases.length) { el.textContent = '--:--'; return; }
    el.textContent = S.paused !== null ? 'PAUSA ' + fmtLeft(left()) : fmtLeft(left());
    const pb = Q('#pause', root); if (pb) { pb.textContent = S.paused !== null ? '▶ SEGUIR' : 'Ⅱ PAUSA'; pb.setAttribute('aria-pressed', S.paused !== null); }
    const lb = Q('#every', root); if (lb) lb.textContent = S.prefs.every >= 60 ? (S.prefs.every / 60) + ' H' : S.prefs.every < 1 ? Math.round(S.prefs.every * 60) + ' S' : S.prefs.every + ' MIN';
  }
  function renderAll(how) { renderPhrase(how); renderGarden(); renderStats(); updateCd(); }

  function toggleMark(f) {
    f = f || cur(); if (!f) return;
    const t = tkey(), i = f.days.indexOf(t), added = i < 0;
    if (added) { f.days.push(t); f.days.sort(); } else f.days.splice(i, 1);
    if (f === cur()) { renderMetaOnly(); renderTally(added); }
    renderGarden(); renderStats();
    const n = count(f), st = stage(n);
    if (added && STAGES[st].min === n && P.grow) P.grow(f, STAGES[st].n);
    if (P.onMark) P.onMark(f, added);
    return added;
  }
  function renderMetaOnly() { const keep = P.phrase; P.phrase = () => {}; renderPhrase('none'); P.phrase = keep; }

  // ---------- formularios ----------
  let openDlg = null;
  function dlg(title, body) {
    close(true);
    const d = document.createElement('div'); d.className = 'dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', title);
    d.innerHTML = `<header><span>${title}</span><button class="x" data-x aria-label="Cerrar">×</button></header>${body}`;
    root.appendChild(d); openDlg = d;
    d.querySelector('[data-x]').onclick = () => close();
    const first = d.querySelector('textarea, input, select, .bt'); if (first) first.focus();
    return d;
  }
  function close(now) {
    const d = openDlg; if (!d) return; openDlg = null;
    if (now || reduce) { d.remove(); return; }
    d.classList.add('out'); setTimeout(() => d.remove(), 210);
  }
  function addDialog() {
    const d = dlg('NUEVA FRASE · PLANTAR SEMILLA', `
      <div class="fg">
        <label class="w2">FRASE<textarea id="fTxt" maxlength="220" placeholder="Lo que quieres tener presente"></textarea><small>Máx. 220 caracteres. Se mostrará en grande.</small></label>
        <label>DE DÓNDE LA SACASTE<input id="fSrc" maxlength="60" placeholder="Reel, libro, conversación…"></label>
        <label>CUÁNDO LA APRENDISTE<input id="fDate" type="date" value="${tkey()}" max="${tkey()}"><small>Ubica la planta en el camino.</small></label>
      </div>
      <div class="err" id="fErr"></div>
      <div class="btns"><button class="bt pri" id="fOk">PLANTAR</button><button class="bt" data-x2>CANCELAR</button></div>`);
    d.querySelector('[data-x2]').onclick = () => close();
    d.querySelector('#fOk').onclick = () => {
      const txt = d.querySelector('#fTxt').value.trim().replace(/\s+/g, ' ');
      const date = d.querySelector('#fDate').value || tkey();
      if (!txt) { d.querySelector('#fErr').textContent = 'ESCRIBE LA FRASE.'; return; }
      if (date > tkey()) { d.querySelector('#fErr').textContent = 'LA FECHA NO PUEDE SER FUTURA.'; return; }
      const f = { id: 'f' + (++S.seq), txt, src: d.querySelector('#fSrc').value.trim(), added: date, days: [] };
      S.frases.push(f); S.frases.sort((a, b) => a.added < b.added ? -1 : a.added > b.added ? 1 : 0);
      close(); renderStats(); setCur(f.id, 'manual');
      if (P.planted) P.planted(f);
    };
  }
  function detailDialog(id) {
    const f = byId(id); if (!f) return;
    const n = count(f), st = stage(n), s = since(f);
    const d = dlg('FRASE · ' + STAGES[st].n, `
      <p class="big">${esc(f.txt)}</p>
      <div class="kv">
        <span>ORIGEN</span><span>${esc(f.src || 'SIN ORIGEN')}</span>
        <span>APRENDIDA</span><span>${fdate(f.added)} · HACE ${diff(parse(f.added), today())} DÍAS</span>
        <span>EN MENTE</span><span>${n} ${n === 1 ? 'DÍA' : 'DÍAS'}${s === null ? ' · AÚN SIN PALITOS' : s === 0 ? ' · ÚLTIMO: HOY' : ' · ÚLTIMO: HACE ' + s + ' D'}</span>
        <span>ESTADO</span><span>${wilted(f) ? 'SIN BRILLO (' + s + ' DÍAS SIN MARCAR). VUELVE CON UN PALITO.' : 'CON BRILLO'}</span>
      </div>
      <div class="tl" id="dTally"></div>
      <div class="btns"><button class="bt pri" id="dShow">MOSTRAR EN GRANDE</button><button class="bt" id="dMark">${hasToday(f) ? '✓ EN MENTE HOY' : 'LA TUVE EN MENTE HOY'}</button><span style="flex:1"></span><button class="bt del" id="dDel">BORRAR</button></div>`);
    P.tally(d.querySelector('#dTally'), n, false);
    d.querySelector('#dShow').onclick = () => { close(); setCur(f.id, 'manual'); };
    d.querySelector('#dMark').onclick = () => { toggleMark(f); detailDialog(f.id); };
    let arm = 0;
    d.querySelector('#dDel').onclick = (e) => {
      if (!arm) { arm = setTimeout(() => { arm = 0; e.target.textContent = 'BORRAR'; }, 3000); e.target.textContent = '¿SEGURO? TOCA DE NUEVO'; return; }
      clearTimeout(arm); S.frases = S.frases.filter((x) => x !== f); close();
      if (S.rot && S.rot.id === f.id) { S.rot = null; if (S.frases.length) advance('manual'); else renderAll(); } else renderAll('none');
    };
  }
  function cfgDialog() {
    const opts = [[15, '15 MINUTOS'], [30, '30 MINUTOS'], [60, '1 HORA'], [120, '2 HORAS'], [240, '4 HORAS']];
    const d = dlg('AJUSTES', `
      <div class="fg">
        <label>CAMBIAR LA FRASE CADA<select id="cEv">${opts.map(([v, l]) => `<option value="${v}"${S.prefs.every === v ? ' selected' : ''}>${l}</option>`).join('')}</select><small>Por defecto, 1 hora.</small></label>
        <label>EFECTO TELE DE TUBO<select id="cCrt"><option value="on">ACTIVADO</option><option value="off"${S.prefs.crt === 'off' ? ' selected' : ''}>DESACTIVADO</option></select><small>Líneas, grano y viñeta.</small></label>
      </div>
      <div class="err"></div>
      <div class="btns"><button class="bt pri" id="cOk">GUARDAR</button></div>`);
    d.querySelector('#cOk').onclick = () => {
      S.prefs.every = Number(d.querySelector('#cEv').value); S.prefs.crt = d.querySelector('#cCrt').value;
      root.dataset.crt = S.prefs.crt; close(); updateCd();
    };
  }

  // ---------- arranque ----------
  function boot() {
    boots.forEach(clearTimeout); boots = [];
    const blocks = [...root.querySelectorAll('[data-b]')].sort((a, b) => a.dataset.b - b.dataset.b);
    const bt = Q('.boot', root);
    const finish = () => { boots.forEach(clearTimeout); bt.classList.add('gone'); blocks.forEach((b) => b.classList.remove('pre')); if (P.booted) P.booted(); };
    if (reduce || !P.boot) { finish(); return; }
    blocks.forEach((b) => { b.classList.remove('b-in'); b.classList.add('pre'); });
    bt.innerHTML = P.boot.map((l) => `<p>${l}</p>`).join('') + '<div class="bar"><i></i></div>';
    bt.classList.remove('gone', 'run'); void bt.offsetWidth; bt.classList.add('run');
    const at = (ms, fn) => boots.push(setTimeout(fn, ms));
    [...bt.querySelectorAll('p')].forEach((p, i) => at(60 + i * 300, () => p.classList.add('in')));
    const T = 60 + P.boot.length * 300 + 350;
    at(T, () => bt.classList.add('gone'));
    blocks.forEach((b, i) => at(T + 120 + i * 240, () => { b.classList.remove('pre'); b.classList.add('b-in'); }));
    at(T + 120 + blocks.length * 240 + 300, () => { if (P.booted) P.booted(); });
    bt.onclick = finish;
  }

  // ---------- conexión ----------
  function wire() {
    const on = (sel, fn) => { const el = Q(sel, root) || Q(sel); if (el) el.onclick = fn; };
    on('#mark', () => toggleMark());
    on('#next', () => advance('manual'));
    on('#prev', () => back());
    on('#pause', () => togglePause());
    on('#add', () => addDialog());
    on('#cfg', () => cfgDialog());
    on('#ph', () => { const f = cur(); if (f) detailDialog(f.id); });
    const g = Q('#garden', root);
    g.addEventListener('click', (e) => { const p = e.target.closest('.pl'); if (p) detailDialog(p.dataset.id); });
    g.addEventListener('keydown', (e) => { const p = e.target.closest('.pl'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); detailDialog(p.dataset.id); } });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    // barra de previsualización (fuera del widget)
    const demo = Q('#demo');
    if (demo) demo.onclick = () => {
      const fast = S.prefs.every !== 1 / 6; S.prefs.every = fast ? 1 / 6 : 60; demo.setAttribute('aria-pressed', fast);
      if (S.rot) S.rot.at = Date.now(); if (S.paused !== null) S.paused = 0; updateCd();
    };
    const rs = Q('#reset'); if (rs) rs.onclick = () => { close(true); S = fresh(); hist = []; root.dataset.crt = 'on'; if (demo) demo.setAttribute('aria-pressed', false); S.rot = { id: pick(null), at: Date.now() }; renderAll('manual'); };
    const rb = Q('#reboot'); if (rb) rb.onclick = () => { close(true); boot(); if (P.reboot) P.reboot(); };
  }

  function start(page) {
    P = page; root = Q('.wa'); S = fresh(); root.dataset.crt = 'on';
    S.rot = { id: pick(null), at: Date.now() };
    wire(); renderAll('init'); boot();
    clearInterval(timer); timer = setInterval(tick, 1000);
    // el día cambia a medianoche: redibuja el estado "hoy"
    let day = tkey(); setInterval(() => { if (tkey() !== day) { day = tkey(); renderAll('none'); } }, 30000);
  }

  return { redraw: () => { renderGarden(); renderStats(); }, start, acc, accOne, STAGES, stage, wilted, since, count, hasToday, fit, esc, hash, rng, key, parse, today, tkey, addDays, diff, fdate, fshort, reduce, cur: () => cur(), stats: () => stats() };
})();
