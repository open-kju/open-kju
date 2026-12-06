// 수동 사전(gazetteer.manual.json) 좌표를 OpenStreetMap(Nominatim)과 대조한다.
//   node scripts/verify-coords.mjs          대조 결과만 출력
// 결과는 data/coord-check.json 에 저장된다. 반영은 사람이 확인한 뒤 수동 사전에 적용한다.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, DB_PATH, sleep } from './lib.mjs';

const file = path.join(ROOT, 'data', 'gazetteer.manual.json');
const manual = JSON.parse(fs.readFileSync(file, 'utf8')).places;
const db = new DatabaseSync(DB_PATH, { readOnly: true });
const usage = new Map(
  db.prepare("SELECT location_key k, COUNT(*) n FROM events WHERE location_key LIKE 'm:%' GROUP BY 1").all().map((r) => [r.k.slice(2), r.n]),
);
const km = (a, b) => {
  const R = 6371, d2r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * d2r, dLng = (b.lng - a.lng) * d2r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * d2r) * Math.cos(b.lat * d2r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const targets = manual.filter((p) => p.kind === 'site' && usage.has(p.name)).sort((a, b) => usage.get(b.name) - usage.get(a.name));
const out = [];
for (const p of targets) {
  let hit = null;
  for (const q of [p.name, ...p.aliases.slice(0, 2)]) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=kp&accept-language=ko&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'coord-check-script/0.1' } });
    await sleep(1100);
    if (!res.ok) continue;
    const list = await res.json();
    if (list.length) {
      hit = { q, name: list[0].display_name, lat: +list[0].lat, lng: +list[0].lon, type: `${list[0].category}/${list[0].type}` };
      break;
    }
  }
  const row = { name: p.name, n: usage.get(p.name), mine: [p.lat, p.lng], osm: hit, km: hit ? +km(p, hit).toFixed(2) : null };
  out.push(row);
  console.log(`${String(row.n).padStart(3)} ${p.name} → ${hit ? `${row.km}km  ${hit.type}  ${hit.name.slice(0, 50)}` : 'OSM에 없음'}`);
}
fs.writeFileSync(path.join(ROOT, 'data', 'coord-check.json'), JSON.stringify(out, null, 1));
