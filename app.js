'use strict';
const { goods, recipes, films, shots } = window.DATA;
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k in props) if (k.includes('-')) e.setAttribute(k, props[k]); e.append(...kids.filter(k => k != null)); return e; };
const svg = d => { const s = el('span'); s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return s.firstChild; };
const ICON = { swap: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="m7 4 13 8-13 8z"/>' };
const good = Object.fromEntries(goods.map(g => [g.id, g])), dish = Object.fromEntries(recipes.map(r => [r.id, r]));

const SAY = {
  skip: ['روح للخطة', 'Skip to the plan'], name: ['شو نطبخ؟', 'SmartMeal'], navRecipes: ['الوصفات', 'Recipes'], navApp: ['التطبيق', 'The app'],
  pace: ['كم عندك وقت تطبخ؟', 'How long do you have to cook?'], goal: ['شو بدك بالأكل؟', 'What should the food be?'], make: ['رتّبلي الأكل', 'Plan my meals'],
  weekTitle: ['سفرة الأسبوع', 'This week\'s table'], bookTitle: ['كل الوصفات', 'Every recipe'], bookText: ['افتح أي طبخة وشوف خطواتها بتتحرك قدامك، مع المقادير على عدد الأشخاص.', 'Open a dish to watch each step move, with amounts for your number of people.'],
  none: ['ما لقينا طبخة بهالاسم. جرّب مكوّن ثاني.', 'No dish by that name. Try another ingredient.'],
  appTitle: ['خذها معك على السوبرماركت', 'Take it to the shop with you'],
  appText: ['تطبيق أندرويد بيحفظ خطتك، بيشطب المشتريات وإنت بتتسوق، وبيمشي معك بالطبخ خطوة خطوة مع مؤقت وصوت.', 'The Android app keeps your plan, ticks off the shopping as you go, and cooks along with timers and a voice.'],
  apk: ['نزّل التطبيق للأندرويد', 'Download for Android'], how1: ['افتح الملف بعد ما ينزل.', 'Open the file once it has downloaded.'], how2: ['اسمح للمتصفح بتثبيت التطبيقات إذا سألك.', 'Allow your browser to install apps if asked.'], how3: ['بعدها التطبيق بيخبرك لما تنزل نسخة جديدة.', 'From then on, the app tells you when there is a new version.'],
  foot1: ['الأسعار تقريبية من أسعار وعروض معلنة لمحلات بالأردن، ومش أسعار متجر معيّن. السعر عند المحل ممكن يختلف.', 'Prices are estimates from published Jordanian shop prices and offers, not one store\'s list. Your shop may differ.'],
  foot2: ['القيمة الغذائية محسوبة من المقادير النية، وهي تقدير مش نصيحة طبية. بعض صور الأطباق رسم توضيحي.', 'Food values are worked out from raw ingredients. They are estimates, not medical advice. Some dish pictures are illustrations.'],
};
const PACE = { ANY: ['على مهلي', 'Any'], MEDIUM: ['لحد ساعة', 'Up to an hour'], FAST: ['لحد 35 دقيقة', 'Up to 35 minutes'] };
const GOAL = { ANY: ['عادي', 'Anything'], PROTEIN: ['بروتين عالي', 'High protein'], CARBS: ['كارب عالي', 'High carb'], RICH: ['دسم ومشبع', 'Rich and filling'], LIGHT: ['خفيف', 'Light'] };
const AISLES = ['VEG', 'MEAT', 'DAIRY', 'BAKERY', 'FROZEN', 'PANTRY', 'SPICE', 'NUTS'];

const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sm-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sm-' + k, JSON.stringify(v)); } catch { /* private browsing: the page still works, it just forgets */ } } };
let en = store.get('en', false) ? 1 : 0;
let ask = { budget: 20, people: 4, days: 7, pace: 'ANY', goal: 'ANY', ...store.get('ask', {}) };
let week = store.get('week', []).filter(id => dish[id]), ticked = new Set(store.get('ticked', [])), filter = 'ALL';
const t = k => SAY[k][en];
const money = f => { const v = (f / 1000).toFixed(3).replace(/0$/, ''); return v.replace(/\.00$/, ''); };
const price = f => en ? 'JD ' + money(f) : money(f) + ' د.أ';
const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many;

/* ---- Prices: the same rules as the app ---- */
const covers = new Map();
/** Cheapest whole packs holding at least `need`. One big pack wins over two small ones when it costs up to 50 fils more. */
function cover(g, need) {
  const key = g.id + need; let best = covers.get(key); if (best) return best;
  const packs = g.packs.map((p, i) => ({ ...p, i })).sort((a, b) => b.size - a.size), extra = g.loose ? 0 : 50;
  let cost = Infinity, many = Infinity; const now = Array(g.packs.length).fill(0);
  (function go(at, left, sum, n) {
    if (sum > cost) return;
    const p = packs[at], most = left <= 0 ? 0 : Math.ceil(left / p.size);
    if (left <= 0 || at === packs.length - 1) { now[p.i] = most; const all = sum + most * (p.price + extra); if (all < cost || (all === cost && n + most < many)) { best = now.slice(); cost = all; many = n + most; } now[p.i] = 0; return; }
    for (let k = most; k >= 0; k--) { now[p.i] = k; go(at + 1, left - k * p.size, sum + k * (p.price + extra), n + k); }
    now[p.i] = 0;
  })(0, need, 0, 0);
  covers.set(key, best); return best;
}
function basket(ids, people) {
  const need = {};
  for (const id of ids) for (const [g, q] of Object.entries(dish[id].needs)) need[g] = (need[g] || 0) + Math.ceil(q * people / 4);
  return Object.entries(need).map(([id, q]) => { const g = good[id], packs = cover(g, q); return { g, packs, cost: packs.reduce((s, n, i) => s + n * g.packs[i].price, 0) }; });
}
const total = (ids, people) => basket(ids, people).reduce((s, l) => s + l.cost, 0);
function toBuy({ g, packs }) {
  if (g.loose) { const q = packs.reduce((s, n, i) => s + n * g.packs[i].size, 0); return g.sums[q]?.[en] ?? (en ? q / 1000 + ' kg' : q / 1000 + ' كيلو'); }
  return packs.map((n, i) => [n, g.packs[i]]).filter(x => x[0]).sort((a, b) => b[1].size - a[1].size).map(([n, p]) => p.buy[n - 1]?.[en] ?? n + ' × ' + p.name[en]).join(' + ');
}

/* ---- Picking the week ---- */
const inTime = r => ask.pace === 'ANY' || (r.minutes <= (ask.pace === 'FAST' ? 35 : 60) && !(ask.pace === 'FAST' && r.soak));
function pool() {
  const from = recipes.filter(r => r.slot === 'LUNCH' || (ask.pace !== 'ANY' && r.slot === 'DINNER')), now = from.filter(inTime), want = ask.days + 2;
  return now.length >= want ? now : now.concat(from.filter(r => !inTime(r)).sort((a, b) => a.minutes + a.soak * 600 - b.minutes - b.soak * 600).slice(0, want - now.length));
}
/** How good a week is: within budget first, then what was asked for, then variety from day to day. */
function worth(ids) {
  const cost = total(ids, ask.people); let v = -Math.max(0, cost - ask.budget * 1000) * 0.02; const seen = {}; v -= cost / 1000 * 0.12;
  ids.forEach((id, i) => {
    const r = dish[id], b = i && dish[ids[i - 1]];
    if (ask.goal !== 'ANY') v += r.score[ask.goal] * 1.6;
    if (b && b.family === r.family) v -= 5; if (b && b.protein === r.protein) v -= 1.6;
    seen[r.family] = (seen[r.family] || 0) + 1; if (seen[r.family] > 1) v -= 2.5;
  });
  return v;
}
function plan(avoid = []) {
  const all = pool(); let best = null, top = -Infinity;
  for (let round = 0; round < 5; round++) {
    const order = all.map(r => [Math.random() + (avoid.includes(r.id) ? 0.6 : 0), r.id]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    let now = order.slice(0, ask.days), score = worth(now);
    for (let k = 0; k < 260; k++) {
      const next = now.slice(), at = Math.random() * next.length | 0, other = all[Math.random() * all.length | 0].id, j = next.indexOf(other);
      if (j >= 0) { next[j] = next[at]; } next[at] = other;
      const s = worth(next); if (s > score) { now = next; score = s; }
    }
    if (score > top) { best = now; top = score; }
  }
  return best;
}

/* ---- The page ---- */
function sentence() {
  const blank = (key, label, from, to, step = 1) => {
    const input = el('input', { type: 'text', inputMode: 'numeric', value: ask[key], 'aria-label': label, maxLength: 3 });
    const set = v => { ask[key] = Math.min(to, Math.max(from, v || from)); input.value = ask[key]; store.set('ask', ask); changed(); };
    input.onchange = () => set(parseInt(input.value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)), 10));
    input.onfocus = () => input.select(); input.onkeydown = e => { if (e.key === 'Enter') { input.blur(); build(); } if (e.key === 'ArrowUp') set(ask[key] + step); if (e.key === 'ArrowDown') set(ask[key] - step); };
    const b = (sign, d) => el('button', { type: 'button', textContent: sign, 'aria-label': (d > 0 ? ['أكثر: ', 'More: '] : ['أقل: ', 'Less: '])[en] + label, onclick: () => set(ask[key] + d * step) });
    return el('span', { className: 'blank' }, b('−', -1), input, b('+', 1));
  };
  const tie = (...x) => el('span', { className: 'tie' }, ...x);
  const B = blank('budget', ['الميزانية بالدينار', 'Budget in dinars'][en], 3, 200), P = blank('people', ['عدد الأشخاص', 'People'][en], 1, 10), D = blank('days', ['عدد الأيام', 'Days'][en], 1, 7);
  $('sentence').replaceChildren(...(en ? ['I have ', B, ' dinars to cook lunch for ', P, ' people, for ', D, ' days.'] : ['معي ', B, ' دينار، وبدي أطبخ غدا ', tie('لـ', P), ' أشخاص ', tie('لمدة ', D), ' أيام.']));
}
function picks(box, list, key) {
  const legend = box.querySelector('legend');
  box.replaceChildren(legend, ...Object.entries(list).map(([k, w]) => el('button', { type: 'button', className: 'pick', textContent: w[en], 'aria-pressed': String(ask[key] === k), onclick: () => { ask[key] = k; store.set('ask', ask); picks(box, list, key); build(); } })));
}
/** Numbers changed: keep the dishes that still fit and only work the bill out again. */
function changed() { if (week.length !== ask.days) build(); else draw(); }
function build(scroll) {
  const old = week; week = plan(old); ticked.clear(); keep(); draw(new Set(week.filter((id, i) => old[i] !== id)));
  if (scroll) $('week').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function keep() { store.set('week', week); store.set('ticked', [...ticked]); }
function another(i) {
  const at = week[i], base = week.slice(); const ok = pool().filter(r => !week.includes(r.id)).map(r => { base[i] = r.id; return [worth(base) + Math.random() * 3, r.id]; }).sort((a, b) => b[0] - a[0]);
  if (!ok.length) return; week[i] = ok[0][1]; seenSwap.add(at); ticked.clear(); keep(); draw(new Set([week[i]]));
}
const seenSwap = new Set();
const pic = (r, size = '') => el('img', { src: `img/${r.pic}.webp`, alt: '', loading: 'lazy', decoding: 'async', width: 480, height: 360 });
const meta = r => en ? `${r.minutes} min, ${r.food[1]} g protein` : `${r.time}، ${r.food[1]} غ بروتين`;
function draw(fresh = new Set()) {
  const today = new Date(), sum = total(week, ask.people), left = ask.budget * 1000 - sum;
  $('weekNote').textContent = ['ما في طبخة بتتكرر. اللي ما بدك ياها بدّلها، والفاتورة بتتعدّل لحالها.', 'No dish repeats. Swap any you do not fancy and the bill follows.'][en];
  $('days').replaceChildren(...week.map((id, i) => {
    const r = dish[id], d = new Date(today); d.setDate(d.getDate() + i);
    return el('li', { className: 'meal' + (fresh.has(id) ? ' new' : '') },
      el('button', { type: 'button', className: 'see', 'aria-label': (en ? 'Open ' : 'افتح ') + r.name[en], onclick: () => show(id) }, pic(r)),
      el('button', { type: 'button', className: 'swap', 'aria-label': (en ? 'Swap ' : 'بدّل ') + r.name[en], title: en ? 'Swap' : 'بدّلها', onclick: () => another(i) }, svg(ICON.swap)),
      el('span', { className: 'day', textContent: i === 0 ? ['اليوم', 'Today'][en] : i === 1 ? ['بكرا', 'Tomorrow'][en] : d.toLocaleDateString(en ? 'en' : 'ar', { weekday: 'long' }) }),
      el('h3', { textContent: r.name[en] }), el('span', { className: 'meta', textContent: meta(r) }));
  }));
  bill(sum, left);
}
function bill(sum, left) {
  const lines = basket(week, ask.people), box = $('bill'), y = box.scrollTop;
  const rows = AISLES.flatMap(a => { const here = lines.filter(l => l.g.aisle === a); return here.length ? [el('h3', { textContent: here[0].g.aisleName[en] }), ...here.map(l => {
    const c = el('input', { type: 'checkbox', checked: ticked.has(l.g.id) }); c.onchange = () => { c.checked ? ticked.add(l.g.id) : ticked.delete(l.g.id); keep(); };
    return el('label', {}, c, el('span', { textContent: l.g.name[en] }, el('small', { textContent: toBuy(l) })), el('b', { textContent: money(l.cost) })); })] : []; });
  const list = () => (en ? 'Shopping for ' : 'مشتريات ') + (en ? `${ask.days} days, ${ask.people} people` : `${count(ask.days, 'يوم', 'يومين', 'أيام', 'يوم')} لـ${ask.people} أشخاص`) + '\n\n' + lines.filter(l => !ticked.has(l.g.id)).map(l => '▫️ ' + l.g.name[en] + ': ' + toBuy(l)).join('\n') + '\n\n' + (en ? 'About ' : 'المجموع حوالي ') + price(sum);
  const wa = el('a', { href: '#', target: '_blank', rel: 'noopener', textContent: ['ابعت القائمة واتساب', 'Send the list on WhatsApp'][en] }); wa.onclick = () => { wa.href = 'https://wa.me/?text=' + encodeURIComponent(list()); };
  box.replaceChildren(el('h2', { textContent: ['فاتورة الأسبوع', 'The bill'][en] }),
    el('p', { className: 'sum num' }, money(sum), el('small', { textContent: en ? ' JOD' : ' دينار' })),
    el('p', { className: 'left' + (left < 0 ? ' over' : ''), textContent: left >= 0 ? (en ? `${price(left)} left of ${ask.budget}` : `بضل معك ${price(left)} من ${ask.budget}`) : (en ? `${price(-left)} over. This is the cheapest mix we found.` : `ناقصك ${price(-left)}. هاي أوفر تشكيلة لقيناها.`) }),
    ...rows, el('div', { className: 'acts' }, wa, el('button', { type: 'button', textContent: ['اطبعها', 'Print'][en], onclick: () => window.print() })),
    el('p', { className: 'say', textContent: ['أسعار تقريبية، مش من متجر معيّن.', 'Estimated prices, not one store\'s list.'][en] }));
  box.scrollTop = y;
}

/* ---- Recipes ---- */
const plain = s => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652]/g, '');
const FILTER = { ALL: ['الكل', 'All'], FAST: ['سريعة', 'Quick'], PROTEIN: GOAL.PROTEIN, LIGHT: GOAL.LIGHT, RICH: GOAL.RICH, BREAKFAST: ['فطور', 'Breakfast'], LUNCH: ['غدا', 'Lunch'], DINNER: ['عشا', 'Dinner'], VEG: ['بدون لحوم', 'Meatless'] };
function book() {
  const q = plain($('find').value.trim());
  const shown = recipes.filter(r => (!q || [...r.name, ...Object.keys(r.needs).flatMap(g => good[g].name)].some(n => plain(n).includes(q))) &&
    (filter === 'ALL' || (filter === 'FAST' ? r.minutes <= 35 && !r.soak : filter === 'VEG' ? r.protein === 'VEG' : r.slot === filter || r.tags.includes(filter))));
  $('filters').replaceChildren(...Object.entries(FILTER).map(([k, w]) => el('button', { type: 'button', className: 'pick', textContent: w[en], 'aria-pressed': String(filter === k), onclick: () => { filter = k; book(); } })));
  $('dishes').replaceChildren(...shown.map(r => el('li', {}, el('button', { type: 'button', onclick: () => show(r.id) }, el('span', { className: 'pic' }, pic(r)), el('h3', { textContent: r.name[en] }), el('span', { className: 'meta', textContent: meta(r) })))));
  $('none').hidden = shown.length > 0;
}
let people = 4;
function show(id, step = 0) {
  const r = dish[id], box = $('dish'), rtl = !en; people = ask.people; let at = step, going = true;
  const film = el('video', { muted: true, playsInline: true, loop: false, preload: 'auto' }); film.muted = true;
  const bars = el('div', { className: 'bars' }), said = el('div', { className: 'step' }), toggle = el('button', { type: 'button' }), needs = el('ul', { className: 'needs' }), who = el('b');
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches; if (still) going = false;
  const key = () => { toggle.replaceChildren(svg(going ? ICON.pause : ICON.play)); toggle.setAttribute('aria-label', going ? ['وقّف', 'Pause'][en] : ['شغّل', 'Play'][en]); };
  const go = n => {
    at = (n + r.steps.length) % r.steps.length; const s = r.steps[at];
    film.src = films + `${r.id}_${at}.mp4`; film.poster = `img/${r.pic}.webp`; if (going) film.play().catch(() => { going = false; key(); });
    said.replaceChildren(el('b', { textContent: (en ? `Step ${at + 1} of ${r.steps.length}` : `خطوة ${at + 1} من ${r.steps.length}`) + (s.minutes ? (en ? `, ${s.minutes} min` : `، ${s.time}`) : '') }), el('p', { textContent: s.text[en] }));
    [...bars.children].forEach((b, i) => { b.className = i <= at ? 'on' : ''; b.setAttribute('aria-current', i === at); });
  };
  bars.append(...r.steps.map((s, i) => el('button', { type: 'button', 'aria-label': (en ? 'Step ' : 'خطوة ') + (i + 1), onclick: () => go(i) }, el('i'))));
  // Each step plays twice: once to see it, once to take it in.
  let round = 0; film.onended = () => { if (!going) return; if (++round % 2) { film.currentTime = 0; film.play(); } else go(at + 1); };
  film.onerror = () => { film.removeAttribute('src'); };
  toggle.onclick = () => { going = !going; going ? film.play().catch(() => {}) : film.pause(); key(); };
  const list = () => { who.textContent = people; needs.replaceChildren(...Object.keys(r.needs).map(g => el('li', {}, el('img', { src: `img/good_${g}.webp`, alt: '', width: 52, height: 52, loading: 'lazy' }), el('span', { textContent: good[g].name[en] }), el('b', { textContent: r.amounts[g][people - 1][en] })))); };
  const arrow = (d, label, to) => el('button', { type: 'button', 'aria-label': label, onclick: () => { round = 0; go(at + to); } }, svg(d));
  const step1 = (sign, d, label) => el('button', { type: 'button', textContent: sign, 'aria-label': label, onclick: () => { people = Math.min(10, Math.max(1, people + d)); list(); } });
  box.replaceChildren(el('button', { type: 'button', className: 'shut', 'aria-label': ['سكّر', 'Close'][en], onclick: () => box.close() }, svg(ICON.x)),
    el('div', { className: 'dish' },
      el('div', { className: 'film' }, film, bars, said, el('div', { className: 'keys' }, arrow(rtl ? ICON.right : ICON.left, ['الخطوة اللي قبل', 'Previous step'][en], -1), toggle, arrow(rtl ? ICON.left : ICON.right, ['الخطوة الجاي', 'Next step'][en], 1))),
      el('div', { className: 'about' }, el('div', {}, el('h2', { id: 'dishName', tabIndex: -1, autofocus: true, textContent: r.name[en] }), el('p', { textContent: r.blurb[en] + (en ? `. ${r.minutes} min` : `. ${r.time}`) + (r.soak ? ['، وبدها نقع من الليل', ', plus soaking overnight'][en] : '') })),
        el('a', { className: 'send', target: '_blank', rel: 'noopener', textContent: ['ابعت الوصفة واتساب', 'Send this recipe on WhatsApp'][en], href: 'https://wa.me/?text=' + encodeURIComponent(r.name[en] + '\n' + location.origin + location.pathname + '#dish-' + id) }),
        el('div', { className: 'values' }, ...[['سعرة', 'kcal'], ['بروتين', 'protein'], ['كارب', 'carbs'], ['دهون', 'fat']].map((w, i) => el('div', {}, el('b', { textContent: r.food[i] + (i ? [' غ', ' g'][en] : '') }), el('span', { textContent: w[en] })))),
        el('div', {}, el('div', { className: 'for' }, el('h3', { textContent: ['المقادير لـ', 'Ingredients for'][en] }), el('div', { className: 'count' }, step1('−', -1, ['أقل', 'Fewer'][en]), who, step1('+', 1, ['أكثر', 'More'][en]))), needs),
        el('div', {}, el('h3', { textContent: ['الطريقة', 'Method'][en] }), el('ol', { className: 'how' }, ...r.steps.map(s => el('li', {}, el('span', { textContent: s.text[en] }))))))));
  key(); list(); go(at); box.showModal(); $('dishName').focus({ preventScroll: true }); box.scrollTop = 0;
  box.onclose = () => { film.pause(); film.removeAttribute('src'); if (location.hash.startsWith('#dish-')) history.replaceState(null, '', location.pathname + location.search); };
  box.onclick = e => { if (e.target === box) box.close(); };
  history.replaceState(null, '', '#dish-' + id);
}

function speak() {
  document.documentElement.lang = en ? 'en' : 'ar'; document.documentElement.dir = en ? 'ltr' : 'rtl';
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  $('lang').textContent = en ? 'عربي' : 'English'; $('lang').lang = en ? 'ar' : 'en';
  $('find').placeholder = ['دوّر على طبخة أو مكوّن: عدس، دجاج...', 'Search a dish or ingredient: lentils, chicken...'][en]; $('find').setAttribute('aria-label', $('find').placeholder);
  sentence(); picks($('pace'), PACE, 'pace'); picks($('goal'), GOAL, 'goal'); if (week.length !== ask.days) { week = plan(); keep(); } draw(); book();
}
$('lang').onclick = () => { en = en ? 0 : 1; store.set('en', !!en); speak(); };
$('make').onclick = () => build(true);
$('find').oninput = book;
$('phones').append(...shots.map(s => el('img', { src: s, alt: '', loading: 'lazy' })));
speak();
window.onhashchange = () => { const id = location.hash.slice(6); if (location.hash.startsWith('#dish-') && dish[id] && !$('dish').open) show(id); };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (location.hash.startsWith('#dish-') && dish[location.hash.slice(6)]) show(location.hash.slice(6));
fetch('https://raw.githubusercontent.com/mandannonn/smartmeal-app/main/version.json').then(r => r.json()).then(v => { $('version').textContent = (en ? `Version ${v.name}, ${(v.size / 1e6).toFixed(1)} MB. Android 8 or newer.` : `النسخة ${v.name}، حجمها ${(v.size / 1e6).toFixed(1)} ميغا. أندرويد 8 أو أحدث.`); }).catch(() => {});
if (typeof module !== 'undefined') module.exports = { total };
