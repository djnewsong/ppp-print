/* ============================================================
   PPP 사이트 동작
   카테고리 라우팅(해시), 모바일 메뉴, 실시간 견적 계산기
   ============================================================ */
(function(){
  "use strict";

  /* ---------------- 카테고리 라우팅 ---------------- */
  var VIEWS = ["home","film","press","special","quote"];
  var TITLES = {
    home:"PPP | 60cm 풀폭 DTF 필름, 프레스 임가공, 완성티",
    film:"DTF 필름 | PPP",
    press:"프레스 임가공·완성티 | PPP",
    special:"180cm 승화·스페셜 | PPP",
    quote:"실시간 견적·FAQ | PPP"
  };
  /* 예전 페이지의 앵커로 들어온 링크를 새 카테고리로 받아 줍니다 */
  var LEGACY = {
    top:"home", studio:"home", edge:"film", why:"film", process:"film",
    price:"quote", files:"quote", faq:"quote", contact:"quote",
    garment:"press", tee:"press", lineup:"special"
  };

  var views = {};
  Array.prototype.forEach.call(document.querySelectorAll("[data-view]"), function(v){
    views[v.getAttribute("data-view")] = v;
  });
  var navLinks = Array.prototype.slice.call(document.querySelectorAll("[data-nav]"));
  var current = null;

  function setNav(name){
    navLinks.forEach(function(t){
      if (t.getAttribute("data-nav") === name) t.setAttribute("aria-current","page");
      else t.removeAttribute("aria-current");
    });
  }

  function show(name){
    if (!views[name]) name = "home";
    Object.keys(views).forEach(function(k){
      views[k].classList.toggle("is-on", k === name);
    });
    setNav(name);
    document.title = TITLES[name] || TITLES.home;
    current = name;
    window.scrollTo({top:0, left:0, behavior:"auto"});
    revealScan();
  }

  function route(){
    var h = (location.hash || "").replace(/^#/,"");
    if (!h) h = "home";
    var name = VIEWS.indexOf(h) >= 0 ? h : LEGACY[h];
    show(name || "home");
  }

  window.addEventListener("hashchange", route);

  /* 같은 탭을 다시 누르면 맨 위로 */
  document.addEventListener("click", function(e){
    var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var id = a.getAttribute("href").slice(1);
    var name = VIEWS.indexOf(id) >= 0 ? id : LEGACY[id];
    if (!name) return;
    closeDrawer();
    if (current === name && VIEWS.indexOf(id) >= 0){
      e.preventDefault();
      window.scrollTo({top:0, left:0, behavior:"smooth"});
      if (history.replaceState) history.replaceState(null, "", "#" + id);
    }
  });

  /* ---------------- 헤더, 모바일 메뉴 ---------------- */
  var hd = document.getElementById("hd");
  var burger = document.getElementById("burger");
  var drawer = document.getElementById("drawer");

  function closeDrawer(){
    if (!drawer || !burger) return;
    drawer.classList.remove("on");
    burger.setAttribute("aria-expanded","false");
    burger.setAttribute("aria-label","메뉴 열기");
  }
  function toggleDrawer(){
    if (!drawer || !burger) return;
    var on = !drawer.classList.contains("on");
    drawer.classList.toggle("on", on);
    burger.setAttribute("aria-expanded", on ? "true" : "false");
    burger.setAttribute("aria-label", on ? "메뉴 닫기" : "메뉴 열기");
  }
  if (burger) burger.addEventListener("click", toggleDrawer);
  document.addEventListener("keydown", function(e){ if (e.key === "Escape") closeDrawer(); });
  window.addEventListener("resize", function(){ if (window.innerWidth > 1020) closeDrawer(); });

  function onScroll(){
    if (!hd) return;
    hd.classList.toggle("solid", window.scrollY > 12);
  }
  window.addEventListener("scroll", onScroll, {passive:true});
  onScroll();

  /* ---------------- 등장 애니메이션 ---------------- */
  var obs = null;
  if ("IntersectionObserver" in window){
    obs = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (en.isIntersecting){ en.target.classList.add("in"); obs.unobserve(en.target); }
      });
    }, {rootMargin:"0px 0px -8% 0px", threshold:.06});
  }
  function revealScan(){
    var list = document.querySelectorAll(".rv:not(.in)");
    Array.prototype.forEach.call(list, function(el){
      if (obs) obs.observe(el); else el.classList.add("in");
    });
  }
  revealScan();

  /* ---------------- 견적 계산기 ---------------- */
  /* 단가는 assets/pricing.js 하나만 봅니다. */
  var el = function(id){ return document.getElementById(id); };
  var PRICE = window.PPPprice || null;
  var won = function(n){ return PRICE ? PRICE.won(n) : Math.round(n).toLocaleString("ko-KR") + "원"; };

  if (PRICE){
    /* 화면에 박혀 있는 단가도 같은 소스에서 채웁니다 */
    var P = PRICE.prices;
    var setTx = function(id, tx){ var e = el(id); if (e) e.textContent = tx; };
    setTx("p-film-1", won(P.film.table[1]));
    setTx("p-press-a4", "5~9장 " + won(P.press.loc.a4.unit[0]));
    setTx("p-press-chest", "5~9장 " + won(P.press.loc.chest.unit[0]));
    setTx("p-press-a3", "5~9장 " + won(P.press.loc.a3.unit[0]));
    setTx("hint-film-price", "5m " + won(P.film.table[5]) + ", 10m " + won(P.film.table[10]));
  }

  if (el("rc-total") && PRICE){
    var state = { tab:"film", film:"m", press:"a4", tee:"tee", qty:{film:1, press:10, tee:20} };

    Array.prototype.forEach.call(document.querySelectorAll(".ctab"), function(t){
      t.addEventListener("click", function(){
        Array.prototype.forEach.call(document.querySelectorAll(".ctab"), function(x){ x.setAttribute("aria-selected","false"); });
        t.setAttribute("aria-selected","true");
        Array.prototype.forEach.call(document.querySelectorAll(".panel"), function(p){ p.classList.remove("on"); });
        var panel = el("p-" + t.dataset.tab);
        if (panel) panel.classList.add("on");
        state.tab = t.dataset.tab;
        render();
      });
    });

    function bindOpts(groupId, key){
      var box = el(groupId);
      if (!box) return;
      box.addEventListener("click", function(e){
        var b = e.target.closest(".opt");
        if (!b || b.dataset.key === "none" || b.dataset.key === "tee2") return;
        Array.prototype.forEach.call(box.querySelectorAll(".opt"), function(o){ o.setAttribute("aria-pressed","false"); });
        b.setAttribute("aria-pressed","true");
        state[key] = b.dataset.key;
        render();
      });
    }
    bindOpts("film-opts","film");
    bindOpts("press-opts","press");

    Array.prototype.forEach.call(document.querySelectorAll("[data-step]"), function(btn){
      btn.addEventListener("click", function(){
        var input = el(btn.dataset.target);
        if (!input) return;
        var step = parseInt(btn.dataset.step,10);
        var v = (parseInt(input.value,10) || 0) + step;
        var min = parseInt(input.min,10), max = parseInt(input.max,10);
        v = Math.min(max, Math.max(min, v));
        input.value = v;
        syncQty(input.id, v);
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll(".stepper input"), function(input){
      input.addEventListener("input", function(){
        var v = parseInt(input.value,10) || 0;
        var max = parseInt(input.max,10);
        if (v > max) v = max;
        syncQty(input.id, v);
      });
      input.addEventListener("blur", function(){
        var min = parseInt(input.min,10), max = parseInt(input.max,10);
        var v = Math.min(max, Math.max(min, parseInt(input.value,10) || min));
        input.value = v;
        syncQty(input.id, v);
      });
    });
    function syncQty(id, v){
      if (id === "q-film") state.qty.film = v;
      if (id === "q-press") state.qty.press = v;
      if (id === "q-tee") state.qty.tee = v;
      render();
    }

    function currentLines(){
      if (state.tab === "press") return [{sku:"press", loc:state.press, qty:state.qty.press}];
      if (state.tab === "tee") return [{sku:"tee", qty:state.qty.tee}];
      return [{sku:"film", qty:state.qty.film}];
    }

    function render(){
      var lines = currentLines();
      var r = PRICE.receiptRows(lines);
      var q = r.q, note = "";

      if (state.tab === "film"){
        var m = Math.max(1, state.qty.film);
        if (m < 5) note = "부가세 포함. 5m부터 1m당 값이 내려갑니다. 배송비 " + won(PRICE.prices.film.ship) + " 별도.";
        else if (m < 10) note = "10m " + won(PRICE.prices.film.table[10]) + "입니다. 배송비 " + won(PRICE.prices.film.ship) + " 별도.";
        else if (m < 30) note = "10m 이상은 1m당 " + won(PRICE.prices.film.table[10] / 10) + "입니다. 부가세 포함, 배송비 " + won(PRICE.prices.film.ship) + " 별도.";
        else note = "30m 이상은 도매 견적으로 안내합니다. 수량과 원단을 알려 주시면 바로 계산해 드립니다.";
        if (q.needsQuote) note = "30m 이상은 도매 견적으로 안내합니다. 카카오톡으로 수량을 알려 주세요.";
      }

      if (state.tab === "press"){
        var p = PRICE.press(state.press, state.qty.press);
        var next = p.tier < 2 ? PRICE.prices.press.loc[state.press].unit[p.tier + 1] : null;
        var nextQty = p.tier < 2 ? (p.tier === 0 ? 10 : 30) : null;
        note = next
          ? ("지금 장당 " + won(p.unit) + ". " + nextQty + "장부터 " + won(next) + "으로 내려갑니다.")
          : "가장 낮은 구간입니다. 부가세 포함, 왕복 배송비 별도.";
      }

      if (state.tab === "tee"){
        var t = PRICE.tee(state.qty.tee, false);
        var nextT = t.unit === 12500 ? { min: 30, unit: 11500 } : (t.unit === 11500 ? { min: 100, unit: 10500 } : null);
        note = nextT
          ? ("지금 장당 " + won(t.unit) + ". " + nextT.min + "장부터 " + won(nextT.unit) + "입니다. 납기 4~5영업일.")
          : "가장 낮은 구간입니다. 납기 4~5영업일.";
      }

      var first = r.rows[0] || { k:"", v:"" };
      el("rc-item").textContent = first.k;
      el("rc-unit").textContent = first.v;
      el("rc-ship").textContent = q.ship ? won(q.ship) : "별도";
      el("rc-total").textContent = q.total == null ? "상담 견적" : won(q.total);
      el("rc-note").textContent = note;

      window.__quoteLines = lines;
      window.__quote = q.total == null
        ? (first.k + " = 30m 이상 도매 상담 견적")
        : (first.k + " / " + first.v + " = " + won(q.total) + (q.ship ? " (배송비 포함)" : " (배송비 별도)"));
    }

    var copyBtn = el("rc-copy");
    if (copyBtn) copyBtn.addEventListener("click", function(){
      var text = window.__quote || "";
      var done = function(){
        var tt = el("toast");
        if (!tt) return;
        tt.textContent = "견적 문구를 복사했습니다";
        tt.classList.add("on");
        setTimeout(function(){ tt.classList.remove("on"); }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(done, done);
      } else {
        var ta = document.createElement("textarea");
        ta.value = text; document.body.appendChild(ta); ta.select();
        try{ document.execCommand("copy"); }catch(err){}
        document.body.removeChild(ta); done();
      }
    });

    render();
  }

  route();
})();
