/**
 * PPP 주문 접수 웹앱 (Google Apps Script) v7 (2026-12-18 아버지 주문 화면 추가)
 * ------------------------------------------------------------
 * v7에서 바뀐 것
 *   1) admin.html(아버지 주문 화면)용 조회/상태 변경을 추가했습니다.
 *      POST {action:"adminList", pin:"..."}        -> 최근 주문 목록
 *      POST {action:"adminUpdate", pin:"...", orderNo:"...", status:"생산중", tracking:"..."}
 *      상태값은 접수 / 입금확인 / 생산중 / 출고완료 / 취소 다섯 개입니다.
 *      상태가 바뀌면 알림 메일을 보냅니다.
 *   2) PIN은 코드에 넣지 않습니다. 프로젝트 설정 > 스크립트 속성에
 *      ADMIN_PIN 을 넣어야 admin 조회/변경이 열립니다. 비어 있으면 막힙니다.
 *   3) 장부 컬럼을 설계안(주문번호/접수일시/이름/연락처/상품/수량/금액/
 *      배송비/합계/입금상태/생산상태/도안 폴더 링크/배송지/메모/운송장)으로
 *      맞췄습니다. 기존 장부(접수시각/품목/입금확인/제작상태 등)도 헤더
 *      이름으로 읽고, 없는 컬럼만 뒤에 붙입니다. 기존 행은 건드리지 않습니다.
 *   4) 기존 주문 접수(드라이브 폴더 + 메일 + 캘린더 + 장부 + 텔레그램)와
 *      주문 조회(?status=주문번호&v=연락처뒤4자리)는 그대로입니다.
 *
 * 배포 전에 반드시
 *   - 스크립트 속성에 ADMIN_PIN 을 먼저 넣습니다. (아버지와 송영권만 아는 번호)
 *   - 이 파일을 새 버전으로 붙여 넣고 저장한 뒤
 *   - 배포 관리 > 수정 > 새 버전으로 재배포합니다. 주소는 그대로입니다.
 *   - admin.html 에서 PIN을 넣어 주문 목록이 보이는지, 테스트 주문 1건으로
 *     상태 변경과 알림 메일까지 확인합니다.
 *
 * 스크립트 속성 (프로젝트 설정 > 스크립트 속성)
 *   ADMIN_PIN = 아버지 화면 PIN (필수, 코드/깃에 넣지 않음)
 *   LEDGER_ID = 쓸 장부 스프레드시트 ID (선택. 비우면 이름으로 찾거나 새로 만듦)
 *   TG_TOKEN / TG_CHAT = 텔레그램 알림 (선택)
 */

var CONFIG = {
  NOTIFY_EMAIL: 'printpiecepeople@gmail.com', NOTIFY_CC: 'procyon2@naver.com',
  ROOT_FOLDER: 'PPP 주문 접수',
  LEDGER_NAME: 'PPP 주문 장부',
  LEDGER_SHEET: '주문',
  HIT_SHEET: '유입',
  CALENDAR_ID: '',
  MAIL_ATTACH_LIMIT: 20 * 1024 * 1024,
  MAX_TOTAL: 40 * 1024 * 1024,
  ADMIN_LIMIT: 100
};

var VERSION = 7;

/* 설계안 장부 컬럼 (+ 운송장: 출고완료 때 송장번호를 담을 칸) */
var LEDGER_HEAD = [
  '주문번호', '접수일시', '이름', '연락처', '상품', '수량', '금액', '배송비',
  '합계', '입금상태', '생산상태', '도안 폴더 링크', '배송지', '메모', '운송장'
];

/* 기존 장부 헤더 이름도 같은 뜻으로 읽습니다. */
var HEAD_ALIAS = {
  '접수일시': ['접수일시', '접수시각'],
  '상품': ['상품', '품목'],
  '입금상태': ['입금상태', '입금확인'],
  '생산상태': ['생산상태', '제작상태'],
  '도안 폴더 링크': ['도안 폴더 링크', '드라이브'],
  '메모': ['메모', '요청사항']
};

var ADMIN_STATUSES = ['접수', '입금확인', '생산중', '출고완료', '취소'];

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (String(p.selftest) === '1') return reply(p, selftest());
  if (p.hit) return reply(p, recordHit(String(p.hit), String(p.ref || '')));
  if (p.status) {
    return reply(p, readStatus(String(p.status), String(p.v || p.phone || p.email || p.token || '')));
  }
  if (p.callback) {
    return reply(p, p.check
      ? checkOrder(String(p.check))
      : { ok: true, service: 'PPP order', version: VERSION, time: new Date().toISOString() });
  }
  if (p.check) return json(checkOrder(String(p.check)));
  return json({ ok: true, service: 'PPP order', version: VERSION, time: new Date().toISOString() });
}

function reply(p, obj) {
  if (p && p.callback) {
    return ContentService
      .createTextOutput(String(p.callback).replace(/[^A-Za-z0-9_$]/g, '') + '(' + JSON.stringify(obj) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json(obj);
}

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

    /* 아버지 화면(admin.html) 요청은 주문 접수와 나눕니다. */
    if (data.action === 'adminList') return json(adminList(data.pin));
    if (data.action === 'adminUpdate') return json(adminUpdate(data));

    var orderNo = String(data.orderNo || '').trim();
    if (!orderNo) return json({ ok: false, error: 'no order number' });

    var buyer = data.buyer || {};
    var folder = makeOrderFolder(orderNo, buyer.name);
    var files = saveFiles(folder, data.attachments || []);
    var text = orderText(data, files);

    folder.createFile('주문서.txt', text, MimeType.PLAIN_TEXT);
    folder.createFile('주문서.json', JSON.stringify(data, null, 2), MimeType.PLAIN_TEXT);

    var mailSent = false, mailError = '';
    try {
      mailSent = sendMail(data, text, files, folder);
    } catch (mailErr) {
      mailError = String(mailErr && mailErr.message ? mailErr.message : mailErr);
    }

    var cal = pushCalendar(data, orderNo, text, folder);
    var ledger = appendLedger(data, folder);
    var tg = pushTelegram(shortNotice(data, orderNo, folder));

    return json({
      ok: true, orderNo: orderNo, folderUrl: folder.getUrl(), files: files.length,
      mail: mailSent, mailError: mailError, calendar: cal, ledger: ledger,
      telegram: tg, version: VERSION
    });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/* ---------- 아버지 화면 (admin) ---------- */

/* PIN 검사. ADMIN_PIN 속성이 비어 있으면 무조건 막습니다. */
function checkPin(pin) {
  var saved = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  if (!saved) return { ok: false, error: 'pin_not_set' };
  var given = String(pin == null ? '' : pin);
  var diff = given.length ^ String(saved).length;
  var n = Math.max(given.length, String(saved).length);
  for (var i = 0; i < n; i++) {
    diff |= (given.charCodeAt(i) || 0) ^ (String(saved).charCodeAt(i) || 0);
  }
  return diff === 0 ? { ok: true } : { ok: false, error: 'bad_pin' };
}

function adminList(pin) {
  var gate = checkPin(pin);
  if (!gate.ok) { logAdmin('list', '', gate.error); return gate; }
  try {
    var orders = readOrders(CONFIG.ADMIN_LIMIT);
    logAdmin('list', '', 'ok');
    return { ok: true, version: VERSION, orders: orders };
  } catch (err) {
    return { ok: false, error: 'list_failed', message: String(err && err.message ? err.message : err) };
  }
}

function adminUpdate(data) {
  var gate = checkPin(data.pin);
  if (!gate.ok) { logAdmin('update', String(data.orderNo || ''), gate.error); return gate; }

  var orderNo = String(data.orderNo || '').trim();
  var status = String(data.status || '').trim();
  if (!orderNo || ADMIN_STATUSES.indexOf(status) < 0) {
    return { ok: false, error: 'bad_request', message: '주문번호나 상태가 맞지 않습니다.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = ledgerSheet();
    var map = headerMap(sh);
    var last = sh.getLastRow();
    if (last < 2) return { ok: false, error: 'not_found', message: '주문을 찾지 못했습니다.' };
    var width = Math.max(sh.getLastColumn(), LEDGER_HEAD.length);
    var values = sh.getRange(2, 1, last - 1, width).getValues();
    var rowIdx = -1;
    for (var i = values.length - 1; i >= 0; i--) {
      if (String(cell(values[i], map, '주문번호') || '').trim() === orderNo) { rowIdx = i; break; }
    }
    if (rowIdx < 0) return { ok: false, error: 'not_found', message: '주문을 찾지 못했습니다.' };

    var sheetRow = rowIdx + 2;
    setCell(sh, sheetRow, map, '생산상태', status);
    if (status === '입금확인' || status === '생산중' || status === '출고완료') {
      setCell(sh, sheetRow, map, '입금상태', '확인');
    } else if (status === '접수') {
      setCell(sh, sheetRow, map, '입금상태', '미확인');
    }
    if (data.tracking != null) {
      setCell(sh, sheetRow, map, '운송장', String(data.tracking).slice(0, 60));
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  logAdmin('update', orderNo, status);
  try { notifyStatusChange(orderNo, status, data.tracking); } catch (e) {}
  return { ok: true, version: VERSION, orders: readOrders(CONFIG.ADMIN_LIMIT) };
}

function notifyStatusChange(orderNo, status, tracking) {
  var opts = { name: 'PPP 주문 접수' };
  if (CONFIG.NOTIFY_CC) opts.cc = CONFIG.NOTIFY_CC;
  var body = '[PPP 주문 상태] ' + orderNo + ' -> ' + status +
    (tracking ? '\n송장번호 ' + tracking : '') +
    '\n' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
  GmailApp.sendEmail(CONFIG.NOTIFY_EMAIL, '[PPP 주문 상태] ' + orderNo + ' ' + status, body, opts);
}

/* 관리자 조회/변경 기록. PIN 값은 남기지 않습니다. */
function logAdmin(action, orderNo, result) {
  try {
    var ss = ledgerSheet().getParent();
    var ls = ss.getSheetByName('관리자');
    if (!ls) {
      ls = ss.insertSheet('관리자');
      ls.appendRow(['시각', '동작', '주문번호', '결과']);
      ls.setFrozenRows(1);
    }
    ls.appendRow([
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
      String(action || ''), String(orderNo || '').slice(0, 30), String(result || '')
    ]);
  } catch (e) {}
}

/* ---------- 폴더 / 파일 ---------- */
function makeOrderFolder(orderNo, name) {
  var root = getFolder(CONFIG.ROOT_FOLDER);
  var month = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM');
  var mFolder = getFolder(month, root);
  var safeName = String(name || '주문').replace(/[\\\/:*?"<>|]/g, '').slice(0, 20);
  return getFolder(orderNo + ' ' + safeName, mFolder);
}

function getFolder(name, parent) {
  var it = parent ? parent.getFoldersByName(name) : DriveApp.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent ? parent.createFolder(name) : DriveApp.createFolder(name);
}

function saveFiles(folder, list) {
  var out = [], total = 0;
  for (var i = 0; i < list.length; i++) {
    var a = list[i] || {};
    if (!a.data) continue;
    if (total + (a.size || 0) > CONFIG.MAX_TOTAL) break;
    var name = String(a.name || ('file-' + (i + 1))).replace(/[\\\/:*?"<>|]/g, '_');
    var blob = Utilities.newBlob(
      Utilities.base64Decode(a.data), a.mime || 'application/octet-stream', name);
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
    var ev = cal.createEvent(
      '[PPP 주문] ' + orderNo + ' ' + (b.name || '') + ' ' + money(data.total),
      start, new Date(start.getTime() + 30 * 60 * 1000),
      { description: text + '\n\n주문 폴더: ' + folder.getUrl() });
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
  }
  props.setProperty('LEDGER_ID', ss.getId());
  var sh = ss.getSheetByName(CONFIG.LEDGER_SHEET);
  if (!sh) sh = ss.insertSheet(CONFIG.LEDGER_SHEET);
  ensureLedgerHead(sh);
  return sh;
}

/* 헤더가 없으면 설계안 컬럼을 넣고, 기존 장부면 없는 컬럼만 뒤에 붙입니다. */
function ensureLedgerHead(sh) {
  if (sh.getLastRow() === 0) {
    sh.appendRow(LEDGER_HEAD);
    sh.setFrozenRows(1);
    return;
  }
  var width = Math.max(sh.getLastColumn(), 1);
  var head = sh.getRange(1, 1, 1, width).getValues()[0].map(function (v) {
    return String(v || '').trim();
  });
  var missing = [];
  LEDGER_HEAD.forEach(function (name) {
    var names = HEAD_ALIAS[name] || [name];
    var found = names.some(function (n) { return head.indexOf(n) >= 0; });
    if (!found) missing.push(name);
  });
  if (missing.length) {
    sh.getRange(1, width + 1, 1, missing.length).setValues([missing]);
  }
  sh.setFrozenRows(1);
}

/* 설계안 컬럼 이름 -> 실제 열 번호(0부터). 기존 헤더 이름도 알아봅니다. */
function headerMap(sh) {
  var width = Math.max(sh.getLastColumn(), LEDGER_HEAD.length);
  var head = sh.getRange(1, 1, 1, width).getValues()[0].map(function (v) {
    return String(v || '').trim();
  });
  var map = {};
  LEDGER_HEAD.forEach(function (name) {
    var names = HEAD_ALIAS[name] || [name];
    for (var i = 0; i < names.length; i++) {
      var idx = head.indexOf(names[i]);
      if (idx >= 0) { map[name] = idx; return; }
    }
    map[name] = -1;
  });
  /* 기존 장부에만 있는 컬럼 */
  ['결제', '증빙'].forEach(function (name) { map[name] = head.indexOf(name); });
  map._width = width;
  return map;
}

function cell(row, map, name) {
  var idx = map[name];
  return idx == null || idx < 0 ? '' : row[idx];
}

function setCell(sh, sheetRow, map, name, value) {
  var idx = map[name];
  if (idx == null || idx < 0) return;
  sh.getRange(sheetRow, idx + 1).setValue(value);
}

function appendLedger(data, folder) {
  try {
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var sh = ledgerSheet();
      var map = headerMap(sh);
      var b = data.buyer || {};
      var rows = data.items || [];
      var shipping = 0;
      var itemRows = rows.filter(function (r) {
        if (String(r.k || '').trim() === '배송비') {
          shipping = Number(String(r.v || '').replace(/[^0-9]/g, '')) || 0;
          return false;
        }
        return true;
      });
      var items = itemRows.map(function (r) { return r.k + ' ' + r.v; }).join(' / ');
      var total = data.total == null ? '' : Number(data.total);
      var amount = total === '' ? '' : total - shipping;
      var qty = '';
      if (data.lineItems && data.lineItems.length) {
        qty = data.lineItems.map(function (li) {
          return (li.sku || '') + (li.qty ? ' ' + li.qty : '');
        }).join(' / ');
      }
      var proof = data.proof === 'cash' ? ('현금영수증 ' + (data.cashno || b.phone || ''))
        : data.proof === 'tax' ? ('세금계산서 ' + (data.bizno || '') + ' ' + (data.email || ''))
        : '신청 안함';
      var memo = String(b.memo || '').replace(/\n/g, ' ');
      if (data.pay === 'card') memo = (memo ? memo + ' / ' : '') + '카드·크몽 결제 문의';
      if (proof !== '신청 안함') memo = (memo ? memo + ' / ' : '') + proof;

      var values = {
        '주문번호': String(data.orderNo || ''),
        '접수일시': Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
        '이름': String(b.name || ''),
        '연락처': String(b.phone || ''),
        '상품': items,
        '수량': qty,
        '금액': amount,
        '배송비': shipping || '',
        '합계': total,
        '입금상태': '미확인',
        '생산상태': '접수',
        '도안 폴더 링크': folder ? folder.getUrl() : '',
        '배송지': String(b.addr || ''),
        '메모': memo,
        '운송장': '',
        '결제': data.pay === 'card' ? '카드/크몽' : '무통장',
        '증빙': proof
      };
      var row = [];
      for (var i = 0; i < map._width; i++) row.push('');
      Object.keys(values).forEach(function (name) {
        var idx = map[name];
        if (idx != null && idx >= 0) row[idx] = values[name];
      });
      sh.appendRow(row);
      return { ok: true };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

/* 장부 행을 아버지 화면용 주문 객체로 바꿉니다. */
function rowToOrder(row, map) {
  var paid = String(cell(row, map, '입금상태') || '');
  var status = normalizeStatus(String(cell(row, map, '생산상태') || ''), paid);
  var total = cell(row, map, '합계');
  if (total === '' || total == null) total = cell(row, map, '금액');
  return {
    orderNo: String(cell(row, map, '주문번호') || ''),
    receivedAt: String(cell(row, map, '접수일시') || ''),
    name: String(cell(row, map, '이름') || ''),
    phone: String(cell(row, map, '연락처') || ''),
    item: String(cell(row, map, '상품') || ''),
    quantity: String(cell(row, map, '수량') || ''),
    amount: numOrNull(cell(row, map, '금액')),
    shipping: numOrNull(cell(row, map, '배송비')),
    total: numOrNull(total),
    paid: paid,
    status: status,
    driveUrl: String(cell(row, map, '도안 폴더 링크') || ''),
    address: String(cell(row, map, '배송지') || ''),
    memo: String(cell(row, map, '메모') || ''),
    tracking: String(cell(row, map, '운송장') || '')
  };
}

function numOrNull(v) {
  if (v === '' || v == null) return null;
  var n = Number(v);
  return isNaN(n) ? null : n;
}

/* 기존 제작상태 글도 다섯 상태값으로 옮깁니다. */
function normalizeStatus(statusText, paidText) {
  var s = String(statusText || '');
  if (/취소|환불/.test(s)) return '취소';
  if (/출고완료|출고|배송|발송|완료|수령/.test(s)) return '출고완료';
  if (/생산중|제작|작업|출력|프레스|인쇄|검수|봉제/.test(s)) return '생산중';
  if (/입금확인|입금/.test(s)) return '입금확인';
  if (/확인|완료/.test(String(paidText || '')) && !/미확인/.test(String(paidText || ''))) return '입금확인';
  return '접수';
}

function readOrders(limit) {
  var sh = ledgerSheet();
  var map = headerMap(sh);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, map._width).getValues();
  var orders = [];
  for (var i = values.length - 1; i >= 0 && orders.length < limit; i--) {
    if (!String(cell(values[i], map, '주문번호') || '').trim()) continue;
    orders.push(rowToOrder(values[i], map));
  }
  return orders;
}

/* 주문 조회: 주문번호 + 연락처 뒤 4자리(또는 이메일)가 맞을 때만 상태를 돌려줍니다. */
function readStatus(orderNo, token) {
  var no = String(orderNo || '').toUpperCase().replace(/\s/g, '');
  try {
    var tk = String(token || '').trim();
    if (!no || !tk) return { ok: true, found: false, reason: 'need_input', version: VERSION };

    var sh = ledgerSheet();
    var map = headerMap(sh);
    var last = sh.getLastRow();
    if (last < 2) return lookupMiss(no);
    var values = sh.getRange(2, 1, last - 1, map._width).getValues();

    var row = null;
    for (var i = values.length - 1; i >= 0; i--) {
      if (String(cell(values[i], map, '주문번호') || '').trim().toUpperCase() === no) {
        row = values[i]; break;
      }
    }
    if (!row) return lookupMiss(no);

    var phone = digits(cell(row, map, '연락처'));
    var tkDigits = digits(tk);
    var proofText = String(cell(row, map, '증빙') || '') + ' ' + String(cell(row, map, '메모') || '');
    var mail = (proofText.match(/[^\s@]+@[^\s@]+\.[^\s@]+/) || [''])[0].toLowerCase();
    var byPhone = phone.length >= 4 && tkDigits.length >= 4 && phone.slice(-4) === tkDigits.slice(-4);
    var byMail = !!mail && tk.toLowerCase() === mail;
    if (!byPhone && !byMail) return lookupMiss(no);

    var order = rowToOrder(row, map);
    logLookup(no, 'ok');
    return {
      ok: true, found: true, verified: true, version: VERSION, orderNo: no,
      receivedAt: order.receivedAt,
      items: order.item,
      total: order.total,
      pay: String(cell(row, map, '결제') || ''),
      paid: order.paid,
      status: order.status,
      tracking: order.tracking,
      stage: stageOf(order.status),
      cancelled: order.status === '취소'
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function lookupMiss(no) {
  logLookup(no, 'miss');
  return { ok: true, found: false, reason: 'no_match', version: VERSION };
}

function digits(v) {
  return String(v == null ? '' : v).replace(/\D/g, '');
}

function stageOf(status) {
  if (status === '출고완료') return 4;
  if (status === '취소') return 0;
  if (status === '생산중') return 3;
  if (status === '입금확인') return 2;
  return 1;
}

function logLookup(no, result) {
  try {
    var ss = ledgerSheet().getParent();
    var ls = ss.getSheetByName('조회');
    if (!ls) {
      ls = ss.insertSheet('조회');
      ls.appendRow(['시각', '주문번호', '결과']);
      ls.setFrozenRows(1);
    }
    ls.appendRow([
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
      String(no || '').slice(0, 30), String(result || '')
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
  var L = ['[PPP 주문] ' + orderNo, (b.name || '') + ' ' + (b.phone || '')];
  (data.items || []).forEach(function (r) { L.push(r.k + ' ' + r.v); });
  L.push('결제 ' + money(data.total) + ' / ' + (data.pay === 'card' ? '카드·크몽' : '무통장'));
  if (b.memo) L.push('요청 ' + String(b.memo).replace(/\n/g, ' ').slice(0, 300));
  if (folder) L.push(folder.getUrl());
  return L.join('\n');
}

/* ---------- 페이지 방문 카운터 ---------- */
function recordHit(page, ref) {
  try {
    hitSheet().appendRow([
      Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
      String(page).slice(0, 40), String(ref).slice(0, 40)
    ]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function hitSheet() {
  var ss = ledgerSheet().getParent();
  var hs = ss.getSheetByName(CONFIG.HIT_SHEET);
  if (!hs) {
    hs = ss.insertSheet(CONFIG.HIT_SHEET);
    hs.appendRow(['시각', '페이지', '유입원']);
    hs.setFrozenRows(1);
  }
  return hs;
}

/* ---------- 자체 점검 ---------- */
function selftest() {
  var out = { ok: true, version: VERSION };
  try {
    var cal = CalendarApp.getDefaultCalendar();
    var now = new Date();
    var ev = cal.createEvent('[PPP 점검] 알림 테스트', now,
      new Date(now.getTime() + 10 * 60 * 1000),
      { description: 'PPP 주문 알림 점검이고 실제 일정이 아닙니다. 지워도 됩니다.' });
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
  out.adminPinSet = !!PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  out.telegram = pushTelegram('[PPP] 점검 알림입니다. 실제 주문이 아닙니다.');
  out.mail = (function () {
    try {
      var o = { name: 'PPP 주문 접수' };
      if (CONFIG.NOTIFY_CC) o.cc = CONFIG.NOTIFY_CC;
      GmailApp.sendEmail(CONFIG.NOTIFY_EMAIL, '[PPP] 메일 점검',
        'PPP 주문 접수 메일 점검입니다. 실제 주문이 아닙니다.', o);
      return { ok: true, to: CONFIG.NOTIFY_EMAIL, cc: CONFIG.NOTIFY_CC || '' };
    } catch (e3) {
      return { ok: false, error: String(e3 && e3.message ? e3.message : e3) };
    }
  })();
  return out;
}

/* ---------- 주문서 텍스트 / 메일 ---------- */
function orderText(data, files) {
  var b = data.buyer || {};
  var L = [];
  L.push('[PPP 주문서] ' + data.orderNo);
  L.push('접수 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy.MM.dd HH:mm'));
  L.push('');
  (data.items || []).forEach(function (r) { L.push(r.k + ' ' + r.v); });
  L.push('결제 금액 ' + (data.total == null ? '도안 확인 후 안내'
    : Number(data.total).toLocaleString('ko-KR') + '원 (VAT 포함)'));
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

function sendMail(data, text, files, folder) {
  var b = data.buyer || {};
  var rows = (data.items || []).map(function (r) {
    return '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;color:#555">' +
      esc(r.k) + '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:600">' +
      esc(r.v) + '</td></tr>';
  }).join('');
  var total = data.total == null ? '도안 확인 후 안내'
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
      '<b>주문자</b> ' + esc(b.name) + '<br><b>연락처</b> ' + esc(b.phone) + '<br>' +
      (b.payer ? '<b>입금자명</b> ' + esc(b.payer) + '<br>' : '') +
      '<b>배송지</b> ' + esc(b.addr) +
      (b.memo ? '<br><b>요청사항</b> ' + esc(String(b.memo).replace(/\n/g, ' / ')) : '') +
      '<br><b>결제</b> ' + (data.pay === 'card' ? '카드, 크몽 문의' : '무통장 입금') +
    '</p>' +
    '<p style="font-size:12px;color:#666;margin:16px 0 6px">도안 파일: ' + esc(attachNames) + '</p>' +
    '<p style="font-size:12px;margin:0 0 4px"><a href="' + folder.getUrl() + '">드라이브 주문 폴더 열기</a></p>' +
    '<pre style="font-size:11.5px;line-height:1.7;background:#f6f6f4;padding:12px;white-space:pre-wrap;border:1px solid #eee">' +
      esc(text) + '</pre></div>';
  var opts = { name: 'PPP 주문 접수', htmlBody: html };
  if (CONFIG.NOTIFY_CC) opts.cc = CONFIG.NOTIFY_CC;
  var totalSize = files.reduce(function (a, f) { return a + f.getSize(); }, 0);
  if (files.length && totalSize <= CONFIG.MAIL_ATTACH_LIMIT) opts.attachments = files;
  GmailApp.sendEmail(CONFIG.NOTIFY_EMAIL,
    '[PPP 주문] ' + data.orderNo + ' ' + (b.name || '') + ' ' + total, text, opts);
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
