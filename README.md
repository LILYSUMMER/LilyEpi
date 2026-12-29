# Epispace — AI Film & Immersive Creative Studio

홈 문구는 `content/en.json`과 `content/ko.json`만 고칩니다. 두 파일의 키는 같아야 합니다.
공개 페이지에 가격이나 전화번호를 노출하지 않습니다. 문의는 이메일로 연결합니다. `npm run build`가 한영 원본과 생성 페이지, 뉴스, 기존 랜딩 및 제안서의 공개 문구를 검사합니다.
로컬에서는 `npm run build`로 한·영 홈과 광고 페이지(`campaigns.html`, `en/campaigns.html`)를 함께 만듭니다.
`main`에 push하면 GitHub Action이 같은 빌드를 돌려 결과를 커밋합니다.

## 영화와 가상옥외광고 미리보기

`assets/selected/`가 없는 체크아웃은 웅디 영화만 표시합니다. 웹용 미디어가 있는 체크아웃에서는 Softwake 광고와 웅디가 함께 표시됩니다. 목록에서 확인이 필요한 작품은 넣지 않습니다. 일부 파일만 있으면 빌드가 중단됩니다.

서버 없이 홈만 검토하려면 `npm run build` 후 `node scripts/preview-home.js`를 실행하고 같은 폴더의 `preview-ko.html` 또는 `preview-en.html`을 엽니다. 이 로컬 파일은 통계 수집 없이 상대 경로로 미디어를 읽고, YouTube는 새 탭에서 열며, 캠페인 등 홈 밖의 링크는 운영 사이트로 연결합니다. 미리보기 HTML은 커밋하지 않습니다.

별도 패키지 설치 없이 Node 20+에서 빌드한 뒤 `python3 -m http.server 4392 --bind 127.0.0.1`로 실행합니다.
`http://127.0.0.1:4392/ko/`(영어 `/`)에서 영화·이미지·전시를 분류별로 볼 수 있습니다. 작품을 열면 좌우 버튼이나 방향키로 같은 분류 안에서 이동합니다. 이미지는 스와이프도 지원합니다. 영상은 무음 미리보기이며, 모션 감소 또는 데이터 절약 환경에서는 직접 재생하기 전까지 스틸을 표시합니다. 웅디 카드에서 `영화 보기`를 선택할 때만 YouTube 플레이어를 불러오고, 닫으면 재생을 종료합니다. 외부 플레이어를 사용할 수 없는 환경에는 YouTube 직접 링크가 있습니다.

홈은 `assets/films/studio.css`와 `studio.js`를 사용합니다. `selection.items`에 한영 순서와 ID를 맞춰 작품을 넣습니다. 각 ID에 해당하는 `assets/selected/{id}.webp`와 `clip: true`인 경우에만 `{id}.mp4`(무음 H.264, faststart)를 사용합니다. `play: true`이면 `{id}-play.mp4`를 감상 화면에서 소리와 함께 재생합니다. 웹용 파생본만 포함하고 원본 영상, 개인 서류나 아카이브 경로는 올리지 않습니다. `short`는 `assets/films/` 스틸과 장면 루프, 포스터, `film.video`의 YouTube 동영상 ID를 사용합니다. `visuals.scenes`는 `showcase.items`의 ID로 AI 거리 원본을 해당 캠페인 및 카메라와 연결합니다. 실제 모델은 기획 페이지(`/campaigns.html`, 영어 `/en/campaigns.html`) 또는 카메라 진입 후에만 로드합니다.
카메라 체험에는 HTTPS 또는 루프백 보안 컨텍스트가 필요합니다. QR은 배포 도메인으로 연결됩니다.

- `#tide`, `#zest`, `#bloom`, `#runway`, `#woongdee`는 집행 실적이 아닌 독립 콘셉트입니다. 홈의 기존 캠페인 링크는 같은 언어의 기획 페이지로 연결됩니다. 기획 페이지와 카메라는 `assets/virtual-ooh-ar/campaign-scene.js`와 `models/`의 입체 모델, 조명과 시간축을 공유합니다. 거리 배경과 정적 포스터를 제외한 주인공은 실제 3D입니다. WebGL 미지원 시에는 포스터가 남습니다.
- `virtual-ooh-ar.html?campaign=zest`와 같이 열면 해당 장면부터 시작합니다. 기존 `sign`, `product`도 유지됩니다. `&view=ar` 또는 `&view=desk`로 레이아웃을 지정할 수 있습니다.
- 기본 모드는 GPS 없이 탭한 방향에 연출을 띄웁니다. 기기 회전은 반영하지만 이동 거리나 벽·바닥을 측정하지 않습니다. 동작 센서 없이 시작하면 화면 고정 방식입니다. 별도 GPS 버튼만 위치 권한을 요청합니다. 실제 배포 전 iOS Safari와 Android Chrome에서 카메라 허용/거부, 회전·재배치·재생, 종료 시 카메라 해제를 확인합니다.
- 카메라 페이지의 미리보기는 드래그·좌우 방향키, 배치 후에는 드래그·핀치로 제품을 돌리거나 크기를 조절합니다. WebXR `immersive-ar` 지원 기기에는 5개 작품에 한해 별도 바닥 배치 버튼이 나타납니다. `hit-test`를 허용하면 실제 수평면을 찾아 링이 표시됩니다. 탭해서 놓고 걸어 보세요. 다음 탭은 이동입니다. 세션 간 저장, 건물 인식이나 실측 깊이 가림은 하지 않습니다.
- `npm test`는 한·영 링크와 미디어, QR 14개, 웹과 AR의 재생 일치, 입체 클릭 영역, 실제 크기 모드의 위치 고정, 장면별 삼각형과 렌더 객체 예산을 확인합니다.
- GA4의 `ooh_concept_view`, `ooh_replay`, `ooh_explore`, `ooh_ar`, `ooh_inquiry`는 각각 콘셉트 표시, 연출 재생, 기획 페이지 이동, AR 페이지 이동, 메일 링크 클릭입니다. 메일 클릭은 접수 건수가 아닙니다. `concept_id`로 소재를 구분합니다. `ooh_ar_shown`의 `mode`는 `manual`(방향 배치), `fixed`(화면 고정), `surface`(WebXR 바닥), `onsite`(현장), `ahead`(현장 외)로 나뉩니다. `spot`은 현장 모드에서만 기록합니다. `ooh_ar_reposition`, `ooh_ar_replay`, `ooh_ar_sheet`는 각각 다시 배치, 다시 재생, 상세 열람입니다.
- 프로젝트·데모·캠페인 문의는 `contact@epispace.kr`로 바로 메일을 작성합니다. 캠페인을 선택하면 프로젝트 문의 제목에 해당 이름이 들어갑니다. `ooh_email_click`의 `source`로 홈과 기획 페이지의 `header`, `menu`, `brief`, `demo`, `contact`, `footer` 및 AR의 `sheet`, `station`을 구분합니다. AR은 기존 `ooh_ar_contact`도 같은 클릭에 기록하므로 합산하지 않습니다. 클릭은 발송 완료가 아니며 좌표나 카메라 프레임은 이벤트에 넣지 않습니다.

### 연출 기준과 모바일 예산

[자크뮈스의 거리 연출 제작기](https://www.papermag.com/jacquemus-purse-cars)에서 실제 거리와 반사·그림자의 관계를, [메이블린 사례](https://www.marketingbrew.com/stories/2023/10/26/why-some-brands-are-embracing-fake-out-of-home)에서 제품의 쓰임이 장면의 원인이 되는 방식을 참고했습니다. [디스트릭트 인터뷰](https://ifdesign.com/en/if-magazine/interview-digital-public-art-by-dstrict)는 고래와 물을 한 흐름으로 읽히게 하는 동작의 참고 자료입니다. 고정 전광판 착시를 그대로 쓰지 않고 관객이 돌려 볼 수 있는 입체로 설계했습니다.

| 장면 | 도입 → 기억할 순간 | 캠페인 참여 제안 |
|---|---|---|
| High Tide | 원경의 푸른 점 → 가까이 몸을 트는 고래의 발광 무늬와 꼬리 | 축제 상영 일정 |
| GYULBIT | 금속 탭 → 반동과 렌즈를 스치는 감귤, 로고를 감싸는 과즙 | 매장 시음 |
| ÉCLOS | 분사구 → 안개가 지나간 궤적을 따라 열리는 꽃봉오리 | 시향 예약 |
| FOLD | 지퍼의 이동 → 가방에서 관객 앞으로 풀리는 원단과 조명 | 피팅 예약 |
| WOONGDEE | 수면 파문 → 솟아올라 윙크하고 손 흔드는 웅디 | 골목별 포토 스탬프 |

선택한 모듈만 로드하고 전환 시 형상·재질·텍스처와 인스턴스 버퍼를 해제합니다. 제품 표면과 라벨용 텍스처는 최대 1024px, 웹 미리보기는 최대 210만 픽셀, 일반 카메라 오버레이는 최대 165만 픽셀입니다. 입자·방울·지퍼 등 반복 형상은 묶어 그리고, 웅디의 반사는 전체 장면을 다시 그리지 않고 수면에서 계산합니다. 모바일 성능은 실기기에서 최초 로딩과 반복 전환 후 프레임 시간·발열·화면 회전까지 따로 확인해야 합니다. 정적 시연 영상의 프레임률은 기기 성능 지표가 아닙니다.

앱 설치 없이 브라우저에서 바로 즐기는 Jeju AR 여행, Epispace의 랜딩 페이지입니다.

## 🚀 프로젝트 개요

- **목적**: 제주 관광지를 인터랙티브 AR/NFC 트레일로 변환하는 Web-AR 솔루션 소개
- **키 메시지**: "앱 설치 없이 브라우저에서 바로 즐기는 Jeju AR 여행"
- **톤**: Warm, Futuristic, Clean
- **타겟**: 관광지 운영자, 지자체, 관광객

## 🛠 기술 스택

- **Frontend**: HTML5, Tailwind CSS 3.x, Vanilla JavaScript
- **폰트**: Noto Sans KR, Inter
- **이미지**: WebP 포맷, Lazy Loading
- **애니메이션**: CSS Transitions, Lottie (placeholder)
- **AR**: A-Frame (placeholder)
- **성능**: Lighthouse 최적화

## 🎨 디자인 시스템

### 색상 팔레트
- **Primary**: #FF6B00 (Orange)
- **Secondary**: #00B894 (Green)
- **Dark**: #222222
- **Light**: #F5F5F5

### 타이포그래피
- **Primary Font**: Noto Sans KR
- **Secondary Font**: Inter
- **Weights**: 400, 700

## 📁 프로젝트 구조

```
LilyEpi/
├── index.html               # 메인 랜딩 페이지
├── cherry-blossom-ar.html   # 🌸 벚꽃 터널 AR 포토존
├── design-tokens.json       # 디자인 토큰
├── assets/                  # 정적 자원
│   ├── images/             # 이미지 파일들
│   ├── jeju-hero-bg.webp   # 히어로 배경 (WebP)
│   ├── cherry-blossom-ar/  # 🌸 벚꽃 AR 리소스
│   │   ├── target.mind     # MindAR 이미지 타겟
│   │   ├── relief.glb      # 3D 모델
│   │   ├── petal.png       # 꽃잎 이미지
│   │   └── guide.png       # 가이드 이미지
│   └── epispace-business-proposal.pdf
├── README.md               # 프로젝트 문서
└── package.json            # 의존성 관리
```

## 🚀 설치 및 실행

### 1. 저장소 클론
```bash
git clone https://github.com/your-username/LilyEpi.git
cd LilyEpi
```

### 2. 로컬 서버 실행
```bash
# Python 3
python -m http.server 8000

# Node.js
npx serve .

# PHP
php -S localhost:8000
```

### 3. 브라우저에서 확인
```
http://localhost:8000/sample.html
```

## 🎯 주요 기능

### 1. 🌸 벚꽃 터널 AR 포토존 (NEW!)
- **MindAR.js + A-Frame** 기반 이미지 트래킹 AR
- 직접 색칠한 도안이 3D 모델로 살아나는 인터랙티브 체험
- 고화질 스크린샷 (2048px+) 및 SNS 공유 기능
- 5초 카운트다운 + 셔터 효과로 포토존 경험 제공
- 떨어지는 벚꽃잎 파티클 효과

### 2. 반응형 디자인
- Desktop (1440px), Mobile (360px) 최적화
- Tailwind CSS Breakpoints 활용
- 모바일 퍼스트 접근법

### 3. 성능 최적화
- **Lighthouse Scores**: Performance ≥ 90, Accessibility ≥ 95
- WebP 이미지 포맷 사용
- Lazy Loading 구현
- 폰트 preconnect 최적화

### 4. 사용자 경험
- Sticky Navigation (투명→흰색 전환)
- Smooth Scrolling
- Hover Effects
- Testimonial Carousel

## 📱 섹션 구성

1. **Sticky Nav**: 투명 배경에서 스크롤 시 흰색으로 전환
2. **Hero**: 풀뷰 이미지 + 그라디언트 + Lottie 애니메이션
3. **3-Feature Cards**: NFC, AR 스토리, 데이터 대시보드
4. **How-it-Works**: 3단계 작동 방식 일러스트
5. **Testimonial Carousel**: 고객 후기 슬라이드
6. **Secondary CTA**: 협업 문의 및 제안서 다운로드
7. **Dark Footer**: 회사 정보 및 링크

## 🚀 배포 가이드

### 1. GitHub Pages (권장 - AR 기능 지원)

> ⚠️ **중요**: AR 기능(카메라 접근)을 위해서는 반드시 **HTTPS**가 필요합니다. GitHub Pages는 자동으로 HTTPS를 제공합니다.

```bash
# 1. GitHub 저장소 설정에서 Pages 활성화
# Repository → Settings → Pages → Source: main branch

# 2. 또는 gh-pages 브랜치 사용
git checkout -b gh-pages
git push origin gh-pages
```

**배포 URL**: `https://<username>.github.io/LilyEpi/`

### 2. Vercel 배포 (권장)
```bash
# Vercel CLI 설치
npm i -g vercel

# 배포 (HTTPS 자동 제공)
vercel --prod
```

### 3. 정적 호스팅 (Netlify)
```bash
# Netlify CLI 설치
npm install -g netlify-cli

# 배포
netlify deploy --prod
```

### 🔐 AR 기능을 위한 HTTPS 설정

벚꽃 AR 기능은 카메라 접근을 위해 HTTPS가 필수입니다:

| 환경 | HTTPS | AR 지원 |
|------|-------|---------|
| GitHub Pages | ✅ 자동 | ✅ |
| Vercel | ✅ 자동 | ✅ |
| Netlify | ✅ 자동 | ✅ |
| localhost | ✅ 예외 허용 | ✅ |
| HTTP 서버 | ❌ | ❌ |

### 📱 로컬 모바일 테스트 (ngrok)

```bash
# 로컬 서버 실행
python -m http.server 3000

# 다른 터미널에서 ngrok 실행
ngrok http 3000

# ngrok이 제공하는 HTTPS URL로 모바일 접속
# https://xxxx-xxx-xxx.ngrok.io
```

## 🔧 개발 팁

### 1. 이미지 최적화
```bash
# WebP 변환
cwebp input.jpg -o output.webp -q 80

# 여러 크기 생성
cwebp input.jpg -o output-800.webp -size 80000
cwebp input.jpg -o output-1200.webp -size 120000
```

### 2. 성능 모니터링
```bash
# Lighthouse CLI
npm install -g lighthouse
lighthouse https://your-site.com --output html
```

### 3. 폰트 최적화
```html
<!-- 폰트 preload -->
<link rel="preload" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700&display=swap" as="style">
```

## 📊 성능 목표

- **Performance**: ≥ 90
- **Accessibility**: ≥ 95
- **Best Practices**: ≥ 90
- **SEO**: ≥ 90

## 🔮 향후 계획

- [x] A-Frame AR 씬 구현 (🌸 벚꽃 터널 AR 완료!)
- [ ] Lottie 애니메이션 추가
- [ ] 다국어 지원 (영어, 중국어)
- [ ] PWA 기능 추가
- [ ] 실시간 방문자 통계 대시보드
- [ ] 추가 AR 포토존 템플릿 개발

## 📞 문의

- **Email**: contact@epispace.kr
- **Instagram**: [@epispace.official](https://www.instagram.com/epispace.official/)
- **Blog**: [브런치](https://brunch.co.kr/@sooryeonyoun)

## 📄 라이선스

© 2026 Epispace. All rights reserved.