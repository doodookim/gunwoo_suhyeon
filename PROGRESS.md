# PROGRESS — 모바일 청첩장 셀프 제작

## 목표
- 미니멀하고 우아한 감성의 모바일 청첩장을 직접 제작 (특정 업체 디자인 복제가 아닌 자체 디자인)
- 내용보다 **하트 모양 QR코드를 먼저 확정**해 종이 청첩장 인쇄에 사용

## 완료
- 2026-12-20: 하트 QR 생성기 `qr/make-heart-qr.mjs` 작성 (예시 URL로 생성·스캔 검증 완료)
- 2026-12-20: 레퍼런스(마름모형 하트) 방식 `qr/make-heart-qr-diamond.mjs` 추가 → **이것을 기본으로 사용**. jsQR+ZXing 검증 통과

## 다음 할 일
- [x] 최종 URL 확정: **https://doodookim.github.io/gunwoo_suhyeon/** (저장소 doodookim/gunwoo_suhyeon, 처음 wedding으로 만들었다가 이름 변경)
- [x] 2026-12-20: Public 저장소 생성, 임시 "준비 중" 페이지 push, GitHub Pages(main 브랜치 루트) 활성화
- [x] 최종 QR 생성: qr/final/ (jsQR+ZXing 통과)
- [ ] 실제 휴대폰(아이폰 카메라, 네이버/카카오 스캐너)으로 스캔 테스트 후 인쇄
- [ ] 청첩장 본문 (인사말, 갤러리, 일정, 지도, 계좌, 방명록 등)

## 사용법 (Node.js, PowerShell/Git Bash 공통)
`node qr/make-heart-qr-diamond.mjs <URL> [색상] [출력폴더] [틈]` (기본), 구버전: `node qr/make-heart-qr.mjs <URL> [색상] [출력폴더]` → heart-qr.png(2400px), heart-qr.svg(인쇄용), heart-qr-transparent.svg

## 결정 사항
- 호스팅: GitHub Pages (무료, 만료 없음, 같은 URL에서 내용만 계속 수정 가능)
- QR: 오류정정 H, 하트 중앙에 QR + 2모듈 여백, 바깥은 장식 점. 원형 점은 고해상도 인식 실패 → 둥근 사각형 사용
- 주의: URL은 QR 인쇄 후 절대 바꾸지 않음 (끝에 `/` 포함 형태로 고정)
- 마름모형: QR을 45° 회전해 하트 아래 V자로, 위 두 변에 반원 2개를 붙여 장식 모듈로 채움. 위치 찾기 패턴 옆 1칸만 비워 인식률 확보
