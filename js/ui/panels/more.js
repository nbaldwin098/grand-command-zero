// "More" grid and its small panels: wars, alliances, rankings, news, terrain, settings, help, suggestions, change country, trade, leaderboard.
import { S } from '../../state.js';
import { PFX } from '../../config.js';
import { AU, setSnd, fmtM, fmtPct, SFX } from '../../util.js';
import { TERR_MOD } from '../../catalog.js';
import { powerOf } from '../../economy.js';
import { buyBuilder, hutCost, freeBuilders, queueInfra, fmtLeft, jobLeft, jobsOf } from '../../timers.js';
import { Z } from '../../config.js';
import { warMood } from '../../diplomacy.js';
import { atWar } from '../../relations.js';
import { nukeStatus } from '../../nuclear.js';
import { me, card, sect, btn, flag, natCard, spend } from '../widgets.js';
import { toast, IC } from '../hud.js';
import { marketBody } from './market.js';
import { customBody, customActs } from './custom.js';
import { saveGame, hasSave, leaderboard, scoreOf } from '../../save.js';
import { buildTerrain } from '../../render.js';

const TILES = [
  ['wars', 'Wars', '⚔'], ['als', 'Alliances', '🤝'], ['rank', 'Rankings', '🏆'], ['wrank', 'World rankings', '🌐'],
  ['build', 'Builders', '🔨'], ['news', 'News', '📰'], ['terr', 'Terrain map', '⛰'], ['set', 'Settings', '⚙'],
  ['help', 'Help', '?'], ['sug', 'Suggestion box', '✉'], ['chg', 'Change country', '⇄'], ['trade', 'Trade · stocks', '📈'],
  ['lead', 'Leaderboard', '★'], ['cust', 'Customise nation', '🎨'],
];
export const MORE = {
  title: 'More', help: 'Everything that is not on the left bar.',
  body() { return `<div class="tiles">${TILES.map(([k, l, i]) => `<button class="tile" data-a="more" data-v="${k}"><span class="ti">${i}</span>${l}${k === 'wars' && S.G.wars.length ? `<span class="dot2">${S.G.wars.length}</span>` : ''}</button>`).join('')}</div>`; },
};

const sugList = () => { try { const v = JSON.parse(localStorage.getItem(PFX + '_sugs') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const back = () => `<div class="btns" style="margin-bottom:8px">${btn('‹ More', 'more', 'grid', 'ghost')}</div>`;
const nmh = (i) => `${flag(i)} <b>${S.NA[i].name}</b>`;

function sub(k) {
  const G = S.G;
  if (k === 'wars') return back() + (G.wars.length ? G.wars.map((w) => `<div class="row">${nmh(w.a)} <span class="dim">vs</span> ${nmh(w.b)}<span class="sm dim" style="margin-left:auto">${warMood(w.s)}</span></div>`).join('') : card('The world is at peace.'));
  if (k === 'als') return back() + S.ALS.map((A) => { const m = [...A.members].filter((i) => S.NA[i].alive); return m.length ? card(m.map((i) => natCard(i)).join(''), A.name.toUpperCase() + ' · ' + m.length) : ''; }).join('');
  if (k === 'lead') {
    const cur = scoreOf(), runs = leaderboard();
    const medal = (i) => ['🥇', '🥈', '🥉'][i] || `<b>${i + 1}</b>`;
    const live = S.NA.filter((n) => n.alive).map((n) => [n, S.P.filter((p) => p.owner === n.id).length]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    return back() + `<div class="lbme"><div>${flag(G.me)} <b>${cur.name}</b></div><div class="lbs"><div><small>Score</small><b>${cur.score}</b></div><div><small>World</small><b>${cur.pct}%</b></div><div><small>Days</small><b>${cur.day}</b></div></div></div>`
      + sect('YOUR BEST RUNS ON THIS DEVICE') + (runs.length ? runs.map((r, i) => `<div class="row lbr"><span class="lbm">${medal(i)}</span><span class="fl" style="background:${r.hex}"></span><div style="flex:1"><b>${r.name}</b><div class="sm dim">${r.pct}% of the world · ${r.date}</div></div><b class="pos">${r.score}</b></div>`).join('') : card('Your runs appear here after the first autosave (every game month).'))
      + sect('THIS WORLD · PROVINCES HELD') + live.map(([n, s], i) => `<div class="row lbr ${n.id === G.me ? 'me' : ''}"><span class="lbm">${medal(i)}</span>${flag(n.id)}<div style="flex:1"><b>${n.name}</b></div><b>${s}</b></div>`).join('');
  }
  if (k === 'cust') return customBody(back());
  if (k === 'rank') {
    const rows = S.NA.filter((n) => n.alive).map((n) => [n, powerOf(n)]).sort((a, b) => b[1] - a[1]).slice(0, 30);
    return back() + sect('MILITARY POWER') + rows.map(([n, s], i) => `<div class="row ${n.id === G.me ? 'me' : ''}" data-a="pickn" data-v="${n.id}"><b style="width:28px">${i + 1}</b>${flag(n.id)}<div style="flex:1"><b>${n.name}</b><div class="sm dim">☢ ${nukeStatus(n)}</div></div><b>${s}</b></div>`).join('');
  }
  if (k === 'wrank') {
    const gdpOf = (n) => (n.gdp || 0) * (n.gi || 1);
    const world = S.NA.filter((n) => n.alive).reduce((s, n) => s + gdpOf(n), 0) || 1;
    const all = S.NA.filter((n) => n.alive).map((n) => [n, gdpOf(n)]).sort((a, b) => b[1] - a[1]);
    const rows = all.slice(0, 40);
    const line = ([n, g], i) => `<div class="row ${n.id === G.me ? 'me' : ''}" data-a="pickn" data-v="${n.id}"><b style="width:28px">${i + 1}</b>${flag(n.id)}<div style="flex:1"><b>${n.name}</b><div class="sm dim">${fmtPct(n.growth)} growth · ${(g / world * 100).toFixed(1)}% of world</div></div><b>${fmtM(g)}</b></div>`;
    return back() + sect('WORLD GDP') + rows.map((r, i) => line(r, i)).join('');
  }
  if (k === 'build') {
    const n = S.NA[G.me];
    const free = freeBuilders(n);
    const jobs = jobsOf(n.id);
    const nextHut = (n.builders || 2) < (Z.maxBuilders || 5);
    const hutJ = jobs.find((j) => j.kind === 'hut');
    const infJ = jobs.find((j) => j.kind === 'infra');
    return back() + card(`<p>You have <b>${n.builders || 2}</b> builders (${free} free). Start with two; you can unlock up to ${Z.maxBuilders || 5}.</p>
      <p class="sm dim">Develop and fortify provinces, or improve infrastructure, with a free builder. Each job takes real time — seconds at first, up to a week at the top levels. Timers keep running while you're away.</p>
      ${jobs.length ? '<div class="sm">' + jobs.map((j) => `${j.label} · ${fmtLeft(jobLeft(j))}`).join('<br>') + '</div>' : '<div class="dim sm">No jobs running.</div>'}
      <div class="btns" style="margin-top:8px">${nextHut ? btn(hutJ ? `Hut · ${fmtLeft(jobLeft(hutJ))}` : `Unlock a builder · ${fmtM(hutCost(n))}`, 'buybuild', null, 'or') : '<span class="dim sm">All builder huts unlocked.</span>'}${btn(infJ ? `Works · ${fmtLeft(jobLeft(infJ))}` : 'Infrastructure works', 'doinfra', null)}</div>`, 'BUILDERS');
  }
  if (k === 'news') return back() + (G.news.length ? G.news.slice(-40).reverse().map((h) => `<div class="row sm">${h}</div>`).join('') : card('No news yet.'));
  if (k === 'terr') return back() + `<div class="btns" style="margin-bottom:8px">${btn(S.terrMap ? 'Hide terrain on the map' : 'Show terrain on the map', 'terrmap', null, 'or')}</div>` + card(Object.entries(TERR_MOD).map(([t, m]) => `<div class="row0"><span>${t}</span><b class="${m > 0 ? 'neg' : 'pos'}">${m ? `−${Math.round(m * 100)}% attacker speed` : 'no penalty'}</b></div>`).join(''), 'TERRAIN');
  if (k === 'help') return back() + card(`<p>This is a daily-play game. Every country starts small — a few hundred people and a few hundred dollars — and keeps its land.</p><p>Builds, upgrades, research and training use <b>real-time timers</b> (seconds at first, up to a week at the top). They keep running while the game is closed.</p><p>You start with two builders. Unlock more under More › Builders. Research and training have their own queues.</p><p>The world also moves in real time: one game day is one real hour. If you come back after a long break, up to 48 hours of world time is caught up, and any finished jobs complete in full.</p><p>Tap your land to develop or recruit. Tap foreign land for Naval invasion or Push towards here (declare war first if needed).</p>`, 'HOW TO PLAY');
  if (k === 'sug') {
    const notes = sugList();
    return back() + card(`<textarea id="sugtx" rows="3" class="search" placeholder="What should change in the game?"></textarea><div class="btns" style="margin-top:8px">${btn('Add suggestion', 'sugsave', null, 'or')}</div><div class="sm dim">Kept on this device.</div>`, 'SUGGESTION BOX')
      + (notes.length ? sect('YOUR SUGGESTIONS · ' + notes.length) + notes.map((x, i) => `<div class="row sug"><div style="flex:1"><div>${x.t.replace(/</g, '&lt;')}</div><div class="sm dim">${new Date(x.at).toLocaleString()}</div></div>${btn('✕', 'sugdel', i, 'ghost')}</div>`).join('') : '');
  }
  if (k === 'chg') return back() + card('Leave this game and pick another country? Your current game is lost.') + `<div class="btns">${btn('Choose another nation', 'new', null, 'rd')}</div>`;
  if (k === 'trade') return marketBody(back());
  return '';
}

function settingsBody() {
  return `${card(`<p>Time is real. One game day is one real hour. Builds and training use their own timers and keep running while you're away.</p><p class="sm dim">The world and the AI also advance while the game is closed (up to 48 hours of catch-up). Finished jobs always complete, even after a longer break.</p>`, 'REAL TIME')}
    ${card(`<div class="btns">${btn(AU.on ? '🔊 Sound on' : '🔇 Sound off', 'snd', null, AU.on ? 'or' : '')}</div>`, 'SOUND')}
    ${card(`<div class="btns">${btn('Save now', 'save', null, 'or')}${hasSave() ? btn('Load last save', 'load', null) : ''}${btn('New game', 'new', null, 'rd')}</div><div class="sm dim">Autosaves every game month and when you leave the app. Timestamps are saved so catch-up works on load.${hasSave() ? ` Last save: ${hasSave().name}, ${hasSave().date}.` : ''}</div>`, 'SAVE GAME')}`;
}
export const SET = { title: 'Settings', help: 'This game runs on the real clock.', body: settingsBody };
export const MORE_SUB = (k) => sub(k);

export const moreActs = {
  more(v) { S.M.sub = v === 'grid' ? null : v; if (v === 'set') { S.ui.openModal('set'); return 'norender'; } },
  snd() { setSnd(!AU.on); },
  new() { S.ui.closeModal(true); S.ui.toPick(); return 'norender'; },
  terrmap() { if (!S.terrCv) buildTerrain(); S.terrMap = !S.terrMap; S.G.dirty = true; },
  save() { toast(saveGame() ? 'Game saved.' : 'Could not save.', true); },
  load() { S.ui.closeModal(true); S.ui.continueGame(); return 'norender'; },
  buybuild() {
    const n = S.NA[S.G.me], r = buyBuilder(n);
    if (r.ok) toast(r.job.label + ' · ' + fmtLeft(jobLeft(r.job)), true);
    else toast(r.err === 'busy' ? 'All builders are busy.' : r.err === 'max' ? 'You already have every builder.' : 'Cannot afford that yet.');
  },
  doinfra() {
    const n = S.NA[S.G.me], r = queueInfra(n.id);
    if (r.ok) toast(r.job.label + ' · ' + fmtLeft(jobLeft(r.job)), true);
    else toast(r.err === 'busy' ? 'All builders are busy.' : 'Cannot start that now.');
  },
  sugdel(v) { const l = sugList(); l.splice(+v, 1); localStorage.setItem(PFX + '_sugs', JSON.stringify(l)); },
  ...customActs,
  sugsave() { const t = document.getElementById('sugtx'); if (!t || !t.value.trim()) return; const l = sugList(); l.unshift({ t: t.value.trim(), at: Date.now() }); localStorage.setItem(PFX + '_sugs', JSON.stringify(l.slice(0, 50))); toast('Thanks! Suggestion saved.', true); },
};
