import { decidePush, nextReminderAt, dateKey, addDaysKey, lastPlanAt } from '../reminders.mjs';
import { pushConfigured, sendPush } from './pushSend.js';
import { buildReminder } from './pushTemplates.mjs';
import REMINDER_SQL from '../handoff/reminders-family-scope.sql';

const DAY = 86400000;

// All reminder read queries live in handoff/reminders-family-scope.sql.
const REMINDER_Q = {};
for (const m of REMINDER_SQL.matchAll(/\/\*\s*@q\s+([a-z0-9_]+)\s*\n([\s\S]*?)\*\//g)) REMINDER_Q[m[1]] = m[2].trim();
for (const n of ['family_ids', 'own_rows', 'family_rows']) {
  if (!REMINDER_Q[n]) throw new Error('Missing reminder SQL block: ' + n);
}

const all = async (env, sql, ...p) => (await env.DB.prepare(sql).bind(...p).all()).results || [];
const run = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).run();
const parseJson = (s, def) => { try { return JSON.parse(s) ?? def } catch { return def } };
const settingVal = data => { const v = parseJson(data, {}); return v && typeof v === 'object' && v.value && typeof v.value === 'object' ? v.value : {}; };

function futureSchedule(now, st) {
  return nextReminderAt({ now: now + 1, tz: st.tz, days: parseJson(st.days, null), localMinute: st.local_minute });
}

async function loadAccountData(env, ids, now) {
  const map = new Map();
  if (!ids.length) return map;
  // Shared rows live under the family id. Resolve family spaces first so reminders see them.
  const famRows = await all(env, REMINDER_Q.family_ids, JSON.stringify(ids));
  const membersByFamily = new Map();
  for (const r of famRows) {
    if (!r || !r.user_id || !r.family_id) continue;
    if (!membersByFamily.has(r.family_id)) membersByFamily.set(r.family_id, []);
    membersByFamily.get(r.family_id).push(r.user_id);
  }
  const familyIds = [...membersByFamily.keys()];
  const ownRows = await all(env, REMINDER_Q.own_rows, JSON.stringify(ids));
  const sharedRows = familyIds.length ? await all(env, REMINDER_Q.family_rows, JSON.stringify(familyIds)) : [];
  for (const id of ids) {
    map.set(id, { habits: {}, features: {}, pantry: [], meals: [], recipes: 0, kitchen: true, rows: new Map() });
  }
  // Per account, keep the newest version of each row across the user and family spaces.
  const addRow = (id, r) => {
    const d = map.get(id);
    if (!d || !r || !r.t || r.id == null) return;
    const k = r.t + '\u0000' + r.id, prev = d.rows.get(k);
    if (!prev || (Number(r.st) || 0) >= (Number(prev.st) || 0)) d.rows.set(k, r);
  };
  for (const r of ownRows) addRow(r.user_id, r);
  const byFamily = new Map();
  for (const r of sharedRows) {
    if (!byFamily.has(r.user_id)) byFamily.set(r.user_id, []);
    byFamily.get(r.user_id).push(r);
  }
  for (const [fid, members] of membersByFamily) {
    const list = byFamily.get(fid) || [];
    for (const id of members) for (const r of list) addRow(id, r);
  }
  for (const d of map.values()) {
    for (const r of d.rows.values()) {
      if (r.t === 'settings' && r.id === 'habits') {
        const v = settingVal(r.data);
        if (v && typeof v === 'object') d.habits = v;
      } else if (r.t === 'settings' && r.id === 'features') {
        const v = settingVal(r.data);
        if (v && typeof v === 'object' && v.kitchen === false) d.kitchen = false;
      } else if (r.t === 'features') {
        const v = settingVal(r.data);
        if (r.id === 'features' && v && typeof v === 'object' && v.kitchen === false) d.kitchen = false;
        d.features[r.id] = v;
      } else if (r.t === 'pantryItems') {
        const v = parseJson(r.data, null);
        if (v && typeof v === 'object') d.pantry.push(v);
      } else if (r.t === 'mealPlans') {
        const v = parseJson(r.data, null);
        if (v && typeof v === 'object') d.meals.push(v);
      } else if (r.t === 'recipes') {
        d.recipes++;
      }
    }
    delete d.rows;
  }
  for (const d of map.values()) {
    const lastPlan = lastPlanAt(d.habits);
    // Pantry rows store an ISO date in `expiry`. Older/test rows may carry `exp` as a timestamp.
    const expTs = p => {
      const n = Number(p && p.exp);
      if (Number.isFinite(n) && n > 0) return n;
      const s = String(p && p.expiry || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) { const t = Date.parse(s + 'T00:00:00Z'); if (Number.isFinite(t)) return t; }
      return 0;
    };
    const useFirst = d.pantry.filter(p => {
      if (p && p.qty !== undefined && !(Number(p.qty) > 0)) return false;
      const exp = expTs(p);
      return Number.isFinite(exp) && exp > 0 && exp < now + 4 * DAY;
    }).length;
    const tz = d.habits && typeof d.habits.tz === 'string' && d.habits.tz ? d.habits.tz : 'UTC';
    const today = dateKey(now, tz), endKey = addDaysKey(today, 3);
    const upcoming3 = d.meals.filter(m => {
      if (!m || m.cooked || m.skipped || m.logged) return false;
      const at = Number(m.at);
      if (Number.isFinite(at) && at > 0) return at >= now - 12 * 3600000 && at <= now + 3 * DAY;
      const date = String(m.date || '');
      return !!date && !!today && date >= today && date <= endKey;
    }).length;
    const kitchen = d.kitchen !== false;
    d.useFirst = useFirst;
    d.upcoming3 = upcoming3;
    d.lastPlan = lastPlan;
    d.kitchen = kitchen;
    d.hasRecipes = d.recipes > 0;
    d.hasData = d.pantry.length > 0 || d.meals.length > 0 || d.recipes > 0 || lastPlan > 0;
  }
  return map;
}

// Scheduled worker entry. Returns a small summary object; tests inject `send` and `now`.
export async function runReminders(env, { now = Date.now(), send = sendPush, limit = 200 } = {}) {
  const out = { checked: 0, sent: 0, skipped: 0, failed: 0, removed: 0, configured: false };
  if (!env || !env.DB) return out;
  out.configured = pushConfigured(env);
  if (!out.configured) return out;

  const due = await all(env,
    'SELECT * FROM reminder_state WHERE next_due_at IS NOT NULL AND next_due_at <= ? ORDER BY next_due_at ASC LIMIT ?',
    now, Math.max(1, Math.min(500, Number(limit) || 200)));
  out.checked = due.length;
  if (!due.length) return out;

  const accountIds = due.filter(st => String(st.owner_key).startsWith('u:')).map(st => String(st.owner_key).slice(2));
  const accountData = await loadAccountData(env, [...new Set(accountIds)], now);

  for (const st of due) {
    const ownerKey = String(st.owner_key);
    const subs = await all(env, 'SELECT id,endpoint,sub FROM reminder_subs WHERE owner_key = ? AND active = 1', ownerKey);
    if (!subs.length) {
      // Nothing can be delivered. Clear the schedule; saving or updating reminders will set it again.
      await run(env, 'DELETE FROM reminder_state WHERE owner_key = ? AND NOT EXISTS (SELECT 1 FROM reminder_subs WHERE owner_key = ?)', ownerKey, ownerKey);
      out.skipped++;
      continue;
    }

    const guest = ownerKey.startsWith('g:');
    const summary = guest ? parseJson(st.summary, null) : null;
    const d = guest ? null : accountData.get(ownerKey.slice(2));
    let decision;
    if (guest) {
      const s = summary && typeof summary === 'object' ? summary : {};
      decision = decidePush({
        now, tz: st.tz, days: parseJson(st.days, null), maxPerWeek: st.max_per_week,
        sent: parseJson(st.sent, []), ignored: st.ignored, counted: st.counted,
        lastOpen: st.last_open_at, lastPlan: s.lastPlanAt || 0,
        useFirst: s.useFirst || 0, upcoming3: s.upcoming3 || 0,
        hasData: !!s.hasData, kitchen: true, hasRecipes: s.recipes !== false,
        summaryAt: st.summary_at, guest: true
      });
    } else if (!d) {
      decision = { send: false, reason: 'no data' };
    } else {
      decision = decidePush({
        now, tz: st.tz, days: parseJson(st.days, null), maxPerWeek: st.max_per_week,
        sent: parseJson(st.sent, []), ignored: st.ignored, counted: st.counted,
        lastOpen: st.last_open_at, lastPlan: d.lastPlan,
        useFirst: d.useFirst, upcoming3: d.upcoming3,
        hasData: d.hasData, kitchen: d.kitchen, hasRecipes: d.hasRecipes,
        guest: false
      });
    }

    if (!decision.send) {
      await run(env, 'UPDATE reminder_state SET next_due_at = ?, updated = ? WHERE owner_key = ?',
        futureSchedule(now, st), now, ownerKey);
      out.skipped++;
      continue;
    }

    const payload = JSON.stringify(buildReminder(decision.kind, { n: decision.useFirst, upcoming3: decision.upcoming3 }));
    let delivered = 0;
    const dead = [];
    for (const sub of subs) {
      const r = await send(env, sub.sub, payload);
      if (r && r.ok) delivered++;
      else if (r && r.gone) dead.push(sub.endpoint);
    }
    if (dead.length) {
      await env.DB.batch(dead.map(ep => env.DB.prepare('DELETE FROM reminder_subs WHERE owner_key = ? AND endpoint = ?').bind(ownerKey, ep)));
      out.removed += dead.length;
    }

    if (delivered > 0) {
      const sentList = parseJson(st.sent, []);
      sentList.push(now);
      const recent = (Array.isArray(sentList) ? sentList : []).filter(t => Number.isFinite(+t) && now - +t < 35 * DAY).slice(-30);
      const next = futureSchedule(now, st);
      await run(env,
        'UPDATE reminder_state SET next_due_at=?, sent=?, ignored=?, counted=?, updated=? WHERE owner_key=?',
        next, JSON.stringify(recent), decision.ignored, decision.counted, now, ownerKey);
      out.sent++;
      if (dead.length && subs.length === dead.length) out.skipped++;
    } else {
      // Keep the state and try again later, unless every endpoint is permanently gone.
      const remaining = await all(env, 'SELECT id FROM reminder_subs WHERE owner_key = ? AND active = 1', ownerKey);
      if (!remaining.length) {
        await run(env, 'DELETE FROM reminder_state WHERE owner_key = ?', ownerKey);
        out.skipped++;
      } else {
        const retryAt = now + 30 * 60000;
        await run(env, 'UPDATE reminder_state SET next_due_at = ?, updated = ? WHERE owner_key = ?', retryAt, now, ownerKey);
        out.failed++;
      }
    }
  }
  return out;
}
