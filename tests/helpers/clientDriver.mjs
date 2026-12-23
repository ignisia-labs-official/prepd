// Test-side model of one browser device. It uses the real client sync loop and upload planner from
// cloud.js, the real row validation from db.js, and the real Worker handler (through Browser).
// Only the IndexedDB storage layer is replaced by Maps; dirty tracking and merge rules mirror db.js.
import { encodeSyncBody, syncLoop, planPush, applyNotes } from '../../cloud.js';
import { nextStamp, cleanRow, remoteBeats, TABLES } from '../../db.js';

const now = Date.now;

export class Device {
  constructor(browser, { dev } = {}) {
    this.b = browser;
    this.state = { dev: String(dev || ('dev-' + Math.random().toString(36).slice(2) + now().toString(36))).slice(0, 40), pull: 0, push: 0, pullFix: 1 };
    this.rows = {}; for (const t of TABLES) this.rows[t] = new Map();
    this.settings = new Map();
    this.tomb = {};
    this.dirty = new Map();
    this.fullScan = true;
    this.lastRun = null;
  }
  // Same effect as a Dexie put/update through the db.js hooks: a new _u newer than the copy this device saw.
  edit(t, id, value) {
    const k = String(id), prev = this.rows[t].get(k);
    const row = { ...value, id: Number(id), _u: nextStamp(prev && prev._u) };
    this.rows[t].set(k, row);
    this.dirty.set(t + '|' + k, now());
    return row;
  }
  // Same effect as a Dexie delete through the db.js hooks: a tombstone newer than the deleted copy.
  remove(t, id) {
    const k = String(id), prev = this.rows[t].get(k);
    (this.tomb[t] || (this.tomb[t] = {}))[k] = nextStamp(prev && prev._u);
    this.rows[t].delete(k);
    this.dirty.set(t + '|' + k, now());
  }
  get(t, id) { return this.rows[t].get(String(id)); }

  collect(since, at) {
    const t0 = now(), full = this.fullScan || (!since && !at), out = [], keys = [...this.dirty.keys()];
    if (full) {
      const all = !since && !at;
      const after = (u, key) => all || u > since || (u === since && !!at && key > at);
      for (const t of TABLES) for (const r of this.rows[t].values()) { const u = r._u || 0, key = t + '|' + r.id; if (after(u, key) || this.dirty.has(key)) out.push({ t, id: String(r.id), u, d: 0, v: r }); }
      for (const r of this.settings.values()) { const u = r._u || 0, key = 'settings|' + r.key; if (after(u, key) || this.dirty.has(key)) out.push({ t: 'settings', id: r.key, u, d: 0, v: r }); }
      for (const t of Object.keys(this.tomb)) for (const [id, ts] of Object.entries(this.tomb[t])) { const key = t + '|' + id; if (after(ts, key) || this.dirty.has(key)) out.push({ t, id, u: ts, d: 1, v: null }); }
    } else {
      for (const k of keys) {
        const i = k.indexOf('|'), t = k.slice(0, i), id = k.slice(i + 1), r = t === 'settings' ? this.settings.get(id) : this.rows[t]?.get(id);
        if (r) out.push({ t, id, u: r._u || 0, d: 0, v: r });
        else { const ts = this.tomb[t]?.[id]; if (ts) out.push({ t, id, u: ts, d: 1, v: null }); }
      }
    }
    return {
      rows: out,
      commit: (sent, keep) => {
        if (Array.isArray(sent)) {
          for (const r of sent) { const k = r.t + '|' + r.id, d = this.dirty.get(k); if (d !== undefined && d <= t0) this.dirty.delete(k); }
        } else {
          for (const k of keys) if (this.dirty.get(k) <= t0 && !(keep && keep.has(k))) this.dirty.delete(k);
          if (full) this.fullScan = false;
        }
      }
    };
  }

  // Mirrors applyRemote() in db.js: validate, then the Worker's winner rule (higher stamp wins,
  // equal-stamp delete wins, equal-stamp puts compare data).
  apply(list) {
    let n = 0;
    for (const raw of list) {
      const r = cleanRow(raw); if (!r) continue;
      const map = r.t === 'settings' ? this.settings : this.rows[r.t]; if (!map) continue;
      const c = map.get(r.id), tm = this.tomb[r.t]?.[r.id] || 0;
      if (r.d) {
        if (r.u > tm) (this.tomb[r.t] || (this.tomb[r.t] = {}))[r.id] = r.u;
        if (c && remoteBeats(r, c, tm)) { map.delete(r.id); n++; }
      } else {
        if (!remoteBeats(r, c, tm)) continue;
        map.set(r.id, { ...r.v }); n++;
        if (tm) delete this.tomb[r.t][r.id];
      }
    }
    return n;
  }

  // Mirrors run() in cloud.js.
  async sync() {
    const start = now(), out = this.collect(this.state.push, this.state.pushAt);
    const { chunks, big } = planPush(out.rows), bigNames = big.map(b => b.name).filter(Boolean).slice(0, 10);
    let res;
    try {
      res = await syncLoop({
        state: this.state, chunks, commit: out.commit, stamp: start, check: () => true, save: () => { },
        send: async body => {
          const raw = await encodeSyncBody(body);
          const r = await this.b.raw('/sync', raw);
          if (r.status !== 200) throw new Error((r.json && r.json.error) || ('HTTP ' + r.status));
          return r.json;
        },
        apply: list => this.apply(list)
      });
    } catch (e) {
      applyNotes(this.state, bigNames, e.conflicts && e.conflicts.length ? e.conflicts : null);
      throw e;
    }
    out.commit(undefined, new Set(big.map(b => b.t + '|' + b.id)));
    this.state.pull = res.top;
    this.state.push = Math.max(+this.state.push || 0, start - 1);
    delete this.state.pushAt;
    this.state.lastOk = now();
    applyNotes(this.state, bigNames, res.conflicts.length ? res.conflicts : null);
    this.lastRun = res;
    return res;
  }
}
