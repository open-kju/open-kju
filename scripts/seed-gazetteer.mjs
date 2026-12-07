// 북한정보포털 북한지도의 지명·시설 마커 전체를 내려받아 지명 사전을 만든다.
// markers.do 는 요청당 1000건까지만 주므로, 1000건이 차면 영역을 4분할해 재귀 수집한다.
//   node scripts/seed-gazetteer.mjs            (data/gazetteer.portal.json 이 있으면 건너뜀)
//   node scripts/seed-gazetteer.mjs --refresh
import fs from 'node:fs';
import path from 'node:path';
import proj4 from 'proj4';
import { ROOT, PORTAL, politeFetch } from './lib.mjs';

const OUT = path.join(ROOT, 'data', 'gazetteer.portal.json');
if (fs.existsSync(OUT) && !process.argv.includes('--refresh')) {
  console.log(`이미 있음: ${OUT} (--refresh 로 다시 받기)`);
  process.exit(0);
}

// 포털 좌표계: EPSG:5186 (Korea 2000 중부원점)
proj4.defs('EPSG:5186', '+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs');
const toLngLat = (x, y) => proj4('EPSG:5186', 'EPSG:4326', [x, y]);

const CAP = 1000;
const items = new Map();
let requests = 0;

async function fetchBox(b) {
  const q = `min_x=${b.minX}&min_y=${b.minY}&max_x=${b.maxX}&max_y=${b.maxY}`;
  const res = await politeFetch(`${PORTAL}/NKMap/gis/markers.do?${q}`, {
    headers: { Accept: 'application/json' },
    minGapMs: 700,
  });
  requests++;
  return (await res.json()).items ?? [];
}

async function crawl(b, depth = 0) {
  const got = await fetchBox(b);
  if (got.length >= CAP && depth < 12) {
    const mx = (b.minX + b.maxX) / 2;
    const my = (b.minY + b.maxY) / 2;
    await crawl({ minX: b.minX, minY: b.minY, maxX: mx, maxY: my }, depth + 1);
    await crawl({ minX: mx, minY: b.minY, maxX: b.maxX, maxY: my }, depth + 1);
    await crawl({ minX: b.minX, minY: my, maxX: mx, maxY: b.maxY }, depth + 1);
    await crawl({ minX: mx, minY: my, maxX: b.maxX, maxY: b.maxY }, depth + 1);
    return;
  }
  for (const it of got) items.set(it.indx, it);
  process.stdout.write(`\r요청 ${requests}회, 누적 ${items.size}건   `);
}

// 북한 전역을 덮는 범위 (EPSG:5186 미터)
await crawl({ minX: -150000, minY: 400000, maxX: 550000, maxY: 1150000 });

const out = [...items.values()]
  .filter((it) => it.data_ttl && Number.isFinite(it.x_crdnt) && Number.isFinite(it.y_crdnt))
  .map((it) => {
    const [lng, lat] = toLngLat(it.x_crdnt, it.y_crdnt);
    return { id: it.indx, name: it.data_ttl.trim(), cl: it.cl_code ?? '', lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
  })
  .sort((a, b) => a.id - b.id);

// 한 줄에 한 건: 저장소에서 diff 로 읽을 수 있게
fs.writeFileSync(OUT, `[\n${out.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`);
console.log(`\n${out.length}건 저장 → ${OUT}`);
