import { price, dinars, size, share, line, finder, table, scale, csv, xlsx, plain } from './tools.js';

const REPO = 'mandannonn/smartmeal-app', BRANCH = 'main', FILE = 'market/market.json', ADS = 'market/ads/';
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`, API = `https://api.github.com/repos/${REPO}/contents/`;
const $ = (q, at = document) => at.querySelector(q), $$ = (q, at = document) => [...at.querySelectorAll(q)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const clone = x => JSON.parse(JSON.stringify(x)), uid = () => Math.random().toString(36).slice(2, 8);
const day = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() + plus); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const nice = d => d ? `${+d.slice(8)}/${+d.slice(5, 7)}` : '';
const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* A full or blocked store only costs the draft. */ } } };

let D, find, good, doc = { v: 1, stores: [], ads: [] }, live = '', sha = null, images = {}, busy = false;
let at = { place: 'ads', tab: 'prices', aisle: '', text: '' };
const learned = JSON.parse(keep.get('sm-learned') || '{}');

/* ---------- the data ---------- */
const store = () => doc.stores.find(s => s.id === at.place);
const goodsOf = s => D.goods.concat((s.goods || []).map(g => ({ id: g.id, ar: g.name, en: '', aisle: g.aisle, measure: g.measure, loose: false, cook: false, own: true, packs: g.packs.map(p => [p.size, 0]) })));
const byKilo = g => g.loose && g.measure === 'GRAM';
/** What the shelf label of loose food is written for: the kilo, or the bunch for herbs and garlic. */
const whole = g => { const most = g.packs.at(-1)[0]; return most <= 100 ? most : 1000; };
const pic = g => `../img/${g.own ? D.aisles.find(a => a.id === g.aisle).pic : 'good_' + g.id}.webp`;
const ownPack = (s, key) => (s.goods || []).flatMap(g => g.packs).find(p => p.key === key);
const cost = (s, key) => ownPack(s, key)?.price ?? s.prices[key] ?? null;
function put(s, g, n, fils) {
  const key = `${g.id}:${n}`, mine = ownPack(s, key); s.updated = day();
  if (mine) { if (fils) mine.price = fils; return; }
  if (byKilo(g)) new Set([whole(g), ...g.packs.map(p => p[0])]).forEach(k => { if (fils) s.prices[`${g.id}:${k}`] = share(fils, whole(g), k); else delete s.prices[`${g.id}:${k}`]; });
  else if (fils) s.prices[key] = fils; else delete s.prices[key];
  s.deals = s.deals.filter(d => { const full = cost(s, d.key); return full && d.price < full; });
}
/** The sizes to show for a product: what the shop priced, then the usual ones. */
const sizes = (s, g) => byKilo(g) ? [whole(g)] : [...new Set(g.packs.map(p => p[0]).concat(Object.keys(s.prices).filter(k => k.startsWith(g.id + ':')).map(k => +k.split(':')[1])))].sort((a, b) => a - b);
const guess = (g, n) => { const p = g.packs.find(p => p[0] === n) || g.packs.reduce((a, b) => Math.abs(b[0] - n) < Math.abs(a[0] - n) ? b : a); return Math.round(p[1] * n / p[0]); };
const known = s => goodsOf(s).filter(g => sizes(s, g).some(n => cost(s, `${g.id}:${n}`))).length;
const odd = (g, n, fils) => { const e = guess(g, n); return e > 0 && fils > 0 && (fils > e * 4 || fils < e / 4); };
const split = key => { const i = key.lastIndexOf(':'); return [key.slice(0, i), +key.slice(i + 1)]; };
const when = x => { const t = day(); return x.to && x.to < t ? ['خلص', 'off'] : x.from && x.from > t ? [`ببدأ ${nice(x.from)}`, ''] : ['شغال هلأ', 'on']; };
const range = x => x.from || x.to ? `${x.from ? 'من ' + nice(x.from) : ''} ${x.to ? 'لحد ' + nice(x.to) : ''}`.trim() : 'بدون تاريخ نهاية';

/* ---------- saving ---------- */
const text = () => JSON.stringify({ ...doc, updated: undefined });
const dirty = () => text() !== live;
function changed() { keep.set('sm-draft', dirty() ? JSON.stringify({ doc, images, sha }) : null); bar(); }
function bar() {
  const d = dirty(); $('#bar').hidden = false; $('#undo').hidden = !d; $('#publish').disabled = !d || busy; $('#publish').textContent = busy ? 'عم ينشر...' : 'انشر على التطبيق';
  $('#state').textContent = busy ? 'لا تسكّر الصفحة.' : d ? 'في تغييرات محفوظة هون وما انتشرت لسا.' : doc.updated ? `كل شي منشور. آخر مرة ${nice(doc.updated)}.` : 'ما في شي منشور لسا.';
}
let hush; const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('up'); clearTimeout(hush); hush = setTimeout(() => e.classList.remove('up'), 3200); };
const token = () => { try { return sessionStorage.getItem('sm-key') || keep.get('sm-key'); } catch { return keep.get('sm-key'); } };
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
async function git(path, body) {
  const r = await fetch(API + path + (body ? '' : `?ref=${BRANCH}&t=${Date.now()}`), { method: body ? 'PUT' : 'GET', cache: 'no-store', headers: { Accept: 'application/vnd.github+json', ...(token() ? { Authorization: `Bearer ${token()}` } : {}) }, ...(body ? { body: JSON.stringify({ branch: BRANCH, ...body }) } : {}) });
  if (r.ok) return r.json(); const e = Error(String(r.status)); e.code = r.status; throw e;
}
async function latest(strict) {
  try { const f = await git(FILE); return [JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\s/g, '')), c => c.charCodeAt(0)))), f.sha]; }
  catch (e) { if (e.code === 404) return [{ v: 1, stores: [], ads: [] }, null]; if (strict) throw e; if (e.code === 401) { forget(); return latest(); } }
  // Without a key GitHub answers only so many times an hour. The plain file is always there, and publishing looks again.
  const r = await fetch(`${RAW}${FILE}?t=${Date.now()}`, { cache: 'no-store' }); if (r.status === 404) return [{ v: 1, stores: [], ads: [] }, null]; if (!r.ok) throw Error('load'); return [await r.json(), undefined];
}
const forget = () => { keep.set('sm-key', null); try { sessionStorage.removeItem('sm-key'); } catch { /* nothing kept */ } };
const tidy = d => ({ ...d, stores: (d.stores || []).map(s => ({ prices: {}, deals: [], goods: [], area: '', phone: '', nameEn: '', ...s })), ads: d.ads || [] });

async function publish(over = false) {
  if (!token()) return askKey(); if (busy) return; busy = true; bar();
  try {
    const now = await latest(true);
    if (!over && (sha === undefined ? JSON.stringify({ ...tidy(now[0]), updated: undefined }) !== live : now[1] !== sha)) { busy = false; bar(); return clash(now); }
    const used = new Set(doc.ads.map(a => a.image).filter(Boolean));
    for (const [name, url] of Object.entries(images)) if (used.has(name)) { await git(ADS + name, { message: `إعلان: ${name}`, content: url.split(',')[1] }).catch(e => { if (e.code !== 422) throw e; }); delete images[name]; }
    const out = { ...doc, updated: day() }, done = await git(FILE, { message: 'تحديث الأسعار والعروض والإعلانات', content: b64(new TextEncoder().encode(JSON.stringify(out, null, 1))), ...(now[1] ? { sha: now[1] } : {}) });
    sha = done.content.sha; doc = out; live = text(); busy = false; changed(); toast('انتشر. بيوصل للتطبيق خلال حوالي 10 دقايق.');
  } catch (e) {
    busy = false; bar();
    if (e.code === 401) { forget(); askKey('المفتاح غلط أو خلصت مدته. اعمل واحد جديد.'); }
    else if (e.code === 403 || e.code === 404) askKey('المفتاح ما معه صلاحية كتابة على smartmeal-app. تأكد من الخطوة 2 و3.');
    else if (e.code === 409) toast('حدا ثاني عم ينشر بنفس اللحظة. جرّب كمان مرة.'); else toast('ما انتشر. تأكد من الإنترنت وجرّب كمان مرة، تغييراتك محفوظة.');
  }
}

/* ---------- drawing ---------- */
function draw() {
  $('#places').innerHTML = [['ads', 'الإعلانات'], ...doc.stores.map(s => [s.id, s.name]), ['new', '+ سوبرماركت']].map(([id, n]) => `<button type="button" data-place="${esc(id)}"${at.place === id ? ' aria-current="page"' : ''}>${esc(n)}</button>`).join('');
  const s = store(); if (at.place !== 'ads' && at.place !== 'new' && !s) at.place = doc.stores[0]?.id || 'new';
  $('#main').innerHTML = at.place === 'ads' ? adsPage() : at.place === 'new' ? newPage() : storePage(store()); bar();
  $('#places [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function newPage() {
  return `<div><h1>${doc.stores.length ? 'سوبرماركت جديد' : 'أول سوبرماركت'}</h1><p class="say">بعد ما تضيفه بتدخّل أسعاره كتابة، أو من ملف Excel، أو بلصق قائمة.</p></div>
  <form class="form" id="newstore"><label class="f">اسم المحل<input name="name" required maxlength="60" autocomplete="off"></label>
  <div class="two"><label class="f">المنطقة<input name="area" maxlength="60" placeholder="أبو نصير"></label><label class="f">واتساب الطلبات<input name="phone" inputmode="tel" placeholder="07XXXXXXXX"></label></div>
  ${doc.stores.length ? `<label class="f">ابدأ بأسعار<select name="from"><option value="">فاضي</option>${doc.stores.map(s => `<option value="${esc(s.id)}">نسخة من ${esc(s.name)}</option>`).join('')}</select></label>` : ''}
  <div><button class="go">ضيف المحل</button></div></form>`;
}
function storePage(s) {
  const tabs = { prices: 'الأسعار', deals: `العروض (${s.deals.length})`, info: 'بيانات المحل' };
  return `<h1>${esc(s.name)}</h1><div class="tabs" role="tablist">${Object.entries(tabs).map(([k, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${at.tab === k}">${n}</button>`).join('')}</div>` + (at.tab === 'prices' ? pricesTab(s) : at.tab === 'deals' ? dealsTab(s) : infoTab(s));
}
function pricesTab(s) {
  return `<div class="top"><div class="row"><button type="button" class="go" data-do="import">من Excel أو قائمة</button><button type="button" class="soft" data-do="template">نزّل الملف وعبّيه</button><button type="button" class="soft" data-do="own">منتج مش موجود</button></div>
  <div><p id="count"></p><progress class="done" id="done" max="1" value="0"></progress></div></div>
  <div class="tools"><div class="find"><input type="search" id="q" value="${esc(at.text)}" placeholder="دوّر على منتج" aria-label="دوّر على منتج"></div>
  <div class="cats">${[['', 'الكل'], ['-', 'بدون سعر'], ...D.aisles.map(a => [a.id, a.name])].map(([k, n]) => `<button type="button" data-aisle="${k}" aria-pressed="${at.aisle === k}">${n}</button>`).join('')}</div></div>
  <div class="goods" id="goods">${rows(s)}</div><p class="say">السعر بالدينار، مثل 0.59. المنتج اللي بدون سعر بيظهر بالتطبيق بسعر تقريبي.</p>`;
}
function rows(s) {
  const q = plain(at.text).split(' ').filter(Boolean), same = q.length ? new Set(find(line(at.text, true).words).filter(x => x.score > .8).map(x => x.g.id)) : null;
  const list = goodsOf(s).filter(g => (!q.length || q.every(w => plain(`${g.ar} ${g.en}`).includes(w)) || same.has(g.id)) && (at.aisle === '' || (at.aisle === '-' ? !sizes(s, g).some(n => cost(s, `${g.id}:${n}`)) : g.aisle === at.aisle)));
  setTimeout(count); return list.map(g => row(s, g)).join('') || '<p class="item">ما في منتج بهالاسم. ضيفه من «منتج مش موجود».</p>';
}
const row = (s, g) => `<div class="good" data-good="${esc(g.id)}"><img src="${pic(g)}" alt="" loading="lazy" width="52" height="52"><div><b>${esc(g.ar)}</b><small>${g.cook ? 'بيدخل بالوصفات' : ''}</small></div><div class="packs">${sizes(s, g).map(n => pack(s, g, n)).join('')}${byKilo(g) || g.own ? '' : '<button type="button" class="add" data-do="size">+ حجم</button>'}${g.own ? '<button type="button" class="add risk" data-do="unown">احذف</button>' : ''}</div></div>`;
function pack(s, g, n) {
  const key = `${g.id}:${n}`, v = cost(s, key), sale = s.deals.some(d => d.key === key && when(d)[1] === 'on');
  return `<label class="pack${v ? ' set' : ''}${v && odd(g, n, v) ? ' odd' : ''}${sale ? ' sale' : ''}"><span>${byKilo(g) ? (n === 1000 ? 'الكيلو' : 'كل ' + size(g.measure, n)) : size(g.measure, n)}</span><input inputmode="decimal" autocomplete="off" data-key="${esc(key)}" value="${v ? dinars(v) : ''}" placeholder="${g.own ? '' : '≈' + dinars(guess(g, n))}" aria-label="سعر ${esc(g.ar)} ${size(g.measure, n)}"></label>`;
}
function count() { const s = store(); if (!s || !$('#count')) return; const n = known(s), all = goodsOf(s).length; $('#count').textContent = `مسعّر ${n} من ${all} منتج`; $('#done').value = n / all; }

function dealsTab(s) {
  const all = goodsOf(s), list = s.deals.map((d, i) => ({ ...d, i })).sort((a, b) => (when(a)[1] === 'off') - (when(b)[1] === 'off') || (a.to || '9').localeCompare(b.to || '9'));
  const head = '<div class="top"><p class="say">العرض بيظهر بالتطبيق بين تاريخيه وبس، والناس بتقدر تختاره وتشوف شو بينطبخ منه.</p><button type="button" class="go" data-do="deal">عرض جديد</button></div>';
  if (!list.length) return head + `<div class="none"><h2>ما في عروض لسا</h2><p class="say">${known(s) ? 'اختار منتج مسعّر، وحط سعر العرض ومدته.' : 'سعّر المنتجات أول، لأن العرض بده السعر العادي عشان ينحسب الخصم.'}</p></div>`;
  return head + `<ul class="list">${list.map(d => { const [id, n] = split(d.key), g = all.find(x => x.id === id), full = cost(s, d.key), [t, k] = when(d); return g ? `<li class="item"><img class="g" src="${pic(g)}" alt=""><div class="what"><b>${esc(g.ar)}، ${byKilo(g) && n === 1000 ? 'الكيلو' : size(g.measure, n)}</b><p class="say">${range(d)}${g.cook ? '' : '، مش من مكونات الوصفات'}</p></div><p class="cost">${dinars(d.price)} <s>${dinars(full)}</s></p><span class="tag ${k}">${t}</span><button type="button" class="quiet" data-do="deal" data-i="${d.i}">عدّل</button><button type="button" class="risk" data-do="undeal" data-i="${d.i}">احذف</button></li>` : ''; }).join('')}</ul>`;
}
const infoTab = s => `<form class="form" id="info"><label class="f">اسم المحل<input name="name" required maxlength="60" value="${esc(s.name)}"></label><label class="f">الاسم بالإنجليزي<input name="nameEn" maxlength="60" dir="ltr" value="${esc(s.nameEn)}"></label>
  <div class="two"><label class="f">المنطقة<input name="area" maxlength="60" value="${esc(s.area)}"></label><label class="f">واتساب الطلبات<input name="phone" inputmode="tel" value="${esc(s.phone)}"></label></div>
  <label class="tick"><input type="checkbox" name="first"${doc.stores[0] === s ? ' checked disabled' : ''}>هذا المحل اللي بيظهر أول للناس</label>
  <div class="row"><button class="go">احفظ</button><button type="button" class="risk" data-do="delstore">احذف المحل</button></div></form>`;

/* ---------- adverts ---------- */
const GO = { offers: 'صفحة العروض', goods: 'منتجات معيّنة وطبخاتها', recipe: 'وصفة', link: 'رابط موقع', whatsapp: 'واتساب' }, TINTS = { petrol: 'كحلي مخضر', saffron: 'أصفر', tomato: 'أحمر', leaf: 'أخضر' };
const shot = a => a.image ? images[a.image] || `${RAW}${ADS}${a.image}` : '';
function poster(a) {
  const g = a.go || {}, dish = g.kind === 'recipe' && D.recipes.find(r => r.id === g.id), prod = g.kind === 'goods' && good.get(g.ids?.[0]);
  return `<div class="poster ${esc(a.tint)}${a.image ? ' pic' : ''}${a.title || a.text ? ' words' : ''}">${a.image ? `<img class="big" src="${esc(shot(a))}" alt="">` : ''}<div><strong>${esc(a.title)}</strong><span>${esc(a.text)}</span></div>${!a.image && dish ? `<img class="dish" src="../img/${dish.pic}.webp" alt="">` : !a.image && prod ? `<img class="prod" src="${pic(prod)}" alt="">` : ''}<i>إعلان</i></div>`;
}
function adsPage() {
  return `<div class="top"><div><h1>الإعلانات</h1><p class="say">بتظهر بأول الصفحة الرئيسية وبصفحة العروض، بنفس هالترتيب.</p></div><button type="button" class="go" data-do="ad">إعلان جديد</button></div>` + (doc.ads.length ? `<ul class="list">${doc.ads.map((a, i) => { const [t, k] = when(a); return `<li class="item">${poster(a)}<div class="what"><p><span class="tag ${k}">${t}</span></p><p class="say">${range(a)}<br>بيفتح: ${GO[a.go?.kind || 'offers']}<br>${a.store ? 'لـ' + esc(doc.stores.find(s => s.id === a.store)?.name || 'محل محذوف') : 'لكل الناس'}</p></div><div class="row">${i ? `<button type="button" class="quiet" data-do="upad" data-i="${i}">قدّمه</button>` : ''}<button type="button" class="soft" data-do="ad" data-i="${i}">عدّل</button><button type="button" class="risk" data-do="unad" data-i="${i}">احذف</button></div></li>`; }).join('')}</ul>` : `<div class="none"><h2>ما في إعلانات</h2><p class="say">لحد ما تضيف إعلان، المساحة بالتطبيق بتعرض «اطبخ من العروض» وآخر وصفة جديدة.</p></div>`);
}
let box = $('#box'), ad = null;
const open = (html, wide = false) => { box.className = wide ? 'wide' : ''; box.innerHTML = html; if (!box.open) box.showModal(); };
const close = () => box.open && box.close();
function adBox(i) {
  ad = i == null ? { id: 'ad-' + uid(), title: '', text: '', image: '', tint: 'petrol', go: { kind: 'offers' }, from: day(), to: day(13), store: '', i: -1 } : { ...clone(doc.ads[i]), i };
  open(`<form id="ad"><h2>${i == null ? 'إعلان جديد' : 'عدّل الإعلان'}</h2><div class="maker"><div class="form">
  <label class="f">العنوان<input name="title" maxlength="60" value="${esc(ad.title)}"></label><label class="f">سطر تحته<input name="text" maxlength="110" value="${esc(ad.text)}"></label>
  <label class="drop" id="adpic"><input type="file" accept="image/*"><b>حط صورة</b><span class="say">اختياري. بنقصّها ونصغّرها لحالنا، والأحسن تكون عريضة.</span></label>
  <div class="tints" role="group" aria-label="لون الخلفية">${Object.entries(TINTS).map(([k, n]) => `<label title="${n}"><input type="radio" name="tint" value="${k}" aria-label="${n}"${ad.tint === k ? ' checked' : ''}><span class="${k}"></span></label>`).join('')}</div>
  <label class="f">لما يكبس عليه بيفتح<select name="kind">${Object.entries(GO).map(([k, n]) => `<option value="${k}"${ad.go.kind === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label><div id="lead"></div>
  <div class="two"><label class="f">من<input type="date" name="from" value="${esc(ad.from)}"></label><label class="f">لحد<input type="date" name="to" value="${esc(ad.to)}"></label></div>
  <label class="f">لمين بيظهر<select name="store"><option value="">لكل الناس</option>${doc.stores.map(s => `<option value="${esc(s.id)}"${ad.store === s.id ? ' selected' : ''}>بس لزباين ${esc(s.name)}</option>`).join('')}</select></label>
  <p class="bad" id="adbad" role="alert"></p><div class="row"><button class="go">احفظ الإعلان</button><button type="button" class="quiet" data-do="close">إلغاء</button></div></div>
  <div><p class="say">هيك بيظهر بالتلفون</p><div id="see"></div><button type="button" class="risk" data-do="nopic" id="nopic">شيل الصورة</button></div></div></form>`, true); lead(); see();
}
function lead() {
  const g = ad.go, k = g.kind; $('#lead').innerHTML = k === 'goods' ? `<label class="f">أي منتجات؟<input id="leadpick" list="names" placeholder="اكتب اسم المنتج" autocomplete="off"></label><datalist id="names">${D.goods.map(x => `<option value="${esc(x.ar)}">`).join('')}</datalist><div class="row cats">${(g.ids || []).map(id => `<button type="button" data-do="unlead" data-id="${esc(id)}" aria-pressed="true">${esc(good.get(id)?.ar)} ✕</button>`).join('')}</div>`
    : k === 'recipe' ? `<label class="f">أي وصفة؟<select name="dish">${D.recipes.map(r => `<option value="${r.id}"${g.id === r.id ? ' selected' : ''}>${esc(r.ar)}</option>`).join('')}</select></label>`
    : k === 'link' ? `<label class="f">الرابط<input name="url" type="url" dir="ltr" placeholder="https://" value="${esc(g.url)}"></label>` : k === 'whatsapp' ? `<label class="f">الرقم<input name="wa" inputmode="tel" dir="ltr" placeholder="07XXXXXXXX" value="${esc(g.phone)}"></label>` : '';
}
const see = () => { $('#see').innerHTML = poster(ad); $('#nopic').hidden = !ad.image; };
const world = p => { const d = plain(p).replace(/\D/g, '').replace(/^00/, ''); return d.startsWith('0') ? '962' + d.slice(1) : d; };
function readAd(f) {
  const v = n => f.elements[n]?.value.trim() ?? ''; ad.title = v('title'); ad.text = v('text'); ad.tint = f.elements.tint.value; ad.from = v('from'); ad.to = v('to'); ad.store = v('store');
  if (ad.go.kind === 'recipe') ad.go.id = v('dish'); if (ad.go.kind === 'link') ad.go.url = v('url'); if (ad.go.kind === 'whatsapp') ad.go.phone = v('wa');
}
async function shrink(file) {
  const im = await createImageBitmap(file), W = 1116, H = 474, k = Math.max(W / im.width, H / im.height), c = document.createElement('canvas'); c.width = W; c.height = H;
  c.getContext('2d').drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k);
  const as = (type, q) => new Promise(r => c.toBlob(r, type, q)); let b = await as('image/webp', .82); if (b?.type !== 'image/webp') b = await as('image/jpeg', .84);
  const name = `${uid()}${uid()}.${b.type === 'image/webp' ? 'webp' : 'jpg'}`; images[name] = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); return name;
}
async function adPhoto(file) { if (!file) return; try { ad.image = await shrink(file); see(); } catch { $('#adbad').textContent = 'ما قدرنا نفتح هالصورة. جرّب JPG أو PNG.'; } }

/* ---------- offers ---------- */
function dealBox(i) {
  const s = store(), d = i == null ? null : s.deals[i], opts = goodsOf(s).flatMap(g => sizes(s, g).filter(n => cost(s, `${g.id}:${n}`)).map(n => [`${g.id}:${n}`, `${g.ar}، ${byKilo(g) && n === 1000 ? 'الكيلو' : size(g.measure, n)}`]));
  if (!opts.length) { toast('سعّر المنتجات أول.'); return; }
  open(`<form id="deal" data-i="${i ?? ''}"><h2>${d ? 'عدّل العرض' : 'عرض جديد'}</h2><label class="f">المنتج<input name="what" list="priced" required autocomplete="off" placeholder="اكتب اسمه" value="${esc(opts.find(o => o[0] === d?.key)?.[1])}"></label><datalist id="priced">${opts.map(o => `<option value="${esc(o[1])}">`).join('')}</datalist>
  <p id="was" class="say"></p><label class="f">سعر العرض<input name="price" inputmode="decimal" required autocomplete="off" value="${d ? dinars(d.price) : ''}"></label>
  <div class="two"><label class="f">من<input type="date" name="from" required value="${d?.from || day()}"></label><label class="f">لحد<input type="date" name="to" required value="${d?.to || day(6)}"></label></div>
  <p class="bad" id="dealbad" role="alert"></p><div class="row"><button class="go">احفظ العرض</button>${d ? '' : '<button class="soft" value="more">احفظ وضيف غيره</button>'}<button type="button" class="quiet" data-do="close">إلغاء</button></div></form>`);
  box.opts = new Map(opts.map(o => [o[1], o[0]])); was();
}
function was() { const f = $('#deal'), key = box.opts.get(f.elements.what.value.trim()), full = key && cost(store(), key), p = price(f.elements.price.value); $('#was').textContent = full ? `سعره العادي ${dinars(full)} دينار.${p && p < full ? ` الخصم ${Math.round((1 - p / full) * 100)}%.` : ''}` : 'بتظهر المنتجات المسعّرة بس.'; return [key, full, p]; }
function saveDeal(f, more) {
  const s = store(), [key, full, p] = was(), bad = t => { $('#dealbad').textContent = t; }, from = f.elements.from.value, to = f.elements.to.value;
  if (!key) return bad('اختار منتج من القائمة.'); if (!p) return bad('اكتب السعر بالدينار، مثل 0.45.'); if (p >= full) return bad(`سعر العرض لازم يكون أقل من ${dinars(full)}.`); if (from > to) return bad('تاريخ النهاية قبل البداية.');
  const [id] = split(key), g = goodsOf(s).find(x => x.id === id), d = { key, price: p, from, to }, i = f.dataset.i;
  if (i !== '') s.deals[+i] = d; else { s.deals = s.deals.filter(x => x.key !== key || x.to < from || x.from > to); s.deals.push(d); }
  if (byKilo(g)) s.updated = day(); changed(); draw(); if (more) { dealBox(); $('#deal').elements.what.focus(); toast('انحفظ.'); } else close();
}

/* ---------- bringing in a list ---------- */
let lines = [];
function importBox() {
  open(`<div class="in"><h2>جيب الأسعار مرة وحدة</h2><label class="drop" id="sheet"><input type="file" accept=".xlsx,.csv,.txt"><b>اختار ملف Excel أو CSV</b><span class="say">بيكفي يكون فيه عمود اسم وعمود سعر. إذا في عمود عرض بناخذه كمان.</span></label>
  <label class="f">أو الصق القائمة هون<small>كل منتج بسطر، مثل: بندورة كيلو 0.59</small><textarea id="paste" placeholder="بندورة كيلو 0.59&#10;معكرونة 500غ 60 قرش&#10;أرز بسمتي 5 كغ 6.95"></textarea></label>
  <p class="bad" id="inbad" role="alert"></p><div class="row"><button type="button" class="go" data-do="read">اقرأ القائمة</button><button type="button" class="quiet" data-do="close">إلغاء</button></div></div>`);
}
async function sheet(file) {
  if (!file) return; const bad = t => { $('#inbad').textContent = t; };
  if (file.size > 15e6) return bad('الملف كبير كثير. خلّي فيه الأسماء والأسعار بس.');
  try { const b = await file.arrayBuffer(), u = new Uint8Array(b); if (u[0] === 0xD0 && u[1] === 0xCF) return bad('هذا ملف Excel قديم (xls). افتحه واحفظه بصيغة xlsx.'); review(table(u[0] === 0x50 && u[1] === 0x4B ? await xlsx(b) : csv(decode(u)))); }
  catch { bad('ما قدرنا نقرأ الملف. احفظه بصيغة xlsx أو csv، أو انسخ الأعمدة والصقها هون.'); }
}
// Excel in Arabic still saves plain CSV in the old Windows letters.
const decode = u => { try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { return new TextDecoder('windows-1256').decode(u); } };
function paste(t) { const all = t.split(/\r?\n/).filter(x => x.trim()); review(all.length && all.filter(x => x.includes('\t')).length > all.length / 2 ? table(all.map(x => x.split('\t'))) : all.map(x => line(x))); }
function review(list) {
  const s = store(), all = new Map(goodsOf(s).map(g => [g.id, g])), mine = finder([...all.values()], D.same); list = list.filter(l => l.words.length && l.fils);
  if (!list.length) { $('#inbad').textContent = 'ما لقينا أسماء وأسعار. كل سطر بده اسم ورقم.'; return; }
  lines = list.slice(0, 3000).map(l => { const sure = all.get(learned[l.words.join(' ')]), m = mine(l.words, l.size?.measure), g = sure || m[0]?.g, top = sure ? 1 : m[0]?.score || 0; return fit({ ...l, g: top > .5 ? g : null, look: !sure && (top < .9 || (m[1]?.score || 0) > top - .025) }); });
  const k = scale(lines.filter(l => l.g).map(l => [l.fils, guess(l.g, l.n)])); if (k !== 1) lines.forEach(l => { l.fils = Math.round(l.fils * k); if (l.deal) l.deal = Math.round(l.deal * k); });
  lines.forEach(mark);
  open(`<div class="in"><h2>راجعها قبل ما تنحسب</h2><p id="sum" class="say"></p>${k !== 1 ? `<p>الأسعار كانت مكتوبة ${k === .01 ? 'بالقرش' : 'بالفلس'}، فحوّلناها للدينار.</p>` : ''}<datalist id="all">${[...all.values()].map(g => `<option value="${esc(g.ar)}">`).join('')}</datalist><div class="lines">${lines.map((l, i) => [l, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([l, i]) => lineRow(l, i)).join('')}</div>
  <div class="row"><button type="button" class="go" data-do="take">حط الأسعار</button><button type="button" class="quiet" data-do="import">رجوع</button></div></div>`, true); sum();
}
/** The size this price is for. Loose food is turned into the price of its largest pack. */
function fit(l) {
  const g = l.g; if (!g) return l; const same = l.size && l.size.measure === g.measure;
  if (byKilo(g)) { l.n = whole(g); l.per = same ? l.size.n : l.n; }
  else { l.n = same && l.size.n <= 1e5 ? l.size.n : (g.packs.find(p => p[0] >= 900) || g.packs.at(-1))[0]; if (!same && g.packs.length > 1) l.look = true; l.per = l.n; }
  return l;
}
function mark(l) { l.on = !!l.g; if (l.g && odd(l.g, l.per, l.fils)) l.look = true; if (l.look && l.g && odd(l.g, l.per, l.fils)) l.on = false; }
const rank = l => !l.g ? 1 : l.look ? 0 : 2;
const lineRow = (l, i) => `<div class="ln ${!l.g ? 'lost' : l.look ? 'look' : ''}" data-l="${i}"><input type="checkbox" aria-label="خذ هالسطر"${l.on ? ' checked' : ''}${l.g ? '' : ' disabled'}>${l.g ? `<img src="${pic(l.g)}" alt="">` : '<span></span>'}<span class="raw">${esc(l.raw)}</span><input class="pick" list="all" value="${esc(l.g?.ar)}" placeholder="أي منتج هذا؟" aria-label="المنتج">
  ${l.g ? `<span class="sz"><select aria-label="الحجم">${[...new Set([...(byKilo(l.g) ? [1000, 500, 250, 100] : l.g.packs.map(p => p[0])), l.per])].sort((a, b) => a - b).map(n => `<option value="${n}"${n === l.per ? ' selected' : ''}>${size(l.g.measure, n)}</option>`).join('')}</select></span>` : '<span class="sz"></span>'}<input class="cost" inputmode="decimal" value="${dinars(l.fils)}" aria-label="السعر"></div>`;
function sum() { const n = lines.filter(l => l.on && l.g).length, look = lines.filter(l => l.g && l.look).length, lost = lines.filter(l => !l.g).length; $('#sum').textContent = `الجاهز: ${n} من ${lines.length}.${look ? ` بده نظرة منك (الأصفر): ${look}.` : ''}${lost ? ` ما عرفناه: ${lost}، اكتب اسم المنتج أو اتركه.` : ''}`; $('[data-do=take]').disabled = !n; $('[data-do=take]').textContent = `حط الأسعار (${n})`; }
function take() {
  const s = store(); let n = 0, off = 0;
  lines.filter(l => l.on && l.g).forEach(l => {
    const per = f => byKilo(l.g) ? Math.round(f * l.n / l.per) : f, full = per(l.fils); put(s, l.g, byKilo(l.g) ? l.n : l.per, full); n++; if (l.taught) learned[l.words.join(' ')] = l.g.id;
    if (l.deal && l.deal < l.fils) { const key = `${l.g.id}:${byKilo(l.g) ? l.n : l.per}`; s.deals = s.deals.filter(d => d.key !== key); s.deals.push({ key, price: per(l.deal), from: day(), to: day(6) }); off++; }
  });
  keep.set('sm-learned', JSON.stringify(learned)); close(); changed(); draw(); toast(`انحطت الأسعار (${n})${off ? ` والعروض لمدة أسبوع (${off})` : ''}.`);
}
function template() {
  const s = store(), cell = x => `"${String(x).replace(/"/g, '""')}"`, out = [['اسم المنتج', 'الحجم', 'السعر', 'سعر العرض']].concat(goodsOf(s).flatMap(g => sizes(s, g).map(n => [g.ar, size(g.measure, n), cost(s, `${g.id}:${n}`) ? dinars(cost(s, `${g.id}:${n}`)) : '', ''])));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + out.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `اسعار-${s.name}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- small boxes ---------- */
function ask(title, say, yes, act, risky = false) { open(`<div class="in"><h2>${esc(title)}</h2><p>${esc(say)}</p><div class="row"><button type="button" class="${risky ? 'soft risk' : 'go'}" id="yes">${esc(yes)}</button><button type="button" class="quiet" data-do="close">إلغاء</button></div></div>`); $('#yes').onclick = () => { close(); act(); }; }
function clash(now) { open(`<div class="in"><h2>في نسخة أحدث منشورة</h2><p>انتشرت تغييرات من جهاز ثاني بعد ما فتحت الصفحة. إذا نشرت هلأ بتروح تغييرات الجهاز الثاني.</p><div class="row"><button type="button" class="go" id="theirs">خذ النسخة المنشورة</button><button type="button" class="soft risk" id="mine">انشر نسختي</button></div></div>`); $('#theirs').onclick = () => { close(); load(now); draw(); }; $('#mine').onclick = () => { close(); publish(true); }; }
function askKey(bad = '') {
  const url = `https://github.com/settings/personal-access-tokens/new?name=SmartMeal&description=${encodeURIComponent('لوحة تحكم شو نطبخ')}&target_name=${REPO.split('/')[0]}&expires_in=366&contents=write`;
  open(`<form id="key"><h2>مفتاح النشر، مرة وحدة بس</h2><p class="bad" role="alert">${esc(bad)}</p><ol><li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">افتح صفحة المفتاح على GitHub</a> وسجّل دخولك. معظمها معبّى.</li><li>عند <b dir="ltr">Repository access</b> اختار <b dir="ltr">Only select repositories</b> وبعدها <b dir="ltr">smartmeal-app</b>.</li><li>تأكد إن <b dir="ltr">Contents</b> عليها <b dir="ltr">Read and write</b>.</li><li>اكبس <b dir="ltr">Generate token</b>، وانسخه والصقه هون.</li></ol>
  <label class="f">المفتاح<input name="k" type="password" required autocomplete="off" dir="ltr" placeholder="github_pat_..."></label><label class="tick"><input type="checkbox" name="keep">احفظه على هالجهاز. لا تختارها إذا الجهاز مش إلك.</label>
  <p class="say">المفتاح بيضل بمتصفحك، وبينبعث لـGitHub بس. لا تبعثه لحدا.</p><div class="row"><button class="go">احفظ وانشر</button><button type="button" class="quiet" data-do="close">إلغاء</button></div></form>`);
}
function ownBox() { open(`<form id="own"><h2>منتج مش موجود</h2><label class="f">اسمه<input name="name" required maxlength="60" value="${esc(at.text)}"></label><label class="f">القسم<select name="aisle">${D.aisles.map(a => `<option value="${a.id}"${a.id === at.aisle ? ' selected' : ''}>${a.name}</option>`).join('')}</select></label>
  <div class="two"><label class="f">الحجم<input name="n" inputmode="decimal" required value="1"></label><label class="f">الوحدة<select name="u"><option value="EACH:1">حبة</option><option value="GRAM:1000">كغ</option><option value="GRAM:1">غرام</option><option value="ML:1000">لتر</option><option value="ML:1">مل</option></select></label></div><label class="f">السعر بالدينار<input name="price" inputmode="decimal" required></label><p class="say">بيظهر بالمتجر بصورة قسمه.</p><p class="bad" id="ownbad" role="alert"></p><div class="row"><button class="go">ضيفه</button><button type="button" class="quiet" data-do="close">إلغاء</button></div></form>`); }
function sizeBox(g) { const unit = { GRAM: ['غرام', 1], ML: ['مل', 1], EACH: ['حبة', 1] }[g.measure][0]; open(`<form id="size" data-id="${esc(g.id)}"><h2>حجم ثاني من ${esc(g.ar)}</h2><label class="f">الحجم (${unit})<small>${g.measure === 'EACH' ? 'مثل 12' : 'الكيلو أو اللتر بتكتبه 1000'}</small><input name="n" inputmode="numeric" required></label><label class="f">السعر بالدينار<input name="price" inputmode="decimal" required></label><p class="bad" id="sizebad" role="alert"></p><div class="row"><button class="go">ضيفه</button><button type="button" class="quiet" data-do="close">إلغاء</button></div></form>`); }

/* ---------- what each press does ---------- */
const acts = {
  close, import: importBox, template, take, own: ownBox, read: () => paste($('#paste').value),
  size: b => sizeBox(good.get(b.closest('[data-good]').dataset.good)), deal: b => dealBox(b.dataset.i == null ? null : +b.dataset.i), ad: b => adBox(b.dataset.i == null ? null : +b.dataset.i),
  undeal: b => { store().deals.splice(+b.dataset.i, 1); changed(); draw(); }, unad: b => ask('تحذف الإعلان؟', doc.ads[+b.dataset.i].title || 'إعلان بصورة', 'احذفه', () => { doc.ads.splice(+b.dataset.i, 1); changed(); draw(); }, true),
  upad: b => { const i = +b.dataset.i; [doc.ads[i - 1], doc.ads[i]] = [doc.ads[i], doc.ads[i - 1]]; changed(); draw(); }, nopic: () => { ad.image = ''; see(); }, unlead: b => { ad.go.ids = ad.go.ids.filter(x => x !== b.dataset.id); lead(); see(); },
  unown: b => { const s = store(), id = b.closest('[data-good]').dataset.good; s.goods = s.goods.filter(g => g.id !== id); s.deals = s.deals.filter(d => split(d.key)[0] !== id); changed(); draw(); },
  delstore: () => { const s = store(); ask(`تحذف ${s.name}؟`, 'بتنحذف أسعاره وعروضه كلها. بتختفي من التطبيق بعد النشر.', 'احذفه', () => { doc.stores = doc.stores.filter(x => x !== s); doc.ads = doc.ads.filter(a => a.store !== s.id); changed(); draw(); }, true); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.place) { at = { place: b.dataset.place, tab: 'prices', aisle: '', text: '' }; draw(); } else if (b.dataset.tab) { at.tab = b.dataset.tab; draw(); } else if ('aisle' in b.dataset) { at.aisle = b.dataset.aisle; $$('[data-aisle]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#goods').innerHTML = rows(store()); }
  else if (b.dataset.do) acts[b.dataset.do]?.(b); else if (b.id === 'publish') publish(); else if (b.id === 'undo') ask('تلغي التغييرات؟', 'بترجع اللوحة لآخر نسخة منشورة، وكل شي ما انتشر بيروح.', 'ألغيها', () => { doc = tidy(JSON.parse(live)); images = {}; changed(); draw(); }, true);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { at.text = t.value; $('#goods').innerHTML = rows(store()); }
  else if (t.dataset.key) { const s = store(), [id, n] = split(t.dataset.key), g = goodsOf(s).find(x => x.id === id), raw = t.value.trim(), f = price(raw), p = t.parentNode; t.classList.toggle('no', !!raw && !f); if (raw && !f || !raw && g.own) return; put(s, g, n, f); p.classList.toggle('set', !!f); p.classList.toggle('odd', !!f && odd(g, n, f)); p.title = f && odd(g, n, f) ? `متأكد؟ العادة حوالي ${dinars(guess(g, n))}` : ''; changed(); count(); }
  else if (t.closest('#deal')) { $('#dealbad').textContent = ''; was(); }
  else if (t.id === 'leadpick') { const g = D.goods.find(x => x.ar === t.value); if (g) { ad.go.ids = [...new Set([...(ad.go.ids || []), g.id])].slice(0, 12); lead(); see(); $('#leadpick').focus(); } }
  else if (t.closest('#ad') && t.type !== 'file') { if (t.name === 'kind') { ad.go = { kind: t.value, ...(t.value === 'recipe' ? { id: D.recipes[0].id } : {}) }; lead(); } readAd(t.form); see(); }
  else if (t.closest('.ln')) {
    const r = t.closest('.ln'), i = +r.dataset.l, l = lines[i];
    if (t.type === 'checkbox') l.on = t.checked;
    else if (t.classList.contains('pick')) { const g = goodsOf(store()).find(x => x.ar === t.value); if (!g || g === l.g) return; l.g = g; l.taught = true; l.look = false; fit(l); l.look = false; l.on = true; r.outerHTML = lineRow(l, i); }
    else if (t.tagName === 'SELECT') { l.per = +t.value; if (!byKilo(l.g)) l.n = l.per; l.on = true; l.look = false; r.classList.remove('look'); $('input[type=checkbox]', r).checked = true; }
    else { const f = price(t.value); t.classList.toggle('no', !f); if (f) { l.fils = f; l.look = false; r.classList.remove('look'); if (l.g) { l.on = true; $('input[type=checkbox]', r).checked = true; } } else { l.on = false; $('input[type=checkbox]', r).checked = false; } }
    sum();
  }
});
document.addEventListener('change', e => { if (e.target.type !== 'file') return; const f = e.target.files[0]; e.target.value = ''; if (e.target.closest('#sheet')) sheet(f); else if (e.target.closest('#adpic')) adPhoto(f); });
for (const k of ['dragover', 'dragleave', 'drop']) document.addEventListener(k, e => { const d = e.target.closest?.('.drop'); if (k !== 'dragleave') e.preventDefault(); $$('.drop').forEach(x => x.classList.toggle('over', x === d && k === 'dragover')); if (k === 'drop' && d) { const f = e.dataTransfer.files[0]; if (d.id === 'sheet') sheet(f); else adPhoto(f); } });
// Enter goes to the next price, so a whole aisle is typed without touching the mouse.
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.key) { e.preventDefault(); const all = $$('#goods input'), next = all[all.indexOf(e.target) + (e.shiftKey ? -1 : 1)]; next?.focus(); next?.select(); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, v = n => f.elements[n]?.value.trim() ?? '', s = store();
  if (f.id === 'newstore') { const from = doc.stores.find(x => x.id === v('from')), n = { id: 's-' + uid(), name: v('name'), nameEn: '', area: v('area'), phone: v('phone'), updated: day(), prices: from ? clone(from.prices) : {}, deals: [], goods: from ? clone(from.goods) : [] }; doc.stores.push(n); at = { place: n.id, tab: 'prices', aisle: '', text: '' }; changed(); draw(); }
  else if (f.id === 'info') { for (const k of ['name', 'nameEn', 'area', 'phone']) s[k] = v(k); if (f.elements.first.checked) doc.stores = [s, ...doc.stores.filter(x => x !== s)]; changed(); draw(); toast('انحفظ.'); }
  else if (f.id === 'deal') saveDeal(f, e.submitter?.value === 'more');
  else if (f.id === 'ad') {
    readAd(f); const bad = t => { $('#adbad').textContent = t; }, g = ad.go; if (g.kind === 'whatsapp') g.phone = world(g.phone);
    if (!ad.title && !ad.image) return bad('حط عنوان أو صورة.'); if (ad.from && ad.to && ad.from > ad.to) return bad('تاريخ النهاية قبل البداية.'); if (g.kind === 'goods' && !g.ids?.length) return bad('اختار منتج واحد على الأقل.'); if (g.kind === 'link' && !/^https:\/\/[^\s]+\.[^\s]+$/.test(g.url)) return bad('الرابط لازم يبدأ بـ https://'); if (g.kind === 'whatsapp' && !/^\d{9,15}$/.test(g.phone)) return bad('رقم الواتساب مش كامل.');
    const { i, ...out } = ad; if (i < 0) doc.ads.unshift(out); else doc.ads[i] = out; close(); changed(); draw();
  }
  else if (f.id === 'key') { const k = v('k'); try { sessionStorage.setItem('sm-key', k); } catch { /* kept below when asked */ } keep.set('sm-key', f.elements.keep.checked ? k : null); close(); publish(); }
  else if (f.id === 'own') { const [m, k] = v('u').split(':'), n = Math.round(parseFloat(plain(v('n'))) * k), p = price(v('price')); if (!(n >= 1 && n <= 1e5)) { $('#ownbad').textContent = 'الحجم مش مزبوط.'; return; } if (!p) { $('#ownbad').textContent = 'اكتب السعر بالدينار، مثل 0.45.'; return; } const id = 'x-' + uid(); s.goods.push({ id, name: v('name'), measure: m, aisle: v('aisle'), packs: [{ key: `${id}:${n}`, size: n, price: p }] }); s.updated = day(); close(); changed(); draw(); toast('انضاف.'); }
  else if (f.id === 'size') { const g = good.get(f.dataset.id), n = Math.round(parseFloat(plain(v('n')))), p = price(v('price')); if (!(n >= 1 && n <= 1e5) || !p) { $('#sizebad').textContent = 'تأكد من الحجم والسعر.'; return; } put(s, g, n, p); close(); changed(); const r = $(`[data-good="${g.id}"]`); if (r) r.outerHTML = row(s, g); count(); }
});
addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });

/* ---------- start ---------- */
function load([d, h]) { doc = tidy(d); sha = h; live = text(); images = {}; keep.set('sm-draft', null); }
try {
  D = await (await fetch('goods.json')).json(); find = finder(D.goods, D.same); good = new Map(D.goods.map(g => [g.id, g]));
  load_: { const draft = JSON.parse(keep.get('sm-draft') || 'null'); let now; try { now = await latest(); } catch { now = null; }
    if (now) load(now); else toast('ما وصلنا لآخر نسخة منشورة. تأكد من الإنترنت قبل النشر.');
    // Work that was not published comes back, and still knows which version it started from.
    if (draft) { doc = tidy(draft.doc); images = draft.images || {}; if (draft.sha !== undefined) sha = draft.sha; changed(); } }
  at.place = doc.stores[0]?.id || 'new'; draw();
} catch { $('#main').innerHTML = '<p class="bad">ما فتحت اللوحة. حدّث الصفحة.</p>'; }
