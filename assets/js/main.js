/* ЛІВАДА — інтерактив сайту. Без залежностей. */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $  = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------------------------------------------------------------- Шапка */
  var header = $('.header');
  var burger = $('.burger');
  var nav    = $('.nav');

  function onScrollHeader() {
    if (!header) return;
    header.classList.toggle('is-stuck', window.scrollY > 40);
  }
  onScrollHeader();
  window.addEventListener('scroll', onScrollHeader, { passive: true });

  if (burger && nav) {
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      burger.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', String(open));
    });
    $$('.nav__link', nav).forEach(function (a) {
      a.addEventListener('click', function () {
        nav.classList.remove('is-open');
        burger.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ------------------------------------------------------ М'яка поява */
  var revealed = $$('[data-reveal]');
  if (!('IntersectionObserver' in window) || reduced) {
    revealed.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    revealed.forEach(function (el) { io.observe(el); });
  }

  /* ------------------------------------------- Підключення відеофайлів
     Кожен <video data-src="..."> пробує завантажитись. Якщо файлу ще немає —
     лишається художня заглушка, і сторінка виглядає закінченою. */
  function mountVideo(video) {
    var slot = video.parentElement;
    var src  = video.getAttribute('data-src');
    if (!src) return;

    var settled = false;
    function ok() {
      if (settled) return;
      settled = true;
      slot.classList.add('is-ready');
      slot.classList.remove('is-missing');
      // Safari іноді не стартує автоплей сам (Low Power Mode, налаштування сайту).
      // Просимо явно; відмова не страшна — лишиться перший кадр.
      if (video.hasAttribute('autoplay')) {
        var started = video.play();
        if (started && started.catch) started.catch(function () {});
      }
    }
    function fail() {
      if (settled) return;
      settled = true;
      slot.classList.add('is-missing');
    }

    video.addEventListener('loadeddata', ok, { once: true });
    video.addEventListener('error', fail, { once: true });
    video.src = src;
    video.load();
    setTimeout(function () { if (video.readyState < 2) fail(); }, 4000);
  }
  $$('video[data-src]').forEach(mountVideo);

  /* ------------------------------------------------------- Scroll scrub
     Секція заввишки 200–250vh, всередині — прилипла сцена на 100vh.
     Позиція скролу керує часом відео (з м'яким наздоганянням). */
  $$('[data-scrub]').forEach(function (section) {
    var stage    = $('[data-scrub-stage]', section);
    if (!stage) return;
    var video    = $('video', stage);
    var bar      = $('.scrub__progress i, .hero__progress i', section);
    var pct      = $('[data-scrub-pct]', section);
    var progress = 0, target = 0, raf = null;

    function compute() {
      var rect  = section.getBoundingClientRect();
      var total = section.offsetHeight - window.innerHeight;
      if (total <= 0) return 0;
      var p = (-rect.top) / total;
      return Math.min(1, Math.max(0, p));
    }

    function paint() {
      progress += (target - progress) * (reduced ? 1 : 0.12);
      if (Math.abs(target - progress) < 0.0005) progress = target;

      if (bar) bar.style.width = (progress * 100).toFixed(2) + '%';
      if (pct) pct.textContent = Math.round(progress * 100) + '%';

      if (video && video.readyState >= 1 && isFinite(video.duration) && video.duration > 0) {
        var t = progress * video.duration;
        if (Math.abs(video.currentTime - t) > 0.01) {
          try { video.currentTime = t; } catch (e) { /* браузер ще не готовий шукати */ }
        }
      }

      if (progress !== target) { raf = requestAnimationFrame(paint); }
      else { raf = null; }
    }

    function kick() {
      target = compute();
      if (raf === null) raf = requestAnimationFrame(paint);
    }

    if (video) { video.pause(); video.removeAttribute('autoplay'); }
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick);
    kick();
  });

  /* ------------------------------------------------------ Фільтр списку */
  var board = $('[data-units]');
  if (board) {
    var cards   = $$('.unit', board);
    var counter = $('[data-count]');
    var empty   = $('.units-empty');
    var state   = { beds: 'all', price: 'all', free: false };

    function apply() {
      var shown = 0;
      cards.forEach(function (card) {
        var beds  = card.getAttribute('data-beds');
        var price = parseInt(card.getAttribute('data-price'), 10);
        var free  = card.getAttribute('data-free') === '1';

        var okBeds  = state.beds === 'all' || beds === state.beds;
        var okFree  = !state.free || free;
        var okPrice = true;
        if (state.price === 'lo')  okPrice = price < 2800;
        if (state.price === 'mid') okPrice = price >= 2800 && price < 3600;
        if (state.price === 'hi')  okPrice = price >= 3600;

        var visible = okBeds && okFree && okPrice;
        card.classList.toggle('is-hidden', !visible);
        if (visible) shown++;
      });
      if (counter) counter.textContent = shown === 0
        ? 'Нічого не знайдено'
        : 'Показано ' + shown + ' з ' + cards.length;
      if (empty) empty.style.display = shown === 0 ? 'block' : 'none';
    }

    $$('[data-beds-filter] .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        $$('[data-beds-filter] .chip').forEach(function (c) { c.classList.remove('is-active'); });
        chip.classList.add('is-active');
        state.beds = chip.getAttribute('data-value');
        apply();
      });
    });

    var priceSel = $('[data-price-filter]');
    if (priceSel) priceSel.addEventListener('change', function () { state.price = priceSel.value; apply(); });

    var freeBox = $('[data-free-filter]');
    if (freeBox) freeBox.addEventListener('change', function () { state.free = freeBox.checked; apply(); });

    apply();
  }

  /* --------------------------------------------------- Календар вільних дат */
  var MONTHS = ['січень','лютий','березень','квітень','травень','червень',
                'липень','серпень','вересень','жовтень','листопад','грудень'];
  var DOW = ['пн','вт','ср','чт','пт','сб','нд'];

  /* Зайняті дати демонстраційні. Тут під'єднується реальний календар (iCal / PMS). */
  var BUSY = ['2026-09-04','2026-09-05','2026-09-06','2026-09-12','2026-09-13',
              '2026-09-19','2026-09-20','2026-09-21','2026-09-27',
              '2026-10-02','2026-10-03','2026-10-04','2026-10-11','2026-10-12',
              '2026-10-17','2026-10-18','2026-10-24','2026-10-25','2026-10-31'];

  function key(y, m, d) {
    return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  function renderMonth(host, year, month, today) {
    var first  = new Date(year, month, 1);
    var lead   = (first.getDay() + 6) % 7;           /* тиждень з понеділка */
    var days   = new Date(year, month + 1, 0).getDate();

    var head = '<div class="cal__mh">' + MONTHS[month] + ' ' + year + '</div>';
    var grid = '<div class="cal__grid">' +
      DOW.map(function (d) { return '<div class="cal__dow">' + d + '</div>'; }).join('');

    for (var i = 0; i < lead; i++) grid += '<div class="cal__d cal__d--empty"></div>';
    for (var d = 1; d <= days; d++) {
      var date = new Date(year, month, d);
      var cls  = 'cal__d ';
      if (date < today)                      cls += 'cal__d--past';
      else if (BUSY.indexOf(key(year, month, d)) > -1) cls += 'cal__d--busy';
      else                                   cls += 'cal__d--free';
      grid += '<div class="' + cls + '">' + d + '</div>';
    }
    grid += '</div>';
    host.innerHTML = head + grid;
  }

  var calHost = $('[data-calendar]');
  if (calHost) {
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (var k = 0; k < 2; k++) {
      var box = document.createElement('div');
      box.className = 'cal__m';
      var m = now.getMonth() + k, y = now.getFullYear();
      if (m > 11) { m -= 12; y += 1; }
      renderMonth(box, y, m, today);
      calHost.appendChild(box);
    }
  }

  /* ------------------------------------------------- Мінімальні дати в полях */
  var iso = new Date().toISOString().slice(0, 10);
  $$('input[type="date"]').forEach(function (input) {
    if (!input.min) input.min = iso;
  });

  /* --------------------------------------------------- Розрахунок вартості */
  var calc = $('[data-calc]');
  if (calc) {
    var rate    = parseInt(calc.getAttribute('data-rate'), 10);
    var fee     = parseInt(calc.getAttribute('data-fee'), 10) || 0;
    var inEl    = $('[data-calc-in]', calc);
    var outEl   = $('[data-calc-out]', calc);
    var nightsEl= $('[data-calc-nights]', calc);
    var sumEl   = $('[data-calc-sum]', calc);
    var totalEl = $('[data-calc-total]', calc);

    function money(n) { return n.toLocaleString('uk-UA').replace(/ /g, ' ') + ' ₴'; }

    function recalc() {
      var a = inEl && inEl.value ? new Date(inEl.value) : null;
      var b = outEl && outEl.value ? new Date(outEl.value) : null;
      var nights = 0;
      if (a && b && b > a) nights = Math.round((b - a) / 86400000);
      if (nights === 0) nights = 3;                       /* показуємо приклад на 3 ночі */

      if (nightsEl) nightsEl.textContent = money(rate) + ' × ' + nights + ' ' +
        (nights === 1 ? 'ніч' : (nights < 5 ? 'ночі' : 'ночей'));
      if (sumEl)   sumEl.textContent   = money(rate * nights);
      if (totalEl) totalEl.textContent = money(rate * nights + fee);
    }
    [inEl, outEl].forEach(function (el) { if (el) el.addEventListener('change', recalc); });
    recalc();
  }

  /* ------------------------------------------------------------- Форми */
  $$('form[data-confirm]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = $('.form__ok', form) || $(form.getAttribute('data-confirm'));
      if (ok) {
        ok.classList.add('is-on');
        ok.setAttribute('role', 'status');
        ok.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      }
      form.reset();
      if (calc) { var ev = new Event('change'); }
    });
  });

  /* Віджет у hero веде до секції бронювання з перенесеними датами. */
  var availForm = $('[data-avail]');
  if (availForm) {
    availForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var to = $('#booking');
      var from = new FormData(availForm);
      ['checkin', 'checkout', 'guests'].forEach(function (name) {
        var target = document.querySelector('#booking [name="' + name + '"]');
        if (target && from.get(name)) target.value = from.get(name);
      });
      if (to) to.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    });
  }

  /* Рік у підвалі */
  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
