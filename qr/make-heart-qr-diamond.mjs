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
const color = process.argv[3] || '#000000';
const outDir = process.argv[4] || 'qr/out';
const GAP = Number(process.argv[5] ?? 0);
const B = Number(process.argv[6] ?? 0); // QR 바깥 장식 띠(모듈 수). 0 권장: 1 이상은 QR 여백이 사라져 인식이 불안정했음
if (!url) { console.error('URL을 입력하세요'); process.exit(1); }

// 마스크 패턴 선택: 같은 내용이라도 마스크(0~7)에 따라 무늬가 달라짐.
// 하트 아래 V자 테두리(QR 아래·오른쪽 바깥 줄)가 촘촘하고 끝 3칸이 꽉 찬 마스크를 골라
// 하트 끝이 테두리에서 혼자 삐져나와 보이지 않게 함 (끝에 가까운 테두리일수록 가중치↑)
const pickMask = () => {
  let best = null;
  for (let m = 0; m < 8; m++) {
    const q = QRCode.create(url, { errorCorrectionLevel: 'H', maskPattern: m });
    const n = q.modules.size, g = (r, c) => q.modules.get(r, c);
    let score = 0;
    for (let i = 8; i < n; i++) { const w = n - 1 - i < 10 ? 2 : 1; score += w * (g(n - 1, i) + g(i, n - 1)); }
    if (g(n - 1, n - 1) && g(n - 2, n - 1) && g(n - 1, n - 2)) score += 20;
    if (!best || score > best.score) best = { m, score, q };
  }
  return best;
};
const { m: mask, q: qr } = pickMask();
const N = qr.modules.size, S = N + 2 * B, R = S / 2; // S: 하트 마름모 한 변
const dark = new Set();
const key = (r, c) => `${r},${c}`;
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (qr.modules.get(r, c)) dark.add(key(r + B, c + B));

// 회전 전 좌표(x=열, y=행). 하트 마름모 = [0,S]², QR = [B,B+N]², 반원 중심: 윗변 중앙(R,0), 왼변 중앙(0,R)
// → 시계 방향 45° 회전 시 왼쪽 위 모서리가 하트 위 오목한 곳, 오른쪽 아래 모서리가 하트 끝이 됨
const circles = [[R, 0], [0, R]];
const finders = [[0, 0], [0, N - 7], [N - 7, 0]].map(([r, c]) => [r + B, c + B]);
const nearFinder = (r, c) => finders.some(([fr, fc]) => r >= fr - 1 && r <= fr + 7 && c >= fc - 1 && c <= fc + 7);
const inQR = (r, c, g = 0) => r >= B - g && r < B + N + g && c >= B - g && c < B + N + g;
let seed = Number(process.env.SEED ?? 20261220); // 장식 무늬 시드(환경변수 SEED로 변경 가능)
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const lo = -Math.ceil(R) - 1;
for (let r = lo; r < S; r++) for (let c = lo; c < S; c++) {
  if (inQR(r, c, GAP)) continue;                         // QR + 틈
  if (nearFinder(r, c)) continue;                        // 위치 찾기 패턴 보호
  const cx = c + 0.5, cy = r + 0.5;
  const inSquare = r >= 0 && c >= 0;
  if (!inSquare && !circles.some(([x, y]) => Math.hypot(cx - x, cy - y) < R + 0.35)) continue;
  const tip = (S - 1 - r) + (S - 1 - c);                 // 하트 끝에서의 거리
  const lowerEdge = r === S - 1 || c === S - 1;          // 아래 V자 바깥 줄
  if (tip <= 2 || rand() < (lowerEdge ? 0.8 : 0.5)) dark.add(key(r, c));
}

// SVG: 모듈을 그리고 하트(정사각형 ∪ 원 2개)로 잘라낸 뒤 45° 회전
let rects = '';
for (const k of dark) { const [r, c] = k.split(',').map(Number); rects += `<rect x="${c - 0.01}" y="${r - 0.01}" width="1.02" height="1.02"/>`; }
const rot = ([x, y]) => { const dx = x - R, dy = y - R; return [(dx - dy) / Math.SQRT2, (dx + dy) / Math.SQRT2]; };
const outline = [[0, 0], [S, 0], [S, S], [0, S]];
for (const [x, y] of circles) for (let i = 0; i < 360; i++) outline.push([x + R * Math.cos(i * Math.PI / 180), y + R * Math.sin(i * Math.PI / 180)]);
const pts = outline.map(rot);
const M = 3; // 바깥 여백
const minX = Math.min(...pts.map(p => p[0])) - M, maxX = Math.max(...pts.map(p => p[0])) + M;
const minY = Math.min(...pts.map(p => p[1])) - M, maxY = Math.max(...pts.map(p => p[1])) + M;
const W = maxX - minX, H = maxY - minY;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(3)} ${minY.toFixed(3)} ${W.toFixed(3)} ${H.toFixed(3)}" width="${Math.round(W * 20)}" height="${Math.round(H * 20)}">` +
  `<defs><clipPath id="heart"><rect x="0" y="0" width="${S}" height="${S}"/>` +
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
console.log(`QR 버전 ${qr.version} (${N}x${N}), 마스크 ${mask}, 틈 ${GAP}, 장식 띠 ${B}, 출력: ${outDir}`);
process.exit(allOk ? 0 : 2);
