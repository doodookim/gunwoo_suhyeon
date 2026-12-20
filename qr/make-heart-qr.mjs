// 하트 모양 QR코드 생성기 (Node.js, PowerShell/Git Bash 어디서나 실행 가능)
// 사용법: node qr/make-heart-qr.mjs <URL> [색상] [출력폴더]
//   예)  node qr/make-heart-qr.mjs https://아이디.github.io/wedding "#9b4a5a" qr/out
// 원리: 오류정정 H 등급 QR을 하트 한가운데 두고, 바깥은 장식 점으로 하트 모양을 채움.
//       QR 둘레에는 빈 여백(quiet zone)을 남겨 스캐너가 QR을 구분할 수 있게 함.
//       생성 후 jsQR로 여러 해상도에서 실제 디코딩되는지 자동 검증함.
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import { Resvg } from '@resvg/resvg-js';
import jsQR from 'jsqr';

const url = process.argv[2];
const color = process.argv[3] || '#9b4a5a';
const outDir = process.argv[4] || 'qr/out';
if (!url) { console.error('URL을 입력하세요'); process.exit(1); }

const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
const N = qr.modules.size;
const isDark = (r, c) => qr.modules.get(r, c) === 1;
const QZ = 2; // QR 둘레 빈 여백(모듈 수)

// 하트 곡선 (y는 위가 +). x: -16~16
const heart = [];
for (let i = 0; i < 720; i++) {
  const t = (i / 720) * Math.PI * 2;
  heart.push([16 * Math.sin(t) ** 3,
    13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]);
}
const inside = (x, y) => {
  let ok = false;
  for (let i = 0, j = heart.length - 1; i < heart.length; j = i++) {
    const [xi, yi] = heart[i], [xj, yj] = heart[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
};
const squareFits = (cy, s) => {
  for (let k = 0; k <= 40; k++) {
    const u = -s + (2 * s * k) / 40;
    if (!inside(u, cy + s) || !inside(u, cy - s) || !inside(-s, cy + u) || !inside(s, cy + u)) return false;
  }
  return true;
};
// 하트 안에 들어가는 가장 큰 정사각형(가로 중앙) 찾기
let best = { s: 0, cy: 0 };
for (let cy = -8; cy <= 4; cy += 0.1) {
  let lo = 0, hi = 16;
  for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; squareFits(cy, m) ? (lo = m) : (hi = m); }
  if (lo > best.s) best = { s: lo, cy };
}
const inner = N + 2 * QZ;                 // QR + 여백 칸 수
const pitch = (2 * best.s * 0.97) / inner; // 한 칸 크기(하트 좌표계)
const qx0 = -inner * pitch / 2;            // 여백 포함 QR 영역 왼쪽
const qy0 = best.cy + inner * pitch / 2;   // 위쪽(y는 위가 +)

// 장식 점 격자: QR 격자에 맞춰 하트 전체로 확장
const left = Math.floor((-17 - qx0) / pitch), right = Math.ceil((17 - qx0) / pitch);
const top = Math.floor((qy0 - 13) / pitch), bottom = Math.ceil((qy0 + 18) / pitch);
let seed = 20261220;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const distToEdge = (x, y) => Math.min(...heart.map(([hx, hy]) => Math.hypot(hx - x, hy - y)));

// 장식 점 후보: 하트 경계에서 반 칸 이상 안쪽인 칸만 (점이 하트 밖으로 삐져나가지 않게)
const cand = new Map(); // row -> [{col, edge}]
for (let row = top; row <= bottom; row++) {
  for (let col = left; col <= right; col++) {
    if (row >= 0 && row < inner && col >= 0 && col < inner) continue;
    const x = qx0 + (col + 0.5) * pitch, y = qy0 - (row + 0.5) * pitch;
    if (!inside(x, y)) continue;
    const d = distToEdge(x, y);
    if (d < pitch * 0.5) continue;
    if (!cand.has(row)) cand.set(row, []);
    cand.get(row).push({ col, edge: d < pitch * 1.5 });
  }
}
// 하트 아래 끝에서 점이 1개뿐인 줄은 한 줄 꼬리처럼 보이므로 제거
const bottomRows = [...cand.keys()].filter(r => r >= inner).sort((a, b) => b - a);
for (const r of bottomRows) { if (cand.get(r).length < 2) cand.delete(r); else break; }
// 끝은 가운데 점 하나로 마무리: 맨 아래 줄 = 중앙 1점, 그 윗줄들은 빈틈없이 채워 V자로 모이게
{
  const centerCol = (inner - 1) / 2; // QR 영역이 x=0 중앙에 있으므로 중앙 칸
  const rows = [...cand.keys()].sort((a, b) => b - a);
  cand.set(rows[0] + 1, [{ col: centerCol, edge: true }]);
  for (const r of rows.slice(0, 2)) cand.set(r, cand.get(r).map(c => ({ ...c, edge: true })));
}

const cells = []; // {col,row,type}
for (let row = 0; row < inner; row++) for (let col = 0; col < inner; col++) {
  const r = row - QZ, c = col - QZ;
  if (r >= 0 && r < N && c >= 0 && c < N && isDark(r, c)) cells.push({ col, row, type: 'qr', r, c });
}
for (const [row, list] of cand) for (const { col, edge } of list) {
  // 테두리 한 줄은 빈틈없이 → 하트 윤곽이 또렷함, 안쪽은 랜덤
  if (edge || rand() < 0.45) cells.push({ col, row, type: 'deco' });
}

// SVG 출력
const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= N - 7) || (r >= N - 7 && c < 7);
const minC = Math.min(...cells.map(c => c.col)), maxC = Math.max(...cells.map(c => c.col));
const minR = Math.min(...cells.map(c => c.row)), maxR = Math.max(...cells.map(c => c.row));
const pad = 3, W = maxC - minC + 1 + pad * 2, H = maxR - minR + 1 + pad * 2;
const X = col => col - minC + pad, Y = row => row - minR + pad;
let body = '';
for (const k of cells) {
  if (k.type === 'qr' && inFinder(k.r, k.c)) continue;
  // QR 데이터 점은 칸을 꽉 채우는 둥근 사각형(인식률↑), 장식 점은 작은 원
  if (k.type === 'qr') body += `<rect x="${X(k.col) - 0.01}" y="${Y(k.row) - 0.01}" width="1.02" height="1.02" rx="0.38"/>`;
  else body += `<circle cx="${X(k.col) + 0.5}" cy="${Y(k.row) + 0.5}" r="0.36"/>`;
}
for (const [fr, fc] of [[0, 0], [0, N - 7], [N - 7, 0]]) {
  const x = X(fc + QZ), y = Y(fr + QZ);
  body += `<path fill-rule="evenodd" d="M${x + 1.6},${y}h3.8a1.6,1.6 0 0 1 1.6,1.6v3.8a1.6,1.6 0 0 1 -1.6,1.6h-3.8a1.6,1.6 0 0 1 -1.6,-1.6v-3.8a1.6,1.6 0 0 1 1.6,-1.6z M${x + 1.9},${y + 1}h3.2a0.9,0.9 0 0 1 0.9,0.9v3.2a0.9,0.9 0 0 1 -0.9,0.9h-3.2a0.9,0.9 0 0 1 -0.9,-0.9v-3.2a0.9,0.9 0 0 1 0.9,-0.9z"/>`;
  body += `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.8"/>`;
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 20}" height="${H * 20}">` +
  `<rect width="100%" height="100%" fill="#ffffff"/><g fill="${color}">${body}</g></svg>`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'heart-qr.svg'), svg);
fs.writeFileSync(path.join(outDir, 'heart-qr-transparent.svg'), svg.replace('<rect width="100%" height="100%" fill="#ffffff"/>', ''));
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 2400 } }).render();
fs.writeFileSync(path.join(outDir, 'heart-qr.png'), png.asPng());

// 검증: 여러 크기로 렌더링해서 디코딩되는지 확인
let allOk = true;
for (const w of [2400, 1600, 1200, 800, 600, 400, 300, 250]) {
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: w } }).render();
  const res = jsQR(new Uint8ClampedArray(img.pixels), img.width, img.height);
  const ok = res?.data === url;
  allOk &&= ok;
  console.log(`${w}px 스캔: ${ok ? '성공' : '실패'}${res && !ok ? ` (읽힘: ${res.data})` : ''}`);
}
console.log(`QR 버전 ${qr.version} (${N}x${N}), 출력: ${outDir}`);
process.exit(allOk ? 0 : 2);
