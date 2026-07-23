/*
 * app.js — page controllers for「つなぐ」
 * Every page includes seed.js → store.js → ui.js → app.js.
 * This file boots shared chrome, then dispatches on <body data-page>.
 */
(function () {
  'use strict';

  var store = window.TW.store;
  var ui = window.TW.ui;
  var esc = ui.escapeHtml;

  /* ---------- category → emoji lookup (falls back gracefully) ---------- */
  var CAT_ICONS = {};
  (function buildCatIcons() {
    var seedCats = (window.TW_SEED && window.TW_SEED.categories) || [];
    seedCats.forEach(function (c) { if (c && c.name) CAT_ICONS[c.name] = c.icon || '🧰'; });
  })();
  var KEYWORD_ICONS = [
    ['コーヒー', '☕'], ['焙煎', '☕'], ['ネイル', '💅'], ['水耕', '🌱'], ['栽培', '🌱'],
    ['農', '🌾'], ['縫', '🧵'], ['裁縫', '🧵'], ['手工芸', '🎨'], ['クラフト', '🎨'],
    ['データ', '⌨️'], ['入力', '⌨️'], ['事務', '🗂️'], ['清掃', '🧹'], ['食品', '🍱'],
    ['印刷', '🖨️'], ['DM', '🖨️'], ['ポスティング', '📬'], ['組立', '🔧'], ['部品', '🔧'],
    ['梱包', '📦'], ['封入', '✉️'], ['シール', '🏷️'], ['検品', '🔎'], ['軽作業', '📦']
  ];
  function catIcon(name) {
    if (!name) return '🧰';
    if (CAT_ICONS[name]) return CAT_ICONS[name];
    for (var i = 0; i < KEYWORD_ICONS.length; i++) {
      if (name.indexOf(KEYWORD_ICONS[i][0]) !== -1) return KEYWORD_ICONS[i][1];
    }
    return '🧰';
  }

  /* ---------- stars (★評価) ----------
   * opts: { large, showCount, showNum, singleLabel }
   * singleLabel=true は「1社ぶんの評価」用（"◯件の口コミ"と読み上げない）。
   */
  function starsHtml(avg, count, opts) {
    opts = opts || {};
    var cls = 'stars' + (opts.large ? ' stars--lg' : '');
    if (avg == null || isNaN(avg)) {
      return '<span class="' + cls + '"><span class="stars__count">口コミはまだありません</span></span>';
    }
    avg = Math.max(0, Math.min(5, avg));
    var full = Math.round(avg);
    var glyphs = '';
    for (var i = 1; i <= 5; i++) {
      glyphs += i <= full ? '★' : '<span class="dim">★</span>';
    }
    var showCount = opts.showCount !== false && count != null;
    var showNum = opts.showNum !== false;
    var label = opts.singleLabel
      ? 'この企業の評価：5点満点中' + avg.toFixed(1) + '点'
      : '5点満点中' + avg.toFixed(1) + '点' + (count != null ? '（' + count + '件の口コミ）' : '');
    return '<span class="' + cls + '" role="img" aria-label="' + label + '">' +
      '<span class="stars__glyphs" aria-hidden="true">' + glyphs + '</span>' +
      (showNum ? '<span class="stars__num">' + avg.toFixed(1) + '</span>' : '') +
      (showCount ? '<span class="stars__count">(' + count + '件)</span>' : '') + '</span>';
  }

  /* ---------- category ⇔ office matching (診断・関連表示用の簡易キーワード対応) ---------- */
  var CATEGORY_KEYWORDS = {
    '軽作業': ['封入', 'シール', '検品', 'セット組み', '袋詰め', '梱包', '仕分け'],
    '食品加工・製造補助': ['菓子', '食品', '個包装', '製菓', '加工', '衛生'],
    'コーヒー豆の仕分け・焙煎補助・パッキング': ['コーヒー', '焙煎', 'ドリップ', 'ハンドピック'],
    '縫製・裁縫、手工芸・クラフト': ['縫製', 'ミシン', '刺繍', '布', '手縫い'],
    '水耕栽培・農作業': ['水耕', '農', '収穫', 'ハウス'],
    'データ入力・事務補助': ['データ', 'PC', '入力', '事務'],
    'ネイルチップの制作・装飾': ['ネイル', 'パーツ', '装飾'],
    '清掃・リサイクル': ['清掃', 'リユース', 'リサイクル', '選別'],
    '組立・部品加工': ['組立', '部品', '結束', '検査'],
    '印刷・DM・ポスティング準備': ['DM', '封入', '折り', 'ラベル', '宛名']
  };
  function officesForCategory(catName) {
    var kws = CATEGORY_KEYWORDS[catName] || [catName];
    return store.getOffices().filter(function (o) {
      // 明示カテゴリタグがあればそれで判定（誤マッチ防止）。無い場合のみキーワード推測にフォールバック。
      if (o.categories && o.categories.length) return o.categories.indexOf(catName) !== -1;
      var hay = [(o.strengths || []).join(' '), (o.equipment || []).join(' '), o.pastWork || ''].join(' ');
      return kws.some(function (k) { return hay.indexOf(k) !== -1; });
    });
  }
  function officeIcon(o) {
    var hay = (o.strengths || []).join(' ');
    for (var i = 0; i < KEYWORD_ICONS.length; i++) {
      if (hay.indexOf(KEYWORD_ICONS[i][0]) !== -1) return KEYWORD_ICONS[i][1];
    }
    return '🌿';
  }

  /* ---------------------------------------------------- boot */
  function boot() {
    store.seedIfNeeded();
    ui.renderHeader();
    ui.renderFooter();
    wireErrorClearing();
    var page = document.body.getAttribute('data-page');
    var fn = PAGES[page];
    if (fn) { try { fn(); } catch (e) { console.error('[つなぎ手] page init error', e); } }
  }

  /* ==================================================== HOME */
  function initHome() {
    var copy = window.TW_COPY || {};

    // live stats
    var jobs = store.getJobs();
    var open = jobs.filter(function (j) { return j.status === '募集中'; });
    setText('[data-stat="jobs"]', open.length + '');
    setText('[data-stat="offices"]', store.getOffices().length + '');
    setText('[data-stat="companies"]', store.getCompanies().length + '');
    setText('[data-stat="matches"]', jobs.filter(function (j) { return j.status === '成立'; }).length + '');

    // category cards
    var catHost = document.querySelector('[data-categories]');
    if (catHost && copy.categories) {
      catHost.innerHTML = copy.categories.map(function (c) {
        return '<div class="card feature">' +
          '<div class="feature__ico" aria-hidden="true">' + esc(c.icon) + '</div>' +
          '<h3>' + esc(c.name) + '</h3>' +
          '<p>' + esc(c.examples) + '</p></div>';
      }).join('');
    }

    // steps
    var stepHost = document.querySelector('[data-steps]');
    if (stepHost && copy.howItWorks) {
      stepHost.className = 'steps';
      stepHost.innerHTML = copy.howItWorks.map(function (s) {
        return '<div class="step"><div class="step__num">' + esc(s.step) + '</div>' +
          '<div class="step__body"><span class="step__actor">' + esc(s.actor) + '</span>' +
          '<h3>' + esc(s.title) + '</h3><p>' + esc(s.body) + '</p></div></div>';
      }).join('');
    }

    // featured jobs (first 3 open)
    var host = document.querySelector('[data-featured-jobs]');
    if (host) {
      var feat = open.slice(0, 3);
      host.innerHTML = feat.map(jobCardHtml).join('') ||
        '<p class="muted">現在募集中のお仕事はありません。新しいお仕事の掲載をお待ちください。</p>';
      wireJobCards(host);
    }

    // featured offices (first 3)
    var offHost = document.querySelector('[data-featured-offices]');
    if (offHost) {
      offHost.innerHTML = store.getOffices().slice(0, 3).map(officeCardHtml).join('');
      wireOfficeCards(offHost);
    }
  }

  /* ==================================================== JOBS list */
  var jobState = { q: '', cat: 'all', style: 'all', area: 'all' };

  function initJobs() {
    var jobs = store.getJobs();

    // category pills
    var cats = uniq(jobs.map(function (j) { return j.category; }));
    var pillHost = document.querySelector('[data-cat-pills]');
    if (pillHost) {
      pillHost.innerHTML =
        catPill('all', 'すべて', true) +
        cats.map(function (c) { return catPill(c, catIcon(c) + ' ' + c, false); }).join('');
      pillHost.addEventListener('click', function (e) {
        var btn = e.target.closest('.cat-pill');
        if (!btn) return;
        jobState.cat = btn.getAttribute('data-cat');
        pillHost.querySelectorAll('.cat-pill').forEach(function (b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        renderJobList();
      });
    }

    // area + style selects
    var areaSel = document.querySelector('[data-filter-area]');
    if (areaSel) {
      var areas = uniq(jobs.map(function (j) { return j.area; }));
      areaSel.innerHTML = '<option value="all">エリアすべて</option>' +
        areas.map(function (a) { return '<option value="' + esc(a) + '">' + esc(a) + '</option>'; }).join('');
      areaSel.addEventListener('change', function () { jobState.area = areaSel.value; renderJobList(); });
    }
    var styleSel = document.querySelector('[data-filter-style]');
    if (styleSel) {
      styleSel.addEventListener('change', function () { jobState.style = styleSel.value; renderJobList(); });
    }
    var search = document.querySelector('[data-filter-search]');
    if (search) {
      search.addEventListener('input', debounce(function () { jobState.q = search.value.trim(); renderJobList(); }, 160));
    }

    // open detail if ?id=
    var deep = ui.getParam('id');
    renderJobList();
    if (deep) { var j = store.getJob(deep); if (j) openJobModal(j.id); }
  }

  function filteredJobs() {
    var q = jobState.q.toLowerCase();
    return store.getJobs().filter(function (j) {
      if (jobState.cat !== 'all' && j.category !== jobState.cat) return false;
      if (jobState.area !== 'all' && j.area !== jobState.area) return false;
      if (jobState.style !== 'all' && j.workStyle !== jobState.style) return false;
      if (q) {
        var hay = [j.title, j.companyName, j.description, j.category, (j.tags || []).join(' '), j.area].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderJobList() {
    var host = document.querySelector('[data-job-list]');
    if (!host) return;
    var list = filteredJobs();
    var count = document.querySelector('[data-result-count]');
    if (count) count.textContent = list.length + '件のお仕事';
    if (!list.length) {
      host.innerHTML = '<div class="empty"><div class="empty__ico">🔍</div>' +
        '<p>条件に合うお仕事が見つかりませんでした。<br>絞り込みを変えてお試しください。</p></div>';
      return;
    }
    host.innerHTML = list.map(jobCardHtml).join('');
    wireJobCards(host);
  }

  function jobCardHtml(j) {
    var tags = (j.tags || []).slice(0, 3).map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('');
    // The title is a real link (keyboard + heading semantics); .stretched-link
    // makes the whole card clickable, and JS upgrades it to open the modal inline.
    return '' +
      '<article class="card card--link job-card">' +
        '<div class="job-card__top">' +
          '<span class="job-card__cat"><span class="ico" aria-hidden="true">' + catIcon(j.category) + '</span>' + esc(j.category) + '</span>' +
          ui.statusBadge(j.status) +
        '</div>' +
        '<h3 class="job-card__title"><a class="stretched-link" href="jobs.html?id=' + encodeURIComponent(j.id) + '" data-job="' + esc(j.id) + '">' + esc(j.title) + '</a></h3>' +
        '<div class="job-card__company">' + esc(j.companyName) + '｜' + esc(j.area) + '</div>' +
        '<p class="job-card__desc">' + esc(j.description) + '</p>' +
        '<div class="job-card__meta"><span class="chip">' + esc(j.workStyle) + '</span>' + tags + '</div>' +
        '<div class="job-card__foot">' +
          '<span class="muted" style="font-size:var(--fs-xs)">' + esc(j.wageModel || '') + '</span>' +
          '<span class="btn btn--sm btn--outline" aria-hidden="true">詳細・応募</span>' +
        '</div>' +
      '</article>';
  }

  function wireJobCards(host) {
    host.querySelectorAll('.stretched-link[data-job]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        openJobModal(link.getAttribute('data-job'));
      });
    });
  }

  function catPill(val, label, pressed) {
    return '<button class="cat-pill" data-cat="' + esc(val) + '" aria-pressed="' + (pressed ? 'true' : 'false') + '">' + esc(label) + '</button>';
  }

  /* ---------- job detail + application modal ---------- */
  function openJobModal(id) {
    var j = store.getJob(id);
    if (!j) return;
    var isOpen = j.status === '募集中';

    var applySection = isOpen
      ? ('<hr class="divider">' +
         '<h3 style="font-size:var(--fs-md)">この企業に応募・問い合わせる</h3>' +
         '<p class="proto-note">送信すると運営（行政書士 中浜大志）が内容を確認し、企業との橋渡し・日程調整を行います。</p>' +
         applyFormHtml(j))
      : ('<hr class="divider">' +
         '<div class="notice notice--warn">この案件は現在「' + esc(j.status) + '」のため、新規の応募受付を停止しています。似たお仕事は一覧からお探しいただけます。</div>' +
         '<div class="btn-row"><a class="btn btn--ghost" href="jobs.html">お仕事一覧へ戻る</a></div>');

    var body = '' +
      '<div class="stack">' +
        '<div class="job-card__top">' +
          '<span class="job-card__cat"><span class="ico" aria-hidden="true">' + catIcon(j.category) + '</span>' + esc(j.category) + '</span>' +
          ui.statusBadge(j.status) +
        '</div>' +
        '<p class="muted" style="margin:0">' + esc(j.companyName) + '（' + esc(j.industry || '企業') + '）｜' + esc(j.area) + '</p>' +
        '<p>' + ui.nl2br(j.description) + '</p>' +
        '<dl class="detail-list">' +
          row('働き方', j.workStyle) +
          row('作業ボリューム', j.volume) +
          row('工賃・費用の考え方', j.wageModel) +
          row('発注規模の目安', j.budgetNote) +
          row('事業所に求めること', j.requirements) +
          row('このお仕事の魅力', j.appeal) +
          row('募集期限', j.deadline) +
          row('トライアル発注', j.trial ? '小ロットのお試し発注からスタートできます' : '') +
        '</dl>' +
        '<p class="proto-note">※ 掲載の金額はデモ用の想定値です（実際の相場・工賃を示すものではありません）。工賃・費用は事業所の技能・品質に見合う適正な条件で個別に協議します。</p>' +
        ((j.tags && j.tags.length) ? '<div class="tag-row">' + j.tags.map(function (t) { return '<span class="chip">#' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
        applySection +
      '</div>';
    openModal(j.title, body);

    var form = document.getElementById('apply-form');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      handleApply(form, j);
    });
  }

  function applyFormHtml(j) {
    return '' +
      '<form id="apply-form" novalidate>' +
        '<div class="field-grid">' +
          '<div class="field"><label for="af-office">事業所名<span class="req">必須</span></label>' +
            '<input class="input" id="af-office" name="office" required placeholder="例）就労継続支援B型事業所 みのり"></div>' +
          '<div class="field"><label for="af-person">ご担当者名<span class="req">必須</span></label>' +
            '<input class="input" id="af-person" name="person" required placeholder="例）田中 花子"></div>' +
        '</div>' +
        '<div class="field-grid">' +
          '<div class="field"><label for="af-contact">連絡先（メール／電話）<span class="req">必須</span></label>' +
            '<input class="input" id="af-contact" name="contact" required placeholder="例）minori@example.jp / 06-0000-0000"></div>' +
          '<div class="field"><label for="af-type">ご連絡の種別</label>' +
            '<select class="select" id="af-type" name="type">' +
              '<option value="応募">この仕事に応募したい</option>' +
              '<option value="問い合わせ">まず問い合わせ・相談したい</option>' +
              '<option value="見学希望">オンライン見学・打合せを希望</option>' +
            '</select></div>' +
        '</div>' +
        '<div class="field"><label for="af-msg">メッセージ<span class="opt">任意</span></label>' +
          '<textarea class="textarea" id="af-msg" name="message" placeholder="対応できる作業量、得意なこと、質問などご自由にお書きください。"></textarea></div>' +
        '<div class="btn-row"><button class="btn btn--primary btn--lg" type="submit">この内容で送信する</button>' +
          '<button class="btn btn--ghost" type="button" data-modal-close>キャンセル</button></div>' +
      '</form>';
  }

  function handleApply(form, j) {
    var f = form.elements;
    if (!requireFields(form, ['office', 'person', 'contact'])) {
      ui.toast('未入力の必須項目があります', 'error');
      return;
    }
    var saved = store.addApplication({
      jobId: j.id,
      jobTitle: j.title,
      companyName: j.companyName,
      officeName: f.office.value.trim(),
      person: f.person.value.trim(),
      contact: f.contact.value.trim(),
      type: f.type.value,
      message: f.message.value.trim()
    });
    if (!saved) {
      ui.toast('保存に失敗しました。ブラウザの設定（プライベートモード等）をご確認のうえ、もう一度お試しください。', 'error');
      return;
    }
    closeModal();
    ui.toast('送信しました。運営から折り返しご連絡します。', 'success');
  }

  /* ==================================================== OFFICES directory */
  var officeState = { q: '', area: 'all' };

  function initOffices() {
    var offices = store.getOffices();

    var areaSel = document.querySelector('[data-office-area]');
    if (areaSel) {
      // 都道府県までを抽出（東京都・北海道にも対応）
      var areas = uniq(offices.map(function (o) { var m = (o.area || '').match(/^.+?[都道府県]/); return m ? m[0] : (o.area || ''); }));
      areaSel.innerHTML = '<option value="all">エリアすべて</option>' +
        areas.map(function (a) { return '<option value="' + esc(a) + '">' + esc(a) + '</option>'; }).join('');
      areaSel.addEventListener('change', function () { officeState.area = areaSel.value; renderOfficeList(); });
    }
    var search = document.querySelector('[data-office-search]');
    if (search) {
      search.addEventListener('input', debounce(function () { officeState.q = search.value.trim(); renderOfficeList(); }, 160));
    }

    renderOfficeList();

    var deep = ui.getParam('id');
    if (deep && store.getOffice(deep)) openOfficeModal(deep);
  }

  function filteredOffices() {
    var q = officeState.q.toLowerCase();
    return store.getOffices().filter(function (o) {
      if (officeState.area !== 'all' && (o.area || '').indexOf(officeState.area) === -1) return false;
      if (q) {
        var hay = [o.name, o.area, (o.strengths || []).join(' '), (o.equipment || []).join(' '), o.pastWork].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderOfficeList() {
    var host = document.querySelector('[data-office-list]');
    if (!host) return;
    var list = filteredOffices();
    var count = document.querySelector('[data-office-count]');
    if (count) count.textContent = list.length + '件の事業所';
    if (!list.length) {
      host.innerHTML = '<div class="empty"><div class="empty__ico">🔍</div><p>条件に合う事業所が見つかりませんでした。<br>キーワードを変えてお試しください。</p></div>';
      return;
    }
    host.innerHTML = list.map(officeCardHtml).join('');
    wireOfficeCards(host);
  }

  function officeCardHtml(o) {
    var rating = store.ratingForOffice(o.id);
    var chips = (o.strengths || []).slice(0, 3).map(function (s) { return '<span class="chip">' + esc(s) + '</span>'; }).join('');
    return '' +
      '<article class="card card--link office-card">' +
        '<div class="office-card__photo" aria-hidden="true">' + officeIcon(o) + '</div>' +
        '<h3 class="office-card__name"><a class="stretched-link" href="offices.html?id=' + encodeURIComponent(o.id) + '" data-office="' + esc(o.id) + '">' + esc(o.name) + '</a></h3>' +
        '<div class="office-card__area">' + esc(o.area || '') + '｜' + esc(o.capacity || '') + '</div>' +
        starsHtml(rating && rating.avg, rating && rating.count) +
        '<div class="tag-row">' + chips + '</div>' +
        '<p class="office-card__past">' + esc(o.pastWork || '') + '</p>' +
      '</article>';
  }

  function wireOfficeCards(host) {
    host.querySelectorAll('.stretched-link[data-office]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        openOfficeModal(link.getAttribute('data-office'));
      });
    });
  }

  /* ---------- office detail modal (プロフィール + 口コミ + 相談) ---------- */
  function openOfficeModal(id) {
    var o = store.getOffice(id);
    if (!o) return;
    var rating = store.ratingForOffice(id);
    var reviews = store.reviewsForOffice(id, true);

    var reviewList = reviews.length
      ? reviews.map(reviewHtml).join('')
      : '<p class="muted" style="font-size:var(--fs-sm)">この事業所への口コミはまだありません。取引後にぜひ最初の声をお寄せください。</p>';

    var body = '' +
      '<div class="stack">' +
        '<div style="display:flex;align-items:center;gap:var(--sp-3);flex-wrap:wrap">' +
          '<span style="font-size:2rem" aria-hidden="true">' + officeIcon(o) + '</span>' +
          starsHtml(rating && rating.avg, rating && rating.count, { large: true }) +
        '</div>' +
        '<p class="muted" style="margin:0">' + esc(o.area || '') + '｜' + esc(o.capacity || '') + '</p>' +
        '<dl class="detail-list">' +
          row('得意な作業', (o.strengths || []).join('、')) +
          row('設備・環境', (o.equipment || []).join('、')) +
          row('受注実績', o.pastWork) +
          row('メンバーの雰囲気', o.users) +
          row('ご希望の委託規模（目安）', o.desiredPrice) +
        '</dl>' +
        '<p class="proto-note">※ 掲載の金額はデモ用の想定値です（相場・工賃を示すものではありません）。単価は品質・技能に応じて個別に協議します。</p>' +
        '<hr class="divider">' +
        '<h3 style="font-size:var(--fs-md)">💬 企業からの口コミ</h3>' +
        '<p class="review-note"><strong>※ デモ表示：以下はサンプルの口コミ（架空）です。</strong> 実運用では、取引した企業の声を運営（行政書士 中浜大志）が確認のうえ掲載します。</p>' +
        '<div>' + reviewList + '</div>' +
        '<div class="btn-row"><button class="btn btn--ghost btn--sm" type="button" data-open-review>✏️ 口コミを書く（取引済みの企業の方）</button></div>' +
        '<div data-review-form-slot></div>' +
        '<hr class="divider">' +
        '<h3 style="font-size:var(--fs-md)">この事業所に仕事の相談をする</h3>' +
        '<p class="proto-note">送信すると運営（行政書士 中浜大志）が内容を確認し、事業所との橋渡し・条件整理を行います。連絡先が直接公開されることはありません。</p>' +
        inquiryFormHtml(o) +
      '</div>';

    openModal(o.name, body);

    var form = document.getElementById('inquiry-form');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      handleInquiry(form, o);
    });
    var openBtn = document.querySelector('[data-open-review]');
    if (openBtn) openBtn.addEventListener('click', function () {
      renderReviewForm(o);
      openBtn.disabled = true;
    });
  }

  function reviewHtml(r) {
    var reply = r.reply
      ? '<div class="review__reply"><strong>事業所からの返信:</strong> ' + esc(r.reply) + '</div>'
      : '';
    return '<div class="review">' +
      '<div class="review__head">' + starsHtml(Number(r.rating), null, { showCount: false, singleLabel: true }) +
        '<span class="review__company">' + esc(r.companyName) + '</span>' +
        '<span class="review__meta">' + esc(r.workType || '') + (r.date ? '｜' + esc(r.date) : '') + '</span></div>' +
      (r.title ? '<p class="review__title">' + esc(r.title) + '</p>' : '') +
      '<p class="review__body">' + ui.nl2br(r.body || '') + '</p>' + reply +
      '</div>';
  }

  function renderReviewForm(o) {
    var slot = document.querySelector('[data-review-form-slot]');
    if (!slot) return;
    slot.innerHTML = '' +
      '<form id="review-form" class="card" novalidate style="margin-top:var(--sp-3)">' +
        '<div class="field-grid">' +
          '<div class="field"><label for="rv-company">会社名<span class="req">必須</span></label>' +
            '<input class="input" id="rv-company" name="companyName" required placeholder="例）株式会社◯◯"></div>' +
          '<div class="field"><label for="rv-rating">評価<span class="req">必須</span></label>' +
            '<select class="select" id="rv-rating" name="rating">' +
              '<option value="5">★★★★★（5）とても良かった</option>' +
              '<option value="4">★★★★（4）良かった</option>' +
              '<option value="3">★★★（3）ふつう</option>' +
              '<option value="2">★★（2）改善を期待</option>' +
              '<option value="1">★（1）課題が多かった</option>' +
            '</select></div>' +
        '</div>' +
        '<div class="field"><label for="rv-work">依頼した作業<span class="opt">任意</span></label>' +
          '<input class="input" id="rv-work" name="workType" placeholder="例）ドリップバッグの袋詰め"></div>' +
        '<div class="field"><label for="rv-body">口コミ本文<span class="req">必須</span></label>' +
          '<textarea class="textarea" id="rv-body" name="body" required placeholder="品質・納期・コミュニケーションなど、これから依頼する企業の参考になる具体的な内容をお書きください。"></textarea></div>' +
        '<p class="proto-note">※ 誹謗中傷や個人を特定する内容は掲載できません。運営の確認後に掲載されます。</p>' +
        '<button class="btn btn--primary" type="submit">口コミを送信する</button>' +
      '</form>';
    var form = document.getElementById('review-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!requireFields(form, ['companyName', 'body'])) { ui.toast('未入力の必須項目があります', 'error'); return; }
      var f = form.elements;
      var saved = store.addReview({
        officeId: o.id,
        officeName: o.name,
        companyName: f.companyName.value.trim(),
        rating: parseInt(f.rating.value, 10),
        workType: f.workType.value.trim(),
        body: f.body.value.trim(),
        date: new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0')
      });
      if (!saved) { ui.toast('保存に失敗しました。もう一度お試しください。', 'error'); return; }
      slot.innerHTML = '<div class="notice" role="status" tabindex="-1">口コミを受け付けました。<strong>運営の確認後に掲載</strong>されます。ありがとうございました。</div>';
      var done = slot.querySelector('.notice');
      if (done) done.focus();
      ui.toast('口コミを送信しました。運営の確認後に掲載されます。', 'success');
    });
    // 出現したフォームの先頭へフォーカスを送る
    var firstField = document.getElementById('rv-company');
    if (firstField) setTimeout(function () { firstField.focus(); }, 40);
  }

  function inquiryFormHtml(o) {
    return '' +
      '<form id="inquiry-form" novalidate>' +
        '<div class="field-grid">' +
          '<div class="field"><label for="iq-company">会社名<span class="req">必須</span></label>' +
            '<input class="input" id="iq-company" name="companyName" required placeholder="例）株式会社◯◯"></div>' +
          '<div class="field"><label for="iq-person">ご担当者名<span class="req">必須</span></label>' +
            '<input class="input" id="iq-person" name="person" required placeholder="例）中村 悠士"></div>' +
        '</div>' +
        '<div class="field"><label for="iq-contact">連絡先（メール／電話）<span class="req">必須</span></label>' +
          '<input class="input" id="iq-contact" name="contact" required placeholder="例）info@example.co.jp / 06-0000-0000"></div>' +
        '<div class="field"><label for="iq-msg">相談したい内容<span class="opt">任意</span></label>' +
          '<textarea class="textarea" id="iq-msg" name="message" placeholder="お願いしたい作業、数量、時期など。まだ固まっていなくても大丈夫です。"></textarea></div>' +
        '<label class="check" style="margin-bottom:var(--sp-4)"><input type="checkbox" name="trial" checked>' +
          '<span>まずは小ロットの<strong>トライアル発注</strong>から相談したい</span></label>' +
        '<div class="btn-row"><button class="btn btn--primary btn--lg" type="submit">この内容で相談する</button>' +
          '<button class="btn btn--ghost" type="button" data-modal-close>キャンセル</button></div>' +
      '</form>';
  }

  function handleInquiry(form, o) {
    var f = form.elements;
    if (!requireFields(form, ['companyName', 'person', 'contact'])) {
      ui.toast('未入力の必須項目があります', 'error');
      return;
    }
    var saved = store.addApplication({
      type: '事業所相談',
      jobId: null,
      jobTitle: '（事業所への相談）',
      officeId: o.id,
      officeName: o.name,
      companyName: f.companyName.value.trim(),
      person: f.person.value.trim(),
      contact: f.contact.value.trim(),
      trial: !!(f.trial && f.trial.checked),
      message: f.message.value.trim()
    });
    if (!saved) {
      ui.toast('保存に失敗しました。ブラウザの設定をご確認のうえ、もう一度お試しください。', 'error');
      return;
    }
    closeModal();
    ui.toast('相談を送信しました。運営から折り返しご連絡します。', 'success');
  }

  /* ==================================================== SHINDAN (かんたん診断) */
  function initShindan() {
    var diag = window.TW_DIAG;
    var host = document.querySelector('[data-diag]');
    if (!host || !diag) return;

    var tabs = document.querySelector('[data-diag-tabs]');
    var current = ui.getParam('as') === 'office' ? 'office' : 'company';

    // 各ステップ描画後に見出しへフォーカスを移し、SRに読み上げさせ・画面もそこへ寄せる
    function focusStepHeading() {
      var h = host.querySelector('h2');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      try { host.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { host.scrollIntoView(); }
    }

    function selectFlow(key) {
      current = key;
      if (tabs) {
        [].slice.call(tabs.querySelectorAll('button')).forEach(function (b) {
          b.setAttribute('aria-pressed', b.getAttribute('data-flow') === key ? 'true' : 'false');
        });
      }
      startFlow();
    }
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (b) selectFlow(b.getAttribute('data-flow'));
      });
    }

    var answers = [];
    function startFlow() {
      answers = [];
      renderQuestion(0);
    }

    function renderQuestion(idx) {
      var flow = diag[current];
      var total = flow.questions.length;
      if (idx >= total) { renderResult(); return; }
      var q = flow.questions[idx];
      var progress = '';
      for (var i = 0; i < total; i++) {
        progress += '<span class="' + (i < idx ? 'is-done' : '') + '"></span>';
      }
      host.innerHTML = '' +
        '<div class="diag">' +
          '<p class="muted" style="font-size:var(--fs-sm)">' + esc(flow.title) + '（' + (idx + 1) + '/' + total + '）</p>' +
          '<div class="diag__progress" aria-hidden="true">' + progress + '</div>' +
          '<h2 class="diag__q">' + esc(q.q) + '</h2>' +
          '<div class="diag__opts">' +
            q.options.map(function (op, i2) {
              return '<button class="diag-opt" type="button" data-opt="' + i2 + '">' + esc(op.label) + '</button>';
            }).join('') +
          '</div>' +
          (idx > 0 ? '<button class="btn btn--ghost btn--sm diag__back" type="button" data-back>← ひとつ戻る</button>' : '') +
        '</div>';
      host.querySelectorAll('.diag-opt').forEach(function (btn) {
        btn.addEventListener('click', function () {
          answers[idx] = q.options[parseInt(btn.getAttribute('data-opt'), 10)];
          renderQuestion(idx + 1);
        });
      });
      var back = host.querySelector('[data-back]');
      if (back) back.addEventListener('click', function () { renderQuestion(idx - 1); });
      focusStepHeading();
    }

    function renderResult() {
      var flow = diag[current];
      // カテゴリ得点を集計
      var score = {};
      answers.forEach(function (op) {
        (op && op.cats || []).forEach(function (c) { score[c] = (score[c] || 0) + 1; });
      });
      var ranked = Object.keys(score).sort(function (a, b) { return score[b] - score[a]; }).slice(0, 3);
      var catInfo = {};
      ((window.TW_COPY && window.TW_COPY.categories) || []).forEach(function (c) { catInfo[c.name] = c; });

      var catCards = ranked.length ? ranked.map(function (c, i) {
        var info = catInfo[c] || {};
        var extra = '';
        if (current === 'company') {
          var offices = officesForCategory(c).slice(0, 2);
          if (offices.length) {
            extra = '<p style="margin:.4rem 0 0;font-size:var(--fs-xs)">この分野が得意な事業所: ' +
              offices.map(function (o) { return '<a href="offices.html?id=' + encodeURIComponent(o.id) + '">' + esc(o.name) + '</a>'; }).join('、') + '</p>';
          } else {
            extra = '<p style="margin:.4rem 0 0;font-size:var(--fs-xs)" class="muted">合う事業所は運営がお探しします。まずはご相談ください。</p>';
          }
        } else {
          var jobs = store.getJobs().filter(function (j) { return j.category === c && j.status === '募集中'; }).slice(0, 2);
          if (jobs.length) {
            extra = '<p style="margin:.4rem 0 0;font-size:var(--fs-xs)">いま募集中のお仕事: ' +
              jobs.map(function (j) { return '<a href="jobs.html?id=' + encodeURIComponent(j.id) + '">' + esc(j.title) + '</a>'; }).join(' ／ ') + '</p>';
          }
        }
        return '<div class="diag-result__cat"><span class="ico" aria-hidden="true">' + catIcon(c) + '</span>' +
          '<div><div class="diag-result__rank">おすすめ' + (i + 1) + '</div><h3 style="margin:0;font-size:var(--fs-md)">' + esc(c) + '</h3>' +
          '<p style="margin:.2rem 0 0;font-size:var(--fs-sm);color:var(--c-muted)">' + esc(info.examples || '') + '</p>' + extra + '</div></div>';
      }).join('') : '<p class="muted">回答からは特定の分野に絞り込めませんでした。運営が直接ご相談を伺います。</p>';

      var ctas = current === 'company'
        ? '<a class="btn btn--primary btn--lg" href="post-job.html">この内容で仕事を依頼する</a><a class="btn btn--outline" href="offices.html">事業所をさがす</a>'
        : '<a class="btn btn--primary btn--lg" href="register.html?as=office">事業所として登録する</a><a class="btn btn--outline" href="jobs.html">お仕事をさがす</a>';

      host.innerHTML = '' +
        '<div class="diag stack">' +
          '<span class="eyebrow">診断結果</span>' +
          '<h2 class="section-title" style="font-size:var(--fs-xl);margin:0">あなたにおすすめの分野</h2>' +
          '<p class="lead">' + esc(flow.resultLead) + '</p>' +
          '<div class="stack">' + catCards + '</div>' +
          '<div class="btn-row">' + ctas + '</div>' +
          '<button class="btn btn--ghost btn--sm" type="button" data-restart>もう一度診断する</button>' +
          '<p class="proto-note">※ この診断は目安です。実際のマッチングは運営（行政書士）が体制・条件を確認したうえでご提案します。</p>' +
        '</div>';
      host.querySelector('[data-restart]').addEventListener('click', startFlow);
      focusStepHeading();
    }

    selectFlow(current);
  }

  /* ==================================================== CONTACT (登録前の相談) */
  function initContact() {
    var form = document.getElementById('contact-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!requireFields(form, ['name', 'contact'])) { ui.toast('未入力の必須項目があります', 'error'); return; }
      var f = form.elements;
      var saved = store.addApplication({
        type: '一般相談',
        role: f.role.value,
        companyName: f.org.value.trim(),
        person: f.name.value.trim(),
        contact: f.contact.value.trim(),
        message: f.message.value.trim()
      });
      if (!saved) { ui.toast('保存に失敗しました。ブラウザの設定をご確認のうえ、もう一度お試しください。', 'error'); return; }
      var wrap = document.querySelector('[data-contact-wrap]');
      if (wrap) {
        wrap.innerHTML = '<div class="form-card center stack"><div class="empty__ico" aria-hidden="true">✅</div>' +
          '<h2>ご相談を受け付けました</h2>' +
          '<p class="lead">運営（行政書士 中浜大志）が内容を確認し、折り返しご連絡します。ありがとうございました。</p>' +
          '<div class="btn-row" style="justify-content:center"><a class="btn btn--primary" href="jobs.html">お仕事を見る</a>' +
          '<a class="btn btn--ghost" href="offices.html">事業所を見る</a></div>' +
          '<p class="proto-note">※ 初稿デモのため、この内容はお使いのブラウザ内にのみ保存されます。</p></div>';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  /* ==================================================== POST JOB */
  function initPostJob() {
    var form = document.getElementById('post-job-form');
    if (!form) return;

    // populate category options from copy
    var catSel = form.querySelector('[data-category-select]');
    var cats = (window.TW_COPY && window.TW_COPY.categories) || [];
    if (catSel && cats.length) {
      catSel.innerHTML = '<option value="">選択してください</option>' +
        cats.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.icon + ' ' + c.name) + '</option>'; }).join('');
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      var required = ['companyName', 'title', 'category', 'area', 'description'];
      if (!requireFields(form, required)) { ui.toast('未入力の必須項目があります', 'error'); return; }
      var job = store.addJob({
        companyName: f.companyName.value.trim(),
        industry: f.industry.value.trim(),
        contactName: f.contactName.value.trim(),
        contact: f.contact.value.trim(),
        title: f.title.value.trim(),
        category: f.category.value.trim(),
        workStyle: f.workStyle.value,
        area: f.area.value.trim(),
        volume: f.volume.value.trim(),
        budgetNote: f.budgetNote.value.trim(),
        wageModel: f.wageModel.value.trim(),
        requirements: f.requirements.value.trim(),
        appeal: f.appeal.value.trim(),
        deadline: f.deadline.value.trim() || '随時',
        description: f.description.value.trim(),
        trial: !!(f.trial && f.trial.checked),
        tags: splitTags(f.tags.value)
      });
      if (!job) { ui.toast('保存に失敗しました。ブラウザの設定をご確認のうえ、もう一度お試しください。', 'error'); return; }
      showPostSuccess(job);
    });
  }

  function showPostSuccess(job) {
    var wrap = document.querySelector('[data-post-wrap]');
    if (!wrap) return;
    wrap.innerHTML =
      '<div class="form-card center stack">' +
        '<div class="empty__ico" aria-hidden="true">✅</div>' +
        '<h2>お仕事の掲載を受け付けました</h2>' +
        '<p class="lead">「' + esc(job.title) + '」を掲載しました。<br>運営（行政書士 中浜大志）が内容を確認し、応募のあった事業所との橋渡しを行います。</p>' +
        '<div class="btn-row" style="justify-content:center">' +
          '<a class="btn btn--primary" href="jobs.html?id=' + encodeURIComponent(job.id) + '">掲載されたお仕事を見る</a>' +
          '<a class="btn btn--ghost" href="post-job.html">続けて依頼する</a>' +
        '</div>' +
        '<p class="proto-note">※ 初稿デモのため、この内容はお使いのブラウザ内にのみ保存されます。</p>' +
      '</div>';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ==================================================== REGISTER */
  function initRegister() {
    var tabs = document.querySelector('[data-reg-tabs]');
    var panels = {
      company: document.querySelector('[data-panel="company"]'),
      office: document.querySelector('[data-panel="office"]')
    };
    function selectTab(b, focus) {
      if (!b || !tabs) return;
      var key = b.getAttribute('data-tab');
      [].slice.call(tabs.querySelectorAll('button')).forEach(function (x) {
        var on = x === b;
        x.setAttribute('aria-selected', on ? 'true' : 'false');
        x.setAttribute('tabindex', on ? '0' : '-1');
      });
      Object.keys(panels).forEach(function (k) { if (panels[k]) panels[k].hidden = (k !== key); });
      if (focus) b.focus();
    }
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (b) selectTab(b);
      });
      // left/right arrow keys move between tabs (ARIA tabs pattern)
      tabs.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var btns = [].slice.call(tabs.querySelectorAll('button'));
        var idx = btns.indexOf(document.activeElement);
        if (idx === -1) return;
        e.preventDefault();
        var next = e.key === 'ArrowRight' ? (idx + 1) % btns.length : (idx - 1 + btns.length) % btns.length;
        selectTab(btns[next], true);
      });
    }
    // preselect via ?as=office
    var as = ui.getParam('as');
    if (as === 'office' && tabs) { selectTab(tabs.querySelector('[data-tab="office"]')); }

    var cForm = document.getElementById('company-form');
    if (cForm) cForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = cForm.elements;
      if (!requireFields(cForm, ['name', 'contactName', 'contact'])) { ui.toast('未入力の必須項目があります', 'error'); return; }
      var savedC = store.addCompany({ name: f.name.value.trim(), industry: f.industry.value.trim(), area: f.area.value.trim(), contactName: f.contactName.value.trim(), contact: f.contact.value.trim(), needs: f.needs.value.trim() });
      if (!savedC) { ui.toast('保存に失敗しました。もう一度お試しください。', 'error'); return; }
      regDone(cForm, '企業として登録しました。担当よりご連絡します。');
    });
    var oForm = document.getElementById('office-form');
    if (oForm) oForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = oForm.elements;
      if (!requireFields(oForm, ['name', 'contactName', 'contact'])) { ui.toast('未入力の必須項目があります', 'error'); return; }
      var savedO = store.addOffice({ name: f.name.value.trim(), area: f.area.value.trim(), capacity: f.capacity.value.trim(), contactName: f.contactName.value.trim(), contact: f.contact.value.trim(), strengths: splitTags(f.strengths.value), equipment: [], pastWork: f.pastWork.value.trim(), users: '' });
      if (!savedO) { ui.toast('保存に失敗しました。もう一度お試しください。', 'error'); return; }
      regDone(oForm, '事業所として登録しました。合うお仕事を、通常3営業日以内を目安にご案内します。');
    });
  }

  function regDone(form, msg) {
    var card = form.closest('.form-card');
    if (card) {
      card.innerHTML = '<div class="center stack"><div class="empty__ico" aria-hidden="true">🎉</div>' +
        '<h2>登録を受け付けました</h2><p class="lead">' + esc(msg) + '</p>' +
        '<div class="btn-row" style="justify-content:center"><a class="btn btn--primary" href="jobs.html">お仕事を見る</a>' +
        '<a class="btn btn--ghost" href="index.html">トップへ戻る</a></div>' +
        '<p class="proto-note">※ 初稿デモのため、この内容はお使いのブラウザ内にのみ保存されます。</p></div>';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  /* ==================================================== GUIDE (steps + FAQ + glossary) */
  function initGuide() {
    var copy = window.TW_COPY || {};
    var domain = window.TW_DOMAIN || {};

    // steps
    var stepHost = document.querySelector('[data-steps]');
    if (stepHost && copy.howItWorks) {
      stepHost.className = 'steps';
      stepHost.innerHTML = copy.howItWorks.map(function (s) {
        return '<div class="step"><div class="step__num">' + esc(s.step) + '</div>' +
          '<div class="step__body"><span class="step__actor">' + esc(s.actor) + '</span>' +
          '<h3>' + esc(s.title) + '</h3><p>' + esc(s.body) + '</p></div></div>';
      }).join('');
    }

    // FAQ accordion
    var faqHost = document.querySelector('[data-faq]');
    if (faqHost && copy.faq) {
      faqHost.className = 'acc';
      faqHost.innerHTML = copy.faq.map(function (f, i) {
        var qid = 'faq-q-' + i, aid = 'faq-a-' + i;
        return '<div class="acc__item"><button class="acc__q" id="' + qid + '" aria-expanded="false" aria-controls="' + aid + '"><span>Q. ' + esc(f.q) + '</span></button>' +
          '<div class="acc__a" id="' + aid + '" role="region" aria-labelledby="' + qid + '" aria-hidden="true"><p style="margin:0">' + ui.nl2br(f.a) + '</p></div></div>';
      }).join('');
    }

    // glossary
    var glHost = document.querySelector('[data-glossary]');
    if (glHost && domain.glossary) {
      glHost.className = 'glossary';
      glHost.innerHTML = domain.glossary.map(function (g) {
        return '<div class="g-item"><dt>' + esc(g.term) + '</dt><dd>' + esc(g.meaning) + '</dd></div>';
      }).join('');
    }
    var noteHost = document.querySelector('[data-legal-note]');
    if (noteHost && domain.legalNote) noteHost.textContent = domain.legalNote;

    // wire accordion (after render)
    document.querySelectorAll('[data-faq] .acc__q').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var item = btn.closest('.acc__item');
        var open = item.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        var panel = document.getElementById(btn.getAttribute('aria-controls'));
        if (panel) panel.setAttribute('aria-hidden', open ? 'false' : 'true');
      });
    });
  }

  /* ==================================================== ADMIN */
  function initAdmin() {
    renderAdmin();
    var reset = document.querySelector('[data-admin-reset]');
    if (reset) reset.addEventListener('click', function () {
      if (confirm('デモデータを初期状態に戻します。よろしいですか？（投稿・応募がリセットされます）')) {
        store.resetAll(); renderAdmin(); ui.toast('デモデータを初期化しました', 'success');
      }
    });
  }

  function renderAdmin() {
    var jobs = store.getJobs();
    var apps = store.getApplications();
    var offices = store.getOffices();
    var companies = store.getCompanies();

    // KPIs
    var open = jobs.filter(function (j) { return j.status === '募集中'; }).length;
    var done = jobs.filter(function (j) { return j.status === '成立'; }).length;
    var estFee = done * 50000; // 仮の仲介料モデル：成立1件あたり¥50,000
    setText('[data-kpi="jobs"]', jobs.length + '');
    setText('[data-kpi="apps"]', apps.length + '');
    setText('[data-kpi="done"]', done + '');
    setText('[data-kpi="fee"]', '¥' + estFee.toLocaleString('ja-JP'));
    setText('[data-kpi="open"]', open + '');
    setText('[data-kpi="offices"]', offices.length + '');

    // applications table
    var appHost = document.querySelector('[data-admin-apps]');
    if (appHost) {
      if (!apps.length) {
        appHost.innerHTML = '<tr><td colspan="6" class="muted">まだ応募・問い合わせはありません。</td></tr>';
      } else {
        appHost.innerHTML = apps.map(function (a) {
          // 種別で送信者・宛先が変わる: 応募=事業所→案件 / 事業所相談=企業→事業所 / 一般相談=（企業等）→運営
          var fromCell, targetCell;
          if (a.type === '事業所相談') {
            fromCell = '<strong>' + esc(a.companyName || '（企業）') + '</strong><br><span class="muted">' + esc(a.person) + '（企業）</span>';
            targetCell = '相談先: ' + esc(a.officeName) + (a.trial ? '<br><span class="chip">トライアル希望</span>' : '');
          } else if (a.type === '一般相談') {
            fromCell = '<strong>' + esc(a.companyName || a.person) + '</strong><br><span class="muted">' + esc(a.person) + '（' + esc(a.role || 'お問い合わせ') + '）</span>';
            targetCell = '<span class="muted">運営への相談（登録前）</span>';
          } else {
            fromCell = '<strong>' + esc(a.officeName) + '</strong><br><span class="muted">' + esc(a.person) + '（事業所）</span>';
            targetCell = esc(a.jobTitle) + '<br><span class="muted" style="font-size:var(--fs-xs)">' + esc(a.companyName) + '</span>';
          }
          return '<tr>' +
            '<td>' + esc(ui.formatDate(a.createdAt)) + '<br><span class="muted" style="font-size:var(--fs-xs)">' + esc(ui.relTime(a.createdAt)) + '</span></td>' +
            '<td>' + fromCell + '</td>' +
            '<td>' + targetCell + '</td>' +
            '<td><span class="chip">' + esc(a.type) + '</span></td>' +
            '<td>' + esc(a.contact) + (a.message ? '<br><span class="muted" style="font-size:var(--fs-xs)">' + esc(a.message) + '</span>' : '') + '</td>' +
            '<td>' + appStatusSelect(a) + '</td>' +
            '</tr>';
        }).join('');
        appHost.querySelectorAll('select[data-app-status]').forEach(function (sel) {
          sel.addEventListener('change', function () {
            store.updateApplication(sel.getAttribute('data-app-status'), { status: sel.value });
            ui.toast('ステータスを更新しました', 'success');
            renderAdmin();
          });
        });
      }
    }

    // jobs table
    var jobHost = document.querySelector('[data-admin-jobs]');
    if (jobHost) {
      jobHost.innerHTML = jobs.map(function (j) {
        var n = store.applicationsForJob(j.id).length;
        return '<tr>' +
          '<td><strong>' + esc(j.title) + '</strong><br><span class="muted" style="font-size:var(--fs-xs)">' + esc(j.category) + '</span></td>' +
          '<td>' + esc(j.companyName) + '</td>' +
          '<td>' + esc(j.area) + '</td>' +
          '<td class="center">' + n + '</td>' +
          '<td>' + jobStatusSelect(j) + '</td>' +
          '</tr>';
      }).join('');
      jobHost.querySelectorAll('select[data-job-status]').forEach(function (sel) {
        sel.addEventListener('change', function () {
          store.updateJob(sel.getAttribute('data-job-status'), { status: sel.value });
          ui.toast('案件ステータスを更新しました', 'success');
          renderAdmin();
        });
      });
    }

    // reviews moderation queue
    var revHost = document.querySelector('[data-admin-reviews]');
    if (revHost) {
      var revs = store.getReviews();
      var pendingCount = revs.filter(function (r) { return r.status === '承認待ち'; }).length;
      var revCountEl = document.querySelector('[data-review-pending]');
      if (revCountEl) revCountEl.textContent = pendingCount ? '（承認待ち ' + pendingCount + '件）' : '';
      if (!revs.length) {
        revHost.innerHTML = '<tr><td colspan="6" class="muted">口コミはまだありません。</td></tr>';
      } else {
        revHost.innerHTML = revs.map(function (r) {
          var officeName = r.officeName || (store.getOffice(r.officeId) || {}).name || r.officeId;
          return '<tr>' +
            '<td>' + esc(r.date || ui.formatDate(r.createdAt)) + '</td>' +
            '<td><strong>' + esc(officeName) + '</strong></td>' +
            '<td>' + esc(r.companyName) + '</td>' +
            '<td>' + '★'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 0))) + '</td>' +
            '<td>' + (r.title ? '<strong>' + esc(r.title) + '</strong><br>' : '') +
              '<span style="font-size:var(--fs-xs)">' + esc((r.body || '').slice(0, 80)) + ((r.body || '').length > 80 ? '…' : '') + '</span>' +
              (r.reply ? '<br><span style="font-size:var(--fs-xs)" class="muted">↳ 返信: ' + esc(r.reply.slice(0, 60)) + (r.reply.length > 60 ? '…' : '') + '</span>' : '') + '</td>' +
            '<td>' + reviewStatusSelect(r) +
              '<br><button class="btn btn--ghost btn--sm" type="button" data-review-reply="' + esc(r.id) + '" style="margin-top:.4rem">' + (r.reply ? '返信を編集' : '事業所返信を追加') + '</button></td>' +
            '</tr>';
        }).join('');
        revHost.querySelectorAll('select[data-review-status]').forEach(function (sel) {
          sel.addEventListener('change', function () {
            store.updateReview(sel.getAttribute('data-review-status'), { status: sel.value });
            ui.toast('口コミのステータスを更新しました', 'success');
            renderAdmin();
          });
        });
        // 事業所の反論・釈明を運営が代理入力（福祉領域の公平性＝反論権の担保）
        revHost.querySelectorAll('button[data-review-reply]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-review-reply');
            var cur = (store.getReviews().filter(function (x) { return x.id === id; })[0] || {}).reply || '';
            var val = window.prompt('事業所からの返信を入力してください（口コミの下に掲載されます。空にすると削除します）。', cur);
            if (val === null) return;
            store.updateReview(id, { reply: val.trim() });
            ui.toast('事業所の返信を保存しました', 'success');
            renderAdmin();
          });
        });
      }
    }

    // registrations
    var regHost = document.querySelector('[data-admin-regs]');
    if (regHost) {
      var rows = [];
      companies.forEach(function (c) { rows.push({ t: '企業', name: c.name, sub: c.industry || '', contact: c.contactName || '', when: c.createdAt }); });
      offices.forEach(function (o) { rows.push({ t: '事業所', name: o.name, sub: o.area || '', contact: o.contactName || '', when: o.createdAt }); });
      rows.sort(function (a, b) { return (b.when || '').localeCompare(a.when || ''); });
      regHost.innerHTML = rows.map(function (r) {
        return '<tr><td><span class="chip">' + esc(r.t) + '</span></td><td><strong>' + esc(r.name) + '</strong></td><td>' + esc(r.sub) + '</td><td>' + esc(r.contact) + '</td></tr>';
      }).join('') || '<tr><td colspan="4" class="muted">登録はまだありません。</td></tr>';
    }
  }

  function appStatusSelect(a) {
    var opts = ['新規', '対応中', '面談調整', 'マッチング成立', '見送り'];
    return '<select class="select" data-app-status="' + esc(a.id) + '" style="min-width:130px">' +
      opts.map(function (o) { return '<option value="' + o + '"' + (a.status === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>';
  }
  function jobStatusSelect(j) {
    var opts = ['募集中', '調整中', '成立'];
    return '<select class="select" data-job-status="' + esc(j.id) + '" style="min-width:110px">' +
      opts.map(function (o) { return '<option value="' + o + '"' + (j.status === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>';
  }
  function reviewStatusSelect(r) {
    var opts = ['承認待ち', '掲載中', '非掲載'];
    return '<select class="select" data-review-status="' + esc(r.id) + '" style="min-width:110px">' +
      opts.map(function (o) { return '<option value="' + o + '"' + (r.status === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>';
  }

  /* ---------------------------------------------------- shared helpers */
  function row(label, val) {
    if (!val) return '';
    return '<dt>' + esc(label) + '</dt><dd>' + ui.nl2br(val) + '</dd>';
  }
  function setText(sel, val) { var el = document.querySelector(sel); if (el) el.textContent = val; }
  function uniq(arr) { var seen = {}; var out = []; arr.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; out.push(x); } }); return out; }
  function splitTags(s) { return (s || '').split(/[,、\s]+/).map(function (t) { return t.trim(); }).filter(Boolean); }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function requireFields(form, names) {
    var firstInvalid = null;
    names.forEach(function (n) {
      var el = form.elements[n];
      if (!el) return;
      var empty = !String(el.value || '').trim();
      setFieldError(form, el, empty);
      if (empty && !firstInvalid) firstInvalid = el;
    });
    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  // Attach/remove an accessible error message for a field.
  function setFieldError(form, el, isError) {
    el.classList.toggle('is-invalid', isError);
    var errId = (el.id || el.name) + '-err';
    var errEl = document.getElementById(errId);
    if (isError) {
      el.setAttribute('aria-invalid', 'true');
      if (!errEl) {
        errEl = document.createElement('p');
        errEl.className = 'error-text';
        errEl.id = errId;
        (el.parentNode || form).appendChild(errEl);
      }
      var label = el.id ? form.querySelector('label[for="' + el.id + '"]') : null;
      var name = label ? label.textContent.replace(/必須|任意/g, '').trim() : 'この項目';
      errEl.textContent = name + 'を入力してください';
      var db = el.getAttribute('aria-describedby');
      if (!db || db.indexOf(errId) === -1) el.setAttribute('aria-describedby', (db ? db + ' ' : '') + errId);
    } else {
      el.removeAttribute('aria-invalid');
      if (errEl) errEl.remove();
    }
  }

  // Clear a field's error as soon as the user starts fixing it.
  function wireErrorClearing() {
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el && el.classList && el.classList.contains('is-invalid') && String(el.value || '').trim()) {
        el.classList.remove('is-invalid');
        el.removeAttribute('aria-invalid');
        var errEl = document.getElementById((el.id || el.name) + '-err');
        if (errEl) errEl.remove();
      }
    });
  }

  /* ---------- generic modal (with focus trap + background inert) ---------- */
  var modalEl;
  var lastFocused = null;
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function ensureModal() {
    if (modalEl) return modalEl;
    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<div class="modal__head"><h2 id="modal-title"></h2><button class="modal__close" aria-label="閉じる" data-modal-close>×</button></div>' +
      '<div class="modal__body"></div></div>';
    document.body.appendChild(modalEl);
    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl || e.target.hasAttribute('data-modal-close')) closeModal();
    });
    modalEl.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeModal(); return; }
      if (e.key !== 'Tab') return;
      var list = [].slice.call(modalEl.querySelectorAll(FOCUSABLE)).filter(function (x) { return x.offsetParent !== null; });
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    return modalEl;
  }
  function setBackgroundInert(on) {
    ['[data-header]', '#main', '[data-footer]'].forEach(function (sel) {
      var el = document.querySelector(sel);
      if (!el) return;
      if (on) { el.setAttribute('aria-hidden', 'true'); el.setAttribute('inert', ''); }
      else { el.removeAttribute('aria-hidden'); el.removeAttribute('inert'); }
    });
  }
  function openModal(title, bodyHtml) {
    ensureModal();
    lastFocused = document.activeElement;
    modalEl.querySelector('#modal-title').textContent = title;
    modalEl.querySelector('.modal__body').innerHTML = bodyHtml;
    modalEl.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    setBackgroundInert(true);
    var focusable = modalEl.querySelector('input, select, textarea, button, a[href]');
    if (focusable) setTimeout(function () { focusable.focus(); }, 40);
  }
  function closeModal() {
    if (!modalEl || !modalEl.classList.contains('is-open')) return;
    modalEl.classList.remove('is-open');
    document.body.style.overflow = '';
    setBackgroundInert(false);
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
    lastFocused = null;
  }

  var PAGES = {
    home: initHome,
    jobs: initJobs,
    offices: initOffices,
    shindan: initShindan,
    contact: initContact,
    'post-job': initPostJob,
    register: initRegister,
    guide: initGuide,
    admin: initAdmin
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
