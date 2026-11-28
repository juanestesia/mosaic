// Prototipos Subscription Tracker. Motor común: datos sintéticos, cálculos de cobros, formulario,
// arranque y utilidades. Solo para previsualizar en el navegador: el widget final será un único
// archivo y guardará con mosaic-store. Todo en CLP (la conversión de monedas quedó fuera por ahora).
'use strict';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- lo usan las páginas de prototipo
const SUB = (() => {
  const DAY = 864e5;
  const DOW = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const CYC = { m: ['MENSUAL', 1], t: ['TRIMESTRAL', 1 / 3], a: ['ANUAL', 1 / 12], s: ['SEMANAL', 52 / 12] };
  const ST = { activa: 'ACTIVA', prueba: 'PRUEBA GRATIS', pausada: 'PAUSADA', cancelada: 'CANCELADA' };
  const USE = { si: 'LA USO', poco: 'POCO', nada: 'NADA' };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const clp = (n) => '$' + nf.format(Math.round(n || 0));
  const clp2 = (n) => '$' + nf2.format(n || 0);

  // ---------- fechas (siempre locales, como 'AAAA-MM-DD') ----------
  const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const dim = (y, m) => new Date(y, m + 1, 0).getDate();
  function addMonths(d, n) { // conserva el día; si el mes es más corto, último día del mes
    const y = d.getFullYear(), m = d.getMonth() + n, t = new Date(y, m, 1);
    return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), dim(t.getFullYear(), t.getMonth())));
  }
  const diff = (a, b) => Math.round((b - a) / DAY);
  const fdate = (d) => DOW[d.getDay()] + ' ' + pad(d.getDate()) + '-' + MES[d.getMonth()];
  const fshort = (d) => pad(d.getDate()) + '-' + MES[d.getMonth()];
  const fin = (n) => n === 0 ? 'HOY' : n === 1 ? 'MAÑANA' : 'EN ' + n + ' D';

  // ---------- datos sintéticos (relativos a hoy, para que siempre haya avisos) ----------
  let seq = 0;
  function mk(o) {
    const t = today();
    const next = addDays(t, o.next);
    const anchor = o.cycle === 's' ? addDays(next, -7 * 20) : addMonths(next, -(o.cycle === 'a' ? 24 : o.cycle === 't' ? 9 : 14));
    return {
      id: 's' + (++seq), name: o.name, cycle: o.cycle, anchor: key(anchor), cat: o.cat, pay: o.pay,
      state: o.state || 'activa', trialEnd: o.trial != null ? key(addDays(t, o.trial)) : null,
      ended: o.ended != null ? key(addDays(t, o.ended)) : null, use: o.use || null, notes: o.notes || '',
      prices: o.prices ? o.prices.map(([back, amount]) => ({ from: key(addDays(t, back)), amount })) : [{ from: key(anchor), amount: o.amount }],
    };
  }
  const S = {
    subs: [
      mk({ name: 'Netflix', next: 2, cycle: 'm', cat: 'VIDEO', pay: 'Visa', use: 'si', prices: [[-700, 8490], [-150, 9490]], notes: 'Plan estándar' }),
      mk({ name: 'Spotify', next: 9, cycle: 'm', amount: 6390, cat: 'MÚSICA', pay: 'Débito', use: 'si', notes: 'Plan familiar' }),
      mk({ name: 'YouTube Premium', next: 16, cycle: 'm', amount: 5990, cat: 'VIDEO', pay: 'Visa', use: 'poco' }),
      mk({ name: 'Disney+', next: 5, cycle: 'm', amount: 8490, cat: 'VIDEO', pay: 'Mastercard', use: 'nada' }),
      mk({ name: 'iCloud 2 TB', next: 21, cycle: 'm', amount: 9900, cat: 'NUBE', pay: 'Visa', use: 'si' }),
      mk({ name: 'Asistente IA', next: 12, cycle: 'm', amount: 19990, cat: 'SOFTWARE', pay: 'Mastercard', use: 'si' }),
      mk({ name: 'Gimnasio', next: 1, cycle: 'm', amount: 29990, cat: 'SALUD', pay: 'Débito', use: 'poco' }),
      mk({ name: 'Microsoft 365', next: 11, cycle: 'a', amount: 64990, cat: 'SOFTWARE', pay: 'Visa', use: 'si' }),
      mk({ name: 'Antivirus', next: 140, cycle: 'a', amount: 34990, cat: 'SOFTWARE', pay: 'Visa', use: 'nada' }),
      mk({ name: 'Diario digital', next: 40, cycle: 't', amount: 11970, cat: 'LECTURA', pay: 'Débito', use: 'poco' }),
      mk({ name: 'Max', next: 2, cycle: 'm', amount: 7990, cat: 'VIDEO', pay: 'Visa', state: 'prueba', trial: 2, notes: 'Prueba de 7 días' }),
      mk({ name: 'Crunchyroll', next: 8, cycle: 'm', amount: 4990, cat: 'VIDEO', pay: 'Visa', state: 'pausada', ended: -40 }),
      mk({ name: 'Amazon Prime', next: 3, cycle: 'm', amount: 6990, cat: 'VIDEO', pay: 'Mastercard', state: 'cancelada', ended: -95 }),
    ],
    prefs: { warn: 3, warnA: 14, warnT: 3, crt: true },
  };

  // ---------- cálculos ----------
  const price = (s, d) => { let a = s.prices[0].amount; const k = d ? key(d) : '9999'; for (const p of s.prices) if (p.from <= k) a = p.amount; return a; };
  const amount = (s) => s.prices[s.prices.length - 1].amount;
  const monthly = (s) => amount(s) * CYC[s.cycle][1];
  const step = (s, base, n) => s.cycle === 's' ? addDays(base, 7 * n) : addMonths(base, n * (s.cycle === 'a' ? 12 : s.cycle === 't' ? 3 : 1));
  // Fechas de cobro de una suscripción entre a y b (incluidas). Pruebas: desde que termina la prueba.
  // Pausadas y canceladas: solo hasta la fecha en que se detuvieron.
  function charges(s, a, b) {
    const base = s.state === 'prueba' && s.trialEnd ? parse(s.trialEnd) : parse(s.anchor);
    const stop = (s.state === 'pausada' || s.state === 'cancelada') && s.ended ? parse(s.ended) : null;
    const end = stop && stop < b ? addDays(stop, -1) : b;
    const out = [];
    for (let n = 0; n < 4000; n++) {
      const d = step(s, base, n);
      if (d > end) break;
      if (d >= a) out.push(d);
    }
    return out;
  }
  function next(s) {
    if (s.state === 'pausada' || s.state === 'cancelada') return null;
    const t = today();
    return charges(s, t, addDays(t, 400))[0] || null;
  }
  const live = () => S.subs.filter((s) => s.state === 'activa');
  function totals() {
    const t = today(), act = live();
    const month = act.reduce((x, s) => x + monthly(s), 0);
    const jan = new Date(t.getFullYear(), 0, 1);
    let ytd = 0;
    for (const s of S.subs) for (const d of charges(s, jan, t)) ytd += price(s, d);
    const trial = S.subs.filter((s) => s.state === 'prueba').reduce((x, s) => x + monthly(s), 0);
    const waste = act.filter((s) => s.use === 'nada').reduce((x, s) => x + monthly(s), 0);
    const low = act.filter((s) => s.use === 'poco').reduce((x, s) => x + monthly(s), 0);
    const cats = {};
    for (const s of act) cats[s.cat] = (cats[s.cat] || 0) + monthly(s);
    const byCat = Object.entries(cats).map(([cat, v]) => ({ cat, v })).sort((a, b) => b.v - a.v);
    return { month, year: month * 12, ytd, perDay: month * 12 / 365, perSec: month * 12 / 365 / 86400, trial, waste, low, byCat, n: act.length };
  }
  // Próximos cobros (y fin de pruebas) en los próximos `days` días. alert = dentro del umbral de aviso.
  function upcoming(days = 31) {
    const t = today(), out = [];
    for (const s of S.subs) {
      if (s.state === 'pausada' || s.state === 'cancelada') continue;
      for (const d of charges(s, t, addDays(t, days))) {
        const n = diff(t, d);
        const kind = s.state === 'prueba' && key(d) === s.trialEnd ? 'prueba' : s.cycle === 'a' ? 'anual' : 'cobro';
        const lim = kind === 'prueba' ? S.prefs.warnT : kind === 'anual' ? S.prefs.warnA : S.prefs.warn;
        out.push({ s, d, n, amount: price(s, d), kind, alert: n <= lim });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }
  // Cobros del mes (y, m) agrupados por día: { día: [{ s, amount }] }
  function monthMap(y, m) {
    const a = new Date(y, m, 1), b = new Date(y, m + 1, 0), out = {};
    for (const s of S.subs) for (const d of charges(s, a, b)) (out[d.getDate()] ||= []).push({ s, amount: price(s, d) });
    return out;
  }
  // Variación de precio: { from, to, pct } si hubo un aumento o baja registrado.
  function priceDelta(s) {
    if (s.prices.length < 2) return null;
    const a = s.prices[s.prices.length - 2].amount, b = amount(s);
    return { from: a, to: b, pct: (b - a) / a * 100 };
  }
  function sorted() {
    const rank = { activa: 0, prueba: 1, pausada: 2, cancelada: 3 };
    return [...S.subs].sort((a, b) => rank[a.state] - rank[b.state] || (next(a) || 9e15) - (next(b) || 9e15));
  }

  // ---------- acciones ----------
  let onChange = () => {};
  const changed = () => onChange();
  function cycleUse(id) {
    const s = S.subs.find((x) => x.id === id); if (!s) return;
    s.use = { null: 'si', si: 'poco', poco: 'nada', nada: null }[s.use];
    changed();
  }

  // ---------- formulario (diálogo dentro del widget) ----------
  function form(host, s) {
    const isNew = !s, t = today();
    const v = s || { name: '', cycle: 'm', anchor: key(t), cat: '', pay: '', state: 'activa', trialEnd: key(addDays(t, 7)), use: null, notes: '', prices: [{ from: key(t), amount: '' }] };
    const nx = s ? next(s) : null;
    const cats = [...new Set(S.subs.map((x) => x.cat))], pays = [...new Set(S.subs.map((x) => x.pay))];
    const opt = (o, cur) => Object.entries(o).map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${Array.isArray(l) ? l[0] : l}</option>`).join('');
    host.querySelector('.dlg')?.remove();
    const el = document.createElement('form');
    el.className = 'dlg'; el.autocomplete = 'off';
    el.innerHTML = `
      <header>${isNew ? 'NUEVA SUSCRIPCIÓN' : 'EDITAR · ' + esc(v.name).toUpperCase()}<button type="button" class="x" data-x aria-label="Cerrar">×</button></header>
      <div class="fg">
        <label class="w2">NOMBRE<input name="name" required maxlength="40" value="${esc(v.name)}" placeholder="Netflix"></label>
        <label>MONTO (CLP)<input name="amount" required inputmode="numeric" value="${esc(amount(v) || '')}" placeholder="9490"><small>${isNew ? 'lo que te cobran cada ciclo' : 'si cambia, se guarda en el historial de precios'}</small></label>
        <label>CICLO<select name="cycle">${opt(CYC, v.cycle)}</select><small>cada cuánto se cobra</small></label>
        <label>PRÓXIMO COBRO<input type="date" name="anchor" required value="${key(nx || parse(v.anchor))}"><small>los siguientes se calculan solos</small></label>
        <label>ESTADO<select name="state">${opt(ST, v.state)}</select></label>
        <label data-trial>FIN DE LA PRUEBA<input type="date" name="trialEnd" value="${esc(v.trialEnd || key(addDays(t, 7)))}"><small>ese día empieza a cobrar</small></label>
        <label>CATEGORÍA<input name="cat" list="dlCat" maxlength="16" value="${esc(v.cat)}" placeholder="VIDEO"></label>
        <label>MEDIO DE PAGO<input name="pay" list="dlPay" maxlength="20" value="${esc(v.pay)}" placeholder="Visa"><small>solo un nombre, nunca números</small></label>
        <label>¿LA USAS?<select name="use"><option value="">SIN MARCAR</option>${opt(USE, v.use)}</select></label>
        <label class="w2">NOTAS<input name="notes" maxlength="80" value="${esc(v.notes)}" placeholder="Plan familiar…"></label>
      </div>
      <datalist id="dlCat">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <datalist id="dlPay">${pays.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <p class="err" data-err></p>
      <div class="btns">
        <button class="pri" type="submit">GUARDAR</button><button type="button" data-x>CANCELAR</button>
        ${isNew ? '' : '<button type="button" class="del" data-del>ELIMINAR</button>'}
      </div>`;
    const f = el.elements, trial = el.querySelector('[data-trial]');
    const sync = () => { trial.hidden = f.state.value !== 'prueba'; };
    f.state.onchange = sync; sync();
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), reduce ? 0 : 230); };
    el.querySelectorAll('[data-x]').forEach((b) => { b.onclick = close; });
    el.onkeydown = (e) => { if (e.key === 'Escape') close(); };
    const del = el.querySelector('[data-del]');
    if (del) del.onclick = () => {
      if (del.dataset.sure) { S.subs = S.subs.filter((x) => x !== s); close(); changed(); return; }
      del.dataset.sure = '1'; del.textContent = '¿SEGURO? ELIMINAR';
    };
    el.onsubmit = (e) => {
      e.preventDefault();
      const amt = Math.round(Number(String(f.amount.value).replace(/[^\d]/g, '')));
      const err = el.querySelector('[data-err]');
      if (!f.name.value.trim()) { err.textContent = 'FALTA EL NOMBRE'; return; }
      if (!amt || amt <= 0) { err.textContent = 'EL MONTO DEBE SER UN NÚMERO MAYOR QUE 0'; return; }
      if (f.state.value === 'prueba' && !f.trialEnd.value) { err.textContent = 'FALTA LA FECHA DE FIN DE LA PRUEBA'; return; }
      const o = s || { id: 's' + (++seq), prices: [] };
      const prevState = s ? s.state : null;
      Object.assign(o, {
        name: f.name.value.trim(), cycle: f.cycle.value, anchor: f.anchor.value, cat: (f.cat.value.trim() || 'OTRO').toUpperCase(),
        pay: f.pay.value.trim(), state: f.state.value, trialEnd: f.state.value === 'prueba' ? f.trialEnd.value : o.trialEnd || null,
        use: f.use.value || null, notes: f.notes.value.trim(),
      });
      if (!o.prices.length || amount(o) !== amt) o.prices.push({ from: key(t), amount: amt });
      if ((o.state === 'pausada' || o.state === 'cancelada') && prevState !== o.state) o.ended = key(t);
      if (o.state === 'activa' || o.state === 'prueba') o.ended = null;
      if (!s) S.subs.push(o);
      close(); changed();
    };
    host.appendChild(el);
    setTimeout(() => f.name.focus(), 30);
  }

  // ---------- arranque: pantalla de terminal y luego los bloques .pre se encienden en orden ----------
  function boot(root, lines, done) {
    const blocks = [...root.querySelectorAll('[data-b]')].sort((a, b) => a.dataset.b - b.dataset.b);
    const bt = root.querySelector('.boot');
    const finish = () => { bt.classList.add('gone'); blocks.forEach((b) => { b.classList.remove('pre'); }); root.classList.add('booted'); done && done(); };
    if (reduce) { finish(); return; }
    blocks.forEach((b) => b.classList.add('pre'));
    bt.innerHTML = lines.map((l) => `<p>${l}</p>`).join('') + '<div class="bar"><i></i></div>';
    bt.classList.remove('gone', 'run'); void bt.offsetWidth; bt.classList.add('run');
    const timers = [], at = (ms, fn) => timers.push(setTimeout(fn, ms));
    [...bt.querySelectorAll('p')].forEach((p, i) => at(60 + i * 300, () => p.classList.add('in')));
    const T = 60 + lines.length * 300 + 350;
    at(T, () => bt.classList.add('gone'));
    blocks.forEach((b, i) => at(T + 120 + i * 260, () => { b.classList.remove('pre'); b.classList.add('b-in'); }));
    at(T + 120 + blocks.length * 260 + 500, () => { root.classList.add('booted'); done && done(); });
    bt.onclick = () => { timers.forEach(clearTimeout); finish(); };
  }

  // Texto que "decodifica" caracteres al aparecer (efecto de terminal).
  function scramble(el, text, ms = 600) {
    if (reduce) { el.textContent = text; return; }
    const G = '#%&@$*+=/\\<>0123456789';
    const t0 = performance.now();
    (function f(now) {
      const k = Math.min(1, (now - t0) / ms);
      el.textContent = [...text].map((c, i) => c === ' ' || i < k * text.length ? c : G[Math.floor(Math.random() * G.length)]).join('');
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }

  return {
    S, CYC, ST, USE, MES, DOW, reduce, esc, clp, clp2, nf, key, parse, today, addDays, addMonths, dim, diff, fdate, fshort, fin,
    price, amount, monthly, charges, next, totals, upcoming, monthMap, priceDelta, sorted, cycleUse, form, boot, scramble,
    set onChange(fn) { onChange = fn; },
  };
})();
