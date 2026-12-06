/* ============================================================
   PPP 주문 접수 설정
   ------------------------------------------------------------
   GAS_ENDPOINT
     구글 앱스 스크립트(gas/Code.gs)를 웹앱으로 배포한 뒤 나오는
     주소를 그대로 넣습니다. 예:
     GAS_ENDPOINT: "https://script.google.com/macros/s/AKfycb.../exec"

     비워 두면 주문서를 만들어 주문번호를 발급하고,
     카카오톡·메일로 보내는 방식으로 동작합니다.
     주소를 넣으면 도안 파일까지 함께 전송되어
     구글 드라이브에 저장되고 printpiecepeople@gmail.com(참조 procyon2@naver.com)으로 메일이 갑니다.
   ============================================================ */
window.PPP_CONFIG = {
  GAS_ENDPOINT: "https://script.google.com/macros/s/AKfycby-2Z1xDA_4Sh3Nn49eEmyH3wvXPSdXlszoG7We5tSHr8h3X7vTOif-HClNrGtos3HC/exec"
};
