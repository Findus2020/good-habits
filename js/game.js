// Gamification: alles wird aus der Historie berechnet (deterministisch).
// Dadurch nimmt nachträgliches Abhaken Strafen automatisch zurück.
import { addDays } from './dates.js';

export const XP_DONE = 10;
export const XP_MISSED = -5;
export const XP_PERFECT = 20;

export const LEVEL_TITLES = [
  'Anfänger',
  'Neugierig',
  'Lehrling',
  'Gewohnheitstier',
  'Durchstarter',
  'Routinier',
  'Disziplin-Profi',
  'Meister der Routine',
  'Großmeister',
  'Legende',
];

export const BADGES = [
  { id: 'first_check', icon: '🌱', name: 'Erster Schritt', desc: 'Den ersten Haken gesetzt' },
  { id: 'first_perfect', icon: '⭐', name: 'Perfekter Tag', desc: 'Zum ersten Mal alles an einem Tag geschafft' },
  { id: 'comeback', icon: '🔄', name: 'Comeback', desc: 'Nach einem Tag mit Verpasstem ein perfekter Tag' },
  { id: 'streak7', icon: '🔥', name: 'Wochen-Streak', desc: '7 Tage am Stück bei einer Gewohnheit' },
  { id: 'perfect_week', icon: '🏆', name: 'Perfekte Woche', desc: '7 perfekte Tage am Stück' },
  { id: 'checks100', icon: '✅', name: 'Hundert Haken', desc: 'Insgesamt 100 Haken gesetzt' },
  { id: 'level5', icon: '🎖️', name: 'Durchstarter', desc: 'Level 5 erreicht' },
  { id: 'streak30', icon: '💪', name: 'Monats-Streak', desc: '30 Tage am Stück bei einer Gewohnheit' },
  { id: 'perfect_month', icon: '👑', name: 'Perfekter Monat', desc: '30 perfekte Tage am Stück' },
  { id: 'streak100', icon: '💎', name: 'Unaufhaltsam', desc: '100 Tage am Stück bei einer Gewohnheit' },
  { id: 'checks1000', icon: '🚀', name: 'Tausend Haken', desc: 'Insgesamt 1000 Haken gesetzt' },
  { id: 'level10', icon: '🏅', name: 'Legende', desc: 'Level 10 erreicht' },
];

/** XP-Schwelle, ab der Level (k+1) erreicht ist: 0, 150, 450, 900, 1500 … */
const threshold = (k) => 75 * k * (k + 1);

export function levelInfo(xp) {
  let k = 0;
  while (xp >= threshold(k + 1)) k++;
  const floor = threshold(k);
  const next = threshold(k + 1);
  return {
    level: k + 1,
    title: LEVEL_TITLES[Math.min(k, LEVEL_TITLES.length - 1)],
    floor,
    next,
    progress: (xp - floor) / (next - floor),
  };
}

export function streakMultiplier(streak) {
  if (streak >= 30) return 2;
  if (streak >= 7) return 1.5;
  return 1;
}

export function isActive(habit, day) {
  return habit.start_date <= day && (!habit.archived_date || day < habit.archived_date);
}

/**
 * @param habits  Liste der Gewohnheiten
 * @param getStatus  (habitId, day) => 'done' | 'failed' | null
 * @param today      'YYYY-MM-DD'
 */
export function compute(habits, getStatus, today) {
  const perHabit = {};
  const days = {}; // day -> { xp, done, total, missed, perfect }
  const earned = {}; // badgeId -> day
  let xp = 0;
  let totalChecks = 0;
  let perfectDays = 0;
  let bestStreak = 0;

  for (const h of habits) perHabit[h.id] = { current: 0, best: 0, done7: 0, due7: 0, done30: 0, due30: 0 };

  const starts = habits.map((h) => h.start_date).filter((d) => d <= today).sort();
  if (!starts.length) {
    return { xp, level: levelInfo(0), days, perHabit, earned, totalChecks, perfectDays, bestStreak, firstDay: today };
  }

  const firstDay = starts[0];
  const d7 = addDays(today, -6);
  const d30 = addDays(today, -29);
  let perfectRun = 0;
  let prevHadMissed = false;
  let maxLevel = 1;
  const earn = (id, day) => {
    if (!earned[id]) earned[id] = day;
  };

  for (let day = firstDay; day <= today; day = addDays(day, 1)) {
    const past = day < today;
    const active = habits.filter((h) => isActive(h, day));
    let dayXp = 0;
    let done = 0;
    let missed = 0;

    for (const h of active) {
      const s = perHabit[h.id];
      const status = getStatus(h.id, day);
      const ok = status === 'done';
      // Fehlgeschlagen zählt sofort (auch heute); offen erst, wenn der Tag vorbei ist.
      const failed = status === 'failed' || (!status && past);
      if (ok) {
        s.current++;
        s.best = Math.max(s.best, s.current);
        bestStreak = Math.max(bestStreak, s.current);
        dayXp += XP_DONE * streakMultiplier(s.current);
        done++;
        totalChecks++;
      } else if (failed) {
        s.current = 0;
        dayXp += XP_MISSED;
        missed++;
      }
      // Quoten: heute zählt nur, wenn schon entschieden
      const due = past || status ? 1 : 0;
      if (day >= d7) { s.due7 += due; s.done7 += ok ? 1 : 0; }
      if (day >= d30) { s.due30 += due; s.done30 += ok ? 1 : 0; }

      if (s.current >= 7) earn('streak7', day);
      if (s.current >= 30) earn('streak30', day);
      if (s.current >= 100) earn('streak100', day);
    }

    const perfect = active.length > 0 && done === active.length;
    if (perfect) {
      dayXp += XP_PERFECT;
      perfectDays++;
      perfectRun++;
      earn('first_perfect', day);
      if (prevHadMissed) earn('comeback', day);
      if (perfectRun >= 7) earn('perfect_week', day);
      if (perfectRun >= 30) earn('perfect_month', day);
    } else if (past) {
      perfectRun = 0;
    }
    if (totalChecks >= 1) earn('first_check', day);
    if (totalChecks >= 100) earn('checks100', day);
    if (totalChecks >= 1000) earn('checks1000', day);

    xp = Math.max(0, xp + dayXp);
    const lvl = levelInfo(xp).level;
    if (lvl > maxLevel) maxLevel = lvl;
    if (maxLevel >= 5) earn('level5', day);
    if (maxLevel >= 10) earn('level10', day);

    if (past) prevHadMissed = missed > 0;
    days[day] = { xp: dayXp, done, total: active.length, missed, perfect };
  }

  return { xp, level: levelInfo(xp), days, perHabit, earned, totalChecks, perfectDays, bestStreak, firstDay };
}
