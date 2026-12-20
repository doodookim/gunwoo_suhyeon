// 하트 QR (마름모형) 생성기 — Node.js, PowerShell/Git Bash 어디서나 실행 가능
// 사용법: node qr/make-heart-qr-diamond.mjs <URL> [색상] [출력폴더] [틈(모듈수, 기본 0)]
// 구조: QR을 45° 돌려 마름모로 세우면 하트의 아래 V자가 되고(아래 꼭짓점 = 하트 끝),
//       마름모 위쪽 두 변에 반원 두 개를 붙여 하트 윗부분을 만든다.
//       반원 안은 QR과 같은 격자·같은 네모 모듈로 채워 QR 경계가 티 나지 않게 한다.
//       단, 위치 찾기 패턴(큰 네모 3개) 바로 옆 1칸은 비워 스캐너가 패턴을 찾을 수 있게 한다.
//       생성 후 jsQR + ZXing 두 판독기로 여러 해상도에서 디코딩을 검증한다.
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import { Resvg } from '@resvg/resvg-js';
import jsQR from 'jsqr';
import { QRCodeReader, DecodeHintType, RGBLuminanceSource, BinaryBitmap, HybridBinarizer } from '@zxing/library';

const url = process.argv[2];
const color = process.argv[3] || '#9b4a5a';
const outDir = process.argv[4] || 'qr/out';
const GAP = Number(process.argv[5] ?? 0);
if (!url) { console.error('URL을 입력하세요'); process.exit(1); }

const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
const N = qr.modules.size, R = N / 2;
const dark = new Set();
const key = (r, c) => `${r},${c}`;
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (qr.modules.get(r, c)) dark.add(key(r, c));

// 회전 전 좌표(x=열, y=행). QR = [0,N]², 반원 중심: 윗변 중앙(R,0), 왼변 중앙(0,R)
// → 시계 방향 45° 회전 시 QR 왼쪽 위 모서리가 하트 위 오목한 곳, 오른쪽 아래 모서리가 하트 끝이 됨
const circles = [[R, 0], [0, R]];
const finders = [[0, 0], [0, N - 7], [N - 7, 0]];
const nearFinder = (r, c) => finders.some(([fr, fc]) => r >= fr - 1 && r <= fr + 7 && c >= fc - 1 && c <= fc + 7);
let seed = 20261220;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const lo = -Math.ceil(R) - 1;
for (let r = lo; r < N; r++) for (let c = lo; c < N; c++) {
  if (r >= 0 && c >= 0) continue;                       // QR 영역
  if (r >= -GAP && c >= -GAP) continue;                  // QR과의 틈
  if (nearFinder(r, c)) continue;                        // 위치 찾기 패턴 보호
  const cx = c + 0.5, cy = r + 0.5;
  if (!circles.some(([x, y]) => Math.hypot(cx - x, cy - y) < R + 0.35)) continue;
  if (rand() < 0.5) dark.add(key(r, c));
}

// SVG: 모듈을 그리고 하트(정사각형 ∪ 원 2개)로 잘라낸 뒤 45° 회전
let rects = '';
for (const k of dark) { const [r, c] = k.split(',').map(Number); rects += `<rect x="${c - 0.01}" y="${r - 0.01}" width="1.02" height="1.02"/>`; }
const rot = ([x, y]) => { const dx = x - R, dy = y - R; return [(dx - dy) / Math.SQRT2, (dx + dy) / Math.SQRT2]; };
const outline = [[0, 0], [N, 0], [N, N], [0, N]];
for (const [x, y] of circles) for (let i = 0; i < 360; i++) outline.push([x + R * Math.cos(i * Math.PI / 180), y + R * Math.sin(i * Math.PI / 180)]);
const pts = outline.map(rot);
const M = 3; // 바깥 여백
const minX = Math.min(...pts.map(p => p[0])) - M, maxX = Math.max(...pts.map(p => p[0])) + M;
const minY = Math.min(...pts.map(p => p[1])) - M, maxY = Math.max(...pts.map(p => p[1])) + M;
const W = maxX - minX, H = maxY - minY;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(3)} ${minY.toFixed(3)} ${W.toFixed(3)} ${H.toFixed(3)}" width="${Math.round(W * 20)}" height="${Math.round(H * 20)}">` +
  `<defs><clipPath id="heart"><rect x="0" y="0" width="${N}" height="${N}"/>` +
  circles.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${R}"/>`).join('') + `</clipPath></defs>` +
  `<rect x="${minX}" y="${minY}" width="${W}" height="${H}" fill="#ffffff"/>` +
  `<g transform="rotate(45) translate(${-R} ${-R})"><g clip-path="url(#heart)" fill="${color}">${rects}</g></g></svg>`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'heart-qr.svg'), svg);
fs.writeFileSync(path.join(outDir, 'heart-qr-transparent.svg'), svg.replace(/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="[^"]+" fill="#ffffff"\/>/, ''));
fs.writeFileSync(path.join(outDir, 'heart-qr.png'), new Resvg(svg, { fitTo: { mode: 'width', value: 2400 } }).render().asPng());

// 검증
const zx = new QRCodeReader();
const hints = new Map([[DecodeHintType.TRY_HARDER, true]]);
let allOk = true;
for (const w of [2400, 1600, 1200, 800, 600, 400, 300, 250]) {
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: w } }).render();
  const px = new Uint8ClampedArray(img.pixels);
  const a = jsQR(px, img.width, img.height)?.data === url;
  const lum = new Uint8ClampedArray(img.width * img.height);
  for (let i = 0; i < lum.length; i++) lum[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) | 0;
  let b = false;
  try { b = zx.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(lum, img.width, img.height))), hints).getText() === url; } catch {}
  allOk &&= a && b;
  console.log(`${w}px  jsQR: ${a ? '성공' : '실패'}  ZXing: ${b ? '성공' : '실패'}`);
}
console.log(`QR 버전 ${qr.version} (${N}x${N}), 틈 ${GAP}, 출력: ${outDir}`);
process.exit(allOk ? 0 : 2);
