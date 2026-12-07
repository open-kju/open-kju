// 사이트 아이콘을 만든다: 레이더 원 안의 옆모습. public/ 에 favicon·터치 아이콘·512px 원본을 쓴다.
// 인물 레이어(scripts/assets/icon-head.png)만 그림이고 나머지는 여기서 벡터로 그린다.
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ROOT } from './lib.mjs';

const head = fs.readFileSync(path.join(ROOT, 'scripts', 'assets', 'icon-head.png')).toString('base64');
const ticks = [0, 90, 180, 270].map((a) => `<line x1="256" y1="49" x2="256" y2="82" transform="rotate(${a} 256 256)"/>`).join('');

export const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <clipPath id="ring"><circle cx="256" cy="256" r="205"/></clipPath>
    <linearGradient id="beam" gradientUnits="userSpaceOnUse" x1="256" y1="256" x2="420" y2="130">
      <stop offset="0.35" stop-color="#35d0ba" stop-opacity="0.75"/><stop offset="1" stop-color="#35d0ba" stop-opacity="0.2"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="#080b0e"/>
  <g fill="none" stroke="#35d0ba">
    <circle cx="256" cy="256" r="150" stroke-opacity="0.22" stroke-width="2"/>
    <circle cx="256" cy="256" r="110" stroke-opacity="0.14" stroke-width="2"/>
  </g>
  <g clip-path="url(#ring)">
    <path d="M256 256L446 152A216 216 0 0 0 407 103Z" fill="url(#beam)"/>
    <image href="data:image/png;base64,${head}" x="62" y="100" width="388" height="388"/>
  </g>
  <g fill="#f2a93b"><circle cx="355" cy="112" r="6.5"/><circle cx="413" cy="193" r="6.5"/><circle cx="391" cy="256" r="6.5"/></g>
  <g fill="none" stroke="#35d0ba" stroke-width="6" stroke-linecap="round"><circle cx="256" cy="256" r="207"/>${ticks}</g>
</svg>`;

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = { 'icon-512.png': 512, 'apple-touch-icon.png': 180, 'favicon.png': 64 };
  for (const [name, size] of Object.entries(out)) {
    const png = new Resvg(iconSvg, { fitTo: { mode: 'width', value: size } }).render().asPng();
    fs.writeFileSync(path.join(ROOT, 'public', name), png);
    console.log(`${name} ${size}px ${(png.length / 1024).toFixed(0)} KB`);
  }
}
