# 로그인과 결제 켜기

설정 전에는 페이지가 메일 신청으로 동작합니다. 아래를 마치고 `assets/member-config.js`의 세 값을 채우면 로그인과 결제가 나타납니다.

비밀 키는 이 저장소에 넣지 않습니다. 2번의 시크릿 키와 토스 시크릿 키는 각 서비스 화면이나 터미널에만 입력합니다.

## 1. Supabase 만들기
1. supabase.com에서 새 프로젝트를 만듭니다. 지역은 서울을 고릅니다.
2. SQL Editor에서 `supabase/migrations`의 두 파일을 순서대로 실행합니다. `20261216000000_member.sql`이 먼저, `20261217000000_points.sql`이 다음입니다.
3. Authentication > URL Configuration
   - Site URL: `https://epispace.kr/ko/ai-video/`
   - Redirect URLs: `https://epispace.kr/ko/ai-video/`, `http://localhost:8000/ko/ai-video/`
4. Storage > materials 보관함에 `shots30.pdf`를 올립니다. 파일 이름을 바꾸지 않습니다. 이 저장소는 누구나 볼 수 있으니 PDF를 저장소에 넣지 않습니다.

## 2. 카카오와 구글 로그인
- 카카오: developers.kakao.com에서 앱을 만들고 카카오 로그인을 켭니다. Redirect URI에 Supabase의 Kakao 설정 화면에 나온 주소를 넣습니다. REST API 키와 Client Secret을 Supabase에 넣습니다.
- 카카오 이메일은 비즈 앱만 받을 수 있습니다. 받지 않는다면 Supabase Kakao 설정에서 "Allow users without an email"을 켭니다. 진단 신청서에서 이메일을 따로 받으므로 없어도 됩니다.
- 구글: Google Cloud에서 OAuth 클라이언트를 만들고 같은 방식으로 넣습니다.
- 하나만 쓰려면 `member-config.js`의 `providers`에서 다른 하나를 지웁니다.

## 3. 토스페이먼츠
1. 가입하면 테스트 키가 나옵니다. 이 코드는 `test_ck_`로 시작하는 클라이언트 키와 `test_sk_`로 시작하는 시크릿 키를 씁니다. (`test_gck_`, `test_gsk_` 키는 맞지 않습니다.)
2. 결제 승인 함수를 올립니다.

```bash
npx supabase login
npx supabase link --project-ref <프로젝트 ID>
npx supabase secrets set TOSS_SECRET_KEY=<테스트 시크릿 키> SITE_ORIGINS=https://epispace.kr,http://localhost:8000
npx supabase functions deploy confirm-payment
```

새 결제를 메일로 받으려면 resend.com 키를 `RESEND_API_KEY`로 추가합니다. 넣지 않으면 Supabase의 orders 표에서 직접 확인해야 합니다.

## 4. 시험하기
`assets/member-config.js`에 프로젝트 주소, publishable(또는 anon) 키, `test_ck_` 키를 넣고 폴더에서 `python3 -m http.server 8000`을 실행합니다.
- 로그인, 저장, 챌린지 도장, 실패 기록, 자료 받기, 결제, 결제 취소를 한 번씩 해 봅니다.
- orders 표에 `paid`가 생기는지 봅니다.

## 5. 실제 결제로 바꾸기
토스페이먼츠 심사가 끝나면 클라이언트 키와 시크릿 키를 모두 라이브 키로 바꿉니다. `SITE_ORIGINS`에서 localhost를 뺍니다.

## 운영하기
- 진단을 보냈을 때: orders 표에서 `status`를 `delivered`로, `result_url`에 녹화 주소를 넣습니다. 고객의 내 페이지에 나타납니다.
- 환불할 때: 토스 상점관리자에서 먼저 취소하고 `status`를 `refunded`로 바꿉니다.
- 자료를 더할 때: materials 보관함에 PDF를 올리고 materials 표에 한 줄을 추가합니다. 페이지의 자료 카드도 하나 더 만듭니다.
- 실패 기록을 자료로 쓸 때: failure_logs 표에서 `share_ok`가 true인 것만 이름 없이 씁니다.
- 포인트를 돌려줄 때: points 표에 `reason`을 `admin`으로 한 줄 추가합니다.
- 가격을 바꿀 때: products 표의 `price`, `intro_price`, `intro_limit`를 고칩니다. 페이지의 가격 문구도 함께 고칩니다.
- 탈퇴 요청이 올 때: Authentication에서 회원을 지웁니다. 결제한 회원은 5년 보관 의무 때문에 바로 지워지지 않습니다. 이때는 saved_notes, failure_logs, points 표에서 그 회원의 줄을 지우고, 계정은 사용 정지(Ban)로 바꿉니다.
