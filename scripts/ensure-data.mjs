// 스냅샷이 없으면 저장소에 든 기록(data/events, 지명 사전)으로 만든다. 네트워크를 쓰지 않는다.
// npm run dev / build 앞에서 자동 실행되므로 클론 직후에도 바로 화면이 뜬다.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, OUT_DIR } from './lib.mjs';

if (!fs.existsSync(path.join(OUT_DIR, 'snapshot.json'))) {
  console.log('스냅샷이 없어 저장소의 기록으로 만듭니다 (data/events → public/data/snapshot.json)');
  for (const args of [['scripts/events.mjs', 'load'], ['scripts/geocode.mjs'], ['scripts/export.mjs']]) {
    execFileSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });
  }
}
