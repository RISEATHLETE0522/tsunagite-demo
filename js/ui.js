/*
 * ui.js — shared UI helpers rendered on every page of「つなぎ手」
 * Header/nav, footer, toasts, and small formatting utilities.
 * Brand is sourced from window.TW_BRAND (seed.js); the fallback below
 * must stay in sync with it as a single source of truth.
 */
(function () {
  'use strict';

  var BRAND = window.TW_BRAND || { name: 'つなぎ手', kana: 'Tsunagite', tagline: 'はたらく気持ちと、企業をつなぐ。' };

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Preserve author-entered line breaks when echoing user text back.
  function nl2br(s) {
    return escapeHtml(s).replace(/\n/g, '<br>');
  }

  function getParam(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
  }

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  }

  function relTime(iso) {
    if (!iso) return '';
    var d = new Date(iso).getTime();
    if (isNaN(d)) return '';
    var diff = Date.now() - d;
    var min = Math.floor(diff / 60000);
    if (min < 1) return 'たった今';
    if (min < 60) return min + '分前';
    var hr = Math.floor(min / 60);
    if (hr < 24) return hr + '時間前';
    var day = Math.floor(hr / 24);
    if (day < 30) return day + '日前';
    return formatDate(iso);
  }

  var STATUS_CLASS = {
    '募集中': 'is-open',
    '調整中': 'is-progress',
    '成立': 'is-done',
    '新規': 'is-open',
    '対応中': 'is-progress',
    '面談調整': 'is-progress',
    'マッチング成立': 'is-done',
    '見送り': 'is-muted'
  };
  function statusBadge(status) {
    var cls = STATUS_CLASS[status] || 'is-muted';
    return '<span class="badge ' + cls + '">' + escapeHtml(status) + '</span>';
  }

  var NAV = [
    { href: 'jobs.html', label: 'お仕事をさがす', page: 'jobs' },
    { href: 'offices.html', label: '事業所をさがす', page: 'offices' },
    { href: 'shindan.html', label: 'かんたん診断', page: 'shindan' },
    { href: 'guide.html', label: 'ご利用の流れ', page: 'guide' },
    { href: 'register.html', label: '登録', page: 'register' }
  ];

  function renderHeader() {
    var active = document.body.getAttribute('data-page');
    var links = NAV.map(function (n) {
      var cur = n.page === active ? ' aria-current="page"' : '';
      return '<li><a href="' + n.href + '"' + cur + '>' + escapeHtml(n.label) + '</a></li>';
    }).join('');

    var html =
      '<a class="skip-link" href="#main">本文へスキップ</a>' +
      '<div class="site-header__inner container">' +
        '<a class="brand" href="index.html" aria-label="' + escapeHtml(BRAND.name) + ' ホーム">' +
          '<span class="brand__mark" aria-hidden="true">' + brandMark() + '</span>' +
          '<span class="brand__text"><span class="brand__name">' + escapeHtml(BRAND.name) + '</span>' +
          '<span class="brand__tag">' + escapeHtml(BRAND.tagline || '') + '</span></span>' +
        '</a>' +
        '<button class="nav-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="メニューを開く">' +
          '<span></span><span></span><span></span>' +
        '</button>' +
        '<nav class="site-nav" id="site-nav" aria-label="メインメニュー">' +
          '<ul>' + links + '</ul>' +
          '<a class="btn btn--sm btn--primary" href="post-job.html">仕事を依頼する</a>' +
        '</nav>' +
      '</div>';

    var header = document.querySelector('[data-header]');
    if (header) {
      header.className = 'site-header';
      header.innerHTML = html;
      wireNavToggle(header);
    }
  }

  function brandMark() {
    // Two linked rings = 企業 と 事業所 をつなぐ
    return '<svg viewBox="0 0 40 28" width="34" height="24" role="img" aria-hidden="true">' +
      '<circle cx="14" cy="14" r="9" fill="none" stroke="currentColor" stroke-width="3.2"/>' +
      '<circle cx="26" cy="14" r="9" fill="none" stroke="var(--c-accent)" stroke-width="3.2"/>' +
      '</svg>';
  }

  function wireNavToggle(header) {
    var btn = header.querySelector('.nav-toggle');
    var nav = header.querySelector('.site-nav');
    if (!btn || !nav) return;
    function setOpen(open) {
      header.classList.toggle('nav-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
    }
    btn.addEventListener('click', function () {
      var willOpen = !header.classList.contains('nav-open');
      setOpen(willOpen);
      if (willOpen) {
        var first = nav.querySelector('a');
        if (first) setTimeout(function () { first.focus(); }, 30);
      }
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') setOpen(false);
    });
    // Escape closes the menu and returns focus to the toggle
    header.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && header.classList.contains('nav-open')) {
        setOpen(false);
        btn.focus();
      }
    });
  }

  function renderFooter() {
    var footer = document.querySelector('[data-footer]');
    if (!footer) return;
    var year = new Date().getFullYear();
    footer.className = 'site-footer';
    footer.innerHTML =
      '<div class="container site-footer__inner">' +
        '<div class="site-footer__brand">' +
          '<span class="brand__name">' + escapeHtml(BRAND.name) + '</span>' +
          '<p>' + escapeHtml(BRAND.tagline || '') + '</p>' +
          '<p class="site-footer__note">運営：行政書士 中浜大志 事務所（企業と就労継続支援B型事業所のマッチング・進行サポート）</p>' +
        '</div>' +
        '<nav class="site-footer__nav" aria-label="フッターメニュー">' +
          '<a href="jobs.html">お仕事をさがす</a>' +
          '<a href="offices.html">事業所をさがす</a>' +
          '<a href="shindan.html">かんたん診断</a>' +
          '<a href="post-job.html">仕事を依頼する</a>' +
          '<a href="guide.html">ご利用の流れ</a>' +
          '<a href="contact.html">まず相談する</a>' +
        '</nav>' +
        '<div class="site-footer__meta">' +
          '<p class="site-footer__contact"><strong>お問い合わせ</strong><br>' +
            '<a href="mailto:info@example.jp">info@example.jp</a>（仮）<br>' +
            'TEL 06-0000-0000（仮・平日10:00–18:00）</p>' +
          '<p class="proto-note"><a href="contact.html" style="color:#fff;font-weight:700">まずは相談する（登録不要）→</a></p>' +
          '<p class="site-footer__mini"><a href="privacy.html">プライバシーポリシー</a>' +
            '　<a href="admin.html">運営者用</a></p>' +
        '</div>' +
      '</div>' +
      '<div class="site-footer__bar"><div class="container">© ' + year + ' ' + escapeHtml(BRAND.name) + '（Tsunagite）｜これは初稿デモです。入力内容はお使いのブラウザ内にのみ保存され、外部には送信されません。</div></div>';
  }

  /* ---------- Toast ---------- */
  var toastTimer = null;
  function toast(msg, type) {
    var box = document.querySelector('.toast');
    if (!box) {
      box = document.createElement('div');
      document.body.appendChild(box);
    }
    // Errors need an assertive live region so screen readers announce them immediately.
    var isError = type === 'error';
    box.setAttribute('role', isError ? 'alert' : 'status');
    box.setAttribute('aria-live', isError ? 'assertive' : 'polite');
    box.className = 'toast toast--' + (type || 'info') + ' is-show';
    box.textContent = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.className = 'toast'; }, 3600);
  }

  window.TW = window.TW || {};
  window.TW.ui = {
    escapeHtml: escapeHtml,
    nl2br: nl2br,
    getParam: getParam,
    formatDate: formatDate,
    relTime: relTime,
    statusBadge: statusBadge,
    renderHeader: renderHeader,
    renderFooter: renderFooter,
    toast: toast,
    brand: BRAND
  };
})();
