// 통일부 북한정보포털 "김정은 위원장 공개활동 동향"을 연도별로 수집해 SQLite에 적재하고 data/events 에 내보낸다.
//   node scripts/seed-activities.mjs            전체 (지난 연도는 캐시 사용, 올해는 항상 새로 받음)
//   node scripts/seed-activities.mjs --refresh  캐시 무시하고 전부 다시 받음
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { RAW_DIR, DB_PATH, PORTAL, politeFetch, htmlToText, decodeEntities } from './lib.mjs';
import { openDb, saveEvents, setMeta, dumpEvents } from './events.mjs';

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

const db = openDb();

let total = 0;
for (let year = FIRST_YEAR; year <= thisYear; year++) {
  const rows = parseYear(await fetchYear(year));
  saveEvents(db, rows);
  total += rows.length;
  console.log(`${year}: ${rows.length}건`);
}
setMeta(db, new Date().toISOString(), total);
dumpEvents(db);
console.log(`합계 ${total}건 → ${DB_PATH}, data/events`);
db.close();
