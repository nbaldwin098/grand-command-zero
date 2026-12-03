#!/usr/bin/env python3
"""Phone pass for Grand Command: Zero — daily-play timers, tiny start, offline catch-up."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8766/index.html"
SHOT = Path("/workspace/games/grand-command-zero/screenshots-keep")
SHOT.mkdir(exist_ok=True)
ERR = []
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

async def view(b, w, h, tag):
    ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
    pg = await ctx.new_page()
    pg.on("console", lambda m: ERR.append(f"{tag}: {m.text}") if m.type == "error" else None)
    pg.on("pageerror", lambda e: ERR.append(f"{tag} pageerror {e}"))
    await pg.goto(BASE + "?nation=Italy&seed=3")
    await pg.wait_for_function("() => window.__GC && window.__GC.G && window.__GC.G.phase === 'play'", timeout=120000)
    await pg.wait_for_timeout(800)

    boot = await pg.evaluate("""() => {
      const GC = window.__GC, S = GC.S, n = S.NA[S.G.me];
      const pops = S.NA.filter(x => x.alive).map(x => x.pop);
      const dol = S.NA.filter(x => x.alive).map(x => (x.gdp * (x.gi||1)) * 1e6);
      const army = S.G.armies.filter(a => a.o === n.id).reduce((s,a)=>s+a.str,0);
      return {
        name: n.name, pop: n.pop, dollars: Math.round((n.gdp*(n.gi||1))*1e6),
        treasury: Math.round(n.treasury*1e6), builders: n.builders, resSlots: n.resSlots||1,
        army, ships: S.G.ships.filter(s=>s.o===n.id).length,
        popMin: Math.min(...pops), popMax: Math.max(...pops),
        dMin: Math.min(...dol), dMax: Math.max(...dol),
        fmt: GC.fmtM(n.gdp), fmtQa: GC.fmtM(1e9),
        d1: GC.durationMs('train', 1), d15: GC.durationMs('train', 15),
        week: 7*24*3600*1000
      };
    }""")
    print(tag, "boot", boot)
    assert boot["name"] == "Italy"
    assert 100 <= boot["pop"] <= 900, boot
    assert 200 <= boot["dollars"] <= 900, boot
    assert 100 <= boot["popMin"] and boot["popMax"] <= 900
    assert 200 <= boot["dMin"] and boot["dMax"] <= 900
    assert boot["army"] == 0 and boot["ships"] == 0
    assert boot["builders"] == 2
    assert boot["d1"] <= 30_000 and abs(boot["d15"] - boot["week"]) < 2000
    await pg.screenshot(path=str(SHOT / f"zero_start_{tag}.png"))

    # Queue a recruit; button/job shows a countdown; fake the clock to finish it
    rec = await pg.evaluate("""() => {
      const GC = window.__GC, S = GC.S, n = S.NA[S.G.me];
      const t0 = 1_700_000_000_000;
      GC.setNow(t0);
      S.G.wall = t0; S.G.worldAcc = 0; S.G.day = 0; S.G.jobs = [];
      const cap = n.cap;
      const r = GC.queueRecruit(S.G.me, cap, 3);
      const before = S.G.armies.filter(a => a.o === n.id).reduce((s,a)=>s+a.str,0);
      return { ok: r.ok, dur: r.job ? (r.job.end - t0) : 0, label: r.job && r.job.label, before, cap, err: r.err };
    }""")
    print(tag, "queue recruit", rec)
    assert rec["ok"] and rec["dur"] <= 30_000 and rec["before"] == 0

    await pg.evaluate("() => { const S = window.__GC.S; S.ui.openModal('mil'); S.M.tab = 'army'; window.__GC.renderModal(); }")
    await pg.wait_for_timeout(80)
    miltxt = await pg.evaluate("() => (document.querySelector('.mb') || document.body).innerText")
    assert "Train" in miltxt or "s" in miltxt
    await pg.screenshot(path=str(SHOT / f"zero_military_{tag}.png"))

    done = await pg.evaluate("""() => {
      const GC = window.__GC, S = GC.S, n = S.NA[S.G.me];
      const job = (S.G.jobs || [])[0];
      GC.setNow(job.end + 50);
      const c = GC.catchUp();
      const army = S.G.armies.filter(a => a.o === n.id).reduce((s,a)=>s+a.str,0);
      return { army, jobs: (S.G.jobs||[]).length, days: c.days };
    }""")
    print(tag, "after clock skip", done)
    assert done["army"] >= 3 and done["jobs"] == 0

    # World days follow the wall clock; a long absence is capped
    clock = await pg.evaluate("""() => {
      const GC = window.__GC, S = GC.S;
      const t0 = 1_700_100_000_000;
      GC.setNow(t0); S.G.wall = t0; S.G.worldAcc = 0; const day0 = S.G.day;
      GC.setNow(t0 + GC.DAY_MS() * 3 + 500);
      const a = GC.catchUp();
      const dayA = S.G.day;
      const cap = GC.CATCHUP_MS();
      GC.setNow(t0 + cap + GC.DAY_MS() * 80);
      S.G.wall = t0 + GC.DAY_MS() * 3; S.G.worldAcc = 0;
      const dayB0 = S.G.day;
      const b = GC.catchUp();
      const maxDays = Math.floor(cap / GC.DAY_MS());
      return { day0, dayA, days3: a.days, catchDays: b.days, maxDays, dayB: S.G.day - dayB0 };
    }""")
    print(tag, "clock world", clock)
    assert clock["days3"] == 3, clock
    assert clock["catchDays"] <= clock["maxDays"] and clock["catchDays"] >= clock["maxDays"] - 1
    assert clock["catchDays"] < 80, "cap must block a huge offline jump"

    # Two builders: a third develop is blocked
    busy = await pg.evaluate("""() => {
      const GC = window.__GC, S = GC.S, n = S.NA[S.G.me];
      const t0 = 1_700_200_000_000;
      GC.setNow(t0); S.G.wall = t0; S.G.jobs = [];
      const mine = S.P.filter(p => p.owner === n.id && p.ctrl === n.id);
      const r1 = GC.queueDevelop(n.id, mine[0].id);
      const r2 = GC.queueDevelop(n.id, (mine[1] || mine[0]).id);
      const r3 = GC.queueDevelop(n.id, (mine[2] || mine[0]).id);
      return { r1: r1.ok, r2: r2.ok, r3: r3.ok, err: r3.err, free: GC.freeBuilders(n), jobs: S.G.jobs.length };
    }""")
    print(tag, "builders", busy)
    assert busy["r1"] and busy["r2"] and not busy["r3"] and busy["err"] == "busy"
    assert busy["jobs"] == 2 and busy["free"] == 0

    # World rankings + builders screens
    wr = await pg.evaluate("""() => {
      const S = window.__GC.S;
      S.ui.openModal('more', null, { sub: 'wrank' });
      return { sub: S.M && S.M.sub, text: (document.querySelector('.mb') || document.body).innerText };
    }""")
    print(tag, "wrank", wr["sub"], wr["text"][:240].replace("\n"," | "))
    assert "WORLD GDP" in wr["text"]
    await pg.screenshot(path=str(SHOT / f"zero_wrank_{tag}.png"))

    bu = await pg.evaluate("""() => {
      const S = window.__GC.S;
      S.ui.openModal('more', null, { sub: 'build' });
      return (document.querySelector('.mb') || document.body).innerText;
    }""")
    print(tag, "builders panel", bu[:200].replace("\n"," | "))
    assert "builder" in bu.lower()
    await pg.screenshot(path=str(SHOT / f"zero_builders_{tag}.png"))
    await pg.evaluate("() => window.__GC.closeModal(true)")
    await pg.screenshot(path=str(SHOT / f"zero_map_{tag}.png"))
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--disable-dev-shm-usage"])
        await view(b, 390, 844, "port")
        await view(b, 844, 390, "land")
        await b.close()
    if ERR:
        print("CONSOLE ERRORS:")
        for e in ERR: print(" ", e)
        raise SystemExit(1)
    print("ALL OK, 0 console errors")

if __name__ == "__main__":
    asyncio.run(main())
