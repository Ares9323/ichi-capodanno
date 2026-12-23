'use strict';

const TEXT = {
  en: {
    title: "New Year's Eve at Ichi",
    intro: 'Pick what you want to eat, add your name and send. To leave out an ingredient, open the order review.',
    search: 'Search a dish or an ingredient', noResults: 'No dish found.',
    review: 'Review order', yourOrder: 'Your order', close: 'Close',
    name: 'Name', pin: 'PIN (you find it in the group chat)', notes: 'Notes',
    notesHint: 'Allergies, or anything the kitchen should know',
    send: 'Send order', sending: 'Sending…', replace: 'Replace that order', ok: 'OK',
    done: 'Thanks, {name}!', doneBody: 'Your order has been received. To change it, edit the quantities and send again: the new order replaces the old one.',
    portion: '1 portion', portions: '{n} portions', pcs: '{n} pcs', limited: 'limited quantity',
    add: 'Add {dish}', remove: 'Remove one {dish}',
    split: 'Leave something out', without: 'without', withoutHint: 'e.g. avocado', withoutFor: '{dish}, without',
    demo: 'Demo: orders stay in this browser.', demoRecap: 'Show recap', recap: 'Recap', noOrders: 'No orders yet.',
    e_name: 'Write your name.', e_nopin: 'Write the PIN.', e_empty: 'Your order is empty.',
    e_pin: 'Wrong PIN.', e_closed: 'Orders are closed. Write in the group chat.',
    e_exists: 'There is already an order under this name. If it is yours, replace it. Otherwise add your surname.',
    e_full: 'Too many orders. Write in the group chat.', e_invalid: 'The order was not accepted. Reload the page and try again.',
    e_network: 'The order was not confirmed. Check your connection and send it again: it will not be counted twice.',
  },
  it: {
    title: 'Capodanno da Ichi',
    intro: 'Scegli cosa vuoi mangiare, scrivi il tuo nome e invia. Per togliere un ingrediente tocca "Rivedi l\'ordine".',
    search: 'Cerca un piatto o un ingrediente', noResults: 'Nessun piatto trovato.',
    review: "Rivedi l'ordine", yourOrder: 'Il tuo ordine', close: 'Chiudi',
    name: 'Nome', pin: 'PIN (lo trovi nel gruppo)', notes: 'Note',
    notesHint: 'Allergie o altro che la cucina deve sapere',
    send: "Invia l'ordine", sending: 'Invio in corso…', replace: "Sostituisci quell'ordine", ok: 'OK',
    done: 'Grazie, {name}!', doneBody: "Il tuo ordine è arrivato. Per cambiarlo modifica le quantità e invia di nuovo: il nuovo ordine sostituisce il vecchio.",
    portion: '1 porzione', portions: '{n} porzioni', pcs: '{n} pz', limited: 'quantità limitata',
    add: 'Aggiungi {dish}', remove: 'Togli un {dish}',
    split: 'Togli un ingrediente', without: 'senza', withoutHint: 'es. avocado', withoutFor: '{dish}, senza',
    demo: 'Prova: gli ordini restano in questo browser.', demoRecap: 'Mostra il riepilogo', recap: 'Riepilogo', noOrders: 'Ancora nessun ordine.',
    e_name: 'Scrivi il tuo nome.', e_nopin: 'Scrivi il PIN.', e_empty: "L'ordine è vuoto.",
    e_pin: 'PIN sbagliato.', e_closed: 'Gli ordini sono chiusi. Scrivi nel gruppo.',
    e_exists: "C'è già un ordine con questo nome. Se è il tuo, sostituiscilo. Altrimenti aggiungi il cognome.",
    e_full: 'Troppi ordini. Scrivi nel gruppo.', e_invalid: "L'ordine non è stato accettato. Ricarica la pagina e riprova.",
    e_network: "L'ordine non è stato confermato. Controlla la connessione e invialo di nuovo: non verrà contato due volte.",
  },
};
const lang = 'it'; // always Italian, whatever the browser language
const t = (key, vars = {}) => (TEXT[lang][key] ?? TEXT.en[key]).replace(/\{(\w+)\}/g, (_, v) => vars[v]);

const MAX_QTY = 10; // per dish, variations included. Same limit in Code.gs
const MAX_WITHOUT = 40; // same limit in Code.gs
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem('ichi.' + key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('ichi.' + key, JSON.stringify(value)); } catch { /* private mode */ } },
};

const dishes = new Map(MENU.flatMap(group => group.items.map(dish => [dish.c, dish])));
const saved = store.get('draft', {});
// One line per dish and variation: c code, n portions, w ingredients to leave out ('' = as in the menu).
let lines = (saved.lines || []).filter(l => dishes.has(l.c));
const portions = code => lines.reduce((sum, l) => sum + (l.c === code ? l.n : 0), 0);
// Identifies this browser's order, so sending again updates it instead of adding another one.
const orderId = store.get('id') || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
store.set('id', orderId);

document.documentElement.lang = lang;
document.title = t('title');
document.querySelectorAll('[data-t]').forEach(n => { n.textContent = t(n.dataset.t); });
document.querySelectorAll('[data-tp]').forEach(n => { n.placeholder = t(n.dataset.tp); });
document.querySelectorAll('[data-ta]').forEach(n => { n.ariaLabel = t(n.dataset.ta); });
$('search').ariaLabel = t('search');

/* Menu */
const steppers = []; // every quantity control on screen, menu and dialog

// Without a line the control counts the whole dish: + adds a plain portion, − removes the plain ones first.
function stepper(dish, row, line) {
  const out = el('output');
  const minus = el('button', { type: 'button', className: 'minus', textContent: '−', ariaLabel: t('remove', { dish: dish.n }) });
  const plus = el('button', { type: 'button', className: 'plus', textContent: '+', ariaLabel: t('add', { dish: dish.n }) });
  const plainLine = () => lines.find(l => l.c === dish.c && !l.w);
  minus.onclick = () => {
    change(line || plainLine() || lines.findLast(l => l.c === dish.c), -1);
    if (line && !line.n) return drawLines();
    if (!portions(dish.c)) plus.focus();
  };
  plus.onclick = () => change(line || plainLine() || addLine(dish.c), 1);
  steppers.push({ code: dish.c, row, out, plus, line });
  return el('div', { className: 'qty' }, minus, out, plus);
}

function addLine(c, n = 0, w = '') {
  const line = { c, n, w };
  lines.push(line);
  return line;
}

function change(line, step) {
  if (step > 0 && portions(line.c) >= MAX_QTY) return;
  line.n += step;
  lines = lines.filter(l => l.n > 0);
  saveDraft();
  refresh();
}

function refresh() {
  for (const { code, row, out, plus, line } of steppers) {
    const all = portions(code);
    row.classList.toggle('has', all > 0);
    out.textContent = line ? line.n : all;
    plus.disabled = all >= MAX_QTY;
  }
  const total = lines.reduce((sum, l) => sum + l.n, 0);
  $('cart').hidden = !total;
  $('cartCount').textContent = total === 1 ? t('portion') : t('portions', { n: total });
  $('send').disabled = !total;
}

function saveDraft() {
  store.set('draft', { lines, name: $('name').value, notes: $('notes').value });
}

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const rows = [];
MENU.forEach((group, i) => {
  const title = group.s.charAt(0) + group.s.slice(1).toLowerCase();
  const list = el('ul', { className: 'dishes' });
  for (const dish of group.items) {
    const row = el('li', { className: 'dish' });
    const pic = el('div', { className: 'pic' }, dish.i
      ? el('img', { src: 'img/' + dish.i, alt: '', loading: 'lazy' })
      : el('img', { src: 'img/logo.webp', alt: '', className: 'nopic' }));
    const info = [dish.d, dish.p && t('pcs', { n: dish.p }), dish.l && t('limited')].filter(Boolean).join(' · ');
    row.append(pic,
      el('div', {}, el('h3', {}, el('span', { className: 'code', textContent: dish.c }), dish.n), el('p', { textContent: info })),
      stepper(dish, row));
    list.append(row);
    rows.push({ row, text: plain([dish.c, dish.n, dish.d, group.s].join(' ')) });
  }
  const section = el('section', { id: 's' + i }, el('h2', { textContent: title }), list);
  const link = el('a', { href: '#s' + i, textContent: title });
  $('menu').append(section);
  $('nav').append(link);
});

$('search').oninput = () => {
  const words = plain($('search').value).split(/\s+/).filter(Boolean);
  for (const { row, text } of rows) row.hidden = !words.every(w => text.includes(w));
  let any = false;
  document.querySelectorAll('main section').forEach((section, i) => {
    section.hidden = !section.querySelector('.dish:not([hidden])');
    $('nav').children[i].hidden = section.hidden;
    any ||= !section.hidden;
  });
  $('empty').hidden = any;
};

const spy = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const nav = $('nav');
    for (const a of nav.children) a.classList.toggle('on', a.hash === '#' + entry.target.id);
    const on = nav.querySelector('.on');
    nav.scrollTo({ left: on.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + on.offsetWidth / 2 });
  }
}, { rootMargin: '-125px 0px -70% 0px' });
document.querySelectorAll('main section').forEach(s => spy.observe(s));

/* Order */
const codes = [...dishes.keys()];
const cleanWithout = w => w.trim().replace(/\s+/g, ' ').replace(/^(senza|without)( |$)/i, '');

/** Lines in menu order, plain ones first. The same variation written twice becomes one line. */
function tidyLines() {
  const merged = new Map();
  for (const { c, n, w } of lines) {
    const without = cleanWithout(w);
    const key = c + '|' + plain(without);
    if (merged.has(key)) merged.get(key).n += n; else merged.set(key, { c, n, w: without });
  }
  return [...merged.values()].sort((a, b) => codes.indexOf(a.c) - codes.indexOf(b.c) || Boolean(a.w) - Boolean(b.w));
}

function drawLines(focusOn) {
  steppers.length = rows.length; // drop the controls of the previous drawing
  let focus;
  $('lines').replaceChildren(...lines.map(line => {
    const dish = dishes.get(line.c);
    const row = el('li', { className: 'dish-line' });
    const what = el('div', {}, el('span', { className: 'code', textContent: dish.c }), dish.n);
    if (line.w || line === focusOn) {
      const input = el('input', { value: line.w, maxLength: MAX_WITHOUT, placeholder: t('withoutHint'), ariaLabel: t('withoutFor', { dish: dish.n }), autocomplete: 'off' });
      input.oninput = () => { line.w = input.value; saveDraft(); };
      input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); input.blur(); } };
      what.append(el('div', { className: 'without' }, t('without'), input));
      if (line === focusOn) focus = input;
    } else {
      const split = el('button', { type: 'button', className: 'split', textContent: t('split'), ariaLabel: `${t('split')}: ${dish.n}` });
      // One portion moves to the variation. The steppers do the rest.
      split.onclick = () => {
        const variation = { c: line.c, n: 1, w: '' };
        line.n -= 1;
        lines.splice(lines.indexOf(line) + 1, 0, variation);
        lines = lines.filter(l => l.n > 0);
        saveDraft();
        drawLines(variation);
      };
      what.append(split);
    }
    row.append(what, stepper(dish, row, line));
    return row;
  }));
  refresh();
  focus?.focus();
}

$('review').onclick = () => {
  lines = tidyLines();
  drawLines();
  say('');
  $('order').showModal();
};
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

$('name').value = saved.name || '';
$('notes').value = saved.notes || '';
$('name').oninput = $('notes').oninput = () => { saveDraft(); say(''); };

// The link shared in the group can carry the PIN: .../#pin=xxxx
const linkPin = new URLSearchParams(location.hash.slice(1)).get('pin');
if (linkPin) store.set('pin', linkPin);
$('pin').value = store.get('pin', '');
$('pinRow').hidden = Boolean($('pin').value);

function say(message, canReplace = false) {
  $('msg').textContent = message;
  $('replace').hidden = !canReplace;
}

async function send(replace) {
  const order = {
    id: orderId, replace, pin: $('pin').value.trim(),
    name: $('name').value.trim().replace(/\s+/g, ' '), notes: $('notes').value.trim(),
    items: tidyLines().map(l => (l.w ? [l.c, l.n, l.w] : [l.c, l.n])),
  };
  if (!order.items.length) return say(t('e_empty'));
  if (!order.name) { say(t('e_name')); return $('name').focus(); }
  if (!order.pin) { say(t('e_nopin')); return $('pin').focus(); }

  say('');
  $('send').disabled = true;
  $('send').textContent = t('sending');
  let result;
  try {
    result = window.API_URL ? await post(order) : demoSave(order);
  } catch {
    result = { error: 'network' };
  }
  $('send').textContent = t('send');
  $('send').disabled = false;

  if (result.ok) {
    store.set('pin', order.pin);
    $('pinRow').hidden = true;
    $('doneTitle').textContent = t('done', { name: order.name });
    $('doneLines').replaceChildren(...order.items.map(([c, n, w]) => el('li', {}, `${c} ${dishes.get(c).n}${w ? ` (${t('without')} ${w})` : ''}`, el('b', { textContent: '×' + n }))));
    $('order').close();
    $('done').showModal();
    return;
  }
  if (result.error === 'pin') { $('pinRow').hidden = false; $('pin').focus(); }
  say(t(TEXT.en['e_' + result.error] ? 'e_' + result.error : 'e_invalid'), result.error === 'exists');
}

// A plain text body avoids the CORS preflight, which Apps Script cannot answer.
async function post(order) {
  const response = await fetch(window.API_URL, { method: 'POST', body: JSON.stringify(order), signal: AbortSignal.timeout(30000) });
  return response.json();
}
$('form').onsubmit = event => { event.preventDefault(); send(false); };
$('replace').onclick = () => send(true);

/* Demo, only while API_URL is empty: same rules as Code.gs, except that any PIN is accepted */
function demoSave(order) {
  const orders = store.get('demo', []);
  const same = orders.find(o => o.id !== order.id && plain(o.name) === plain(order.name));
  if (same && !order.replace) return { error: 'exists' };
  store.set('demo', [...orders.filter(o => o !== same && o.id !== order.id), order]);
  return { ok: true };
}
$('demo').hidden = Boolean(window.API_URL);
$('demoRecap').onclick = () => {
  const orders = store.get('demo', []);
  const recap = new Map(); // dish and variation: who wants it
  for (const o of orders) for (const [c, n, w = ''] of o.items) {
    const key = c + '|' + plain(w);
    if (!recap.has(key)) recap.set(key, { c, w, who: [] });
    recap.get(key).who.push({ name: o.name, n });
  }
  const found = [...recap.values()]
    .sort((a, b) => codes.indexOf(a.c) - codes.indexOf(b.c) || Boolean(a.w) - Boolean(b.w))
    .map(({ c, w, who }) => el('li', {},
      el('span', {}, `${c} ${dishes.get(c).n}${w ? ` (${t('without')} ${w})` : ''}`, el('div', { className: 'who', textContent: who.map(p => `${p.name} ×${p.n}`).join(', ') })),
      el('b', { textContent: who.reduce((sum, p) => sum + p.n, 0) })));
  const notes = orders.filter(o => o.notes).map(o => el('p', { textContent: `${o.name}: ${o.notes}` }));
  $('recapBody').replaceChildren(...(found.length ? [el('ul', {}, ...found), ...notes] : [el('p', { textContent: t('noOrders') })]));
  $('recap').showModal();
};

refresh();
