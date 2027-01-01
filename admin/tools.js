// Reading prices out of whatever a shop has: a typed number, a pasted list, a CSV or an Excel sheet. No page code here, so it is tested on its own.

const DIGITS = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9, '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9 };
export const latin = s => String(s ?? '').replace(/[٠-٩۰-۹]/g, d => DIGITS[d]).replace(/٫/g, '.').replace(/(\d),(\d{1,3})(?!\d)/g, '$1.$2');
export const plain = s => latin(s).toLowerCase().replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و').replace(/ظ/g, 'ض');

/** Dinars as typed, to whole fils. Null when it is not a price. */
export function price(raw) {
  const t = latin(raw).trim().replace(/\s*(د\.?أ?|دينار|jd|jod)\.?$/i, '');
  if (!/^(\d{1,4}(\.\d{0,3})?|\.\d{1,3})$/.test(t)) return null;
  const n = Math.round(parseFloat(t) * 1000); return n >= 5 && n <= 1e6 ? n : null;
}
export const dinars = f => { const s = (f / 1000).toFixed(3); return s.endsWith('000') ? s.slice(0, -4) : s.endsWith('0') ? s.slice(0, -1) : s; };
export function size(measure, n) {
  if (measure === 'EACH') return n === 1 ? 'حبة' : n === 2 ? 'حبتين' : n <= 10 ? `${n} حبات` : `${n} حبة`;
  const big = measure === 'GRAM' ? 'كغ' : 'لتر', low = measure === 'GRAM' ? 'غ' : 'مل';
  return n >= 1000 ? `${+(n / 1000).toFixed(3)} ${big}` : `${n} ${low}`;
}
/** Loose food has one real price, its largest pack. The smaller ones follow it, rounded up so a small bag is never the better deal. */
export const share = (full, whole, part) => part === whole ? full : Math.ceil(full * part / whole / 10) * 10;

const UNITS = [['GRAM', 1000, 'كيلوغرام|كيلوجرام|كيلو غرام|كغم|كجم|كيلو|كغ|كج|ك|kgs|kg|kilo'], ['GRAM', 1, 'غرام|جرام|غم|جم|غ|ج|grams|gram|gms|gm|gr|g'], ['ML', 1000, 'لترات|لتر|ليتر|liters|liter|litre|ltr|lt|l'], ['ML', 1, 'مللي|ملل|ملي|مل|cc|ml'], ['EACH', 1, 'حبات|حبه|حبة|قطع|قطعه|بيضه|pieces|pcs|pc']];
const END = '(?![\\p{L}\\d])', NUM = '(\\d+(?:\\.\\d+)?|\\.\\d+)';
const SIZES = UNITS.map(([m, k, names]) => [m, k, new RegExp(`(?:(\\d+)\\s*[x×*]\\s*)?${NUM}\\s*(?:${names})${END}`, 'iu')]);

/** "معكرونة 500غ 0.60" gives the words, the size and the price, each on its own. */
export function line(raw, only) {
  let t = plain(raw).replace(/[|•▪️\t]+/g, ' ').replace(/[–—]/g, '-'), found = null;
  const words = [['نص كيلو', 500], ['نصف كيلو', 500], ['ربع كيلو', 250]];
  for (const [w, n] of words) if (t.includes(w)) { found = { measure: 'GRAM', n }; t = t.replace(w, ' '); }
  if (!found) for (const [m, k, re] of SIZES) { const x = t.match(re); if (x) { found = { measure: m, n: Math.round((+x[1] || 1) * x[2] * k) }; t = t.replace(x[0], ' '); break; } }
  if (!found) { const x = t.match(new RegExp(`(^|[\\s/(])(?:ال)?(?:كيلو|كغم|كغ|kg)${END}`, 'iu')); if (x) { found = { measure: 'GRAM', n: 1000 }; t = t.replace(x[0], ' '); } }
  let fils = null;
  if (!only) {
    const named = t.match(new RegExp(`${NUM}\\s*(دنانير|دينار|د\\.ا|د\\.|د|jod|jd|قروش|قرش|فلس)${END}`, 'iu')), all = [...t.matchAll(new RegExp(`(?<![\\d.\\p{L}])${NUM}(?![\\d\\p{L}])`, 'gu'))];
    const x = named || all.at(-1);
    if (x) { const unit = named?.[2] || ''; fils = Math.round(x[1] * (/قر/.test(unit) ? 10 : /فلس/.test(unit) ? 1 : 1000)); t = t.replace(x[0], ' '); }
  }
  const name = t.replace(/[^\p{L}\d]+/gu, ' ').split(' ').filter(w => w && !/^\d+$/.test(w)).map(bare);
  return { raw: String(raw).trim(), words: name.filter(w => w.length > 1), size: found, fils: fils >= 5 && fils <= 1e6 ? fils : null };
}
const bare = w => w.length > 4 && w.startsWith('ال') ? w.slice(2) : w;
const grams = w => { const s = ` ${w} `, out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; };
function alike(a, b) {
  if (a === b) return 1;
  if (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 2) return .9;
  const x = grams(a), y = grams(b); let n = 0; x.forEach(g => { if (y.has(g)) n++; });
  const d = 2 * n / (x.size + y.size); return d >= .6 ? d * .9 : 0;
}

/** What shop lists call things, beyond the words shoppers search with. */
const ALSO = { rice: 'رز,ارز بسمتي,رز بسمتي,ارز', oil: 'زيت دوار شمس,زيت ذره,زيت قلي,زيت عباد شمس,زيت', redlentil: 'عدس مجروش', lentil: 'عدس', bread: 'خبز,خبز كماج,خبز ابيض', yogurt: 'لبن,لبن رايب', whitecheese: 'جبنه,جبنه نابلسيه بيضاء', akkawi: 'جبنه نابلسيه,جبنه عكاوي', tuna: 'تونا', tomato: 'بندوره', breast: 'صدر دجاج,صدور دجاج,فيليه دجاج', chicken: 'دجاج مقطع,افخاذ دجاج,دجاج', wholechicken: 'دجاج طازج,دجاج كامل,دجاجه,دجاج مبرد', beef: 'لحمه مفرومه', veal: 'لحم عجل,لحم بقر,لحمه', lamb: 'لحم خروف,لحم غنم', tissue: 'محارم وجه,فاين,مناديل', oats: 'كويكر', coffee: 'قهوه,بن', instantcoffee: 'نسكافيه', fries: 'بطاطا مجمده,بطاطا مقليه', peas: 'بازيلا', okra: 'باميه', molokhia: 'ملوخيه', spinach: 'سبانخ', paste: 'رب بندوره,صلصه طماطم', vinegar: 'خل', cheddar: 'جبنه شيدر', mozzarella: 'موزاريلا', milkpowder: 'حليب نيدو,حليب مجفف', chickpea: 'حمص', fava: 'فول', water: 'مياه,ماء,مي', olives: 'زيتون', toiletpaper: 'ورق حمام', garbagebags: 'اكياس زباله', ghee: 'سمنه', vermicelli: 'شعيريه', bulgur: 'برغل', spices: 'بهارات', pepper: 'فلفل اسود', corn: 'ذره', dates: 'تمر', honey: 'عسل', fishfillet: 'سمك فيليه' };

/** Knows every product by its names and by the other words people use for it. */
export function finder(goods, same) {
  const names = goods.map(g => {
    const own = [g.ar, g.en || ''].map(s => plain(s).replace(/[^\p{L}\d]+/gu, ' ').trim()).filter(Boolean).concat((ALSO[g.id] || '').split(',').filter(Boolean).map(plain)), all = new Set(own);
    for (const s of own) for (const group of same) for (const w of group) if (` ${s} `.includes(` ${w} `)) group.forEach(o => all.add(` ${s} `.replace(` ${w} `, ` ${o} `).trim()));
    return { g, all: [...all].map(s => [own.includes(s) ? 0 : .03, s.split(' ').map(bare).filter(w => w.length > 1)]).filter(x => x[1].length) };
  });
  /** Best first. 1 means every word of the product's name is in the line. */
  return (words, measure) => names.map(({ g, all }) => {
    let best = 0;
    for (const [less, name] of all) {
      let sum = 0, len = 0; const hit = new Set();
      name.forEach(w => { let b = 0, at = -1; words.forEach((q, i) => { const s = alike(w, q); if (s > b) { b = s; at = i; } }); if (at >= 0) hit.add(at); sum += b * w.length; len += w.length; });
      const s = sum / len - .04 * (words.length - hit.size) + (hit.has(0) ? .03 : -.05) + .02 * Math.min(name.length, 4) - less; if (s > best) best = s;
    }
    return { g, score: best - (measure && measure !== g.measure ? .25 : 0) };
  }).filter(x => x.score > .35).sort((a, b) => b.score - a.score || a.g.ar.length - b.g.ar.length).slice(0, 6);
}

const HEAD = { name: /اسم|صنف|منتج|ماده|بيان|وصف|name|item|product|desc/i, deal: /عرض|خصم|offer|promo|sale|deal/i, price: /سعر|بيع|price|jod|دينار/i, size: /حجم|وزن|عبوه|تعبئه|size|weight|pack|unit|وحده/i };
/** A table from a sheet, to lines. The heading row names the columns; without one they are guessed from what is in them. */
export function table(rows) {
  rows = rows.map(r => r.map(x => String(x ?? '').trim())).filter(r => r.some(Boolean)); if (!rows.length) return [];
  let at = {}, start = 0;
  for (let i = 0; i < Math.min(rows.length, 12) && !('name' in at && 'price' in at); i++) {
    const col = {}; rows[i].forEach((x, k) => { const t = plain(x); if (!t || /^[\d.]+$/.test(t)) return; for (const [n, re] of Object.entries(HEAD)) if (re.test(t)) { if (!(n in col)) col[n] = k; break; } });
    if ('name' in col && 'price' in col) { at = col; start = i + 1; }
  }
  if (!('name' in at)) {
    const wide = Math.max(...rows.map(r => r.length)), cols = [...Array(wide).keys()], of = k => rows.map(r => latin(r[k] || ''));
    const text = cols.map(k => of(k).filter(x => /\p{L}{2}/u.test(x)).reduce((s, x) => s + x.length, 0)), nums = cols.map(k => of(k).filter(x => /^\d{1,4}(\.\d{1,3})?$/.test(x)).length + of(k).filter(x => /\.\d/.test(x)).length * .5);
    const name = text.indexOf(Math.max(...text)); nums[name] = -1; const p = nums.indexOf(Math.max(...nums));
    if (p < 0 || nums[p] <= 0) return rows.map(r => line(r.join(' ')));
    at = { name, price: p };
  }
  const num = x => { const t = latin(x).match(/\d+(\.\d+)?|\.\d+/); return t ? Math.round(t[0] * 1000) : null; };
  return rows.slice(start).map(r => { const l = line(`${r[at.name] || ''} ${'size' in at ? r[at.size] || '' : ''}`, true); return { ...l, fils: num(r[at.price] || ''), deal: 'deal' in at ? num(r[at.deal] || '') : null }; }).filter(l => l.words.length);
}
/** Prices written in piastres or fils stand out against what things usually cost. Gives what to multiply by. */
export function scale(pairs) {
  const r = pairs.filter(([a, b]) => a > 0 && b > 0).map(([a, b]) => a / b).sort((a, b) => a - b); if (!r.length) return 1;
  const m = r[r.length >> 1]; return m > 300 ? .001 : m > 30 ? .01 : 1;
}

export function csv(text) {
  const t = text.replace(/^\uFEFF/, ''), head = t.slice(0, 2000), sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = [[]]; let x = '', q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { x += '"'; i++; } else q = false; } else x += ch; } else if (ch === '"' && !x) q = true; else if (ch === sep) { rows.at(-1).push(x); x = ''; } else if (ch === '\n') { rows.at(-1).push(x.replace(/\r$/, '')); x = ''; rows.push([]); } else x += ch; }
  rows.at(-1).push(x.replace(/\r$/, '')); return rows;
}

/** The first sheet of an .xlsx file. The browser unzips and reads the XML itself, so no outside code touches the page. */
export async function xlsx(buffer) {
  const d = new DataView(buffer), b = new Uint8Array(buffer), names = new Map(); let end = b.length - 22;
  while (end >= 0 && d.getUint32(end, true) !== 0x06054b50) end--; if (end < 0) throw Error('zip');
  let p = d.getUint32(end + 16, true);
  for (let i = d.getUint16(end + 10, true); i-- && d.getUint32(p, true) === 0x02014b50;) { const n = d.getUint16(p + 28, true); names.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)), [d.getUint16(p + 10, true), d.getUint32(p + 20, true), d.getUint32(p + 42, true)]); p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true); }
  const read = async name => {
    const f = names.get(name); if (!f) return null; const [how, len, at] = f, from = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), part = b.subarray(from, from + len);
    const raw = how === 0 ? part : new Uint8Array(await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    if (raw.length > 6e7) throw Error('big'); return new DOMParser().parseFromString(new TextDecoder().decode(raw), 'application/xml');
  };
  const all = (x, t) => [...x.getElementsByTagNameNS('*', t)], first = [...names.keys()].filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, c) => a.localeCompare(c, 'en', { numeric: true }))[0];
  if (!first) throw Error('sheet');
  const words = await read('xl/sharedStrings.xml'), text = words ? all(words, 'si').map(s => all(s, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [];
  return all(await read(first), 'row').slice(0, 20000).map(r => { const out = []; let next = 0; for (const c of all(r, 'c')) { const ref = (c.getAttribute('r') || '').match(/^[A-Z]+/)?.[0], k = ref ? [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : next; if (k > 200) continue; next = k + 1; const v = all(c, 'v')[0]?.textContent ?? '', t = c.getAttribute('t'); out[k] = t === 's' ? text[+v] ?? '' : t === 'inlineStr' ? all(c, 't').map(x => x.textContent).join('') : /^\d+\.\d{6,}$/.test(v) ? String(+(+v).toFixed(3)) : v; } return Array.from(out, x => x ?? ''); });
}
