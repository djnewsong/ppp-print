# PPP 사이트 미디어와 디자인 출처

## 디자인 기준 템플릿

2026-11 리뉴얼에서 레이아웃 규격을 참고한 오픈소스 템플릿입니다. 코드를 그대로 복사하지 않고, 그리드 폭과 여백 리듬, 헤더 구조, 섹션 간격, 카드 테두리 기준만 가져와 PPP 색과 타이포로 다시 만들었습니다.

| 저장소 | 라이선스 | 별 | 데모 | 판단 |
|---|---|---|---|---|
| [matt765/Tailcast](https://github.com/matt765/Tailcast) | MIT | 414 | https://tailcast.vercel.app | **채택.** 올다크 배경, 1단 단일 헤더, 넉넉한 섹션 리듬, 상업형 구조(가격, FAQ, CTA) |
| [anthonylan/angie](https://github.com/anthonylan/angie) | MIT | 95 | https://angie.temaly.com | 크림 배경과 스티커 브루탈리즘. 올블랙이 아니라 제외 |
| [heshify/monolume](https://github.com/heshify/monolume) | MIT | 29 | https://monolume.vercel.app | 초대형 타이포와 여백만 참고. 라이트 톤이라 제외 |
| [markhorn-dev/astro-nano](https://github.com/markhorn-dev/astro-nano) | MIT | 957 | https://astro-nano-demo.vercel.app | 다크지만 개발자 블로그형이라 제외 |
| [CloudCannon/urban-jekyll-template](https://github.com/CloudCannon/urban-jekyll-template) | MIT | 185 | https://teal-worm.cloudvent.net | 라이트 에이전시 템플릿이라 제외 |
| [mearashadowfax/ScrewFast](https://github.com/mearashadowfax/ScrewFast) | MIT | 1.4k | https://screwfast.uk | 라이트 커머스 톤이라 제외 |

Tailcast에서 가져온 규격은 `src/styles/Theme.css`와 `src/components/Navbar.astro`에 적힌 값입니다. 컨테이너 폭 62.5rem / 68.75rem / 75rem, 헤더 80px, 카드 테두리 5~15% 화이트, 섹션 상하 리듬(12/24 단위)을 PPP 그리드에 맞춰 다시 잡았습니다.

Tailcast 원문 라이선스: MIT License, Copyright (c) 2022-2026 Mateusz Wyrębek. 전문은 저장소의 `license` 파일에 있습니다. `assets/site.css`와 `builder.html` 상단 주석에도 같은 내용을 적어 두었습니다.

## 실제 공장 사진

2026-11-30에 영권 님이 보내 주신 공장·출력 실사입니다. 원본은 `attachments/2026-11-30/`에 있고, 사이트에는 웹 용량에 맞게 자르고 줄여 `assets/real/`에 담았습니다. 가짜 고객사명과 후기는 넣지 않았습니다.

| 파일 | 내용 | 쓰는 곳 |
|---|---|---|
| `real/hero-taegukgi.jpg` (1100×1375) | 태극기 빈티지 크랙 프린트를 넣은 흰 티셔츠 | 홈 히어로, 프레스 탭 상단 |
| `real/gangsheet-film.jpg` (1200×750) | 60cm 풀폭 갱시트 필름에 같은 도안이 반복 출력된 모습 | 홈 제작 사례 01 |
| `real/print-detail.jpg` (800×500) | 크랙 프린트 매크로, 화이트 원단 위 발색 | 홈 제작 사례 02 |
| `real/press-160.jpg` (1200×750) | 160.0도로 맞춘 열프레스 | 홈 제작 사례 03 |
| `real/powder-line.jpg` (1200×750) | 파우더 쉐이커와 출력 필름 롤 | 홈 제작 사례 04 |
| `real/printer-wide.jpg` (1600×1066) | 60cm DTF 프린터 출력 장면 | DTF 필름 탭 상단 |

원본 중 고객사 로고나 선수 사진이 크게 들어간 작업물은 초상·상표 문제를 피하려고 사이트에 넣지 않았습니다.

## 스튜디오 컷

| 파일 | 내용 | 쓰는 곳 |
|---|---|---|
| `scene-special.jpg` (1536×1024) | 렌티큘러 3D 프린트 원단 매크로 | 180cm 승화·스페셜 상단 |
| `scene-builder.jpg` (900×1500) | 갱시트 빌더에서 도안을 꽉 채운 60cm × 1m 화면 캡처 | 홈 갱시트 빌더 소개 |
| `og-image.jpg` (1200×630) | 로고와 티셔츠 컷 합성 | 카카오톡, 스레드 등 공유 썸네일 |

## 로고

| 파일 | 내용 |
|---|---|
| `logo.png` (640×640) | PPP 로고 원본. 파비콘, 애플 터치 아이콘, 푸터 |
| `logo-band.png` (848×328) | 로고의 삼색 별 띠만 잘라 낸 헤더용 마크 |

## 폰트

폰트는 모두 SIL Open Font License 1.1입니다. Pretendard는 원저작자 배포본을, Space Grotesk와 Instrument Serif는 Google Fonts 배포본을 같은 이름으로 자체 호스팅합니다.

## 이전 버전

2026-11 이전 페이지에 쓰던 Pexels 무료 라이선스 영상과 사진(`hero-fabric.mp4`, `studio-film.mp4`, `photo-*.jpg`)과, 2026-11-23에 만든 스튜디오 컷(`scene-hero.jpg`, `scene-film.jpg`, `scene-press.jpg`, `scene-hoodie.jpg`, `scene-sublimation.jpg`)은 실제 공장 사진으로 바꾸면서 저장소에서 제거했습니다. 이전 커밋에서 확인할 수 있습니다.
