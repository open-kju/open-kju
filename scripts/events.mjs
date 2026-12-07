// 공개활동 기록의 보관 형식: data/events/<연도>.json (한 줄에 한 건, 포털 원문 그대로).
// SQLite(data/kju.db)는 이 파일들에서 언제든 다시 만들 수 있는 작업용 사본이다.
//   node scripts/events.mjs load   data/events → SQLite (네트워크 불필요)
//   node scripts/events.mjs dump   SQLite → data/events (수집 직후 자동 실행)
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, DB_PATH, PORTAL, ensureDirs } from './lib.mjs';

export const EVENTS_DIR = path.join(ROOT, 'data', 'events');
const META = path.join(EVENTS_DIR, 'meta.json');

export function openDb() {
  ensureDirs();
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      portal_id INTEGER,
      report_date TEXT NOT NULL,     -- 북한 매체 보도일
      event_date TEXT,               -- 실제 활동일 (상세에 명시된 경우만)
      title TEXT NOT NULL,
      detail TEXT,
      place_raw TEXT,                -- 상세의 △(장소) 원문
      source TEXT NOT NULL DEFAULT '통일부 북한정보포털',
      source_url TEXT
    );
    CREATE TABLE IF NOT EXISTS persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      portal_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS event_persons (
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      person_id INTEGER NOT NULL REFERENCES persons(id),
      role TEXT NOT NULL,            -- 'attendant'(포털 수행자 열) | 'companion'(상세 동행 필드)
      PRIMARY KEY (event_id, person_id)
    );
    CREATE TABLE IF NOT EXISTS seed_meta (
      key TEXT PRIMARY KEY,
      fetched_at TEXT NOT NULL,
      record_count INTEGER,
      note TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_events_report ON events(report_date);
  `);
  return db;
}

/** rows: { id, portalId, reportDate, eventDate, title, detail, place, attendants: [{name, portalId}], companions: [name] } */
export function saveEvents(db, rows) {
  const insEvent = db.prepare(`
    INSERT INTO events (id, portal_id, report_date, event_date, title, detail, place_raw, source_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      report_date=excluded.report_date, event_date=excluded.event_date, title=excluded.title,
      detail=excluded.detail, place_raw=excluded.place_raw`);
  const insPerson = db.prepare(
    `INSERT INTO persons (name, portal_id) VALUES (?, ?)
     ON CONFLICT(name) DO UPDATE SET portal_id = COALESCE(persons.portal_id, excluded.portal_id)`,
  );
  const getPerson = db.prepare('SELECT id FROM persons WHERE name = ?');
  const delLinks = db.prepare('DELETE FROM event_persons WHERE event_id = ?');
  const insLink = db.prepare('INSERT OR IGNORE INTO event_persons (event_id, person_id, role) VALUES (?, ?, ?)');
  db.exec('BEGIN');
  for (const r of rows) {
    insEvent.run(r.id, r.portalId ?? null, r.reportDate, r.eventDate ?? null, r.title, r.detail ?? null, r.place ?? null, `${PORTAL}/nkp/kje/view.do?menuId=ISSUE_0012`);
    delLinks.run(r.id);
    const link = (name, portalId, role) => {
      if (!name) return;
      insPerson.run(name, portalId ?? null);
      insLink.run(r.id, getPerson.get(name).id, role);
    };
    for (const a of r.attendants ?? []) link(a.name, a.portalId, 'attendant');
    for (const c of r.companions ?? []) link(c, null, 'companion');
  }
  db.exec('COMMIT');
}

export function setMeta(db, fetchedAt, count) {
  db.prepare(
    `INSERT INTO seed_meta (key, fetched_at, record_count, note) VALUES ('activities', ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET fetched_at=excluded.fetched_at, record_count=excluded.record_count, note=excluded.note`,
  ).run(fetchedAt, count, '통일부 북한정보포털 김정은 위원장 공개활동 동향');
}

/** SQLite → data/events/<연도>.json. 한 줄에 한 건이라 날마다 늘어난 줄만 diff 에 잡힌다 */
export function dumpEvents(db) {
  fs.mkdirSync(EVENTS_DIR, { recursive: true });
  const people = new Map();
  for (const r of db
    .prepare(`SELECT ep.event_id, ep.role, p.name, p.portal_id FROM event_persons ep JOIN persons p ON p.id = ep.person_id ORDER BY ep.rowid`)
    .all()) {
    if (!people.has(r.event_id)) people.set(r.event_id, { attendants: [], companions: [] });
    if (r.role === 'attendant') people.get(r.event_id).attendants.push({ name: r.name, portalId: r.portal_id });
    else people.get(r.event_id).companions.push(r.name);
  }
  const byYear = new Map();
  for (const e of db.prepare('SELECT id, portal_id, report_date, event_date, title, detail, place_raw FROM events ORDER BY report_date, id').all()) {
    const year = e.report_date.slice(0, 4);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push({
      id: e.id, portalId: e.portal_id, reportDate: e.report_date, eventDate: e.event_date, title: e.title, detail: e.detail, place: e.place_raw,
      ...(people.get(e.id) ?? { attendants: [], companions: [] }),
    });
  }
  let total = 0;
  for (const [year, rows] of byYear) {
    fs.writeFileSync(path.join(EVENTS_DIR, `${year}.json`), `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
    total += rows.length;
  }
  const meta = db.prepare("SELECT fetched_at FROM seed_meta WHERE key = 'activities'").get();
  fs.writeFileSync(META, `${JSON.stringify({ source: `${PORTAL}/nkp/kje/view.do?menuId=ISSUE_0012`, fetchedAt: meta?.fetched_at ?? null, count: total }, null, 2)}\n`);
  return total;
}

/** data/events → SQLite */
export function loadEvents(db) {
  const files = fs.existsSync(EVENTS_DIR) ? fs.readdirSync(EVENTS_DIR).filter((f) => /^\d{4}\.json$/.test(f)).sort() : [];
  if (!files.length) throw new Error('data/events 에 연도별 파일이 없습니다. npm run seed 로 수집하세요.');
  let total = 0;
  for (const f of files) {
    const rows = JSON.parse(fs.readFileSync(path.join(EVENTS_DIR, f), 'utf8'));
    saveEvents(db, rows);
    total += rows.length;
  }
  const meta = fs.existsSync(META) ? JSON.parse(fs.readFileSync(META, 'utf8')) : {};
  setMeta(db, meta.fetchedAt ?? new Date().toISOString(), total);
  return total;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mode = process.argv[2];
  const db = openDb();
  if (mode === 'load') console.log(`data/events → SQLite: ${loadEvents(db)}건`);
  else if (mode === 'dump') console.log(`SQLite → data/events: ${dumpEvents(db)}건`);
  else { console.error('사용법: node scripts/events.mjs load|dump'); process.exitCode = 1; }
  db.close();
}
