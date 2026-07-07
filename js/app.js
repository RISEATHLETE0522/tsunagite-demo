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
          return '<tr>' +
            '<td>' + esc(ui.formatDate(a.createdAt)) + '<br><span class="muted" style="font-size:var(--fs-xs)">' + esc(ui.relTime(a.createdAt)) + '</span></td>' +
            '<td><strong>' + esc(a.officeName) + '</strong><br><span class="muted">' + esc(a.person) + '</span></td>' +
            '<td>' + esc(a.jobTitle) + '<br><span class="muted" style="font-size:var(--fs-xs)">' + esc(a.companyName) + '</span></td>' +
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
    'post-job': initPostJob,
    register: initRegister,
    guide: initGuide,
    admin: initAdmin
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
