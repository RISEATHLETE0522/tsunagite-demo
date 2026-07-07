/*
 * store.js — localStorage-backed data layer for「つなぐ」prototype
 * ------------------------------------------------------------------
 * This is the single seam between the UI and its data. Everything the
 * pages do (list jobs, post a job, apply, manage matches) goes through
 * window.TW.store. Today it is backed by localStorage so the demo works
 * offline and persists across reloads. To move to a real backend later
 * (e.g. Supabase), only the read/write functions below need to change —
 * the page code stays the same.
 */
(function () {
  'use strict';

  var NS = 'tw:v1:';
  var KEYS = {
    jobs: NS + 'jobs',
    companies: NS + 'companies',
    offices: NS + 'offices',
    applications: NS + 'applications',
    seeded: NS + 'seeded',
    role: NS + 'role'
  };

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function write(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  function uid(prefix) {
    var t = Date.now().toString(36);
    var r = Math.floor(Math.random() * 1e8).toString(36);
    return (prefix || 'id') + '-' + t + r;
  }

  // Seed the store from window.TW_SEED the first time the app is opened.
  // Only mark as seeded if every write succeeds — otherwise a partial write
  // under quota pressure would leave the site permanently empty.
  function seedIfNeeded(force) {
    var seeded = read(KEYS.seeded, false);
    if (seeded && !force) return;
    var seed = window.TW_SEED || {};
    var ok = write(KEYS.jobs, (seed.jobs || []).slice());
    ok = write(KEYS.companies, (seed.companies || []).slice()) && ok;
    ok = write(KEYS.offices, (seed.offices || []).slice()) && ok;
    ok = write(KEYS.applications, (seed.applications || []).slice()) && ok;
    if (ok) write(KEYS.seeded, true);
  }

  /* ---------- Jobs ---------- */
  function getJobs() { return read(KEYS.jobs, []); }
  function getJob(id) {
    return getJobs().filter(function (j) { return j.id === id; })[0] || null;
  }
  function addJob(job) {
    var jobs = getJobs();
    job.id = job.id || uid('job');
    job.createdAt = job.createdAt || new Date().toISOString();
    job.status = job.status || '募集中';
    job.source = job.source || 'user';
    jobs.unshift(job);
    return write(KEYS.jobs, jobs) ? job : false;
  }
  function updateJob(id, patch) {
    var jobs = getJobs();
    for (var i = 0; i < jobs.length; i++) {
      if (jobs[i].id === id) {
        jobs[i] = Object.assign({}, jobs[i], patch);
        return write(KEYS.jobs, jobs) ? jobs[i] : false;
      }
    }
    return null;
  }

  /* ---------- Applications (応募・問い合わせ) ---------- */
  function getApplications() { return read(KEYS.applications, []); }
  function applicationsForJob(jobId) {
    return getApplications().filter(function (a) { return a.jobId === jobId; });
  }
  function addApplication(app) {
    var apps = getApplications();
    app.id = app.id || uid('app');
    app.createdAt = app.createdAt || new Date().toISOString();
    app.status = app.status || '新規';
    apps.unshift(app);
    return write(KEYS.applications, apps) ? app : false;
  }
  function updateApplication(id, patch) {
    var apps = getApplications();
    for (var i = 0; i < apps.length; i++) {
      if (apps[i].id === id) {
        apps[i] = Object.assign({}, apps[i], patch);
        return write(KEYS.applications, apps) ? apps[i] : false;
      }
    }
    return null;
  }

  /* ---------- Companies & Offices (登録) ---------- */
  function getCompanies() { return read(KEYS.companies, []); }
  function addCompany(c) {
    var list = getCompanies();
    c.id = c.id || uid('company');
    c.createdAt = c.createdAt || new Date().toISOString();
    list.unshift(c);
    return write(KEYS.companies, list) ? c : false;
  }
  function getOffices() { return read(KEYS.offices, []); }
  function getOffice(id) {
    return getOffices().filter(function (o) { return o.id === id; })[0] || null;
  }
  function addOffice(o) {
    var list = getOffices();
    o.id = o.id || uid('office');
    o.createdAt = o.createdAt || new Date().toISOString();
    list.unshift(o);
    return write(KEYS.offices, list) ? o : false;
  }

  /* ---------- Demo role (企業 / 事業所 / 運営) ---------- */
  function getRole() { return read(KEYS.role, 'guest'); }
  function setRole(r) { write(KEYS.role, r); }

  /* ---------- Housekeeping ---------- */
  function resetAll() {
    seedIfNeeded(true);
  }
  function clearAll() {
    Object.keys(KEYS).forEach(function (k) {
      try { localStorage.removeItem(KEYS[k]); } catch (e) {}
    });
  }

  window.TW = window.TW || {};
  window.TW.store = {
    seedIfNeeded: seedIfNeeded,
    getJobs: getJobs,
    getJob: getJob,
    addJob: addJob,
    updateJob: updateJob,
    getApplications: getApplications,
    applicationsForJob: applicationsForJob,
    addApplication: addApplication,
    updateApplication: updateApplication,
    getCompanies: getCompanies,
    addCompany: addCompany,
    getOffices: getOffices,
    getOffice: getOffice,
    addOffice: addOffice,
    getRole: getRole,
    setRole: setRole,
    resetAll: resetAll,
    clearAll: clearAll,
    _keys: KEYS
  };
})();
