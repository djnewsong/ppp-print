/* ============================================================
   PPP 단가 단일 소스
   ------------------------------------------------------------
   화면 문구와 계산기, 갱시트 빌더, 주문 모달이 모두 이 파일 하나를
   봅니다. 단가를 바꿀 때는 아래 PPP_PRICES 안의 숫자만 고치세요.
   index.html, builder.html 이 이 파일을 불러 씁니다.

   쓰는 법
     PPPprice.film(2)                       -> 18000
     PPPprice.filmNeedsQuote(30)            -> true
     PPPprice.press('a4', 10)               -> {unit:5500, total:55000}
     PPPprice.tee(30, true)                 -> {unit:11500, back:3000, total:435000}
     PPPprice.total([{sku:'film', qty:2}])  -> {lines:[...], subtotal, ship, total}
   ============================================================ */
(function(){
  "use strict";
  if (window.PPPprice) return;

  var P = {
    vatIncluded: true,
    currency: 'KRW',
    locale: 'ko-KR',

    film: {
      widthCm: 60,
      printableCm: 58,
      minM: 1,
      /* 확정 단가. 표에 없는 길이는 1m 값의 합으로 계산합니다. */
      table: { 1: 9000, 5: 42500, 10: 80000 },
      wholesaleMinM: 30,
      ship: 5000
    },

    press: {
      minQty: 5,
      /* [5~9, 10~29, 30 이상] */
      loc: {
        chest: { name: '왼가슴, 소매', size: '10 × 10cm', unit: [4000, 3500, 3000] },
        a4:    { name: '앞판 A4',      size: '21 × 28cm', unit: [6500, 5500, 5000] },
        a3:    { name: '등판 A3',      size: '28 × 42cm', unit: [8500, 7500, 6500] }
      },
      ship: null,            /* 왕복 배송비 별도 */
      leadDays: 2
    },

    tee: {
      minQty: 10,
      tiers: [{ min: 100, unit: 10500 }, { min: 30, unit: 11500 }, { min: 10, unit: 12500 }],
      backAdd: 3000,
      ship: 5000,
      leadDays: [4, 5]
    },

    paper: {
      widthCm: 180,
      priceFrom: null       /* 아버지 확인 전. 숫자가 정해지면 여기에만 넣습니다. */
    },

    ship: {
      domesticFilm: 5000,
      domesticTee: 5000,
      freeOver: 0
    },

    lead: {
      filmCutoffHour: 14,
      filmSameDay: true
    }
  };

  function int(n){
    var v = parseInt(n, 10);
    return isNaN(v) ? 0 : v;
  }

  function won(n){
    if (n === null || n === undefined || n === '') return '확인 후 안내';
    return Math.round(n).toLocaleString('ko-KR') + '원';
  }

  /* 필름: 1m 9,000 / 5m 42,500 / 10m 80,000.
     그 사이는 10m 묶음 + 5m 묶음 + 1m로 더하고, 10m 값을 넘지 않게 합니다.
     30m 이상 도매는 filmNeedsQuote()가 참이므로 상담으로 보냅니다. */
  function film(m){
    m = int(m);
    if (m <= 0) return 0;
    if (P.film.table[m]) return P.film.table[m];
    var base = Math.floor(m / 10) * P.film.table[10];
    var rem = m % 10;
    if (rem >= 5) { base += P.film.table[5]; rem -= 5; }
    base += rem * P.film.table[1];
    return Math.min(base, P.film.table[10] * Math.ceil(m / 10));
  }

  function filmNeedsQuote(m){ return int(m) >= P.film.wholesaleMinM; }

  /* 프레스: 위치와 수량 구간. 5장 미만은 5장 값 */
  function press(loc, qty){
    var L = P.press.loc[loc] || P.press.loc.a4;
    qty = Math.max(P.press.minQty, int(qty));
    var i = qty >= 30 ? 2 : (qty >= 10 ? 1 : 0);
    var unit = L.unit[i];
    return { loc: loc, name: L.name, size: L.size, qty: qty, unit: unit, total: unit * qty, tier: i };
  }

  /* 완성티: 10장부터, 뒤판 추가 */
  function tee(qty, back){
    qty = Math.max(P.tee.minQty, int(qty));
    var unit = P.tee.tiers[P.tee.tiers.length - 1].unit;
    for (var i = 0; i < P.tee.tiers.length; i++){
      if (qty >= P.tee.tiers[i].min) { unit = P.tee.tiers[i].unit; break; }
    }
    var add = back ? P.tee.backAdd : 0;
    return { qty: qty, unit: unit, back: add, total: (unit + add) * qty };
  }

  function lineLabel(line){
    if (!line) return '';
    if (line.sku === 'film') return '필름 60cm × ' + Math.max(1, int(line.qty)) + 'm';
    if (line.sku === 'press'){
      var L = P.press.loc[line.loc] || P.press.loc.a4;
      return '프레스 ' + L.name + ' ' + press(line.loc, line.qty).qty + '장';
    }
    if (line.sku === 'tee') return '완성티 ' + tee(line.qty, line.back).qty + '장' + (line.back ? ' (뒤판 포함)' : '');
    if (line.sku === 'paper') return '종이 승화전사 ' + (line.note || '실측 후 견적');
    return line.label || line.sku;
  }

  function lineUnit(line){
    if (line.sku === 'film'){
      var m = Math.max(1, int(line.qty));
      if (filmNeedsQuote(m)) return '30m 이상은 상담 견적';
      return m < 5 ? (won(P.film.table[1]) + ' × ' + m + 'm') : (m + 'm 묶음 ' + won(film(m)));
    }
    if (line.sku === 'press'){
      var p = press(line.loc, line.qty);
      return won(p.unit) + ' × ' + p.qty + '장';
    }
    if (line.sku === 'tee'){
      var t = tee(line.qty, line.back);
      return won(t.unit + t.back) + ' × ' + t.qty + '장';
    }
    return '실측 후 견적';
  }

  /* 주문 한 건 계산. lines: [{sku, qty, loc, back}] */
  function total(lines){
    var out = [], subtotal = 0, ship = 0, needsQuote = false;
    (lines || []).forEach(function(line){
      if (!line) return;
      var amount = 0;
      if (line.sku === 'film'){
        var m = Math.max(1, int(line.qty));
        if (filmNeedsQuote(m)){
          needsQuote = true;
        } else {
          amount = film(m);
          if (P.film.ship && !ship) ship = P.film.ship;
        }
      } else if (line.sku === 'press'){
        amount = press(line.loc, line.qty).total;
      } else if (line.sku === 'tee'){
        amount = tee(line.qty, line.back).total;
        if (P.tee.ship && !ship) ship = P.tee.ship;
      } else {
        needsQuote = true;
      }
      subtotal += amount;
      out.push({ k: lineLabel(line), v: lineUnit(line), amount: amount });
    });
    if (P.ship.freeOver && subtotal >= P.ship.freeOver) ship = 0;
    return {
      lines: out,
      subtotal: subtotal,
      ship: ship,
      total: needsQuote ? null : subtotal + ship,
      needsQuote: needsQuote
    };
  }

  /* 주문서 영수증 행. 배송비가 따로인 상품은 그렇게 적습니다. */
  function receiptRows(lines){
    var q = total(lines);
    var rows = q.lines.map(function(l){ return { k: l.k, v: l.v }; });
    var hasPress = (lines || []).some(function(l){ return l.sku === 'press'; });
    if (q.ship) rows.push({ k: '배송비', v: won(q.ship) });
    else if (hasPress) rows.push({ k: '배송비', v: '왕복 배송비 별도' });
    return { rows: rows, q: q };
  }

  window.PPP_PRICES = P;
  window.PPPprice = {
    prices: P,
    film: film,
    filmNeedsQuote: filmNeedsQuote,
    press: press,
    tee: tee,
    total: total,
    receiptRows: receiptRows,
    lineLabel: lineLabel,
    lineUnit: lineUnit,
    won: won
  };
})();
