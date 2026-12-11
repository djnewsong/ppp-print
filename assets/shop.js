/* ============================================================
   PPP 홈(쇼핑몰) 동작
   ------------------------------------------------------------
   상품 상세 시트, 수량 계산, 주문 모달 연결(assets/order.js),
   사례 확대, 모바일 메뉴.
   단가는 assets/pricing.js 한 곳만 봅니다.
   ============================================================ */
(function(){
  "use strict";

  var pp = window.PPPprice || null;
  var won = function(n){
    if (n === null || n === undefined || isNaN(n)) return "확인 후 안내";
    return Math.round(n).toLocaleString("ko-KR") + "원";
  };
  var int = function(v){ var n = parseInt(v, 10); return isNaN(n) ? 0 : n; };
  var $ = function(id){ return document.getElementById(id); };

  /* 완성티 실측표. 사장님 확인 값이 들어오면 여기만 채우면 표가 그려집니다.
     지금 값은 국내 무지티 카탈로그의 표준 참고값(20수 코마사 / 헤비웨이트)이고,
     실제 사입 원단 실측표는 주문 전 카카오톡으로 안내합니다. */
  var TEE_SIZE = {
    blank: "국내 무지티 카탈로그 표준(20수 코마사)",
    cols: ["가슴 단면", "총장", "어깨너비", "소매"],
    rows: [["S", 47, 65, 40, 19], ["M", 50, 68, 43, 20], ["L", 53, 71, 46, 21], ["XL", 56, 74, 49, 22], ["2XL", 59, 77, 52, 23]],
    note: "표준 참고값입니다. 측정 위치와 원단에 따라 1~3cm 차이가 날 수 있어, 주문 전 실제 사입 원단의 실측표를 카카오톡으로 보내 드립니다."
  };

  var KAKAO = "https://pf.kakao.com/_HxhwvX/chat";
  var FORM  = "https://naver.me/FORU0hO2";

  /* ---------------- 헤더 / 서랍 ---------------- */
  var hd = $("hd");
  var onScroll = function(){ if (hd) hd.classList.toggle("solid", window.scrollY > 6); };
  window.addEventListener("scroll", onScroll, {passive:true});
  onScroll();

  var burger = $("burger"), drawer = $("drawer");
  function closeDrawer(){
    if (!drawer || !burger) return;
    drawer.classList.remove("on");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "메뉴 열기");
  }
  if (burger) burger.addEventListener("click", function(){
    var on = !drawer.classList.contains("on");
    drawer.classList.toggle("on", on);
    burger.setAttribute("aria-expanded", on ? "true" : "false");
    burger.setAttribute("aria-label", on ? "메뉴 닫기" : "메뉴 열기");
  });
  if (drawer) drawer.addEventListener("click", function(e){
    if (e.target.closest("a")) closeDrawer();
  });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape") closeDrawer(); });
  window.addEventListener("resize", function(){ if (window.innerWidth > 1080) closeDrawer(); });

  /* ---------------- 등장 ---------------- */
  var rev = document.querySelectorAll(".rv");
  if ("IntersectionObserver" in window){
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (en.isIntersecting){ en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, {rootMargin:"0px 0px -8% 0px", threshold:.05});
    Array.prototype.forEach.call(rev, function(el){ io.observe(el); });
  } else {
    Array.prototype.forEach.call(rev, function(el){ el.classList.add("in"); });
  }

  /* ---------------- 상품 정의 ---------------- */
  var PRODUCTS = {
    tee: {
      kicker: "완성티 패키지",
      en: "Finished tee",
      title: "완성티 패키지",
      desc: "무지티를 사입해 도안을 찍고, 검수와 개별 포장까지 마쳐 보냅니다. 티셔츠를 따로 사서 보낼 필요가 없고 10장부터입니다.",
      img: "assets/real/hero-taegukgi.jpg",
      imgAlt: "태극기 빈티지 크랙 프린트가 들어간 흰 티셔츠",
      cap: "면 100% 흰 티에 60cm DTF로 찍은 빈티지 크랙 프린트",
      from: 12500,
      fromSub: "장당, 무지티 포함",
      portrait: true,
      minNote: "10장부터"
    },
    press: {
      kicker: "프레스 임가공",
      en: "Press service",
      title: "프레스 임가공",
      desc: "보내주신 옷에 도안을 눌러 돌려보냅니다. 필름과 프레스, 검수, OPP 포장이 모두 포함된 값이고 5장부터입니다.",
      img: "assets/real/press-160.jpg",
      imgAlt: "160도로 맞춘 열프레스 상판",
      cap: "원단마다 온도를 바꿔 누릅니다. 면은 160도, 15초",
      from: 6500,
      fromSub: "앞판 A4 5~9장 기준",
      minNote: "5장부터"
    },
    film: {
      kicker: "60cm DTF 필름",
      en: "DTF film",
      title: "60cm DTF 필름",
      desc: "60cm 풀폭으로 출력해 1m 한 장에 도안을 여러 개 채워 보냅니다. 인쇄면 보호를 위해 커팅 없이 롤 그대로 지관통에 담습니다.",
      img: "assets/real/gangsheet-film.jpg",
      imgAlt: "60cm 풀폭 DTF 필름에 같은 도안이 반복 출력된 모습",
      cap: "60cm 풀폭, 인쇄 폭 58cm. 1m에 도안을 여러 개 채워도 값은 같습니다",
      from: 9000,
      fromSub: "1m, 부가세 포함",
      minNote: "1m부터"
    },
    special: {
      kicker: "180cm 승화전사",
      en: "Sublimation",
      title: "180cm 승화전사",
      desc: "폴리와 코팅 원단에 사진처럼 얹히는 승화전사입니다. 최대 180cm 광폭으로 전판과 원단 롤, 유니폼까지 처리합니다.",
      img: "assets/real/gangsheet-film.jpg",
      imgAlt: "60cm 풀폭 DTF 필름에 같은 도안이 반복 출력된 모습",
      cap: "출력 실사. 승화전사는 원단과 도안 면적을 실측한 뒤 견적합니다",
      from: null,
      fromSub: "원단과 도안 면적에 따라",
      minNote: "실측 견적"
    }
  };

  /* ---------------- 상태 ---------------- */
  var state = {
    key: null,
    tee: { sizes: {S:0, M:0, L:0, XL:0, "2XL":0}, back: false },
    press: { loc: "a4", qty: 10 },
    film: { m: 1 },
    special: { use: "전판 원단" }
  };

  /* ---------------- 계산 ---------------- */
  function teeTotal(){
    var q = 0;
    Object.keys(state.tee.sizes).forEach(function(k){ q += int(state.tee.sizes[k]); });
    var back = state.tee.back;
    var unit = 0, total = 0;
    if (pp){
      var t = pp.tee(q, back);
      unit = t.unit + t.back;
      total = t.total;
    }
    var ship = (pp && pp.prices.tee.ship) || 5000;
    return {
      qty: q, unit: unit, subtotal: total,
      ship: q > 0 ? ship : 0,
      total: q > 0 ? total + ship : 0,
      ok: q >= 10
    };
  }
  function pressTotal(){
    var q = int(state.press.qty);
    var p = pp ? pp.press(state.press.loc, q) : {unit:0, total:0, qty:q, name:"", size:""};
    return { qty: p.qty, unit: p.unit, subtotal: p.total, ship: 0, total: p.total, ok: p.qty >= 5, name: p.name, size: p.size };
  }
  function filmTotal(){
    var m = Math.max(1, int(state.film.m));
    if (!pp) return { m:m, subtotal:0, ship:0, total:0, ok:false, quote:false };
    if (pp.filmNeedsQuote(m)) return { m:m, subtotal:0, ship:0, total:null, ok:false, quote:true };
    var sub = pp.film(m);
    var ship = pp.prices.film.ship;
    return { m:m, subtotal:sub, ship:ship, total:sub + ship, ok:true, quote:false };
  }
  function sizeLine(){
    return Object.keys(state.tee.sizes).filter(function(k){ return int(state.tee.sizes[k]) > 0; })
      .map(function(k){ return k + " " + int(state.tee.sizes[k]); }).join(" / ");
  }

  /* ---------------- 주문 연결 ---------------- */
  function openOrder(cfg){
    if (window.PPPOrder && window.PPPOrder.open){ window.PPPOrder.open(cfg); return; }
    window.open(KAKAO, "_blank", "noopener");
  }
  function orderTee(){
    var t = teeTotal();
    if (!t.ok) return;
    var lines = [{sku:"tee", qty:t.qty, back:state.tee.back}];
    var r = pp ? pp.receiptRows(lines) : {rows:[{k:"완성티 " + t.qty + "장", v:won(t.subtotal)}], q:{ship:0}};
    openOrder({
      rows: r.rows.slice(),
      lineItems: lines,
      total: t.total,
      meta: ["부가세 포함", "배송비 포함"],
      note: "무지티 포함 완성티입니다. 입금 후 4~5영업일 걸립니다.",
      headRight: "VAT 포함"
    });
    /* 사이즈 구성은 주문 모달의 요청사항에 그대로 적어 둡니다. */
    var memo = document.querySelector('#ppMForm [name="memo"]');
    if (memo && sizeLine()){
      memo.value = "사이즈 " + sizeLine() + (state.tee.back ? " / 뒤판 인쇄" : "") +
        ". 수량을 바꾸시면 이 줄도 함께 고쳐 주세요.";
    }
  }
  function orderPress(){
    var t = pressTotal();
    var lines = [{sku:"press", loc:state.press.loc, qty:t.qty}];
    var r = pp ? pp.receiptRows(lines) : {rows:[{k:"프레스 " + t.qty + "장", v:won(t.total)}], q:{ship:0}};
    openOrder({
      rows: r.rows.slice(),
      lineItems: lines,
      total: t.total,
      meta: ["부가세 포함", "왕복 배송비 별도"],
      note: "옷이 도착한 날부터 2영업일 안에 프레스해 보냅니다. 보내실 주소는 접수 후 카카오톡으로 안내드립니다.",
      headRight: "VAT 포함"
    });
  }
  function orderFilm(){
    var t = filmTotal();
    if (!t.ok) return;
    var lines = [{sku:"film", qty:t.m}];
    var r = pp ? pp.receiptRows(lines) : {rows:[{k:"필름 60cm × " + t.m + "m", v:won(t.subtotal)}], q:{ship:t.ship}};
    openOrder({
      rows: r.rows.slice(),
      lineItems: lines,
      total: t.total,
      meta: ["부가세 포함", "배송비 포함"],
      note: "파일과 결제가 확정된 시간을 기준으로 당일·익일 출고합니다. 도안이 여러 개면 1m 한 장에 모아 주세요.",
      headRight: "VAT 포함"
    });
  }
  function quoteSpecial(){
    var txt = [
      "[PPP 승화전사 견적 요청]",
      "용도 " + state.special.use,
      "원단 ",
      "도안 크기 ",
      "수량 ",
      "납기 ",
      "",
      "도안 파일과 원단 이름을 함께 보내 주시면 실측해서 답을 드립니다."
    ].join("\n");
    var copied = false;
    try{
      var ta = document.createElement("textarea");
      ta.value = txt; ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select();
      copied = document.execCommand("copy");
      document.body.removeChild(ta);
    }catch(e){}
    if (!copied && navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt);
      copied = true;
    }
    toast(copied ? "견적 요청 문구를 복사했습니다. 카카오톡에 붙여넣어 주세요." : "카카오톡으로 원단과 도안 크기를 알려 주세요.");
    window.open(KAKAO, "_blank", "noopener");
  }

  function toast(msg){
    var t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toast.tm);
    toast.tm = setTimeout(function(){ t.classList.remove("on"); }, 2600);
  }

  /* ---------------- 상세 렌더 ---------------- */
  function chip(label, sub, pressed, attrs){
    return '<button class="chip" type="button" aria-pressed="' + (pressed ? "true" : "false") + '" ' + (attrs || "") + '>' +
      label + (sub ? "<small>" + sub + "</small>" : "") + "</button>";
  }

  function renderTee(){
    var t = teeTotal();
    var sizes = Object.keys(state.tee.sizes).map(function(k){
      var n = int(state.tee.sizes[k]);
      var cap = n > 0 ? won(n * (t.unit || 0)) : (t.unit ? won(t.unit) + "/장" : "0장");
      return '<div class="size-row"><b>' + k + '</b>' +
        '<span class="stepper">' +
          '<button type="button" data-tsize="' + k + '" data-tstep="-1" aria-label="' + k + ' 수량 줄이기">−</button>' +
          '<input type="number" inputmode="numeric" min="0" max="500" value="' + n + '" data-tinput="' + k + '" aria-label="' + k + ' 수량">' +
          '<button type="button" data-tsize="' + k + '" data-tstep="1" aria-label="' + k + ' 수량 늘리기">+</button>' +
        '</span>' +
        '<span class="sz-cap">' + cap + '</span></div>';
    }).join("");

    var chart = TEE_SIZE
      ? '<table class="sz-table"><thead><tr><th>사이즈</th>' +
        TEE_SIZE.cols.map(function(c){ return "<th>" + c + " (cm)</th>"; }).join("") + '</tr></thead><tbody>' +
        TEE_SIZE.rows.map(function(r){ return "<tr><td>" + r[0] + "</td>" + r.slice(1).map(function(v){ return "<td>" + v + "</td>"; }).join("") + "</tr>"; }).join("") +
        '</tbody></table><p class="small">' + (TEE_SIZE.note || ((TEE_SIZE.blank || "") + ' 기준 실측입니다. 측정 방법에 따라 1~2cm 차이가 날 수 있습니다.')) + '</p>'
      : '<p class="small">실측 치수는 주문 전 카카오톡으로 사이즈표를 보내 드립니다. 단체복은 사이즈 배분과 이름 인쇄까지 함께 잡아 드립니다.</p>';

    $("sheetOpts").innerHTML =
      '<div class="opt">' +
        '<div class="opt-h"><b>사이즈와 수량</b><em>합계 ' + t.qty + '장' + (t.qty < 10 ? ', 10장부터' : '') + '</em></div>' +
        '<div class="sizes">' + sizes + '</div>' +
      '</div>' +
      '<div class="opt">' +
        '<div class="opt-h"><b>뒤판 인쇄</b><em>장당 3,000원</em></div>' +
        '<div class="chips">' + chip("뒤판 추가", "+3,000원/장", state.tee.back, 'data-tback="1"') + '</div>' +
      '</div>' +
      '<div class="opt">' +
        '<div class="opt-h"><b>실측 사이즈표</b><em>' + (TEE_SIZE ? '표준 참고, 단위 cm' : '주문 전 안내') + '</em></div>' +
        chart +
      '</div>' +
      '<div class="spec">' +
        '<h3>공정 스펙</h3>' +
        '<dl>' +
          '<div><dt>소재</dt><dd>면 100%, 화이트와 블랙</dd></div>' +
          '<div><dt>인쇄</dt><dd>60cm DTF, 흰 잉크 고밀도</dd></div>' +
          '<div><dt>최소 수량</dt><dd>10장</dd></div>' +
          '<div><dt>납기</dt><dd>입금 후 4~5영업일</dd></div>' +
          '<div><dt>포함</dt><dd>무지티 사입, 인쇄, 검수, OPP 개별 포장</dd></div>' +
          '<div><dt>배송비</dt><dd>5,000원 별도</dd></div>' +
        '</dl>' +
      '</div>';

    var qtyLabel = t.qty + "장";
    $("sheetSumLabel").textContent = t.qty ? ("합계 " + qtyLabel) : "합계";
    $("sheetSum").textContent = t.qty ? won(t.total) : "0원";
    $("sheetSub").textContent = !t.qty ? "사이즈를 골라 주세요"
      : (t.ok ? (won(t.unit) + "/장, 배송비 포함") : "10장부터 주문할 수 있습니다");
    var btn = $("sheetOrder");
    btn.textContent = t.qty ? ("주문서 작성 " + won(t.total)) : "주문서 작성";
    btn.disabled = !t.ok;
    btn.onclick = function(){ orderTee(); };

    Array.prototype.forEach.call($("sheetOpts").querySelectorAll("[data-tsize]"), function(b){
      b.addEventListener("click", function(){
        var k = b.getAttribute("data-tsize");
        var v = int(state.tee.sizes[k]) + int(b.getAttribute("data-tstep"));
        state.tee.sizes[k] = Math.min(500, Math.max(0, v));
        renderTee();
      });
    });
    Array.prototype.forEach.call($("sheetOpts").querySelectorAll("[data-tinput]"), function(inp){
      inp.addEventListener("change", function(){
        var k = inp.getAttribute("data-tinput");
        state.tee.sizes[k] = Math.min(500, Math.max(0, int(inp.value)));
        renderTee();
      });
    });
    var back = $("sheetOpts").querySelector("[data-tback]");
    if (back) back.addEventListener("click", function(){ state.tee.back = !state.tee.back; renderTee(); });
  }

  function renderPress(){
    var t = pressTotal();
    var locs = pp ? pp.prices.press.loc : {chest:{name:"왼가슴, 소매",size:"10 × 10cm"}, a4:{name:"앞판 A4",size:"21 × 28cm"}, a3:{name:"등판 A3",size:"28 × 42cm"}};
    var chips = Object.keys(locs).map(function(k){
      return chip(locs[k].name, locs[k].size, state.press.loc === k, 'data-ploc="' + k + '"');
    }).join("");

    $("sheetOpts").innerHTML =
      '<div class="opt">' +
        '<div class="opt-h"><b>인쇄 위치</b><em>도안 크기 기준</em></div>' +
        '<div class="chips">' + chips + '</div>' +
      '</div>' +
      '<div class="opt">' +
        '<div class="opt-h"><b>수량</b><em>5장부터, 10장과 30장에서 단가가 내려갑니다</em></div>' +
        '<span class="stepper">' +
          '<button type="button" id="pressMinus" aria-label="수량 줄이기">−</button>' +
          '<input type="number" inputmode="numeric" min="5" max="500" value="' + t.qty + '" id="pressQty" aria-label="수량">' +
          '<button type="button" id="pressPlus" aria-label="수량 늘리기">+</button>' +
        '</span>' +
      '</div>' +
      '<div class="spec">' +
        '<h3>공정 스펙</h3>' +
        '<dl>' +
          '<div><dt>인쇄</dt><dd>' + t.name + ' ' + t.size + '</dd></div>' +
          '<div><dt>포함</dt><dd>필름, 프레스, 검수, OPP 포장</dd></div>' +
          '<div><dt>최소 수량</dt><dd>5장</dd></div>' +
          '<div><dt>납기</dt><dd>옷 도착 후 2영업일 (50장 이상 4영업일)</dd></div>' +
          '<div><dt>배송비</dt><dd>왕복 배송비 별도</dd></div>' +
          '<div><dt>옷 보내기</dt><dd>보내실 주소는 접수 후 카카오톡으로 안내</dd></div>' +
        '</dl>' +
      '</div>';

    $("sheetSumLabel").textContent = "합계 " + t.qty + "장";
    $("sheetSum").textContent = won(t.total);
    $("sheetSub").textContent = won(t.unit) + "/장, 왕복 배송비 별도";
    var btn = $("sheetOrder");
    btn.textContent = "주문서 작성 " + won(t.total);
    btn.disabled = false;
    btn.onclick = function(){ orderPress(); };

    Array.prototype.forEach.call($("sheetOpts").querySelectorAll("[data-ploc]"), function(b){
      b.addEventListener("click", function(){ state.press.loc = b.getAttribute("data-ploc"); renderPress(); });
    });
    $("pressMinus").addEventListener("click", function(){ state.press.qty = Math.max(5, int(state.press.qty) - 1); renderPress(); });
    $("pressPlus").addEventListener("click", function(){ state.press.qty = Math.min(500, int(state.press.qty) + 1); renderPress(); });
    $("pressQty").addEventListener("change", function(e){
      var v = Math.min(500, Math.max(5, int(e.target.value)));
      state.press.qty = v; renderPress();
    });
  }

  function renderFilm(){
    var t = filmTotal();
    var presets = [1, 5, 10].map(function(m){
      return chip(m + "m", won(pp ? pp.prices.film.table[m] : 0), t.m === m, 'data-fm="' + m + '"');
    }).join("");

    $("sheetOpts").innerHTML =
      '<div class="opt">' +
        '<div class="opt-h"><b>길이</b><em>5m와 10m는 1m당 값이 내려갑니다</em></div>' +
        '<div class="chips">' + presets + '</div>' +
      '</div>' +
      '<div class="opt">' +
        '<div class="opt-h"><b>직접 입력</b><em>1 ~ 29m, 30m 이상은 도매 상담</em></div>' +
        '<span class="stepper">' +
          '<button type="button" id="filmMinus" aria-label="길이 줄이기">−</button>' +
          '<input type="number" inputmode="numeric" min="1" max="100" value="' + t.m + '" id="filmM" aria-label="길이(m)">' +
          '<button type="button" id="filmPlus" aria-label="길이 늘리기">+</button>' +
        '</span>' +
      '</div>' +
      '<div class="spec">' +
        '<h3>공정 스펙</h3>' +
        '<dl>' +
          '<div><dt>폭</dt><dd>60cm 풀폭 (인쇄 폭 58cm)</dd></div>' +
          '<div><dt>최소</dt><dd>1m (1m 안에 도안 여러 개 가능)</dd></div>' +
          '<div><dt>마감</dt><dd>핫멜트 파우더 열처리, 장마다 검수</dd></div>' +
          '<div><dt>포장</dt><dd>커팅 없이 롤 그대로 지관통 출고</dd></div>' +
          '<div><dt>출고</dt><dd>파일 확정 시간 기준 당일·익일</dd></div>' +
          '<div><dt>배송비</dt><dd>5,000원 별도</dd></div>' +
        '</dl>' +
      '</div>';

    var btn = $("sheetOrder");
    if (t.quote){
      $("sheetSumLabel").textContent = "합계 " + t.m + "m";
      $("sheetSum").textContent = "상담 견적";
      $("sheetSub").textContent = "30m 이상은 수량과 원단을 보고 도매로 안내합니다";
      btn.textContent = "카카오톡으로 상담";
      btn.disabled = false;
      btn.onclick = function(){ window.open(KAKAO, "_blank", "noopener"); };
    } else {
      $("sheetSumLabel").textContent = "합계 " + t.m + "m";
      $("sheetSum").textContent = won(t.total);
      $("sheetSub").textContent = won(t.subtotal) + " + 배송비 " + won(t.ship);
      btn.textContent = "주문서 작성 " + won(t.total);
      btn.disabled = false;
      btn.onclick = function(){ orderFilm(); };
    }

    Array.prototype.forEach.call($("sheetOpts").querySelectorAll("[data-fm]"), function(b){
      b.addEventListener("click", function(){ state.film.m = int(b.getAttribute("data-fm")); renderFilm(); });
    });
    $("filmMinus").addEventListener("click", function(){ state.film.m = Math.max(1, int(state.film.m) - 1); renderFilm(); });
    $("filmPlus").addEventListener("click", function(){ state.film.m = Math.min(100, int(state.film.m) + 1); renderFilm(); });
    $("filmM").addEventListener("change", function(e){
      state.film.m = Math.min(100, Math.max(1, int(e.target.value)));
      renderFilm();
    });
  }

  function renderSpecial(){
    var uses = ["전판 원단", "유니폼, 모자, 가방", "3D, 렌티큘러", "봉제 연결"];
    var chips = uses.map(function(u){
      return chip(u, "", state.special.use === u, 'data-use="' + u + '"');
    }).join("");

    $("sheetOpts").innerHTML =
      '<div class="opt">' +
        '<div class="opt-h"><b>용도</b><em>도안과 원단을 확인한 뒤 견적합니다</em></div>' +
        '<div class="chips">' + chips + '</div>' +
      '</div>' +
      '<div class="spec">' +
        '<h3>공정 스펙</h3>' +
        '<dl>' +
          '<div><dt>최대 폭</dt><dd>180cm 광폭</dd></div>' +
          '<div><dt>원단</dt><dd>폴리에스터, 코팅 원단</dd></div>' +
          '<div><dt>한계</dt><dd>흰 잉크가 없어 검정과 네이비에는 쓸 수 없습니다</dd></div>' +
          '<div><dt>견적</dt><dd>도안 면적과 원단 실측 후</dd></div>' +
          '<div><dt>납기</dt><dd>프로젝트별 협의</dd></div>' +
        '</dl>' +
        '<p class="small">어두운 원단은 DTF로 안내합니다. 원단 이름과 도안 원본, 수량을 보내 주시면 재서 답을 드립니다. 견적서 폼으로 보내셔도 됩니다.</p>' +
        '<p style="margin-top:10px"><a class="btn btn-line btn-sm" href="' + FORM + '" target="_blank" rel="noopener">견적서 폼으로 보내기</a></p>' +
      '</div>';

    $("sheetSumLabel").textContent = "견적";
    $("sheetSum").textContent = "실측 후 안내";
    $("sheetSub").textContent = "도안 면적과 원단에 따라 달라집니다";
    var btn = $("sheetOrder");
    btn.textContent = "견적 요청 문구 복사";
    btn.disabled = false;
    btn.onclick = function(){ quoteSpecial(); };

    Array.prototype.forEach.call($("sheetOpts").querySelectorAll("[data-use]"), function(b){
      b.addEventListener("click", function(){ state.special.use = b.getAttribute("data-use"); renderSpecial(); });
    });
  }

  /* ---------------- 시트 열기/닫기 ---------------- */
  var sheet = $("sheet");
  var lastFocus = null;

  function paint(key){
    var d = PRODUCTS[key];
    if (!d) return;
    $("sheetKicker").textContent = d.kicker;
    $("sheetEn").textContent = d.en;
    $("sheetTitle").textContent = d.title;
    $("sheetDesc").textContent = d.desc;
    $("sheetImg").src = d.img;
    $("sheetImg").alt = d.imgAlt;
    $("sheetImg").classList.toggle("is-portrait", !!d.portrait);
    $("sheetCap").textContent = d.cap;
    $("sheetFrom").textContent = d.from ? won(d.from) + "부터" : "실측 후 견적";
    $("sheetFromSub").textContent = d.fromSub;
    var btn = $("sheetOrder");
    btn.onclick = null;
    paintThumbs(d);

    if (key === "tee") renderTee();
    else if (key === "press") renderPress();
    else if (key === "film") renderFilm();
    else renderSpecial();
  }

  var THUMBS = {
    tee: ["assets/real/print-detail.jpg", "assets/real/press-160.jpg"],
    press: ["assets/real/hero-taegukgi.jpg", "assets/real/print-detail.jpg"],
    film: ["assets/real/printer-wide.jpg", "assets/real/powder-line.jpg"],
    special: ["assets/real/gangsheet-film.jpg", "assets/real/printer-wide.jpg"]
  };

  function paintThumbs(d){
    var box = $("sheetThumbs");
    if (!box) return;
    var list = THUMBS[state.key] || [];
    box.innerHTML = list.map(function(src, i){
      return '<button type="button" data-thumb="' + src + '" aria-label="사진 ' + (i + 2) + ' 보기">' +
        '<img src="' + src + '" alt="' + d.title + ' 관련 실사" loading="lazy"></button>';
    }).join("");
    Array.prototype.forEach.call(box.querySelectorAll("[data-thumb]"), function(b){
      b.addEventListener("click", function(){
        var main = $("sheetImg");
        var old = main.getAttribute("src");
        main.src = b.getAttribute("data-thumb");
        b.setAttribute("data-thumb", old);
        b.querySelector("img").src = old;
      });
    });
  }

  function showSheet(key, fromHash){
    if (!PRODUCTS[key]) return;
    if (!sheet.classList.contains("on")) lastFocus = document.activeElement;
    state.key = key;
    paint(key);
    sheet.classList.add("on");
    sheet.setAttribute("aria-hidden", "false");
    document.body.classList.add("lock");
    $("sheetScroll").scrollTop = 0;
    if (!fromHash){
      try { history.pushState({product:key}, "", "#product=" + key); } catch(e){ location.hash = "product=" + key; }
    }
    closeDrawer();
    setTimeout(function(){ $("sheetScroll").focus({preventScroll:true}); }, 40);
  }

  function hideSheet(){
    if (!sheet.classList.contains("on")) return;
    sheet.classList.remove("on");
    sheet.setAttribute("aria-hidden", "true");
    document.body.classList.remove("lock");
    if (lastFocus && lastFocus.focus){ try { lastFocus.focus({preventScroll:true}); } catch(e){} }
  }

  function closeSheet(){
    if ((location.hash || "").indexOf("#product=") === 0){
      try { history.replaceState(null, "", location.pathname + location.search + "#products"); }
      catch(e){ location.hash = "products"; }
    }
    hideSheet();
  }

  sheet.addEventListener("click", function(e){
    if (e.target.closest("[data-sheet-close]")) closeSheet();
  });
  /* 해시 라우팅: #product=tee */
  function route(){
    var h = location.hash || "";
    var m = h.match(/^#product=([a-z]+)$/);
    if (m){ showSheet(m[1], true); }
    else { hideSheet(); }
  }
  window.addEventListener("hashchange", route);

  /* 카드 링크는 해시로 열리므로, 같은 상품을 다시 눌러도 열리도록 */
  document.addEventListener("click", function(e){
    var a = e.target.closest ? e.target.closest('a[href^="#product="]') : null;
    if (!a) return;
    var key = a.getAttribute("href").replace("#product=", "");
    if (state.key === key && sheet.classList.contains("on")){
      e.preventDefault();
      $("sheetScroll").scrollTop = 0;
    }
  });
  document.addEventListener("keydown", function(e){
    if (e.key === "Escape" && sheet.classList.contains("on")) closeSheet();
  });

  /* ---------------- 사례 확대 ---------------- */
  var lb = $("lb");
  document.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("[data-shot]") : null;
    if (!b) return;
    $("lbImg").src = b.getAttribute("data-shot");
    $("lbImg").alt = b.getAttribute("data-cap") || "";
    $("lbCap").textContent = b.getAttribute("data-cap") || "";
    $("lbSpec").textContent = b.getAttribute("data-spec") || "";
    lb.classList.add("on");
    document.body.classList.add("lock");
    $("lbClose").focus({preventScroll:true});
  });
  function closeLb(){ lb.classList.remove("on"); document.body.classList.remove("lock"); }
  $("lbClose").addEventListener("click", closeLb);
  lb.addEventListener("click", function(e){ if (e.target === lb) closeLb(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape") closeLb(); });

  /* ---------------- 시작 ---------------- */
  route();
})();
