/* 로그인과 결제 설정. 세 값을 모두 넣으면 로그인 버튼과 결제 양식이 나타납니다.
   비어 있으면 페이지는 지금처럼 메일 신청으로 동작합니다.
   여기에는 공개해도 되는 키만 넣습니다. 비밀 키(sb_secret, test_sk, live_sk)는 절대 넣지 마세요. */
window.EPI_MEMBER = {
  supabaseUrl: "",
  supabaseKey: "",
  tossClientKey: "",
  providers: ["kakao", "google"]
};
