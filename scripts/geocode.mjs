// 공개활동의 제목·장소 원문을 지명 사전과 대조해 좌표를 붙인다.
// 우선순위: ⓪기여자가 확인한 장소(data/event-notes.json) ①상세의 △(장소) ②제목 속 시설명 ③행사 유형으로 추정 ④행정구역
//   node scripts/geocode.mjs [--report]   --report 는 매칭 실패 목록을 출력
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, DB_PATH } from './lib.mjs';

// ── 표기 정규화 ─────────────────────────────────────────
// 남북 표기 차이(두음법칙: 릉라↔능라, 려명↔여명)를 양쪽 모두 같은 형태로 접어서 비교한다.
const Y_VOWELS = new Set([2, 3, 6, 7, 12, 17, 20]); // ㅑ ㅒ ㅕ ㅖ ㅛ ㅠ ㅣ
function foldSyllable(ch) {
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return ch;
  let lead = Math.floor(code / 588);
  const vowel = Math.floor((code % 588) / 28);
  const tail = code % 28;
  if (lead === 5) lead = Y_VOWELS.has(vowel) ? 11 : 2; // ㄹ → ㅇ / ㄴ
  if (lead === 2 && Y_VOWELS.has(vowel)) lead = 11; // ㄴ → ㅇ
  return String.fromCharCode(0xac00 + lead * 588 + vowel * 28 + tail);
}
export function fold(s) {
  return [...s.replace(/[\s·・‧.,'"‘’“”<>〈〉《》()\-]/g, '')].map(foldSyllable).join('');
}

// ── 사전 구성 ───────────────────────────────────────────
const portal = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'gazetteer.portal.json'), 'utf8'));
const manual = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'gazetteer.manual.json'), 'utf8')).places;
// 기여자 기록: 활동별로 확인된 장소와 메모
const notes = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'event-notes.json'), 'utf8')).events;

// 포털 분류코드 중 "시설"로 쓸 것 (자연지명·리동·교량·농경지 제외)
const FACILITY_PREFIX = ['0201', '0202', '0203', '0205', '0301', '0303', '0304', '0305', '0306', '0401', '0402', '0404', '0405', '0406', '0407', '0408', '0409', '0411', '0412', '0413'];
// 제목에 흔히 나와 오매칭을 일으키는 일반명
const STOP = new Set(['놀이터', '제약공장', '건설기계공장', '기계공장', '식료공장', '농기구공장', '판지공장', '독공장', '기계수리공장', '문화회관', '혁명사적관', '경기장', '체육관', '발전소', '비행장'].map(fold));

/** key(접힌 이름) → 후보 */
const entries = new Map();
const add = (key, loc, priority) => {
  if (key.length < 2 || STOP.has(key)) return;
  const prev = entries.get(key);
  if (!prev || priority > prev.priority) entries.set(key, { loc, priority });
};

// 수동 사전 (최우선)
for (const p of manual) {
  const loc = { key: `m:${p.name}`, name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, source: p.src ?? 'manual' };
  for (const n of [p.name, ...p.aliases]) add(fold(n), loc, p.kind === 'area' ? 2 : 4);
}
// 포털 시설: 이름이 유일하고 4자 이상인 것만
const nameCount = new Map();
for (const g of portal) nameCount.set(g.name, (nameCount.get(g.name) || 0) + 1);
for (const g of portal) {
  if (!FACILITY_PREFIX.some((p) => g.cl.startsWith(p))) continue;
  if (nameCount.get(g.name) > 1) continue;
  const key = fold(g.name);
  if (key.length < 4) continue;
  add(key, { key: `p:${g.id}`, name: g.name, lat: g.lat, lng: g.lng, kind: 'site', source: 'portal' }, 3);
}
// 포털 행정구역: 시·군·구역 (유일한 것만)
for (const g of portal) {
  if (!g.cl.startsWith('0204') || nameCount.get(g.name) > 1) continue;
  if (!/(시|군|구역)$/.test(g.name) || g.name.length < 3) continue;
  add(fold(g.name), { key: `p:${g.id}`, name: g.name, lat: g.lat, lng: g.lng, kind: 'area', source: 'portal' }, 1);
}

const keysByLen = [...entries.keys()].sort((a, b) => b.length - a.length);
const firstChars = new Map();
for (const k of keysByLen) {
  if (!firstChars.has(k[0])) firstChars.set(k[0], []);
  firstChars.get(k[0]).push(k);
}

/** 텍스트에서 가장 좋은 지명 하나를 찾는다: 우선순위 → 길이 순 */
function findIn(text) {
  const f = fold(text);
  let best = null;
  for (let i = 0; i < f.length; i++) {
    const cands = firstChars.get(f[i]);
    if (!cands) continue;
    for (const k of cands) {
      if (!f.startsWith(k, i)) continue;
      const e = entries.get(k);
      if (!best || e.priority > best.e.priority || (e.priority === best.e.priority && k.length > best.k.length)) best = { e, k };
      break; // 같은 위치에서는 가장 긴 것만
    }
  }
  return best?.e.loc ?? null;
}

// ── 행사 유형 기반 추정 (보도에 장소가 없지만 관례상 장소가 고정된 행사) ──
const manualByName = new Map(manual.map((p) => [p.name, p]));
const portalByName = new Map(portal.map((g) => [g.name, g]));
const ref = (name) => {
  const m = manualByName.get(name);
  if (m) return { key: `m:${m.name}`, name: m.name, lat: m.lat, lng: m.lng, kind: m.kind, source: m.src ?? 'manual' };
  const g = portalByName.get(name);
  if (g) return { key: `p:${g.id}`, name: g.name, lat: g.lat, lng: g.lng, kind: 'site', source: 'portal' };
  throw new Error(`지명이 사전에 없음: ${name} (data/gazetteer.manual.json 에 먼저 추가하세요)`);
};
const manualByAlias = new Map(manual.flatMap((p) => p.aliases.map((a) => [a, p.name])));
const INFER = [
  [/금수산|태양궁전/, '금수산태양궁전'],
  [/최고인민회의/, '만수대의사당'],
  [/전원회의|정치국|비서국|당중앙군사위|당 중앙군사위|중앙군사위원회|당대회|당 대회|당대표자회/, '당중앙위원회 본부청사'],
  [/열병식|군중시위|횃불행진|경축대회/, '김일성광장'],
  [/신년사|시정연설/, '당중앙위원회 본부청사'],
];

// ── 실행 ────────────────────────────────────────────────
const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS locations (
    key TEXT PRIMARY KEY,          -- 'p:<포털 indx>' | 'm:<수동 이름>'
    name TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    kind TEXT NOT NULL,            -- site | area | foreign
    source TEXT NOT NULL           -- portal(통일부 북한지도) | osm(OpenStreetMap 대조) | manual(수동 근사)
  );
`);
const cols = db.prepare('PRAGMA table_info(events)').all().map((c) => c.name);
if (!cols.includes('location_key')) {
  db.exec(`ALTER TABLE events ADD COLUMN location_key TEXT;
           ALTER TABLE events ADD COLUMN loc_method TEXT;`); // community(기여자 확인) | place(장소 원문) | title(제목) | inferred(행사 유형 추정)
}

const events = db.prepare('SELECT id, title, place_raw FROM events').all();
const upLoc = db.prepare('INSERT OR REPLACE INTO locations (key, name, lat, lng, kind, source) VALUES (?, ?, ?, ?, ?, ?)');
const upEvent = db.prepare('UPDATE events SET location_key = ?, loc_method = ? WHERE id = ?');

const stats = { community: 0, place: 0, title: 0, inferred: 0, none: 0 };
const misses = [];
db.exec('BEGIN; DELETE FROM locations;');
for (const ev of events) {
  let loc = null;
  let method = null;
  const confirmed = notes[ev.id]?.place;
  if (confirmed) {
    loc = ref(manualByAlias.get(confirmed) ?? confirmed);
    method = 'community';
  }
  if (!loc && ev.place_raw) {
    loc = findIn(ev.place_raw);
    if (loc) method = 'place';
  }
  if (!loc) {
    loc = findIn(ev.title);
    if (loc) method = 'title';
  }
  if (method !== 'community' && (!loc || loc.kind === 'area')) {
    const rule = INFER.find(([re]) => re.test(ev.title));
    if (rule && !(loc && loc.kind === 'area' && loc.name !== '평양')) {
      loc = ref(rule[1]);
      method = 'inferred';
    }
  }
  if (loc) {
    upLoc.run(loc.key, loc.name, loc.lat, loc.lng, loc.kind, loc.source);
    upEvent.run(loc.key, method, ev.id);
    stats[method]++;
  } else {
    upEvent.run(null, null, ev.id);
    stats.none++;
    misses.push(ev.title);
  }
}
db.exec('COMMIT');

const total = events.length;
const pct = (n) => `${((n / total) * 100).toFixed(1)}%`;
console.log(`전체 ${total}건 | 기여자 확인 ${stats.community} · 장소 원문 ${stats.place} · 제목 ${stats.title} · 유형 추정 ${stats.inferred} · 미확인 ${stats.none} (${pct(stats.none)})`);
if (process.argv.includes('--report')) {
  fs.writeFileSync(path.join(ROOT, 'data', 'geocode-misses.txt'), misses.join('\n'));
  console.log(`미확인 목록 → data/geocode-misses.txt`);
}
db.close();
