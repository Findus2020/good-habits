// Datenhaltung: lokal (localStorage) + Synchronisation mit Supabase.
// Jede Änderung wird sofort lokal gespeichert und in eine Warteschlange gelegt,
// die an Supabase geschickt wird, sobald eine Verbindung besteht.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { todayKey } from './dates.js';

const LS_STATE = 'gh-state-v1';
const LS_QUEUE = 'gh-queue-v1';
const PAGE = 1000;

export const cloudEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let supabase = null;
// checks: "habitId|YYYY-MM-DD" -> 'done' | 'failed'  (kein Eintrag = offen)
// In Supabase: Zeile mit done=true = erledigt, done=false = fehlgeschlagen, keine Zeile = offen.
let state = { habits: [], checks: {} };
let queue = [];
let user = null;
let syncStatus = cloudEnabled ? 'idle' : 'local'; // local | idle | syncing | offline | error
let flushing = false;
const listeners = new Set();

const ck = (habitId, day) => `${habitId}|${day}`;
const now = () => new Date().toISOString();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(LS_STATE) || 'null');
    if (s && Array.isArray(s.habits)) state = { habits: s.habits, checks: s.checks || {} };
    // Altes Format (true = erledigt) umwandeln
    for (const k of Object.keys(state.checks)) if (state.checks[k] === true) state.checks[k] = 'done';
    queue = JSON.parse(localStorage.getItem(LS_QUEUE) || '[]');
    // Alte Warteschlangen-Einträge: done=false bedeutete "Haken entfernt" → jetzt Löschen
    queue = queue.map((it) =>
      it.table === 'checks' && it.op === 'upsert' && !it.v && it.row.done === false
        ? { table: 'checks', op: 'delete', v: 2, row: { habit_id: it.row.habit_id, day: it.row.day } }
        : it
    );
  } catch {
    queue = [];
  }
}

function save() {
  localStorage.setItem(LS_STATE, JSON.stringify(state));
  localStorage.setItem(LS_QUEUE, JSON.stringify(queue));
}

function emit() {
  for (const fn of listeners) fn();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---------- Lesen ----------

export function getHabits({ includeArchived = true } = {}) {
  const list = [...state.habits].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  return includeArchived ? list : list.filter((h) => !h.archived_date);
}

/** 'done' | 'failed' | null */
export function getStatus(habitId, day) {
  return state.checks[ck(habitId, day)] || null;
}

export function isDone(habitId, day) {
  return state.checks[ck(habitId, day)] === 'done';
}

export function getUser() {
  return user;
}

export function getSyncInfo() {
  return { status: syncStatus, pending: queue.length };
}

// ---------- Lokale Änderungen anwenden ----------

function applyLocal(item) {
  if (item.table === 'checks') {
    const k = ck(item.row.habit_id, item.row.day);
    if (item.op === 'delete') delete state.checks[k];
    else state.checks[k] = item.row.done ? 'done' : 'failed';
  } else if (item.table === 'habits') {
    if (item.op === 'delete') {
      state.habits = state.habits.filter((h) => h.id !== item.id);
      for (const k of Object.keys(state.checks)) if (k.startsWith(item.id + '|')) delete state.checks[k];
    } else {
      const i = state.habits.findIndex((h) => h.id === item.row.id);
      if (i >= 0) state.habits[i] = { ...state.habits[i], ...item.row };
      else state.habits.push({ ...item.row });
    }
  }
}

function mutate(items) {
  for (const item of items) {
    applyLocal(item);
    if (cloudEnabled) queue.push(item);
  }
  save();
  emit();
  flush();
}

// ---------- Schreiben ----------

/** status: 'done' | 'failed' | null (offen) */
export function setCheck(habitId, day, status) {
  if (status) {
    mutate([{ table: 'checks', op: 'upsert', v: 2, row: { habit_id: habitId, day, done: status === 'done', updated_at: now() } }]);
  } else {
    mutate([{ table: 'checks', op: 'delete', v: 2, row: { habit_id: habitId, day } }]);
  }
}

export function addHabit(name, startDate = todayKey()) {
  const maxOrder = state.habits.reduce((m, h) => Math.max(m, h.sort_order), -1);
  const row = {
    id: crypto.randomUUID(),
    name: name.trim(),
    sort_order: maxOrder + 1,
    start_date: startDate,
    archived_date: null,
    updated_at: now(),
  };
  mutate([{ table: 'habits', op: 'upsert', row }]);
  return row;
}

export function updateHabit(id, patch) {
  const h = state.habits.find((x) => x.id === id);
  if (!h) return;
  mutate([{ table: 'habits', op: 'upsert', row: { ...h, ...patch, updated_at: now() } }]);
}

export function deleteHabit(id) {
  mutate([{ table: 'habits', op: 'delete', id }]);
}

export function moveHabit(id, direction) {
  const list = getHabits();
  const i = list.findIndex((h) => h.id === id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  mutate(list.map((h, idx) => ({ table: 'habits', op: 'upsert', row: { ...h, sort_order: idx, updated_at: now() } })));
}

// ---------- Export / Import ----------

export function exportData() {
  const checks = Object.keys(state.checks).map((k) => {
    const [habit_id, day] = k.split('|');
    return { habit_id, day, status: state.checks[k] };
  });
  return { app: 'good-habits', version: 2, exported_at: now(), habits: getHabits(), checks };
}

export function importData(data) {
  if (!data || data.app !== 'good-habits' || !Array.isArray(data.habits)) throw new Error('Keine gültige Good-Habits-Datei.');
  const items = [];
  for (const h of data.habits) {
    items.push({
      table: 'habits',
      op: 'upsert',
      row: {
        id: h.id,
        name: h.name,
        sort_order: h.sort_order ?? 0,
        start_date: h.start_date,
        archived_date: h.archived_date ?? null,
        updated_at: now(),
      },
    });
  }
  for (const c of data.checks || []) {
    const done = (c.status || 'done') === 'done';
    items.push({ table: 'checks', op: 'upsert', v: 2, row: { habit_id: c.habit_id, day: c.day, done, updated_at: now() } });
  }
  mutate(items);
  return { habits: data.habits.length, checks: (data.checks || []).length };
}

// ---------- Synchronisation ----------

function setStatus(s) {
  if (syncStatus !== s) {
    syncStatus = s;
    emit();
  }
}

async function sendItem(item) {
  if (item.table === 'habits' && item.op === 'delete') {
    return supabase.from('habits').delete().eq('id', item.id);
  }
  if (item.table === 'checks' && item.op === 'delete') {
    return supabase.from('checks').delete().eq('habit_id', item.row.habit_id).eq('day', item.row.day);
  }
  return supabase.from(item.table).upsert(item.row);
}

export async function flush() {
  if (!cloudEnabled || !user || flushing) return;
  if (!navigator.onLine) return setStatus('offline');
  flushing = true;
  setStatus('syncing');
  try {
    while (queue.length) {
      const item = queue[0];
      const { error } = await sendItem(item);
      if (error) {
        // Datenbankfehler (z. B. Gewohnheit wurde auf anderem Gerät gelöscht): Eintrag verwerfen.
        // Netzwerkfehler: später erneut versuchen.
        if (error.code && !String(error.message || '').includes('fetch')) {
          console.warn('Änderung verworfen:', error, item);
          queue.shift();
          save();
          continue;
        }
        setStatus(navigator.onLine ? 'error' : 'offline');
        return;
      }
      queue.shift();
      save();
    }
    setStatus('idle');
  } catch (e) {
    console.warn(e);
    setStatus(navigator.onLine ? 'error' : 'offline');
  } finally {
    flushing = false;
    emit();
  }
}

async function fetchAll(table, columns) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

/** Erst eigene Änderungen hochladen, dann den Stand vom Server holen. */
export async function sync() {
  if (!cloudEnabled || !user) return;
  await flush();
  if (queue.length || !navigator.onLine) return;
  try {
    setStatus('syncing');
    const [habits, checks] = await Promise.all([
      fetchAll('habits', 'id,name,sort_order,start_date,archived_date,updated_at'),
      fetchAll('checks', 'habit_id,day,done'),
    ]);
    const next = { habits, checks: {} };
    for (const c of checks) next.checks[ck(c.habit_id, c.day)] = c.done ? 'done' : 'failed';
    state = next;
    for (const item of queue) applyLocal(item); // inzwischen entstandene Änderungen behalten
    save();
    setStatus('idle');
  } catch (e) {
    console.warn(e);
    setStatus(navigator.onLine ? 'error' : 'offline');
  }
  emit();
}

// ---------- Anmeldung ----------

const AUTH_ERRORS = {
  'Invalid login credentials': 'E-Mail oder Passwort ist falsch.',
  'Email not confirmed': 'Bitte bestätige zuerst deine E-Mail-Adresse (Link in der Mail).',
  'User already registered': 'Für diese E-Mail gibt es schon ein Konto.',
  'Signups not allowed for this instance': 'Neue Konten sind deaktiviert.',
};

function translate(error) {
  const msg = error?.message || String(error);
  for (const [en, de] of Object.entries(AUTH_ERRORS)) if (msg.includes(en)) return de;
  if (msg.toLowerCase().includes('password')) return 'Das Passwort muss mindestens 6 Zeichen lang sein.';
  if (msg.toLowerCase().includes('fetch')) return 'Keine Verbindung zum Server.';
  return msg;
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(translate(error));
}

export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw new Error(translate(error));
  return { needsConfirmation: !data.session };
}

export async function signOut() {
  await supabase.auth.signOut();
  state = { habits: [], checks: {} };
  queue = [];
  save();
  emit();
}

// ---------- Start ----------

export async function init() {
  load();
  if (!cloudEnabled) return;

  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  const { data } = await supabase.auth.getSession();
  user = data.session?.user ?? null;

  supabase.auth.onAuthStateChange((_event, session) => {
    const prev = user?.id;
    user = session?.user ?? null;
    if (user && user.id !== prev) sync();
    emit();
  });

  window.addEventListener('online', () => sync());
  window.addEventListener('offline', () => setStatus('offline'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sync();
  });

  if (user) sync();
}
