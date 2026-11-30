/**
 * PPP 주문 접수 웹앱 (Google Apps Script)
 * ------------------------------------------------------------
 * 사이트 주문서(assets/order.js)가 도안 파일과 함께 보내는 JSON을 받아
 *   1) 구글 드라이브에 주문별 폴더를 만들고 도안 파일과 주문서를 저장
 *   2) procyon2@naver.com 으로 주문 내용과 파일을 메일로 발송
 *   3) 접수 결과(주문번호, 폴더 링크)를 JSON으로 돌려줍니다.
 *
 * 설치
 *   1. https://script.google.com 에서 새 프로젝트를 만듭니다.
 *      (드라이브 폴더와 메일이 만들어질 구글 계정으로 로그인한 상태)
 *   2. 이 파일 내용을 통째로 붙여 넣고 저장합니다.
 *   3. 배포 > 새 배포 > 유형 '웹 앱'
 *      - 설명: PPP 주문 접수
 *      - 다음 사용자로 실행: 나
 *      - 액세스 권한: 모든 사용자
 *   4. 배포 후 나오는 웹 앱 URL(.../exec)을
 *      사이트의 assets/config.js 안 GAS_ENDPOINT 에 붙여 넣습니다.
 *   5. 처음 한 번은 브라우저에서 그 URL을 열어 권한을 승인합니다.
 *      (doGet 이 {"ok":true,...} 를 돌려주면 정상)
 *
 * 주의
 *   - 파일은 이 스크립트를 배포한 구글 계정의 드라이브에 저장됩니다.
 *   - Gmail 첨부 한도(25MB)를 넘으면 메일에 파일을 붙이지 않고
 *     드라이브 폴더 링크만 보냅니다. 파일은 폴더에 그대로 있습니다.
 *   - 주소를 바꾸려면 코드를 고친 뒤 '배포 관리 > 수정 > 새 버전'으로
 *     다시 배포해야 합니다. 주소는 그대로 유지됩니다.
 */

var CONFIG = {
  NOTIFY_EMAIL: 'procyon2@naver.com',   // 주문 알림을 받을 메일
  ROOT_FOLDER: 'PPP 주문 접수',          // 드라이브 최상위 폴더 이름
  MAIL_ATTACH_LIMIT: 20 * 1024 * 1024,  // 이 크기까지는 메일에 파일 첨부
  MAX_TOTAL: 40 * 1024 * 1024           // 받아 주는 첨부 전체 한도
};

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.callback) {
    var obj = p.check
      ? checkOrder(String(p.check))
      : { ok: true, service: 'PPP order', time: new Date().toISOString() };
    return ContentService
      .createTextOutput(String(p.callback).replace(/[^A-Za-z0-9_$]/g, '') + '(' + JSON.stringify(obj) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  if (p.check) return json(checkOrder(String(p.check)));
  return json({ ok: true, service: 'PPP order', time: new Date().toISOString() });
}

/* 접수 확인: 주문번호로 드라이브 폴더가 만들어졌는지 봅니다. */
function checkOrder(orderNo) {
  try {
    var rootIt = DriveApp.getFoldersByName(CONFIG.ROOT_FOLDER);
    if (!rootIt.hasNext()) return { ok: true, found: false, orderNo: orderNo };
    var month = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM');
    var monthIt = rootIt.next().getFoldersByName(month);
    if (!monthIt.hasNext()) return { ok: true, found: false, orderNo: orderNo };
    var it = monthIt.next().getFolders();
    while (it.hasNext()) {
      var f = it.next();
      if (f.getName().indexOf(orderNo) === 0) {
        return { ok: true, found: true, orderNo: orderNo, folderUrl: f.getUrl() };
      }
    }
    return { ok: true, found: false, orderNo: orderNo };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return json({ ok: false, error: 'empty request' });
    }
    var data = JSON.parse(e.postData.contents);
    var orderNo = String(data.orderNo || '').trim();
    if (!orderNo) return json({ ok: false, error: 'no order number' });

    var buyer = data.buyer || {};
    var folder = makeOrderFolder(orderNo, buyer.name);
    var files = saveFiles(folder, data.attachments || []);
    var text = orderText(data, files);

    folder.createFile('주문서.txt', text, MimeType.PLAIN_TEXT);
    folder.createFile('주문서.json', JSON.stringify(data, null, 2), MimeType.PLAIN_TEXT);

    // 메일 발송은 실패해도 접수 자체는 성공으로 처리합니다.
    // (드라이브 폴더와 주문서는 이미 저장된 상태이므로 접수를 되돌리지 않습니다.)
    var mailSent = false, mailError = '';
    try {
      mailSent = sendMail(data, text, files, folder);
    } catch (mailErr) {
      mailError = String(mailErr && mailErr.message ? mailErr.message : mailErr);
    }
    return json({
      ok: true,
      orderNo: orderNo,
      folderUrl: folder.getUrl(),
      files: files.length,
      mail: mailSent,
      mailError: mailError
    });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/* ---------- 폴더 ---------- */
function makeOrderFolder(orderNo, name) {
  var root = getFolder(CONFIG.ROOT_FOLDER);
  var month = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM');
  var mFolder = getFolder(month, root);
  var safeName = String(name || '주문').replace(/[\\\/:*?"<>|]/g, '').slice(0, 20);
  return getFolder(orderNo + ' ' + safeName, mFolder);
}

function getFolder(name, parent) {
  var it = parent
    ? parent.getFoldersByName(name)
    : DriveApp.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent ? parent.createFolder(name) : DriveApp.createFolder(name);
}

/* ---------- 파일 ---------- */
function saveFiles(folder, list) {
  var out = [], total = 0;
  for (var i = 0; i < list.length; i++) {
    var a = list[i] || {};
    if (!a.data) continue;
    if (total + (a.size || 0) > CONFIG.MAX_TOTAL) break;
    var name = String(a.name || ('file-' + (i + 1)));
    name = name.replace(/[\\\/:*?"<>|]/g, '_');
    var blob = Utilities.newBlob(
      Utilities.base64Decode(a.data),
      a.mime || 'application/octet-stream',
      name
    );
    out.push(folder.createFile(blob));
    total += a.size || blob.getBytes().length;
  }
  return out;
}

/* ---------- 주문서 텍스트 ---------- */
function orderText(data, files) {
  var b = data.buyer || {};
  var L = [];
  L.push('[PPP 주문서] ' + data.orderNo);
  L.push('접수 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy.MM.dd HH:mm'));
  L.push('');
  (data.items || []).forEach(function (r) { L.push(r.k + ' ' + r.v); });
  L.push('결제 금액 ' + (data.total == null ? '도안 확인 후 안내' : Number(data.total).toLocaleString('ko-KR') + '원 (VAT 포함)'));
  L.push('결제 방법 ' + (data.pay === 'card' ? '카드, 크몽 결제 문의' : '무통장 입금'));
  L.push('증빙 ' + (data.proof === 'cash' ? '현금영수증 ' + (data.cashno || b.phone)
    : data.proof === 'tax' ? '세금계산서 ' + (data.bizno || '') + ' ' + (data.email || '')
    : '신청 안 함'));
  L.push('');
  L.push('주문자 ' + (b.name || ''));
  L.push('연락처 ' + (b.phone || ''));
  if (b.payer) L.push('입금자명 ' + b.payer);
  L.push('배송지 ' + (b.addr || ''));
  if (b.memo) L.push('요청사항 ' + String(b.memo).replace(/\n/g, ' / '));
  L.push('');
  if (files.length) {
    L.push('도안 파일 ' + files.length + '개');
    files.forEach(function (f) { L.push('- ' + f.getName()); });
  } else {
    L.push('도안 파일 없음 (카카오톡으로 별도 접수)');
  }
  L.push('');
  L.push('개인정보 수집 및 이용 동의 완료');
  if (data.source) L.push('접수 경로 ' + data.source);
  return L.join('\n');
}

/* ---------- 메일 ---------- */
function sendMail(data, text, files, folder) {
  var b = data.buyer || {};
  var rows = (data.items || []).map(function (r) {
    return '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;color:#555">' +
      esc(r.k) + '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:600">' +
      esc(r.v) + '</td></tr>';
  }).join('');

  var total = data.total == null
    ? '도안 확인 후 안내'
    : Number(data.total).toLocaleString('ko-KR') + '원 (VAT 포함)';

  var attachNames = files.map(function (f) { return f.getName(); }).join(', ') || '없음';

  var html =
    '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Malgun Gothic\',sans-serif;max-width:640px;color:#111">' +
    '<p style="font-size:12px;letter-spacing:.18em;color:#999;margin:0 0 6px">PPP ORDER</p>' +
    '<h2 style="font-size:20px;margin:0 0 4px">' + esc(data.orderNo) + '</h2>' +
    '<p style="font-size:13px;color:#666;margin:0 0 18px">' +
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy.MM.dd HH:mm') + ' 접수</p>' +
    '<table style="border-collapse:collapse;width:100%;font-size:13px">' + rows +
      '<tr><td style="padding:10px;font-weight:700">결제 금액</td>' +
      '<td style="padding:10px;text-align:right;font-weight:700;font-size:15px">' + esc(total) + '</td></tr>' +
    '</table>' +
    '<p style="font-size:13px;line-height:1.7;margin:18px 0 0">' +
      '<b>주문자</b> ' + esc(b.name) + '<br>' +
      '<b>연락처</b> ' + esc(b.phone) + '<br>' +
      (b.payer ? '<b>입금자명</b> ' + esc(b.payer) + '<br>' : '') +
      '<b>배송지</b> ' + esc(b.addr) +
      (b.memo ? '<br><b>요청사항</b> ' + esc(String(b.memo).replace(/\n/g, ' / ')) : '') +
      '<br><b>결제</b> ' + (data.pay === 'card' ? '카드, 크몽 문의' : '무통장 입금') +
    '</p>' +
    '<p style="font-size:12px;color:#666;margin:16px 0 6px">도안 파일: ' + esc(attachNames) + '</p>' +
    '<p style="font-size:12px;margin:0 0 4px"><a href="' + folder.getUrl() + '">드라이브 주문 폴더 열기</a></p>' +
    '<pre style="font-size:11.5px;line-height:1.7;background:#f6f6f4;padding:12px;white-space:pre-wrap;border:1px solid #eee">' +
      esc(text) + '</pre>' +
    '</div>';

  var opts = { name: 'PPP 주문 접수', htmlBody: html };
  var totalSize = files.reduce(function (a, f) { return a + f.getSize(); }, 0);
  if (files.length && totalSize <= CONFIG.MAIL_ATTACH_LIMIT) {
    opts.attachments = files;
  }
  GmailApp.sendEmail(
    CONFIG.NOTIFY_EMAIL,
    '[PPP 주문] ' + data.orderNo + ' ' + (b.name || '') + ' ' + total,
    text,
    opts
  );
  return totalSize <= CONFIG.MAIL_ATTACH_LIMIT;
}

/* ---------- 도구 ---------- */
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
