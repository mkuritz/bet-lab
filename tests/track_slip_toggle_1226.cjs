// Node unit test for the Bet Lab Track toggle + unpriced slip math preview (no browser).
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const ROOT = path.resolve(__dirname, "..");
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; console.log("  ok -", m); };

function mkEl(tag, attrs) {
  const el = { tag, attrs: Object.assign({}, attrs || {}), children: [], parent: null, _text: "" };
  el.classList = { contains: c => String(el.attrs.class || "").split(/\s+/).includes(c), toggle: (c, on) => { const s = new Set(String(el.attrs.class || "").split(/\s+/).filter(Boolean)); on ? s.add(c) : s.delete(c); el.attrs.class = [...s].join(" "); }, add: c => el.classList.toggle(c, true) };
  Object.defineProperty(el, "textContent", { get() { return el._text + el.children.map(c => c.textContent).join(""); }, set(v) { el._text = String(v); el.children = []; } });
  el.setAttribute = (k, v) => { el.attrs[k] = String(v); };
  el.getAttribute = k => (k in el.attrs ? el.attrs[k] : null);
  el.appendChild = c => { c.parent = el; el.children.push(c); return c; };
  el.matches = sel => sel.split(",").some(s => matchOne(el, s.trim()));
  el.closest = sel => { let n = el; while (n) { if (n.matches && n.matches(sel)) return n; n = n.parent; } return null; };
  el.querySelectorAll = sel => { const out = []; (function walk(n) { n.children.forEach(c => { if (sel.split(",").some(s => matchOne(c, s.trim()))) out.push(c); walk(c); }); })(el); return out; };
  el.querySelector = sel => el.querySelectorAll(sel)[0] || null;
  Object.defineProperty(el, "dataset", { get() { const d = {}; for (const k in el.attrs) if (k.startsWith("data-")) d[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = el.attrs[k]; return d; } });
  return el;
}
function matchOne(el, sel) {
  const m = sel.match(/^([a-z0-9]*)((?:[.#][\w-]+|\[[\w-]+\])*)$/i); if (!m) return false;
  if (m[1] && el.tag !== m[1]) return false;
  const parts = m[2].match(/[.#][\w-]+|\[[\w-]+\]/g) || [];
  return parts.every(p => p[0] === "." ? el.classList.contains(p.slice(1)) : p[0] === "#" ? el.attrs.id === p.slice(1) : p.slice(1, -1) in el.attrs);
}

function setup(initialTaken) {
  const store = {}; if (initialTaken) store["betlab:v1:taken"] = JSON.stringify(initialTaken);
  const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const winL = { capture: [] }, docL = { capture: [], bubble: [] }, observers = [], docEvents = {};
  const drawer = mkEl("aside", { id: "drawer", class: "open" });
  const document = {
    head: mkEl("head"), body: mkEl("body"),
    createElement: t => mkEl(t),
    getElementById: id => (id === "drawer" ? drawer : null),
    querySelector: s => drawer.querySelector(s),
    addEventListener: (t, f, cap) => { if (t === "click") (cap ? docL.capture : docL.bubble).push(f); else (docEvents[t] = docEvents[t] || []).push(f); },
    readyState: "complete",
  };
  const window = { localStorage, SLTray: { toast: () => {} }, addEventListener: (t, f, cap) => { if (t === "click" && cap) winL.capture.push(f); }, setTimeout };
  const DATA = { nfl: [
    { aid: "4368003", market: "Anytime TD", line: 0.5, game: "401873145", player: "Andrei Iosivas", ov: null },
    { aid: "4368003", market: "Receiving Yards", line: 24.5, game: "401873145", player: "Andrei Iosivas", ov: -115 },
  ] };
  const ctx = { window, document, localStorage, location: { search: "", hash: "", href: "https://betlab.sportslabshq.com/" }, setTimeout, clearTimeout,
    MutationObserver: class { constructor(cb) { this.cb = cb; } observe() { observers.push(this.cb); } }, URLSearchParams, URL, console, DATA };
  vm.createContext(ctx);
  vm.runInContext("var DATA = this.DATA;", ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "profile-actions.js"), "utf8"), ctx);
  const gate = { reached: 0 };
  // shared free sign-up gate runs on document capture and counts Track clicks that reach it
  docL.capture.push(e => { if (e.target.closest("[data-bld-trk]")) gate.reached++; });
  // page's own Track handler (pro-deep.js), document capture
  docL.capture.push(e => {
    const tBtn = e.target.closest("[data-bld-trk]"); if (!tBtn) return;
    e.stopPropagation();
    const [s, k1, k2] = tBtn.dataset.bldTrk.split("|");
    const r = DATA[s].find(x => x.aid + "|" + x.market === k1 + "|" + k2);
    if (r) { const T = JSON.parse(localStorage.getItem("betlab:v1:taken") || "[]");
      T.push({ id: "q" + Math.random().toString(36).slice(2, 9), at: new Date().toISOString(), odds: -110, stake: 10, book: "Book A", legs: [{ sport: s, aid: r.aid, player: r.player, market: r.market, line: r.line, game: r.game, ov: r.ov }] });
      localStorage.setItem("betlab:v1:taken", JSON.stringify(T)); tBtn.classList.add("done"); tBtn.textContent = "✓ Tracked in My Bets"; }
  });
  const wait = ms => new Promise(res => setTimeout(res, ms));
  async function mutate() { observers.forEach(cb => cb()); await wait(120); }
  async function click(target) { const ret = await rawClick(target); await mutate(); return ret; }
  async function rawClick(target) {
    let stopped = false, immediate = false;
    const e = { target, preventDefault() {}, stopPropagation() { stopped = true; }, stopImmediatePropagation() { stopped = true; immediate = true; } };
    for (const f of winL.capture) { if (immediate) break; f(e); }
    if (!immediate) for (const f of docL.capture) { if (immediate) break; f(e); }
    if (!stopped) for (const f of docL.bubble) f(e);
    await wait(90);
  }
  const h2 = mkEl("h2"); drawer.appendChild(h2);
  function mountButton(market) {
    h2.children = h2.children.filter(c => !("data-bld-trk" in c.attrs));
    const b = mkEl("button", { class: "bld-trk", "data-bld-trk": "nfl|4368003|" + market }); b.textContent = "📊 Track"; h2.appendChild(b); return b;
  }
  const taken = () => JSON.parse(localStorage.getItem("betlab:v1:taken") || "[]");
  return { click, mountButton, taken, gate, mutate, ready: wait(350) };
}

const pendingIos = T => T.filter(b => b.legs.length === 1 && b.legs[0].player === "Andrei Iosivas" && b.legs[0].market === "Anytime TD" && !b.result).length;

(async () => {
  const existing = [
    { id: "qmxum49v4", at: "2026-12-19T16:09:23.440Z", odds: -127, stake: 10, book: "Book A", legs: [{ sport: "nba", aid: "4702382", player: "Tristan da Silva", market: "Points", line: 13.5, game: "401910146" }] },
    { id: "graded1", at: "2026-12-01T00:00:00Z", result: "loss", legs: [{ sport: "nfl", aid: "4368003", player: "Andrei Iosivas", market: "Anytime TD", line: 0.5, game: "400000001" }] },
    { id: "slip1", at: "2026-12-20T00:00:00Z", legs: [{ sport: "nfl", aid: "4368003", market: "Anytime TD", line: 0.5, game: "401873145" }, { sport: "nfl", aid: "1", market: "Passing Yards" }] },
  ];
  console.log("(a) Track toggle");
  let env = setup(existing); await env.ready;
  let btn = env.mountButton("Anytime TD"); await env.mutate();
  ok(btn.textContent === "📊 Track", "untracked prop shows \"📊 Track\"");
  await env.click(btn);
  let T = env.taken();
  ok(T.length === 4, "first Track click adds exactly one entry");
  ok(T[3].pk === "nfl|4368003|Anytime TD|0.5|401873145", "new entry carries deterministic pick key " + T[3].pk);
  ok(btn.textContent === "✓ Tracked" && btn.classList.contains("done"), "button shows \"✓ Tracked\" after add");
  btn = env.mountButton("Anytime TD"); await env.mutate();
  ok(btn.textContent === "✓ Tracked" && btn.classList.contains("done"), "\"✓ Tracked\" persists after re-opening the card (button re-created)");
  const gateBefore = env.gate.reached;
  await env.click(btn);
  T = env.taken();
  ok(T.length === 3, "second click after re-open removes the tracked entry instead of duplicating");
  ok(btn.textContent === "📊 Track" && !btn.classList.contains("done"), "button returns to \"📊 Track\" after untrack");
  ok(env.gate.reached === gateBefore, "untrack click never reaches later capture listeners (free sign-up gate not re-triggered)");
  ok(JSON.stringify(T) === JSON.stringify(existing), "existing Tracker entries (other bets, graded history, multi-leg slip) preserved verbatim");
  await env.click(btn); T = env.taken();
  ok(pendingIos(T) === 1 && btn.textContent === "✓ Tracked", "tracking again adds one entry, no duplicates");
  await env.click(btn); await env.click(btn); T = env.taken();
  ok(pendingIos(T) === 1, "quick double-tap sequence ends with exactly one pending entry");
  const btn2 = env.mountButton("Receiving Yards"); await env.mutate();
  ok(btn2.textContent === "📊 Track", "switching to another prop shows that prop's own (untracked) state");
  await env.click(btn2); T = env.taken();
  ok(btn2.textContent === "✓ Tracked" && pendingIos(T) === 1 && T.length === 5, "other prop tracks separately; Anytime TD entry untouched");
  const btn3 = env.mountButton("Anytime TD"); await env.mutate();
  ok(btn3.textContent === "✓ Tracked", "switching back to the tracked prop restores \"✓ Tracked\"");

  console.log("(a2) backward compatibility with the 2 existing duplicate Iosivas test entries");
  const dup = existing.concat([
    { id: "qmy4m7ci1", at: "2026-12-26T16:09:28.585Z", odds: -110, stake: 10, book: "Book A", legs: [{ sport: "nfl", aid: "4368003", player: "Andrei Iosivas", market: "Anytime TD", line: 0.5, game: "401873145" }] },
    { id: "qmy4m96i6", at: "2026-12-26T16:10:54.126Z", odds: -110, stake: 10, book: "Book A", legs: [{ sport: "nfl", aid: "4368003", player: "Andrei Iosivas", market: "Anytime TD", line: 0.5, game: "401873145" }] },
  ]);
  env = setup(dup); await env.ready;
  btn = env.mountButton("Anytime TD"); await env.mutate();
  ok(btn.textContent === "✓ Tracked", "old entries without a pick key are recognized: button shows \"✓ Tracked\"");
  await env.click(btn); T = env.taken();
  ok(pendingIos(T) === 0 && T.length === 3, "clicking Track on a prop with 2 old duplicate pending entries removes both (0 left)");
  ok(T.some(b => b.id === "graded1") && T.some(b => b.id === "slip1") && T.some(b => b.id === "qmxum49v4"), "graded entry, multi-leg slip and unrelated bet kept");

  console.log("(b) unpriced slip math");
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const legPsrc = html.match(/const legP=r=>[^;]+;/)[0];
  const fairsrc = html.match(/function fair\(p\)\{[^\n]*\}/)[0];
  const start = html.indexOf("const live=legs.filter(l=>l.r),ps=live.map(l=>legP(l.r))");
  const calc = html.slice(start, html.indexOf("const dupe=", start));
  const render = live => vm.runInNewContext(legPsrc + "\n" + fairsrc + "\n(function(legsIn){const legs=legsIn;" + calc + "\nreturn \"Naive combined hit chance: <b>\"+(comb==null?\"—\":(comb*100).toFixed(1)+\"%\")+\"</b> · estimated fair odds <b>\"+fair(comb)+\"</b>\";})(live)", { live });
  const Lg = (h, n, ov) => ({ r: { l10: n ? { h, n } : null, ov } });
  let out = render([Lg(0, 10, null), Lg(3, 10, null)]);
  ok(out.includes("<b>—</b>") && !out.includes("0.0%"), "unpriced legs with 0 L10 rate render \"—\": " + out);
  out = render([Lg(0, 10, -110), Lg(0, 10, 120)]);
  ok(out.includes("0.0%"), "priced legs with a genuine 0 L10 rate still show 0.0% (unchanged): " + out);
  const expect = (0.7 * 0.6 * 100).toFixed(1) + "%";
  out = render([Lg(7, 10, -110), Lg(6, 10, 120)]);
  ok(out.includes(expect), "priced legs still calculate identically (" + expect + "): " + out);
  out = render([Lg(7, 10, null), Lg(6, 10, null)]);
  ok(out.includes(expect), "unpriced legs with a non-zero L10 rate keep the same L10 estimate (" + expect + ")");
  out = render([Lg(7, 10, -110), Lg(0, 10, null)]);
  ok(out.includes("<b>—</b>"), "mixed slip with an unpriced 0-rate leg renders \"—\"");
  out = render([{ r: { l10: null, ov: null } }]);
  ok(out.includes("<b>—</b>"), "legs lacking L10 probability still render \"—\"");
  console.log("\nAll " + pass + " checks passed");
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
