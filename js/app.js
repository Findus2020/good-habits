import * as store from './store.js';
import { compute, LEVEL_TITLES, BADGES, isActive, XP_DONE, XP_MISSED, XP_PERFECT } from './game.js';
import { todayKey, addDays, formatLong, formatShort, relativeLabel, weekdayIndex, fromKey } from './dates.js';

const app = document.getElementById('app');

const ui = {
  tab: 'today',
  day: todayKey(),
  editing: null,
  drafts: {},
  authMode: 'signin',
  authError: '',
  authInfo: '',
  authBusy: false,
  ready: false,
};

let lastToday = todayKey();

// ---------- Hilfsfunktionen ----------

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmtXp = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '±0');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function game() {
  return compute(store.getHabits(), store.getStatus, todayKey());
}

const ICONS = {
  today: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  stats: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  badges: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
};
const icon = (name, cls = 'icon') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

// ---------- Rendern ----------

function render() {
  // Fokus und Cursor in Eingabefeldern über das Neuzeichnen hinweg erhalten
  const active = document.activeElement;
  const focusId = active && active.id && app.contains(active) ? active.id : null;
  const sel = focusId && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;

  if (!ui.ready) {
    app.innerHTML = '<div class="loading">Lade …</div>';
  } else if (store.cloudEnabled && !store.getUser()) {
    app.innerHTML = renderAuth();
  } else {
    const g = game();
    const view = { today: renderToday, stats: renderStats, badges: renderBadges, settings: renderSettings }[ui.tab](g);
    app.innerHTML = `${renderHeader()}<main class="view">${view}</main>${renderTabs()}`;
  }

  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) {
      el.focus({ preventScroll: true });
      if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch {}
    }
  }
}

function renderHeader() {
  const { status, pending } = store.getSyncInfo();
  const labels = {
    local: 'Nur lokal',
    idle: 'Synchronisiert',
    syncing: 'Synchronisiere …',
    offline: pending ? `Offline · ${pending} ausstehend` : 'Offline',
    error: 'Sync-Fehler',
  };
  return `
    <header class="topbar">
      <div class="brand">${icon('check', 'brand-icon')}<span>Good Habits</span></div>
      <button class="sync sync-${status}" data-act="sync" title="Jetzt synchronisieren"><span class="dot"></span>${labels[status]}</button>
    </header>`;
}

function renderTabs() {
  const tabs = [
    ['today', 'Heute'],
    ['stats', 'Statistik'],
    ['badges', 'Erfolge'],
    ['settings', 'Gewohnheiten'],
  ];
  return `<nav class="tabbar">${tabs
    .map(([id, label]) => `<button class="tab ${ui.tab === id ? 'active' : ''}" data-act="tab" data-tab="${id}">${icon(id)}<span>${label}</span></button>`)
    .join('')}</nav>`;
}

function renderLevelCard(g, big = false) {
  const L = g.level;
  return `
    <section class="card level-card ${big ? 'big' : ''}">
      <div class="level-row">
        <div class="level-num" aria-label="Level ${L.level}">${L.level}</div>
        <div class="level-text">
          <div class="level-title">Level ${L.level} · ${esc(L.title)}</div>
          <div class="muted small">${g.xp} XP · noch ${L.next - g.xp} XP bis Level ${L.level + 1}</div>
        </div>
      </div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(L.progress * 100)}">
        <div class="bar-fill" style="width:${Math.max(2, L.progress * 100)}%"></div>
      </div>
    </section>`;
}

function renderAddForm(placeholder = 'Neue Gewohnheit, z. B. Zahnseide benutzt') {
  return `
    <form class="add-form" data-form="add">
      <input id="new-habit" data-draft="new-habit" type="text" maxlength="80" placeholder="${placeholder}" value="${esc(ui.drafts['new-habit'] || '')}" autocomplete="off">
      <button class="btn primary" type="submit">Hinzufügen</button>
    </form>`;
}

function renderToday(g) {
  const today = todayKey();
  const day = ui.day;
  const isToday = day === today;
  const habits = store.getHabits().filter((h) => isActive(h, day));
  const info = g.days[day] || { xp: 0, done: 0, total: habits.length, perfect: false };
  const all = store.getHabits();

  let list;
  if (!all.length) {
    list = `
      <div class="empty">
        <div class="empty-emoji">🌱</div>
        <p><strong>Willkommen!</strong> Leg deine erste gute Gewohnheit an.</p>
        <p class="muted small">Jeden Tag abhaken bringt XP. Was bis Mitternacht nicht abgehakt ist, kostet Punkte.</p>
      </div>`;
  } else if (!habits.length) {
    list = `<div class="empty"><p class="muted">An diesem Tag war noch keine Gewohnheit aktiv.</p></div>`;
  } else {
    list = `<ul class="habit-list">${habits
      .map((h) => {
        const status = store.getStatus(h.id, day);
        const done = status === 'done';
        const failed = status === 'failed';
        const missed = !status && day < today;
        const streak = g.perHabit[h.id]?.current || 0;
        let meta = '';
        if (failed) meta = `<span class="tag miss">${fmtXp(XP_MISSED)} XP</span>`;
        else if (missed) meta = `<span class="tag miss">verpasst · ${fmtXp(XP_MISSED)}</span>`;
        else if (isToday && streak > 0) meta = `<span class="tag streak">🔥 ${streak}</span>`;
        return `
          <li class="habit-row">
            <button class="habit ${done ? 'done' : ''} ${failed ? 'failed' : ''} ${missed ? 'missed' : ''}" data-act="toggle" data-id="${h.id}" aria-pressed="${done}">
              <span class="check">${icon(failed ? 'x' : 'check')}</span>
              <span class="habit-name">${esc(h.name)}</span>
              ${meta}
            </button>
            <button class="fail-btn ${failed ? 'active' : ''}" data-act="fail" data-id="${h.id}" aria-pressed="${failed}" aria-label="${esc(h.name)}: nicht geschafft" title="Nicht geschafft">${icon('x')}</button>
          </li>`;
      })
      .join('')}</ul>`;
  }

  const progress = info.total ? info.done / info.total : 0;
  const summary = habits.length
    ? `
      <div class="day-summary">
        <div class="day-progress"><div style="width:${progress * 100}%"></div></div>
        <div class="day-summary-text">
          <span><strong>${info.done}</strong> von ${info.total} erledigt</span>
          <span class="xp ${info.xp < 0 ? 'neg' : ''}">${fmtXp(info.xp)} XP</span>
        </div>
      </div>`
    : '';

  const banner = info.perfect ? `<div class="banner">🎉 Perfekter Tag! <strong>${fmtXp(XP_PERFECT)} XP</strong> Bonus</div>` : '';

  return `
    ${renderLevelCard(g)}
    <div class="day-nav">
      <button class="icon-btn" data-act="prev-day" aria-label="Vorheriger Tag">${icon('left')}</button>
      <div class="day-title">
        <div class="day-label">${relativeLabel(day)}</div>
        <div class="muted small">${formatLong(day)}</div>
      </div>
      <button class="icon-btn" data-act="next-day" aria-label="Nächster Tag" ${isToday ? 'disabled' : ''}>${icon('right')}</button>
    </div>
    ${!isToday ? `<button class="link center" data-act="go-today">Zurück zu heute</button>` : ''}
    ${summary}
    ${banner}
    ${list}
    ${isToday ? renderAddForm(all.length ? 'Weitere Gewohnheit hinzufügen …' : undefined) : ''}`;
}

function heatClass(info) {
  if (!info || !info.total) return 'h-none';
  const r = info.done / info.total;
  if (r === 0) return 'h0';
  if (r < 0.34) return 'h1';
  if (r < 0.67) return 'h2';
  if (r < 1) return 'h3';
  return 'h4';
}

function renderHeatmap(g) {
  const today = todayKey();
  const weeks = 20;
  const start = addDays(today, -weekdayIndex(today) - (weeks - 1) * 7); // Montag vor 19 Wochen
  let cols = '';
  let months = '';
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const monday = addDays(start, w * 7);
    const m = fromKey(monday).getMonth();
    months += `<span>${m !== lastMonth ? fromKey(monday).toLocaleDateString('de-DE', { month: 'short' }) : ''}</span>`;
    lastMonth = m;
    let cells = '';
    for (let d = 0; d < 7; d++) {
      const day = addDays(monday, d);
      if (day > today) {
        cells += '<span class="cell h-future"></span>';
        continue;
      }
      const info = g.days[day];
      const label = info && info.total ? `${formatShort(day)}: ${info.done} von ${info.total} erledigt` : `${formatShort(day)}: keine Gewohnheit aktiv`;
      cells += `<button class="cell ${heatClass(info)} ${day === today ? 'is-today' : ''}" data-act="goto-day" data-day="${day}" title="${label}" aria-label="${label}"></button>`;
    }
    cols += `<div class="heat-col">${cells}</div>`;
  }
  return `
    <section class="card">
      <h2>Letzte 20 Wochen</h2>
      <div class="heat-wrap">
        <div class="heat-days"><span>Mo</span><span></span><span>Mi</span><span></span><span>Fr</span><span></span><span>So</span></div>
        <div class="heat-main">
          <div class="heat-months">${months}</div>
          <div class="heat-grid">${cols}</div>
        </div>
      </div>
      <div class="heat-legend">
        <span class="muted small">0 %</span>
        <span class="cell h0"></span><span class="cell h1"></span><span class="cell h2"></span><span class="cell h3"></span><span class="cell h4"></span>
        <span class="muted small">100 % erledigt</span>
      </div>
      <p class="muted small hint">Tipp: Auf einen Tag tippen, um ihn zu bearbeiten.</p>
    </section>`;
}

function renderHabitStats(g, h) {
  const s = g.perHabit[h.id];
  const today = todayKey();
  let strip = '';
  for (let i = 29; i >= 0; i--) {
    const day = addDays(today, -i);
    let cls = 'na';
    let label = 'nicht aktiv';
    if (isActive(h, day)) {
      const st = store.getStatus(h.id, day);
      if (st === 'done') { cls = 'ok'; label = 'erledigt'; }
      else if (st === 'failed') { cls = 'miss'; label = 'nicht geschafft'; }
      else if (day < today) { cls = 'miss'; label = 'verpasst'; }
      else { cls = 'open'; label = 'offen'; }
    }
    strip += `<span class="strip-cell ${cls}" title="${formatShort(day)}: ${label}"></span>`;
  }
  return `
    <div class="habit-stat">
      <div class="habit-stat-head">
        <span class="habit-stat-name">${esc(h.name)}${h.archived_date ? ' <span class="tag">archiviert</span>' : ''}</span>
        <span class="tag streak">🔥 ${s.current}</span>
      </div>
      <div class="strip">${strip}</div>
      <div class="habit-stat-nums muted small">
        <span>Rekord: <strong>${s.best}</strong> Tage</span>
        <span>7 Tage: <strong>${pct(s.done7, s.due7)} %</strong></span>
        <span>30 Tage: <strong>${pct(s.done30, s.due30)} %</strong></span>
      </div>
    </div>`;
}

function renderStats(g) {
  const habits = store.getHabits();
  if (!habits.length) return `<div class="empty"><p class="muted">Noch keine Daten – leg zuerst eine Gewohnheit an.</p></div>`;
  const tiles = [
    [g.xp, 'XP gesamt'],
    [g.totalChecks, 'Haken gesamt'],
    [g.perfectDays, 'Perfekte Tage'],
    [g.bestStreak, 'Längster Streak'],
  ];
  return `
    <div class="tiles">${tiles.map(([v, l]) => `<div class="tile"><div class="tile-val">${v}</div><div class="tile-label">${l}</div></div>`).join('')}</div>
    ${renderHeatmap(g)}
    <section class="card">
      <h2>Pro Gewohnheit</h2>
      ${habits.map((h) => renderHabitStats(g, h)).join('')}
      <div class="strip-legend muted small">
        <span><span class="strip-cell ok"></span> erledigt</span>
        <span><span class="strip-cell miss"></span> verpasst / nicht geschafft</span>
        <span><span class="strip-cell open"></span> heute offen</span>
      </div>
    </section>`;
}

function renderBadges(g) {
  const count = Object.keys(g.earned).length;
  const ladder = LEVEL_TITLES.map((title, k) => {
    const lvl = k + 1;
    const from = 75 * k * (k + 1);
    const cls = lvl === g.level.level ? 'current' : lvl < g.level.level ? 'reached' : '';
    return `<li class="${cls}"><span class="ladder-num">${lvl}</span><span>${title}</span><span class="muted small">${from} XP</span></li>`;
  }).join('');
  return `
    ${renderLevelCard(g, true)}
    <section class="card">
      <h2>Abzeichen <span class="muted small">${count} von ${BADGES.length}</span></h2>
      <div class="badges">${BADGES.map((b) => {
        const day = g.earned[b.id];
        return `
          <div class="badge ${day ? 'earned' : 'locked'}">
            <div class="badge-icon">${day ? b.icon : '🔒'}</div>
            <div class="badge-name">${b.name}</div>
            <div class="badge-desc muted small">${b.desc}</div>
            ${day ? `<div class="badge-date small">${formatShort(day)}</div>` : ''}
          </div>`;
      }).join('')}</div>
    </section>
    <section class="card">
      <h2>So gibt es Punkte</h2>
      <ul class="rules">
        <li><strong>${fmtXp(XP_DONE)} XP</strong> pro abgehakter Gewohnheit</li>
        <li><strong>×1,5</strong> ab 7 Tagen Streak, <strong>×2</strong> ab 30 Tagen</li>
        <li><strong>${fmtXp(XP_PERFECT)} XP</strong> Bonus für einen perfekten Tag</li>
        <li><strong>${fmtXp(XP_MISSED)} XP</strong> für jede Gewohnheit, die um Mitternacht nicht abgehakt ist – auch an Tagen, an denen du gar nicht trackst</li>
        <li><strong>${fmtXp(XP_MISSED)} XP</strong> sofort, wenn du eine Gewohnheit mit ✗ als „nicht geschafft“ markierst – der Streak endet dann direkt</li>
        <li>Nachträglich abhaken nimmt die Strafe wieder zurück.</li>
      </ul>
    </section>
    <section class="card">
      <h2>Level</h2>
      <ol class="ladder">${ladder}</ol>
    </section>`;
}

function renderHabitRow(h, i, n) {
  if (ui.editing === h.id) {
    const name = ui.drafts['edit-name'] ?? h.name;
    const start = ui.drafts['edit-start'] ?? h.start_date;
    return `
      <li class="edit-row">
        <form data-form="edit" data-id="${h.id}">
          <label>Name<input id="edit-name" data-draft="edit-name" type="text" maxlength="80" value="${esc(name)}"></label>
          <label>Zählt ab<input id="edit-start" data-draft="edit-start" type="date" value="${start}" max="${todayKey()}"></label>
          <div class="edit-actions">
            <button class="btn primary" type="submit">Speichern</button>
            <button class="btn" type="button" data-act="cancel-edit">Abbrechen</button>
          </div>
          <div class="edit-actions">
            <button class="btn" type="button" data-act="archive" data-id="${h.id}">${h.archived_date ? 'Wieder aktivieren' : 'Archivieren'}</button>
            <button class="btn danger" type="button" data-act="delete" data-id="${h.id}">Löschen</button>
          </div>
          <p class="muted small">Archivieren: zählt ab heute nicht mehr, Historie bleibt erhalten. Löschen entfernt auch alle Haken.</p>
        </form>
      </li>`;
  }
  return `
    <li class="manage-row ${h.archived_date ? 'archived' : ''}">
      <span class="manage-name">${esc(h.name)}${h.archived_date ? ' <span class="tag">archiviert</span>' : ''}
        <span class="muted small block">seit ${formatShort(h.start_date)}</span></span>
      <button class="icon-btn" data-act="up" data-id="${h.id}" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
      <button class="icon-btn" data-act="down" data-id="${h.id}" aria-label="Nach unten" ${i === n - 1 ? 'disabled' : ''}>${icon('down')}</button>
      <button class="icon-btn" data-act="edit" data-id="${h.id}" aria-label="Bearbeiten">${icon('edit')}</button>
    </li>`;
}

function renderSettings() {
  const habits = store.getHabits();
  const user = store.getUser();
  const { status, pending } = store.getSyncInfo();
  return `
    <section class="card">
      <h2>Meine Gewohnheiten</h2>
      ${habits.length ? `<ul class="manage-list">${habits.map((h, i) => renderHabitRow(h, i, habits.length)).join('')}</ul>` : '<p class="muted">Noch keine Gewohnheiten.</p>'}
      ${renderAddForm()}
    </section>
    <section class="card">
      <h2>Daten</h2>
      <p class="muted small">Sicherungskopie herunterladen, z. B. um sie in OneDrive abzulegen.</p>
      <div class="btn-row">
        <button class="btn" data-act="export-json">Backup (JSON)</button>
        <button class="btn" data-act="export-csv">Tabelle (CSV)</button>
        <label class="btn">Backup einspielen<input type="file" accept="application/json,.json" data-act="import" hidden></label>
      </div>
    </section>
    <section class="card">
      <h2>Konto &amp; Sync</h2>
      ${store.cloudEnabled
        ? `<p>Angemeldet als <strong>${esc(user?.email || '')}</strong></p>
           <p class="muted small">Status: ${{ idle: 'synchronisiert', syncing: 'synchronisiere …', offline: 'offline', error: 'Fehler beim Synchronisieren' }[status] || status}${pending ? ` · ${pending} Änderung(en) warten` : ''}</p>
           <div class="btn-row">
             <button class="btn" data-act="sync">Jetzt synchronisieren</button>
             <button class="btn" data-act="signout">Abmelden</button>
           </div>`
        : `<p class="muted small">Sync ist noch nicht eingerichtet – die Daten liegen nur in diesem Browser.</p>`}
    </section>
    <section class="card">
      <h2>Auf dem iPhone installieren</h2>
      <ol class="rules">
        <li>Diese Seite in <strong>Safari</strong> öffnen</li>
        <li>Auf <strong>Teilen</strong> tippen (Quadrat mit Pfeil)</li>
        <li><strong>Zum Home-Bildschirm</strong> wählen</li>
      </ol>
    </section>`;
}

function renderAuth() {
  const signup = ui.authMode === 'signup';
  return `
    <main class="auth">
      <div class="auth-logo">${icon('check', 'brand-icon big')}</div>
      <h1>Good Habits</h1>
      <p class="muted">${signup ? 'Konto anlegen' : 'Anmelden, um deine Gewohnheiten zu synchronisieren'}</p>
      <form class="card auth-form" data-form="auth">
        <label>E-Mail<input id="auth-email" data-draft="auth-email" type="email" autocomplete="email" required value="${esc(ui.drafts['auth-email'] || '')}"></label>
        <label>Passwort<input id="auth-pass" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="6" required></label>
        ${ui.authError ? `<p class="error">${esc(ui.authError)}</p>` : ''}
        ${ui.authInfo ? `<p class="info">${esc(ui.authInfo)}</p>` : ''}
        <button class="btn primary" type="submit" ${ui.authBusy ? 'disabled' : ''}>${ui.authBusy ? 'Bitte warten …' : signup ? 'Konto erstellen' : 'Anmelden'}</button>
      </form>
      <button class="link" data-act="auth-mode">${signup ? 'Ich habe schon ein Konto' : 'Noch kein Konto? Konto erstellen'}</button>
    </main>`;
}

// ---------- Feedback: Toasts & Konfetti ----------

function toast(text, kind = '') {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, 2600);
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.getElementById('confetti');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const colors = ['#16a34a', '#22c55e', '#facc15', '#3b82f6', '#f97316', '#ec4899'];
  const parts = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80,
    y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 12 - 4,
    r: Math.random() * 6 + 4,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    c: colors[(Math.random() * colors.length) | 0],
  }));
  const startT = performance.now();
  canvas.style.display = 'block';
  (function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.35;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (t - startT < 2800) requestAnimationFrame(frame);
    else {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      canvas.style.display = 'none';
    }
  })(startT);
}

// ---------- Aktionen ----------

function changeStatus(habitId, status) {
  const day = ui.day;
  const before = game();
  const streakBefore = before.perHabit[habitId]?.current || 0;
  store.setCheck(habitId, day, status);
  const after = game();

  if (status === 'done' && navigator.vibrate) navigator.vibrate(15);

  const delta = (after.days[day]?.xp ?? 0) - (before.days[day]?.xp ?? 0);
  const becamePerfect = after.days[day]?.perfect && !before.days[day]?.perfect;
  const levelUp = after.level.level > before.level.level;
  const newBadges = BADGES.filter((b) => after.earned[b.id] && !before.earned[b.id]);

  if (levelUp) {
    confetti();
    toast(`⬆️ Level ${after.level.level} erreicht: ${after.level.title}!`, 'big');
  } else if (becamePerfect) {
    confetti();
    toast(`🎉 Perfekter Tag! ${fmtXp(delta)} XP`, 'big');
  } else if (status === 'failed' && day === todayKey() && streakBefore > 1) {
    toast(`${fmtXp(delta)} XP · ${streakBefore}-Tage-Streak beendet`, 'neg');
  } else if (delta) {
    toast(`${fmtXp(delta)} XP`, delta < 0 ? 'neg' : '');
  }
  for (const b of newBadges) toast(`${b.icon} Neues Abzeichen: ${b.name}`, 'big');
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportCsv() {
  const habits = store.getHabits();
  const today = todayKey();
  const lines = ['Datum;Gewohnheit;Status'];
  const label = { done: 'erledigt', failed: 'nicht geschafft' };
  const first = habits.map((h) => h.start_date).sort()[0];
  if (first) {
    for (let day = first; day <= today; day = addDays(day, 1)) {
      for (const h of habits) {
        if (!isActive(h, day)) continue;
        const st = store.getStatus(h.id, day);
        lines.push(`${day};"${h.name.replace(/"/g, '""')}";${st ? label[st] : day < today ? 'verpasst' : 'offen'}`);
      }
    }
  }
  download(`good-habits-${today}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.tagName === 'INPUT') return;
  const id = el.dataset.id;
  switch (el.dataset.act) {
    case 'tab':
      ui.tab = el.dataset.tab;
      ui.editing = null;
      window.scrollTo(0, 0);
      break;
    case 'toggle':
      changeStatus(id, store.getStatus(id, ui.day) === 'done' ? null : 'done');
      break;
    case 'fail':
      changeStatus(id, store.getStatus(id, ui.day) === 'failed' ? null : 'failed');
      break;
    case 'prev-day':
      ui.day = addDays(ui.day, -1);
      break;
    case 'next-day':
      if (ui.day < todayKey()) ui.day = addDays(ui.day, 1);
      break;
    case 'go-today':
      ui.day = todayKey();
      break;
    case 'goto-day':
      ui.day = el.dataset.day;
      ui.tab = 'today';
      window.scrollTo(0, 0);
      break;
    case 'up':
      store.moveHabit(id, -1);
      break;
    case 'down':
      store.moveHabit(id, 1);
      break;
    case 'edit':
      ui.editing = id;
      delete ui.drafts['edit-name'];
      delete ui.drafts['edit-start'];
      break;
    case 'cancel-edit':
      ui.editing = null;
      break;
    case 'archive': {
      const h = store.getHabits().find((x) => x.id === id);
      store.updateHabit(id, { archived_date: h.archived_date ? null : todayKey() });
      ui.editing = null;
      break;
    }
    case 'delete': {
      const h = store.getHabits().find((x) => x.id === id);
      if (confirm(`„${h.name}“ endgültig löschen? Alle Haken dieser Gewohnheit gehen verloren. Das kann nicht rückgängig gemacht werden.`)) {
        store.deleteHabit(id);
        ui.editing = null;
      }
      break;
    }
    case 'export-json':
      download(`good-habits-backup-${todayKey()}.json`, JSON.stringify(store.exportData(), null, 2), 'application/json');
      break;
    case 'export-csv':
      exportCsv();
      break;
    case 'sync':
      store.sync();
      break;
    case 'signout':
      if (confirm('Abmelden? Deine Daten bleiben in der Cloud gespeichert.')) await store.signOut();
      break;
    case 'auth-mode':
      ui.authMode = ui.authMode === 'signin' ? 'signup' : 'signin';
      ui.authError = '';
      ui.authInfo = '';
      break;
  }
  render();
});

app.addEventListener('input', (e) => {
  const key = e.target.dataset?.draft;
  if (key) ui.drafts[key] = e.target.value;
});

app.addEventListener('change', async (e) => {
  if (e.target.dataset?.act !== 'import') return;
  const file = e.target.files[0];
  if (!file) return;
  try {
    const res = store.importData(JSON.parse(await file.text()));
    toast(`Importiert: ${res.habits} Gewohnheiten, ${res.checks} Haken`);
  } catch (err) {
    alert(`Import fehlgeschlagen: ${err.message}`);
  }
  e.target.value = '';
  render();
});

app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  switch (form.dataset.form) {
    case 'add': {
      const name = (ui.drafts['new-habit'] || '').trim();
      if (!name) return;
      store.addHabit(name);
      ui.drafts['new-habit'] = '';
      toast(`„${name}“ hinzugefügt`);
      break;
    }
    case 'edit': {
      const name = (ui.drafts['edit-name'] ?? '').trim();
      const start = ui.drafts['edit-start'];
      const patch = {};
      if (name) patch.name = name;
      if (start && start <= todayKey()) patch.start_date = start;
      if (Object.keys(patch).length) store.updateHabit(form.dataset.id, patch);
      ui.editing = null;
      break;
    }
    case 'auth': {
      const email = form.querySelector('#auth-email').value.trim();
      const pass = form.querySelector('#auth-pass').value;
      ui.authBusy = true;
      ui.authError = '';
      ui.authInfo = '';
      render();
      try {
        if (ui.authMode === 'signup') {
          const { needsConfirmation } = await store.signUp(email, pass);
          if (needsConfirmation) {
            ui.authMode = 'signin';
            ui.authInfo = 'Fast geschafft: Bestätige deine E-Mail über den Link in der Mail und melde dich dann hier an.';
          }
        } else {
          await store.signIn(email, pass);
        }
      } catch (err) {
        ui.authError = err.message;
      }
      ui.authBusy = false;
      break;
    }
  }
  render();
});

// ---------- Start ----------

store.subscribe(render);

// Tageswechsel um Mitternacht erkennen, während die App offen ist
setInterval(() => {
  const t = todayKey();
  if (t !== lastToday) {
    if (ui.day === lastToday) ui.day = t;
    lastToday = t;
    render();
  }
}, 30_000);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service Worker:', e));
}

(async () => {
  try {
    await store.init();
  } catch (e) {
    console.error(e);
    toast('Verbindung zum Server fehlgeschlagen – arbeite offline.', 'neg');
  }
  ui.ready = true;
  render();
})();
