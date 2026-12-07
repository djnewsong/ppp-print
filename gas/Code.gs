/**
 * PPP 주문 접수 웹앱 (Google Apps Script) v6 (2026-12-07 주문 조회 본인 확인 추가)
 * ------------------------------------------------------------
 * v6에서 바뀐 것 (2026-12-07)
 *   1) ?status=주문번호 가 아무나 읽히던 것을 막았습니다. 이제
 *      ?status=주문번호&v=연락처뒤4자리(또는 이메일) 로 주문번호와
 *      연락처가 맞을 때만 상태를 돌려줍니다. 응답에 verified:true 가 붙습니다.
 *   2) 돌려주는 값에서 이름, 연락처, 주소를 뺐습니다. 품목, 금액, 결제,
 *      입금확인, 제작상태, 운송장만 나갑니다.
 *   3) 조회 시도는 장부의 '조회' 시트에 시각, 주문번호, 결과만 남깁니다.
 *
 * v3(2026-11-30)에서 바뀐 것
 *   1) 주문이 들어오면 구글 캘린더에 [PPP 주문] 일정을 만듭니다.
 *      (지금은 드라이브를 직접 열어야 주문을 알 수 있는 상태를 없앱니다.)
 *   2) 주문 장부 스프레드시트에 한 줄씩 쌓습니다. 입금 확인, 제작 상태,
 *      운송장을 같은 표에서 관리하고 주간 보고의 근거로 씁니다.
 *   3) 텔레그램 봇 토큰이 설정돼 있으면 폰으로 즉시 알림을 보냅니다.
 *   4) ?status=주문번호 로 주문 상태를 돌려줍니다. (사이트 주문 조회용)
 *   5) ?selftest=1 로 주문 폴더를 만들지 않고 캘린더, 장부, 텔레그램만
 *      점검할 수 있습니다.
 *
 * 배포 전에 반드시
 *   - 이 파일을 새 버전으로 붙여 넣고 저장한 뒤
 *   - 배포 관리 > 수정 > 새 버전으로 재배포합니다. 주소는 그대로입니다.
 *   - 재배포 때 캘린더, 스프레드시트 권한 승인이 한 번 더 뜹니다.
 *   - 먼저 ?selftest=1 로 점검하고, 그다음 테스트 주문 1건으로 확인합니다.
 *
 * 텔레그램 설정(선택)
 *   프로젝트 설정 > 스크립트 속성에 두 개를 넣습니다.
 *     TG_TOKEN = BotFather가 준 토큰
 *     TG_CHAT  = 본인 chat_id
 *   비워 두면 텔레그램만 건너뛰고 나머지는 그대로 동작합니다.
 */

var CONFIG = {
  NOTIFY_EMAIL: 'printpiecepeople@gmail.com', NOTIFY_CC: 'procyon2@naver.com', // 주문 알림 메일 (이 계정 Gmail이 꺼져 있으면 실패, 접수는 계속)
  ROOT_FOLDER: 'PPP 주문 접수',          // 드라이브 최상위 폴더 이름
  LEDGER_NAME: 'PPP 주문 장부',          // 주문 장부 스프레드시트 이름
  LEDGER_SHEET: '주문',
  HIT_SHEET: '유입',                    // 페이지 방문 카운터 시트
  CALENDAR_ID: '',                      // 비우면 기본 캘린더. 필요하면 procyon2@naver.com 처럼 지정
  MAIL_ATTACH_LIMIT: 20 * 1024 * 1024,  // 이 크기까지는 메일에 파일 첨부
  MAX_TOTAL: 40 * 1024 * 1024           // 받아 주는 첨부 전체 한도
};

var LEDGER_HEAD = [
  '접수시각', '주문번호', '이름', '연락처', '품목', '금액', '결제',
  '증빙', '입금확인', '제작상태', '운송장', '드라이브', '요청사항'
];

function doGet(e) {
  var p = (e && e.parameter) || {};

  if (String(p.selftest) === '1') {
    var t = selftest();
    return reply(p, t);
  }
  if (p.hit) {
    var h = recordHit(String(p.hit), String(p.ref || ''));
    return reply(p, h);
  }
  if (p.status) {
    var s = readStatus(String(p.status), String(p.v || p.phone || p.email || p.token || ''));
    return reply(p, s);
  }
  if (p.callback) {
    var obj = p.check
      ? checkOrder(String(p.check))
      : { ok: true, service: 'PPP order', version: 6, time: new Date().toISOString() };
    return reply(p, obj);
  }
  if (p.check) return json(checkOrder(String(p.check)));
  return json({ ok: true, service: 'PPP order', version: 6, time: new Date().toISOString() });
}

/* JSONP와 일반 JSON을 같은 함수로 돌려줍니다. */
function reply(p, obj) {
  if (p && p.callback) {
    return ContentService
      .createTextOutput(String(p.callback).replace(/[^A-Za-z0-9_$]/g, '') + '(' + JSON.stringify(obj) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json(obj);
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
    var mailSent = false, mailError = '';
    try {
      mailSent = sendMail(data, text, files, folder);
    } catch (mailErr) {
      mailError = String(mailErr && mailErr.message ? mailErr.message : mailErr);
    }

    // 캘린더, 장부, 텔레그램은 각각 따로 실패해도 접수를 막지 않습니다.
    var cal = pushCalendar(data, orderNo, text, folder);
    var ledger = appendLedger(data, folder);
    var tg = pushTelegram(shortNotice(data, orderNo, folder));

    return json({
      ok: true,
      orderNo: orderNo,
      folderUrl: folder.getUrl(),
      files: files.length,
      mail: mailSent,
      mailError: mailError,
      calendar: cal,
      ledger: ledger,
      telegram: tg,
      version: 6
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

/* ---------- 캘린더 알림 ---------- */
function pushCalendar(data, orderNo, text, folder) {
  try {
    var b = data.buyer || {};
    var cal = CONFIG.CALENDAR_ID
      ? (CalendarApp.getCalendarById(CONFIG.CALENDAR_ID) || CalendarApp.getDefaultCalendar())
      : CalendarApp.getDefaultCalendar();
    var start = new Date();
    var end = new Date(start.getTime() + 30 * 60 * 1000);
    var title = '[PPP 주문] ' + orderNo + ' ' + (b.name || '') + ' ' + money(data.total);
    var ev = cal.createEvent(title, start, end, {
      description: text + '\n\n주문 폴더: ' + folder.getUrl()
    });
    // 일정 시작 시각에 폰 알림(캘린더 앱이 알림을 켠 경우)
    try { ev.addPopupReminder(0); } catch (e2) {}
    return { ok: true, eventId: ev.getId() };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

/* ---------- 주문 장부 ---------- */
function ledgerSheet() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('LEDGER_ID');
  var ss = null;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }
  }
  if (!ss) {
    var it = DriveApp.getFilesByName(CONFIG.LEDGER_NAME);
    if (it.hasNext()) ss = SpreadsheetApp.open(it.next());
  }
  if (!ss) {
    ss = SpreadsheetApp.create(CONFIG.LEDGER_NAME);
    ss.getSheets()[0].setName(CONFIG.LEDGER_SHEET);
    ss.getSheets()[0].appendRow(LEDGER_HEAD);
    ss.getSheets()[0].setFrozenRows(1);
  }
  props.setProperty('LEDGER_ID', ss.getId());
  var sh = ss.getSheetByName(CONFIG.LEDGER_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.LEDGER_SHEET);
    sh.appendRow(LEDGER_HEAD);
    sh.setFrozenRows(1);
  }
  if (sh.getLastRow() === 0) sh.appendRow(LEDGER_HEAD);
  return sh;
}

function appendLedger(data, folder) {
  try {
    var sh = ledgerSheet();
    var b = data.buyer || {};
    var items = (data.items || []).map(function (r) { return r.k + ' ' + r.v; }).join(' / ');
    var proof = data.proof === 'cash' ? ('현금영수증 ' + (data.cashno || b.phone || ''))
      : data.proof === 'tax' ? ('세금계산서 ' + (data.bizno || '') + ' ' + (data.email || ''))
      : '신청 안함';
    sh.appendRow([
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
      String(data.orderNo || ''),
      String(b.name || ''),
      String(b.phone || ''),
      items,
      data.total == null ? '' : Number(data.total),
      data.pay === 'card' ? '카드/크몽' : '무통장',
      proof,
      '미확인',
      '접수',
      '',
      folder ? folder.getUrl() : '',
      String(b.memo || '').replace(/\n/g, ' ')
    ]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

/* 주문 조회: 주문번호 + 연락처 뒤 4자리(또는 이메일)가 맞을 때만 상태를 돌려줍니다.
   이름, 연락처, 주소는 돌려주지 않습니다. 주문이 없을 때와 연락처가 틀렸을 때의
   응답을 같게 해서 주문번호가 존재하는지도 알 수 없게 했습니다. */
function readStatus(orderNo, token) {
  var no = String(orderNo || '').toUpperCase().replace(/\s/g, '');
  try {
    var tk = String(token || '').trim();
    if (!no || !tk) return { ok: true, found: false, reason: 'need_input', version: 6 };

    var sh = ledgerSheet();
    var last = sh.getLastRow();
    if (last < 2) return lookupMiss(no);
    var values = sh.getRange(2, 1, last - 1, LEDGER_HEAD.length).getValues();

    var row = null;
    for (var i = values.length - 1; i >= 0; i--) {
      if (String(values[i][1] || '').trim().toUpperCase() === no) { row = values[i]; break; }
    }
    if (!row) return lookupMiss(no);

    var phone = digits(row[3]);
    var tkDigits = digits(tk);
    var mail = (String(row[7] || '').match(/[^\s@]+@[^\s@]+\.[^\s@]+/) || [''])[0].toLowerCase();

    var byPhone = phone.length >= 4 && tkDigits.length >= 4 && phone.slice(-4) === tkDigits.slice(-4);
    var byMail = !!mail && tk.toLowerCase() === mail;
    if (!byPhone && !byMail) return lookupMiss(no);

    logLookup(no, 'ok');
    return {
      ok: true, found: true, verified: true, version: 6, orderNo: no,
      receivedAt: fmtWhen(row[0]),
      items: String(row[4]),
      total: row[5] === '' || row[5] == null ? null : Number(row[5]),
      pay: String(row[6] || ''),
      paid: String(row[8] || ''),
      status: String(row[9] || ''),
      tracking: String(row[10] || ''),
      stage: stageOf(row[9]),
      cancelled: /취소|환불/.test(String(row[9] || ''))
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

/* 주문이 없거나 연락처가 틀렸을 때 같은 응답. */
function lookupMiss(no) {
  logLookup(no, 'miss');
  return { ok: true, found: false, reason: 'no_match', version: 6 };
}

function digits(v) {
  return String(v == null ? '' : v).replace(/\D/g, '');
}

/* 장부의 접수시각 셀은 시트가 날짜로 바꿔 두기도 합니다. 화면에 그대로 쓸 문자열로 맞춥니다. */
function fmtWhen(v) {
  try {
    if (Object.prototype.toString.call(v) === '[object Date]') {
      return Utilities.formatDate(v, 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
    }
  } catch (e) {}
  return String(v == null ? '' : v);
}

/* 제작 상태 글을 4단계로 옮깁니다. 1 접수, 2 확인, 3 제작, 4 출고. */
function stageOf(statusText) {
  var s = String(statusText || '');
  if (/출고|배송|발송|완료|수령/.test(s)) return 4;
  if (/취소|환불/.test(s)) return 0;
  if (/제작|작업|출력|프레스|인쇄|검수|봉제/.test(s)) return 3;
  if (/확인|입금/.test(s)) return 2;
  return 1;
}

/* 조회 시도 기록. 주문번호와 성공 여부만 남기고 연락처는 남기지 않습니다. */
function logLookup(no, result) {
  try {
    var sh = ledgerSheet();
    var ss = sh.getParent();
    var ls = ss.getSheetByName('조회');
    if (!ls) {
      ls = ss.insertSheet('조회');
      ls.appendRow(['시각', '주문번호', '결과']);
      ls.setFrozenRows(1);
    }
    ls.appendRow([
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
      String(no || '').slice(0, 30),
      String(result || '')
    ]);
  } catch (e) {}
}

/* ---------- 텔레그램 알림 ---------- */
function pushTelegram(text) {
  try {
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty('TG_TOKEN');
    var chat = props.getProperty('TG_CHAT');
    if (!token || !chat) return { ok: true, skipped: true };
    UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'post',
      payload: { chat_id: chat, text: String(text).slice(0, 3900), disable_web_page_preview: 'true' },
      muteHttpExceptions: true
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function shortNotice(data, orderNo, folder) {
  var b = data.buyer || {};
  var L = [];
  L.push('[PPP 주문] ' + orderNo);
  L.push((b.name || '') + ' ' + (b.phone || ''));
  (data.items || []).forEach(function (r) { L.push(r.k + ' ' + r.v); });
  L.push('결제 ' + money(data.total) + ' / ' + (data.pay === 'card' ? '카드·크몽' : '무통장'));
  if (b.memo) L.push('요청 ' + String(b.memo).replace(/\n/g, ' ').slice(0, 300));
  if (folder) L.push(folder.getUrl());
  return L.join('\n');
}

/* ---------- 페이지 방문 카운터 (GA4 없이도 시온이 읽게) ---------- */
function recordHit(page, ref) {
  try {
    var sh = hitSheet();
    sh.appendRow([
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
      String(page).slice(0, 40),
      String(ref).slice(0, 40)
    ]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function hitSheet() {
  var sh = ledgerSheet();
  var ss = sh.getParent();
  var hs = ss.getSheetByName(CONFIG.HIT_SHEET);
  if (!hs) {
    hs = ss.insertSheet(CONFIG.HIT_SHEET);
    hs.appendRow(['시각', '페이지', '유입원']);
    hs.setFrozenRows(1);
  }
  return hs;
}

/* ---------- 자체 점검 (주문 폴더를 만들지 않음) ---------- */
function selftest() {
  var out = { ok: true, version: 6 };
  try {
    var cal = CalendarApp.getDefaultCalendar();
    var now = new Date();
    var ev = cal.createEvent('[PPP 점검] 알림 테스트', now, new Date(now.getTime() + 10 * 60 * 1000), {
      description: 'PPP 주문 알림 점검이고 실제 일정이 아닙니다. 지워도 됩니다.'
    });
    out.calendar = { ok: true, eventId: ev.getId() };
    ev.deleteEvent();
    out.calendar.deleted = true;
  } catch (err) {
    out.calendar = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  try {
    var sh = ledgerSheet();
    out.ledger = { ok: true, rows: sh.getLastRow(), sheetUrl: sh.getParent().getUrl() };
  } catch (err2) {
    out.ledger = { ok: false, error: String(err2 && err2.message ? err2.message : err2) };
  }
  out.telegram = pushTelegram('[PPP] 점검 알림입니다. 실제 주문이 아닙니다.');
  out.mail = (function () { try { var o = { name: 'PPP 주문 접수' }; if (CONFIG.NOTIFY_CC) o.cc = CONFIG.NOTIFY_CC; GmailApp.sendEmail(CONFIG.NOTIFY_EMAIL, '[PPP] 메일 점검', 'PPP 주문 접수 메일 점검입니다. 실제 주문이 아닙니다. 이 메일이 보이면 주문 알림이 정상 동작합니다.', o); return { ok: true, to: CONFIG.NOTIFY_EMAIL, cc: CONFIG.NOTIFY_CC || '' }; } catch (e3) { return { ok: false, error: String(e3 && e3.message ? e3.message : e3) }; } })();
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

  var opts = { name: 'PPP 주문 접수', htmlBody: html }; if (CONFIG.NOTIFY_CC) opts.cc = CONFIG.NOTIFY_CC;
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
function money(n) {
  return n == null || n === '' ? '금액 확인' : Number(n).toLocaleString('ko-KR') + '원';
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
