// 공유 미리보기 이미지(public/og.png, 1200x630)를 스냅샷에서 생성한다.
// D+N이 매일 바뀌므로 일일 갱신 때마다 다시 만든다.
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ROOT, OUT_DIR } from './lib.mjs';

const snap = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'snapshot.json'), 'utf8'));
const outline = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'assets', 'outline.json'), 'utf8'));
const W = 1200;
const H = 630;
const DAY = 86_400_000;
// 이미지 하단에 찍을 사이트 주소 (.env.local 의 VITE_SITE_URL)
const SITE_HOST = (process.env.VITE_SITE_URL ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '');

const events = snap.events.map((e) => ({ ...e, date: e.ed ?? e.rd })).sort((a, b) => a.date.localeCompare(b.date));
const last = events[events.length - 1];
const today = new Date().toISOString().slice(0, 10);
const gap = Math.round((Date.parse(today) - Date.parse(last.date)) / DAY);
const firstYear = events[0].date.slice(0, 4);

// 지도: 오른쪽 영역에 한반도 북부를 등장방형으로 투영
const VIEW = { lng0: 123.6, lng1: 131.4, lat0: 37.3, lat1: 43.3 };
const MAP = { x: 560, y: 20, w: 620, h: 590 };
const kx = Math.cos((40.3 * Math.PI) / 180);
const scale = Math.min(MAP.w / ((VIEW.lng1 - VIEW.lng0) * kx), MAP.h / (VIEW.lat1 - VIEW.lat0));
const px = (lng, lat) => [
  MAP.x + MAP.w / 2 + (lng - (VIEW.lng0 + VIEW.lng1) / 2) * kx * scale,
  MAP.y + MAP.h / 2 - (lat - (VIEW.lat0 + VIEW.lat1) / 2) * scale,
];
const ringPath = (ring) => ring.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x, y).map((v) => v.toFixed(1)).join(' ')}`).join('') + 'Z';
const land = (code, fill, stroke) =>
  (outline[code] ?? []).map((r) => `<path d="${ringPath(r)}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`).join('');

// 위치별 건수
const counts = new Map();
for (const e of events) if (e.loc) counts.set(e.loc, (counts.get(e.loc) ?? 0) + 1);
const dots = [...counts.entries()]
  .map(([key, n]) => ({ loc: snap.locations[key], n }))
  .filter((d) => d.loc && d.loc.kind !== 'foreign')
  .sort((a, b) => b.n - a.n)
  .map(({ loc, n }) => {
    const [x, y] = px(loc.lng, loc.lat);
    const r = 2.5 + Math.sqrt(n) * 1.9;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#35d0ba" fill-opacity="0.32" stroke="#35d0ba" stroke-width="1"/>`;
  })
  .join('');

// 최근 1년 이동 곡선
const since = new Date(Date.parse(today) - 365 * DAY).toISOString().slice(0, 10);
const recent = events.filter((e) => e.loc && e.date >= since);
let arcs = '';
for (let i = 1; i < recent.length; i++) {
  const A = snap.locations[recent[i - 1].loc];
  const B = snap.locations[recent[i].loc];
  if (!A || !B || recent[i - 1].loc === recent[i].loc) continue;
  const [x1, y1] = px(A.lng, A.lat);
  const [x2, y2] = px(B.lng, B.lat);
  const cx = (x1 + x2) / 2 - (y2 - y1) * 0.18;
  const cy = (y1 + y2) / 2 + (x2 - x1) * 0.18;
  const o = (0.15 + 0.75 * (i / recent.length)).toFixed(2);
  arcs += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#f2a93b" stroke-width="1.6" stroke-opacity="${o}" stroke-linecap="round"/>`;
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const lastLoc = last.loc ? snap.locations[last.loc]?.name : null;
const warn = gap >= 14;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <clipPath id="map"><rect x="${MAP.x}" y="0" width="${W - MAP.x}" height="${H}"/></clipPath>
    <linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="#080b0e"/><stop offset="1" stop-color="#080b0e" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#080b0e"/>
  <g clip-path="url(#map)">
    ${land('CHN', '#0d1216', '#1b2630')}${land('RUS', '#0d1216', '#1b2630')}${land('KOR', '#0d1216', '#1b2630')}${land('JPN', '#0d1216', '#1b2630')}
    ${land('PRK', '#131b22', '#33485a')}
    ${arcs}${dots}
  </g>
  <rect x="${MAP.x}" y="0" width="150" height="${H}" fill="url(#fade)"/>
  <rect x="0" y="0" width="${W}" height="4" fill="#35d0ba"/>
  <text x="64" y="96" font-family="Pretendard" font-weight="800" font-size="30" letter-spacing="6" fill="#ffffff">OPEN <tspan fill="#35d0ba">KJU</tspan></text>
  <text x="64" y="188" font-family="Pretendard" font-weight="600" font-size="22" letter-spacing="3" fill="#6f7f8c">마지막 식별 · LAST SEEN</text>
  <text x="58" y="340" font-family="Pretendard" font-weight="800" font-size="168" fill="${warn ? '#f2a93b' : '#35d0ba'}">D+${gap}</text>
  <text x="64" y="398" font-family="Pretendard" font-weight="600" font-size="30" fill="#ffffff">${last.date.replaceAll('-', '.')}${lastLoc ? `  ·  ${esc(lastLoc)}` : ''}</text>
  <text x="64" y="444" font-family="Pretendard" font-weight="400" font-size="26" fill="#c8d3dc">${esc(clip(last.t, 24))}</text>
  <text x="64" y="548" font-family="Pretendard" font-weight="500" font-size="22" fill="#6f7f8c">공개활동 ${events.length.toLocaleString()}건 · ${firstYear}–${today.slice(0, 4)} · 통일부 공개자료 기반</text>
  <text x="64" y="582" font-family="Pretendard" font-weight="700" font-size="22" fill="#35d0ba">${esc(SITE_HOST)}</text>
</svg>`;

const fontDir = path.join(ROOT, 'node_modules', 'pretendard', 'dist', 'public', 'static');
const png = new Resvg(svg, {
  font: {
    loadSystemFonts: false,
    fontFiles: ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold'].map((w) => path.join(fontDir, `Pretendard-${w}.otf`)),
    defaultFontFamily: 'Pretendard',
  },
})
  .render()
  .asPng();
const out = path.join(ROOT, 'public', 'og.png');
fs.writeFileSync(out, png);
console.log(`공유 이미지 D+${gap} → ${out} (${(png.length / 1024).toFixed(0)} KB)`);
