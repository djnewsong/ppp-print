# PPP 주문 접수 (Google Apps Script)

사이트 주문서가 보내는 주문 JSON과 도안 파일을 받아 구글 드라이브에 저장하고 메일로 알려 주는 스크립트입니다.

## 준비물

- 구글 계정 하나. 이 계정의 드라이브에 주문 폴더가 생기고, 이 계정의 Gmail로 메일이 나갑니다.
- 사이트 저장소(`djnewsong/ppp-print`)의 `assets/config.js`를 고칠 수 있는 권한.

## 설치

1. https://script.google.com 에 접속해 **새 프로젝트**를 만듭니다.
2. `Code.gs` 내용을 통째로 붙여 넣고 저장합니다.
3. `CONFIG`에서 받을 메일과 폴더 이름을 확인합니다. 기본값은 `procyon2@naver.com`, `PPP 주문 접수`입니다.
4. **배포 > 새 배포**
   - 유형: **웹 앱**
   - 설명: `PPP 주문 접수`
   - 다음 사용자로 실행: **나**
   - 액세스 권한: **모든 사용자**
5. 나오는 웹 앱 URL(`https://script.google.com/macros/s/.../exec`)을 복사합니다.
6. 사이트의 `assets/config.js`에서 `GAS_ENDPOINT`에 그 주소를 넣고 커밋·푸시합니다.
   ```js
   window.PPP_CONFIG = {
     GAS_ENDPOINT: "https://script.google.com/macros/s/.../exec"
   };
   ```
7. 브라우저에서 그 URL을 한 번 열어 권한을 승인합니다. `{"ok":true,"service":"PPP order",...}` 가 보이면 정상입니다.
8. 사이트에서 주문서를 하나 테스트로 넣어 드라이브 폴더와 메일을 확인합니다.

## 동작

- 주문마다 `PPP 주문 접수 / yyyy-MM / PPP-YYMMDD-XXXX 이름` 폴더를 만들고 도안 파일, `주문서.txt`, `주문서.json`을 저장합니다.
- `NOTIFY_EMAIL`로 주문 내용과 파일을 메일로 보내고 `NOTIFY_CC`를 참조로 겁니다. 첨부 합계가 20MB를 넘으면 파일은 붙이지 않고 폴더 링크만 보냅니다.
- 사이트로 돌려주는 값: `{"ok":true,"orderNo":"...","folderUrl":"...","files":2,"mail":true}`

## 주의

- 스크립트를 고친 뒤에는 **배포 관리 > 수정 > 새 버전**으로 다시 배포해야 반영됩니다. 주소는 그대로입니다.
- 받는 첨부 전체 한도는 40MB입니다. 사이트는 파일당 30MB, 전체 32MB까지만 보냅니다.
- 액세스 권한이 '모든 사용자'가 아니면 사이트에서 전송이 막힙니다. 그때도 사이트는 주문번호를 발급해 카톡·메일 fallback으로 넘어갑니다.
