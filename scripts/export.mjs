// SQLite → 프런트가 읽는 정적 JSON 스냅샷 (public/data/snapshot.json)
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, DB_PATH, OUT_DIR, ensureDirs } from './lib.mjs';

// 제목 키워드 기반 자동 분류 (위에서부터 먼저 걸리는 것). 통일부 공식 분류가 아니다.
const CATEGORIES = [
  ['military', /군부대|인민군|군인|발사|미사일|훈련|사격|포병|해군|공군|항공 및 반항공|군수|국방|무기|핵|방사포|구축함|잠수함|열병식|군사|전투|비행사|위성|총참모부|장병|함선|탄도|순항|화성포|무인기|군관|초소|방어대/],
  ['diplomacy', /접견|회담|정상|대표단|친서|대사|방중|방러|중국|러시아|로씨야|쿠바|베트남|라오스|푸틴|시진핑|트럼프|문재인|특사|외무상|국빈/],
  ['politics', /전원회의|정치국|비서국|당대회|당 대회|최고인민회의|참배|금수산|태양궁전|협의회|확대회의|당중앙|당 중앙|대회|회의|기념사진|기념촬영|선거|추모|영결식|조의|신년사|연설|표창|훈장|동상/],
  ['economy', /공장|농장|건설|발전소|사업소|기업소|온실|살림집|거리|착공|준공|수산|목장|양어|광산|제철|탄광|농업|식료|방직|비료|상점|백화점|관광지구|휴양지|지방발전|수해|피해복구|메기|버섯|남새/],
  ['society', /공연|관람|경기|학교|학원|대학|병원|유원지|체육|예술|야영소|악단|음악회|육아원|애육원|양로원|물놀이장|스키장|극장|박물관|과학자|교원|소년단|식수|유치원/],
];
const classify = (title) => CATEGORIES.find(([, re]) => re.test(title))?.[0] ?? 'other';

ensureDirs();
// 기여자 메모(data/event-notes.json): 활동별 배경 설명과 근거 링크
const notes = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'event-notes.json'), 'utf8')).events;
const db = new DatabaseSync(DB_PATH, { readOnly: true });

const persons = db
  .prepare(
    `SELECT p.id, p.name, COUNT(*) AS n FROM persons p
     JOIN event_persons ep ON ep.person_id = p.id GROUP BY p.id ORDER BY n DESC, p.name`,
  )
  .all();
const personIndex = new Map(persons.map((p, i) => [p.id, i]));

const links = new Map();
for (const r of db.prepare('SELECT event_id, person_id FROM event_persons').all()) {
  if (!links.has(r.event_id)) links.set(r.event_id, []);
  links.get(r.event_id).push(personIndex.get(r.person_id));
}

const events = db
  .prepare('SELECT id, report_date, event_date, title, detail, place_raw, location_key, loc_method FROM events ORDER BY report_date, id')
  .all()
  .map((e) => ({
    id: e.id,
    rd: e.report_date,
    ed: e.event_date,
    t: e.title,
    d: e.detail,
    pl: e.place_raw,
    loc: e.location_key,
    lm: e.loc_method,
    c: classify(e.title),
    p: (links.get(e.id) ?? []).sort((a, b) => a - b),
    ...(notes[e.id]?.note ? { n: notes[e.id].note, ns: notes[e.id].sources ?? [] } : {}),
  }));

const locations = {};
for (const l of db.prepare('SELECT key, name, lat, lng, kind, source FROM locations ORDER BY key').all()) {
  locations[l.key] = { name: l.name, lat: l.lat, lng: l.lng, kind: l.kind, source: l.source };
}

const meta = db.prepare("SELECT fetched_at, record_count FROM seed_meta WHERE key = 'activities'").get();
const snapshot = {
  meta: {
    generatedAt: new Date().toISOString(),
    fetchedAt: meta?.fetched_at ?? null,
    sources: [
      { name: '통일부 북한정보포털 · 김정은 위원장 공개활동 동향', url: 'https://nkinfo.unikorea.go.kr/nkp/kje/view.do?menuId=ISSUE_0012', role: '공개활동 이력·수행자' },
      { name: '통일부 북한정보포털 · 북한지도', url: 'https://nkinfo.unikorea.go.kr/NKMap/index.html', role: '지명·시설 좌표' },
      { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', role: '일부 시설 좌표 대조 (© OpenStreetMap contributors)' },
    ],
  },
  persons: persons.map((p) => p.name),
  locations,
  events,
};

const out = path.join(OUT_DIR, 'snapshot.json');
fs.writeFileSync(out, JSON.stringify(snapshot));
const located = events.filter((e) => e.loc).length;
console.log(`이벤트 ${events.length} (좌표 ${located}) · 위치 ${Object.keys(locations).length} · 인물 ${persons.length} → ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
db.close();
