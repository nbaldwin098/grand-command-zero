// Real-time builders, research and training, Clash-style.
// Timers use the wall clock, keep running while the game is closed, and
// are saved as start/end timestamps. World days also advance in real time
// (1 game day per real hour), with a capped catch-up when you come back.
import { S } from './state.js';
import { Z } from './config.js';
import { clamp } from './util.js';
import { addTroops } from './military.js';
import { devK } from './economy.js';
import { TBY, recalcMods, techCost } from './research.js';
import { spawnShip, shipCost, SHIPS } from './navy.js';
import { spawnWing, basesOf, WING_COST } from './airforce.js';

const WEEK = 7 * 24 * 3600 * 1000;
const MAX_L = 15;

let _now = null; // injectable clock for tests
export const now = () => (_now != null ? _now : Date.now());
export const setNow = (t) => { _now = t; };
export const clearNow = () => { _now = null; };

export const DAY_MS = () => (Z.dayMs || 3600 * 1000);
export const CATCHUP_MS = () => (Z.catchupMs || 48 * 3600 * 1000);

export function durationMs(kind, level) {
  const L = clamp(level || 1, 1, MAX_L);
  const t0 = {
    train: 8e3, develop: 10e3, fort: 12e3, infra: 14e3, hut: 20e3,
    research: 15e3, ship: 20e3, wing: 20e3, missile: 25e3, nuke: 60e3,
    lab: 30e3,
  }[kind] || 10e3;
  if (L <= 1) return t0;
  return Math.round(t0 * Math.pow(WEEK / t0, (L - 1) / (MAX_L - 1)));
}

export function fmtLeft(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return 'Done';
  const s = Math.ceil(ms / 1000);
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60), r = s % 60;
  if (m < 60) return r ? `${m}m ${r}s` : `${m}m`;
  const h = Math.floor(m / 60), rm = m % 60;
  if (h < 48) return rm ? `${h}h ${rm}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return (h % 24) ? `${d}d ${h % 24}h` : `${d}d`;
}

export const slotOf = (kind) => (
  kind === 'develop' || kind === 'fort' || kind === 'infra' || kind === 'hut' || kind === 'lab'
    ? 'builder' : kind
);

export function jobsOf(nid, slot) {
  return (S.G.jobs || []).filter((j) => j.nid === nid && (!slot || j.slot === slot));
}
export function busyBuilders(n) { return jobsOf(n.id, 'builder').length; }
export function freeBuilders(n) { return Math.max(0, (n.builders || 2) - busyBuilders(n)); }
export function jobLeft(j, t = now()) { return Math.max(0, (j.end || 0) - t); }

function slotFree(n, slot) {
  if (slot === 'builder') return freeBuilders(n) > 0;
  if (slot === 'research') return jobsOf(n.id, 'research').length < (n.resSlots || 1);
  return jobsOf(n.id, slot).length === 0;
}

export function queueJob({ kind, nid, label, level, payload, cost = 0, rp = 0 }) {
  const n = S.NA[nid];
  if (!n || !n.alive) return { ok: false, err: 'dead' };
  finishJobs(now());
  const slot = slotOf(kind);
  if (!slotFree(n, slot)) return { ok: false, err: 'busy' };
  if (cost && n.treasury < cost) return { ok: false, err: 'money' };
  if (rp && n.rp < rp) return { ok: false, err: 'rp' };
  if (cost) n.treasury -= cost;
  if (rp) n.rp -= rp;
  const t = now();
  const job = {
    id: (S.G.jid = (S.G.jid || 1) + 1),
    kind, slot, nid, label, level: level || 1, payload: payload || {},
    start: t, end: t + durationMs(kind, level || 1),
  };
  (S.G.jobs || (S.G.jobs = [])).push(job);
  if (kind === 'research' && payload && payload.techId) {
    n.slots = n.slots || [null, null];
    const i = n.slots[0] ? 1 : 0;
    n.slots[i] = { id: payload.techId, end: job.end, job: job.id };
  }
  return { ok: true, job };
}

export function finishJobs(t = now()) {
  const G = S.G; if (!G || !G.jobs) return [];
  const done = [];
  G.jobs = G.jobs.filter((j) => {
    if (j.end > t) return true;
    applyJob(j);
    done.push(j);
    return false;
  });
  return done;
}

function applyJob(job) {
  const n = S.NA[job.nid]; if (!n) return;
  const p = job.payload || {};
  if (p.type === 'recruit') addTroops(job.nid, p.at, p.str);
  else if (p.type === 'develop') {
    const pr = S.P[p.pid]; if (pr) pr.dev = Math.min(15, (pr.dev || 0) + 1);
  } else if (p.type === 'fort') {
    const pr = S.P[p.pid]; if (pr) pr.fort = Math.min(8, (pr.fort || 0) + 1);
  } else if (p.type === 'infra') {
    n.infra = Math.min(250, (n.infra || 100) + 10);
  } else if (p.type === 'hut') {
    n.builders = Math.min(Z.maxBuilders || 5, (n.builders || 2) + 1);
  } else if (p.type === 'lab') {
    n.resSlots = Math.min(2, (n.resSlots || 1) + 1);
  } else if (p.type === 'research') {
    n.techs[p.techId] = 1;
    n.slots = (n.slots || []).map((s) => (s && (s.job === job.id || s.id === p.techId)) ? null : s);
    recalcMods(n);
  } else if (p.type === 'ship') {
    spawnShip(job.nid, p.at, p.ship);
  } else if (p.type === 'wing') {
    spawnWing(job.nid, p.base, p.str || 4);
  } else if (p.type === 'missile') {
    n.missiles = (n.missiles || 0) + (p.amt || 2);
  } else if (p.type === 'nuke') {
    n.nuke = n.nuke || {};
    n.nuke.st = 'armed';
  }
  if (n.recCount == null) n.recCount = 0;
  if (p.type === 'recruit') n.recCount += p.str || 1;
  if (n.id === (S.G && S.G.me) && S.onToast) S.onToast(job.label + ' complete.', true);
}

export function armyLevel(n) { return clamp(1 + Math.floor((n.recCount || 0) / 3), 1, MAX_L); }
export function navyLevel(n) { return clamp(1 + (S.G.ships || []).filter((s) => s.o === n.id).length, 1, MAX_L); }
export function airLevel(n) { return clamp(1 + (S.G.wings || []).filter((w) => w.o === n.id).length, 1, MAX_L); }
export function techLevel(t) { return (t && t.tier) || 1; }
export function devLevel(p) { return clamp((p && p.dev) || 0, 0, MAX_L) + 1; }

export function hutCost(n) {
  const next = (n.builders || 2) + 1;
  // A few dollars at first, then hundreds, then a serious pile.
  const dollars = 80 * Math.pow(4, next - 3); // 3rd = $80, 4th = $320, 5th = $1280
  return dollars / 1e6;
}

export function buyBuilder(n) {
  if ((n.builders || 2) >= (Z.maxBuilders || 5)) return { ok: false, err: 'max' };
  return queueJob({
    kind: 'hut', nid: n.id, label: 'Builder hut', level: n.builders || 2,
    payload: { type: 'hut' }, cost: hutCost(n),
  });
}

// Advance finished jobs and, if enough wall time has passed, world days.
// Jobs always complete on their real end time (even after a long absence).
// World/AI simulation is capped so a month away does not fast-forward the map.
export function catchUp() {
  const G = S.G;
  if (!G || G.phase !== 'play' || G.over) return { days: 0, elapsed: 0 };
  const t = now();
  if (!G.wall) G.wall = t;
  const elapsed = Math.max(0, t - G.wall);
  finishJobs(t);
  const simMs = Math.min(elapsed, CATCHUP_MS());
  G.worldAcc = (G.worldAcc || 0) + simMs;
  let days = 0;
  const capDays = Math.floor(CATCHUP_MS() / DAY_MS());
  const step = S._stepDay;
  while (G.worldAcc >= DAY_MS() && days < capDays && step) {
    G.worldAcc -= DAY_MS();
    step();
    finishJobs(t);
    days++;
  }
  if (elapsed > CATCHUP_MS()) G.worldAcc = 0;
  G.wall = t;
  return { days, elapsed };
}

export function nextJob(nid) {
  const js = jobsOf(nid).slice().sort((a, b) => a.end - b.end);
  return js[0] || null;
}



export function queueRecruit(o, at, str) {
  const n = S.NA[o], p = S.P[at];
  if (!p || p.ctrl !== o || p.owner !== o) return { ok: false, err: 'land' };
  const cost = str * n.recCost * devK(n);
  if (cost < 0) return { ok: false, err: 'money' };
  return queueJob({ kind: 'train', nid: o, label: `Train ${str} divisions`, level: armyLevel(n), payload: { type: 'recruit', at, str }, cost });
}

export function queueDevelop(o, pid) {
  const p = S.P[pid], n = S.NA[o];
  if (!p || p.owner !== o || p.ctrl !== o) return { ok: false, err: 'land' };
  const lvl = devLevel(p);
  return queueJob({ kind: 'develop', nid: o, label: `Develop ${p.name}`, level: lvl, payload: { type: 'develop', pid }, cost: n.daily * 10 * lvl });
}

export function queueFort(o, pid) {
  const p = S.P[pid], n = S.NA[o];
  if (!p || p.owner !== o || p.ctrl !== o) return { ok: false, err: 'land' };
  const lvl = ((p.fort || 0) + 1);
  return queueJob({ kind: 'fort', nid: o, label: `Fortify ${p.name}`, level: lvl, payload: { type: 'fort', pid }, cost: n.daily * 12 * lvl });
}

export function queueInfra(o) {
  const n = S.NA[o];
  const lvl = clamp(Math.round(((n.infra || 100) - 90) / 10), 1, 15);
  return queueJob({ kind: 'infra', nid: o, label: 'Infrastructure works', level: lvl, payload: { type: 'infra' }, cost: n.daily * 25 * lvl });
}

export function queueResearch(n, t, slot) {
  if (!t || n.techs[t.id] || (t.tier > 1 && !n.techs[t.cat + (t.tier - 1)])) return { ok: false, err: 'tech' };
  if (jobsOf(n.id, 'research').some((j) => j.payload && j.payload.techId === t.id)) return { ok: false, err: 'busy' };
  return queueJob({ kind: 'research', nid: n.id, label: 'Research ' + t.name, level: techLevel(t), payload: { type: 'research', techId: t.id, slot }, rp: techCost(n, t) });
}

export function queueShip(o, at, type) {
  const n = S.NA[o], p = S.P[at], d = SHIPS[type];
  if (!d || !p || !p.port || p.ctrl !== o) return { ok: false, err: 'port' };
  return queueJob({ kind: 'ship', nid: o, label: 'Build ' + d.name, level: navyLevel(n), payload: { type: 'ship', at, ship: type }, cost: shipCost(o, type) });
}

export function queueWing(o) {
  const n = S.NA[o];
  const b = (basesOf(o)[0] || {});
  const base = b.pid != null ? b.pid : (n.cap >= 0 ? n.cap : (S.P.find((x) => x.owner === o && x.ctrl === o) || {}).id);
  if (base == null) return { ok: false, err: 'base' };
  const cost = n.recCost * WING_COST * (Z.wingK || 1);
  return queueJob({ kind: 'wing', nid: o, label: 'Train air wing', level: airLevel(n), payload: { type: 'wing', base, str: 6 }, cost });
}

export function queueMissiles(o, k = 2) {
  const n = S.NA[o];
  const cost = n.recCost * 4 * k * (Z.mslK || 1);
  return queueJob({ kind: 'missile', nid: o, label: `Build ${k} missiles`, level: airLevel(n), payload: { type: 'missile', amt: k }, cost });
}

export function queueNuke(n, cost) {
  if (n.nuke && (n.nuke.st === 'armed' || n.nuke.st === 'prog')) return { ok: false, err: 'busy' };
  const r = queueJob({ kind: 'nuke', nid: n.id, label: 'Nuclear program', level: 12, payload: { type: 'nuke' }, cost });
  if (r.ok) { n.nuke = n.nuke || {}; n.nuke.st = 'prog'; n.nuke.start = now(); }
  return r;
}

export function jobOnButton(n, slot, idleLabel) {
  const j = jobsOf(n.id, slot).sort((a, b) => a.end - b.end)[0];
  if (!j) return idleLabel;
  return `${j.label} · ${fmtLeft(jobLeft(j))}`;
}
