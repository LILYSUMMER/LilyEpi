import * as THREE from 'three';
import { buildCampaign, glowTexture, lightStudio, seeded } from './campaign-scene.js';
import { turnControls } from './turn.js';
import { startSurface } from './surface-ar.js';
import { drawQR } from './campaign-qr.js';

// 광고판이 떠 있을 자리입니다. declination은 그 지역의 자편각(나침반의 북쪽이 진북에서 동쪽으로 틀어진 각도)이라,
// 자리를 다른 도시로 옮기면 함께 바꿔야 광고판이 엉뚱한 방향에 뜨지 않습니다.
// radius 안에 있으면 실제 자리에 띄우고, 더 멀면 보는 사람 앞쪽에 띄웁니다.
// 휴대폰 위치가 잡히면 가까운 자리를 씁니다. 그 전에는 시간대로 고릅니다.
const SPOTS = {
  vancouver: { id: 'vancouver', lat: 49.2856, lng: -123.127619, declination: 15.4, radius: 500, file: 'occluders.json' },
  seogwipo: { id: 'seogwipo', lat: 33.245547, lng: 126.564409, declination: -8, radius: 500, file: 'occluders-seogwipo.json' },
};
const PLACE = {
  vancouver: { ko: '랍슨 스트리트', en: 'Robson Street' },
  seogwipo: { ko: '이중섭거리', en: 'Lee Jung-seop Street' },
};

function guessSpot() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  return tz === 'Asia/Seoul' ? SPOTS.seogwipo : SPOTS.vancouver;
}

let spot = guessSpot();

function placeName(id = spot.id) {
  return PLACE[id][PAGE_LANG] || PLACE[id].en;
}

// 단위는 m입니다. lift는 땅에서 광고판 아래 끝까지의 높이입니다.
const BOARD = { width: 8, height: 3, lift: 7 };
const EYE = 1.5;
const AHEAD = 32;
// 휴대폰 기본 카메라가 긴 변 쪽으로 담는 각도입니다. 실제와 크게 다르면 휴대폰을 돌릴 때 광고판이 거리 위에서 미끄러집니다.
const CAMERA_FOV = 67;

// 예시 가게의 영업시간입니다. 보는 사람의 현지 시각에 맞춰 광고판의 '영업 중' 문구가 바뀝니다.
const HOURS = { open: 10, close: 20 };

const AD = {
  ko: {
    name: '귤빛 카페',
    product: '귤차',
    tagline: '걷다가 잠깐, 귤차 한 잔',
    open: '지금 영업 중',
    closed: '오전 10시에 열어요',
    here: '바로 여기',
    offer: 'AR 광고를 보고 오셨다고 말씀하시면 귤차 사이즈를 올려 드려요',
    sample: '예시',
    card: {
      badge: '예시 가게',
      hours: '매일 오전 10시 ~ 오후 8시',
      offer: 'AR 광고를 보고 오셨다고 말씀하시면 귤차 사이즈를 올려 드립니다.',
      about: '에피스페이스가 만든 AR 가상 옥외광고 예시입니다. 실제 간판은 없고, 그 자리에서 휴대폰을 든 사람에게만 보입니다. 위치와 문구, 언어는 언제든 바꿀 수 있습니다.',
      cta: '우리 거리에도 띄우기',
      close: '닫기',
    },
  },
  en: {
    name: 'Gyulbit Café',
    product: 'Tangerine tea',
    tagline: 'Take a break with a tangerine tea',
    open: 'Open now',
    closed: 'Opens at 10 am',
    here: 'Right here',
    offer: 'Mention this AR sign and we’ll size up your tangerine tea',
    sample: 'SAMPLE',
    card: {
      badge: 'Sample shop',
      hours: 'Open daily, 10 am to 8 pm',
      offer: 'Mention the AR sign and we’ll size up your tangerine tea.',
      about: 'A sample of virtual out-of-home made by Epispace. There is no real sign. Only people holding up a phone on the spot can see it, and the place, the words and the language can change at any time.',
      cta: 'Put one on our street',
      close: 'Close',
    },
  },
  zh: {
    name: '橘光咖啡',
    product: '橘子茶',
    tagline: '走累了吗？来杯橘子茶吧',
    open: '营业中',
    closed: '上午10点营业',
    here: '就在这里',
    offer: '出示这则AR广告，橘子茶免费升杯',
    sample: '示例',
    card: {
      badge: '示例店铺',
      hours: '每天上午10点至晚上8点营业',
      offer: '出示这则AR广告，橘子茶即可免费升杯。',
      about: '这是Epispace制作的AR虚拟户外广告示例。现场并没有真的广告牌，只有在那里举起手机的人才能看到。位置、文字和语言随时都可以更换。',
      cta: '咨询合作',
      close: '关闭',
    },
  },
  ja: {
    name: 'みかん色カフェ',
    product: 'みかん茶',
    tagline: '散歩の途中に、みかん茶を一杯',
    open: '営業中',
    closed: '10時から営業',
    here: 'すぐそこ',
    offer: 'このAR広告を見せると、みかん茶をサイズアップ',
    sample: 'サンプル',
    card: {
      badge: 'サンプル店舗',
      hours: '毎日10時〜20時営業',
      offer: 'このAR広告をお見せいただくと、みかん茶を無料でサイズアップします。',
      about: 'Epispaceが制作したARバーチャル屋外広告のサンプルです。実際の看板はなく、その場でスマートフォンをかざした人にだけ見えます。場所や文言、言語はいつでも変えられます。',
      cta: '導入のご相談',
      close: '閉じる',
    },
  },
};

const CAMPAIGNS = {
  tide: {
    name: 'High Tide',
    ko: { hours: '밴쿠버 · 해양 축제', offer: '해가 지면 랍슨 스트리트가 바다가 됩니다.', about: '불빛을 따라 헤엄치는 거대한 고래가 관객을 축제 거리로 이끄는 AR 초대장입니다.' },
    en: { hours: 'Vancouver · Ocean festival', offer: 'After dark, Robson Street becomes an ocean.', about: 'A luminous humpback swims through the city lights, inviting people to follow it to a waterfront festival.' },
    zh: { hours: '温哥华 · 海洋节', offer: '夜幕降临，罗布森街化作海洋。', about: '发光的座头鲸游过城市的灯海，邀请人们前往海滨参加海洋节。' },
    ja: { hours: 'バンクーバー · 海の祭典', offer: '日が暮れると、ロブソン通りが海になる。', about: '街の光の中を泳ぐ大きなクジラが、海辺のお祭りへと人々を誘います。' },
  },
  zest: {
    name: 'GYULBIT',
    ko: { hours: '제주 · 감귤 소다', offer: '제주의 햇살을 한 모금에.', about: '귤빛 소다 한 캔을 열면 감귤과 탄산 방울이 서귀포 골목 가득 터져 나오는 신제품 공개 장면입니다.' },
    en: { hours: 'Jeju · Tangerine soda', offer: 'A sip of Jeju sunshine.', about: 'A giant can of GYULBIT opens above a Seogwipo street, sending fresh tangerines and sparkling droplets into the air.' },
    zh: { hours: '济州 · 柑橘汽水', offer: '一口喝下济州的阳光。', about: '巨大的汽水罐在西归浦街头上空开启，鲜橘与气泡在空中飞溅，揭开新品的面纱。' },
    ja: { hours: '済州 · みかんソーダ', offer: '済州の陽ざしをひとくち。', about: '西帰浦の街に浮かぶ大きな缶から、みかんと炭酸のしずくが弾ける新商品のお披露目です。' },
  },
  bloom: {
    name: 'ÉCLOS',
    ko: { hours: '서울 · 향수', offer: '향기가 눈앞에 피어납니다.', about: '서울 거리를 무대로 한 향수 출시 콘셉트입니다. 석양을 머금은 유리병 주위로 작약 꽃잎이 흩날립니다.' },
    en: { hours: 'Seoul · Fragrance', offer: 'A scent you can see.', about: 'In this imagined fragrance launch on a Seoul boulevard, peony petals circle a glass bottle that catches the last light of day.' },
    zh: { hours: '首尔 · 香水', offer: '让香气在眼前绽放。', about: '以首尔街道为舞台的香水发布构想。芍药花瓣环绕玻璃瓶飘落，瓶身映着落日余晖。' },
    ja: { hours: 'ソウル · フレグランス', offer: '香りが、目の前で花ひらく。', about: 'ソウルの大通りを舞台にした香水の発表イメージです。夕映えのガラス瓶を囲むように、シャクヤクの花びらが舞います。' },
  },
  runway: {
    name: 'FOLD',
    ko: { hours: '밀라노 · 패션쇼', offer: '지퍼를 열면 거리가 런웨이가 됩니다.', about: '밀라노 한복판에 나타난 거대한 붉은 가죽 가방. 지퍼가 열리면 가방 속에서 새빨간 런웨이가 관객 앞까지 펼쳐집니다.' },
    en: { hours: 'Milan · Fashion show', offer: 'Unzip the runway.', about: 'A giant scarlet leather handbag appears in the heart of Milan. As the zipper opens, a red runway unfurls from the bag to the feet of the audience.' },
    zh: { hours: '米兰 · 时装秀', offer: '拉开拉链，街道变身秀场。', about: '米兰街头出现一只巨大的猩红色皮包。拉链缓缓打开，一条红色T台从包里铺展到观众脚下。' },
    ja: { hours: 'ミラノ · ファッションショー', offer: 'ファスナーを開ければ、街がランウェイに。', about: 'ミラノの中心に現れた巨大な緋色のレザーバッグ。ファスナーが開くと、中から真っ赤なランウェイが観客の足元まで伸びてきます。' },
  },
  woongdee: {
    name: 'WOONGDEE',
    ko: { hours: '밴쿠버 · 캐릭터 캠페인', offer: '비가 오면 웅디가 찾아와요.', about: '물웅덩이에서 올라온 웅디가 눈을 찡긋하면 함께 손을 흔들어 보세요. 비 오는 날의 골목을 포토존으로 바꾸는 캠페인입니다.' },
    en: { hours: 'Vancouver · Character campaign', offer: 'When it rains, Woongdee comes out.', about: 'Wave back when Woongdee pops out of a puddle and winks. Each puddle becomes a rainy-day photo stop.' },
    zh: { hours: '温哥华 · 角色推广', offer: '下雨啦，Woongdee 来啦！', about: 'Woongdee 从水洼里冒出来，朝你眨眼。一起挥挥手，拍下雨天的专属合照吧。' },
    ja: { hours: 'バンクーバー · キャラクター企画', offer: '雨が降ると、Woongdee がやってくる。', about: '水たまりから顔を出した Woongdee がウインクしたら、手を振り返して一緒に記念撮影を。' },
  },
};
const CONCEPT = { ko: 'AR 광고 콘셉트', en: 'AR campaign concept', zh: 'AR 广告概念', ja: 'AR 広告コンセプト' };
const FONT = 'Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "PingFang SC", "Hiragino Sans", "Noto Sans KR", "Noto Sans CJK SC", sans-serif';
const PAGE_LANG = document.documentElement.lang === 'en' ? 'en' : 'ko';
const $ = (id) => document.getElementById(id);
let placement = 'preview';
const track = (name, params) => window.gtag?.('event', name, {
  kind: adKind, concept_id: adKind, ad_language: adLang, mode: placement,
  ...(placement === 'onsite' ? { spot: spot.id } : {}), ...params,
});
const sheet = $('sheet');
const surfaceButton = $('btn-surface');
let surfaceSupported = false;
if (navigator.xr?.isSessionSupported && document.documentElement.classList.contains('is-phone')) {
  navigator.xr.isSessionSupported('immersive-ar').then(ok => {
    surfaceSupported = ok;
    surfaceButton.hidden = !ok || !CAMPAIGNS[adKind];
  }).catch(() => {}); // Camera + orientation remains available without WebXR.
}

for (const place of Object.values(SPOTS)) {
  const link = $(`map-${place.id}`);
  if (link) link.href = `https://www.google.com/maps/search/?api=1&query=${place.lat}%2C${place.lng}`;
}

/* ---------- 광고 언어 ---------- */

let adLang = PAGE_LANG;
const liveAds = new Set();
const kinds = [...Object.keys(CAMPAIGNS), 'sign', 'product'];
const requested = new URLSearchParams(location.search).get('campaign');
let adKind = kinds.includes(requested) ? requested : 'tide';

// The same controls appear in the desktop preview, phone preview and live view.
for (const button of document.querySelectorAll('.stage [data-ad-kind]')) {
  document.querySelector('.start .kinds').append(button.cloneNode(true));
  const chip = button.cloneNode(true);
  chip.className = 'chip';
  $('ad-kinds').append(chip);
}
for (const button of document.querySelectorAll('#ad-langs button')) {
  const language = button.cloneNode(true);
  language.className = '';
  sheet.querySelector('.stage-langs').append(language);
}

function setAdLang(lang) {
  adLang = lang;
  document.querySelectorAll('[data-ad-lang]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.adLang === lang));
  });
  liveAds.forEach((ad) => ad.setLang(lang));
  fillCard(lang);
}

document.querySelectorAll('[data-ad-lang]').forEach((button) => {
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    setAdLang(button.dataset.adLang);
    track('ooh_ar_language');
  });
});

/* ---------- 캠페인 선택 ---------- */

function setAdKind(kind, updateURL = true) {
  adKind = kind;
  document.documentElement.dataset.campaign = kind;
  const campaign = CAMPAIGNS[kind];
  surfaceButton.hidden = !surfaceSupported || !campaign;
  const name = campaign?.name || document.querySelector(`[data-ad-kind="${kind}"]`).textContent;
  $('pointer').dataset.label = name;
  $('btn-concept').querySelector('span').textContent = name;
  $('qr-name').textContent = name;
  document.querySelector('.station .cta .btn-primary').href = contactURL(PAGE_LANG);
  if (document.documentElement.classList.contains('is-desk')) drawQR($('qr-code'), PAGE_LANG, kind);
  if (updateURL) {
    const url = new URL(location.href);
    url.searchParams.set('campaign', kind);
    history.replaceState(null, '', url);
  }
  document.querySelectorAll('.langs a').forEach((link) => {
    const url = new URL(link.href);
    url.searchParams.set('campaign', kind);
    const view = new URLSearchParams(location.search).get('view');
    if (view === 'ar' || view === 'desk') url.searchParams.set('view', view);
    link.href = url.href;
  });
  document.querySelectorAll('.back').forEach((link) => { link.hash = campaign ? kind : ''; });
  document.querySelectorAll('[data-ad-kind]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.adKind === kind));
  });
  document.querySelectorAll('.preview').forEach((frame) => {
    frame.style.backgroundImage = campaign ? `url('/assets/campaigns/${kind}-street.webp')` : '';
    frame.style.setProperty('--poster', `url('/assets/campaigns/${campaign ? kind : 'zest'}.webp')`);
  });
  fillCard(adLang);
  liveAds.forEach((ad) => ad.setKind(kind));
}

document.querySelectorAll('[data-ad-kind]').forEach((button) => {
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    if (button.dataset.adKind === adKind) return;
    setAdKind(button.dataset.adKind);
    track('ooh_ar_kind', { kind: adKind });
  });
});
setAdKind(adKind, false);
setAdLang(adLang);

/* ---------- 그리기 도구 ---------- */

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeBack = (x) => {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// 땅에서 광고판까지 이어지는 빛기둥입니다. 가운데가 밝고, 땅 쪽으로 갈수록 진해집니다.
function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) {
    const fall = 0.3 + 0.7 * Math.pow(y / 255, 1.6);
    for (let x = 0; x < 64; x++) {
      const u = (x - 31.5) / 31.5;
      const i = (y * 64 + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 150;
      img.data[i + 2] = 60;
      img.data[i + 3] = Math.round(Math.exp(-u * u * 5) * fall * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return canvasTexture(c);
}

function pill(g, x, y, w, h) {
  const r = h / 2;
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function fitFont(g, text, maxWidth, size, weight) {
  let s = size;
  do {
    g.font = `${weight} ${s}px ${FONT}`;
    if (g.measureText(text).width <= maxWidth) break;
    s -= 2;
  } while (s > 12);
  return s;
}

function isOpenNow() {
  const hour = new Date().getHours();
  return hour >= HOURS.open && hour < HOURS.close;
}

function formatDistance(d, lang) {
  if (d === null || d === undefined) return '';
  if (d < 15) return AD[lang].here;
  const km = d >= 1000;
  return new Intl.NumberFormat(lang, {
    style: 'unit',
    unit: km ? 'kilometer' : 'meter',
    maximumFractionDigits: km && d < 100000 ? 1 : 0,
  }).format(km ? d / 1000 : Math.round(d / 10) * 10);
}

function ledPattern(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h);
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
  return c;
}

function drawTangerine(g, cx, cy, r, leafAngle) {
  const fruit = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  fruit.addColorStop(0, '#FFC27D');
  fruit.addColorStop(0.55, '#FF7A12');
  fruit.addColorStop(1, '#E05400');
  g.fillStyle = fruit;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.translate(cx + r * 0.28, cy - r * 0.92);
  g.rotate(leafAngle);
  g.fillStyle = '#3FA34D';
  g.beginPath();
  g.ellipse(0, 0, r * 0.38, r * 0.16, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawScreen(g, W, H, t, lang, open, distance, led) {
  const copy = AD[lang];
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#241309');
  bg.addColorStop(1, '#3d1b05');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const band = Math.round(H * 0.17);
  const body = H - band;

  const r = body * 0.27;
  const cx = r + 70;
  drawTangerine(g, cx, body * 0.5 + Math.sin(t * 2.4) * 6, r, -0.5 + Math.sin(t * 2.4) * 0.08);

  const left = cx + r + 50;
  const textWidth = W - left - 40;

  // 오른쪽 위 '예시'
  g.font = `700 24px ${FONT}`;
  const tagW = g.measureText(copy.sample).width + 32;
  g.fillStyle = 'rgba(255,255,255,0.16)';
  pill(g, W - tagW - 22, 20, tagW, 38);
  g.fill();
  g.fillStyle = '#FFE3CC';
  g.textBaseline = 'middle';
  g.fillText(copy.sample, W - tagW - 6, 40);

  g.textBaseline = 'alphabetic';
  g.fillStyle = '#FFFFFF';
  fitFont(g, copy.name, textWidth - tagW - 10, 88, 800);
  g.fillText(copy.name, left, body * 0.42);

  g.fillStyle = '#FFD2A8';
  fitFont(g, copy.tagline, textWidth, 40, 600);
  g.fillText(copy.tagline, left, body * 0.62);

  // 영업 상태와 남은 거리
  const status = [open ? copy.open : copy.closed, formatDistance(distance, lang)].filter(Boolean).join(' · ');
  const statusSize = fitFont(g, status, textWidth - 60, 28, 600);
  const statusW = g.measureText(status).width + 64;
  const statusY = body * 0.72;
  g.fillStyle = 'rgba(255,255,255,0.12)';
  pill(g, left, statusY, statusW, statusSize + 22);
  g.fill();
  g.fillStyle = open ? '#34D399' : '#9CA3AF';
  g.beginPath();
  g.arc(left + 24, statusY + (statusSize + 22) / 2, 7, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#F9FAFB';
  g.textBaseline = 'middle';
  g.fillText(status, left + 42, statusY + (statusSize + 22) / 2 + 1);

  // 지나가는 빛
  const sweep = ((t * 0.22) % 1.4 - 0.2) * W;
  const sg = g.createLinearGradient(sweep - 140, 0, sweep + 140, 0);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.5, 'rgba(255,255,255,0.09)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sg;
  g.fillRect(0, 0, W, body);

  // 아래 흐르는 띠
  g.fillStyle = '#FF6B00';
  g.fillRect(0, body, W, band);
  g.fillStyle = '#1A0D04';
  g.font = `700 ${Math.round(band * 0.5)}px ${FONT}`;
  const message = `${copy.offer}     ·     `;
  const mw = g.measureText(message).width;
  for (let x = -((t * 110) % mw); x < W; x += mw) g.fillText(message, x, body + band / 2 + 1);

  g.drawImage(led, 0, 0);
}

/* ---------- 광고판 ---------- */

function additive(options) {
  return new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...options,
  });
}

// grow를 켜면 멀리 있을수록 광고판을 키워서, 거리가 멀어도 글씨가 읽힐 만한 크기로 보이게 합니다.
// ghost를 켜면 건물이나 나무에 가려진 부분에 희미한 윤곽을 남깁니다.
// sky를 주면 카메라에 하늘이 찍혔는지에 따라서도 가립니다(skyUniforms).
function buildAd({ grow, ghost = false, sky = null }) {
  const W = BOARD.width;
  const H = BOARD.height;
  const top = BOARD.lift + H / 2;

  const root = new THREE.Group();
  const face = new THREE.Group();
  root.add(face);

  const beamMat = additive({ map: beamTexture(), side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.6, BOARD.lift).translate(0, BOARD.lift / 2, 0), beamMat);
  face.add(beam);

  const poolMat = additive({ map: glowTexture('255,140,50') });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3, 48), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.02;
  root.add(pool);

  const ringMat = additive({ color: 0xff8a2a, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  const board = new THREE.Group();
  face.add(board);

  const metal = new THREE.MeshStandardMaterial({ color: 0x30343b, metalness: 0.55, roughness: 0.5 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, H + 0.3, 0.35), metal);
  frame.position.z = -0.19;
  board.add(frame);

  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 1024;
  screenCanvas.height = Math.round((1024 * H) / W);
  const screenCtx = screenCanvas.getContext('2d');
  const led = ledPattern(screenCanvas.width, screenCanvas.height);
  const screenTex = canvasTexture(screenCanvas);
  screenTex.anisotropy = 4;
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, transparent: true, opacity: 0, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), screenMat);
  screen.position.z = 0.01;
  board.add(screen);

  const glowMat = additive({ map: glowTexture('255,140,50') });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.35, H * 1.9), glowMat);
  glow.position.z = -0.45;
  board.add(glow);

  // 광고판보다 앞에 다른 물체의 깊이가 남아 있는 곳(GreaterDepth)에만 그려집니다. 광고판 앞면보다 살짝 앞에 두어야
  // 가리는 것이 없을 때 광고판 자신의 깊이에 막혀 그려지지 않습니다.
  const behind = { transparent: true, opacity: 0, depthWrite: false, depthFunc: THREE.GreaterDepth, toneMapped: false };
  const ghostFaceMat = new THREE.MeshBasicMaterial({ map: screenTex, ...behind });
  const ghostLineMat = new THREE.MeshBasicMaterial({ color: 0xff6b00, ...behind });
  if (ghost) {
    const ghostFace = new THREE.Mesh(new THREE.PlaneGeometry(W, H), ghostFaceMat);
    ghostFace.position.z = 0.05;
    const corners = (w, h) => [
      new THREE.Vector2(-w / 2, -h / 2), new THREE.Vector2(w / 2, -h / 2),
      new THREE.Vector2(w / 2, h / 2), new THREE.Vector2(-w / 2, h / 2),
    ];
    const outline = new THREE.Shape(corners(W + 0.3, H + 0.3));
    outline.holes.push(new THREE.Path(corners(W - 0.06, H - 0.06)));
    const ghostLine = new THREE.Mesh(new THREE.ShapeGeometry(outline), ghostLineMat);
    ghostLine.position.z = 0.06;
    ghostFace.renderOrder = 10;
    ghostLine.renderOrder = 10;
    board.add(ghostFace, ghostLine);
  }

  const sparkTex = glowTexture('255,236,210');
  const sparks = [];
  for (let i = 0; i < 18; i++) {
    const spark = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sparkTex, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    spark.userData = {
      x: (Math.random() - 0.5) * (W + 1.2),
      y0: Math.random(),
      speed: 0.04 + Math.random() * 0.05,
      z: 0.2 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2,
      size: 0.12 + Math.random() * 0.16,
    };
    face.add(spark);
    sparks.push(spark);
  }

  if (sky) {
    for (const material of [beamMat, poolMat, ringMat, screenMat, glowMat, ...sparks.map((s) => s.material)]) {
      skyPatch(material, sky, 'fade');
    }
    skyPatch(metal, sky, 'cut');
    skyPatch(ghostFaceMat, sky, 'ghost');
    skyPatch(ghostLineMat, sky, 'ghost');
  }

  let lang = adLang;
  let open = isOpenNow();
  let distance = null;
  let openCheckedAt = 0;
  let drawnAt = -1;
  let startAt = null;
  const FLICKER = [0.15, 0.9, 0.2, 1, 0.5, 1];

  function update(t, eye) {
    root.visible = startAt !== null;
    if (startAt === null) return;

    const dx = eye.x - root.position.x;
    const dz = eye.z - root.position.z;
    face.rotation.y = Math.atan2(dx, dz);
    if (grow) root.scale.setScalar(THREE.MathUtils.clamp(Math.hypot(dx, dz) / 30, 1, 4));

    const k = t - startAt;
    const shoot = easeOut(clamp01(k / 0.6));
    beam.scale.y = Math.max(0.001, shoot);
    beamMat.opacity = 0.8 * shoot * (0.92 + 0.08 * Math.sin(t * 7));
    poolMat.opacity = 0.45 * shoot;
    const wave = (t * 0.7) % 1;
    ring.scale.setScalar(0.6 + 0.9 * wave);
    ringMat.opacity = 0.7 * shoot * (1 - wave);

    const rise = clamp01((k - 0.35) / 0.8);
    board.visible = rise > 0;
    board.position.y = BOARD.lift * 0.5 + (top - BOARD.lift * 0.5) * easeOut(rise);
    // Keep the face readable even when a tap places the sign below eye level.
    if (grow) board.rotation.x = Math.atan2(top * root.scale.y - eye.y, Math.hypot(dx, dz));
    board.scale.setScalar(0.3 + 0.7 * easeBack(rise));

    const on = k - 1.15;
    screenMat.opacity = on < 0 ? 0 : on < 0.45 ? FLICKER[Math.floor(on / 0.075)] : 1;
    ghostFaceMat.opacity = 0.25 * screenMat.opacity;
    ghostLineMat.opacity = 0.7 * screenMat.opacity;
    const lit = easeOut(clamp01((k - 1.3) / 0.6));
    glowMat.opacity = 0.28 * lit * (0.9 + 0.1 * Math.sin(t * 3));

    const fade = clamp01((k - 1.5) / 0.8);
    const low = BOARD.lift * 0.3;
    const span = top + H / 2 + 1 - low;
    for (const spark of sparks) {
      const d = spark.userData;
      const f = (d.y0 + t * d.speed) % 1;
      spark.position.set(d.x + Math.sin(t + d.phase) * 0.1, low + f * span, d.z);
      spark.material.opacity = fade * Math.sin(Math.PI * f) * (0.55 + 0.45 * Math.sin(t * 4 + d.phase));
      spark.scale.setScalar(d.size);
    }

    if (t - openCheckedAt > 30) {
      openCheckedAt = t;
      open = isOpenNow();
    }
    if (screenMat.opacity > 0 && t - drawnAt > 1 / 30) {
      drawnAt = t;
      drawScreen(screenCtx, screenCanvas.width, screenCanvas.height, t, lang, open, distance, led);
      screenTex.needsUpdate = true;
    }
  }

  return {
    root,
    hit: [screen, frame],
    center: (target) => board.getWorldPosition(target),
    ready: () => screenMat.opacity >= 1,
    show(t, again = false) { if (startAt === null || again) startAt = t; },
    update,
    setLang(next) { lang = next; drawnAt = -1; },
    setDistance(d) { distance = d; },
    // 하늘로 가릴 때는 모형 깊이가 없으므로, 윤곽은 쉐이더가 가렸다고 정한 곳에 그립니다.
    setSky(on) {
      const test = on ? THREE.LessEqualDepth : THREE.GreaterDepth;
      ghostFaceMat.depthFunc = test;
      ghostLineMat.depthFunc = test;
    },
  };
}

/* ---------- 광고판 대신 떠 있는 제품 ---------- */

// 예시 가게의 귤차 컵입니다(m). 컵 가운데 높이를 광고판 가운데에 맞췄습니다.
const CUP = { height: 5.4, bottom: 1.45, top: 1.95, lid: 0.4, center: BOARD.lift + BOARD.height / 2 };

// 컵을 감싸는 띠입니다. 컵이 좌우로 돌아도 가게 이름이 보이도록 둘레에 두 번 그립니다.
function drawSleeve(g, W, H, lang) {
  const copy = AD[lang];
  g.fillStyle = '#FF6B00';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#E55A00';
  g.fillRect(0, 0, W, H * 0.06);
  g.fillRect(0, H * 0.94, W, H * 0.06);

  const half = W / 2;
  const r = H * 0.19;
  for (let i = 0; i < 2; i++) {
    const cx = i * half + 90 + r;
    g.fillStyle = '#FFF4E8';
    g.beginPath();
    g.arc(cx, H / 2, r * 1.3, 0, Math.PI * 2);
    g.fill();
    drawTangerine(g, cx, H / 2 + r * 0.1, r * 0.82, -0.5);

    const left = cx + r * 1.3 + 44;
    const width = (i + 1) * half - left - 70;
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#FFFFFF';
    fitFont(g, copy.name, width, 118, 800);
    g.fillText(copy.name, left, H * 0.53);

    g.fillStyle = '#FFE3CC';
    const size = fitFont(g, copy.product, width * 0.6, 62, 700);
    g.fillText(copy.product, left, H * 0.8);
    const tagX = left + g.measureText(copy.product).width + 22;
    const tagH = size * 0.95;
    const tagY = H * 0.8 - size * 0.8;
    g.font = `700 ${Math.round(size * 0.6)}px ${FONT}`;
    const tagW = g.measureText(copy.sample).width + 30;
    g.fillStyle = 'rgba(255,255,255,0.22)';
    pill(g, tagX, tagY, tagW, tagH);
    g.fill();
    g.fillStyle = '#FFFFFF';
    g.textBaseline = 'middle';
    g.fillText(copy.sample, tagX + 15, tagY + tagH / 2 + 1);
  }
}

// 귤껍질의 오돌토돌한 점 무늬입니다.
function peelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#FF8A1F';
  g.fillRect(0, 0, 256, 256);
  const rand = seeded(11);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(204,84,0,0.35)' : 'rgba(255,196,120,0.35)';
    g.beginPath();
    g.arc(rand() * 256, rand() * 256, 0.8 + rand() * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  const texture = canvasTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  return texture;
}

// 광고판과 같은 자리에 컵 하나와 귤 하나가 떠서 천천히 오르내립니다. 쓰는 법(grow, ghost, sky)과
// 돌려주는 것은 buildAd와 같습니다.
function buildProduct({ grow, ghost = false, sky = null }) {
  const H = CUP.height;
  const mid = (H + CUP.lid) / 2;
  const radiusAt = (y) => CUP.bottom + ((CUP.top - CUP.bottom) * y) / H;
  const lathe = (points) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y - mid)), 64);

  const root = new THREE.Group();
  const face = new THREE.Group();
  const lift = new THREE.Group();
  const cup = new THREE.Group();
  root.add(face);
  face.add(lift);
  lift.add(cup);

  const solids = [];
  const solid = (geometry, material, parent) => {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    solids.push(mesh);
    return mesh;
  };

  const paper = new THREE.MeshStandardMaterial({ color: 0xfff6ea, roughness: 0.65 });
  const body = solid(lathe([[0, 0], [CUP.bottom - 0.04, 0], [CUP.bottom, 0.04], [CUP.top, H]]), paper, cup);

  const lidMat = new THREE.MeshStandardMaterial({ color: 0xf6f2ec, roughness: 0.45, side: THREE.DoubleSide });
  const lid = solid(lathe([
    [CUP.top + 0.01, H - 0.14],
    [CUP.top + 0.08, H - 0.08],
    [CUP.top + 0.08, H + 0.05],
    [CUP.top - 0.02, H + 0.1],
    [CUP.top - 0.12, H + CUP.lid],
    [0, H + CUP.lid],
  ]), lidMat, cup);

  const slot = solid(new THREE.CircleGeometry(0.12, 24), new THREE.MeshStandardMaterial({ color: 0x5b4a3f, roughness: 0.6 }), cup);
  slot.scale.x = 2;
  slot.rotation.x = -Math.PI / 2;
  slot.position.set(0, H + CUP.lid - mid + 0.005, 0.75);

  const sleeveCanvas = document.createElement('canvas');
  sleeveCanvas.width = 2048;
  sleeveCanvas.height = 416;
  const sleeveCtx = sleeveCanvas.getContext('2d');
  const sleeveTex = canvasTexture(sleeveCanvas);
  sleeveTex.anisotropy = 4;
  const y0 = H * 0.3;
  const y1 = H * 0.72;
  const sleeve = solid(
    new THREE.CylinderGeometry(radiusAt(y1) + 0.025, radiusAt(y0) + 0.025, y1 - y0, 96, 1, true).translate(0, (y0 + y1) / 2 - mid, 0),
    new THREE.MeshStandardMaterial({ map: sleeveTex, roughness: 0.7 }),
    cup,
  );
  // 띠 첫 번째 이름이 정면에 오게 돌려 둡니다.
  sleeve.rotation.y = -Math.PI / 2;

  const fruitGroup = new THREE.Group();
  lift.add(fruitGroup);
  const fruit = solid(new THREE.SphereGeometry(1.05, 40, 28), new THREE.MeshStandardMaterial({ map: peelTexture(), roughness: 0.55 }), fruitGroup);
  fruit.scale.y = 0.86;
  solid(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 10).translate(0, 0.96, 0), new THREE.MeshStandardMaterial({ color: 0x5d7a2e, roughness: 0.7 }), fruitGroup);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.28, 0.16, 0.42, 0.55, 0, 0.88);
  leafShape.bezierCurveTo(-0.42, 0.55, -0.28, 0.16, 0, 0);
  const leafGeometry = new THREE.ShapeGeometry(leafShape, 12);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3fa34d, roughness: 0.6, side: THREE.DoubleSide });
  const leafA = solid(leafGeometry, leafMat, fruitGroup);
  leafA.position.set(0.03, 0.98, 0);
  leafA.rotation.set(-0.35, 0, -1.05);
  const leafB = solid(leafGeometry, leafMat, fruitGroup);
  leafB.position.set(-0.03, 0.98, 0);
  leafB.rotation.set(0.3, 0.5, 1.15);

  // 땅에는 그림자와 퍼지는 고리를 남겨, 무엇이 어디 떠 있는지 보이게 합니다.
  const shadowMat = new THREE.MeshBasicMaterial({ map: glowTexture('40,26,12'), transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const ringMat = additive({ color: 0xff8a2a, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  const sparkTex = glowTexture('255,236,210');
  const sparks = [];
  for (let i = 0; i < 14; i++) {
    const spark = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sparkTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    spark.userData = {
      a: Math.random() * Math.PI * 2,
      r: 1.6 + Math.random() * 1.2,
      y0: Math.random(),
      speed: 0.05 + Math.random() * 0.05,
      phase: Math.random() * Math.PI * 2,
      size: 0.12 + Math.random() * 0.16,
    };
    lift.add(spark);
    sparks.push(spark);
  }

  const steamTex = glowTexture('255,255,255');
  const steam = [];
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    puff.userData = {
      x: (Math.random() - 0.5) * 0.5,
      z: (Math.random() - 0.5) * 0.5,
      y0: i / 5,
      speed: 0.22 + Math.random() * 0.08,
      phase: Math.random() * Math.PI * 2,
    };
    cup.add(puff);
    steam.push(puff);
  }

  // 부품이 여럿이라 윤곽끼리 겹칩니다. 제품이 그려진 곳(스텐실 1)과 이미 윤곽을 칠한 곳은 건너뛰게 해서,
  // 귤 윤곽이 컵 위로 비치거나 겹친 자리만 진해지지 않게 합니다.
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0xff6b00, transparent: true, opacity: 0, depthWrite: false, depthFunc: THREE.GreaterDepth, side: THREE.DoubleSide, toneMapped: false,
    stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp,
  });
  const solidMats = [...new Set(solids.map((mesh) => mesh.material))];
  if (ghost) {
    for (const material of solidMats) {
      Object.assign(material, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
    }
    for (const mesh of solids) {
      const shade = new THREE.Mesh(mesh.geometry, ghostMat);
      shade.renderOrder = 10;
      mesh.add(shade);
    }
  }

  if (sky) {
    for (const material of solidMats) skyPatch(material, sky, 'cut');
    for (const material of [shadowMat, ringMat, ...sparks.map((s) => s.material), ...steam.map((s) => s.material)]) {
      skyPatch(material, sky, 'fade');
    }
    skyPatch(ghostMat, sky, 'ghost');
  }

  let lang = adLang;
  let startAt = null;
  let ready = false;

  function drawLabel() {
    drawSleeve(sleeveCtx, sleeveCanvas.width, sleeveCanvas.height, lang);
    sleeveTex.needsUpdate = true;
  }
  drawLabel();
  // 글꼴이 늦게 오면 띠를 다시 그립니다. 광고판 화면과 달리 띠는 매번 다시 그리지 않습니다.
  document.fonts?.ready.then(drawLabel);

  function update(t, eye) {
    root.visible = startAt !== null;
    if (startAt === null) return;

    const dx = eye.x - root.position.x;
    const dz = eye.z - root.position.z;
    face.rotation.y = Math.atan2(dx, dz);
    if (grow) root.scale.setScalar(THREE.MathUtils.clamp(Math.hypot(dx, dz) / 30, 1, 4));

    const k = t - startAt;
    ready = k > 0.9;
    const ground = easeOut(clamp01(k / 0.6));
    const wave = (t * 0.7) % 1;
    ring.scale.setScalar(0.6 + 0.9 * wave);
    ringMat.opacity = 0.6 * ground * (1 - wave);

    // 둥실둥실: 아래에서 떠올라 천천히 오르내리고, 살짝 기울었다 돌아옵니다.
    const pop = clamp01((k - 0.15) / 0.7);
    const bob = Math.sin(t * 1.8);
    lift.visible = pop > 0;
    lift.position.y = CUP.center - 2.5 * (1 - easeOut(pop)) + 0.25 * bob;
    lift.scale.setScalar(0.25 + 0.75 * easeBack(pop));
    lift.rotation.z = 0.045 * Math.sin(t * 1.2);
    lift.rotation.x = 0.03 * Math.sin(t * 0.9 + 1);
    cup.rotation.y = 0.8 * Math.sin(t * 0.5);

    const fruitPop = clamp01((k - 0.45) / 0.6);
    fruitGroup.scale.setScalar(Math.max(0.001, easeBack(fruitPop)));
    fruitGroup.position.set(3.15, 1.15 + 0.38 * Math.sin(t * 2.2 + 1.3), 0.45);
    fruitGroup.rotation.set(0, t * 0.9, 0.25 + 0.08 * Math.sin(t * 1.6));

    // 높이 뜰수록 그림자가 넓고 옅어집니다.
    shadow.scale.setScalar(1 + 0.06 * bob);
    shadowMat.opacity = 0.32 * ground * (1 - 0.15 * bob);
    ghostMat.opacity = 0.3 * clamp01((k - 0.3) / 0.5);

    const fade = clamp01((k - 1.1) / 0.8);
    const span = H + CUP.lid + 1.5;
    for (const spark of sparks) {
      const d = spark.userData;
      const f = (d.y0 + t * d.speed) % 1;
      const a = d.a + t * 0.15;
      spark.position.set(Math.cos(a) * d.r, -mid + f * span, Math.sin(a) * d.r);
      spark.material.opacity = fade * Math.sin(Math.PI * f) * (0.55 + 0.45 * Math.sin(t * 4 + d.phase));
      spark.scale.setScalar(d.size);
    }
    const lidTop = H + CUP.lid - mid;
    for (const puff of steam) {
      const d = puff.userData;
      const f = (d.y0 + t * d.speed) % 1;
      puff.position.set(d.x + 0.18 * f * Math.sin(t * 1.3 + d.phase), lidTop + 0.1 + f * 1.7, d.z);
      puff.scale.setScalar(0.35 + 0.85 * f);
      puff.material.opacity = 0.3 * fade * Math.sin(Math.PI * f);
    }
  }

  return {
    root,
    hit: [body, lid, sleeve, fruit],
    center: (target) => cup.getWorldPosition(target),
    ready: () => ready,
    show(t, again = false) { if (startAt === null || again) startAt = t; },
    update,
    setLang(next) {
      lang = next;
      drawLabel();
    },
    setDistance() {},
    setSky(on) { ghostMat.depthFunc = on ? THREE.LessEqualDepth : THREE.GreaterDepth; },
  };
}

// Load each scene on first selection; all seven share a single world anchor.
function buildShowcase(options) {
  const root = new THREE.Group();
  const items = {};
  function getItem(kind) {
    if (!CAMPAIGNS[kind]) options.studio.cue('neutral', 0);
    if (items[kind]) return items[kind];
    const item = kind === 'sign' ? buildAd(options) : kind === 'product' ? buildProduct(options)
      : buildCampaign(kind, { ...options, height: CUP.center });
    item.root.visible = false;
    root.add(item.root);
    items[kind] = item;
    return item;
  }
  let active = getItem(adKind);
  let current = adKind;
  root.visible = false;
  let lastT = 0;
  const local = new THREE.Vector3();

  return {
    root,
    get hit() { return active.hit; },
    center: (target) => active.center(target),
    ready: () => active.ready(),
    replay(t = lastT) {
      root.visible = true;
      active.show(t, true);
    },
    update(t, eye) {
      lastT = t;
      // 둘 다 이 묶음 안에 있으므로, 보는 사람 위치도 묶음 기준으로 바꿔서 넘깁니다.
      local.copy(eye).sub(root.position);
      active.update(t, local);
    },
    setLang(next) { active.setLang?.(next); },
    setDistance(d) { active.setDistance?.(d); },
    setSky(on) { active.setSky?.(on); },
    view(yaw, zoom) { active.view?.(yaw, zoom); },
    dispose() {
      if (active.dispose) {
        active.dispose();
        delete items[current];
      }
    },
    setKind(kind) {
      if (items[kind] === active) return;
      active.root.visible = false;
      if (items[current]) this.dispose();
      current = kind;
      active = getItem(kind);
      active.setLang?.(adLang);
      if (root.visible) active.show(lastT, true);
    },
  };
}

function renderDensity(width, height) {
  return Math.min(devicePixelRatio, 2, Math.sqrt(1_650_000 / Math.max(1, width * height)));
}

/* ---------- 가게 안내 ---------- */

function contactURL(lang) {
  const label = { ko: '캠페인 문의', en: 'Campaign inquiry', zh: '广告合作咨询', ja: '広告のご相談' };
  const name = CAMPAIGNS[adKind]?.name || $('qr-name').textContent;
  return `mailto:contact@epispace.kr?subject=${encodeURIComponent(`${name} — ${label[lang]}`)}`;
}

document.querySelectorAll('.station .cta .btn-primary, [data-card="cta"]').forEach(link => {
  link.addEventListener('click', () => {
    const source = link.closest('#sheet') ? 'sheet' : 'station';
    track('ooh_ar_contact', { source });
    track('ooh_email_click', { source, page_type: 'ar', language: PAGE_LANG });
  });
});

function fillCard(lang) {
  const copy = { name: AD[lang].name, ...AD[lang].card };
  const campaign = CAMPAIGNS[adKind];
  if (campaign) Object.assign(copy, { name: campaign.name, badge: CONCEPT[lang] }, campaign[lang]);
  sheet.lang = lang;
  sheet.querySelectorAll('[data-card]').forEach((el) => {
    el.textContent = copy[el.dataset.card];
  });
  sheet.querySelector('[data-card="cta"]').href = contactURL(lang);
}

function openSheet() {
  sheet.showModal();
  $('hint')?.classList.remove('is-on');
  $('btn-sheet-close').focus();
  track('ooh_ar_sheet');
}
function closeSheet() {
  sheet.close();
}
$('btn-sheet-close').addEventListener('click', closeSheet);
sheet.addEventListener('click', (event) => { if (event.target === sheet) closeSheet(); });
document.querySelectorAll('.preview, .details, #btn-concept').forEach((button) => button.addEventListener('click', openSheet));
$('btn-error-close').addEventListener('click', () => {
  $('err').hidden = true;
  $('btn-start').focus();
});

function showError(kind, error) {
  if (error) console.error(error);
  track('ooh_ar_error', { reason: kind });
  stopAR();
  const box = $('err');
  box.querySelector('p').innerHTML = box.dataset[kind];
  box.hidden = false;
  $('btn-error-close').focus();
}

/* ---------- 위치 접근이 막혔을 때 ---------- */

const UA = navigator.userAgent;
const IN_APP = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|BAND\//i.test(UA);
const IOS = /iP(hone|ad|od)/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);

const locHelp = $('loc-help');
locHelp.querySelector('[data-action="restart"]').addEventListener('click', () => {
  stopAR();
  $('btn-location').click();
});
function hideLocationHelp() {
  locHelp.hidden = true;
  locHelp.querySelector('[data-slot="geolocation"]').replaceChildren();
}
locHelp.querySelector('[data-action="close"]').addEventListener('click', hideLocationHelp);

// 웹페이지는 브라우저 설정을 바꿀 수 없습니다. Chrome은 페이지 안의 <geolocation> 버튼을 누르면 막아 둔 위치도
// 다시 허용할 수 있고, 아이폰에는 그런 방법이 없어 설정 경로를 안내합니다.
function showLocationHelp(onFix, signal) {
  let how = 'other';
  if (IN_APP) how = 'inapp';
  else if ('HTMLGeolocationElement' in window) how = 'chrome';
  else if (IOS) how = 'ios';
  locHelp.querySelectorAll('[data-how]').forEach((el) => {
    el.hidden = !el.dataset.how.split(' ').includes(how);
  });
  const app = /CriOS/.test(UA) ? 'Chrome' : /FxiOS/.test(UA) ? 'Firefox' : /EdgiOS/.test(UA) ? 'Edge' : '';
  if (how === 'ios' && app) {
    locHelp.querySelector('[data-ios-app]').textContent = app;
    locHelp.querySelector('[data-safari-only]').hidden = true;
  }
  if (how === 'chrome') {
    const button = document.createElement('geolocation');
    button.setAttribute('watch', '');
    button.setAttribute('accuracymode', 'precise');
    // 버튼으로 허용받은 뒤에는 보통의 위치 추적으로 넘깁니다. 숨긴 버튼이 계속 위치를 보내 준다는 보장이 없습니다.
    button.addEventListener('location', () => {
      if (!button.position) return;
      const { coords } = button.position;
      hideLocationHelp();
      onFix(coords);
      watchPlace(onFix, () => {}, signal);
    }, { signal });
    locHelp.querySelector('[data-slot="geolocation"]').replaceChildren(button);
  }
  locHelp.hidden = false;
  track('ooh_ar_location_help', { how });
}

/* ---------- 휴대폰: 방향과 위치 ---------- */

const deg = THREE.MathUtils.degToRad;
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const BACK_CAMERA = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const tmpEuler = new THREE.Euler();
const tmpQuat = new THREE.Quaternion();
const tmpForward = new THREE.Vector3();
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function screenAngle() {
  const angle = screen.orientation && screen.orientation.angle;
  return typeof angle === 'number' ? angle : window.orientation || 0;
}

// 기기 방향(alpha·beta·gamma)을 뒤쪽 카메라가 바라보는 방향으로 바꿉니다. 세계 좌표는 -z가 북쪽, +x가 동쪽입니다.
function deviceQuat(target, { alpha, beta, gamma }) {
  tmpEuler.set(deg(beta), deg(alpha), -deg(gamma), 'YXZ');
  target.setFromEuler(tmpEuler).multiply(BACK_CAMERA);
  return target.multiply(tmpQuat.setFromAxisAngle(Z_AXIS, -deg(screenAngle())));
}

const forwardOf = (q) => tmpForward.set(0, 0, -1).applyQuaternion(q);

// 자이로로 읽은 방향은 부드럽지만 북쪽을 모르고, 나침반은 북쪽을 알지만 흔들립니다.
// 그래서 화면은 자이로로 돌리고, 둘 사이의 어긋남(offset)만 나침반으로 천천히 맞춥니다.
function watchMotion(signal, useCompass) {
  const state = { rel: null, offset: 0, compass: false, frozen: !useCompass };
  const q = new THREE.Quaternion();
  let relSeen = false;
  let absSeen = false;
  let lastYaw = null;
  let lastAt = 0;

  function headingOf(orientation) {
    const f = forwardOf(deviceQuat(q, orientation));
    return Math.abs(f.y) > 0.85 ? null : THREE.MathUtils.radToDeg(Math.atan2(f.x, -f.z));
  }

  function sample(heading) {
    if (!state.rel || state.frozen || heading === null) return;
    const f = forwardOf(deviceQuat(q, state.rel));
    // 카메라가 거의 땅이나 하늘을 향하면 방위가 흔들리므로 건너뜁니다.
    if (Math.abs(f.y) > 0.85) return;
    const yaw = Math.atan2(-f.x, -f.z);
    const now = performance.now();
    const turning = lastYaw !== null && Math.abs(wrapAngle(yaw - lastYaw)) / Math.max(0.016, (now - lastAt) / 1000) > 1.2;
    lastYaw = yaw;
    lastAt = now;
    if (turning) return;
    const target = wrapAngle(-deg(heading + spot.declination) - yaw);
    state.offset = state.compass ? wrapAngle(state.offset + wrapAngle(target - state.offset) * 0.03) : target;
    state.compass = true;
  }

  window.addEventListener('deviceorientation', (e) => {
    if (!Number.isFinite(e.alpha) || !Number.isFinite(e.beta)) return;
    relSeen = true;
    state.rel = { alpha: e.alpha || 0, beta: e.beta || 0, gamma: e.gamma || 0 };
    // 아이폰은 alpha가 시작할 때 방향을 0으로 잡고, 나침반 값은 webkitCompassHeading(자북 기준)으로 따로 줍니다.
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassAccuracy >= 0) sample(e.webkitCompassHeading);
    else if (e.absolute === true && !absSeen) sample(headingOf(state.rel));
  }, { signal });
  window.addEventListener('deviceorientationabsolute', (e) => {
    if (!Number.isFinite(e.alpha) || !Number.isFinite(e.beta)) return;
    absSeen = true;
    const orientation = { alpha: e.alpha, beta: e.beta || 0, gamma: e.gamma || 0 };
    if (!relSeen) state.rel = orientation;
    sample(headingOf(orientation));
  }, { signal });

  return state;
}

function watchPlace(onFix, onFail, signal) {
  try {
    const id = navigator.geolocation.watchPosition(
      (position) => { if (!signal.aborted) onFix(position.coords); },
      (error) => { if (!signal.aborted) onFail(error); },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    signal.addEventListener('abort', () => navigator.geolocation.clearWatch(id));
  } catch {
    onFail();
  }
}

const EARTH = 6371008.8;
function metersFromSpot(lat, lng, at = spot) {
  return {
    x: deg(lng - at.lng) * EARTH * Math.cos(deg(at.lat)),
    z: -deg(lat - at.lat) * EARTH,
  };
}
function distanceToSpot(lat, lng, at = spot) {
  const dLat = deg(lat - at.lat);
  const dLng = deg(lng - at.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(deg(lat)) * Math.cos(deg(at.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.sqrt(a));
}
function nearestSpot(lat, lng) {
  let best = spot;
  let bestD = Infinity;
  for (const place of Object.values(SPOTS)) {
    const d = distanceToSpot(lat, lng, place);
    if (d < bestD) {
      best = place;
      bestD = d;
    }
  }
  return { place: best, distance: bestD };
}

// 영상은 object-fit: cover로 화면을 채우므로, 잘려 나간 만큼 줄어든 세로 화각을 3D 카메라에 맞춥니다.
function visibleFov(video, w, h) {
  const vw = video.videoWidth || 720;
  const vh = video.videoHeight || 1280;
  const t = Math.tan(deg(CAMERA_FOV / 2));
  const tanV = vh >= vw ? t : t * (vh / vw);
  const shown = h / (vh * Math.max(w / vw, h / vh));
  return THREE.MathUtils.radToDeg(2 * Math.atan(tanV * shown));
}

/* ---------- 휴대폰: 광고판을 가리는 건물과 나무 ---------- */

// 실제 건물과 나무 자리에 보이지 않는 모형을 세워 깊이만 남기면, 모형 뒤에 있는 광고판 부분이 지워집니다.
// 데이터는 tools/build-occluders.mjs로 만듭니다. ?occluders=show로 열면 모형이 보입니다.
const SHOW_OCCLUDERS = new URLSearchParams(location.search).get('occluders') === 'show';

const OCCLUDER_VERTEX = /* glsl */ `
varying vec3 vWorld;
#ifdef LEAFY
varying vec3 vNormal;
#endif
void main() {
  vec4 local = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
  #endif
  vec4 world = modelMatrix * local;
  vWorld = world.xyz;
  #ifdef LEAFY
    // 나무는 구를 늘려 만든 타원체라서, 법선은 늘린 비율로 나눠야 맞습니다.
    vec3 stretch = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vNormal = normalize(mat3(modelMatrix) * (normal / stretch));
  #endif
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const OCCLUDER_FRAGMENT = /* glsl */ `
uniform float uNear;
varying vec3 vWorld;
#ifdef LEAFY
varying vec3 vNormal;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
#endif
void main() {
  if (distance(vWorld.xz, cameraPosition.xz) < uNear) discard;
  #ifdef LEAFY
    // 잎 사이로 뒤가 비치도록, 정면에서는 거의 막고 가장자리로 갈수록 성기게 뚫습니다.
    float facing = abs(dot(normalize(vNormal), normalize(cameraPosition - vWorld)));
    if (noise(vWorld * 1.3) > 0.2 + 0.7 * smoothstep(0.0, 0.8, facing)) discard;
  #endif
  gl_FragColor = TINT;
}`;

// ?occluders=show로 볼 때의 색입니다. 파랑은 건물, 보라는 반경 밖 고층 건물, 초록은 나무입니다.
const OCCLUDER_TINT = {
  building: 'vec4(0.2, 0.7, 1.0, 0.4)',
  far: 'vec4(0.75, 0.45, 1.0, 0.35)',
  tree: 'vec4(0.3, 0.9, 0.4, 0.45)',
};

function occluderMaterial(near, kind) {
  const defines = { TINT: OCCLUDER_TINT[kind] };
  if (kind === 'tree') defines.LEAFY = '';
  return new THREE.ShaderMaterial({
    vertexShader: OCCLUDER_VERTEX,
    fragmentShader: OCCLUDER_FRAGMENT,
    defines,
    uniforms: { uNear: near },
    side: THREE.DoubleSide,
    colorWrite: SHOW_OCCLUDERS,
    transparent: SHOW_OCCLUDERS,
  });
}

// buildings: [높이, 바닥 높이, x0, z0, x1, z1, ...] 벽과 지붕만 세웁니다.
function footprintGeometry(buildings) {
  const positions = [];
  for (const b of buildings) {
    const [top, base] = b;
    const ring = [];
    for (let i = 2; i < b.length; i += 2) ring.push(new THREE.Vector2(b[i], b[i + 1]));
    ring.forEach((a, i) => {
      const c = ring[(i + 1) % ring.length];
      positions.push(a.x, base, a.y, c.x, base, c.y, c.x, top, c.y, a.x, base, a.y, c.x, top, c.y, a.x, top, a.y);
    });
    for (const tri of THREE.ShapeUtils.triangulateShape(ring, [])) {
      for (const i of tri) positions.push(ring[i].x, top, ring[i].y);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

// trees: 나무마다 [x, z, 꼭대기, 수관 아래 끝, 수관 반지름]
function treeMesh(trees, material) {
  const count = trees.length / 5;
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), material, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const [x, z, top, bottom, r] = trees.slice(i * 5, i * 5 + 5);
    mesh.setMatrixAt(i, m.makeScale(r, (top - bottom) / 2, r).setPosition(x, (top + bottom) / 2, z));
  }
  mesh.computeBoundingSphere();
  return mesh;
}

function insideRing(x, z, b) {
  let hit = false;
  for (let i = 2, j = b.length - 2; i < b.length; j = i, i += 2) {
    const xi = b[i];
    const zi = b[i + 1];
    const xj = b[j];
    const zj = b[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

async function loadOccluders(at, signal) {
  const response = await fetch(new URL(at.file, import.meta.url), { signal });
  if (!response.ok) throw new Error(`${at.file} ${response.status}`);
  const data = await response.json();
  // 광고판 자리를 옮기고 데이터를 다시 만들지 않았다면, 엉뚱한 건물이 광고판을 가리게 되므로 쓰지 않습니다.
  if (data.spot.lat !== at.lat || data.spot.lng !== at.lng) return null;

  // 광고판보다 먼저 그려 깊이를 남겨야 하므로 광고판과 다른 장면에 둡니다.
  const near = { value: 12 };
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(footprintGeometry(data.buildings), occluderMaterial(near, 'building')));
  if (data.trees?.length) scene.add(treeMesh(data.trees, occluderMaterial(near, 'tree')));
  // 반경 밖의 고층 건물은 늘 광고판보다 뒤에 있어서 광고판을 가리지 않습니다.
  // 하늘로 가릴 때, 카메라에 찍힌 건물이 광고판 뒤 배경인지 가리는 데만 씁니다.
  const far = data.far && data.far.length ? new THREE.Mesh(footprintGeometry(data.far), occluderMaterial(near, 'far')) : null;
  if (far) {
    far.visible = SHOW_OCCLUDERS;
    scene.add(far);
  }
  // 하늘로 가릴 때 앞뒤를 가리는 깊이에는 가까운 모형도, 나뭇잎 틈도 빼지 않고 모형을 통째로 씁니다.
  const solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

  const ground = data.buildings.filter((b) => b[1] < 1).map((b) => {
    const xs = b.filter((_, i) => i >= 2 && i % 2 === 0);
    const zs = b.filter((_, i) => i >= 2 && i % 2 === 1);
    return { b, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  });

  return {
    scene,
    useSolid(on) {
      scene.overrideMaterial = on ? solid : null;
      if (far) far.visible = on || SHOW_OCCLUDERS;
    },
    // 위치 오차만큼 모형도 실제보다 밀려 있는데, 가까운 모형일수록 그 오차가 화면에서 크게 벌어집니다.
    // 그래서 오차에 비례한 거리 안쪽의 모형은 무시합니다.
    setAccuracy(accuracy) { near.value = THREE.MathUtils.clamp(accuracy * 1.2, 8, 30); },
    // 위치가 건물 안으로 잡히면 사방이 벽이라 광고판이 통째로 가려지므로, 그동안은 가리지 않습니다.
    indoors(x, z) {
      return ground.some((g) => x >= g.minX && x <= g.maxX && z >= g.minZ && z <= g.maxZ && insideRing(x, z, g.b));
    },
  };
}

/* ---------- 휴대폰: 카메라에 찍힌 하늘 ---------- */

// 광고판은 하늘에 떠 있으므로, 카메라에 하늘이 찍힌 곳에는 광고판 앞을 가리는 것이 없다고 봅니다.
// 하늘이 아닌 것이 찍힌 곳은 모형으로 앞뒤를 가립니다. 모형이 광고판 뒤에 있으면 뒤 배경이니 보여 주고,
// 모형이 앞에 있거나 아무 모형도 없으면, 데이터에 없는 나무나 기둥이 앞에 있다고 보고 가립니다.
// 그래서 위치가 조금 틀려도 화면에 찍힌 모양대로 잘립니다. 밤이나 하늘이 거의 안 보일 때는 모형으로만 가립니다.

// 하늘은 파랗거나, 구름이나 흐린 하늘처럼 밝고 색이 거의 없습니다(값은 sRGB 0~1).
// 구름 밝기 기준(cloudMin)은 노출에 따라 달라지므로 화면에서 가장 밝은 무채색에 맞춰 바꿉니다.
function isSky(r, g, b, cloudMin) {
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  return (b - r > 0.1 && b - g > 0.02 && b > 0.42) || (lo > cloudMin - 0.03 && hi - lo < 0.24 && b - r > -0.03);
}

// isSky와 같은 기준을, 경계만 부드럽게 해서 쉐이더에서 씁니다.
const SKY_GLSL = /* glsl */ `
uniform sampler2D uVideo;
uniform vec2 uVideoScale;
uniform vec2 uVideoTexel;
uniform vec2 uScreen;
uniform float uCloudMin;
// 영상은 화면을 채우도록 가운데만 보이므로 그만큼 줄여서 찾고, 잡티에 흔들리지 않게 주변 네 점을 평균합니다.
vec3 cameraColor(vec2 screenUv) {
  vec2 uv = (screenUv - 0.5) * uVideoScale + 0.5;
  vec2 d = uVideoTexel * 1.5;
  return 0.25 * (texture2D(uVideo, uv + d).rgb + texture2D(uVideo, uv - d).rgb
    + texture2D(uVideo, uv + vec2(d.x, -d.y)).rgb + texture2D(uVideo, uv + vec2(-d.x, d.y)).rgb);
}
float skyLike(vec3 c) {
  float hi = max(c.r, max(c.g, c.b));
  float lo = min(c.r, min(c.g, c.b));
  float blue = smoothstep(0.07, 0.13, c.b - c.r) * smoothstep(0.0, 0.04, c.b - c.g) * smoothstep(0.38, 0.46, c.b);
  float cloud = smoothstep(uCloudMin - 0.06, uCloudMin, lo) * (1.0 - smoothstep(0.2, 0.28, hi - lo))
    * smoothstep(-0.05, -0.01, c.b - c.r);
  return max(blue, cloud);
}`;

// 광고판의 각 점을 보여 줄지 정합니다. uSkyMode 0: 하늘을 안 봄(모형 깊이로만 가림), 1: 바깥, 2: 건물 안.
const SKY_DECIDE = /* glsl */ `
uniform float uSkyMode;
uniform sampler2D uModelDepth;
uniform vec2 uNearFar;
varying vec3 vSkyView;
float skyShown() {
  if (uSkyMode < 0.5) return 1.0;
  vec2 screenUv = gl_FragCoord.xy / uScreen;
  float sky = skyLike(cameraColor(screenUv));
  // 눈높이보다 아래로는 땅이 찍히므로, 하늘이 아니어도 광고판 뒤에 있는 땅으로 봅니다.
  float above = step(0.0, dot(vSkyView, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  // 건물 안에서는 방의 벽과 창틀이 데이터에 없으므로, 창밖으로 하늘이 보이는 곳에만 보여 줍니다.
  if (uSkyMode > 1.5) return sky * above;
  float depth = texture2D(uModelDepth, screenUv).r;
  float front = above;
  if (depth < 1.0) {
    float model = uNearFar.x * uNearFar.y / (uNearFar.y - depth * (uNearFar.y - uNearFar.x));
    front = step(model, 0.5 - vSkyView.z);
  }
  return max(sky, 1.0 - front);
}
float skyHidden() { return uSkyMode < 0.5 ? 1.0 : 1.0 - skyShown(); }`;

const SKY_APPLY = {
  // 불투명한 틀은 반쯤 섞어 그릴 수 없어서 잘라 냅니다.
  cut: 'if (skyShown() < 0.5) discard;',
  fade: 'gl_FragColor.a *= skyShown();\n\tif (gl_FragColor.a < 0.004) discard;',
  ghost: 'gl_FragColor.a *= skyHidden();',
};

// three.js의 Basic·Standard·Sprite 재질은 모두 opaque_fragment에서 색과 투명도가 정해지므로, 그 바로 뒤에 판단을 넣습니다.
function skyPatch(material, uniforms, kind) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `varying vec3 vSkyView;\n${shader.vertexShader}`
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n\tvSkyView = mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${SKY_GLSL}\n${SKY_DECIDE}\nvoid main() {`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n\t${SKY_APPLY[kind]}`);
  };
  material.customProgramCacheKey = () => `sky-${kind}`;
}

function skyUniforms() {
  return {
    uSkyMode: { value: 0 },
    uVideo: { value: null },
    uVideoScale: { value: new THREE.Vector2(1, 1) },
    uVideoTexel: { value: new THREE.Vector2(1 / 720, 1 / 1280) },
    uScreen: { value: new THREE.Vector2(1, 1) },
    uCloudMin: { value: 0.65 },
    uModelDepth: { value: null },
    uNearFar: { value: new THREE.Vector2(0.1, 5000) },
  };
}

// 카메라 영상을 작게 줄여 0.2초마다 읽고, 수평선 위에 하늘이 얼마나 보이는지와 구름 밝기 기준을 잡습니다.
function watchSky(video, camera) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const state = { on: false, share: 0, cloudMin: 0.65 };
  const greys = new Uint32Array(64);
  const up = new THREE.Vector3();
  const back = new THREE.Quaternion();
  let readAt = -1;
  let streak = 0;

  function read() {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh || video.readyState < 2) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cover = Math.max(w / vw, h / vh);
    const cw = 48;
    const ch = Math.max(1, Math.round((cw * h) / w));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    g.drawImage(video, (vw - w / cover) / 2, (vh - h / cover) / 2, w / cover, h / cover, 0, 0, cw, ch);
    const px = g.getImageData(0, 0, cw, ch).data;

    // 카메라에서 본 위쪽 방향과 각 점의 시선을 견주어, 수평선 위에 찍힌 점만 셉니다.
    up.set(0, 1, 0).applyQuaternion(back.copy(camera.quaternion).invert());
    const ty = Math.tan(deg(camera.fov / 2));
    const tx = ty * camera.aspect;
    greys.fill(0);
    let above = 0;
    let skies = 0;
    let greyCount = 0;
    for (let j = 0; j < ch; j++) {
      const ny = 1 - ((j + 0.5) / ch) * 2;
      for (let i = 0; i < cw; i++) {
        const nx = ((i + 0.5) / cw) * 2 - 1;
        if (nx * tx * up.x + ny * ty * up.y - up.z <= 0) continue;
        above++;
        const k = (j * cw + i) * 4;
        const r = px[k] / 255;
        const gr = px[k + 1] / 255;
        const b = px[k + 2] / 255;
        const lo = Math.min(r, gr, b);
        if (Math.max(r, gr, b) - lo < 0.24 && b - r > -0.03) {
          greys[Math.min(63, Math.floor(lo * 64))]++;
          greyCount++;
        }
        if (isSky(r, gr, b, state.cloudMin)) skies++;
      }
    }
    // 땅을 보고 있어서 수평선 위가 거의 안 찍히면 판단을 그대로 둡니다.
    if (above < cw * ch * 0.08) return;
    if (greyCount > 20) {
      let left = greyCount * 0.05;
      let bin = 63;
      while (bin > 0 && (left -= greys[bin]) > 0) bin--;
      const target = THREE.MathUtils.clamp(0.82 * ((bin + 0.5) / 64), 0.45, 0.8);
      state.cloudMin += (target - state.cloudMin) * 0.5;
    }
    state.share = skies / above;
    // 켤 때보다 끌 때 기준을 낮게 잡아, 하늘이 조금 보일 때 켜졌다 꺼졌다 하지 않게 합니다.
    const want = state.share >= (state.on ? 0.03 : 0.06);
    streak = want === state.on ? 0 : streak + 1;
    if (streak >= (state.on ? 3 : 2)) {
      state.on = want;
      streak = 0;
    }
  }

  return {
    state,
    update(t) {
      if (t - readAt < 0.2) return;
      readAt = t;
      read();
    },
  };
}

const DEBUG_WORDS = {
  ko: {
    sky: '하늘 인식', on: '켬', off: '꺼짐', share: '하늘', cloud: '구름 기준', error: '위치 오차',
    inside: '건물 안', outside: '건물 밖', locating: '위치 찾는 중', ahead: '앞쪽에 띄움', sign: '광고판까지',
  },
  en: {
    sky: 'Sky detection', on: 'on', off: 'off', share: 'sky', cloud: 'cloud level', error: 'location error',
    inside: 'indoors', outside: 'outdoors', locating: 'locating', ahead: 'placed ahead', sign: 'to sign',
  },
};

// ?occluders=show에서, 수평선 위인데 하늘이 아니라고 본 곳을 붉게 칠합니다.
function skyOverlay(uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uUp: { value: new THREE.Vector3() }, uTan: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `${SKY_GLSL}
uniform vec3 uUp;
uniform vec2 uTan;
void main() {
  vec2 screenUv = gl_FragCoord.xy / uScreen;
  float above = step(0.0, dot(vec3((screenUv * 2.0 - 1.0) * uTan, -1.0), uUp));
  gl_FragColor = vec4(1.0, 0.15, 0.1, 0.4 * above * (1.0 - skyLike(cameraColor(screenUv))));
}`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const back = new THREE.Quaternion();
  return (renderer, camera) => {
    material.uniforms.uUp.value.set(0, 1, 0).applyQuaternion(back.copy(camera.quaternion).invert());
    const ty = Math.tan(deg(camera.fov / 2));
    material.uniforms.uTan.value.set(ty * camera.aspect, ty);
    renderer.render(scene, camera);
  };
}

/* ---------- 휴대폰: AR ---------- */

async function startAR(useGPS, signal) {
  let motionAllowed = typeof DeviceOrientationEvent !== 'undefined';
  // 아이폰은 방향 센서 권한을 버튼을 누른 그 순간에 물어야 해서, 다른 기다림보다 먼저 묻습니다.
  if (motionAllowed && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      motionAllowed = await DeviceOrientationEvent.requestPermission() === 'granted';
    } catch {
      motionAllowed = false;
    }
  }
  if (signal.aborted) return;
  const motion = motionAllowed ? watchMotion(signal, useGPS) : { rel: null };

  const ar = $('ar');
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    const release = () => {
      stream.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    };
    // The permission prompt can outlive the page or this session.
    if (signal.aborted) return release();
    signal.addEventListener('abort', release);
    const cameraLost = () => { if (!signal.aborted) showError('camera'); };
    stream.getTracks().forEach((track) => track.addEventListener?.('ended', cameraLost, { signal }));
    video.addEventListener('error', cameraLost, { signal });
    video.srcObject = stream;
    ar.appendChild(video);
    await video.play();
  } catch (error) {
    if (!signal.aborted) showError('camera', error);
    return;
  }
  if (signal.aborted) return;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  signal.addEventListener('abort', () => {
    renderer.setAnimationLoop(null);
    renderer.dispose();
    renderer.forceContextLoss();
  });
  renderer.domElement.addEventListener('webglcontextlost', () => {
    if (!signal.aborted) showError('renderer');
  }, { signal });
  renderer.setPixelRatio(renderDensity(innerWidth, innerHeight));
  // 모형, 광고판, 하늘 표시를 한 화면에 차례로 겹쳐 그리므로 화면은 직접 지웁니다.
  renderer.autoClear = false;
  // Aiming clears the canvas before Three has rendered a scene. Explicitly
  // initialize the clear alpha or the camera underneath can be solid black.
  renderer.setClearColor(0, 0);
  ar.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const studio = lightStudio(scene, video);
  signal.addEventListener('abort', studio.dispose);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
  camera.position.set(0, EYE, 0);
  const sky = skyUniforms();
  sky.uNearFar.value.set(camera.near, camera.far);
  const failed = new Set();
  const ad = buildShowcase({
    grow: true, ghost: useGPS, sky: useGPS ? sky : null, camera, studio,
    onError: (kind) => {
      failed.add(kind);
      if (!signal.aborted && kind === adKind) showError('artwork');
    },
  });
  liveAds.add(ad);
  signal.addEventListener('abort', () => {
    liveAds.delete(ad);
    ad.dispose();
  });
  scene.add(ad.root);

  // 하늘로 가릴 때 모형의 깊이를 담아 두는 화면 밖 버퍼입니다. 모형 테두리는 어차피 위치 오차만큼 어긋나므로 절반 해상도로 그립니다.
  const modelDepth = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) });
  sky.uModelDepth.value = modelDepth.depthTexture;
  const videoTexture = useGPS ? new THREE.VideoTexture(video) : null;
  const skyWatch = useGPS ? watchSky(video, camera) : null;
  const drawSkyOverlay = useGPS && SHOW_OCCLUDERS ? skyOverlay(sky) : null;
  signal.addEventListener('abort', () => {
    videoTexture?.dispose();
    modelDepth.dispose();
  });

  const locationSession = new AbortController();
  signal.addEventListener('abort', () => locationSession.abort());
  let occluders = null;
  let indoors = false;

  const ray = new THREE.Raycaster();
  const tap = new THREE.Vector2();
  const safeTap = new THREE.Vector2();
  // A ray pins the *direction* from this viewpoint, not a measured depth or detected surface.
  function anchorAtTap() {
    camera.updateMatrixWorld();
    safeTap.copy(tap);
    if (CAMPAIGNS[adKind]) {
      // Reserve room above the controls for the model's feet and contact shadow.
      const half = adKind === 'runway' ? .32 : Math.min(camera.aspect > 1 ? .30 : .35, .47 * camera.aspect);
      const dockY = $('ad-kinds').getBoundingClientRect().top || innerHeight;
      safeTap.y = Math.max(tap.y, 1 - 2 * Math.max(.47, dockY / innerHeight - half));
    }
    ray.setFromCamera(safeTap, camera);
    ad.root.position.copy(camera.position).addScaledVector(ray.ray.direction, 26);
    ad.root.position.y -= CUP.center;
  }

  let mode = 'waiting';
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = visibleFov(video, w, h);
    camera.updateProjectionMatrix();
    if (mode === 'fixed') anchorAtTap();
    if (!useGPS) return;
    const vw = video.videoWidth || 720;
    const vh = video.videoHeight || 1280;
    const cover = Math.max(w / vw, h / vh);
    sky.uVideoScale.value.set(w / (vw * cover), h / (vh * cover));
    sky.uVideoTexel.value.set(1 / vw, 1 / vh);
    renderer.getDrawingBufferSize(sky.uScreen.value);
    modelDepth.setSize(Math.ceil(sky.uScreen.value.x / 2), Math.ceil(sky.uScreen.value.y / 2));
  };
  window.addEventListener('resize', resize, { signal });
  video.addEventListener('resize', resize, { signal });
  resize();

  const status = $('status');
  let statusTimer = 0;
  signal.addEventListener('abort', () => clearTimeout(statusTimer));
  function say(key, values = {}, sticky = false) {
    clearTimeout(statusTimer);
    if (!key) {
      status.classList.add('is-off');
      status.textContent = '';
      return;
    }
    status.textContent = status.dataset[key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
    status.classList.remove('is-off');
    if (!sticky) statusTimer = setTimeout(() => say(null), 6000);
  }

  say('waiting', {}, true);
  let wanted = null;
  let nearSince = 0;
  let accuracy = 0;
  let quietUntil = 0;
  let aheadWhy = null;
  const eyeTarget = new THREE.Vector3(0, EYE, 0);
  const clock = new THREE.Clock();

  const request = (next, why, values) => {
    if (mode === 'locating' && !wanted) wanted = { next, why, values };
  };
  // 위치가 늦게 잡혀도 앞쪽에 띄운 채로 계속 기다렸다가, 반경 안으로 잡히면 제자리로 옮깁니다.
  let giveUp;
  function locate() {
    mode = placement = 'locating';
    say('locating', {}, true);
    giveUp = setTimeout(() => { if (!nearSince) request('ahead', 'searching'); }, 12000);
    locationSession.signal.addEventListener('abort', () => clearTimeout(giveUp));
    watchPlace(onFix, (error) => {
      if (!nearSince && (!error || error.code === 1)) request('ahead', 'denied');
    }, locationSession.signal);
  }

  let spotLocked = false;
  const onFix = (coords) => {
    if (!spotLocked) {
      spot = nearestSpot(coords.latitude, coords.longitude).place;
      spotLocked = true;
    }
    const away = distanceToSpot(coords.latitude, coords.longitude);
    if (!nearSince) {
      if (away > spot.radius) {
        // 오차 범위가 반경 안쪽까지 걸치면 멀다고 단정하지 않고 더 정확한 위치를 기다립니다.
        if (away - coords.accuracy > spot.radius) {
          const values = { d: formatDistance(away, PAGE_LANG), place: placeName() };
          if (mode === 'locating') request('ahead', 'far', values);
          else if (mode === 'ahead' && aheadWhy !== 'far') {
            aheadWhy = 'far';
            say('far', values);
          }
        }
        return;
      }
      if (mode === 'ahead' && coords.accuracy > 60) return;
      nearSince = performance.now();
      motion.frozen = false;
      loadOccluders(spot, locationSession.signal).then((found) => {
        occluders = found;
        indoors = found?.indoors(eyeTarget.x, eyeTarget.z) ?? false;
      }).catch((error) => { if (!locationSession.signal.aborted) console.error(error); });
    }
    // 오차가 너무 큰 위치는 광고판을 크게 흔들기만 하므로 버립니다.
    if (coords.accuracy > 60 && mode === 'onsite') return;
    accuracy = coords.accuracy;
    const p = metersFromSpot(coords.latitude, coords.longitude);
    eyeTarget.set(p.x, EYE, p.z);
    if (occluders) indoors = occluders.indoors(p.x, p.z);
    if (mode === 'onsite' && performance.now() > quietUntil) say(accuracy > 25 ? 'weak' : null, { a: Math.round(accuracy) }, true);
  };

  let waitingForView = false;
  let reason;
  function placeGPS(next, why, values) {
    mode = placement = next;
    clearTimeout(giveUp);
    if (next === 'onsite') {
      camera.position.copy(eyeTarget);
      ad.root.position.set(0, 0, 0);
      if (why) quietUntil = performance.now() + 6000;
      say(why || (accuracy > 25 ? 'weak' : null), { a: Math.round(accuracy) }, !why);
    } else {
      motion.frozen = true;
      camera.position.set(0, EYE, 0);
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).setY(0);
      // 휴대폰을 땅으로 향하고 있으면 휴대폰 윗변이 가리키는 쪽에 세웁니다.
      if (ahead.lengthSq() < 0.09) ahead.set(0, 1, 0).applyQuaternion(camera.quaternion).setY(0);
      if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1);
      ahead.normalize().multiplyScalar(AHEAD);
      ad.root.position.set(ahead.x, 0, ahead.z);
      aheadWhy = why;
      if (why === 'denied') {
        say(null);
        showLocationHelp(onFix, locationSession.signal);
      } else say(why, values);
    }
    $('ar-actions').hidden = $('ar-dock').hidden = false;
    $('btn-replay').disabled = waitingForView = true;
    ad.root.visible = false;
    reason = why;
  }

  const pointer = $('pointer');
  const arrow = pointer.querySelector('.arrow');
  const pointerLabel = $('pointer-label');
  const center = new THREE.Vector3();
  const ndc = new THREE.Vector3();
  // 광고판이 화면 밖에 있으면 화면 가장자리에 그쪽을 가리키는 화살표를 둡니다.
  function updatePointer(distance) {
    // The animated parts (including the rising sign) may not exist yet on the first GPS frame.
    const p = center.copy(ad.root.position);
    p.y += CUP.center;
    if (!CAMPAIGNS[adKind] && ad.root.visible && ad.ready()) ad.center(p);
    p.applyMatrix4(camera.matrixWorldInverse);
    if (p.z < 0) {
      ndc.copy(p).applyMatrix4(camera.projectionMatrix);
      const margin = waitingForView ? 0.68 : 1;
      if (Math.abs(ndc.x) < margin && Math.abs(ndc.y) < margin) {
        pointer.hidden = true;
        return true;
      }
    }
    if (sheet.open || !locHelp.hidden) {
      pointer.hidden = true;
      return false;
    }
    let dx = p.z > 0 ? (p.x >= 0 ? 1 : -1) : p.x;
    let dy = p.z > 0 ? 0 : p.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const halfW = window.innerWidth / 2;
    const halfH = window.innerHeight / 2;
    pointer.hidden = false;
    const label = [pointer.dataset.label, formatDistance(distance, PAGE_LANG)].filter(Boolean).join(' · ');
    if (pointerLabel.textContent !== label) pointerLabel.textContent = label;
    const horizontal = halfW - pointer.offsetWidth / 2 - 12;
    const vertical = halfH - Math.max($('ar-dock').offsetHeight + 32, status.offsetHeight + 72) - pointer.offsetHeight / 2;
    const reach = Math.min(horizontal / Math.max(Math.abs(dx), 1e-3), Math.max(20, vertical) / Math.max(Math.abs(dy), 1e-3));
    pointer.style.left = `${halfW + dx * reach}px`;
    pointer.style.top = `${halfH - dy * reach}px`;
    arrow.style.transform = `rotate(${Math.atan2(-dy, dx)}rad)`;
    return false;
  }

  const reticle = $('reticle');
  const resetView = turnControls(ar, ad, () => CAMPAIGNS[adKind] && ad.root.visible, signal);
  $('ad-kinds').addEventListener('click', resetView, {signal, capture:true});
  const hint = $('hint');
  let hintStart = null;
  let fixed = false;
  function aim() {
    resetView();
    // Repositioning explicitly leaves GPS mode, even if a location fix arrives later.
    locationSession.abort();
    hideLocationHelp();
    if (useGPS) {
      sky.uSkyMode.value = 0;
      sky.uVideo.value = null;
    }
    motion.frozen = true;
    camera.position.set(0, EYE, 0);
    mode = placement = 'aiming';
    waitingForView = false;
    ad.root.visible = false;
    pointer.hidden = $('ar-actions').hidden = true;
    $('ar-dock').hidden = reticle.hidden = false;
    hint.classList.remove('is-on');
    say(fixed ? 'fixed' : 'aim', {}, true);
  }

  function reveal(t, reason) {
    waitingForView = false;
    $('ar-actions').hidden = $('btn-replay').disabled = false;
    ad.replay(t);
    track('ooh_ar_shown', { reason });
  }

  function tapView(event) {
    if (sheet.open || !locHelp.hidden) return;
    const r = renderer.domElement.getBoundingClientRect();
    const point = new THREE.Vector2((event.clientX - r.left) / r.width * 2 - 1, 1 - (event.clientY - r.top) / r.height * 2);
    if (mode === 'aiming') {
      if (event.currentTarget === reticle && !event.detail) point.set(0, 0);
      tap.copy(point);
      anchorAtTap();
      reticle.hidden = true;
      mode = placement = fixed ? 'fixed' : 'manual';
      say(fixed ? 'overlay' : 'pinned', {}, fixed);
      reveal(clock.getElapsedTime(), 'tap');
    } else if (ad.root.visible && ad.ready()) {
      ray.setFromCamera(point, camera);
      if (ray.intersectObjects(ad.hit, false).length) openSheet();
    }
  }
  ar.addEventListener('click', tapView, { signal });
  reticle.addEventListener('click', tapView, { signal });
  $('btn-reposition').addEventListener('click', () => {
    track('ooh_ar_reposition');
    aim();
  }, { signal });
  $('btn-replay').addEventListener('click', () => {
    resetView();
    ad.replay(clock.getElapsedTime());
    track('ooh_ar_replay');
  }, { signal });

  // 다른 곳에서 앞쪽에 띄울 때는 주변에 무엇이 있는지 모르므로 가리지 않습니다.
  function draw() {
    // The coarse mapped occluders describe the original elevated sign site.
    // Cutting a foreground product with those proxy buildings leaves hard
    // holes. Keep the GPS bearing but skip that mask for free-standing models.
    if (locationSession.signal.aborted || (CAMPAIGNS[adKind] && !SHOW_OCCLUDERS)) {
      if (useGPS) ad.setSky(false);
      renderer.clear();
      if (ad.root.visible) renderer.render(scene, camera);
      return;
    }
    const onsite = mode === 'onsite';
    const skyMode = onsite && skyWatch.state.on ? (indoors ? 2 : 1) : 0;
    const models = Boolean(occluders) && onsite && !indoors;
    sky.uSkyMode.value = skyMode;
    sky.uCloudMin.value = skyWatch.state.cloudMin;
    // 영상을 쓰지 않을 때는 그래픽 메모리로 올리지 않습니다.
    sky.uVideo.value = skyMode || drawSkyOverlay ? videoTexture : null;
    ad.setSky(skyMode > 0);

    if (skyMode === 1) {
      renderer.setRenderTarget(modelDepth);
      renderer.clear(false, true, false);
      if (models) {
        occluders.useSolid(true);
        renderer.render(occluders.scene, camera);
        occluders.useSolid(false);
      }
      renderer.setRenderTarget(null);
    }
    renderer.clear();
    if (models && (skyMode === 0 || SHOW_OCCLUDERS)) {
      occluders.setAccuracy(accuracy);
      renderer.render(occluders.scene, camera);
      // 하늘로 가릴 때 모형은 보여 주기만 하고, 가리는 일은 광고판 쉐이더가 합니다.
      if (skyMode) renderer.clearDepth();
    }
    renderer.render(scene, camera);
    if (drawSkyOverlay) drawSkyOverlay(renderer, camera);
  }

  // ?occluders=show에서 하늘 인식과 위치 상태를 한 줄로 보여 줍니다. 현장에서 찍은 화면만 보고도 원인을 알 수 있게 합니다.
  const debugLine = drawSkyOverlay ? document.createElement('p') : null;
  if (debugLine) {
    debugLine.className = 'ar-debug';
    document.querySelector('.ar-ui').appendChild(debugLine);
    locationSession.signal.addEventListener('abort', () => debugLine.remove());
  }
  let debugAt = -1;
  function showDebug(t, distance) {
    if (!debugLine || t - debugAt < 0.5) return;
    debugAt = t;
    const words = DEBUG_WORDS[PAGE_LANG];
    const { on, share, cloudMin } = skyWatch.state;
    debugLine.textContent = [
      `${words.sky} ${on ? words.on : words.off} (${words.share} ${Math.round(share * 100)}%, ${words.cloud} ${cloudMin.toFixed(2)})`,
      mode === 'onsite' ? `${words.error} ±${Math.round(accuracy)}m` : words[mode],
      mode === 'onsite' ? (indoors ? words.inside : words.outside) : '',
      distance === null ? '' : `${words.sign} ${Math.round(distance)}m`,
    ].filter(Boolean).join(' · ');
  }

  const deviceQ = new THREE.Quaternion();
  let last = 0;
  document.documentElement.classList.add('is-running');
  function render() {
    if (failed.has(adKind)) {
      queueMicrotask(() => { if (!signal.aborted) showError('artwork'); });
      return;
    }
    const t = clock.getElapsedTime();
    const dt = Math.min(0.1, t - last);
    last = t;

    if (mode === 'waiting') {
      if (motionAllowed && !motion.rel && t < 2) return;
      // Do not let a late first orientation reading move an already placed screen overlay.
      fixed = !motion.rel;
      if (useGPS && !fixed) locate();
      else aim();
    }
    if (!fixed) camera.quaternion.setFromAxisAngle(Y_AXIS, motion.offset).multiply(deviceQuat(deviceQ, motion.rel));

    if (mode === 'locating') {
      if (wanted) placeGPS(wanted.next, wanted.why, wanted.values);
      else if (nearSince && motion.compass) placeGPS('onsite');
      else if (nearSince && performance.now() - nearSince > 3000) placeGPS('ahead', 'nocompass');
    } else if (mode === 'ahead' && nearSince && motion.compass) {
      placeGPS('onsite', 'found');
    }

    if (mode === 'aiming' || mode === 'locating') {
      renderer.clear();
      return;
    }
    let distance = null;
    if (mode === 'onsite') {
      camera.position.lerp(eyeTarget, 1 - Math.exp(-dt / 1.5));
      distance = Math.hypot(camera.position.x - ad.root.position.x, camera.position.z - ad.root.position.z);
    }
    camera.updateMatrixWorld();
    const onScreen = fixed || updatePointer(distance);
    if (waitingForView && onScreen && !sheet.open && locHelp.hidden) reveal(t, reason);
    if (ad.root.visible) {
      ad.setDistance(distance);
      ad.update(t, camera.position);
      if (onScreen && hintStart === null && ad.ready()) hintStart = t;
    }
    hint.classList.toggle('is-on', onScreen && hintStart !== null && t - hintStart > 1.2 &&
      t - hintStart < 7 && !sheet.open && locHelp.hidden);
    if (!locationSession.signal.aborted) {
      if ((mode === 'onsite' && !CAMPAIGNS[adKind]) || drawSkyOverlay) skyWatch.update(t);
      showDebug(t, distance);
    }
    draw();
  }
  renderer.setAnimationLoop(() => {
    try {
      render();
    } catch (error) {
      // Let Three finish scheduling this frame before stopping the loop.
      queueMicrotask(() => { if (!signal.aborted) showError('renderer', error); });
    }
  });
}

/* ---------- 거리 미리 보기 (PC와 휴대폰 시작 화면) ---------- */

function windowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#a7b6c6';
  g.fillRect(14, 12, 36, 34);
  g.fillStyle = '#c3cfdb';
  g.fillRect(14, 12, 36, 8);
  const texture = canvasTexture(c);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// 창문 무늬가 건물 크기와 상관없이 한 칸에 가로 4m, 세로 3.4m가 되도록 면마다 UV를 늘립니다.
function buildingGeometry(x, y, z) {
  const geometry = new THREE.BoxGeometry(x, y, z);
  const uv = geometry.attributes.uv;
  const faces = [[z, y], [z, y], [x, z], [x, z], [x, y], [x, y]];
  for (let i = 0; i < uv.count; i++) {
    const [fw, fh] = faces[Math.floor(i / 4)];
    uv.setXY(i, (uv.getX(i) * fw) / 4, (uv.getY(i) * fh) / 3.4);
  }
  return geometry.translate(0, y / 2, 0);
}

function buildStreet() {
  const street = new THREE.Group();
  const rand = seeded(7);
  const flat = (geometry, material, x, z, y = 0.01) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    street.add(mesh);
  };

  flat(new THREE.PlaneGeometry(700, 700), new THREE.MeshLambertMaterial({ color: 0xd8d3ca }), 0, 0, 0);
  flat(new THREE.PlaneGeometry(13, 700), new THREE.MeshLambertMaterial({ color: 0x62676f }), 0, 0);
  const paint = new THREE.MeshLambertMaterial({ color: 0xf3f4f6 });
  const dash = new THREE.PlaneGeometry(0.16, 3);
  for (let z = 100; z > -260; z -= 9) if (Math.abs(z) > 6) flat(dash, paint, 0, z, 0.02);
  const stripe = new THREE.PlaneGeometry(0.55, 3.2);
  for (let x = -5.5; x <= 5.5; x += 1.1) flat(stripe, paint, x, 16, 0.02);

  const windows = windowTexture();
  const roof = new THREE.MeshLambertMaterial({ color: 0xa3a7ab });
  const palette = [0xefe6d8, 0xe3d6c3, 0xd9cfc1, 0xf4efe7, 0xd2d9df, 0xe8d9cc, 0xd8c7b0, 0xc9d3c8];
  for (const side of [-1, 1]) {
    for (let z = 90; z > -280;) {
      const front = 8 + rand() * 9;
      const height = rand() < 0.18 ? 22 + rand() * 18 : 6 + rand() * 9;
      const facade = new THREE.MeshLambertMaterial({ color: palette[Math.floor(rand() * palette.length)], map: windows });
      const building = new THREE.Mesh(buildingGeometry(14, height, front), [facade, facade, roof, roof, facade, facade]);
      building.position.set(side * 17, 0, z - front / 2);
      street.add(building);
      z -= front + (rand() < 0.2 ? 3 + rand() * 4 : 0.2);
    }
  }

  const trunk = new THREE.CylinderGeometry(0.12, 0.16, 2.4, 8).translate(0, 1.2, 0);
  const crown = new THREE.IcosahedronGeometry(1.4, 0).translate(0, 3.3, 0);
  const bark = new THREE.MeshLambertMaterial({ color: 0x7b5e48 });
  const leaves = new THREE.MeshLambertMaterial({ color: 0x8db374, flatShading: true });
  for (const side of [-1, 1]) {
    for (let z = 80; z > -220; z -= 12 + rand() * 4) {
      if (Math.abs(z - 16) < 4) continue;
      const tree = new THREE.Group();
      tree.add(new THREE.Mesh(trunk, bark), new THREE.Mesh(crown, leaves));
      tree.position.set(side * 8.4, 0, z);
      tree.rotation.y = rand() * Math.PI;
      street.add(tree);
    }
  }
  return street;
}

function startPreview(stage) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    // Keep the artwork, language cards and QR handoff usable without WebGL.
    stage.classList.add('poster');
    document.querySelectorAll('[data-ad-kind="sign"], [data-ad-kind="product"], .motion, .frame .replay').forEach((el) => { el.hidden = true; });
    if (!CAMPAIGNS[adKind]) setAdKind('tide');
    return null;
  }
  renderer.setPixelRatio(renderDensity(stage.clientWidth, stage.clientHeight));
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdce9f5, 70, 260);
  const studio = lightStudio(scene);
  let street;
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 600);
  const failed = new Set();
  let dirty = true;
  const invalidate = () => { dirty = true; };
  const ad = buildShowcase({ grow: false, camera, studio, onLoad: invalidate,
    onError: (kind) => { failed.add(kind); invalidate(); } });
  const resetView = turnControls(stage, ad, () => CAMPAIGNS[adKind], undefined, invalidate);
  liveAds.add(ad);
  scene.add(ad.root);

  const look = new THREE.Vector3();
  const resize = () => {
    if (!stage.clientWidth || !stage.clientHeight) return;
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    camera.aspect = stage.clientWidth / stage.clientHeight;
    camera.updateProjectionMatrix();
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();

  const motion = stage.parentElement.querySelector('.motion');
  const replay = stage.parentElement.querySelector('.replay');
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const syncMotion = () => {
    motion.setAttribute('aria-label', paused ? motion.dataset.play : motion.dataset.pause);
    motion.classList.toggle('paused', paused);
  };
  motion.addEventListener('click', () => { paused = !paused; syncMotion(); });
  syncMotion();

  let t = 0;
  let last = performance.now();
  let previous;
  const gaze = new THREE.Vector2();
  const offset = new THREE.Vector2();
  stage.addEventListener('pointermove', (event) => {
    const box = stage.getBoundingClientRect();
    gaze.set((event.clientX - box.left) / box.width - 0.5, (event.clientY - box.top) / box.height - 0.5);
  });
  stage.addEventListener('pointerleave', () => { gaze.set(0, 0); });
  replay.addEventListener('click', () => {
    resetView();
    paused = false;
    syncMotion();
    ad.replay(t);
    track('ooh_ar_replay');
  });
  ad.replay(0);
  function render() {
    const now = performance.now();
    const step = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (previous !== adKind) {
      invalidate();
      resetView();
      previous = adKind;
      if (paused) t += 6;
      if (!CAMPAIGNS[adKind] && !street) {
        street = buildStreet();
        scene.add(street);
      }
      if (street) street.visible = !CAMPAIGNS[adKind];
    }
    if (paused && !dirty) return;
    dirty = false;
    const poster = failed.has(adKind);
    stage.classList.toggle('poster', poster);
    replay.hidden = motion.hidden = poster;
    if (poster) return;
    if (!paused) t += step;
    if (CAMPAIGNS[adKind]) {
      offset.lerp(gaze, paused ? 0 : 1 - Math.exp(-step * 5));
      camera.position.set(0, 1.7, 26);
      const focusY = adKind === 'runway' ? -1.72 : .22;
      look.set(-offset.x * .45, CUP.center + focusY + offset.y * .42, 0);
    } else {
      camera.position.set(-1.8 + Math.sin(t * 0.37) * 0.8, 1.7, 21 + Math.cos(t * 0.3) * 3);
      look.set(0, CUP.center - 1.5, 0);
    }
    camera.lookAt(look);
    ad.setDistance(Math.hypot(camera.position.x, camera.position.z));
    ad.update(t, camera.position);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(render);
  return (suspend) => {
    if (suspend) {
      renderer.setAnimationLoop(null);
      liveAds.delete(ad);
      ad.dispose();
    } else {
      liveAds.add(ad);
      ad.setKind(adKind);
      ad.setLang(adLang);
      previous = null;
      renderer.setAnimationLoop(render);
    }
  };
}

const previewStage = document.documentElement.classList.contains('is-desk') ? $('stage') : $('start-stage');
const suspendPreview = startPreview(previewStage);

/* ---------- 시작과 닫기 ---------- */

let session = null;
function stopAR() {
  if (!session) return;
  session.abort();
  session = null;
  placement = 'preview';
  if (sheet.open) closeSheet();
  hideLocationHelp();
  $('ar').replaceChildren();
  $('ar-actions').hidden = $('ar-dock').hidden = $('reticle').hidden = $('pointer').hidden = true;
  $('hint').classList.remove('is-on');
  $('status').classList.add('is-off');
  $('status').textContent = '';
  document.documentElement.classList.remove('is-booting', 'is-running');
  suspendPreview?.(false);
}

const starts = [$('btn-start'), $('btn-location'), surfaceButton];
for (const button of starts) {
  const useGPS = button.id === 'btn-location';
  const label = button.textContent;
  button.addEventListener('click', async () => {
    if (session) return;
    if (location.protocol === 'file:') return showError('file');
    session = new AbortController();
    const { signal } = session;
    starts.forEach((btn) => { btn.disabled = true; });
    button.textContent = button.dataset.loading;
    signal.addEventListener('abort', () => {
      starts.forEach((btn) => { btn.disabled = false; });
      button.textContent = label;
    });
    suspendPreview?.(true);
    if (button === surfaceButton) {
      placement = 'surface';
      track('ooh_ar_start', {source:'surface'});
      await startSurface({
        signal, kind: adKind, lang: PAGE_LANG, onExit: stopAR,
        onPlaced: () => track('ooh_ar_shown', {reason:'hit_test'}),
        onError: error => showError('surface', error),
      });
      return;
    }
    document.documentElement.classList.add('is-booting');
    track('ooh_ar_start', { source: useGPS ? 'gps' : 'manual' });
    try {
      await startAR(useGPS, signal);
    } catch (error) {
      if (!signal.aborted) showError('renderer', error);
    }
  });
}

$('btn-close').addEventListener('click', () => {
  track('ooh_ar_close');
  stopAR();
  $('btn-start').focus();
});
window.addEventListener('pagehide', stopAR);
