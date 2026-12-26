/* Naija Life: a walkable top-down world. All money is fictional game cash. */
(() => {
'use strict';
const OFF = 900;                       // the original town sits in the middle of a much larger map
const COLS = [250, 700, 1150, 1600, 2050, 2500].map(v => v + OFF), ROWS = [250, 650, 1050, 1450, 1850, 2250].map(v => v + OFF), W = 2700 + 2 * OFF, H = 2500 + 2 * OFF, BW = 210, BH = 140, NCOL = 6;
const ROAD_Y = [450 + OFF, 850 + OFF, 1250 + OFF, 1650 + OFF, 2050 + OFF, OFF / 2, H - OFF / 2], ROAD_X = [475 + OFF, 925 + OFF, 1375 + OFF, 1825 + OFF, 2275 + OFF, OFF / 2, W - OFF / 2], ROAD = 92;   // the last two of each are the outer ring road
const SPAWN = { x: 925 + OFF, y: 1010 + OFF }, PLAZA = { x: 925 + OFF, y: 850 + OFF, r: 130 };
const GROUND = { sw: ['#2f7a45', '#276a3b'], ss: ['#2a7a58', '#226a4a'], se: ['#4f7d34', '#436d2b'], nc: ['#7d8a3e', '#6f7b35'], nw: ['#b39a55', '#a38b49'], ne: ['#b58d52', '#a57f48'] };
const TONE = { spot: ['#f5a524', '#7c4a03'], action: ['#38bdf8', '#0c4a6e'], hub: ['#a3e635', '#3f6212'], fun: ['#e879f9', '#701a75'] };
const $ = id => document.getElementById(id);
const cv = $('nl-canvas'), ctx = cv.getContext('2d'), mini = $('nl-mini'), mctx = mini.getContext('2d');
const stage = $('nl-stage');

/* ---------- languages ---------- */
const LANGS = [['en', 'English'], ['pcm', 'Pidgin'], ['yo', 'Yorùbá'], ['ha', 'Hausa'], ['ig', 'Igbo']];
const TXT = {
  en: { wallet: 'Wallet', moves: 'Moves left', day: 'Day', talk: 'Chat with a student', nomoves: 'No moves left today.', close: 'Close', full: 'Full screen', hq: 'HQ and rewards', help: 'WASD / arrows move · Shift run · E interact · Q R or drag: turn camera · V view · Esc close', note: 'Game cash is fictional and has no cash value.', motor: 'Motor park · where to?', contracts: 'Contracts board', business: 'My businesses', gistTitle: 'Chat corner', reply: 'Send reply · 1 move', collect: 'Collect', spar: 'Friendly sparring', vault: 'Vault heist puzzle', punch: 'Punch!', round: 'Round', hits: 'Hits', start: 'Start', guess: 'Try code', tries: 'Tries left', again: 'Play again' },
  pcm: { wallet: 'Your money', moves: 'Moves wey remain', day: 'Day', talk: 'Gist with student', nomoves: 'Your moves don finish for today.', close: 'Close', full: 'Full screen', hq: 'HQ and rewards', help: 'WASD / arrow keys to waka · Shift to run · E to enter · Esc to close', note: 'Game money na pretend, e no get real value.', motor: 'Motor park · where you dey go?', contracts: 'Contracts board', business: 'My business', gistTitle: 'Gist corner', reply: 'Send reply · 1 move', collect: 'Collect', spar: 'Friendly boxing', vault: 'Vault heist puzzle', punch: 'Punch am!', round: 'Round', hits: 'Hits', start: 'Start', guess: 'Try code', tries: 'Tries wey remain', again: 'Play again' },
  yo: { wallet: 'Owó rẹ', moves: 'Ìgbésẹ̀ tó kù', day: 'Ọjọ́', talk: 'Bá akẹ́kọ̀ọ́ sọ̀rọ̀', nomoves: 'Ìgbésẹ̀ rẹ ti tán fún òní.', close: 'Pa', full: 'Gbogbo ojú ìwé', hq: 'HQ àti ẹ̀bùn', help: 'WASD / ọfà láti rìn · Shift láti sáré · E láti wọlé · Esc láti pa', note: 'Owó ìgbádùn yìí kì í ṣe owó gidi.', motor: 'Ọ̀gbà ọkọ̀ · ibo ni?', contracts: 'Pátákó iṣẹ́', business: 'Iṣẹ́ òwò mi', gistTitle: 'Ibi ìjíròrò', reply: 'Fèsì · ìgbésẹ̀ 1', collect: 'Gbà', spar: 'Ìdánrawò ẹ̀ṣẹ́ ìjà', vault: 'Àdììtú ilé ìṣúra', punch: 'Lù ú!', round: 'Ìgbà', hits: 'Àṣeyọrí', start: 'Bẹ̀rẹ̀', guess: 'Dán kóòdù wò', tries: 'Àǹfààní tó kù', again: 'Tún ṣeré' },
  ha: { wallet: 'Kuɗinka', moves: 'Motsin da suka rage', day: 'Rana', talk: 'Yi hira da ɗalibi', nomoves: 'Motsinka sun ƙare yau.', close: 'Rufe', full: 'Cikakken allo', hq: 'HQ da lada', help: 'WASD / kiban keyboard don tafiya · Shift don gudu · E don shiga · Esc don rufewa', note: 'Kuɗin wasan ba na gaske ba ne.', motor: 'Tashar mota · ina za ka?', contracts: 'Allon ayyuka', business: 'Kasuwancina', gistTitle: 'Kusurwar hira', reply: 'Aika amsa · motsi 1', collect: 'Karɓa', spar: 'Wasan dambe na abokantaka', vault: 'Wasan buɗe ma’ajiya', punch: 'Naushi!', round: 'Zagaye', hits: 'Nasara', start: 'Fara', guess: 'Gwada lambar', tries: 'Damar da ta rage', again: 'Sake wasa' },
  ig: { wallet: 'Ego gị', moves: 'Nzọụkwụ fọdụrụ', day: 'Ụbọchị', talk: 'Gwa nwa akwụkwọ okwu', nomoves: 'Nzọụkwụ gị agwụla taa.', close: 'Mechie', full: 'Ihuenyo zuru ezu', hq: 'HQ na ọkọlọtọ', help: 'WASD / akara ọnụ ụzọ iji gaa · Shift iji gbaba · E iji banye · Esc iji mechie', note: 'Ego egwuregwu abụghị ego ezi.', motor: 'Ọdụ ụgbọ ala · ebee ka ị na-aga?', contracts: 'Bọọdụ ọrụ', business: 'Azụmahịa m', gistTitle: 'Ebe mkparita ụka', reply: 'Zaa · nzọụkwụ 1', collect: 'Weta', spar: 'Egwuregwu ịkụ ibe', vault: 'Egwuregwu imeghe ụlọ akụ', punch: 'Kụọ ya!', round: 'Ngagharị', hits: 'Mmeri', start: 'Malite', guess: 'Nwaa koodu', tries: 'Ohere fọdụrụ', again: 'Gbaa ọzọ' },
};
const BLD = {
  lecture: { en: 'Lecture hall', pcm: 'Lecture hall', yo: 'Gbọ̀ngàn ẹ̀kọ́', ha: 'Zauren lakca', ig: 'Ụlọ nkuzi' },
  library: { en: 'Library', pcm: 'Library', yo: 'Ilé ìkàwé', ha: 'Laburare', ig: 'Ọbá akwụkwọ' },
  food: { en: 'Mama put', pcm: 'Mama put', yo: 'Mama put', ha: 'Gidan abinci', ig: 'Mama put' },
  linkup: { en: 'Hangout', pcm: 'Link-up spot', yo: 'Ibi ìpàdé ọ̀rẹ́', ha: 'Wurin haɗuwa', ig: 'Ebe nzukọ ndị enyi' },
  rest: { en: 'Hostel', pcm: 'Hostel', yo: 'Ilé ibùgbé', ha: 'Masauki', ig: 'Ụlọ ndụ ụmụ akwụkwọ' },
  hustle: { en: 'Market stalls', pcm: 'Market hustle', yo: 'Ọjà ìsẹ́', ha: 'Kasuwa', ig: 'Ahịa' },
  travel: { en: 'Motor park', pcm: 'Motor park', yo: 'Ọ̀gbà ọkọ̀', ha: 'Tashar mota', ig: 'Ọdụ ụgbọ ala' },
  contracts: { en: 'Contracts board', pcm: 'Contracts board', yo: 'Pátákó iṣẹ́', ha: 'Allon ayyuka', ig: 'Bọọdụ ọrụ' },
  gist: { en: 'Chat corner', pcm: 'Gist corner', yo: 'Ibi ìjíròrò', ha: 'Kusurwar hira', ig: 'Ebe mkparita ụka' },
  empire: { en: 'My businesses', pcm: 'My business', yo: 'Iṣẹ́ òwò mi', ha: 'Kasuwancina', ig: 'Azụmahịa m' },
  arcade: { en: 'Naija Arcade', pcm: 'Naija Arcade', yo: 'Ibi eré Naija', ha: 'Wurin wasanni', ig: 'Ebe egwuregwu' },
  spar: { en: 'Boxing gym', pcm: 'Boxing gym', yo: 'Gbọ̀ngàn ìdánrawò', ha: 'Dakin dambe', ig: 'Ụlọ mgba ịkụ ibe' },
  vault: { en: 'Naija Bank vault', pcm: 'Naija Bank vault', yo: 'Báńkì Naija', ha: 'Bankin Najeriya', ig: 'Ụlọ akụ Naịjirịa' },
};
const SAY = {
  en: ['How far? Class starts soon.', 'Excuse me, have you seen the lecturer?', 'The jollof at the canteen is serious today.', 'Light has gone again!', 'Let us study together.', 'Whoever studies wins.', 'Detty December is here.', 'Your streak is strong. Keep it up!'],
  pcm: ['How far? Class go start soon.', 'Abeg, you see the lecturer?', 'Jollof for canteen sweet die today.', 'Light don go again o!', 'Make we read together, no dull.', 'Na who study go win.', 'Detty December don land!', 'Your streak strong, keep am up!'],
  yo: ['Báwo ni? Kíláàsì máa bẹ̀rẹ̀ láìpẹ́.', 'Jọ̀wọ́, ṣé o rí olùkọ́ni?', 'Jollof ilé oúnjẹ dùn gan-an lónìí!', 'Iná ti lọ lẹ́ẹ̀kan sí i o!', 'Ẹ jẹ́ ká jọ kàwé.', 'Ẹni tó bá kàwé ló máa borí.', 'Detty December ti dé!', 'Ìsapá rẹ lágbára, tẹ̀síwájú!'],
  ha: ['Lafiya? Darasi zai fara nan da nan.', 'Don Allah, ka ga malami?', 'Jollof ɗin kantin yau yana da daɗi sosai!', 'An ɗauke wuta kuma!', 'Mu yi karatu tare.', 'Wanda ya yi karatu ne zai yi nasara.', 'Hutun bikin ƙarshen shekara ya zo!', 'Ka ci gaba, kana da ƙwazo!'],
  ig: ['Kedu? Klaasị ga-amalite n’oge adịghị anya.', 'Biko, ị hụla onye nkụzi?', 'Jollof dị n’ụlọ nri tọrọ ụtọ nke ukwuu taa!', 'Ọkụ ewepụla ọzọ o!', 'Ka anyị gụọ akwụkwọ ọnụ.', 'Onye na-agụ akwụkwọ ga-emeri.', 'Detty December abịala!', 'Ịnọgide, ị na-eme nke ọma!'],
};
let lang = 'en';
try { lang = localStorage.getItem('nl-lang') || 'en'; } catch (e) { /* storage may be blocked */ }
if (!TXT[lang]) lang = 'en';
const tr = k => (TXT[lang] && TXT[lang][k]) || TXT.en[k] || k;
const bname = b => (BLD[b.key] && BLD[b.key][lang]) || b.label;
const say = () => { const a = SAY[lang] || SAY.en; return a[Math.floor(Math.random() * a.length)]; };
function applyLang() {
  const lb = $('nl-lang'); lb.textContent = '🌍 ' + (LANGS.find(l => l[0] === lang) || LANGS[0])[1];
  $('h-help').textContent = tr('help'); $('nl-note').textContent = tr('note'); $('nl-hq').textContent = tr('hq');
  $('nl-fs').textContent = fullOn() ? '✕' : tr('full'); $('nl-exit').setAttribute('aria-label', tr('close'));
  document.documentElement.lang = lang === 'pcm' ? 'en' : lang;
  if (S) hud();
}

let S = null, scene = null, busy = false, last = 0, vw = 1000, vh = 562, scale = 1, T = 0;
const P = { x: SPAWN.x, y: SPAWN.y, dir: 1, step: 0, moving: false };
const cam = { x: SPAWN.x, y: SPAWN.y };
const keys = {}, joy = { x: 0, y: 0 };
let near = null, floaters = [], npcs = [];
// camera view (street = behind the player, top = the old view from above), run toggle, tracked goal, test hour
let viewMode = 'street', runOn = false, trackKey = '';
try { viewMode = localStorage.getItem('nl-view') === 'top' ? 'top' : 'street'; trackKey = localStorage.getItem('nl-track') || ''; } catch (e) { /* storage may be blocked */ }
const HOUR_FIX = (() => { const m = /[?&]hour=(\d+(?:\.\d+)?)/.exec(location.search); return m ? parseFloat(m[1]) : null; })();
function gameHour() { if (HOUR_FIX != null && HOUR_FIX < 24) return HOUR_FIX; const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
const streetOn = () => !!town3d && town3d.view === 'street';

function rng(seed) { let s = 0; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function esc(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
const money = n => '₦' + Number(n).toLocaleString('en-NG');

async function api(url, body) {
  const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': NL.csrf }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin' };
  const r = await fetch(url, opt);
  if (!r.ok) throw new Error('Network error');
  return r.json();
}

function toast(msg, bad) { const t = $('nl-toast'); t.textContent = msg; t.className = 'nl-toast on' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3800); }
function floater(text, color) { floaters.push({ x: P.x, y: P.y - 70, text, color: color || '#bef264', t: 0 }); }


/* Scenery outside the original town: border buildings, market, motor park, park with a pond, a stadium. All walkable around, solid where drawn. */
function makeScenery(r) {
  const out = [], nearRoad = (x, y, m) => ROAD_Y.some(ry => Math.abs(y - ry) < m) || ROAD_X.some(rx => Math.abs(x - rx) < m);
  const put = o => { if (!nearRoad(o.x, o.y, ROAD / 2 + o.h / 2 * .0 + 70)) out.push(o); };
  for (let x = 250; x < W - 200; x += 330) { put({ k: 'bld', x, y: 230, w: 190, h: 190, rot: 0, m: Math.floor(r() * 8) }); put({ k: 'bld', x, y: H - 230, w: 190, h: 190, rot: Math.PI, m: Math.floor(r() * 8) }); }
  for (let y = 560; y < H - 500; y += 330) { put({ k: 'bld', x: 230, y, w: 190, h: 190, rot: Math.PI / 2, m: Math.floor(r() * 8) }); put({ k: 'bld', x: W - 230, y, w: 190, h: 190, rot: -Math.PI / 2, m: Math.floor(r() * 8) }); }
  const coreL = OFF + 150, coreR = W - OFF - 150;
  for (const row of [OFF * .6 + 40, OFF * .6 + 190]) for (let x = coreL + 40; x < coreR; x += 135) put({ k: 'stall', x, y: row, w: 100, h: 70, c: Math.floor(r() * 6) });       // market (north band)
  for (let x = coreL + 100; x < coreR - 100; x += 230) put({ k: 'bus', x, y: H - OFF * .6 - 40, w: 190, h: 70 });                                                          // motor park (south band)
  out.push({ k: 'pond', x: OFF * .62, y: H / 2, w: 260, h: 200 });                                                                                                        // park pond (west band)
  out.push({ k: 'pitch', x: W - OFF * .6, y: H / 2, w: 300, h: 560 });                                                                                                    // stadium pitch (east band)
  out.push({ k: 'stand', x: W - OFF * .6 + 205, y: H / 2, w: 90, h: 600, rot: -Math.PI / 2 });
  out.push({ k: 'stand', x: W - OFF * .6, y: H / 2 - 330, w: 330, h: 60, rot: 0 }); out.push({ k: 'stand', x: W - OFF * .6, y: H / 2 + 330, w: 330, h: 60, rot: Math.PI });
  return out;
}
function drawScen(sc) {
  const x = sc.x - sc.w / 2, y = sc.y - sc.h / 2; ctx.save();
  if (sc.k === 'pond') { ctx.fillStyle = '#3b82c4'; ctx.beginPath(); ctx.ellipse(sc.x, sc.y, sc.w / 2, sc.h / 2, 0, 0, 7); ctx.fill(); }
  else if (sc.k === 'pitch') { ctx.fillStyle = '#2f9e44'; ctx.fillRect(x, y, sc.w, sc.h); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(x + 10, y + 10, sc.w - 20, sc.h - 20); }
  else { ctx.fillStyle = sc.k === 'bld' ? '#94a3b8' : sc.k === 'stall' ? '#f59e0b' : sc.k === 'bus' ? '#facc15' : '#64748b'; ctx.fillRect(x, y, sc.w, sc.h); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, y + sc.h * .6, sc.w, sc.h * .4); }
  ctx.restore();
}
const scenSolid = (x, y, rad) => scene.scen && scene.scen.some(s => s.k !== 'pitch' && Math.abs(x - s.x) < s.w / 2 + rad * .8 && Math.abs(y - s.y) < s.h / 2 + rad * .8);

/* ---------- scene ---------- */
function buildScene() {
  const r = rng(S.place.key);
  const list = S.buildings.slice(0, NCOL * ROWS.length);
  const blds = list.map((b, i) => ({ ...b, x: COLS[i % NCOL], y: ROWS[Math.floor(i / NCOL)], w: BW, h: BH }));
  const scen = makeScenery(r), trees = [];
  const free = (x, y, pad) => {
    if (x < 40 || y < 40 || x > W - 40 || y > H - 40) return false;
    if (ROAD_Y.some(ry => Math.abs(y - ry) < ROAD / 2 + 30) || ROAD_X.some(rx => Math.abs(x - rx) < ROAD / 2 + 30)) return false;
    if (Math.hypot(x - PLAZA.x, y - PLAZA.y) < PLAZA.r + 40) return false;
    if (blds.some(b => Math.abs(x - b.x) < b.w / 2 + pad && y > b.y - b.h / 2 - 90 && y < b.y + b.h / 2 + 80)) return false;
    if (scen.some(q => Math.abs(x - q.x) < q.w / 2 + 40 && Math.abs(y - q.y) < q.h / 2 + 40)) return false;
    return !trees.some(t => Math.hypot(t.x - x, t.y - y) < 70);
  };
  for (let n = 0; n < 4000 && trees.length < 260; n++) { const x = r() * W, y = r() * H; if (free(x, y, 30)) trees.push({ x, y, s: .8 + r() * .5 }); }
  const north = ['nc', 'nw', 'ne'].includes(S.place.zone);
  scene = { key: S.place.key, blds, trees, scen, north, lm: S.landmark ? { ...S.landmark, x: PLAZA.x, y: PLAZA.y, r: 62 } : null, veh: makeTraffic(r) };
  npcs = [];
  for (let i = 0; i < 16; i++) {
    const onH = r() < .5;
    const x = onH ? 150 + r() * (W - 300) : ROAD_X[Math.floor(r() * 5)] + (r() - .5) * 40;
    const y = onH ? ROAD_Y[Math.floor(r() * 5)] + (r() - .5) * 40 : 150 + r() * (H - 300);
    npcs.push({ x, y, tx: x, ty: y, wait: r() * 3, hue: Math.floor(r() * 360), skin: ['#8d5524', '#c68642', '#a9713d', '#e0ac69'][i % 4], step: r() * 6, say: '', sayT: 0, who: NPC_FOLK[i % NPC_FOLK.length] });
  }
  // Sellers and residents standing at the new Gidan Kwano places (press E to talk to them).
  const stand = (key, who, dx, dy) => { const b = blds.find(q => q.key === key); if (!b) return; const f = NPC_FOLK.find(n => n.name === who) || NPC_FOLK[0];
    npcs.push({ x: b.x + dx, y: b.y + b.h / 2 + dy, tx: b.x + dx, ty: b.y + b.h / 2 + dy, still: true, hue: f.col === '#0369a1' ? 200 : Math.floor(r() * 360), skin: ['#8d5524', '#6b3f1d', '#a9713d', '#c68642'][npcs.length % 4], step: 0, say: '', sayT: 0, wait: 0, who: f }); };
  stand('kfff_street', 'Mallam Audu', -70, 34); stand('kfff_street', 'Iya Basira', -20, 44); stand('kfff_street', 'Chika', 30, 36); stand('kfff_street', 'Mama Chidi', 78, 44);
  stand('mm_castle', 'Mr Gabriel', -50, 40); stand('mm_castle', 'Blessing', 40, 44);
  P.x = SPAWN.x; P.y = SPAWN.y;
  // Put the player back where they last stood, if that spot is still open ground in this place.
  const sp = S.pos;
  if (sp && sp.place === S.place.key && Number.isFinite(sp.x) && Number.isFinite(sp.y) && sp.x > OFF && sp.x < W - OFF && sp.y > OFF && sp.y < H - OFF && !solidAt(sp.x, sp.y)) { P.x = sp.x; P.y = sp.y; }
  if (town3d) town3d.build(town3dInfo());
}


/* ---------- interiors (3D only): walk into a building, look around, do the building's action at its counter, desk or bed ---------- */
let room = null;                                  // { b, spec, townScene, townNpcs, back }
const ROOM_CLERK = { food: 'Mama Chidi', study: 'Aisha', lecture: 'Emeka', shop: 'Bayo' };
function roomTheme(b) {
  const k = ((b.key || '') + ' ' + (b.label || '')).toLowerCase();
  if (/lecture|class|school|lab\b|exam|seet|sict|mini campus/.test(k)) return 'lecture';
  if (/library|book|study|reading/.test(k)) return 'study';
  if (/food|mama|canteen|restaurant|suya|buka|eat|chop|bakery|cafe|snack|kfff|castle/.test(k) || ['🍛', '🍲', '🍢', '🍗', '🥘', '🍽️'].includes(b.icon)) return 'food';
  if (/rest|hostel|sleep|hotel|lodge|bed|apartment|home/.test(k) || b.icon === '🛏️') return 'rest';
  return 'shop';
}
function fade(fn) {
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;transition:opacity .22s;z-index:99998;pointer-events:none'; document.body.appendChild(d);
  requestAnimationFrame(() => { d.style.opacity = '1'; setTimeout(() => { try { fn(); } finally { d.style.opacity = '0'; setTimeout(() => d.remove(), 260); } }, 240); });
}
function enterRoom(b) {
  if (!town3d || room) return false;
  const theme = roomTheme(b), spec = town3d.roomSpec(theme);
  fade(() => {
    const who = NPC_FOLK.find(n => n.name === ROOM_CLERK[theme]) || NPC_FOLK[0];
    const clerk = spec.clerk ? [{ x: spec.clerk.x, y: spec.clerk.y, tx: spec.clerk.x, ty: spec.clerk.y, still: true, hue: 30, skin: '#8d5524', who, step: 0, say: '', sayT: 0, wait: 0 }] : [];
    room = { b, spec, townScene: scene, townNpcs: npcs, back: { x: P.x, y: P.y } };
    scene = { blds: [], veh: [], trees: [], lm: null }; npcs = clerk;
    P.x = spec.spawn.x; P.y = spec.spawn.y; cam.x = P.x; cam.y = P.y; near = null;
    town3d.build({ room: { theme }, npcs: town3dInfo().npcs });
    document.body.classList.add('nl-in-room');
  });
  return true;
}
function leaveRoom() {
  if (!room) return;
  fade(() => {
    const r = room; room = null; scene = r.townScene; npcs = r.townNpcs; P.x = r.back.x; P.y = r.back.y; cam.x = P.x; cam.y = P.y; near = null;
    town3d.build(town3dInfo()); document.body.classList.remove('nl-in-room');
  });
}
function roomSolid(x, y) {
  const rad = 14, sp = room.spec;
  if (x < rad + 8 || x > sp.W - rad - 8 || y < 70 || y > sp.H + 14) return true;
  for (const [cx, cy, w, h] of sp.solids) if (Math.abs(x - cx) < w / 2 + rad * .7 && Math.abs(y - cy) < h / 2 + rad * .7) return true;
  return false;
}

function solidAt(x, y) {
  if (room) return roomSolid(x, y);
  const rad = 16;
  if (x < rad || y < rad || x > W - rad || y > H - rad) return true;
  for (const b of scene.blds) if (x > b.x - b.w / 2 - rad + 4 && x < b.x + b.w / 2 + rad - 4 && y > b.y - b.h / 2 - 30 && y < b.y + b.h / 2 + 4) return true;
  if (scene.lm && Math.hypot(x - scene.lm.x, y - scene.lm.y) < scene.lm.r + rad) return true;
  if (scenSolid(x, y, rad)) return true;
  if (scene.scen && scene.scen.some(q => q.k === 'pond' && ((x - q.x) / (q.w / 2 + rad)) ** 2 + ((y - q.y) / (q.h / 2 + rad)) ** 2 < 1)) return true;
  return false;
}

/* ---------- update ---------- */
function update(dt) {
  T += dt; lastDt = dt;
  if (busy || $('nl-ov').classList.contains('on')) { P.moving = false; return; }
  let dx = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0) + joy.x;
  let dy = (keys.s || keys.ArrowDown ? 1 : 0) - (keys.w || keys.ArrowUp ? 1 : 0) + joy.y;
  const len = Math.hypot(dx, dy);
  P.moving = len > .15;
  if (streetOn()) {   // Q / R turn the camera; movement is then relative to where the camera looks
    const turn = (keys.r ? 1 : 0) - (keys.q ? 1 : 0); if (turn) town3d.yawTarget += turn * 1.8 * dt;
  }
  if (P.moving) {
    dx /= Math.max(1, len); dy /= Math.max(1, len);
    if (streetOn()) { const c = Math.cos(town3d.yaw), s = Math.sin(town3d.yaw), rx = dx * c + dy * s, ry = -dx * s + dy * c; dx = rx; dy = ry; }
    const sp = (keys.Shift || runOn ? 340 : 230) * dt;
    const nx = P.x + dx * sp, ny = P.y + dy * sp;
    if (!solidAt(nx, P.y)) P.x = nx;
    if (!solidAt(P.x, ny)) P.y = ny;
    if (Math.abs(dx) > .2) P.dir = dx > 0 ? 1 : -1;
    P.step += dt * 11;
  }
  cam.x += (P.x - cam.x) * Math.min(1, dt * 6); cam.y += (P.y - cam.y) * Math.min(1, dt * 6);
  for (const v of scene.veh) { v.pos += v.speed * dt; const lim = v.axis === 'x' ? W + 300 : H + 300; if (v.pos > lim) v.pos = -300; if (v.pos < -300) v.pos = lim; }
  for (const n of npcs) {
    if (n.still) continue;
    n.wait -= dt;
    if (n.wait <= 0 && Math.hypot(n.tx - n.x, n.ty - n.y) < 6) { n.wait = 1 + Math.random() * 3; const onRoad = ROAD_Y.some(ry => Math.abs(n.y - ry) < 60); n.tx = Math.max(120, Math.min(W - 120, n.x + (onRoad ? (Math.random() - .5) * 400 : (Math.random() - .5) * 60))); n.ty = Math.max(120, Math.min(H - 120, n.y + (onRoad ? (Math.random() - .5) * 40 : (Math.random() - .5) * 400))); }
    const d = Math.hypot(n.tx - n.x, n.ty - n.y);
    if (d > 6) { n.x += (n.tx - n.x) / d * 60 * dt; n.y += (n.ty - n.y) / d * 60 * dt; n.step += dt * 8; }
    if (n.sayT > 0) n.sayT -= dt;
    n.cool = (n.cool || 0) - dt;
    if (n.sayT <= 0 && n.cool <= 0 && Math.hypot(P.x - n.x, P.y - n.y) < 130) { n.say = say(); n.sayT = 3.2; n.cool = 14; }
  }
  for (const f of floaters) { f.t += dt; f.y -= 28 * dt; }
  floaters = floaters.filter(f => f.t < 1.8);
  if ((goalT -= dt) <= 0) { goalT = .3; updateGoal(); }
  findNear();
}

function findNear() {
  if (room) {
    let best = null, bd = 1e9; const sp = room.spec;
    for (const it of sp.items) { const d = Math.hypot(P.x - it.x, P.y - it.y) / 62; if (d < 1 && d < bd) { bd = d; best = { type: 'ri', it }; } }
    { const d = Math.hypot(P.x - sp.exit.x, P.y - sp.exit.y) / 52; if (d < 1 && d < bd) { bd = d; best = { type: 'rx' }; } }
    if (!best) for (const n of npcs) if (Math.hypot(P.x - n.x, P.y - n.y) < 80) { best = { type: 'npc', n }; break; }
    near = best; const pr = $('nl-prompt');
    if (!best) { pr.style.display = 'none'; return; }
    pr.style.display = 'block';
    if (best.type === 'npc') { pr.className = 'nl-prompt'; pr.innerHTML = `<span class="nl-key">E</span><b>${esc(tr('talk'))}</b>`; return; }
    if (best.type === 'rx') { pr.className = 'nl-prompt'; pr.innerHTML = '<span class="nl-key">E</span><b>Leave</b><small>Back to the street</small>'; return; }
    const b = room.b, blocked = b.blocked || (S.stats.moves_left <= 0 && ['spot', 'action'].includes(b.kind) ? tr('nomoves') : '');
    pr.className = 'nl-prompt' + (blocked ? ' is-blocked' : ''); pr.innerHTML = `<span class="nl-key">E</span><b>${esc(best.it.label)}</b><small>${esc(blocked || b.hint)}</small>`; return;
  }
  let best = null, bd = 1e9;
  for (const b of scene.blds) {
    const dx = Math.abs(P.x - b.x), dy = P.y - (b.y + b.h / 2 + 34);
    if (dx < 75 && Math.abs(dy) < 52) { const d = dx + Math.abs(dy); if (d < bd) { bd = d; best = { type: 'b', b }; } }
  }
  if (scene.lm && Math.hypot(P.x - scene.lm.x, P.y - scene.lm.y) < scene.lm.r + 60) best = { type: 'lm', b: scene.lm };
  if (!best) for (const n of npcs) if (Math.hypot(P.x - n.x, P.y - n.y) < 50) { best = { type: 'npc', n }; break; }
  near = best;
  const pr = $('nl-prompt');
  if (!best) { pr.style.display = 'none'; return; }
  pr.style.display = 'block';
  if (best.type === 'npc') { pr.className = 'nl-prompt'; pr.innerHTML = `<span class="nl-key">E</span><b>${esc(tr('talk'))}</b>`; return; }
  const b = best.b, blocked = b.blocked || (S.stats.moves_left <= 0 && ['spot', 'action'].includes(b.kind) ? tr('nomoves') : '');
  pr.className = 'nl-prompt' + (blocked ? ' is-blocked' : '');
  pr.innerHTML = `<span class="nl-key">E</span><b>${esc(bname(b))}</b><small>${esc(blocked || ((b.tag ? b.tag + ' · ' : '') + b.hint))}</small>`;
}

/* ---------- interact ---------- */
async function interact() {
  if (inInt) return interiorInteract();
  if (!near || busy || $('nl-ov').classList.contains('on')) return;
  if (near.type === 'npc') return openNpcChat(near.n);
  if (near.type === 'rx') return leaveRoom();
  if (near.type === 'ri') { const rb = room.b; return act(rb.kind === 'spot' ? { type: 'spot', key: rb.key } : { type: 'action', key: rb.key }); }
  const b = near.b;
  if (town3d && (b.kind === 'spot' || b.kind === 'action') && near.type === 'b' && !INTERIOR_FOR[b.key] && enterRoom(b)) return;
  if (b.kind === 'travel') return openTravel();
  if (b.kind === 'contracts') return openContracts();
  if (b.kind === 'gist') return openGist();
  if (b.kind === 'empire') return openEmpire();
  if (b.kind === 'lagos') { const g = (S.arcade || []).find(x => x.id === 'hustle'); if (g) { openOv(''); openGame(g); } return; }
  if (b.kind === 'arcade') return openArcade();
  if (b.kind === 'spar') return openFight();
  if (b.kind === 'vault') return openVault();
  if (b.kind === 'action' && INTERIOR_FOR[b.key] && !b.blocked_entry && await enterInterior(INTERIOR_FOR[b.key], b)) return;
  const body = near.type === 'lm' || b.kind === 'spot' ? { type: 'spot', key: b.key } : { type: 'action', key: b.key };
  await act(body);
}

let retry = null;

/* ---------- remember position ---------- */
let savedAt = { x: -1, y: -1, key: '' };
function savePos(force) {
  if (!S || !scene || room) return;
  const x = Math.round(P.x), y = Math.round(P.y), key = S.place.key;
  if (!force && Math.abs(x - savedAt.x) < 6 && Math.abs(y - savedAt.y) < 6 && key === savedAt.key) return;
  savedAt = { x, y, key };
  try { fetch(NL.pos, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': NL.csrf }, body: JSON.stringify({ x, y, place: key }), credentials: 'same-origin', keepalive: true }).catch(() => {}); } catch (e) { /* best effort */ }
}
setInterval(() => savePos(false), 5000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') savePos(false); });
window.addEventListener('pagehide', () => savePos(false));
function newNonce() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '') : Date.now().toString(36) + Math.random().toString(36).slice(2, 14); }
async function act(body, quiet) {
  if (busy) return null;
  busy = true;
  let res = null;
  // A retry of the exact same request after a dropped connection reuses its nonce, so the server applies it only once.
  const sig = JSON.stringify(body);
  const nonce = retry && retry.sig === sig ? retry.nonce : newNonce();
  try { res = await api(NL.act, { ...body, nonce }); retry = null; } catch (e) { retry = { sig, nonce }; toast('Connection problem. Try again.', true); busy = false; return null; }
  const before = S && S.place.key;
  S = res.state; hud();
  if (!quiet || !res.ok) toast(res.message, !res.ok);
  if (res.ok && res.delta) floater((res.delta > 0 ? '+' : '-') + money(Math.abs(res.delta)), res.delta > 0 ? '#bef264' : '#fca5a5');
  if (S.place.key !== before) { await transition(); }
  busy = false;
  return res;
}

async function transition() {
  if (room) { room = null; document.body.classList.remove('nl-in-room'); }
  const st = $('nl-stage'); st.style.transition = 'filter .4s'; st.style.filter = 'brightness(0)';
  await new Promise(r => setTimeout(r, 420));
  buildScene(); showPlace(); cam.x = P.x; cam.y = P.y;
  st.style.filter = 'none';
}

/* ---------- HUD ---------- */
function bar(label, v, c) { return `<div class="nl-bar"><span>${label}</span><i><b style="width:${v}%;background:${c}"></b></i><span>${v}</span></div>`; }
function hud() {
  const s = S.stats;
  $('h-name').innerHTML = esc(s.callsign) + (s.title ? ' <span class="nl-title">· ' + esc(s.title) + '</span>' : '');
  $('h-rank').textContent = `${s.rank} · ${s.xp} XP`;
  $('h-bars').innerHTML = bar('⚡', s.energy, '#38bdf8') + bar('🍽', s.hunger, '#fbbf24') + bar('🫶', s.community, '#e879f9') + bar('💚', s.wellbeing, '#34d399');
  const wEl = $('h-wallet');
  if (hud.w != null && s.wallet !== hud.w) { wEl.style.color = s.wallet < hud.w ? '#fca5a5' : '#bef264'; clearTimeout(hud.t); hud.t = setTimeout(() => wEl.style.color = '', 1400); }
  hud.w = s.wallet; wEl.textContent = money(s.wallet);
  $('h-moves').textContent = `${s.moves_left}/${s.moves_total}`;
  $('h-day').textContent = tr('day') + ' ' + s.day; $('l-wallet').textContent = tr('wallet'); $('l-moves').textContent = tr('moves');
  $('h-event').textContent = `${S.event.icon} ${S.event.name}`;
  $('h-event').title = S.event.blurb; hudSig = ''; if (scene) updateGoal();
}
function showPlace() {
  const p = $('h-place'); p.querySelector('h2').textContent = `${S.place.icon} ${S.place.name}`;
  p.querySelector('p').textContent = `${S.place.state}${S.place.area && S.place.area !== S.place.name ? ' · ' + S.place.area : ''} · ${S.place.vibe}`;
  p.style.opacity = 1; clearTimeout(showPlace.t); showPlace.t = setTimeout(() => p.style.opacity = 0, 4500);
}

/* ---------- chat with people in town (replies are written in the game; nothing you type leaves your phone) ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];

// Traffic: a mixed fleet (danfo, okada, keke, Bolt cars) on every road, alternating direction by lane.
function makeTraffic(r) {
  const kinds = ['danfo', 'okada', 'keke', 'bolt', 'okada', 'danfo', 'okada', 'keke', 'bolt', 'okada', 'danfo', 'okada'], out = []; let k = 0;
  const speed = kind => ({ okada: 150, danfo: 115, keke: 90, bolt: 130 }[kind] + r() * 40);
  ROAD_Y.slice(0, 5).forEach((ry, i) => { const kind = kinds[k++ % kinds.length], dir = i % 2 ? -1 : 1; out.push({ axis: 'x', pos: r() * W, lane: ry + dir * 18, speed: dir * speed(kind), kind }); });
  ROAD_X.slice(0, 5).forEach((rx, i) => { const kind = kinds[k++ % kinds.length], dir = i % 2 ? 1 : -1; out.push({ axis: 'y', pos: r() * H, lane: rx + dir * 18, speed: dir * speed(kind), kind }); });
  out.push({ axis: 'x', pos: r() * W, lane: ROAD_Y[6] - 18, speed: 170, kind: 'bolt' }, { axis: 'y', pos: r() * H, lane: ROAD_X[5] + 18, speed: -130, kind: 'danfo' });
  return out;
}

const NPC_FOLK = [
  { name: 'Mama Chidi', icon: '👩🏾‍🍳', col: '#c2410c', role: 'Mama put seller', tip: 'Chop before you read o. Empty belly no dey hold sense. My jollof na ₦700 only.', topics: ["What's cooking?", 'Any cheap food?'] },
  { name: 'Bayo', icon: '🏍️', col: '#0e7490', role: 'Okada rider', tip: 'Abeg know your route. Lagos traffic no dey look face.', topics: ['Road gist', 'Where can I go?'] },
  { name: 'Aisha', icon: '📚', col: '#7c3aed', role: 'Final-year student', tip: 'Start your past questions early. Na those ones dey save person.', topics: ['Exam tips', 'How do you study?'] },
  { name: 'Emeka', icon: '📱', col: '#2563eb', role: 'Phone repairer', tip: 'Small small hustle fit grow big. I start with one screwdriver.', topics: ['How to start a hustle?', 'Any gig?'] },
  { name: 'Tunde', icon: '⚽', col: '#15803d', role: 'Football fan', tip: 'Make you rest well. Even Super Eagles need substitution.', topics: ['Football talk', 'Who you support?'] },
  { name: 'Hajia Zainab', icon: '🧕🏾', col: '#be185d', role: 'Provision shop owner', tip: 'Save small every day. Many drops make river.', topics: ['How to save money?', 'Business advice'] },
  { name: 'Chinedu', icon: '💻', col: '#4338ca', role: 'Coding student', tip: 'Build one small project every week. Show am to people.', topics: ['Learn coding', 'Any project idea?'] },
  { name: 'Blessing', icon: '💇🏾‍♀️', col: '#a21caf', role: 'Hair stylist', tip: 'Be kind to customers, they go bring more customers.', topics: ['Customer tips', 'Tell me a joke'] },
  { name: 'Mallam Audu', icon: '🍢', col: '#b45309', role: 'Suya seller', tip: 'Small pepper, big belle. Suya hot hot, come and taste!', topics: ['What you dey sell?', 'How business?'] },
  { name: 'Iya Basira', icon: '💧', col: '#0369a1', role: 'Pure water seller', tip: 'Cold pure water for ₦100. Drink water o, your brain go thank you.', topics: ['Is the water cold?', 'Any advice?'] },
  { name: 'Chika', icon: '📶', col: '#7e22ce', role: 'Recharge card seller', tip: 'Data finish? No wahala. Small small, but no let the money finish before month end.', topics: ['Cheapest data?', 'How to save airtime?'] },
  { name: 'Mr Gabriel', icon: '🔑', col: '#475569', role: 'Lodge caretaker', tip: 'Keep your room clean and your gate locked. Peace of mind na better thing.', topics: ['Room rules', 'Any gist around here?'] },
  { name: 'Uncle Sam', icon: '🚕', col: '#ca8a04', role: 'Bolt driver', tip: 'No rush the road. Better late than the late.', topics: ['Road gist', 'Any advice?'] },
];
const FRIEND_KEY = 'nlFriend1', npcHist = {};
function friendPts() { try { return JSON.parse(localStorage.getItem(FRIEND_KEY) || '{}'); } catch (e) { return {}; } }
function addFriend(name) { const f = friendPts(); f[name] = Math.min(15, (f[name] || 0) + 1); try { localStorage.setItem(FRIEND_KEY, JSON.stringify(f)); } catch (e) {} return f[name]; }
const hearts = pts => Math.min(5, Math.floor(pts / 3));
const hhmm = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function ctxLine(w) {   // reacts to how the player is doing right now
  const st = S.stats || {}, h = new Date().getHours(), out = [];
  if (st.energy != null && st.energy < 30) out.push('You look tired o. Abeg go rest small, your energy low.');
  if (st.wallet != null && st.wallet < 1000) out.push('I see say your pocket dey light. Try the Contracts board for quick money.');
  if (st.moves_left === 0) out.push('You don use all your moves for today. Rest and come back tomorrow.');
  return out.length ? pick(out) : null;
}
function greet(w) {
  const h = new Date().getHours(), tod = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return pick([`${tod}! ${w.name} here, ${w.role.toLowerCase()}. How far? Wetin you wan ask?`, `${tod} o! I be ${w.name}. Make we gist small.`]);
}
const CHAT_RULES = [
  [/(what.?s cooking|cheap food|where can i eat)/, n => ['Today na jollof, fried rice and moi moi. Plenty chop for small money!', 'Come buy rice and stew, I go add extra plantain.']],
  [/(road gist|traffic)/, n => ['Third Mainland bridge no be small thing o! Leave early or wait small.', 'Road dey free this side, but watch out for potholes.']],
  [/(learn coding|project idea)/, n => ['Build a small to-do app first, then a quiz app. Show am to your friends.', 'Start with HTML and Python. One small project every week.']],
  [/(customer tips|how to save|business advice|how to start a hustle|any gig|exam tips|how do you study|who you support)/, n => [`${n.tip}`]],
  [/\b(hi|hello|hey|good (morning|afternoon|evening)|how far|wetin dey|sup)\b/, n => [`Ehen! ${n.name} here. How far? Wetin bring you this side?`, `Hello o! Na ${n.role.toLowerCase()} be my work. How body?`]],
  [/\b(how (are|r) you|how body|how you dey|how you doing)\b/, n => ['I dey try, thank God. Lagos no easy but we dey push. You nko?', 'Body dey inside cloth! And you?']],
  [/\b(name|who are you|who be you)\b/, n => [`Dem call me ${n.name}. I be ${n.role.toLowerCase()}.`]],
  [/\b(money|cash|broke|poor|rich|naira|salary|pay)\b/, n => ['Money dey, but you go work for am. Try the Contracts board and your businesses, small small e go add.', 'No be so for everybody o. Save small, spend with sense, and no join "get rich quick".']],
  [/\b(job|work|hustle|business|gig|internship)\b/, n => [`${n.tip}`, 'Do the daily contracts and check My businesses for income. Hustle no get shame.']],
  [/\b(school|exam|study|class|lecture|cgpa|gpa|test|assignment)\b/, n => ['Read small every day, no wait for last night. Use the flashcards and the study games.', 'Lecture hall dey that side. Go sit down, e go help your head.']],
  [/\b(food|hungry|eat|chop|jollof|rice|suya)\b/, n => ['Hunger go make you dull. Eat something and your energy go rise.', 'Good food na power. Check the Mama put or the canteen for good food.']],
  [/\b(tired|sleep|rest|energy|stress|stressed)\b/, n => ['Abeg rest. Hostel dey for resting. No burn yourself finish.', 'Even phone need charge. You too need rest.']],
  [/\b(game|play|box|boxing|fight|vault|arcade)\b/, n => ['Boxing gym dey for the arcade o. Time your punches well, the champion no be joke!', 'Try the vault heist puzzle too, but think well before you guess.']],
  [/\b(football|match|super eagles|arsenal|chelsea|man u|barca|real madrid)\b/, n => ['Football na life! Who you dey support? Make we no fight over am o.', 'Super Eagles go fly again, I just feel am.']],
  [/\b(love|girlfriend|boyfriend|crush|relationship)\b/, n => ['Ah, love matter! Focus your books first, the heart go wait small.', 'Be good friend first, the rest go follow.']],
  [/\b(where|direction|road|travel|state|lagos|abuja|minna)\b/, n => ['Use the Motor park to travel to any state. Choose well!', 'Walk around the plaza, many places dey for here. Check the map for corner.']],
  [/\b(help|advice|tip|what should i do|guide)\b/, n => [`${n.tip}`]],
  [/\b(thank|thanks|tanx|well done|nice)\b/, n => ['You are welcome! Na so we dey do for here.', 'No wahala! Come back anytime.']],
  [/\b(bye|goodbye|later|see you|i dey go|go now)\b/, n => ['Go well! Make you waka safe.', 'Alright, till we meet again!']],
  [/\b(joke|funny|laugh)\b/, n => ['Why the danfo no fit hide? Because everybody go shout "Oya enter!"', 'Lagos person tell Abuja person: "Traffic na our national sport!" Hahaha.']],
];
const CHAT_FALLBACK = n => [`${n.tip}`, 'Hmm, tell me more. I dey listen.', 'You get point o. Ask me about work, food, school or game.', 'Abeg, I no too understand, but na wa o! Try ask me about money, school or the games.'];
function npcReply(n, text, last) {
  const t = text.toLowerCase();
  let pool = null;
  const short = t.split(/\s+/).length <= 3;
  for (const [i, [re, f]] of CHAT_RULES.entries()) if ((!/^\\b\(hi\|hello/.test(re.source) || short) && re.test(t)) { pool = f(n.who); break; }
  if (!pool) pool = CHAT_FALLBACK(n.who);
  const opts = pool.filter(x => x !== last); return pick(opts.length ? opts : pool);
}
function openNpcChat(n) {
  const w0 = n.who || NPC_FOLK[0];
  if (w0.name === 'Bayo' && !cutSeen('bayo')) return cutOnce('bayo', 'bayo_intro.mp4', 'Bayo: "Oya, enter! Where we dey go?"', () => openNpcChat(n));
  if (w0.name === 'Mama Chidi' && !cutSeen('mama')) return cutOnce('mama', 'mama_chidi.mp4', 'Mama Chidi: "Welcome! Chop before you read."', () => openNpcChat(n));
  const w = w0, me = esc(S.stats.callsign || 'You');
  const lines = npcHist[w.name] || (npcHist[w.name] = []); let last = '', busy = false, pts = friendPts()[w.name] || 0, closed = false;
  if (!lines.length) lines.push({ from: 'npc', msg: greet(w), at: hhmm() }), (ctxLine(w) && lines.push({ from: 'npc', msg: ctxLine(w), at: hhmm() }));
  const heartBar = () => '❤️'.repeat(hearts(pts)) + '🤍'.repeat(5 - hearts(pts));
  const bub = l => l.sys ? `<div style="text-align:center;font-size:.72rem;color:#fda4af;margin:.3rem 0">${esc(l.msg)}</div>` :
    `<div style="display:flex;gap:.4rem;margin:.35rem 0;${l.from === 'me' ? 'flex-direction:row-reverse' : ''}">${l.from === 'npc' ? `<div style="width:28px;height:28px;border-radius:50%;background:${w.col};display:flex;align-items:center;justify-content:center;font-size:15px;flex:none">${w.icon}</div>` : ''}<div style="max-width:78%;padding:.45rem .7rem;border-radius:${l.from === 'me' ? '16px 16px 4px 16px;background:#b45309' : '16px 16px 16px 4px;background:rgba(255,255,255,.1)'};font-size:.88rem;line-height:1.35">${esc(l.msg)}<div style="font-size:.62rem;opacity:.55;margin-top:.15rem;text-align:right">${l.at}${l.from === 'me' ? ' ✓✓' : ''}</div></div></div>`;
  const paint = typing => {
    const box = document.getElementById('npc-log'); if (!box) return;
    box.innerHTML = lines.map(bub).join('') + (typing ? `<div style="display:flex;gap:.4rem;margin:.35rem 0"><div style="width:28px;height:28px;border-radius:50%;background:${w.col};display:flex;align-items:center;justify-content:center;font-size:15px">${w.icon}</div><div style="padding:.5rem .8rem;border-radius:16px 16px 16px 4px;background:rgba(255,255,255,.1);letter-spacing:.2em" class="nl-typing">•••</div></div>` : '');
    box.scrollTop = box.scrollHeight; const hb = document.getElementById('npc-hearts'); if (hb) hb.textContent = heartBar();
  };
  const reply = txt => {
    busy = true; paint(true);
    last = npcReply(n, txt, last); const extra = Math.random() < .2 ? ctxLine(w) : null;
    setTimeout(() => {
      if (closed || !document.getElementById('npc-log')) { busy = false; return; }
      lines.push({ from: 'npc', msg: last, at: hhmm() }); n.say = last.slice(0, 40); n.sayT = 2;
      if (extra) lines.push({ from: 'npc', msg: extra, at: hhmm() });
      const before = hearts(pts); pts = addFriend(w.name);
      if (hearts(pts) > before) lines.push({ sys: true, msg: `❤️ You and ${w.name} are getting closer! (${hearts(pts)}/5)` });
      busy = false; paint(false);
    }, 450 + Math.min(1200, last.length * 14));
  };
  const send = txt => {
    txt = String(txt || '').trim().slice(0, 140); if (!txt || busy) return;
    lines.push({ from: 'me', msg: txt, at: hhmm() }); reply(txt);
  };
  const chips = [...w.topics, 'Hello!', 'Any advice?', 'Tell me a joke'];
  openOv(`<div style="display:flex;align-items:center;gap:.7rem;margin-bottom:.6rem"><div style="position:relative;width:52px;height:52px;border-radius:50%;background:${w.col};display:flex;align-items:center;justify-content:center;font-size:28px;border:2px solid rgba(255,255,255,.6);flex:none">${w.icon}<i style="position:absolute;right:0;bottom:2px;width:12px;height:12px;border-radius:50%;background:#22c55e;border:2px solid #0b1220"></i></div><div style="flex:1;min-width:0"><div style="font-weight:800;font-size:1.05rem">${esc(w.name)}</div><div style="font-size:.76rem;opacity:.75">${esc(w.role)} · online</div><div id="npc-hearts" style="font-size:.8rem;letter-spacing:.1em"></div></div><button class="nl-btn alt" data-close style="flex:none">Close</button></div>
    <div id="npc-log" style="height:min(44vh,320px);overflow:auto;padding:.3rem;border-radius:12px;background:rgba(0,0,0,.28)"></div>
    <div style="display:flex;gap:.35rem;overflow-x:auto;margin:.45rem 0;padding-bottom:.2rem">${chips.map(c => `<button class="nl-btn alt" data-npc-chip="${esc(c)}" style="font-size:.72rem;padding:.3rem .65rem;white-space:nowrap;flex:none">${esc(c)}</button>`).join('')}</div>
    <form id="npc-form" style="display:flex;gap:.4rem"><input id="npc-in" maxlength="140" autocomplete="off" placeholder="Message ${esc(w.name)}…" style="flex:1;min-width:0;background:rgba(255,255,255,.08);border:1px solid rgba(245,165,36,.4);border-radius:12px;color:#fff;padding:.55rem .8rem;font-size:16px"><button class="nl-btn" type="submit">Send</button></form>
    <p class="nl-hint" style="margin-top:.4rem">${esc(w.name)} is a made-up character. Replies are written in the game, and nothing you type leaves your device.</p>`);
  paint(false);
  const inp = document.getElementById('npc-in'); if (inp && !('ontouchstart' in window)) inp.focus();
  document.getElementById('npc-form').onsubmit = e => { e.preventDefault(); send(inp.value); inp.value = ''; if (!('ontouchstart' in window)) inp.focus(); };
  document.querySelectorAll('[data-npc-chip]').forEach(b => b.onclick = () => send(b.dataset.npcChip));
  const watch = setInterval(() => { if (!document.getElementById('npc-log')) { closed = true; clearInterval(watch); } }, 500);
}

/* ---------- overlays ---------- */
function openOv(html) { $('nl-panel').innerHTML = html; $('nl-ov').classList.add('on'); }
function closeOv() { if (fightMod) fightMod.stop(); $('nl-panel').classList.remove('wide'); spar.run = false; cancelAnimationFrame(spar.raf); $('nl-ov').classList.remove('on'); stage.focus(); }

/* ---------- cutscenes (short animated clips, always skippable) ---------- */
const CUT_KEY = 'nlCut1';
function cutSeen(k) { try { return !!JSON.parse(localStorage.getItem(CUT_KEY) || '{}')[k]; } catch (e) { return false; } }
function cutMark(k) { try { const o = JSON.parse(localStorage.getItem(CUT_KEY) || '{}'); o[k] = 1; localStorage.setItem(CUT_KEY, JSON.stringify(o)); } catch (e) { /* storage blocked */ } }
// Plays /static/video/<file>. Calls done() once, when the clip ends, is skipped or fails to play.
function playCut(file, caption, done) {
  const base = (window.NL_STATIC || '/static/js/').replace(/js\/$/, 'video/');
  const d = document.createElement('div'); d.id = 'nl-cut';
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000;display:flex;align-items:center;justify-content:center';
  d.innerHTML = `<video playsinline preload="auto" style="max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain"></video><button type="button" style="position:absolute;right:12px;top:12px;min-height:44px;padding:0 1rem;border-radius:22px;border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.55);color:#fff;font-size:15px;font-weight:700">Skip ⏭</button><div style="position:absolute;left:0;right:0;bottom:14px;text-align:center;color:#fff;font:600 15px system-ui;text-shadow:0 1px 4px #000;padding:0 12px"></div><button type="button" data-snd style="position:absolute;left:12px;top:12px;min-height:44px;padding:0 .9rem;border-radius:22px;border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.55);color:#fff;font-size:15px">🔇 Sound</button>`;
  const v = d.querySelector('video'), [skip] = d.querySelectorAll('button'), snd = d.querySelector('[data-snd]');
  d.children[2].textContent = caption || '';
  let ended = false;
  const end = () => { if (ended) return; ended = true; try { v.pause(); } catch (e) { /* ign */ } d.remove(); document.removeEventListener('keydown', key); done && done(); };
  const key = e => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); end(); } };
  skip.onclick = end; v.onended = end; v.onerror = end; document.addEventListener('keydown', key);
  snd.onclick = () => { v.muted = !v.muted; snd.textContent = v.muted ? '🔇 Sound' : '🔊 Sound'; };
  v.muted = true; v.src = base + file; document.body.appendChild(d);
  const pr = v.play(); if (pr && pr.catch) pr.catch(end);
  setTimeout(() => { if (!ended && v.readyState < 2) end(); }, 8000);
}
const cutSess = {};
function cutSession(k, file, caption, done) { if (cutSess[k]) return done(); cutSess[k] = 1; playCut(file, caption, done); }
function cutOnce(k, file, caption, done) { if (cutSeen(k)) return done(); cutMark(k); playCut(file, caption, done); }
const head = t => `<div class="nl-head"><h3>${t}</h3><button class="nl-btn alt" data-close>${esc(tr('close'))}</button></div>`;
let travelZone = null;
function openTravel() {
  travelZone = travelZone || S.place.zone;
  const tabs = S.zones.map(z => `<button class="nl-tab ${z.key === travelZone ? 'on' : ''}" data-zone="${z.key}">${z.icon} ${esc(z.name)}</button>`).join('');
  const cards = S.travel.filter(p => p.zone === travelZone).map(p => {
    const rides = p.locked ? `<p class="nl-hint">🔒 Unlocks at rank ${p.need_rank}</p>` : p.here ? '<p class="nl-hint">You are here</p>' :
      `<div class="nl-rides">${p.rides.map(r => `<button class="nl-btn" data-travel="${p.key}" data-mode="${r.key}" ${r.affordable ? '' : 'disabled'}>${r.icon} ${money(r.fare)}<br><small>${esc(r.name)} · -${r.energy}⚡</small></button>`).join('')}</div>`;
    return `<div class="nl-item ${p.locked ? 'locked' : ''}"><h4>${p.icon} ${esc(p.name)} ${p.stamped ? '★' : ''}</h4><p class="nl-hint" style="margin:0">${esc(p.area)}</p>${rides}</div>`;
  }).join('');
  openOv(head(esc(tr('motor'))) + `<div class="nl-tabs">${tabs}</div><div class="nl-grid">${cards}</div><p class="nl-hint">Travel uses 1 move. Fares and routes are story settings, not real travel guidance.</p>`);
}
function openContracts() {
  const c = S.contracts;
  const rows = c.items.map(i => `<div class="nl-item"><h4>${i.icon} ${esc(i.title)}</h4><p class="nl-hint" style="margin:0">${esc(i.brief)} (${i.value}/${i.goal})</p><button class="nl-btn mt-2" data-claim="${i.key}" ${i.done && !i.claimed ? '' : 'disabled'}>${i.claimed ? 'Collected' : i.done ? 'Claim ' + money(i.reward) : 'Do it in StudyFlow'}</button></div>`).join('');
  openOv(head(esc(tr('contracts'))) + `<div class="nl-grid">${rows}</div><div style="margin-top:.7rem"><button class="nl-btn" data-claim="sweep" ${c.sweep_ready ? '' : 'disabled'}>${c.sweep_claimed ? 'Clean sweep collected' : 'Clean sweep bonus ' + money(c.sweep_bonus)}</button></div><p class="nl-hint">Contracts finish when you do the real thing in StudyFlow: tasks, flashcards, focus time, practice tests.</p>`);
}
function openGist() {
  const g = S.gist, room = g.room === 'campus' ? 'campus-chat' : 'global-chat';
  const bub = g.bubbles.map(b => `<div class="nl-bub"><small>${esc(b[0])}</small>${esc(b[1])}</div>`).join('');
  const ch = g.choices.map(c => `<div class="nl-item"><h4>${esc(c.label)}</h4><p class="nl-hint" style="margin:0">${esc(c.effect)} · 🫶 +${c.community} · 💚 +${c.wellbeing} · ${c.wallet ? '💸 ' + money(c.wallet) + ' · ' : ''}⚡ ${c.energy > 0 ? '+' : ''}${c.energy}</p><button class="nl-btn mt-2" data-gist="${c.key}" ${S.stats.moves_left ? '' : 'disabled'}>${esc(tr('reply'))}</button></div>`).join('');
  openOv(head('# ' + room + ' · ' + esc(g.title)) + `<div class="nl-chat">${bub}</div><p class="nl-hint" style="margin:0 0 .5rem">${esc(g.scene)}</p><div class="nl-grid">${ch}</div><p class="nl-hint"><a href="${NL.chat}?room=${g.room === 'campus' ? 'futminna' : 'global'}" style="color:#ffd36b">Open the real ${g.room === 'campus' ? 'campus' : 'global'} chat</a> to talk with students.</p>`);
}
function openEmpire() {
  const b = S.business;
  const cards = b.cards.map(c => `<div class="nl-item ${c.locked ? 'locked' : ''}"><h4>${c.icon} ${esc(c.name)} ${c.owned ? '· L' + c.level : ''}</h4><p class="nl-hint" style="margin:0">${money(c.daily)} a day${c.owned ? ' · waiting ' + money(c.pending) : ''}</p>${!c.owned ? `<button class="nl-btn mt-2" data-bbuy="${c.key}" ${c.locked || !c.can_afford ? 'disabled' : ''}>${c.locked ? 'Rank ' + c.rank : 'Open ' + money(c.cost)}</button>` : `<button class="nl-btn mt-2" data-bup="${c.key}" ${c.maxed || !c.can_afford ? 'disabled' : ''}>${c.maxed ? 'Max level' : 'Upgrade ' + money(c.upgrade_cost)}</button>`}</div>`).join('');
  openOv(head(esc(tr('business'))) + `<div style="margin-bottom:.6rem"><button class="nl-btn" data-bcol ${b.pending ? '' : 'disabled'}>Collect ${money(b.pending)}</button> <span class="nl-hint">${money(b.daily)} a day · stored up to 3 days</span></div><div class="nl-grid">${cards}</div>`);
}
const reopen = { travel: openTravel, contracts: openContracts, gist: openGist, empire: openEmpire };

/* ---------- mini-games ---------- */
// Friendly sparring: stop the glove in the green zone. Cartoon padded gloves, nobody gets hurt.
const spar = { round: 0, hits: 0, pos: 0, dir: 1, run: false, raf: 0, last: 0, msg: '' };
const ARC_SEC = { naija: '🇳🇬 Naija Life games', zone: '📚 StudyFlow Game Zone · study games that earn XP (not part of Naija Life)', classic: '📚 StudyFlow classic arcade · just for fun (not part of Naija Life)' };
function openArcade() {
  let html = head('🕹️ Naija Arcade') + '<p class="nl-hint" style="margin:0 0 .6rem">Every game on StudyFlow, in one place.</p>';
  for (const sec of Object.keys(ARC_SEC)) {
    const items = (S.arcade || []).filter(g => g.section === sec); if (!items.length) continue;
    html += `<h4 class="nl-sec">${ARC_SEC[sec]}</h4><div class="nl-grid">` + items.map(g => `<button class="nl-item nl-gamebtn" data-arc="${esc(g.id)}"><h4>${g.icon} ${esc(g.name)}</h4><span>${esc(g.blurb)}</span></button>`).join('') + '</div>';
  }
  openOv(html);
}
function openGame(g) {
  if (g.id === 'hustle' && !cutSeen('lagos')) return cutOnce('lagos', 'lagos_intro.mp4', 'Naija Life: Lagos Story', () => openGame(g));
  if (g.id !== 'hustle' && !cutSeen('exam')) return cutOnce('exam', 'exam_day.mp4', 'Exam day. You got this.', () => openGame(g));
  $('nl-panel').classList.add('wide');
  $('nl-panel').innerHTML = `<div class="nl-head"><button class="nl-btn alt" data-arc-back>← All games</button><h3 style="font-size:1rem">${g.icon} ${esc(g.name)}</h3><button class="nl-btn alt" data-close>${esc(tr('close'))}</button></div><iframe class="nl-frame" src="${g.url}?embed=1" title="${esc(g.name)}"></iframe>`;
}

/* ---------- real-time 3D boxing bout (falls back to the simple timing game when WebGL is missing) ---------- */
let fightMod = null, fightTried = false, fightLevel = 0;
function webglOk() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
async function loadFight() {
  if (fightMod) return fightMod; if (fightTried) return null; fightTried = true;
  try { const base = window.NL_STATIC || '/static/js/'; const m = await import(base + 'fight3d.js?v=3'); fightMod = await m.createFight(base.replace(/js\/$/, 'models/') + 'boxer.glb?v=1'); } catch (e) { console.error(e); fightMod = null; }
  return fightMod;
}
async function openFight() {
  if (!webglOk()) return openSpar();
  openOv(head('🥊 ' + esc(tr('spar'))) + '<p class="nl-hint">Loading the ring…</p>');
  const fm = await loadFight(); if (!fm) return openSpar();
  const o = SPAR_OPP[fightLevel % 3], fee = '₦500';
  openOv(head('🥊 ' + esc(tr('spar'))) + `<p class="nl-hint" style="margin:0 0 .5rem">Soft ring, padded gloves, no injuries. 3 rounds of 40 seconds against ${esc(o.name)}. JAB and CROSS to hit, hold BLOCK to defend, ◀ ▶ to move. Each round you win pays ₦1,000. Costs 1 move, 15 energy and a ${fee} entry.</p>
    <div id="fight-box"></div><p id="fight-msg" class="nl-hint" style="color:#fff;min-height:1.2em;margin:.4rem 0"></p><div id="fight-act"></div>`);
  $('fight-box').appendChild(fm.el); fm.resize();
  const go = await act({ type: 'spar_start' }, true); if (!go || !go.ok) { $('fight-msg').textContent = go ? go.message : 'Try again.'; return; }
  cutOnce('boxer', 'boxer_entrance.mp4', 'Fight night. Walk to the ring.', () => fm.start({ youName: S.stats.callsign || 'You', oppName: o.name, oppLook: o, level: fightLevel % 3, onEnd: async wins => {
    $('fight-msg').textContent = 'Counting the scorecards…';
    const res = await act({ type: 'spar', hits: wins }, true);
    $('fight-msg').textContent = (wins === 3 ? '🏆 Clean sweep! ' : wins ? `🥊 You won ${wins} of 3 rounds. ` : 'You lost every round this time. ') + (res ? res.message : '');
    if (wins >= 2) fightLevel++;
    if (wins >= 2) cutSession('win', 'boxing_win.mp4', 'Winner!', () => {}); else cutSession('loss', 'boxing_loss.mp4', 'Keep training. Next time.', () => {});
    $('fight-act').innerHTML = `<button class="nl-btn" id="fight-again">${esc(tr('again'))}</button>`; $('fight-again').onclick = () => openFight();
  } }));
}
let ring3d = null, ring3dTried = false;
function loadRing() {
  if (ring3dTried) return; ring3dTried = true;
  try {
    const c = document.createElement('canvas'); if (!(c.getContext('webgl2') || c.getContext('webgl'))) return;
    import((window.NL_STATIC || '/static/js/') + 'ring3d.js?v=4').then(m => { ring3d = m.createRing(); if ($('spar-cv')) renderSpar(); }).catch(() => { ring3d = null; });
  } catch (e) { ring3d = null; }
}
function openSpar() { spar.round = 0; spar.hits = 0; spar.run = false; spar.msg = ''; renderSpar(); loadRing(); }
const SPAR_OPP = [
  { name: 'Mighty Musa', trunks: '#dc2626', skin: '#8d5524', zone: .20, speed: 1.0, bulk: 1.15, beard: true },
  { name: 'Sule Thunder', trunks: '#7c3aed', skin: '#a9713d', zone: .16, speed: 1.35, bulk: 1.25, beard: true },
  { name: 'Champion Ade', trunks: '#f59e0b', skin: '#6b3f1d', zone: .12, speed: 1.7, bulk: 1.38, beard: true, belt: true },
];
const sparFx = { kind: '', t: 0, bell: 0 };
// While a punch result is on screen the ring still shows the opponent just fought.
function sparOpp() { const i = (!spar.run && sparFx.kind) ? spar.round - 1 : spar.round; return SPAR_OPP[Math.max(0, Math.min(2, i))]; }
function renderSpar() {
  const done = spar.round >= 3, o = sparOpp(), z = o.zone * 100, left = 50 - z / 2;
  const verdict = done ? (spar.hits === 3 ? '🏆 KNOCKOUT! You beat all three!' : spar.hits ? `🥊 You landed ${spar.hits} of 3 punches.` : 'No clean hits this time. Try again!') : '';
  openOv(head('🥊 ' + esc(tr('spar'))) + `<p class="nl-hint" style="margin:0 0 .5rem">Soft ring, padded gloves, no injuries. Tap PUNCH when the marker is in the green zone. 3 rounds, 3 opponents. Costs 1 move and 15 energy, entry ₦500, up to ₦3,000 prize.</p>
    ${ring3d ? '<div id="spar-cv" style="width:100%;aspect-ratio:480/260;border:1px solid #334155;background:#070b16;touch-action:manipulation"></div>' : '<canvas id="spar-cv" width="480" height="260" style="width:100%;display:block;border:1px solid #334155;background:#0b1220;touch-action:manipulation"></canvas>'}
    <div style="position:relative;height:30px;margin-top:.5rem;background:#111827;border:1px solid #334155"><div style="position:absolute;left:${left}%;width:${z}%;top:0;bottom:0;background:rgba(74,222,128,.35);border-left:2px solid #4ade80;border-right:2px solid #4ade80"></div><div id="spar-m" style="position:absolute;top:2px;bottom:2px;width:12px;left:0;background:#f5a524"></div></div>
    <p class="nl-hint" style="margin:.4rem 0 0">${esc(tr('round'))} ${Math.min(3, spar.round + (spar.run ? 1 : 0))}/3 · vs ${esc(o.name)} · ${esc(tr('hits'))}: ${spar.hits}</p>
    <p class="nl-hint" style="color:#fff;min-height:1.2em;margin:.2rem 0">${esc(done ? verdict + ' ' + spar.msg : spar.msg)}</p>
    <div style="margin-top:.4rem">${done ? `<button class="nl-btn" data-spar-start>${esc(tr('again'))}</button>` : spar.run ? `<button class="nl-btn" data-spar-go style="width:100%;padding:.9rem;font-size:1.2rem">👊 ${esc(tr('punch'))}</button>` : `<button class="nl-btn" data-spar-start style="width:100%;padding:.8rem">${esc(spar.round ? 'Next round' : tr('start'))}</button>`}</div>`);
  const cv2 = $('spar-cv'); if (cv2) { if (ring3d) cv2.appendChild(ring3d.canvas); cv2.addEventListener('pointerdown', () => { if (spar.run) sparPunch(); }); }
  loopSpar();
}
function sparBoxer(c, x, y, face, skin, trunks, glove, t, punch, hurt, o) {
  o = o || {}; const bk = o.bulk || 1, bob = Math.sin(t * 5 + (face > 0 ? 0 : 1.7)) * 3, k = hurt ? -face * 14 * hurt : 0;
  c.save(); c.translate(x + k, y + bob); c.scale(face * bk, bk);
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, 70 - bob, 30, 8, 0, 0, 7); c.fill();
  c.fillStyle = skin; c.fillRect(-14, 32, 10, 34); c.fillRect(4, 32, 10, 34);                       // legs
  c.fillStyle = '#fff'; c.fillRect(-14, 60, 10, 6); c.fillRect(4, 60, 10, 6);                       // boots
  c.fillStyle = trunks; c.fillRect(-18, 18, 36, 20); c.fillStyle = '#fff'; c.fillRect(-18, 18, 36, 3);   // trunks + waistband
  c.fillStyle = skin; c.beginPath(); c.moveTo(-20, -18); c.lineTo(20, -18); c.lineTo(16, 20); c.lineTo(-16, 20); c.closePath(); c.fill();   // torso (broad shoulders)
  c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(-1, -14, 2, 30); c.fillRect(-12, 0, 24, 2); c.fillRect(-12, 9, 24, 2);                        // abs
  if (o.belt) { c.fillStyle = '#facc15'; c.fillRect(-18, 12, 36, 7); c.fillStyle = '#fff7ae'; c.fillRect(-5, 12, 10, 7); }               // champion belt
  c.fillStyle = skin; c.beginPath(); c.arc(0, -34, 14, 0, 7); c.fill();                              // head
  if (o.beard) { c.fillStyle = '#17120e'; c.beginPath(); c.arc(0, -29, 14, 0.15, Math.PI - 0.15); c.fill(); c.fillStyle = skin; c.fillRect(-6, -30, 12, 3); }
  else { c.fillStyle = '#17120e'; c.beginPath(); c.arc(0, -38, 14, Math.PI, 0); c.fill(); }
  c.fillStyle = '#fff'; c.fillRect(4, -37, 4, 3); c.fillStyle = '#000'; c.fillRect(6, -37, 2, 3);
  const reach = punch ? 34 + 26 * punch : 12;
  c.fillStyle = skin; c.fillRect(8, -12, reach, 10);
  c.fillStyle = glove; c.beginPath(); c.arc(8 + reach + 6, -7, 12, 0, 7); c.fill();
  c.fillStyle = skin; c.fillRect(-4, -8, 16, 10); c.fillStyle = glove; c.beginPath(); c.arc(16, 1, 11, 0, 7); c.fill();
  c.restore();
}
function sparPerson(c, x, y, col, skin, up, t, i) {          // a crowd member; arms go up when the crowd cheers
  const hop = up ? Math.abs(Math.sin(t * 9 + i)) * 6 : 0; y -= hop;
  c.fillStyle = col; c.fillRect(x - 8, y + 4, 16, 18); c.fillStyle = skin; c.beginPath(); c.arc(x, y - 3, 7, 0, 7); c.fill();
  c.fillStyle = '#17120e'; c.beginPath(); c.arc(x, y - 5, 7, Math.PI, 0); c.fill();
  c.fillStyle = skin; if (up) { c.fillRect(x - 12, y - 14, 4, 18); c.fillRect(x + 8, y - 14, 4, 18); } else { c.fillRect(x - 11, y + 6, 3, 10); c.fillRect(x + 8, y + 6, 3, 10); }
}
function sparRef(c, x, y, t, wave) {
  c.save(); c.translate(x, y); const sway = Math.sin(t * 2) * 2;
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, 62, 18, 6, 0, 0, 7); c.fill();
  c.fillStyle = '#111827'; c.fillRect(-9, 30, 7, 32); c.fillRect(2, 30, 7, 32);
  for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#111' : '#fff'; c.fillRect(-12, -14 + i * 7, 24, 7); }   // striped shirt
  c.fillStyle = '#a9713d'; c.beginPath(); c.arc(sway, -26, 10, 0, 7); c.fill();
  c.fillStyle = '#17120e'; c.beginPath(); c.arc(sway, -29, 10, Math.PI, 0); c.fill();
  c.fillStyle = '#111'; c.fillRect(-6 + sway, -17, 12, 4);                                                    // bow tie
  c.fillStyle = '#a9713d'; c.fillRect(-17, -10, 5, 18);
  if (wave) { c.fillRect(12, -34 - wave * 6, 5, 30); } else { c.fillRect(12, -10, 5, 18); }                  // right arm up to declare the winner
  c.restore();
}
const CROWD = Array.from({ length: 16 }, (_, i) => ({ x: 22 + i * 29, col: ['#ef4444', '#22c55e', '#3b82f6', '#f59e0b', '#a855f7', '#ec4899'][i % 6], skin: ['#8d5524', '#a9713d', '#6b3f1d', '#c68642'][i % 4] }));
const CHANTS = ['Oya jab am!', 'Ehen! Show them!', 'Na you!', 'Dodge! Dodge!', 'Abeg hit am!', 'Champion!'];
function drawSpar(c, W2, H2, t) {
  const f = sparFx, o = sparOpp(), cheer = (f.kind === 'hit' && f.t < 1.4) || (spar.round >= 3 && spar.hits >= 2);
  const g = c.createLinearGradient(0, 0, 0, H2); g.addColorStop(0, '#1e1b4b'); g.addColorStop(1, '#0f172a'); c.fillStyle = g; c.fillRect(0, 0, W2, H2);
  c.fillStyle = '#e2e8f0'; for (let i = 0; i < 9; i++) { c.globalAlpha = .5 + .5 * Math.sin(t * 3 + i); c.fillRect(30 + i * 52, 6 + (i % 3) * 6, 3, 3); } c.globalAlpha = 1;
  CROWD.forEach((p, i) => sparPerson(c, p.x, 52 + (i % 2) * 6, p.col, p.skin, cheer, t, i));              // crowd behind the ropes
  const fy = 150; c.fillStyle = '#2a4365'; c.beginPath(); c.moveTo(40, fy); c.lineTo(W2 - 40, fy); c.lineTo(W2 - 10, H2 - 6); c.lineTo(10, H2 - 6); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 2; c.strokeRect(70, fy + 14, W2 - 140, H2 - fy - 34);
  ['#ef4444', '#f8fafc', '#3b82f6'].forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); c.moveTo(40, fy - 70 + i * 22); c.lineTo(W2 - 40, fy - 70 + i * 22); c.stroke(); });
  [40, W2 - 40].forEach(x => { c.fillStyle = '#475569'; c.fillRect(x - 6, fy - 84, 12, 90); c.fillStyle = '#ef4444'; c.fillRect(x - 6, fy - 84, 12, 12); });
  const hitA = f.kind === 'hit' ? Math.sin(Math.min(1, f.t / .4) * Math.PI) : 0, atk = (f.kind === 'hit' || f.kind === 'miss') ? Math.sin(Math.min(1, f.t / .35) * Math.PI) : 0;
  const ctr = f.kind === 'miss' ? Math.sin(Math.min(1, Math.max(0, f.t - .3) / .4) * Math.PI) : 0;       // after a miss the opponent counters
  sparRef(c, W2 / 2, fy - 50, t, spar.round >= 3 ? (spar.hits >= 2 ? 1 : 0) : 0);
  sparBoxer(c, 120, fy - 36, 1, '#a9713d', '#008751', '#16a34a', t, atk, ctr, { bulk: 1 });
  sparBoxer(c, W2 - 120, fy - 36, -1, o.skin, o.trunks, '#dc2626', t + 1, ctr, hitA, o);
  c.font = '800 13px Rajdhani,system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ffd36b'; c.fillText((S.stats.callsign || 'YOU').toUpperCase().slice(0, 12), 120, H2 - 16); c.fillText(o.name.toUpperCase(), W2 - 120, H2 - 16);
  for (let i = 0; i < 3; i++) { c.fillStyle = i < spar.hits ? '#4ade80' : 'rgba(255,255,255,.2)'; c.fillRect(W2 - 220 + i * 22, 8, 18, 8); }
  if (cheer) { const ch = CHANTS[(spar.round + spar.hits) % CHANTS.length]; c.font = '700 14px system-ui,sans-serif'; c.fillStyle = 'rgba(255,255,255,.92)'; c.textAlign = 'left'; c.fillText('📣 ' + ch, 14, 16); c.textAlign = 'center'; }
  if (spar.run && f.bell > 0) { c.globalAlpha = Math.min(1, f.bell); c.font = '900 34px Rajdhani,system-ui,sans-serif'; c.lineWidth = 5; c.strokeStyle = '#000'; const txt = '🔔 ROUND ' + (spar.round + 1); c.strokeText(txt, W2 / 2, 96); c.fillStyle = '#fde047'; c.fillText(txt, W2 / 2, 96); c.globalAlpha = 1; }
  if (f.kind && f.t < 1) {
    c.globalAlpha = 1 - f.t; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#000';
    const txt = f.kind === 'hit' ? 'POW!' : 'MISS', col = f.kind === 'hit' ? '#facc15' : '#f87171', y = 118 - f.t * 30;
    c.font = '900 40px Rajdhani,system-ui,sans-serif'; c.strokeText(txt, W2 / 2, y); c.fillStyle = col; c.fillText(txt, W2 / 2, y);
    if (f.kind === 'hit') for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, r = 24 + f.t * 46; c.fillStyle = '#fde047'; c.fillRect(W2 - 150 + Math.cos(a) * r, 96 + Math.sin(a) * r, 5, 5); }
    c.globalAlpha = 1;
  }
}
function loopSpar() {
  cancelAnimationFrame(spar.raf); spar.last = 0;
  const tick = ts => {
    const m = $('spar-m'), cv2 = $('spar-cv'); if (!m || !cv2) return;
    const dt = Math.min(.05, (ts - spar.last) / 1000 || 0); spar.last = ts;
    if (spar.run) { spar.pos += spar.dir * dt * 0.9 * sparOpp().speed; if (spar.pos > 1) { spar.pos = 1; spar.dir = -1; } if (spar.pos < 0) { spar.pos = 0; spar.dir = 1; } m.style.left = `calc(${spar.pos * 100}% - ${spar.pos * 12}px)`; }
    sparFx.t += dt; sparFx.bell = Math.max(0, sparFx.bell - dt); if (ring3d && cv2.contains(ring3d.canvas)) ring3d.frame(dt, ts / 1000, sparFx, spar, sparOpp()); else if (cv2.getContext) drawSpar(cv2.getContext('2d'), cv2.width, cv2.height, ts / 1000);
    spar.raf = requestAnimationFrame(tick);
  };
  spar.raf = requestAnimationFrame(tick);
}
async function sparStart() { if (spar.round >= 3) { spar.round = 0; spar.hits = 0; } if (spar.round === 0) { const go = await act({ type: 'spar_start' }, true); if (!go || !go.ok) { spar.msg = go ? go.message : 'Try again.'; return renderSpar(); } } spar.run = true; spar.pos = 0; spar.dir = 1; spar.msg = ''; sparFx.kind = ''; sparFx.bell = 1.2; renderSpar(); }
async function sparPunch() {
  if (!spar.run) return;
  spar.run = false;
  const z = sparOpp().zone, hit = spar.pos > .5 - z / 2 && spar.pos < .5 + z / 2;
  if (hit) spar.hits++; spar.round++;
  sparFx.kind = hit ? 'hit' : 'miss'; sparFx.t = 0;
  spar.msg = hit ? 'Clean hit! The crowd goes wild.' : 'Missed! ' + SPAR_OPP[Math.min(2, spar.round - 1)].name + ' dodged it.';
  if (spar.round >= 3) {
    const res = await act({ type: 'spar', hits: spar.hits }, true);
    spar.msg = res ? res.message : spar.msg;
  }
  const keepFx = { kind: sparFx.kind, t: sparFx.t }; renderSpar(); sparFx.kind = keepFx.kind; sparFx.t = 0;
}

// Vault heist puzzle: crack a 4-digit code (digits never repeat). A cartoon heist with fictional cash.
let vault = null;
function openVault() { vault = null; renderVault(); }
function renderVault() {
  const v = vault;
  const hist = v ? v.history.map(h => `<div class="nl-item" style="display:flex;justify-content:space-between"><b>${esc(h.guess)}</b><span>● ${h.exact} in place · ○ ${h.partial} wrong place</span></div>`).join('') : '';
  openOv(head('🏦 ' + esc(tr('vault'))) + `<p class="nl-hint" style="margin:0 0 .6rem">A cartoon heist puzzle with pretend cash. Crack the safe's 4-digit code (no digit repeats) in 6 tries. Costs 1 move. If the guards spot you, you pay a small pretend fine.</p>
    ${v && !v.over ? `<p class="nl-hint">${esc(tr('tries'))}: ${v.left}</p><div style="display:flex;gap:.5rem;margin:.4rem 0"><input id="vault-in" inputmode="numeric" maxlength="4" autocomplete="off" style="flex:1;background:#111827;border:1px solid #334155;color:#fff;padding:.5rem;font-size:1.3rem;letter-spacing:.5em;text-align:center"><button class="nl-btn" data-vault-try>${esc(tr('guess'))}</button></div>` : `<button class="nl-btn" data-vault-start>${v ? esc(tr('again')) : esc(tr('start'))}</button>`}
    <p class="nl-hint" style="color:#fff">${esc(v ? v.message || '' : '')}</p><div class="nl-chat">${hist}</div>`);
  const inp = $('vault-in'); if (inp) { inp.focus(); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); vaultTry(); } e.stopPropagation(); }); }
}
async function vaultStart() {
  const res = await act({ type: 'vault_start' }, true);
  if (!res || !res.ok) { toast(res ? res.message : 'Try again.', true); return; }
  vault = { history: [], left: res.vault.left, over: false, message: res.message }; renderVault();
}
async function vaultTry() {
  const inp = $('vault-in'); const g = inp ? inp.value.trim() : '';
  if (!/^\d{4}$/.test(g) || new Set(g).size !== 4) { toast('Enter 4 different digits.', true); return; }
  const res = await act({ type: 'vault_guess', guess: g }, true);
  if (!res) return;
  if (!res.vault) { toast(res.message, true); return; }
  vault = { history: res.vault.history, left: res.vault.left, over: res.vault.over, message: res.message }; renderVault();
}

let ovKind = null;
const ovMode = () => ($('nl-panel').textContent.includes('Checkout') ? 'pay' : 'browse');
$('nl-panel').addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-close')) return closeOv();
  if (t.hasAttribute('data-arc-back')) { $('nl-panel').classList.remove('wide'); return openArcade(); }
  if (t.dataset.arc) {
    const g = (S.arcade || []).find(x => x.id === t.dataset.arc); if (!g) return;
    if (g.id === 'spar') return openFight();
    if (g.id === 'vault') return openVault();
    return openGame(g);
  }
  if (t.hasAttribute('data-track')) { setTrack(t.dataset.track); return openMap(); }
  if (t.dataset.set) { const w = t.dataset.set; if (w === 'lang') { const i = LANGS.findIndex(l => l[0] === lang); lang = LANGS[(i + 1) % LANGS.length][0]; try { localStorage.setItem('nl-lang', lang); } catch (x) { /* ignore */ } applyLang(); hudSig = ''; updateGoal(); return openSettings(); } if (w === 'view') { toggleView(); return openSettings(); } if (w === 'full') { closeOv(); return toggleFull(); } }
  if (t.dataset.zone) { travelZone = t.dataset.zone; return openTravel(); }
  if (t.dataset.bk) { const k = t.dataset.bk, q = Math.max(0, Math.min(10, (basket[k] || 0) + Number(t.dataset.bd))); if (q) basket[k] = q; else delete basket[k]; return renderShop(ovMode()); }
  if (t.hasAttribute('data-pay')) { const items = Object.entries(basket).map(([key, qty]) => ({ key, qty })); const res = await act({ type: 'shop_checkout', store: 'supermarket', items }); if (res && res.ok) { basket = {}; openBag(); } else renderShop('pay'); return; }
  if (t.hasAttribute('data-int-exit')) { closeOv(); return leaveInterior(); }
  if (t.dataset.intZ !== undefined && interiorMod && inInt) { const z = interiorMod.def.zones[Number(t.dataset.intZ)]; closeOv(); if (z) interiorMod.goTo(z.x, z.z, () => setTimeout(interiorInteract, 200)); return; }
  if (t.dataset.eat) { await act({ type: 'item_use', key: t.dataset.eat }); return openBag(); }
  let body = null, keep = null;
  if (t.dataset.travel) { body = { type: 'travel', place: t.dataset.travel, mode: t.dataset.mode }; }
  else if (t.dataset.claim) { body = { type: 'claim', key: t.dataset.claim }; keep = openContracts; }
  else if (t.dataset.gist) { body = { type: 'gist', key: t.dataset.gist }; }
  else if (t.hasAttribute('data-bcol')) { body = { type: 'biz_collect' }; keep = openEmpire; }
  else if (t.dataset.bbuy) { body = { type: 'biz_buy', key: t.dataset.bbuy }; keep = openEmpire; }
  else if (t.dataset.bup) { body = { type: 'biz_upgrade', key: t.dataset.bup }; keep = openEmpire; }
  if (t.hasAttribute('data-spar-go')) return sparPunch();
  if (t.hasAttribute('data-spar-start')) return sparStart();
  if (t.hasAttribute('data-vault-start')) return vaultStart();
  if (t.hasAttribute('data-vault-try')) return vaultTry();
  if (!body) return;
  const res = await act(body);
  if (keep) keep(); else if (res && res.ok) closeOv(); else if (body.type === 'travel') openTravel();
});

/* ---------- drawing ---------- */
function shade(hex, f) { const n = parseInt(hex.slice(1), 16); const c = k => Math.max(0, Math.min(255, Math.round(((n >> k) & 255) * f))); return `rgb(${c(16)},${c(8)},${c(0)})`; }
function drawGround() {
  const g = GROUND[S.place.zone] || GROUND.sw;
  ctx.fillStyle = g[0]; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = g[1];
  const r = rng('g' + S.place.key);
  for (let i = 0; i < 520; i++) { const x = r() * W, y = r() * H; ctx.fillRect(x, y, 14 + r() * 26, 3 + r() * 4); }
  ctx.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 260; i++) ctx.fillRect(r() * W, r() * H, 3, 3);
  // roads
  ctx.fillStyle = '#2b2f36';
  ROAD_Y.forEach(y => ctx.fillRect(0, y - ROAD / 2, W, ROAD)); ROAD_X.forEach(x => ctx.fillRect(x - ROAD / 2, 0, ROAD, H));
  ctx.fillStyle = '#3a3f48';
  ROAD_Y.forEach(y => { ctx.fillRect(0, y - ROAD / 2 - 4, W, 4); ctx.fillRect(0, y + ROAD / 2, W, 4); }); ROAD_X.forEach(x => { ctx.fillRect(x - ROAD / 2 - 4, 0, 4, H); ctx.fillRect(x + ROAD / 2, 0, 4, H); });
  ctx.fillStyle = '#f5d76e';
  ROAD_Y.forEach(y => { for (let x = 0; x < W; x += 70) ctx.fillRect(x, y - 2, 36, 4); }); ROAD_X.forEach(x => { for (let y = 0; y < H; y += 70) ctx.fillRect(x - 2, y, 4, 36); });
  // plaza
  const pg = ctx.createRadialGradient(PLAZA.x, PLAZA.y, 20, PLAZA.x, PLAZA.y, PLAZA.r);
  pg.addColorStop(0, '#d8cfae'); pg.addColorStop(1, '#a89f7d');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(PLAZA.x, PLAZA.y, PLAZA.r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 6; ctx.stroke();
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawBuilding(b) {
  const tone = TONE[b.tone || 'spot'], x = b.x, y = b.y, w = b.w, h = b.h;
  const isNear = near && near.type === 'b' && near.b === b, blocked = !!b.blocked;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x + 20, y + h / 2 + 4, w / 2 + 16, 18, 0, 0, 7); ctx.fill();
  const wall = ctx.createLinearGradient(0, y - 40, 0, y + h / 2); wall.addColorStop(0, '#efe6d2'); wall.addColorStop(1, '#cfc3a6');
  ctx.fillStyle = wall; ctx.fillRect(x - w / 2, y - 40, w, h / 2 + 40 - 0);
  ctx.fillStyle = tone[0]; roundRect(x - w / 2 - 10, y - h / 2, w + 20, 44, 8); ctx.fill();
  ctx.fillStyle = tone[1]; ctx.fillRect(x - w / 2 - 10, y - h / 2 + 34, w + 20, 10);
  ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x - w / 2, y - h / 2 + 6, w, 4);
  ctx.fillStyle = '#7dd3fc';
  [-70, -38, 38, 70].forEach(dx => { ctx.fillRect(x + dx - 11, y - 20, 22, 26); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x + dx - 11, y - 20, 22, 6); ctx.fillStyle = '#7dd3fc'; });
  ctx.fillStyle = '#3b2a1c'; roundRect(x - 20, y + 4, 40, h / 2 - 4, 4); ctx.fill();
  ctx.fillStyle = '#f5d76e'; ctx.fillRect(x + 10, y + 30, 4, 4);
  // awning stripes
  for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#fff' : tone[0]; ctx.fillRect(x - 56 + i * 14, y - 2, 14, 8); }
  // sign
  const label = bname(b), sw = Math.min(190, Math.max(120, label.length * 11 + 50));
  ctx.fillStyle = 'rgba(8,10,22,.92)'; roundRect(x - sw / 2, y - h / 2 - 46, sw, 38, 8); ctx.fill();
  ctx.strokeStyle = blocked ? '#f87171' : tone[0]; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.font = '22px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
  ctx.fillText(b.icon, x - sw / 2 + 10, y - h / 2 - 26);
  ctx.font = '800 15px Rajdhani,"Arial Narrow",system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(label.toUpperCase().slice(0, 18), x - sw / 2 + 42, y - h / 2 - 26);
  if (blocked) { ctx.fillStyle = 'rgba(15,23,42,.35)'; ctx.fillRect(x - w / 2 - 10, y - h / 2, w + 20, h + 6); }
  if (isNear) { const a = .35 + .25 * Math.sin(T * 6); ctx.strokeStyle = `rgba(190,242,100,${a + .3})`; ctx.lineWidth = 4; roundRect(x - 52, y + h / 2 + 4, 104, 54, 12); ctx.stroke(); }
  else { ctx.fillStyle = 'rgba(245,165,36,.22)'; roundRect(x - 52, y + h / 2 + 4, 104, 54, 12); ctx.fill(); }
}
function drawFlag() {
  const x = PLAZA.x, y = PLAZA.y;
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x + 10, y + 30, 40, 12, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#7b6a4a'; roundRect(x - 30, y + 8, 60, 24, 6); ctx.fill();
  ctx.fillStyle = '#cbd5e1'; ctx.fillRect(x - 3, y - 110, 6, 124);
  const wave = Math.sin(T * 3) * 4;
  ctx.fillStyle = '#008751'; ctx.fillRect(x + 3, y - 108, 26, 36 + wave / 4); ctx.fillStyle = '#fff'; ctx.fillRect(x + 29, y - 108, 26, 36 + wave / 4); ctx.fillStyle = '#008751'; ctx.fillRect(x + 55, y - 108, 26, 36 + wave / 4);
}
function drawMonument() {
  const m = scene.lm; if (!m) return drawFlag();
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(m.x + 12, m.y + 36, 62, 18, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#7b6a4a'; roundRect(m.x - 44, m.y + 4, 88, 36, 8); ctx.fill();
  ctx.fillStyle = '#e6dcc0'; roundRect(m.x - 34, m.y - 40, 68, 50, 8); ctx.fill();
  ctx.font = '38px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(m.icon, m.x, m.y - 14);
  ctx.font = '800 13px Rajdhani,system-ui,sans-serif'; const tw = Math.min(240, m.label.length * 8 + 28);
  ctx.fillStyle = 'rgba(8,10,22,.9)'; roundRect(m.x - tw / 2, m.y - 82, tw, 26, 7); ctx.fill(); ctx.strokeStyle = m.stamped ? '#a3e635' : '#f5a524'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillText((m.label.toUpperCase()).slice(0, 28) + (m.stamped ? ' ★' : ''), m.x, m.y - 69);
}
function drawTree(t) {
  const s = t.s;
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(t.x + 8, t.y + 4, 26 * s, 9 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#6b4a2a'; ctx.fillRect(t.x - 4 * s, t.y - 52 * s, 8 * s, 56 * s);
  if (scene.north) { ctx.fillStyle = '#6b8a2f'; ctx.beginPath(); ctx.ellipse(t.x, t.y - 58 * s, 40 * s, 14 * s, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#7ea23a'; ctx.beginPath(); ctx.ellipse(t.x - 8 * s, t.y - 62 * s, 22 * s, 8 * s, 0, 0, 7); ctx.fill(); }
  else { ctx.fillStyle = '#1f7a3a'; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3; ctx.save(); ctx.translate(t.x, t.y - 52 * s); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(22 * s, 0, 26 * s, 6 * s, 0, 0, 7); ctx.fill(); ctx.restore(); } ctx.fillStyle = '#7a4b22'; ctx.beginPath(); ctx.arc(t.x, t.y - 50 * s, 4 * s, 0, 7); ctx.fill(); }
}
function person(x, y, step, dir, skin, shirt, moving, isPlayer) {
  const s = isPlayer ? 1.5 : 1.2, sw = moving ? Math.sin(step) * 6 : 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * s, s);
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 2, 13, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#1e293b'; ctx.fillRect(-7, -18, 6, 18 + sw / 2); ctx.fillRect(1, -18, 6, 18 - sw / 2);
  ctx.fillStyle = shirt; roundRect(-10, -42, 20, 26, 5); ctx.fill();
  ctx.fillStyle = skin; ctx.fillRect(-14, -40 + sw / 3, 5, 15); ctx.fillRect(9, -40 - sw / 3, 5, 15);
  ctx.beginPath(); ctx.arc(0, -50, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#17120e'; ctx.beginPath(); ctx.arc(0, -53, 9, Math.PI, 0); ctx.fill();
  if (isPlayer) { ctx.fillStyle = '#fff'; ctx.fillRect(-10, -30, 20, 4); }
  ctx.restore();
}
function drawVehicle(v) {
  const x = v.axis === 'x' ? v.pos : v.lane, y = v.axis === 'x' ? v.lane : v.pos;
  ctx.save(); ctx.translate(x, y); if (v.axis === 'y') ctx.rotate(Math.PI / 2); if (v.speed < 0) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-48, 14, 100, 10);
  if (v.kind === 'danfo') { ctx.fillStyle = '#f9c80e'; roundRect(-60, -28, 120, 44, 8); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(-60, -6, 120, 8); ctx.fillStyle = '#bfe6ff'; for (let i = 0; i < 4; i++) ctx.fillRect(-50 + i * 26, -22, 20, 13); }
  else if (v.kind === 'okada') { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-18, 8, 9, 0, 7); ctx.arc(18, 8, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#dc2626'; roundRect(-20, -6, 40, 10, 4); ctx.fill(); ctx.fillStyle = '#0e7490'; ctx.fillRect(-8, -24, 10, 18); ctx.fillStyle = '#8d5524'; ctx.beginPath(); ctx.arc(-3, -29, 6, 0, 7); ctx.fill(); }
  else if (v.kind === 'keke') { ctx.fillStyle = '#16a34a'; roundRect(-30, -24, 60, 36, 8); ctx.fill(); ctx.fillStyle = '#facc15'; ctx.fillRect(-30, -4, 60, 6); }
  else { ctx.fillStyle = '#e5e7eb'; roundRect(-44, -22, 88, 34, 9); ctx.fill(); ctx.fillStyle = '#0ea5e9'; ctx.fillRect(-26, -18, 40, 12); }
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-34, 16, 9, 0, 7); ctx.arc(34, 16, 9, 0, 7); ctx.fill();
  ctx.restore();
}
function bubble(text, x, y) {
  ctx.font = '600 14px system-ui,sans-serif'; const w = Math.min(260, ctx.measureText(text).width + 22);
  ctx.fillStyle = 'rgba(255,255,255,.96)'; roundRect(x - w / 2, y - 30, w, 28, 10); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 6, y - 3); ctx.lineTo(x, y + 6); ctx.lineTo(x + 6, y - 3); ctx.fill();
  ctx.fillStyle = '#0f172a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text.slice(0, 38), x, y - 16);
}
function daylight() {
  const h = gameHour();
  if (h >= 7 && h < 17.5) return 0;
  if (h >= 17.5 && h < 19.5) return (h - 17.5) / 2 * .5;
  if (h >= 5.5 && h < 7) return (7 - h) / 1.5 * .5;
  return .5;
}

/* ---------- 3D town (falls back to the flat 2D town when WebGL or the models are unavailable) ---------- */
let town3d = null, town3dTried = false, lastDt = .016;
function town3dInfo() {
  return { W, H, north: scene.north, lm: S.landmark ? S.landmark.label : '', event: S.event.key, scen: scene.scen, roadX: ROAD_X, roadY: ROAD_Y, plaza: PLAZA, ground: GROUND[S.place.zone] || GROUND.sw, trees: scene.trees, veh: scene.veh,
    blds: scene.blds.map(b => ({ x: b.x, y: b.y, h: b.h, kind: b.kind, key: b.key, label: b.label, name: bname(b), col: (TONE[b.tone || 'spot'] || TONE.spot)[0] })),
    npcs: npcs.map(n => { n.shirtCol = `hsl(${n.hue},55%,48%)`; return n; }) };
}
function loadTown3d() {
  if (town3dTried || /[?&]flat=1/.test(location.search)) return; town3dTried = true;
  if (!webglOk()) return;
  const base = window.NL_STATIC || '/static/js/', mdl = base.replace(/js\/$/, 'models/');
  import(base + 'town3d.js?v=15').then(m => m.createTown(mdl + 'town.glb?v=1', mdl + 'boxer.glb?v=1')).then(t => {
    if (/[?&]force3d=1/.test(location.search)) t.noGuard = true; t.build(town3dInfo()); t.view = viewMode; stage.insertBefore(t.canvas, cv); town3d = t; document.body.classList.add('nl-3d'); syncHudMode();
  }).catch(e => { console.error('3D town unavailable, using flat town', e); town3d = null; });
}
let pillBoxes = null;
function pill(label, icon, x, y, col, locked) {
  const sw = Math.min(190, Math.max(112, label.length * 10 + 46)), h = 30;
  if (pillBoxes) { if (pillBoxes.some(r => Math.abs(r.x - x) < (r.w + sw) / 2 && Math.abs(r.y - y) < h + 2)) return; pillBoxes.push({ x, y, w: sw }); }
  ctx.fillStyle = 'rgba(8,10,22,.92)'; roundRect(x - sw / 2, y - h / 2, sw, h, 8); ctx.fill();
  ctx.strokeStyle = locked ? '#f87171' : col; ctx.lineWidth = 2; ctx.stroke();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = '18px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; ctx.fillStyle = '#fff';
  ctx.fillText(locked ? '🔒' : icon, x - sw / 2 + 8, y + 1);
  ctx.font = '800 14px Rajdhani,"Arial Narrow",system-ui,sans-serif'; ctx.fillText(label.toUpperCase().slice(0, 18), x - sw / 2 + 34, y + 1);
}
function render3d() {
  if (town3d.slow) { console.warn('3D town too slow here, using flat town'); const t = town3d; town3d = null; t.canvas.remove(); document.body.classList.remove('nl-3d'); t.dispose(); return render(); }
  const rect = stage.getBoundingClientRect(), dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, rect.width, rect.height);
  const nb = near && near.type === 'b' ? scene.blds.indexOf(near.b) : -1;
  town3d.frame({ w: rect.width, h: rect.height, cam, P, room: !!room, dark: room ? 0 : daylight(), hour: gameHour(), nearB: nb, T, dt: lastDt, shift: !!keys.Shift || runOn });
  const st = streetOn() && !room, pj = town3d.project, onScreen = q => !q.behind && q.x > -120 && q.x < rect.width + 120 && q.y > -60 && q.y < rect.height + 60;
  const gk = room ? null : goalBuilding();
  if (room) {
    for (const it of room.spec.items) { const q = pj(it.x, it.y, 2.2); pill(it.label, it.icon, q.x, q.y, '#f5a524', false); }
    const qx = pj(room.spec.exit.x, room.spec.exit.y, 2.6); pill('Exit', '🚪', qx.x, qx.y, '#94a3b8', false);
  } else {
    // Nearest signs first; a sign that would overlap one already drawn (or sit under the phone HUD) is skipped, except the goal building.
    const phone = rect.width < 700; pillBoxes = [];
    const order = scene.blds.map(b => ({ b, d: b === gk ? -1 : Math.hypot(P.x - b.x, P.y - b.y) })).sort((a, c) => a.d - c.d);
    for (const { b } of order) { if (st && Math.hypot(P.x - b.x, P.y - b.y) > 1000 && b !== gk) continue; const q = pj(b.x, b.y + b.h / 2, 3.6); if (!onScreen(q)) continue; if (phone && b !== gk && q.y < 170) continue; pill(bname(b), b.icon, q.x, q.y, b === gk ? '#fde047' : (TONE[b.tone || 'spot'] || TONE.spot)[0], !!b.blocked); }
    pillBoxes = null;
  }
  const m = scene.lm; if (m) { const q = pj(m.x, m.y, 4.9); if (onScreen(q)) { ctx.font = '800 13px Rajdhani,system-ui,sans-serif'; const tw = Math.min(240, m.label.length * 8 + 28);
    ctx.fillStyle = 'rgba(8,10,22,.9)'; roundRect(q.x - tw / 2, q.y - 13, tw, 26, 7); ctx.fill(); ctx.strokeStyle = m.stamped ? '#a3e635' : '#f5a524'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.icon + ' ' + (m.label.toUpperCase()).slice(0, 26) + (m.stamped ? ' ★' : ''), q.x, q.y + 1); } }
  for (const n of npcs) { const q = pj(n.x, n.y, 1.95); if (!onScreen(q)) continue;
    if (near && near.type === 'npc' && near.n === n) { ctx.font = '22px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💬', q.x, q.y - 12 - Math.abs(Math.sin(T * 5)) * 5); }
    if (n.sayT > 0) bubble(n.say, Math.max(95, Math.min(rect.width - 95, q.x)), q.y - 4); }
  const q = pj(P.x, P.y, 1.9); const nm = (S.stats.callsign || '').toUpperCase().slice(0, 14);
  if (nm) { ctx.font = '800 13px Rajdhani,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(nm, q.x, q.y - 6); ctx.fillStyle = '#bef264'; ctx.fillText(nm, q.x, q.y - 6); }
  for (const f of floaters) { ctx.globalAlpha = Math.max(0, 1 - f.t / 1.8); ctx.font = '900 22px Rajdhani,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)'; const fy = q.y - 28 - f.t * 40; ctx.strokeText(f.text, q.x, fy); ctx.fillStyle = f.color; ctx.fillText(f.text, q.x, fy); ctx.globalAlpha = 1; }
  if (!room) renderMini();
}
function render() {
  if (town3d) return render3d();
  const rect = stage.getBoundingClientRect(), dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  if (rect.height > rect.width) { vw = 600; scale = cw / vw; vh = ch / scale; } else { vh = rect.height < 480 ? 520 : 640; scale = ch / vh; vw = cw / scale; }
  ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.imageSmoothingQuality = 'high';
  const cx = Math.max(0, Math.min(W - vw, cam.x - vw / 2)), cy = Math.max(0, Math.min(H - vh, cam.y - vh / 2));
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, vw, vh);
  ctx.save(); ctx.translate(-cx, -cy);
  drawGround();
  scene.veh.forEach(drawVehicle);
  (scene.scen || []).forEach(drawScen);
  const items = [];
  scene.blds.forEach(b => items.push({ y: b.y + b.h / 2, d: () => drawBuilding(b) }));
  scene.trees.forEach(t => items.push({ y: t.y, d: () => drawTree(t) }));
  items.push({ y: PLAZA.y + 40, d: drawMonument });
  npcs.forEach(n => items.push({ y: n.y, d: () => { person(n.x, n.y, n.step, n.tx < n.x ? -1 : 1, n.skin, `hsl(${n.hue},55%,48%)`, Math.hypot(n.tx - n.x, n.ty - n.y) > 6, false); if (n.sayT > 0) bubble(n.say, n.x, n.y - 80); } }));
  items.push({ y: P.y, d: () => { person(P.x, P.y, P.step, P.dir, '#a9713d', '#008751', P.moving, true); ctx.font = '800 13px Rajdhani,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const nm = (S.stats.callsign || '').toUpperCase().slice(0, 16); const tw = ctx.measureText(nm).width + 16; ctx.fillStyle = 'rgba(8,10,22,.8)'; roundRect(P.x - tw / 2, P.y - 104, tw, 20, 6); ctx.fill(); ctx.fillStyle = '#ffd36b'; ctx.fillText(nm, P.x, P.y - 94); } });
  items.sort((a, b) => a.y - b.y).forEach(i => i.d());
  floaters.forEach(f => { ctx.globalAlpha = Math.max(0, 1 - f.t / 1.8); ctx.font = '900 22px Rajdhani,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); ctx.globalAlpha = 1; });
  // night
  const dark = daylight();
  ctx.restore();
  if (dark > 0) {
    ctx.fillStyle = `rgba(10,16,48,${dark})`; ctx.fillRect(0, 0, vw, vh);
    ctx.globalCompositeOperation = 'lighter';
    scene.blds.forEach(b => { const sx = b.x - cx, sy = b.y + b.h / 2 - cy; if (sx > -200 && sx < vw + 200 && sy > -200 && sy < vh + 200) { const g = ctx.createRadialGradient(sx, sy, 5, sx, sy, 130); g.addColorStop(0, `rgba(255,200,90,${dark * .55})`); g.addColorStop(1, 'rgba(255,200,90,0)'); ctx.fillStyle = g; ctx.fillRect(sx - 130, sy - 130, 260, 260); } });
    ctx.globalCompositeOperation = 'source-over';
  }
  renderMini();
}
function paintMap(c, pulse) {
  c.fillStyle = (GROUND[S.place.zone] || GROUND.sw)[0]; c.fillRect(0, 0, W, H);
  c.fillStyle = '#2b2f36'; ROAD_Y.forEach(y => c.fillRect(0, y - ROAD / 2, W, ROAD)); ROAD_X.forEach(x => c.fillRect(x - ROAD / 2, 0, ROAD, H));
  c.fillStyle = '#d9cfae'; c.beginPath(); c.arc(PLAZA.x, PLAZA.y, PLAZA.r, 0, 7); c.fill();
  const g = goalBuilding();
  scene.blds.forEach(b => { c.fillStyle = TONE[b.tone || 'spot'][0]; c.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h); });
  if (scene.lm) { c.fillStyle = '#fff'; c.beginPath(); c.arc(scene.lm.x, scene.lm.y, 26, 0, 7); c.fill(); }
  if (g) { c.strokeStyle = '#fde047'; c.lineWidth = 16; c.beginPath(); c.arc(g.x, g.y + g.h / 2 + 34, 46 + 10 * Math.sin(pulse * 4), 0, 7); c.stroke(); c.fillStyle = '#fde047'; c.beginPath(); c.arc(g.x, g.y + g.h / 2 + 34, 20, 0, 7); c.fill(); }
}
function renderMini() {
  const w = mini.width, h = mini.height, R = 620, sc = (w / 2) / R, yaw = streetOn() ? town3d.yaw : 0;
  mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, w, h); mctx.fillStyle = '#0b1220'; mctx.fillRect(0, 0, w, h);
  mctx.save(); mctx.translate(w / 2, h / 2); mctx.rotate(yaw); mctx.scale(sc, sc); mctx.translate(-P.x, -P.y); paintMap(mctx, T); mctx.restore();
  // arrow for the player (the map turns with the camera, so "up" is always where you look)
  mctx.fillStyle = '#38bdf8'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 3; mctx.beginPath(); mctx.moveTo(w / 2, h / 2 - 15); mctx.lineTo(w / 2 + 11, h / 2 + 11); mctx.lineTo(w / 2, h / 2 + 5); mctx.lineTo(w / 2 - 11, h / 2 + 11); mctx.closePath(); mctx.fill(); mctx.stroke();
  // north marker and an arrow to the goal when it is off the map
  mctx.font = '800 22px Rajdhani,system-ui,sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
  mctx.fillStyle = '#fff'; mctx.strokeStyle = 'rgba(0,0,0,.8)'; mctx.lineWidth = 4; const nx = w / 2 + Math.sin(yaw) * (w / 2 - 16), ny = h / 2 - Math.cos(yaw) * (h / 2 - 16); mctx.strokeText('N', nx, ny); mctx.fillText('N', nx, ny);
  const g = goalBuilding();
  if (g) { const vx = g.x - P.x, vy = g.y + g.h / 2 + 34 - P.y, c = Math.cos(yaw), sn = Math.sin(yaw), rx = vx * c - vy * sn, ry = vx * sn + vy * c, d = Math.hypot(rx, ry) * sc;
    if (d > w / 2 - 14) { const k = (w / 2 - 14) / d; mctx.fillStyle = '#fde047'; mctx.strokeStyle = '#000'; mctx.lineWidth = 3; mctx.beginPath(); mctx.arc(w / 2 + rx * sc * k, h / 2 + ry * sc * k, 9, 0, 7); mctx.fill(); mctx.stroke(); } }
}

/* ---------- Naija Life 2.0 HUD: goal, map, settings, run, camera buttons ---------- */
function goalBuilding() {
  if (!scene || !S) return null;
  let b = trackKey ? scene.blds.find(x => x.key === trackKey) : null;
  if (!b) { const s = S.stats, want = s.energy < 35 ? 'rest' : s.hunger < 40 ? 'food' : 'lecture'; b = scene.blds.find(x => x.key === want) || null; }
  return b;
}
function goalReason() { if (trackKey) return tr2('tracking'); const s = S.stats; return s.energy < 35 ? tr2('goalRest') : s.hunger < 40 ? tr2('goalEat') : tr2('goalStudy'); }
const TX2 = { tracking: 'Tracking', goalRest: 'You are tired', goalEat: 'You are hungry', goalStudy: 'Next goal' };
const tr2 = k => TX2[k] || k;
let goalT = 0, hudSig = '';
function updateGoal() {
  if (!S || !scene) return;
  const g = goalBuilding(), d = new Date(), h = gameHour(), hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60);
  const sig = [g && g.key, g && Math.round(Math.hypot(P.x - g.x, P.y - (g.y + g.h / 2 + 34)) / K3), trackKey, hh, mm, S.stats.energy, S.stats.hunger, lang].join('|');
  if (sig === hudSig) return; hudSig = sig;
  $('h-clock').textContent = `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'} · ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]}`;
  if (!g) { $('h-goal').style.display = 'none'; return; }
  $('h-goal').style.display = '';
  $('g-tag').textContent = goalReason(); $('g-name').textContent = bname(g); $('g-hint').textContent = (g.blocked || g.hint || '').slice(0, 60);
  const m = Math.round(Math.hypot(P.x - g.x, P.y - (g.y + g.h / 2 + 34)) / K3); $('g-dist').textContent = m < 6 ? 'You are here · press E' : `📍 ${m} m`;
}
const K3 = 30;   // game pixels per metre (same as K in town3d.js)
function setTrack(k) { trackKey = k || ''; try { if (trackKey) localStorage.setItem('nl-track', trackKey); else localStorage.removeItem('nl-track'); } catch (e) { /* ignore */ } hudSig = ''; updateGoal(); }
function syncHudMode() { const st = streetOn(); $('nl-rotl').style.display = $('nl-rotr').style.display = st ? '' : 'none'; hudSig = ''; }
function toggleView() {
  if (!town3d) return toast('Camera views need the 3D town.', true);
  viewMode = viewMode === 'street' ? 'top' : 'street'; town3d.view = viewMode; if (viewMode === 'top') { town3d.yaw = town3d.yawTarget = 0; }
  try { localStorage.setItem('nl-view', viewMode); } catch (e) { /* ignore */ } syncHudMode();
}
function openMap() {
  const g = goalBuilding();
  const rows = scene.blds.map(b => ({ b, d: Math.round(Math.hypot(P.x - b.x, P.y - (b.y + b.h / 2 + 34)) / K3) })).sort((a, c) => a.d - c.d);
  openOv(head('🗺️ Map') + `<canvas id="nl-bigmap" width="${Math.round(W / 3.4)}" height="${Math.round(H / 3.4)}"></canvas>` +
    `<p class="nl-hint">Tap a place on the map or in the list to track it. The yellow ring is your goal.</p><div class="nl-maplist">${rows.map(({ b, d }) => `<button class="nl-btn ${b === g ? '' : 'alt'}" data-track="${esc(b.key)}">${b.icon} ${esc(bname(b))} · ${d} m</button>`).join('')}<button class="nl-btn alt" data-track="">Auto goal</button></div>`);
  const cvm = $('nl-bigmap'), c = cvm.getContext('2d'), k = cvm.width / W;
  c.save(); c.scale(k, k); paintMap(c, 0); c.restore();
  c.font = '18px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; scene.blds.forEach(b => c.fillText(b.icon, b.x * k, b.y * k));
  c.fillStyle = '#38bdf8'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(P.x * k, P.y * k, 6, 0, 7); c.fill(); c.stroke();
  cvm.addEventListener('click', e => { const r = cvm.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H; let best = null, bd = 1e9; scene.blds.forEach(b => { const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; } }); if (best && bd < 180) { setTrack(best.key); openMap(); } });
}
function openSettings() {
  const L = LANGS.find(l => l[0] === lang) || LANGS[0];
  openOv(head('⚙️ Settings') + `<div class="nl-grid"><button class="nl-btn alt" data-set="lang">🌍 Language: ${esc(L[1])}</button>` +
    (town3d ? `<button class="nl-btn alt" data-set="view">🎥 Camera: ${viewMode === 'street' ? 'behind you' : 'from above'}</button>` : '') +
    `<button class="nl-btn alt" data-set="full">⛶ Full screen</button></div><p class="nl-hint">Camera: Q and R, or drag on the screen, turns it. V switches the view.</p>`);
}
$('h-goal').addEventListener('click', () => { if (!busy && !inInt) openMap(); });
$('nl-gear').addEventListener('click', () => { if (!busy) openSettings(); });
$('nl-lcol').addEventListener('click', e => {
  const t = e.target.closest('button[data-go]'); if (!t || busy || inInt) return;
  ({ bag: openBag, jobs: openContracts, games: openArcade, travel: openTravel, map: openMap })[t.dataset.go]();
});
$('nl-run').addEventListener('click', () => { runOn = !runOn; $('nl-run').classList.toggle('on', runOn); $('nl-run').setAttribute('aria-pressed', String(runOn)); });
[['nl-rotl', 'q'], ['nl-rotr', 'r']].forEach(([id, k]) => { const el = $(id); el.addEventListener('pointerdown', e => { keys[k] = true; el.setPointerCapture(e.pointerId); }); const up = () => { keys[k] = false; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
(() => {   // drag on the world to turn the camera
  let id = null, lx = 0;
  cv.addEventListener('pointerdown', e => { if (!streetOn() || inInt) return; id = e.pointerId; lx = e.clientX; try { cv.setPointerCapture(id); } catch (x) { /* ignore */ } });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== id || !streetOn()) return; const dx = e.clientX - lx; lx = e.clientX; town3d.yawTarget += dx * .006; });
  const end = e => { if (e.pointerId === id) id = null; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
})();

/* ---------- walkable interiors (static/js/interior3d.js). Falls back to the old one-tap action if WebGL or the models fail. ---------- */
const INTERIOR_FOR = { hustle: 'market', rest: 'hostel', comedy_super: 'supermarket', mm_castle: 'lodge', seet: 'lecture', sict: 'lecture', auwal_lib: 'library',
  hostel_a: 'hostelblock', hostel_b: 'hostelblock', old_boys: 'hostelblock', new_boys: 'hostelblock', girls_hostel: 'hostelblock', bosso_hostel_1: 'hostelblock', bosso_hostel_2: 'hostelblock' };   // town building action key -> interior in interior3d.js DEFS
let interiorMod = null, interiorTried = false, inInt = null, intB = null, basket = {};
async function loadInterior() {
  if (interiorMod) return interiorMod; if (interiorTried || !webglOk() || /[?&]flat=1/.test(location.search)) return null; interiorTried = true;
  try { const base = window.NL_STATIC || '/static/js/', mdl = base.replace(/js\/$/, 'models/'); const m = await import(base + 'interior3d.js?v=8'); interiorMod = await m.createInteriors(mdl + 'furniture.glb?v=1', mdl + 'boxer.glb?v=1'); } catch (e) { console.error('Interiors unavailable', e); interiorMod = null; }
  return interiorMod;
}
async function enterInterior(k, b) {
  if (busy || inInt) return true;
  toast('Opening the door…'); const m = await loadInterior(); if (!m) return false;
  intB = b || null;
  // a place with its own name gets its own copy of the shared room, so the sign and the leave button carry its name
  if (b && b.key !== 'hustle' && b.key !== 'rest') { const id = k + '@' + b.key; m.DEFS[id] = { ...m.DEFS[k], title: bname(b), sign: b.icon + ' ' + bname(b).toUpperCase() }; k = id; }
  const fade = $('nl-fade'); fade.classList.add('on'); await new Promise(r => setTimeout(r, 450));          // the door closes behind you
  closeOv(); stage.insertBefore(m.canvas, stage.firstChild.nextSibling); m.enter(k); inInt = k; basket = {};
  stage.classList.add('nl-in'); $('nl-prompt').style.display = 'none'; $('nl-leave').style.display = 'block'; $('nl-leave').textContent = '⬅ ' + m.DEFS[k].title;
  if (m.noGuard === undefined && /[?&]force3d=1/.test(location.search)) m.noGuard = true;
  setTimeout(() => fade.classList.remove('on'), 150);
  setTimeout(() => { if (inInt === k) openWelcome(k); }, 1000);                                           // someone welcomes you
  return true;
}
function leaveInterior() {
  if (!inInt) return; interiorMod.exit(); interiorMod.canvas.remove(); inInt = null; intB = null; basket = {}; closeOv();
  stage.classList.remove('nl-in'); $('nl-leave').style.display = 'none'; $('nl-prompt').style.display = 'none'; near = null;
}
function stepInterior(dt) {
  if (interiorMod.slow) { toast('3D rooms are too slow here, leaving.', true); return leaveInterior(); }
  const rect = stage.getBoundingClientRect(), locked = busy || $('nl-ov').classList.contains('on');
  const mx = locked ? 0 : (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0) + joy.x;
  const my = locked ? 0 : (keys.s || keys.ArrowDown ? 1 : 0) - (keys.w || keys.ArrowUp ? 1 : 0) + joy.y;
  const z = interiorMod.frame({ w: rect.width, h: rect.height, dt, mx, my, run: !!keys.Shift });
  const pr = $('nl-prompt');
  if (!z || locked) { pr.style.display = 'none'; return; }
  pr.style.display = 'block'; pr.className = 'nl-prompt';
  pr.innerHTML = `<span class="nl-key">E</span><b>${esc(z.label)}</b><small>${esc(z.hint)}${z.act === 'pay' && Object.keys(basket).length ? ' · basket ' + money(basketTotal()) : ''}</small>`;
  hud.t2 = hud.t2 || 0;
}

/* The host greets you at the door and asks what you want to do. Picking something walks you to it. */
const HOSTS = {
  market: { name: 'Mama Chidi', icon: '🧺', role: 'Market woman', line: 'Welcome, my dear! Come in, come in. Wetin you wan do today?' },
  hostel: { name: 'Tunde', icon: '🛏️', role: 'Roommate', line: 'Oya, you don come back! Make yourself at home. Wetin you wan do?' },
  hostelblock: { name: 'Tunde', icon: '🛏️', role: 'Hostel mate', line: 'Ah, welcome! Enter, no be here you go stand. Wetin you wan do?' },
  supermarket: { name: 'Cashier Ada', icon: '🛒', role: 'Cashier', line: 'Good day and welcome! How can I help you today?' },
  lodge: { name: 'Mr Gabriel', icon: '🔑', role: 'Caretaker', line: 'Welcome to the lodge! Peace be with you. Wetin you need?' },
  lecture: { name: 'Dr Bello', icon: '🎓', role: 'Lecturer', line: 'Good morning, come in and find a seat. What would you like to do?' },
  library: { name: 'Mrs Hassan', icon: '📚', role: 'Librarian', line: 'Welcome to the library. Please keep your voice low. How can I help?' },
};
function openWelcome(id) {
  const m = interiorMod; if (!m || !m.active || inInt !== id || $('nl-ov').classList.contains('on')) return;
  const base = id.split('@')[0], h = HOSTS[base] || HOSTS.market, def = m.def, zs = def.zones.map((z, i) => ({ z, i })).filter(o => o.z.act !== 'exit');
  const where = id.includes('@') ? def.title : base === 'market' ? 'the market' : 'your room';
  const cards = zs.map(({ z, i }) => `<button class="nl-item nl-gamebtn" data-int-z="${i}"><h4>${esc(z.label)}</h4><span>${esc(z.hint)}</span></button>`).join('');
  openOv(`<div style="display:flex;align-items:center;gap:.7rem;margin-bottom:.6rem"><div style="width:48px;height:48px;border-radius:50%;background:#7c2d12;display:flex;align-items:center;justify-content:center;font-size:26px">${h.icon}</div><div><b>${esc(h.name)}</b><br><small>${esc(h.role)} · ${esc(where)}</small></div></div>` +
    `<div class="nl-bub" style="margin-bottom:.7rem"><small>${esc(h.name)}</small>${esc(h.line)}</div><div class="nl-grid">${cards}</div>` +
    `<div style="display:flex;gap:.5rem;margin-top:.7rem"><button class="nl-btn alt" data-close>I will look around</button><button class="nl-btn alt" data-int-exit>Leave</button></div>`);
}
let sleeping = false;
async function sleepOnBed(actionKey) {
  if (sleeping) return null; sleeping = true;
  try {
    await interiorMod.sleepOnBed();                                      // climb onto the bed and lie down
    const f = $('nl-fade'); f.classList.add('on');
    const r = await act({ type: 'action', key: actionKey });
    await new Promise(r2 => setTimeout(r2, 800));
    await interiorMod.wakeUp(); f.classList.remove('on');
    return r;
  } finally { sleeping = false; }
}

async function interiorInteract() {
  if (sleeping || busy || $('nl-ov').classList.contains('on')) return;
  const z = interiorMod && interiorMod.near; if (!z) return;
  if (z.act === 'exit') return leaveInterior();
  if (z.act === 'browse') return renderShop('browse');
  if (z.act === 'pay') return renderShop('pay');
  if (z.act === 'bag') return openBag();
  if (z.act === 'hustle') return void await act({ type: 'action', key: 'hustle' });
  if (z.act === 'sleep') return sleepOnBed('rest');
  if (z.act === 'gkact' && z.bed && intB) return sleepOnBed(intB.key);
  if (z.act === 'gkact' && intB) { const f = $('nl-fade'); f.classList.add('on'); const r = await act({ type: 'action', key: intB.key }); setTimeout(() => f.classList.remove('on'), 700); return r; }
  if (z.act === 'chat') return openNpcChat({ who: NPC_FOLK[1] || NPC_FOLK[0], say: '', sayT: 0, hue: 30 });
}
/* shop: shelves fill a basket in the browser, the counter sends it to the server in one checkout. The server re-checks every price. */
const basketTotal = () => Object.entries(basket).reduce((t, [k, q]) => { const it = (S.shop || []).find(i => i.key === k); return t + (it ? it.price * q : 0); }, 0);
function renderShop(mode) {
  const items = (S.shop || []).filter(i => i.store === 'supermarket'), total = basketTotal(), n = Object.values(basket).reduce((a, b) => a + b, 0);
  const row = i => `<div class="nl-item" style="display:flex;align-items:center;gap:.5rem;justify-content:space-between"><div><h4>${i.icon} ${esc(i.name)}</h4><small>${esc(i.effect)}</small><br><b style="color:#bef264">${money(i.price)}</b></div>
    <div style="display:flex;align-items:center;gap:.3rem"><button class="nl-btn alt" data-bd="-1" data-bk="${i.key}" ${basket[i.key] ? '' : 'disabled'}>−</button><b style="min-width:1.4rem;text-align:center">${basket[i.key] || 0}</b><button class="nl-btn" data-bd="1" data-bk="${i.key}" ${(basket[i.key] || 0) >= 10 ? 'disabled' : ''}>+</button></div></div>`;
  const lines = Object.entries(basket).map(([k, q]) => { const it = items.find(i => i.key === k); return it ? `<div style="display:flex;justify-content:space-between"><span>${it.icon} ${esc(it.name)} × ${q}</span><b>${money(it.price * q)}</b></div>` : ''; }).join('');
  const title = mode === 'pay' ? '🧾 Checkout' : '🛒 Groceries';
  openOv(head(title) + (mode === 'browse' ? `<div class="nl-grid">${items.map(row).join('')}</div>` : `<div style="margin:.4rem 0">${lines || '<p class="nl-hint">Your basket is empty. Pick things up at the shelves first.</p>'}</div>`) +
    `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:.7rem;gap:.5rem"><div><b style="font-size:1.05rem">Basket ${n ? '(' + n + ')' : ''} · ${money(total)}</b><br><small>You have ${money(S.stats.wallet)}</small></div>` +
    (mode === 'pay' ? `<button class="nl-btn" data-pay ${n && total <= S.stats.wallet ? '' : 'disabled'}>Pay ${money(total)}</button>` : `<button class="nl-btn alt" data-close>Keep walking</button>`) + `</div>` +
    `<p class="nl-hint">${mode === 'browse' ? 'Take your basket to the checkout counter to pay. Shopping does not use a move.' : 'Everything is checked on the server. All cash is fictional game cash.'}</p>`);
}
function openBag() {
  const inv = S.inventory || [];
  openOv(head('🎒 Your bag') + (inv.length ? `<div class="nl-grid">${inv.map(i => `<div class="nl-item"><h4>${i.icon} ${esc(i.name)} × ${i.qty}</h4>${i.usable ? `<button class="nl-btn" data-eat="${i.key}" style="margin-top:.4rem">Eat one</button>` : '<small>Kept for your wardrobe and room</small>'}</div>`).join('')}</div>` : '<p class="nl-hint">Your bag is empty. Buy groceries at the market.</p>') +
    `<p class="nl-hint">Hunger ${S.stats.hunger}/100 · Energy ${S.stats.energy}/100</p>`);
}

/* ---------- input ---------- */
window.addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'Escape') { if (inInt && !$('nl-ov').classList.contains('on')) return leaveInterior(); return closeOv(); }
  if (k === 'e' || k === 'Enter' || k === ' ') { if (!$('nl-ov').classList.contains('on')) { e.preventDefault(); interact(); } else if (spar.run && document.getElementById('spar-m')) { e.preventDefault(); sparPunch(); } return; }
  if (k === 'v' && !inInt) { toggleView(); return; }
  keys[k] = true; keys.Shift = e.shiftKey;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
});
window.addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; keys.Shift = e.shiftKey; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
$('nl-prompt').addEventListener('click', interact);
$('nl-act').addEventListener('click', interact);
$('nl-leave').addEventListener('click', () => leaveInterior());
function fullOn() { return !!document.fullscreenElement || stage.classList.contains('nl-full'); }
function syncFull() { const on = fullOn(); document.body.classList.toggle('nl-locked', on); $('nl-exit').style.display = on ? 'block' : 'none'; $('nl-fs').textContent = on ? '✕' : tr('full'); }
function toggleFull() {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  if (stage.classList.contains('nl-full')) { stage.classList.remove('nl-full'); syncFull(); return; }
  if (document.fullscreenEnabled && stage.requestFullscreen) { stage.requestFullscreen().catch(() => { stage.classList.add('nl-full'); syncFull(); }); }
  else { stage.classList.add('nl-full'); syncFull(); }
}
document.addEventListener('fullscreenchange', syncFull);
$('nl-fs').addEventListener('click', toggleFull);
$('nl-exit').addEventListener('click', toggleFull);
$('nl-lang').addEventListener('click', () => { const i = LANGS.findIndex(l => l[0] === lang); lang = LANGS[(i + 1) % LANGS.length][0]; try { localStorage.setItem('nl-lang', lang); } catch (e) { /* ignore */ } applyLang(); });
(() => {
  const j = $('nl-joy'), k = $('nl-knob'); let id = null;
  const move = e => { const r = j.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); const m = Math.hypot(dx, dy), max = r.width / 2; if (m > max) { dx *= max / m; dy *= max / m; } k.style.transform = `translate(${dx}px,${dy}px)`; joy.x = dx / max; joy.y = dy / max; };
  j.addEventListener('pointerdown', e => { id = e.pointerId; j.setPointerCapture(id); move(e); });
  j.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
  const end = e => { if (e.pointerId === id) { id = null; joy.x = joy.y = 0; k.style.transform = ''; } };
  j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end);
})();

/* ---------- loop ---------- */
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (inInt) { if (S) stepInterior(dt); } else if (S && scene) { update(dt); render(); }
  requestAnimationFrame(frame);
}
(async () => {
  try { S = await api(NL.state); } catch (e) { toast('Could not load the game. Refresh the page.', true); return; }
  buildScene(); applyLang(); syncFull(); showPlace(); cam.x = P.x; cam.y = P.y;
  window.NLDebug = { rebuild() { buildScene(); }, enterBuilding(b) { return enterInterior(INTERIOR_FOR[b.key], b); }, get room() { return room; }, enterRoom, leaveRoom, get town() { return town3d; }, get interior() { return interiorMod; }, enterInterior, leaveInterior, get inInt() { return inInt; }, get view() { return viewMode; }, toggleView, openMap, openSettings, goalBuilding, setTrack, get state() { return S; }, get scene() { return scene; }, get npcs() { return npcs; }, P, openSpar, openFight, teleport(x, y) { P.x = x; P.y = y; cam.x = x; cam.y = y; } };
  loadTown3d();
  if (/[?&]go=arcade/.test(location.search)) openArcade();
  else cutOnce('campus', 'campus_day1.mp4', 'Day one on campus.', () => {});
  requestAnimationFrame(frame);
})();
})();
