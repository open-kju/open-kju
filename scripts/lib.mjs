// 공용 유틸: 경로, 예의 바른 fetch, HTML 텍스트 정리
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RAW_DIR = path.join(ROOT, 'data', 'raw');
export const DB_PATH = path.join(ROOT, 'data', 'kju.db');
export const OUT_DIR = path.join(ROOT, 'public', 'data');

export const PORTAL = 'https://nkinfo.unikorea.go.kr';
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let lastFetch = 0;
/** 요청 간 최소 간격을 두는 fetch (정부 포털에 부담을 주지 않기 위함) */
export async function politeFetch(url, { headers = {}, minGapMs = 1200, retries = 2 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const wait = lastFetch + minGapMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastFetch = Date.now();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, ...headers },
        signal: AbortSignal.timeout(90_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (err) {
      if (attempt >= retries) throw new Error(`${url} 요청 실패: ${err.message}`);
      await sleep(3000 * (attempt + 1));
    }
  }
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#039': "'", '#39': "'", '#034': '"' };
export function decodeEntities(s) {
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
      if (ENTITIES[e] !== undefined) return ENTITIES[e];
      if (/^#x/i.test(e)) return String.fromCodePoint(parseInt(e.slice(2), 16));
      if (/^#\d+$/.test(e)) return String.fromCodePoint(parseInt(e.slice(1), 10));
      return m;
    });
}

/** HTML 조각을 줄바꿈을 보존한 평문으로 */
export function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export function ensureDirs() {
  for (const d of [RAW_DIR, OUT_DIR]) fs.mkdirSync(d, { recursive: true });
}
