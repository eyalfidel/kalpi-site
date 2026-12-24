/* איך הצביעה תל אביב-יפו. נתונים: data/data.js; כתובות ורחובות נטענים כשצריך (scripts/build_public_data.py) */
(() => {
'use strict';
const K = window.KALPI, $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (x) => Math.round(x).toLocaleString('en-US');
const pct = (x) => (x * 100).toFixed(1) + '%';
const signed = (x) => { const r = Math.round(x * 1000) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(1); };
const N = (t) => `<span class="n">${t}</span>`;
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

// ===== יחידות: עיר, רובעים, אזורים (או שכונות), מקומות קלפי, קלפיות =====
const zero = (n) => new Array(n).fill(0);
const addv = (list, n) => list.reduce((s, x) => { for (let i = 0; i < n; i++) s[i] += x.v[i]; return s; }, zero(n));
function total(places) {
  return { bzb: sum(places, (p) => p.bzb), voters: sum(places, (p) => p.voters), other: sum(places, (p) => p.other), kes: sum(places, (p) => p.kes), v: addv(places, K.lists.length) };
}
function before(prev) {
  return prev.length ? { bzb: sum(prev, (p) => p.bzb), voters: sum(prev, (p) => p.voters), kes: sum(prev, (p) => p.kes), v: addv(prev, K.lists25.length) } : null;
}
const areaUnit = (level, key) => (a) => {
  const ps = K.places.filter((p) => p[key] === a.id);
  const r = total(ps);
  return { level, id: a.id, name: a.name, rings: a.rings, by: a.by, places: ps, r, same: r, old: before(K.prev.filter((p) => p[key] === a.id)) };
};
const city = { level: 'city', id: 0, name: 'כל העיר', places: K.places, r: total(K.places), old: before(K.prev) };
city.same = city.r;
const units = {
  district: K.districts.map(areaUnit('district', 'dist')),
  area: K.areas.map(areaUnit('area', 'area')),
  // מקום קלפי שהתפצל: ההשוואה לכנסת 25 היא של כל החלקים יחד (same), לא של חלק אחד מול השלם
  place: K.places.map((p, i) => {
    const old = p.prev === null ? null : K.prev[p.prev];
    return { level: 'place', id: i, name: p.name, p, places: [p], r: p, old, same: old && old.n26 > 1 ? total(K.places.filter((x) => x.prev === p.prev)) : p };
  }),
  kalpi: K.places.flatMap((p, i) => p.kal.map(([k, bzb, voters, other, kes, v], j) => {
    const n = p.kal.length, a = 2 * Math.PI * j / n, d = n > 1 ? 0.00026 + n * 0.00004 : 0;
    return { level: 'kalpi', id: k, name: `קלפי ${k}`, p, pi: i, places: [p], r: { bzb, voters, other, kes, v }, old: null,
             lat: p.lat + d * Math.sin(a), lon: p.lon + d * Math.cos(a) / Math.cos(p.lat * Math.PI / 180) };
  })),
};
const LEVELS = [['district', 'רובעים'], ['area', K.areaKind], ['place', 'מקומות קלפי'], ['kalpi', 'קלפיות']];
const turnout = (r) => r && r.bzb ? r.voters / r.bzb : null;
const share = (r, idx) => r && r.kes ? sum(idx, (i) => r.v[i]) / r.kes : null;
const other = K.lists.length - 1;
function leader(r) {
  let b = 0;
  for (let i = 1; i < other; i++) if (r.v[i] > r.v[b]) b = i;
  if (!r.kes) return null;
  return K.lists.some((_, i) => i < other && i !== b && r.v[i] === r.v[b]) ? TIE : b;
}
const TIE = -1;
function leadText(r) {
  const l = leader(r), top = Math.max(...r.v.slice(0, other));
  return l === TIE ? `שוויון: ${K.lists.filter((_, i) => i < other && r.v[i] === top).map(esc).join(' ו')}, ${N(pct(top / r.kes))}` : `${esc(K.lists[l])} ${N(pct(top / r.kes))}`;
}
// ===== מחנות, לפי ההגדרה של איל. שאר הרשימות לא משויכות =====
const BLOC = 100;  // S.list מ-100 והלאה הוא מחנה
const BLOCS = [
  { key: 'c', name: 'קואליציה', lists: ['ישר!', 'ביחד', 'הדמוקרטים', 'ישראל ביתנו', 'יהדות התורה'] },
  { key: 'o', name: 'אופוזיציה', lists: ['הליכוד', 'ש"ס', 'עוצמה יהודית', 'הציונות הדתית'] },
  { key: 'a', name: 'מפלגות ערביות', lists: ['הרשימה המשותפת', 'רע"מ'] },
];
BLOCS.forEach((b) => { b.idx = b.lists.map((l) => K.lists.indexOf(l)); if (b.idx.includes(-1)) throw new Error('רשימה חסרה במחנה ' + b.name); });
const noBloc = K.lists.filter((_, i) => !BLOCS.some((b) => b.idx.includes(i)));
const listIdx = () => S.list >= BLOC ? BLOCS[S.list - BLOC].idx : [S.list];
const listName = () => S.list >= BLOC ? BLOCS[S.list - BLOC].name : K.lists[S.list];

// ===== סינון: טווח באחוזים לכל מדד. יחידה נשארת רק אם היא בתוך כל הטווחים =====
const FILTERS = [{ key: 't', name: 'אחוז ההצבעה', get: (r) => turnout(r) }, ...BLOCS.map((b) => ({ key: b.key, name: b.name, get: (r) => share(r, b.idx) }))];
const F = Object.fromEntries(FILTERS.map((f) => [f.key, [0, 100]]));
const isOn = (f) => F[f.key][0] > 0 || F[f.key][1] < 100;
const filtering = () => FILTERS.some(isOn);
const keep = (u) => !filtering() || (u.r.kes > 0 && FILTERS.every((f) => { const [a, b] = F[f.key], x = f.get(u.r) * 100; return !isOn(f) || (x >= a && x <= b); }));
const levelName = () => LEVELS.find((l) => l[0] === S.level)[1];
// בלי בחירה הלוח מציג את כל העיר, או את הסכום של מה שנשאר בסינון
function whole() {
  if (!filtering()) return city;
  const left = units[S.level].filter(keep), r = total(left.map((u) => u.r));
  return { level: 'city', filtered: true, id: 0, name: 'מה שנשאר בסינון', left: left.length, of: units[S.level].filter((u) => u.r.kes).length, places: [], r, same: r, old: null };
}
const areaName = Object.fromEntries(K.areas.map((a) => [a.id, a.name]));
const distName = Object.fromEntries(K.districts.map((d) => [d.id, d.name]));

// ===== מצב =====
const MODES = [['lead', 'מי הובילה'], ['turnout', 'כמה הצביעו'], ['list', 'רשימה או מחנה'], ['change', 'מה השתנה']];
const S = { mode: 'lead', level: 'area', list: 0, change: -1, sel: null };  // change: -1 = אחוז ההצבעה, אחרת אינדקס ב-pairs

// ===== צבעים. ארבע הרשימות שמובילות במקום קלפי כלשהו נבדקו יחד גם לעיוורי צבעים =====
const LEAD = { 'ישר!': '#00b894', 'הדמוקרטים': '#c2255c', 'הליכוד': '#1757ac', 'הרשימה המשותפת': '#f2a600' };
const GREY = '#8a999d', NONE = '#d5dcdd', MID = [240, 240, 238], BLUE = [23, 87, 172], RED = [190, 48, 40], TEAL = [8, 74, 90], PALE = [232, 241, 241];
const mix = (a, b, t) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`;
const listColor = (i) => LEAD[K.lists[i]] || GREY;
function value(u) {
  if (!u.r.kes) return null;  // גם אם היה כאן מקום קלפי רק בכנסת ה-25
  if (S.mode === 'lead') return leader(u.r);
  if (S.mode === 'turnout') return turnout(u.r);
  if (S.mode === 'list') return share(u.r, listIdx());
  if (!u.old) return null;
  if (S.change < 0) return turnout(u.same) - turnout(u.old);
  const p = K.pairs[S.change];
  return share(u.same, p.a) - share(u.old, p.b);
}
let scale = { mid: 0, max: 1 };
function setScale() {
  if (S.mode === 'lead') return;
  scale.mid = S.mode === 'turnout' ? turnout(city.r) : 0;
  const d = units[S.level].map(value).filter((v) => v !== null).map((v) => Math.abs(v - scale.mid)).sort((a, b) => a - b);
  scale.max = d[Math.floor((d.length - 1) * 0.95)] || 0.01;
}
function color(u) {
  const v = value(u);
  if (v === null) return NONE;
  if (S.mode === 'lead') return listColor(v);
  const t = Math.min(1, Math.abs(v - scale.mid) / scale.max);
  if (S.mode === 'list') return mix(PALE, TEAL, t);
  return mix(MID, v >= scale.mid ? BLUE : RED, t);
}
const changeName = () => S.change < 0 ? 'אחוז ההצבעה' : K.pairs[S.change].name;
function valueText(u) {
  const v = value(u);
  if (v === null) return u.r.kes ? 'אין השוואה לכנסת ה-25' : 'אין כאן מקום קלפי';
  if (S.mode === 'lead') return v === TIE ? leadText(u.r) : `${esc(K.lists[v])} מובילה, ${N(pct(share(u.r, [v])))}`;
  if (S.mode === 'turnout') return `${N(pct(v))} הצביעו`;
  if (S.mode === 'list') return `${esc(listName())}: ${N(pct(v))}`;
  return `${esc(changeName())}: ${N(signed(v))} נקודות`;
}

// ===== מפה: העיר כנייר לבן, רחובות מצוירים מקומית, והנתונים מעל =====
const map = L.map('map', { zoomControl: false, attributionControl: false, zoomSnap: 0.25, minZoom: 11, maxZoom: 18, zoomDelta: 0.75 });
L.control.zoom({ position: 'topleft', zoomInTitle: 'הגדלה', zoomOutTitle: 'הקטנה' }).addTo(map);
L.control.attribution({ position: 'bottomleft', prefix: false }).addAttribution('© OpenStreetMap contributors').addTo(map);
const pane = (name, z, events) => { const p = map.createPane(name); p.style.zIndex = z; if (!events) p.style.pointerEvents = 'none'; return p; };
pane('paper', 200); pane('roads', 250); const shapesPane = pane('shapes', 400, true); pane('lines', 410); pane('addr', 420); pane('labels', 450); pane('pin', 480);
const outline = L.polygon(K.outline, { pane: 'paper', stroke: false, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(map);
const fit = () => map.fitBounds(outline.getBounds(), { padding: [18, 18], animate: false });
fit();
map.setMaxBounds(outline.getBounds().pad(0.6));

const ROADS = { list: [], grid: new Map() }, CELL = 0.004;
const Roads = L.GridLayer.extend({
  createTile(c) {
    const t = document.createElement('canvas'), dpr = Math.min(window.devicePixelRatio || 1, 2), size = this.getTileSize().x;
    t.width = t.height = size * dpr;
    const g = t.getContext('2d'); g.scale(dpr, dpr); g.lineCap = g.lineJoin = 'round';
    const o = c.scaleBy(new L.Point(size, size)), z = c.z, pt = (la, lo) => map.project([la, lo], z).subtract(o);
    const nw = map.unproject(o.subtract([8, 8]), z), se = map.unproject(o.add([size + 8, size + 8]), z), seen = new Set(), by = [[], [], [], [], [], []];
    for (let y = Math.floor(se.lat / CELL); y <= Math.floor(nw.lat / CELL); y++)
      for (let x = Math.floor(nw.lng / CELL); x <= Math.floor(se.lng / CELL); x++)
        for (const i of ROADS.grid.get(y * 100000 + x) || []) if (!seen.has(i)) { seen.add(i); by[ROADS.list[i].cls].push(ROADS.list[i]); }
    const W = [0, 3.2, 2.4, 1.7, 0.9, 0.6], k = Math.pow(1.45, z - 14);
    for (const cls of [5, 4, 3, 2, 1]) {
      if (cls >= 4 && z < 13) continue;
      g.strokeStyle = cls <= 2 ? '#bccbce' : cls === 3 ? '#cbd6d8' : '#dbe3e4'; g.lineWidth = Math.max(0.5, W[cls] * k); g.beginPath();
      for (const r of by[cls]) r.pts.forEach(([la, lo], i) => { const p = pt(la, lo); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); });
      g.stroke();
    }
    if (z >= 16) {  // שמות רחובות, פעם אחת לכל שם באריח
      g.font = '600 12.5px Assistant, Arial'; g.fillStyle = '#5b7077'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
      const done = new Set();
      for (const r of [].concat(...by)) {
        if (!r.name || done.has(r.name)) continue;
        let best = null;
        for (let i = 1; i < r.pts.length; i++) {
          const a = pt(...r.pts[i - 1]), b = pt(...r.pts[i]), len = a.distanceTo(b), m = a.add(b).divideBy(2);
          if (m.x > 0 && m.y > 0 && m.x < size && m.y < size && (!best || len > best.len)) best = { len, a, b, m };
        }
        const w = g.measureText(r.name).width;
        if (!best || best.len < w * 0.8 || best.m.x < w / 2 || best.m.x > size - w / 2) continue;
        done.add(r.name);
        let ang = Math.atan2(best.b.y - best.a.y, best.b.x - best.a.x); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
        g.save(); g.translate(best.m.x, best.m.y); g.rotate(ang); g.strokeText(r.name, 0, 0); g.fillText(r.name, 0, 0); g.restore();
      }
    }
    return t;
  },
});
const loaded = {};
const load = (src) => loaded[src] || (loaded[src] = new Promise((ok, no) => {
  if (window.KALPI_INLINE) return ok();
  const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; no(new Error(src)); }; document.head.append(s);
}));
load('data/streets.js').then(() => {
  for (const [cls, name, d] of window.KALPI_MAP.roads) {
    const pts = []; let la = 0, lo = 0;
    for (let i = 0; i < d.length; i += 2) { la += d[i]; lo += d[i + 1]; pts.push([la / 1e5, lo / 1e5]); }
    const i = ROADS.list.push({ cls, name, pts }) - 1, keys = new Set();
    const las = pts.map((p) => p[0]), los = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...las) / CELL); y <= Math.floor(Math.max(...las) / CELL); y++)
      for (let x = Math.floor(Math.min(...los) / CELL); x <= Math.floor(Math.max(...los) / CELL); x++) keys.add(y * 100000 + x);
    keys.forEach((k) => { const a = ROADS.grid.get(k); a ? a.push(i) : ROADS.grid.set(k, [i]); });
  }
  new Roads({ pane: 'roads', updateWhenZooming: false, keepBuffer: 1 }).addTo(map);
}).catch(() => {});

const shapes = L.featureGroup().addTo(map), lines = L.layerGroup().addTo(map), labels = L.layerGroup().addTo(map), addrLayer = L.layerGroup().addTo(map), pinLayer = L.layerGroup().addTo(map);
const addrCanvas = L.canvas({ pane: 'addr', padding: 0.3 });
const byId = new Map();
const isArea = () => S.level === 'district' || S.level === 'area';
const zoomK = () => Math.max(0.75, Math.min(2.1, 1 + (map.getZoom() - 13) * 0.24));
const radius = (u) => (u.level === 'place' ? Math.max(3.5, Math.min(12, Math.sqrt(u.r.bzb) * 0.145)) : 4.2) * zoomK();
const isSel = (u) => S.sel && S.sel.level === u.level && S.sel.id === u.id;
function styleOf(u) {
  const on = isSel(u), c = color(u);
  if (!on && !keep(u)) return u.rings ? { color: '#c3cdcf', weight: 1, fillColor: '#fff', fillOpacity: 0 } : { radius: radius(u) * 0.45, color: '#fff', weight: 0.5, fillColor: '#b4c0c3', fillOpacity: 0.8 };
  if (u.rings) return { color: on ? '#10303C' : '#fff', weight: on ? 3 : 1.4, fillColor: c, fillOpacity: u.places.length ? 0.82 : 0.5 };
  return { radius: radius(u) * (on ? 1.25 : 1), color: on ? '#10303C' : '#fff', weight: on ? 3 : 1.5, fillColor: c, fillOpacity: 1 };
}
const tip = (u) => `<b>${esc(u.name)}</b>${u.level === 'kalpi' ? esc(u.p.name) + '<br>' : ''}${valueText(u)}`;
function draw() {
  setScale();
  shapes.clearLayers(); lines.clearLayers(); labels.clearLayers(); byId.clear();
  shapesPane.classList.toggle('fills', isArea());
  if (!isArea()) K.districts.forEach((d) => L.polyline(d.rings.map((r) => r), { pane: 'lines', color: '#6f878e', weight: 1.2, opacity: 0.75, interactive: false }).addTo(lines));
  const list = units[S.level].slice();
  if (!isArea()) list.sort((a, b) => b.r.bzb - a.r.bzb);
  for (const u of list) {
    const o = Object.assign({ pane: 'shapes' }, styleOf(u));
    const m = u.rings ? L.polygon(u.rings, o) : L.circleMarker(u.p && u.level === 'place' ? [u.p.lat, u.p.lon] : [u.lat, u.lon], o);
    m.bindTooltip(() => tip(u), { sticky: true, direction: 'top', opacity: 1 });
    m.on('click', (e) => { L.DomEvent.stopPropagation(e); select(u, { from: 'map' }); });
    m.on('mouseover', () => { if (!isSel(u)) m.setStyle({ color: '#10303C', weight: 2.4 }); if (u.rings) m.bringToFront(); });
    m.on('mouseout', () => m.setStyle(styleOf(u)));
    m.addTo(shapes); byId.set(u.id, m);
  }
  if (S.sel && byId.get(S.sel.id) && S.sel.level === S.level) byId.get(S.sel.id).bringToFront();
  if (S.level === 'district') units.district.forEach((u) => L.marker(byId.get(u.id).getBounds().getCenter(), { pane: 'labels', interactive: false, keyboard: false, icon: L.divIcon({ className: 'dlabel', html: `<span>${esc(u.name)}</span>`, iconSize: [0, 0] }) }).addTo(labels));
  legend();
}
map.on('zoomend', () => { if (!isArea()) byId.forEach((m, id) => m.setRadius(styleOf(units[S.level].find((u) => u.id === id)).radius)); });

function legend() {
  const ramp = (stops) => `<div class="ramp" style="background:linear-gradient(to left, ${stops.join(',')})"></div>`;
  let h;
  if (S.mode === 'lead') {
    const seen = new Map();
    units[S.level].filter(keep).forEach((u) => { const l = leader(u.r); if (l !== null) seen.set(l, (seen.get(l) || 0) + 1); });
    const named = [...seen].filter(([i]) => LEAD[K.lists[i]]).sort((a, b) => b[1] - a[1]), rest = [...seen].filter(([i]) => !LEAD[K.lists[i]]);
    h = `<b>הרשימה עם הכי הרבה קולות, ובכמה ${esc(LEVELS.find((l) => l[0] === S.level)[1])}</b><ul>${named.map(([i, n]) => `<li><i style="background:${listColor(i)}"></i>${esc(K.lists[i])} ${N(n)}</li>`).join('')}${rest.length ? `<li><i style="background:${GREY}"></i>${rest.map(([i, n]) => `${i === TIE ? 'שוויון' : esc(K.lists[i])} ${N(n)}`).join(', ')}</li>` : ''}</ul>`;
  } else if (S.mode === 'turnout') {
    h = `<b>אחוז ההצבעה</b>${ramp([mix(MID, BLUE, 1), mix(MID, BLUE, 0), mix(MID, RED, 1)])}<div class="ends">${N(pct(scale.mid + scale.max))}<span>העיר ${N(pct(scale.mid))}</span>${N(pct(scale.mid - scale.max))}</div>`;
  } else if (S.mode === 'list') {
    h = `<b>${esc(listName())}, אחוז מהקולות</b>${ramp([mix(PALE, TEAL, 1), mix(PALE, TEAL, 0)])}<div class="ends">${N(pct(scale.max))}${N('0%')}</div>`;
  } else {
    h = `<b>${esc(changeName())}: מהכנסת ה-25 ל-26, בנקודות אחוז</b>${ramp([mix(MID, BLUE, 1), mix(MID, BLUE, 0), mix(MID, RED, 1)])}<div class="ends">${N('+' + (scale.max * 100).toFixed(1))}<span>ללא שינוי</span>${N('−' + (scale.max * 100).toFixed(1))}</div>`;
  }
  $('legend').innerHTML = h;
}

// ===== בקרות =====
function controls() {
  $('modes').innerHTML = MODES.map(([k, t]) => `<button type="button" data-m="${k}" aria-pressed="${S.mode === k}">${t}</button>`).join('');
  $('levels').innerHTML = LEVELS.map(([k, t]) => `<button type="button" data-l="${k}" aria-pressed="${S.level === k}" ${k === 'kalpi' && S.mode === 'change' ? 'disabled title="מספרי הקלפיות השתנו, ולכן אין השוואה לקלפי בודדת"' : ''}>${esc(t)}</button>`).join('');
  $('pick').innerHTML = S.mode === 'list'
    ? `<label for="sel">הרשימה או המחנה</label><select id="sel"><optgroup label="מחנות">${BLOCS.map((b, i) => `<option value="${BLOC + i}" ${BLOC + i === S.list ? 'selected' : ''}>${b.name}</option>`).join('')}</optgroup><optgroup label="רשימות">${K.lists.slice(0, other).map((l, i) => `<option value="${i}" ${i === S.list ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup></select>`
    : S.mode === 'change'
      ? `<label for="sel">השינוי מאז הכנסת ה-25</label><select id="sel"><option value="-1">אחוז ההצבעה</option>${K.pairs.map((p, i) => `<option value="${i}" ${i === S.change ? 'selected' : ''}>${esc(p.name)}${p.name === K.lists25[p.b[0]] || p.b.length === 1 ? '' : ` (מול ${esc(p.b.map((x) => K.lists25[x]).join(' + '))})`}</option>`).join('')}</select>` : '';
}
$('modes').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) set({ mode: b.dataset.m }); };
$('levels').onclick = (e) => { const b = e.target.closest('[data-l]'); if (b && !b.disabled) set({ level: b.dataset.l, sel: null }); };
$('pick').onchange = (e) => set(S.mode === 'list' ? { list: +e.target.value } : { change: +e.target.value });
// ===== סרגלי הסינון =====
$('filters').innerHTML = FILTERS.map((f) => `<div class="dual" data-f="${f.key}"><span class="dn">${f.name}</span><output></output><div class="track"><i></i><input type="range" min="0" max="100" step="1" aria-label="${f.name}, מ-"><input type="range" min="0" max="100" step="1" aria-label="${f.name}, עד"></div></div>`).join('');
function showFilters() {
  document.querySelectorAll('.dual').forEach((d) => {
    const [a, b] = F[d.dataset.f], [x, y] = d.querySelectorAll('input'), bar = d.querySelector('i');
    if (+x.value !== a) x.value = a; if (+y.value !== b) y.value = b;
    x.style.zIndex = a > 50 ? 3 : 2; y.style.zIndex = a > 50 ? 2 : 3;
    x.setAttribute('aria-valuetext', a + '%'); y.setAttribute('aria-valuetext', b + '%');
    bar.style.right = `calc(12px + (100% - 24px) * ${a / 100})`; bar.style.width = `calc((100% - 24px) * ${(b - a) / 100})`;
    d.classList.toggle('on', a > 0 || b < 100);
    d.querySelector('output').innerHTML = a > 0 && b < 100 ? `מ-${N(a + '%')} עד ${N(b + '%')}` : a > 0 ? `מ-${N(a + '%')} ומעלה` : b < 100 ? `עד ${N(b + '%')}` : 'הכול';
  });
  const w = whole();
  $('left').innerHTML = w.filtered ? `<span>נשארו ${N(num(w.left))} מתוך ${N(num(w.of))} ${esc(levelName())}</span><button type="button" class="more" id="nofilter">ניקוי הסינון</button>` : `<span class="soft">מוצג הכול. גוררים קצה של סרגל כדי לסנן.</span>`;
}
let queued = 0;
function restyle() {
  queued = 0;
  units[S.level].forEach((u) => { const m = byId.get(u.id); if (m) { m.setStyle(styleOf(u)); if (m.setRadius && !u.rings) m.setRadius(styleOf(u).radius); } });
  showFilters(); legend(); scope();
}
$('filters').addEventListener('input', (e) => {
  const d = e.target.closest('.dual'), [x, y] = d.querySelectorAll('input'), f = F[d.dataset.f];
  if (e.target === x) f[0] = Math.min(+x.value, f[1]); else f[1] = Math.max(+y.value, f[0]);
  const v = String(e.target === x ? f[0] : f[1]);
  if (e.target.value !== v) e.target.value = v;  // כתיבה מיותרת של הערך קוטעת את הגרירה בעכבר
  if (S.sel) { S.sel = null; found = null; pinLayer.clearLayers(); addrLayer.clearLayers(); }
  if (!queued) queued = requestAnimationFrame(restyle);
});
$('filters').addEventListener('change', () => { table(); saveHash(); });
function clearFilters() { FILTERS.forEach((f) => { F[f.key] = [0, 100]; }); set({}); }
$('left').onclick = (e) => { if (e.target.closest('#nofilter')) clearFilters(); };
function set(o, quiet) {
  Object.assign(S, o);
  if (S.mode === 'change' && S.level === 'kalpi') { S.level = 'place'; S.sel = S.sel && S.sel.level === 'kalpi' ? units.place[S.sel.pi] : null; }
  if ('sel' in o && !o.sel) { pinLayer.clearLayers(); found = null; }
  controls(); showFilters(); draw(); scope(); table(); showAddresses(); if (!quiet) saveHash();
}

// ===== בחירה =====
let found = null;  // כתובת שנמצאה בחיפוש
function select(u, { from, keep } = {}) {
  if (!keep) { pinLayer.clearLayers(); found = null; }
  const prev = S.sel; S.sel = u;
  if (u.level !== S.level) { S.level = u.level; controls(); showFilters(); draw(); table(); }
  else { if (prev && byId.get(prev.id)) byId.get(prev.id).setStyle(styleOf(prev)); const m = byId.get(u.id); m.setStyle(styleOf(u)); m.bringToFront(); }
  scope(); showAddresses(); saveHash();
  if (from !== 'map') {
    const m = byId.get(u.id);
    if (m.getBounds) map.fitBounds(m.getBounds(), { padding: [40, 40] }); else if (!keep) map.setView(m.getLatLng(), Math.max(map.getZoom(), u.level === 'kalpi' ? 17 : 15));
  }
  if (matchMedia('(min-width: 861px)').matches) $('scope').scrollIntoView({ block: 'nearest' });
}
map.on('click', () => { if (S.sel) set({ sel: null }); });

// ===== הלוח: תוצאות היחידה שנבחרה =====
function blocBars(u) {
  const max = Math.max(...BLOCS.map((b) => Math.max(share(u.r, b.idx), share(city.r, b.idx))));
  return `<h3>לפי מחנות</h3><ul class="bars">${BLOCS.map((b, i) => {
    const s = share(u.r, b.idx), c = share(city.r, b.idx);
    return `<li><button type="button" data-list="${BLOC + i}" aria-pressed="${S.mode === 'list' && S.list === BLOC + i}" title="${esc(b.lists.join(', '))}"><span class="nm">${b.name}</span><span class="bar"><i style="width:${(s / max * 100).toFixed(2)}%;background:var(--water)"></i>${u === city ? '' : `<u style="right:${(c / max * 100).toFixed(2)}%"></u>`}</span>${N(pct(s))}</button></li>`;
  }).join('')}</ul><p class="key">לא שויכו למחנה: ${esc(noBloc.join(', '))}</p>`;
}
function bars(u) {
  const order = K.lists.map((_, i) => i).filter((i) => i !== other).sort((a, b) => u.r.v[b] - u.r.v[a]).concat(other);
  const max = Math.max(...order.map((i) => Math.max(share(u.r, [i]), share(city.r, [i]))));
  return `<ul class="bars">${order.map((i) => {
    const s = share(u.r, [i]), c = share(city.r, [i]);
    const inner = `<span class="nm">${esc(K.lists[i])}</span><span class="bar"><i style="width:${(s / max * 100).toFixed(2)}%;background:${listColor(i)}"></i>${u === city ? '' : `<u style="right:${(c / max * 100).toFixed(2)}%"></u>`}</span>${N(pct(s))}`;
    return `<li><button type="button" data-list="${i}" ${i === other ? 'disabled' : ''} aria-pressed="${S.mode === 'list' && S.list === i}" title="${num(u.r.v[i])} קולות">${inner}</button></li>`;
  }).join('')}</ul>${u === city ? '' : '<p class="key"><u></u>הקו הדק הוא הממוצע בעיר</p>'}`;
}
function changes(u) {
  if (!u.old) return '';
  const row = (n, a, b) => `<tr><td>${esc(n)}</td><td class="n">${pct(a)}</td><td class="n">${pct(b)}</td><td class="n"><b>${signed(b - a)}</b></td></tr>`;
  const split = u.level === 'place' && u.old.n26 > 1 ? `<p class="soft">מקום הקלפי הזה התפצל מאז. ההשוואה היא של כל החלקים יחד.</p>` : '';
  const moved = u.level === 'area' && (u.places.some((p) => p.isnew) || K.prev.some((p) => p.area === u.id && !p.n26)) ? '<p class="soft">מאז הכנסת ה-25 נפתח או נסגר כאן מקום קלפי, ולכן חלק מהשינוי נובע מכך שהמצביעים כאן הם לא אותם מצביעים.</p>' : '';
  return `<h3>מה השתנה מאז הכנסת ה-25</h3>${split}${moved}<table><thead><tr><th>באחוזים</th><th class="n">כנסת 25</th><th class="n">כנסת 26</th><th class="n">שינוי</th></tr></thead><tbody>
    ${row('אחוז ההצבעה', turnout(u.old), turnout(u.same))}${K.pairs.map((p) => row(p.name, share(u.old, p.b), share(u.same, p.a))).join('')}</tbody></table>`;
}
function kalpis(p, cur) {
  return `<h3>הקלפיות כאן</h3><table><thead><tr><th>קלפי</th><th class="n">בעלי זכות</th><th class="n">הצביעו</th><th>מובילה</th></tr></thead><tbody>${p.kal.map(([k, bzb, voters, , kes, v]) => {
    return `<tr data-u="kalpi:${k}" ${k === cur ? 'style="background:var(--wash)"' : ''}><td><button type="button">${N(k)}</button></td><td class="n">${num(bzb)}</td><td class="n">${pct(voters / bzb)}</td><td>${kes ? leadText({ kes, v }) : ''}</td></tr>`;
  }).join('')}</tbody></table>`;
}
function scope() {
  const u = S.sel || whole(), r = u.r;
  const p = u.p, back = u.level === 'city' ? '' : `<button type="button" class="back" data-back>חזרה לכל העיר</button>`;
  let where = '';
  const count = u.places.length === 1 ? 'מקום קלפי אחד' : `${N(u.places.length)} מקומות קלפי`;
  if (u.filtered) where = u.left ? `${N(num(u.left))} מתוך ${N(num(u.of))} ${esc(levelName())}, עם ${N(pct(r.bzb / city.r.bzb))} מבעלי הזכות בעיר` : 'אין כאן אף תוצאה שמתאימה לכל הסרגלים. הרחיבו אחד מהם.';
  if (u.level === 'district') where = count;
  if (u.level === 'area') where = u.places.length ? count : 'אין כאן מקום קלפי, ולכן אין תוצאות.';
  if (u.level === 'place') where = `${esc(p.addr)} · ${esc(areaName[p.area])}, רובע ${esc(distName[p.dist])}${p.home ? ' · בית אבות' : ''}`;
  if (u.level === 'kalpi') where = `${esc(p.name)}, ${esc(p.addr)}`;
  if (!r.kes) { const by = u.by && u.by.length ? `<h3>איפה הצביעו מכאן</h3><p class="soft">לפי חלוקת הרחובות של הכנסת ה-25, הכתובות בשכונה שייכות בעיקר למקומות האלה. בסוגריים מספר הכתובות.</p><ul class="plain">${u.by.map(([i, n]) => `<li data-u="place:${i}"><button type="button">${esc(K.places[i].name)}, ${esc(K.places[i].addr)}</button> (${N(num(n))})</li>`).join('')}</ul>` : '';
    $('scope').innerHTML = `${back}<h2>${esc(u.name)}</h2><p class="where">${where}</p>${by}`; peek(u); return; }
  const t = turnout(r), d = u.old ? turnout(u.same) - turnout(u.old) : null;
  const addrNote = found ? `<p class="note"><b>${esc(stName(found.street))} ${N(found.num)}</b> שייכת למקום הקלפי הזה לפי חלוקת הרחובות של הכנסת ה-25. ייתכן שמאז היא עברה למקום אחר.</p>` : '';
  $('scope').innerHTML = `${back}<h2>${esc(u.name)}</h2>${where ? `<p class="where">${where}</p>` : ''}${addrNote}
    <div class="turn"><b class="n">${pct(t)}</b><span>הצביעו בקלפי שלהם:<br>${N(num(r.voters))} <em>מתוך ${N(num(r.bzb))}</em>${d === null ? '' : `<br>${N(signed(d))} נקודות אחוז מאז הכנסת ה-25`}</span></div>
    ${u.level === 'place' && p.isnew ? '<p class="note">מקום קלפי שנפתח בכנסת ה-26, ולכן אין לו השוואה.</p>' : ''}
    ${blocBars(u)}<h3>לפי רשימות <span class="soft" style="font-weight:400">${N(num(r.kes))} קולות כשרים</span></h3>${bars(u)}
    ${changes(u)}${p ? kalpis(p, u.level === 'kalpi' ? u.id : null) : ''}${p ? '<div id="addr"></div>' : ''}`;
  if (p) streetsOf(u.level === 'place' ? u.id : u.pi);
  peek(u);
}
$('scope').onclick = (e) => {
  if (e.target.closest('[data-back]')) { set({ sel: null }); fitSmooth(); return; }
  const l = e.target.closest('[data-list]'); if (l) { const i = +l.dataset.list; set({ mode: 'list', list: i }); return; }
  const m = e.target.closest('[data-more]'); if (m) { m.previousElementSibling.querySelectorAll('[hidden]').forEach((x) => { x.hidden = false; }); m.remove(); return; }
  pickRow(e);
};
const fitSmooth = () => map.flyToBounds(outline.getBounds(), { padding: [18, 18], duration: 0.7 });
function pickRow(e) {
  const r = e.target.closest('[data-u]'); if (!r) return;
  const [level, id] = r.dataset.u.split(':'), u = units[level].find((x) => String(x.id) === id);
  if (u) select(u);
}
// בנייד: כרטיס קצר על המפה, שמוביל לפירוט שמתחת
function peek(u) {
  const b = $('peek'); b.hidden = u.level === 'city';
  if (u.level !== 'city') b.innerHTML = `<b>${esc(u.name)}</b>${u.r.kes ? `${N(pct(turnout(u.r)))} הצביעו · ${leadText(u.r)}. ` : ''}<em>לפירוט</em>`;
}
$('peek').onclick = () => { const y = $('scope').getBoundingClientRect().top + scrollY - document.querySelector('.mapwrap').offsetHeight - 8; scrollTo({ top: y, behavior: 'smooth' }); };

// ===== כתובות =====
let byPlace = null;
const addresses = () => load('data/addresses.js').then(() => {
  if (byPlace) return;
  byPlace = K.places.map(() => new Map());
  for (const [st, list] of Object.entries(window.KALPI_ADDR)) for (const a of list) if (a[1] >= 0) { const m = byPlace[a[1]]; m.has(st) ? m.get(st).push(a) : m.set(st, [a]); }
});
// "כל הרחוב", או טווחים רצופים מתוך מספרי הבית שקיימים ברחוב, בנפרד לזוגיים ולאי-זוגיים
function ranges(st, pi) {
  const all = window.KALPI_ADDR[st];
  if (all.every((a) => a[1] === pi)) return 'כל הרחוב';
  const part = (odd) => {
    const out = []; let run = null;
    for (const [n, q] of all) { if ((n % 2 === 1) !== odd) continue; if (q === pi) run ? run[1] = n : out.push(run = [n, n]); else run = null; }
    return out.map(([a, b]) => N(a === b ? a : `${a}–${b}`)).join(', ');
  };
  const o = part(true), e = part(false);
  return [o && `אי-זוגיים ${o}`, e && `זוגיים ${e}`].filter(Boolean).join('; ');
}
function streetsOf(pi) {
  addresses().then(() => {
    const box = $('addr'); if (!box) return;
    const m = byPlace[pi], n = sum([...m.values()], (a) => a.length), st = [...m].sort((a, b) => b[1].length - a[1].length);
    if (!n) { box.innerHTML = '<h3>הכתובות של מקום הקלפי</h3><p class="soft">בחלוקת הרחובות של הכנסת ה-25 אין כתובות ששייכות למקום הקלפי הזה.</p>'; return; }
    box.innerHTML = `<h3>הכתובות של מקום הקלפי</h3><p class="soft">${N(num(n))} כתובות ב-${N(st.length)} רחובות, מסומנות על המפה. לפי חלוקת הרחובות של הכנסת ה-25.</p>
      <dl class="st">${st.map(([s], i) => `<dt ${i > 7 ? 'hidden' : ''}>${esc(stName(s))}</dt><dd ${i > 7 ? 'hidden' : ''}>${ranges(s, pi)}</dd>`).join('')}</dl>${st.length > 8 ? `<button type="button" class="more" data-more>עוד ${N(st.length - 8)} רחובות</button>` : ''}`;
  }).catch(() => { const b = $('addr'); if (b) b.innerHTML = '<p class="soft">הכתובות לא נטענו. בדקו את החיבור לרשת ונסו שוב.</p>'; });
}
function showAddresses() {
  addrLayer.clearLayers();
  const u = S.sel; if (!u || !u.p) return;
  const pi = u.level === 'place' ? u.id : u.pi;
  addresses().then(() => {
    if (S.sel !== u) return;
    addrLayer.clearLayers();
    byPlace[pi].forEach((list) => list.forEach((a) => L.circleMarker([a[2] / 1e5, a[3] / 1e5], { renderer: addrCanvas, pane: 'addr', radius: 2.4, stroke: false, fillColor: '#10303C', fillOpacity: 0.6, interactive: false }).addTo(addrLayer)));
  }).catch(() => {});
}

// ===== חיפוש =====
const stName = (s) => /^\d+$/.test(s) ? `רחוב ${s}` : s;
const norm = (s) => s.replace(/["'׳״`]/g, '').replace(/[-־–.,]/g, ' ').replace(/יי/g, 'י').replace(/וו/g, 'ו').replace(/^(רחוב|רח|שדרות|שד|דרך)\s+/, '').replace(/\s+/g, ' ').trim();
let index = null, hits = [], at = -1;
function find(q) {
  let m = q.match(/^(.*?)[\s,]+(\d+)\s*[א-ת]?$/);
  if (m && /^(רחוב|רח'?)$/.test(m[1].trim())) m = null;  // "רחוב 4856": המספר הוא שם הרחוב
  const name = norm(m ? m[1] : q), no = m ? +m[2] : null;
  if (name.length < 2) return [];
  const toks = name.split(' ');
  const score = (n) => { const w = n.split(' '); if (!toks.every((t) => w.some((x) => x.startsWith(t)))) return 0; return n === name ? 4 : w.length === toks.length ? 3 : w.some((x) => x === toks[0]) ? 2 : 1; };
  let match = index.map((s) => [score(s.n), s]).filter((x) => x[0]);
  const exact = match.filter(([, s]) => s.list.some((a) => a[0] === no));
  if (exact.length) match = exact;  // מספר הבית קיים באחד הרחובות: אין טעם להציע מספר קרוב ברחוב אחר
  const st = match.sort((a, b) => b[0] - a[0] || b[1].list.length - a[1].list.length).slice(0, 6).map(([, s]) => {
    if (no === null) return { t: stName(s.st), sub: 'רחוב. הוסיפו מספר בית', street: s };
    const a = s.list.find((x) => x[0] === no) || s.list.reduce((b, x) => Math.abs(x[0] - no) < Math.abs(b[0] - no) ? x : b);
    const where = a[1] < 0 ? 'מקום הקלפי שלה בוטל בכנסת ה-26' : K.places[a[1]].name;
    return { t: `${stName(s.st)} ${a[0]}`, sub: (a[0] === no ? '' : `אין ברשימה מספר ${no}, זה הקרוב. `) + where, addr: a, st: s.st };
  });
  const full = norm(q), ft = full.split(' ');
  const pl = units.place.filter((u) => { const w = norm(u.name).split(' '); return ft.every((t) => w.some((x) => x.startsWith(t))); }).slice(0, 5).map((u) => ({ t: u.name, sub: `מקום קלפי, ${u.p.addr}`, u }));
  const kp = /^\d+(\.\d)?$/.test(q.trim()) ? units.kalpi.filter((u) => String(u.id) === q.trim() || String(Math.floor(u.id)) === q.trim()).slice(0, 5).map((u) => ({ t: u.name, sub: u.p.name, u })) : [];
  return kp.concat(st, pl).slice(0, 9);
}
function showHits() {
  const box = $('hits'), q = $('q').value.trim();
  if (q.length < 2 && !/^\d/.test(q)) { box.hidden = true; $('q').setAttribute('aria-expanded', 'false'); return; }
  const go = () => {
    if ($('q').value.trim() !== q) return;
    index = index || Object.entries(window.KALPI_ADDR || {}).map(([st, list]) => ({ st, n: norm(st), list }));
    hits = find(q); at = hits.length ? 0 : -1;
    box.innerHTML = hits.length ? hits.map((h, i) => `<li role="option" id="h${i}" data-i="${i}" aria-selected="${i === at}">${esc(h.t)}<small>${esc(h.sub)}</small></li>`).join('') : '<li class="none">לא נמצא. נסו רק את שם המשפחה של הרחוב, או מקום קלפי.</li>';
    box.hidden = false; $('q').setAttribute('aria-expanded', 'true');
  };
  addresses().then(go).catch(() => { index = []; go(); index = null; });
}
function choose(h) {
  if (!h) return;
  if (h.street) { $('q').value = h.t + ' '; $('q').focus(); return; }
  $('hits').hidden = true; $('q').setAttribute('aria-expanded', 'false'); $('q').value = h.t; $('q').blur();
  if (h.u) { select(h.u); return; }
  const ll = [h.addr[2] / 1e5, h.addr[3] / 1e5], pin = () => L.circleMarker(ll, { pane: 'pin', radius: 8, color: '#fff', weight: 3, fillColor: '#E84A2C', fillOpacity: 1, interactive: false }).addTo(pinLayer);
  pinLayer.clearLayers();
  if (h.addr[1] < 0) { set({ sel: null }); pin(); map.setView(ll, 16); $('scope').insertAdjacentHTML('afterbegin', `<p class="note"><b>${esc(h.t)}</b>: מקום הקלפי של הכתובת הזו בכנסת ה-25 בוטל בכנסת ה-26, ואין לנו נתון לאן היא עברה.</p>`); return; }
  const u = units.place[h.addr[1]];
  found = { street: h.st, num: h.addr[0] };
  select(u, { keep: true });
  L.polyline([ll, [u.p.lat, u.p.lon]], { pane: 'pin', color: '#E84A2C', weight: 2.5, dashArray: '2 7', lineCap: 'round', interactive: false }).addTo(pinLayer); pin();
  map.fitBounds([ll, [u.p.lat, u.p.lon]], { padding: [90, 90], maxZoom: 16.5 });
}
$('q').addEventListener('input', showHits);
$('q').addEventListener('focus', () => { if ($('q').value.trim()) showHits(); });
$('q').addEventListener('blur', () => setTimeout(() => { $('hits').hidden = true; $('q').setAttribute('aria-expanded', 'false'); }, 160));
$('q').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); if (!$('hits').hidden) choose(hits[at]); }
  else if (e.key === 'Escape') $('hits').hidden = true;
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
    e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
    [...$('hits').children].forEach((li, i) => li.setAttribute('aria-selected', String(i === at))); $('hits').children[at].scrollIntoView({ block: 'nearest' }); $('q').setAttribute('aria-activedescendant', 'h' + at);
  }
});
$('hits').addEventListener('pointerdown', (e) => { const li = e.target.closest('[data-i]'); if (li) e.preventDefault(); });
$('hits').addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) choose(hits[+li.dataset.i]); });

// ===== טבלה =====
let sort = ['t', -1];
function table() {
  if (!$('tablefold').open) return;
  const lead4 = Object.keys(LEAD).map((l) => K.lists.indexOf(l));
  const cols = [['name', 'שם'], ['t', 'אחוז הצבעה'], ['b', 'בעלי זכות'], ...BLOCS.map((b, i) => ['l' + (BLOC + i), b.name]), ...lead4.map((i) => ['l' + i, K.lists[i]])];
  const idxOf = (i) => i >= BLOC ? BLOCS[i - BLOC].idx : [i];
  const get = (u, c) => c === 'name' ? u.name : c === 't' ? turnout(u.r) : c === 'b' ? u.r.bzb : share(u.r, idxOf(+c.slice(1)));
  const list = units[S.level].filter((u) => u.r.kes && keep(u)).sort((a, b) => { const x = get(a, sort[0]), y = get(b, sort[0]); return (typeof x === 'string' ? x.localeCompare(y, 'he', { numeric: true }) : x - y) * sort[1]; });
  $('table').innerHTML = `<p class="soft">${N(num(list.length))} ${esc(LEVELS.find((l) => l[0] === S.level)[1])}. לחיצה על כותרת ממיינת, לחיצה על שורה פותחת אותה.</p><div class="wide"><table><thead><tr>${cols.map(([c, t]) => `<th class="${c === 'name' ? '' : 'n'}" aria-sort="${sort[0] === c ? (sort[1] > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${c}">${esc(t)}${sort[0] === c ? (sort[1] > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead>
    <tbody>${list.map((u) => `<tr data-u="${u.level}:${u.id}"><td><button type="button">${esc(u.name)}</button></td><td class="n">${pct(turnout(u.r))}</td><td class="n">${num(u.r.bzb)}</td>${cols.slice(3).map(([c]) => `<td class="n">${pct(get(u, c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
$('tablefold').addEventListener('toggle', table);
$('table').onclick = (e) => { const s = e.target.closest('[data-sort]'); if (s) { const c = s.dataset.sort; sort = [c, sort[0] === c ? -sort[1] : c === 'name' ? 1 : -1]; table(); return; } const row = e.target.closest('[data-u]'); pickRow(e); if (row) { if (matchMedia('(max-width: 860px)').matches) $('peek').onclick(); else $('scope').scrollIntoView(); } };

// ===== קישור שאפשר לשתף =====
function saveHash() {
  const h = [S.mode, S.level, S.mode === 'list' ? S.list : S.mode === 'change' ? S.change : '', S.sel ? (S.sel.level === 'place' ? S.sel.p.code : S.sel.id) : '', FILTERS.filter(isOn).map((f) => f.key + F[f.key].join('-')).join('_')].join('/').replace(/\/+$/, '');
  try { history.replaceState(null, '', '#' + h); } catch (e) { /* קובץ מקומי */ }
}
function readHash() {
  const [m, l, x, id, fl] = location.hash.slice(1).split('/');
  FILTERS.forEach((f) => { const q = (fl || '').split('_').map((s) => s.match(/^([a-z])(\d+)-(\d+)$/)).find((s) => s && s[1] === f.key); F[f.key] = q && +q[2] <= +q[3] && +q[3] <= 100 ? [+q[2], +q[3]] : [0, 100]; });
  if (MODES.some((o) => o[0] === m)) S.mode = m;
  if (units[l]) S.level = l;
  if (x !== undefined && x !== '' && !isNaN(x)) { if (S.mode === 'list' && ((K.lists[+x] && +x < other) || BLOCS[+x - BLOC])) S.list = +x; if (S.mode === 'change' && (+x === -1 || K.pairs[+x])) S.change = +x; }
  return id ? units[S.level].find((u) => String(u.level === 'place' ? u.p.code : u.id) === id) : null;
}
addEventListener('hashchange', () => { const u = readHash(); set({ sel: null }, true); if (u) select(u); });
$('fullturn').textContent = pct((city.r.voters + city.r.other) / city.r.bzb); $('fullturn').className = 'n';
const start = readHash();
set({ sel: null }, true);
// בנייד גובה המפה נקבע רק אחרי שהמקרא מתמלא, לכן המיקוד על העיר הוא כאן, ושוב כשהמסך משתנה
const refit = () => { map.invalidateSize({ animate: false }); if (!S.sel) fit(); };
refit();
if (start) select(start);
let lastW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; refit(); } });
window.kalpiApp = { F, BLOCS, FILTERS, keep, whole, clearFilters, S, K, units, city, map, set, select, turnout, share, value, byId };
})();
