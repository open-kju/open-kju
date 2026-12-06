// 통일부 북한정보포털 "김정은 위원장 공개활동 동향"을 연도별로 수집해 SQLite에 적재한다.
//   node scripts/seed-activities.mjs            전체 (지난 연도는 캐시 사용, 올해는 항상 새로 받음)
//   node scripts/seed-activities.mjs --refresh  캐시 무시하고 전부 다시 받음
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { RAW_DIR, DB_PATH, PORTAL, politeFetch, htmlToText, decodeEntities, ensureDirs } from './lib.mjs';

const FIRST_YEAR = 2011; // 2011-12-17 김정일 사망 이후부터
const refresh = process.argv.includes('--refresh');
const now = new Date();
const thisYear = now.getFullYear();
const today = now.toISOString().slice(0, 10);

async function fetchYear(year) {
  const file = path.join(RAW_DIR, `kje-${year}.html`);
  const cacheable = year < thisYear && !refresh;
  if (cacheable && fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  const end = year === thisYear ? today : `${year}-12-31`;
  const url = `${PORTAL}/nkp/kje/view.do?menuId=ISSUE_0012&bgnde=${year}-01-01&endde=${end}`;
  const html = await (await politeFetch(url)).text();
  if (html.includes('에러페이지')) throw new Error(`${year}: 포털이 오류 페이지를 반환함`);
  fs.writeFileSync(file, html);
  return html;
}

/** 상세 본문에서 실제 활동일·장소·동행을 뽑는다. 본문 형식: "* △(일자) 11.29. △(장소) X △(동행) A, B" */
function parseDetail(detail, reportDate) {
  const out = { eventDate: null, place: null, companions: [] };
  if (!detail) return out;
  const field = (name) => {
    const m = detail.match(new RegExp(`△\\s*\\(${name}\\)\\s*([^△\\n]+)`));
    return m ? m[1].trim() : null;
  };
  const d = field('일자') || field('일시');
  if (d) {
    const m = d.match(/(\d{1,2})\.\s*(\d{1,2})/);
    if (m) {
      const [ry, rm] = reportDate.split('-').map(Number);
      const mm = Number(m[1]);
      // 1월 초 보도가 전년 12월 활동을 다루는 경우
      const yy = mm > rm + 6 ? ry - 1 : ry;
      const iso = `${yy}-${String(mm).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
      if (!Number.isNaN(Date.parse(iso))) out.eventDate = iso;
    }
  }
  out.place = field('장소');
  const c = field('동행') || field('참석') || field('수행');
  if (c) {
    out.companions = c
      .replace(/\s*등\s*$/, '')
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter((s) => s && s.length <= 12);
  }
  return out;
}

function parseYear(html) {
  const start = html.indexOf('김정은 위원장 공개 활동 동향</caption>');
  const tbodyStart = html.indexOf('<tbody>', start);
  const tbodyEnd = html.indexOf('</tbody>', tbodyStart);
  if (start < 0 || tbodyStart < 0) throw new Error('목록 표를 찾지 못함 (페이지 구조 변경?)');
  const body = html.slice(tbodyStart, tbodyEnd);

  const details = new Map();
  for (const m of body.matchAll(/<tr class="selected_list[^"]*" id="(\d+)">([\s\S]*?)<\/tr>/g)) {
    details.set(m[1], htmlToText(m[2]));
  }

  const rows = [];
  const rowRe =
    /<tr>\s*<td class="col">(\d{4})\.(\d{2})\.(\d{2})\.<\/td>\s*<td class="ta_left">([\s\S]*?)<\/td>\s*<td class="ta_left">([\s\S]*?)<\/td>\s*<\/tr>/g;
  for (const m of body.matchAll(rowRe)) {
    const reportDate = `${m[1]}-${m[2]}-${m[3]}`;
    const idMatch = m[4].match(/showDetail\(this,\s*(\d+)\)/);
    const title = htmlToText(m[4].replace(/<button[\s\S]*?<\/button>/g, '')).replace(/\s+/g, ' ');
    const attendants = [...m[5].matchAll(/title="([^"]*)"[^>]*fn_movePrsn\((\d+)\)/g)].map((a) => ({
      name: decodeEntities(a[1]).trim(),
      portalId: Number(a[2]),
    }));
    const portalId = idMatch ? Number(idMatch[1]) : null;
    const detail = portalId ? details.get(String(portalId)) || null : null;
    const id = portalId
      ? `p${portalId}`
      : 'h' + crypto.createHash('sha1').update(`${reportDate}|${title}`).digest('hex').slice(0, 10);
    rows.push({ id, portalId, reportDate, title, detail, attendants, ...parseDetail(detail, reportDate) });
  }
  return rows;
}

function openDb() {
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

ensureDirs();
const db = openDb();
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

let total = 0;
for (let year = FIRST_YEAR; year <= thisYear; year++) {
  const rows = parseYear(await fetchYear(year));
  db.exec('BEGIN');
  for (const r of rows) {
    insEvent.run(r.id, r.portalId, r.reportDate, r.eventDate, r.title, r.detail, r.place, `${PORTAL}/nkp/kje/view.do?menuId=ISSUE_0012`);
    delLinks.run(r.id);
    const link = (name, portalId, role) => {
      if (!name) return;
      insPerson.run(name, portalId);
      insLink.run(r.id, getPerson.get(name).id, role);
    };
    for (const a of r.attendants) link(a.name, a.portalId, 'attendant');
    for (const c of r.companions) link(c, null, 'companion');
  }
  db.exec('COMMIT');
  total += rows.length;
  console.log(`${year}: ${rows.length}건`);
}
db.prepare(
  `INSERT INTO seed_meta (key, fetched_at, record_count, note) VALUES ('activities', ?, ?, ?)
   ON CONFLICT(key) DO UPDATE SET fetched_at=excluded.fetched_at, record_count=excluded.record_count, note=excluded.note`,
).run(new Date().toISOString(), total, '통일부 북한정보포털 김정은 위원장 공개활동 동향');
console.log(`합계 ${total}건 → ${DB_PATH}`);
db.close();
