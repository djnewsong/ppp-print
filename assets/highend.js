/* ============================================================
   PPP 홈 v4. 다듬는 동작만 모아 둡니다.
   ------------------------------------------------------------
   - 현재 보고 있는 섹션을 헤더 메뉴에 표시 (aria-current)
   - 히어로 스크롤 표시 문구 페이드
   사진 등장과 섹션 전환은 shop.css 가 맡습니다.
   요소가 없으면 조용히 넘어갑니다.
   ============================================================ */
(function () {
  "use strict";

  /* ---------- 섹션 표시 ---------- */
  var links = document.querySelectorAll('.nav a[href^="#"]');
  var pairs = [];
  Array.prototype.forEach.call(links, function (a) {
    var id = a.getAttribute("href").slice(1);
    var el = document.getElementById(id);
    if (el) pairs.push({ a: a, el: el });
  });
  if (pairs.length) {
    var tick = false;
    var spy = function () {
      tick = false;
      var line = window.scrollY + window.innerHeight * 0.42;
      var current = null;
      for (var i = 0; i < pairs.length; i++) {
        if (pairs[i].el.getBoundingClientRect().top + window.scrollY <= line) current = pairs[i];
      }
      Array.prototype.forEach.call(links, function (a) { a.removeAttribute("aria-current"); });
      if (current && window.scrollY > 40) current.a.setAttribute("aria-current", "true");
    };
    window.addEventListener("scroll", function () {
      if (!tick) { tick = true; window.requestAnimationFrame(spy); }
    }, { passive: true });
    window.addEventListener("resize", spy);
    spy();
  }

  /* ---------- 히어로 스크롤 표시 ---------- */
  var hero = document.querySelector(".hero");
  var cue = document.querySelector(".hero-cue");
  if (cue && hero) {
    var faded = false;
    window.addEventListener("scroll", function () {
      var past = window.scrollY > hero.offsetHeight * 0.25;
      if (past === faded) return;
      faded = past;
      cue.style.opacity = past ? "0" : "1";
      cue.style.transition = "opacity .6s ease";
    }, { passive: true });
  }
})();
