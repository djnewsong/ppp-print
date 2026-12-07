/* ============================================================
   PPP 주문서, 상담 레이어
   index.html 과 builder.html 이 함께 씁니다.
   - 도안 파일 첨부 (드래그 앤 드롭, 미리보기, 용량 표시)
   - GAS_ENDPOINT 가 설정되어 있으면 주문 JSON + 파일을 전송
   - 설정이 없거나 전송이 막히면 주문번호 발급 + 복사 + 카톡/메일 fallback
   ============================================================ */
(function(){
  "use strict";
  if (window.PPPOrder) return;

  var CFG = window.PPP_CONFIG || {};
  var GAS_ENDPOINT = String(CFG.GAS_ENDPOINT || "").trim();
  var P = window.PPPprice || null;

  var KAKAO = "https://pf.kakao.com/_HxhwvX/chat";
  var FORM  = "https://naver.me/FORU0hO2";
  var TEL   = "tel:01040319191";
  var MAIL  = "procyon2@naver.com";
  var STORE = "ppp.buyer.v1";

  var MAX_FILES = 5;
  var MAX_FILE  = 30 * 1024 * 1024;
  var MAX_TOTAL = 32 * 1024 * 1024;
  var EXT_OK = /\.(png|jpe?g|webp|pdf|ai|zip)$/i;

  var won = function(n){ return (Math.round(n)||0).toLocaleString("ko-KR") + "원"; };
  var num = function(t){ var d = String(t||"").replace(/[^\d]/g, ""); return d ? parseInt(d,10) : NaN; };
  var esc = function(s){ return String(s==null?"":s).replace(/[&<>"']/g, function(c){
    return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]; }); };
  var txt = function(sel){ var el = document.querySelector(sel); return el ? el.textContent.trim() : ""; };
  var size = function(b){
    if (b >= 1048576) return (b/1048576).toFixed(1) + "MB";
    if (b >= 1024) return Math.round(b/1024) + "KB";
    return b + "B";
  };
  var ext = function(name){
    var m = String(name||"").match(/\.([a-z0-9]+)$/i);
    return m ? m[1].toUpperCase() : "FILE";
  };

  /* ---------- 주문번호 ---------- */
  function orderNo(){
    var d = new Date();
    var p = function(n){ return n<10 ? "0"+n : ""+n; };
    var r;
    if (window.crypto && window.crypto.getRandomValues){
      var a = new Uint32Array(1); window.crypto.getRandomValues(a); r = a[0] % 10000;
    } else { r = Math.floor(Math.random()*10000); }
    var rs = String(r); while (rs.length < 4) rs = "0" + rs;
    return "PPP-" + String(d.getFullYear()).slice(2) + p(d.getMonth()+1) + p(d.getDate()) + "-" + rs;
  }
  function dateLine(){
    var d = new Date(), p = function(n){ return n<10?"0"+n:""+n; };
    return d.getFullYear() + "." + p(d.getMonth()+1) + "." + p(d.getDate());
  }

  /* ---------- 클립보드 ---------- */
  function copyText(t){
    try{
      var ta = document.createElement("textarea");
      ta.value = t;
      ta.style.position = "fixed"; ta.style.left = "-9999px"; ta.style.top = "0";
      document.body.appendChild(ta);
      ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) return true;
    }catch(e){}
    try{ if (navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(t); return true; } }catch(e){}
    return false;
  }

  /* ============================================================
     플로팅 상담 바
     ============================================================ */
  var fab = document.createElement("div");
  fab.className = "ppFab";
  fab.innerHTML =
    '<div class="ppFab-menu" id="ppFabMenu">' +
      '<a class="pp-kakao" href="' + KAKAO + '" target="_blank" rel="noopener">' +
        '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.9 3 3 6.2 3 10.1c0 2.5 1.6 4.7 4.1 6l-.8 3c-.1.4.3.7.7.5l3.5-2.3c.5.1 1 .1 1.5.1 5.1 0 9-3.2 9-7.1S17.1 3 12 3Z"/></svg>' +
        '<i>카톡 상담</i></a>' +
      '<a class="pp-ghost" href="' + FORM + '" target="_blank" rel="noopener">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5M8 13h8M8 17h5"/></svg>' +
        '<i>도안, 견적 폼</i></a>' +
      '<a class="pp-ghost" href="' + TEL + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6.6 3.5 9 8l-1.9 1.6a12.4 12.4 0 0 0 6.3 6.3L15 14l4.5 2.4-.6 3.1a1.6 1.6 0 0 1-1.8 1.3A16.6 16.6 0 0 1 3.2 6a1.6 1.6 0 0 1 1.3-1.8Z"/></svg>' +
        '<i>전화 010-4031-9191</i></a>' +
    '</div>' +
    '<button type="button" class="ppFab-btn" id="ppFabBtn" aria-expanded="false" aria-controls="ppFabMenu">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12a8 8 0 0 1-8 8H8l-5 2 1.6-4.2A8 8 0 1 1 21 12Z"/></svg> 상담</button>';
  document.body.appendChild(fab);

  if (document.querySelector(".dock") || document.querySelector(".bottombar")) fab.classList.add("ppFab-hide-m");

  var fabBtn = fab.querySelector("#ppFabBtn");
  fabBtn.addEventListener("click", function(){
    var on = fab.classList.toggle("open");
    fabBtn.setAttribute("aria-expanded", on ? "true" : "false");
  });

  function placeFab(){
    var bar = document.querySelector(".bottombar") || document.querySelector(".dock");
    var h = 0;
    if (bar){
      var cs = getComputedStyle(bar);
      if (cs.display !== "none") h = bar.getBoundingClientRect().height;
    }
    var base = h > 0 ? h + 14 : 18;
    document.documentElement.style.setProperty("--ppp-fab-offset", Math.round(base) + "px");
  }
  placeFab();
  window.addEventListener("resize", placeFab);
  setTimeout(placeFab, 400);

  /* ============================================================
     주문 모달
     ============================================================ */
  var modal = document.createElement("div");
  modal.className = "ppModal";
  modal.innerHTML =
  '<div class="ppModal-bg" data-close></div>' +
  '<div class="ppModal-box" role="dialog" aria-modal="true" aria-labelledby="ppModalTitle">' +
    '<div class="ppM-head">' +
      '<div>' +
        '<span class="ppM-eyebrow">Order</span>' +
        '<h2 id="ppModalTitle">주문서 작성</h2>' +
        '<p>도안과 배송지만 있으면 됩니다. 접수 뒤 입금 계좌와 작업 일정을 카카오톡으로 바로 안내드립니다.</p>' +
      '</div>' +
      '<button type="button" class="ppM-x" data-close aria-label="닫기">✕</button>' +
    '</div>' +
    '<div class="ppM-scroll" id="ppMScroll">' +
      '<div id="ppMView">' +
        '<div class="ppM-receipt" id="ppMReceipt"></div>' +
        '<form id="ppMForm" novalidate autocomplete="on">' +
          '<div class="ppM-sec" id="ppMLineSec">' +
            '<div class="ppM-sec-h"><b>상품과 수량</b><i></i><em id="ppLLineNote"></em></div>' +
            '<div class="ppChips" id="ppMLineKind">' +
              '<label class="ppChip on"><input type="radio" name="lkind" value="film" checked><b>DTF 필름</b></label>' +
              '<label class="ppChip"><input type="radio" name="lkind" value="press"><b>프레스 임가공</b></label>' +
              '<label class="ppChip"><input type="radio" name="lkind" value="tee"><b>완성티</b></label>' +
            '</div>' +
            '<div class="ppLine" id="ppMLineFilm">' +
              '<span class="ppLine-l">길이</span>' +
              '<div class="ppStep">' +
                '<button type="button" data-lstep="-1" aria-label="길이 줄이기">−</button>' +
                '<input id="ppLm" type="number" min="1" max="100" value="1" inputmode="numeric" aria-label="필름 길이">' +
                '<button type="button" data-lstep="1" aria-label="길이 늘리기">+</button><em>m</em>' +
              '</div>' +
              '<span class="ppLine-p" id="ppLmPrice"></span>' +
            '</div>' +
            '<div class="ppLine" id="ppMLinePress" hidden>' +
              '<div class="ppChips" id="ppMPressLoc" style="flex-basis:100%">' +
                '<label class="ppChip"><input type="radio" name="ploc" value="chest"><b>왼가슴, 소매</b></label>' +
                '<label class="ppChip on"><input type="radio" name="ploc" value="a4" checked><b>앞판 A4</b></label>' +
                '<label class="ppChip"><input type="radio" name="ploc" value="a3"><b>등판 A3</b></label>' +
              '</div>' +
              '<span class="ppLine-l">수량</span>' +
              '<div class="ppStep">' +
                '<button type="button" data-pstep="-1" aria-label="수량 줄이기">−</button>' +
                '<input id="ppLp" type="number" min="5" max="500" value="10" inputmode="numeric" aria-label="프레스 수량">' +
                '<button type="button" data-pstep="1" aria-label="수량 늘리기">+</button><em>장</em>' +
              '</div>' +
              '<span class="ppLine-p" id="ppLpPrice"></span>' +
            '</div>' +
            '<div class="ppLine" id="ppMLineTee" hidden>' +
              '<span class="ppLine-l">수량</span>' +
              '<div class="ppStep">' +
                '<button type="button" data-tstep="-1" aria-label="수량 줄이기">−</button>' +
                '<input id="ppLt" type="number" min="10" max="2000" value="20" inputmode="numeric" aria-label="완성티 수량">' +
                '<button type="button" data-tstep="1" aria-label="수량 늘리기">+</button><em>장</em>' +
              '</div>' +
              '<label class="ppSw"><input type="checkbox" id="ppLback"> 뒤판 추가</label>' +
              '<span class="ppLine-p" id="ppLtPrice"></span>' +
            '</div>' +
            '<p class="ppM-hint" id="ppLhint">배송비 5,000원을 더한 금액입니다. 1m 안에 도안을 여러 개 넣어도 값은 같습니다.</p>' +
          '</div>' +
          '<div class="ppM-sec">' +
            '<div class="ppM-sec-h"><b>도안 파일</b><i></i><em id="ppFileCount">선택 사항</em></div>' +
            '<label class="ppDrop" id="ppDrop">' +
              '<input type="file" id="ppFile" name="files" multiple accept=".png,.jpg,.jpeg,.webp,.pdf,.ai,.zip">' +
              '<span class="ppDrop-ico" aria-hidden="true">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/></svg>' +
              '</span>' +
              '<b>도안을 끌어다 놓거나 눌러서 고르세요</b>' +
              '<span>PNG, JPG, PDF, AI, ZIP · 파일당 30MB · 최대 5개</span>' +
            '</label>' +
            '<ul class="ppFiles" id="ppFiles"></ul>' +
            '<p class="ppFileNote" id="ppFileNote" hidden></p>' +
          '</div>' +
          '<div class="ppM-sec">' +
            '<div class="ppM-sec-h"><b>주문자</b><i></i></div>' +
            '<div class="ppM-grid">' +
              '<label class="ppF" id="f-name"><span>이름 <em>*</em></span><input type="text" name="name" placeholder="주문자 성함" autocomplete="name"><span class="err">이름을 적어 주세요</span></label>' +
              '<label class="ppF" id="f-phone"><span>연락처 <em>*</em></span><input type="tel" name="phone" placeholder="010-0000-0000" autocomplete="tel"><span class="err">연락처를 확인해 주세요</span></label>' +
              '<label class="ppF full"><span>입금자명</span><input type="text" name="payer" placeholder="주문자 이름과 다를 때만 적어 주세요"><span class="err"></span></label>' +
              '<label class="ppF full" id="f-addr"><span>배송지 <em>*</em></span><input type="text" name="addr" placeholder="도로명 주소와 상세 주소" autocomplete="street-address"><span class="err">배송지를 적어 주세요</span></label>' +
              '<label class="ppF full"><span>요청사항</span><textarea name="memo" placeholder="받는 분이 다르면 여기에 적어 주세요. 원단, 수량, 납기 요청도 함께 적어 주시면 좋습니다."></textarea></label>' +
            '</div>' +
          '</div>' +
          '<div class="ppM-sec">' +
            '<div class="ppM-sec-h"><b>증빙</b><i></i></div>' +
            '<div class="ppChips" id="ppMProof">' +
              '<label class="ppChip on"><input type="radio" name="proof" value="none" checked><b>신청 안 함</b></label>' +
              '<label class="ppChip"><input type="radio" name="proof" value="cash"><b>현금영수증</b></label>' +
              '<label class="ppChip"><input type="radio" name="proof" value="tax"><b>세금계산서</b></label>' +
            '</div>' +
            '<div class="ppM-extra" id="ppExtraCash">' +
              '<label class="ppF"><span>현금영수증 번호</span><input type="tel" name="cashno" placeholder="휴대폰 번호"><span class="err"></span></label>' +
            '</div>' +
            '<div class="ppM-extra" id="ppExtraTax">' +
              '<div class="ppM-grid">' +
                '<label class="ppF"><span>사업자등록번호</span><input type="text" name="bizno" placeholder="000-00-00000" inputmode="numeric"></label>' +
                '<label class="ppF"><span>이메일</span><input type="email" name="email" placeholder="세금계산서 받을 메일"></label>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ppM-sec">' +
            '<div class="ppM-sec-h"><b>결제 방법</b><i></i></div>' +
            '<div class="ppChips" id="ppMPay">' +
              '<label class="ppChip on"><input type="radio" name="pay" value="bank" checked><b>무통장 입금</b><em>바로 접수</em></label>' +
              '<label class="ppChip"><input type="radio" name="pay" value="card"><b>카드, 크몽</b><em>상담에서 연결</em></label>' +
            '</div>' +
            '<p class="ppM-hint" id="ppPayHint"><b>무통장 입금</b>으로 접수합니다. 주문서를 보내 주시면 입금 계좌를 카카오톡으로 바로 안내드리고, 입금이 확인되면 출력에 들어갑니다.</p>' +
          '</div>' +
        '<div class="ppM-sec">' +
          '<div class="ppM-sec-h"><b>개인정보</b><i></i></div>' +
          '<label class="ppConsent" id="f-consent">' +
            '<input type="checkbox" name="consent" value="y">' +
            '<span class="box" aria-hidden="true"></span>' +
            '<span class="tx"><b>개인정보 수집 및 이용에 동의합니다</b> <em>(필수)</em>' +
              '<i>수집 항목: 이름, 연락처, 배송지, 요청사항, 도안 파일 / 이용 목적: 주문 접수, 제작, 배송, 상담 / 보유 기간: 거래 기록 보존 기간(전자상거래법에 따른 계약 기록 5년)</i>' +
            '</span>' +
            '<span class="err">개인정보 수집 및 이용에 동의해 주세요</span>' +
          '</label>' +
          '<p class="ppM-hint">동의하지 않으시면 주문서를 만들 수 없습니다. 상담만 원하시면 카카오톡으로 문의해 주세요.</p>' +
        '</div>' +
        '</form>' +
        '<div class="ppM-sec" style="padding-bottom:10px">' +
          '<p class="ppM-hint" style="background:rgba(10,10,10,.04);border-left-color:rgba(10,10,10,.3)">이 화면은 결제 대행을 거치지 않는 <b>주문 접수용</b>입니다. 카드 결제와 현금영수증 발급은 상담에서 바로 처리해 드립니다.</p>' +
        '</div>' +
      '</div>' +
      '<div id="ppMDone" class="ppDone" style="display:none"></div>' +
    '</div>' +
    '<div class="ppM-foot" id="ppMFoot">' +
      '<div class="amt"><span>결제 금액</span><strong id="ppMTotal">0원</strong></div>' +
      '<button type="button" class="ppM-submit" id="ppMSubmit">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>' +
        '<span id="ppMSubmitTx">주문서 만들고 카톡으로 보내기</span></button>' +
    '</div>' +
  '</div>';
  document.body.appendChild(modal);

  var box = modal.querySelector(".ppModal-box");
  var form = modal.querySelector("#ppMForm");
  var view = modal.querySelector("#ppMView");
  var done = modal.querySelector("#ppMDone");
  var foot = modal.querySelector("#ppMFoot");
  var receiptEl = modal.querySelector("#ppMReceipt");
  var totalEl = modal.querySelector("#ppMTotal");
  var scrollEl = modal.querySelector("#ppMScroll");
  var submitBtn = modal.querySelector("#ppMSubmit");
  var submitTx = modal.querySelector("#ppMSubmitTx");
  var dropEl = modal.querySelector("#ppDrop");
  var fileInput = modal.querySelector("#ppFile");
  var filesEl = modal.querySelector("#ppFiles");
  var fileNoteEl = modal.querySelector("#ppFileNote");
  var fileCountEl = modal.querySelector("#ppFileCount");

  var current = null;
  var lastFocus = null;
  var files = [];        // {id, name, type, size, blob, url}

  /* ---------- 첨부 ---------- */
  var fileSeq = 0;

  function fileMime(name, type){
    if (type) return type;
    var e = ext(name).toLowerCase();
    if (e === "png") return "image/png";
    if (e === "jpg" || e === "jpeg") return "image/jpeg";
    if (e === "webp") return "image/webp";
    if (e === "pdf") return "application/pdf";
    if (e === "zip") return "application/zip";
    return "application/octet-stream";
  }

  function note(msg, bad){
    if (!fileNoteEl) return;
    if (!msg){ fileNoteEl.hidden = true; fileNoteEl.textContent = ""; fileNoteEl.classList.remove("bad"); return; }
    fileNoteEl.hidden = false;
    fileNoteEl.textContent = msg;
    fileNoteEl.classList.toggle("bad", !!bad);
  }

  function totalFileSize(){
    return files.reduce(function(a, f){ return a + f.size; }, 0);
  }

  function addFiles(list){
    if (!list || !list.length) return;
    var added = 0, skipped = [];
    var n = files.length;
    for (var i = 0; i < list.length; i++){
      var f = list[i];
      if (!f) continue;
      if (files.length >= MAX_FILES){ skipped.push("최대 " + MAX_FILES + "개"); break; }
      if (!EXT_OK.test(f.name || "")){ skipped.push((f.name || "이름 없음") + " (형식)"); continue; }
      if (f.size > MAX_FILE){ skipped.push(f.name + " (30MB 초과)"); continue; }
      if (totalFileSize() + f.size > MAX_TOTAL){ skipped.push(f.name + " (전체 32MB 초과)"); continue; }
      var dup = files.some(function(x){ return x.name === f.name && x.size === f.size; });
      if (dup){ skipped.push(f.name + " (이미 추가됨)"); continue; }
      var item = {
        id: ++fileSeq,
        name: f.name || ("도안" + (files.length+1)),
        type: fileMime(f.name, f.type),
        size: f.size,
        blob: f,
        url: (String(f.type || "").indexOf("image/") === 0) ? URL.createObjectURL(f) : ""
      };
      files.push(item);
      added++;
    }
    fileInput.value = "";
    renderFiles();
    if (skipped.length){
      note("빠진 파일: " + skipped.join(", "), true);
    } else if (added){
      note("");
    }
  }

  function removeFile(id){
    for (var i = 0; i < files.length; i++){
      if (files[i].id === id){
        if (files[i].url) { try{ URL.revokeObjectURL(files[i].url); }catch(e){} }
        files.splice(i, 1);
        break;
      }
    }
    renderFiles();
  }

  function clearFiles(){
    files.forEach(function(f){ if (f.url){ try{ URL.revokeObjectURL(f.url); }catch(e){} } });
    files = [];
    if (fileInput) fileInput.value = "";
    renderFiles();
    note("");
  }

  function renderFiles(){
    if (!filesEl) return;
    filesEl.innerHTML = files.map(function(f){
      var isImg = !!f.url;
      return '<li class="ppFile" data-fid="' + f.id + '">' +
        '<span class="ico">' + (isImg
          ? '<img src="' + f.url + '" alt="">'
          : '<b>' + esc(ext(f.name).slice(0,4)) + '</b>') + '</span>' +
        '<span class="meta"><b title="' + esc(f.name) + '">' + esc(f.name) + '</b>' +
          '<i>' + size(f.size) + ' · ' + esc(ext(f.name)) + '</i></span>' +
        '<button type="button" class="del" data-del="' + f.id + '" aria-label="' + esc(f.name) + ' 빼기">✕</button>' +
      '</li>';
    }).join("");
    if (fileCountEl){
      fileCountEl.textContent = files.length ? (files.length + "개 · " + size(totalFileSize())) : "선택 사항";
    }
    dropEl.classList.toggle("has", files.length > 0);
    syncAttachLine();
  }

  function syncAttachLine(){
    var line = modal.querySelector("#ppMAttachLine");
    if (!line) return;
    if (!files.length){ line.hidden = true; line.innerHTML = ""; return; }
    line.hidden = false;
    line.innerHTML = '<span>첨부 도안</span><b>' + files.length + '개 · ' + size(totalFileSize()) + '</b>';
  }

  fileInput.addEventListener("change", function(){ addFiles(this.files); });

  ["dragenter","dragover"].forEach(function(ev){
    dropEl.addEventListener(ev, function(e){ e.preventDefault(); e.stopPropagation(); dropEl.classList.add("over"); });
  });
  ["dragleave","dragend"].forEach(function(ev){
    dropEl.addEventListener(ev, function(e){ e.preventDefault(); dropEl.classList.remove("over"); });
  });
  dropEl.addEventListener("drop", function(e){
    e.preventDefault(); e.stopPropagation();
    dropEl.classList.remove("over");
    if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
  });
  modal.addEventListener("dragover", function(e){ e.preventDefault(); });
  modal.addEventListener("drop", function(e){ e.preventDefault(); });

  filesEl.addEventListener("click", function(e){
    var b = e.target.closest("[data-del]");
    if (!b) return;
    removeFile(parseInt(b.getAttribute("data-del"), 10));
  });

  /* ---------- 상품과 수량 ---------- */
  /* 단가는 assets/pricing.js 하나로 계산합니다. 여기서는 고른 값만 들고 있습니다. */
  var LQ = { kind:"film", film:1, pressLoc:"a4", pressQty:10, teeQty:20, back:false };

  function clampInt(v, min, max){
    v = parseInt(v, 10);
    if (isNaN(v)) return min;
    return Math.min(max, Math.max(min, v));
  }

  function lineStateLines(){
    if (LQ.kind === "press") return [{ sku:"press", loc:LQ.pressLoc, qty:LQ.pressQty }];
    if (LQ.kind === "tee") return [{ sku:"tee", qty:LQ.teeQty, back:LQ.back }];
    return [{ sku:"film", qty:LQ.film }];
  }

  function lineNote(q, sku){
    if (q.needsQuote) return "30m 이상은 상담에서 도매 견적으로 안내합니다.";
    if (sku === "press") return "왕복 배송비는 별도입니다. 옷이 도착한 뒤 2영업일 걸립니다.";
    if (sku === "tee") return "무지티 포함 금액입니다. 입금 후 4~5영업일 걸립니다.";
    return "배송비 " + won(P.prices.film.ship) + " 포함. 1m 안에 도안을 여러 개 넣어도 값은 같습니다.";
  }

  function lineHint(sku){
    if (sku === "press") return "왕복 배송비는 별도입니다. 5장부터 받고, 30장부터 장당 값이 내려갑니다.";
    if (sku === "tee") return "무지티 포함입니다. 10장부터 받고, 입금 후 4~5영업일 걸립니다.";
    return "배송비 " + won(P.prices.film.ship) + "을 더한 금액입니다. 1m 안에 도안을 여러 개 넣어도 값은 같습니다. 30m 이상은 상담으로 견적합니다.";
  }

  function syncLineRows(){
    var sec = modal.querySelector("#ppMLineSec");
    if (sec) sec.style.display = P ? "" : "none";
    var map = { film:"#ppMLineFilm", press:"#ppMLinePress", tee:"#ppMLineTee" };
    Object.keys(map).forEach(function(k){
      var e = modal.querySelector(map[k]);
      if (e) e.hidden = (k !== LQ.kind);
    });
    var h = modal.querySelector("#ppLhint");
    if (h && P) h.textContent = lineHint(LQ.kind);
  }

  function syncLineInputs(){
    var set = function(sel, v){ var e = modal.querySelector(sel); if (e && String(e.value) !== String(v)) e.value = v; };
    set("#ppLm", LQ.film);
    set("#ppLp", LQ.pressQty);
    set("#ppLt", LQ.teeQty);
    var bk = modal.querySelector("#ppLback");
    if (bk) bk.checked = !!LQ.back;
  }

  function readLineInputs(fix){
    var val = function(sel, cur, min, max){
      var e = modal.querySelector(sel);
      if (!e) return cur;
      var n = parseInt(e.value, 10);
      if (isNaN(n)) return fix ? min : cur;
      return fix ? Math.min(max, Math.max(min, n)) : Math.max(min, n);
    };
    LQ.film = val("#ppLm", LQ.film, 1, 100);
    LQ.pressQty = val("#ppLp", LQ.pressQty, 5, 500);
    LQ.teeQty = val("#ppLt", LQ.teeQty, 10, 2000);
    if (fix) syncLineInputs();
  }

  function recalcLines(){
    if (!P) return;
    var lines = lineStateLines(), sku = lines[0].sku;
    var r = P.receiptRows(lines);
    var q = r.q;

    current.lineItems = lines;
    current.rows = r.rows;
    current.meta = ["부가세 포함", q.ship ? "배송비 포함" : (sku === "press" ? "왕복 배송비 별도" : "배송비 별도")];
    current.total = q.total;
    current.headRight = q.total == null ? "상담 견적" : "VAT 포함";
    current.note = lineNote(q, sku);

    var priceSel = sku === "film" ? "#ppLmPrice" : (sku === "press" ? "#ppLpPrice" : "#ppLtPrice");
    var pe = modal.querySelector(priceSel);
    if (pe) pe.textContent = P.lineUnit(lines[0]);

    var he = modal.querySelector("#ppLLineNote");
    if (he){
      he.textContent = sku === "film" ? ("1m " + won(P.prices.film.table[1]))
        : (sku === "press" ? ("5장부터 " + won(P.prices.press.loc.a4.unit[0]))
        : ("10장부터 " + won(P.prices.tee.tiers[P.prices.tee.tiers.length - 1].unit)));
    }

    paintReceipt();
  }

  function initLines(lines){
    LQ.kind = "film"; LQ.film = 1; LQ.pressLoc = "a4"; LQ.pressQty = 10; LQ.teeQty = 20; LQ.back = false;
    if (lines && lines.length){
      var l = lines[0] || {};
      if (l.sku === "press"){ LQ.kind = "press"; LQ.pressLoc = l.loc || "a4"; LQ.pressQty = clampInt(l.qty, 5, 500); }
      else if (l.sku === "tee"){ LQ.kind = "tee"; LQ.teeQty = clampInt(l.qty, 10, 2000); LQ.back = !!l.back; }
      else if (l.sku === "film"){ LQ.kind = "film"; LQ.film = clampInt(l.qty, 1, 100); }
    }
    var kindInput = modal.querySelector('input[name="lkind"][value="' + LQ.kind + '"]');
    if (kindInput) kindInput.checked = true;
    var locInput = modal.querySelector('input[name="ploc"][value="' + LQ.pressLoc + '"]');
    if (locInput) locInput.checked = true;
    syncLineInputs();
    syncLineRows();
    syncChips();
    recalcLines();
  }

  (function bindLines(){
    var sec = modal.querySelector("#ppMLineSec");
    if (!sec) return;
    sec.addEventListener("click", function(e){
      var b = e.target.closest ? e.target.closest("[data-lstep],[data-pstep],[data-tstep]") : null;
      if (!b) return;
      if (b.hasAttribute("data-lstep")) LQ.film = clampInt(LQ.film + parseInt(b.getAttribute("data-lstep"), 10), 1, 100);
      if (b.hasAttribute("data-pstep")) LQ.pressQty = clampInt(LQ.pressQty + parseInt(b.getAttribute("data-pstep"), 10), 5, 500);
      if (b.hasAttribute("data-tstep")) LQ.teeQty = clampInt(LQ.teeQty + parseInt(b.getAttribute("data-tstep"), 10), 10, 2000);
      syncLineInputs();
      recalcLines();
    });
    sec.addEventListener("input", function(e){
      if (!e.target || !/ppL[mtp]$/.test(e.target.id)) return;
      readLineInputs(false);
      recalcLines();
    });
    sec.addEventListener("change", function(e){
      var t = e.target;
      if (!t) return;
      if (t.name === "lkind"){ LQ.kind = t.value; syncLineRows(); }
      else if (t.name === "ploc"){ LQ.pressLoc = t.value; }
      else if (t.id === "ppLback"){ LQ.back = !!t.checked; }
      else if (/ppL[mtp]$/.test(t.id)){ readLineInputs(true); }
      recalcLines();
    });
  })();

  /* ---------- 열기 / 닫기 ---------- */
  function totalText(){
    return (current && current.total != null) ? won(current.total) : "확인 후 안내";
  }

  function paintReceipt(){
    var rows = (current.rows || []).map(function(r){
      return '<div class="ppM-r-line"><span>' + esc(r.k) + '</span><b>' + esc(r.v) + '</b></div>';
    }).join("");
    var meta = (current.meta || []).map(function(m){
      return '<span>' + esc(m) + '</span>';
    }).join('<i>/</i>');

    receiptEl.innerHTML =
      '<div class="ppM-r-head"><span>주문 내용</span><em>' + esc(current.headRight || (current.total != null ? "VAT 포함" : "금액 확인 후")) + '</em></div>' +
      (meta ? '<div class="ppM-meta">' + meta + '</div>' : '') +
      rows +
      '<div class="ppM-r-line" id="ppMAttachLine" hidden></div>' +
      '<div class="ppM-r-total' + (current.total == null ? ' tbd' : '') + '"><span>결제 금액</span><strong>' + totalText() + '</strong></div>' +
      (current.note ? '<p class="ppM-r-note">' + esc(current.note) + '</p>' : '');

    totalEl.textContent = totalText();
    totalEl.classList.toggle("tbd", current.total == null);
    syncAttachLine();
  }

  function open(payload){
    current = payload || {};
    lastFocus = document.activeElement;

    form.reset();
    clearErrors();
    clearFiles();
    syncChips();
    syncExtras();
    restoreBuyer();
    initLines(current.lineItems);
    syncLineRows();
    paintReceipt();

    view.style.display = "";
    foot.style.display = "";
    done.style.display = "none";
    done.innerHTML = "";
    setBusy(false);
    submitTx.textContent = GAS_ENDPOINT ? "도안까지 한 번에 접수하기" : "주문서 만들고 카톡으로 보내기";
    modal.classList.add("on");
    document.documentElement.style.overflow = "hidden";
    scrollEl.scrollTop = 0;

    if (current.files && current.files.length){
      addFiles(current.files.map(function(f){
        if (f instanceof File || f instanceof Blob) return f;
        var b = f.blob || f.file;
        if (b && !(b instanceof File)) {
          try{ b = new File([b], f.name || "도안.png", {type: f.type || fileMime(f.name, f.type)}); }catch(e){}
        }
        if (b && !b.name) { try{ Object.defineProperty(b, "name", {value: f.name || "도안.png"}); }catch(e){} }
        return b;
      }).filter(Boolean));
    }

    setTimeout(function(){
      var f = form.querySelector('input[name="name"]');
      if (f) f.focus({preventScroll:true});
    }, 120);
  }

  function close(){
    modal.classList.remove("on");
    document.documentElement.style.overflow = "";
    if (lastFocus && lastFocus.focus) { try{ lastFocus.focus({preventScroll:true}); }catch(e){} }
  }

  modal.addEventListener("click", function(e){
    if (e.target.closest("[data-close]")) close();
  });
  document.addEventListener("keydown", function(e){
    if (e.key === "Escape" && modal.classList.contains("on")) close();
  });

  /* ---------- 칩 ---------- */
  function syncChips(){
    ["#ppMProof", "#ppMPay", "#ppMLineKind", "#ppMPressLoc"].forEach(function(sel){
      Array.prototype.forEach.call(modal.querySelectorAll(sel + " .ppChip"), function(c){
        var i = c.querySelector("input");
        c.classList.toggle("on", !!(i && i.checked));
      });
    });
  }
  function val(name){
    var el = form.querySelector('[name="' + name + '"]:checked');
    return el ? el.value : "";
  }
  function syncExtras(){
    var proof = val("proof");
    modal.querySelector("#ppExtraCash").classList.toggle("on", proof === "cash");
    modal.querySelector("#ppExtraTax").classList.toggle("on", proof === "tax");
    var pay = val("pay");
    var hint = modal.querySelector("#ppPayHint");
    if (pay === "card"){
      hint.innerHTML = '<b>카드, 크몽 결제</b>는 상담에서 연결해 드립니다. 주문서를 보내 주시면 결제 링크를 바로 보내드리고, 금액과 주문 내용은 그대로 접수됩니다.';
    } else {
      hint.innerHTML = '<b>무통장 입금</b>으로 접수합니다. 주문서를 보내 주시면 입금 계좌를 카카오톡으로 바로 안내드리고, 입금이 확인되면 출력에 들어갑니다.';
    }
  }
  modal.addEventListener("change", function(e){
    if (e.target && e.target.name) { syncChips(); syncExtras(); }
  });

  /* ---------- 저장된 주문자 ---------- */
  function saveBuyer(o){
    try{ localStorage.setItem(STORE, JSON.stringify(o)); }catch(e){}
  }
  function restoreBuyer(){
    try{
      var s = JSON.parse(localStorage.getItem(STORE) || "null");
      if (!s) return;
      if (s.name) form.querySelector('[name="name"]').value = s.name;
      if (s.phone) form.querySelector('[name="phone"]').value = s.phone;
      if (s.addr) form.querySelector('[name="addr"]').value = s.addr;
      if (s.payer) form.querySelector('[name="payer"]').value = s.payer;
      if (s.email) form.querySelector('[name="email"]').value = s.email;
      if (s.bizno) form.querySelector('[name="bizno"]').value = s.bizno;
    }catch(e){}
  }

  /* ---------- 검증 ---------- */
  function clearErrors(){
    Array.prototype.forEach.call(form.querySelectorAll(".ppF.bad"), function(el){ el.classList.remove("bad"); });
    var c = modal.querySelector("#f-consent"); if (c) c.classList.remove("bad");
  }
  function mark(id, bad){
    var el = modal.querySelector(id);
    if (el) el.classList.toggle("bad", bad);
  }
  function phoneFormat(v){
    var d = String(v||"").replace(/[^\d]/g, "");
    if (d.length === 11) return d.slice(0,3) + "-" + d.slice(3,7) + "-" + d.slice(7);
    if (d.length === 10) return d.slice(0,3) + "-" + d.slice(3,6) + "-" + d.slice(6);
    if (d.length > 7) return v.replace(/(\d{3})(\d+)(\d{4})/, "$1-$2-$3");
    return v;
  }
  form.addEventListener("blur", function(e){
    if (e.target && e.target.name === "phone" && e.target.value) e.target.value = phoneFormat(e.target.value);
  }, true);

  function readForm(){
    var o = {};
    ["name","phone","payer","addr","memo","cashno","bizno","email"].forEach(function(n){
      var el = form.querySelector('[name="' + n + '"]');
      o[n] = el ? el.value.trim() : "";
    });
    o.proof = val("proof");
    o.pay = val("pay");
    var cs = form.querySelector('[name="consent"]');
    o.consent = !!(cs && cs.checked);
    return o;
  }

  function validate(o){
    clearErrors();
    var bad = false;
    if (o.name.length < 2){ mark("#f-name", true); bad = true; }
    if (String(o.phone).replace(/[^\d]/g,"").length < 9){ mark("#f-phone", true); bad = true; }
    if (o.addr.length < 4){ mark("#f-addr", true); bad = true; }
    if (!o.consent){ mark("#f-consent", true); bad = true; }
    if (bad){
      var first = form.querySelector(".ppF.bad input") || modal.querySelector("#f-consent.bad input");
      if (first) first.focus({preventScroll:true});
      else scrollEl.scrollTop = 0;
    }
    return !bad;
  }

  /* ---------- 주문서 문구 ---------- */
  function buildText(no, o, sent){
    var L = [];
    L.push("[PPP 주문서] " + no);
    L.push("주문일 " + dateLine());
    L.push("");
    (current.rows || []).forEach(function(r){ L.push(r.k + " " + r.v); });
    L.push("결제 금액 " + (current.total != null ? won(current.total) + " (VAT 포함)" : "도안 확인 후 안내"));
    L.push("결제 방법 " + (o.pay === "card" ? "카드, 크몽 결제 문의" : "무통장 입금 (계좌는 카톡으로 안내)"));
    if (o.proof === "cash") L.push("증빙 현금영수증 " + (o.cashno || o.phone));
    else if (o.proof === "tax") L.push("증빙 세금계산서 " + (o.bizno || "사업자번호 미기재") + " " + (o.email || ""));
    else L.push("증빙 신청 안 함");
    L.push("");
    L.push("주문자 " + o.name);
    L.push("연락처 " + o.phone);
    if (o.payer) L.push("입금자명 " + o.payer);
    L.push("배송지 " + o.addr);
    if (o.memo) L.push("요청사항 " + o.memo.replace(/\n/g, " / "));
    if (files.length){
      L.push("");
      L.push("도안 파일 " + files.length + "개" + (sent ? " (주문과 함께 전송됨)" : " (카톡으로 함께 보내 주세요)"));
      files.forEach(function(f){ L.push("- " + f.name + " (" + size(f.size) + ")"); });
    }
    L.push("");
    L.push("개인정보 수집 및 이용 동의 완료");
    return L.join("\n");
  }

  function mailtoLink(no, text){
    var subject = "[PPP 주문] " + no;
    return "mailto:" + MAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(text);
  }

  /* ---------- 전송 ---------- */
  function setBusy(on, msg){
    if (!submitBtn) return;
    submitBtn.disabled = !!on;
    submitBtn.classList.toggle("busy", !!on);
    if (msg) submitTx.textContent = msg;
    else if (GAS_ENDPOINT) submitTx.textContent = "도안까지 한 번에 접수하기";
  }

  function blobToB64(blob){
    return new Promise(function(res, rej){
      var r = new FileReader();
      r.onload = function(){
        var s = String(r.result || "");
        var i = s.indexOf(",");
        res(i >= 0 ? s.slice(i+1) : "");
      };
      r.onerror = function(){ rej(new Error("read failed")); };
      r.readAsDataURL(blob);
    });
  }

  function payloadFiles(){
    return files.reduce(function(chain, f){
      return chain.then(function(list){
        return blobToB64(f.blob).then(function(data){
          list.push({ name: f.name, mime: f.type, size: f.size, data: data });
          return list;
        });
      });
    }, Promise.resolve([]));
  }

  /* 접수 확인: 응답을 읽지 못해도 주문번호로 드라이브 저장 여부를 확인합니다.
     (CORS를 타지 않는 JSONP 방식이라 구글 응답 헤더와 무관하게 동작합니다.) */
  function verifyOrder(no){
    return new Promise(function(resolve){
      if (!GAS_ENDPOINT) return resolve(null);
      var cb = "pppCheck" + Date.now() + Math.floor(Math.random() * 1000);
      var s = document.createElement("script");
      var done = false;
      function finish(r){
        if (done) return;
        done = true;
        try { delete window[cb]; } catch(e){ window[cb] = undefined; }
        try { if (s.parentNode) s.parentNode.removeChild(s); } catch(e){}
        resolve(r);
      }
      window[cb] = function(d){ finish(d || null); };
      s.onerror = function(){ finish(null); };
      setTimeout(function(){ finish(null); }, 15000);
      s.src = GAS_ENDPOINT + (GAS_ENDPOINT.indexOf("?") > -1 ? "&" : "?") +
        "check=" + encodeURIComponent(no) + "&callback=" + cb;
      document.head.appendChild(s);
    });
  }

  function submit(){
    if (submitBtn.disabled) return;
    var o = readForm();
    if (!validate(o)) return;
    saveBuyer(o);

    var no = orderNo();
    var copied = copyText(buildText(no, o, false));

    if (!GAS_ENDPOINT){
      showDone(no, o, copied, { mode: "manual" });
      return;
    }

    setBusy(true, files.length ? "도안 읽는 중…" : "주문 보내는 중…");
    payloadFiles()
      .then(function(list){
        setBusy(true, "주문 접수 중…");
        var body = JSON.stringify({
          orderNo: no,
          createdAt: new Date().toISOString(),
          source: location.href,
          items: (current.rows || []),
          lineItems: current.lineItems || null,
          meta: (current.meta || []),
          note: current.note || "",
          total: current.total == null ? null : current.total,
          buyer: { name: o.name, phone: o.phone, payer: o.payer, addr: o.addr, memo: o.memo },
          pay: o.pay,
          proof: o.proof,
          cashno: o.cashno,
          bizno: o.bizno,
          email: o.email,
          consent: true,
          attachments: list
        });

        var ctrl = ("AbortController" in window) ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 60000) : null;

        return fetch(GAS_ENDPOINT, {
          method: "POST",
          mode: "cors",
          redirect: "follow",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: body,
          signal: ctrl ? ctrl.signal : undefined
        }).then(function(res){
          if (timer) clearTimeout(timer);
          return res.text();
        }, function(err){
          if (timer) clearTimeout(timer);
          throw err;
        });
      })
      .then(function(txtRes){
        var ok = false, data = null;
        try{ data = JSON.parse(txtRes); ok = !!data.ok; }catch(e){ ok = /"ok"\s*:\s*true/.test(txtRes || ""); }
        if (!ok) throw new Error("server");
        showDone(no, o, copied, { mode: "sent", folder: data && data.folderUrl });
      })
      .catch(function(){
        setBusy(true, "접수 확인 중…");
        verifyOrder(no).then(function(found){
          if (found && found.found) showDone(no, o, copied, { mode: "sent", folder: found.folderUrl });
          else showDone(no, o, copied, { mode: "uncertain" });
        });
      });
  }

  submitBtn.addEventListener("click", submit);

  /* ---------- 완료 화면 ---------- */
  function showDone(no, o, copied, state){
    var mode = state.mode;
    var text = buildText(no, o, mode === "sent");
    var n = files.length;

    var title = "주문서를 만들었습니다";
    var body = "";
    if (mode === "sent"){
      title = "주문이 접수되었습니다";
      body = n
        ? ("적은 내용과 도안 파일 " + n + "개가 그대로 전달되었습니다. 확인하는 대로 <b>입금 계좌와 작업 일정을 카카오톡</b>으로 보내 드립니다.")
        : ("적은 내용이 그대로 전달되었습니다. 확인하는 대로 <b>입금 계좌와 작업 일정을 카카오톡</b>으로 보내 드립니다. 도안은 카카오톡으로 보내 주셔도 됩니다.");
    } else if (mode === "uncertain"){
      title = "주문서를 만들었습니다";
      body = "접수 확인을 받지 못했습니다. 아래 <b>주문번호를 카카오톡으로</b> 보내 주시면 바로 챙기고, 입금 계좌와 일정을 안내드립니다." +
        (n ? "<br>도안 파일 " + n + "개도 카카오톡 채팅에 함께 올려 주세요." : "");
    } else if (mode === "failed"){
      title = "전송이 막혀 주문서를 만들었습니다";
      body = "아래 주문서를 복사해 카카오톡이나 메일로 보내 주세요. 도안 파일도 함께 보내 주시면 바로 접수됩니다.";
    } else {
      body = (copied
        ? "주문서를 클립보드에 <b>복사했습니다</b>. 카카오톡 채널을 열어 그대로 붙여넣어 보내 주세요."
        : "아래 주문서를 <b>길게 눌러 복사</b>한 뒤 카카오톡 채널로 보내 주세요.") +
        (n ? "<br>도안 파일" + n + "개는 카카오톡 채팅에 파일로 함께 보내 주세요." : "") +
        "<br>입금 계좌는 확인하는 대로 카카오톡으로 안내드립니다.";
    }

    done.innerHTML =
      '<div class="ok"><i>✓</i><h3>' + esc(title) + '</h3></div>' +
      '<span class="no">' + esc(no) + '</span>' +
      '<p>' + body + '</p>' +
      '<textarea readonly>' + esc(text) + '</textarea>' +
      '<div class="acts">' +
        (mode === "sent" ? '<a href="track.html">주문 조회에서 상태 보기</a>' : '') +
        '<a class="kakao" href="' + KAKAO + '" target="_blank" rel="noopener">카카오톡으로 보내기</a>' +
        '<a href="' + mailtoLink(no, text) + '">메일로 보내기</a>' +
        '<button type="button" id="ppCopyAgain">주문서 다시 복사</button>' +
        '<button type="button" id="ppClose">닫기</button>' +
      '</div>';

    view.style.display = "none";
    foot.style.display = "none";
    done.style.display = "";
    scrollEl.scrollTop = 0;
    setBusy(false);

    done.querySelector("#ppCopyAgain").addEventListener("click", function(){
      var ok = copyText(text);
      this.textContent = ok ? "복사했습니다" : "직접 복사해 주세요";
      var self = this;
      setTimeout(function(){ self.textContent = "주문서 다시 복사"; }, 2000);
    });
    done.querySelector("#ppClose").addEventListener("click", close);
    var kk = done.querySelector(".kakao");
    if (kk) kk.addEventListener("click", function(){
      if (copyText(text)) flash("주문서를 복사했습니다. 카카오톡 채팅창에 붙여넣어 주세요");
    });
  }

  /* ---------- index 견적 계산기 연동 ---------- */
  function receiptPayload(){
    /* 계산기가 남긴 상품 줄이 있으면 그대로 씁니다 */
    if (P && window.__quoteLines && window.__quoteLines.length){
      var lines = window.__quoteLines;
      var r = P.receiptRows(lines);
      var q = r.q;
      var sku = lines[0].sku;
      return {
        lineItems: lines,
        rows: r.rows,
        total: q.total,
        meta: ["부가세 포함", q.ship ? "배송비 포함" : (sku === "press" ? "왕복 배송비 별도" : "배송비 별도")],
        note: q.total == null ? "30m 이상은 상담에서 도매 견적으로 안내합니다." : "부가세 포함 금액입니다.",
        headRight: q.total == null ? "상담 견적" : "VAT 포함"
      };
    }

    var item = txt("#rc-item") || "필름 60cm × 1m";
    var unit = txt("#rc-unit");
    var shipTxt = txt("#rc-ship");
    var totalTxt = txt("#rc-total");
    var note = txt("#rc-note");

    var total = num(totalTxt);
    if (isNaN(total)) total = 0;
    var ship = num(shipTxt);
    var hasShip = !isNaN(ship);
    var sub = hasShip ? total - ship : total;

    var rows = [{ k: item, v: unit || won(sub) }];
    if (hasShip) rows.push({ k: "배송비", v: won(ship) });
    else rows.push({ k: "배송비", v: "별도 (상담에서 안내)" });

    return {
      rows: rows,
      total: total,
      meta: [hasShip ? "배송비 포함" : "배송비 별도", "부가세 포함"],
      note: note || "부가세 포함 금액입니다.",
      headRight: "VAT 포함"
    };
  }

  function quickPayload(){
    if (P){
      var lines = [{ sku:"film", qty:1 }];
      var r = P.receiptRows(lines);
      return {
        lineItems: lines,
        rows: r.rows,
        total: r.q.total,
        meta: ["부가세 포함", "배송비 포함"],
        note: "필름 1m 기준 금액입니다. 상품과 수량은 위에서 바로 바꿀 수 있습니다.",
        headRight: "VAT 포함"
      };
    }
    return {
      rows: [{ k: "주문 방식", v: "도안 파일 첨부 주문" }],
      total: null,
      meta: ["필름, 임가공, 완성티", "파일 첨부"],
      note: "도안과 수량, 원단을 확인한 뒤 금액과 입금 계좌를 카카오톡으로 보내 드립니다.",
      headRight: "금액 확인 후"
    };
  }

  document.addEventListener("click", function(e){
    var t = e.target.closest ? e.target.closest("[data-ppp-order]") : null;
    if (!t) return;
    e.preventDefault();
    var kind = t.getAttribute("data-ppp-order");
    open(kind === "quick" ? quickPayload() : receiptPayload());
  });

  /* 카카오는 채팅방에 글을 채워 넣는 링크를 허용하지 않습니다. 복사해서 안내합니다. */
  function flash(msg){
    var t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(flash.t);
    flash.t = setTimeout(function(){ t.classList.remove("on"); }, 2600);
  }

  document.addEventListener("click", function(e){
    var k = e.target.closest ? e.target.closest("#rc-kakao") : null;
    if (!k) return;
    if (copyText(window.__quote || "")) flash("견적을 복사했습니다. 카카오톡 채팅창에 붙여넣어 주세요");
    else flash("견적 문구는 위의 견적 문구 복사 버튼으로 복사할 수 있습니다");
  });

  window.PPPOrder = {
    open: open,
    close: close,
    hasEndpoint: function(){ return !!GAS_ENDPOINT; }
  };
})();
