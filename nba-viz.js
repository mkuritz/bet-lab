/* Sports Labs NBA Interactive Visualizations (purely additive, lazy-loaded, side-nav integrated) */
(function () {
  "use strict";
  if (window.__NBA_VIZ_INIT__) return;
  window.__NBA_VIZ_INIT__ = true;

  const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num = v => typeof v === "number" && Number.isFinite(v);
  const f1 = v => num(v) ? v.toFixed(1) : "—";
  const fmtTip = t => t ? new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "—";

  const VIEWS = [
    ["prop-trends", "📈 Prop Trend Sparklines"],
    ["teammate-splits", "🔄 Teammate On/Off Splits"],
    ["pace-heatmap", "🗺️ Pace & Matchup Heat Map"],
    ["game-flow", "⚡ Live Game Flow"]
  ];

  let HUB = null, PLOGS = null, LIVE = null;
  let hubProm = null, plogsProm = null, liveProm = null;
  let root = null, activeView = null;

  const ST = {
    ptMkt: "ALL",
    ptWin: 10,
    ptSpot: "all",
    ptSearch: "",
    ptBarSel: {}, // propKey -> index of clicked game bar
    tsKey: null,
    tsMode: "emp", // emp | active
    hmStat: "pts",
    hmWin: "szn",
    hmScope: "slate",
    hmSort: "pace",
    hmSel: null, // { team, pos }
    gfFilter: "all",
    gfSel: null
  };

  const CSS = `<style id="nba-viz-css">
body.nba-viz-on #hub-out{display:none!important}
#nba-viz-root{margin:10px 0 24px;color:#e6ebf5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
#nba-viz-root *{box-sizing:border-box}
.nv-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;padding:12px 14px;background:linear-gradient(135deg,#11192b 0%,#18243f 100%);border:1px solid #263859;border-radius:16px}
.nv-title{font-size:18px;font-weight:800;letter-spacing:-.01em;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.nv-sub{font-size:12px;color:#8fa3c4;margin-top:2px}
.nv-pills{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.nv-pill{appearance:none;-webkit-appearance:none;background:#131d31;color:#9eb2d4;border:1px solid #273859;border-radius:999px;padding:7px 13px;font:700 12px/1.1 system-ui;cursor:pointer;min-height:36px;display:inline-flex;align-items:center;gap:6px;transition:all .15s ease;text-decoration:none}
.nv-pill:hover{color:#fff;border-color:#44649c;background:#1a2844}
.nv-pill.on{background:linear-gradient(135deg,#53e3a6,#3fa9ff);color:#04131c;border-color:transparent;box-shadow:0 0 16px rgba(83,227,166,.26)}
.nv-pill.alt.on{background:#3fa9ff;color:#04131c}
.nv-pill.ghost{background:rgba(19,29,49,.65);color:#cbd5e1}
.nv-ctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;background:#101726;border:1px solid #22304a;border-radius:14px;margin-bottom:12px}
.nv-input{appearance:none;-webkit-appearance:none;background:#162035;color:#e6ebf5;border:1px solid #2a3c5f;border-radius:999px;padding:7px 14px;font:600 12.5px system-ui;min-height:36px;outline:none}
.nv-input:focus{border-color:#53e3a6;box-shadow:0 0 0 2px rgba(83,227,166,.18)}
.nv-panel{background:#111827;border:1px solid #22304a;border-radius:16px;padding:14px;box-shadow:0 8px 28px rgba(0,0,0,.22);margin-bottom:14px}
.nv-panel h3{margin:0 0 8px;font-size:15px;font-weight:800;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.nv-badge{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:999px;background:#18243b;border:1px solid #2b3f63;color:#c7d8f5;white-space:nowrap}
.nv-badge.ok{background:rgba(83,227,166,.14);border-color:rgba(83,227,166,.45);color:#53e3a6}
.nv-badge.warn{background:rgba(255,176,32,.14);border-color:rgba(255,176,32,.45);color:#ffc452}
.nv-badge.bad{background:rgba(255,93,108,.15);border-color:rgba(255,93,108,.45);color:#ff7a87}
.nv-badge.info{background:rgba(63,169,255,.15);border-color:rgba(63,169,255,.45);color:#6ec0ff}
.nv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:12px}
@media(max-width:420px){.nv-grid{grid-template-columns:1fr}}
.nv-card{background:#121b2d;border:1px solid #233352;border-radius:15px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;transition:border-color .15s}
.nv-card:hover{border-color:#3b588a}
.nv-svg-wrap{width:100%;overflow:hidden;border-radius:11px;background:#0b111d;border:1px solid #1d2a42}
.nv-bar-hit{cursor:pointer;transition:opacity .15s}
.nv-bar-hit:hover{opacity:1}
.nv-plink{appearance:none;background:none;border:0;padding:0;color:#e6ebf5;font:800 14px system-ui;cursor:pointer;text-align:left;border-bottom:1px dashed rgba(83,227,166,.45)}
.nv-plink:hover{color:#53e3a6}
.nv-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin:8px 0}
.nv-kpi{background:#152035;border:1px solid #243554;border-radius:12px;padding:9px 11px}
.nv-kpi .l{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#8fa3c4;font-weight:800}
.nv-kpi .v{font-size:18px;font-weight:900;color:#fff;margin-top:2px}
.nv-kpi .s{font-size:11px;color:#8fa3c4;margin-top:1px}
.nv-split-row{background:#131c2e;border:1px solid #22304a;border-radius:13px;padding:11px 13px;margin-bottom:8px;display:grid;grid-template-columns:minmax(170px,1.1fr) minmax(220px,1.6fr) auto;gap:12px;align-items:center}
@media(max-width:760px){.nv-split-row{grid-template-columns:1fr;gap:8px}}
.nv-hm-wrap{overflow-x:auto;border-radius:14px;border:1px solid #22304a;background:#0e1524}
.nv-hm-tbl{width:100%;border-collapse:separate;border-spacing:4px;min-width:560px;padding:6px}
.nv-hm-tbl th{font-size:11px;font-weight:800;color:#8fa3c4;text-transform:uppercase;padding:6px 8px;text-align:center}
.nv-hm-tbl th:first-child{text-align:left}
.nv-hm-cell{border-radius:10px;padding:7px 6px;text-align:center;cursor:pointer;transition:transform .12s,box-shadow .12s;border:1px solid transparent;min-width:66px}
.nv-hm-cell:hover{transform:scale(1.03);border-color:#fff}
.nv-hm-cell.sel{border-color:#fff;box-shadow:0 0 0 2px rgba(83,227,166,.55)}
.nv-gf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px}
.nv-gf-card{background:#131c2e;border:1px solid #233352;border-radius:14px;padding:11px 13px;cursor:pointer;transition:all .15s ease;display:flex;flex-direction:column;gap:7px}
.nv-gf-card:hover{border-color:#44649c;transform:translateY(-1px)}
.nv-gf-card.sel{border-color:#53e3a6;box-shadow:0 0 0 1px rgba(83,227,166,.4),0 8px 24px rgba(0,0,0,.3)}
.nv-strip{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:10px;scrollbar-width:thin}.nv-strip .nv-pill{flex:0 0 auto;white-space:nowrap}
.sl-viz-hd{color:#53e3a6!important;letter-spacing:.08em}
.sl-side a.nv-cur{background:rgba(83,227,166,.14)!important;color:#53e3a6!important;border-left:2px solid #53e3a6}
.nv-empty{padding:20px;text-align:center;color:#8fa3c4;border:1px dashed #263859;border-radius:14px;font-size:13px}
</style>`;

  function getHashView() {
    const m = /^#viz=([a-z0-9-]+)$/i.exec(location.hash || "");
    if (!m) return null;
    return VIEWS.some(v => v[0] === m[1]) ? m[1] : null;
  }

  function ensureHub() {
    if (HUB) return Promise.resolve(HUB);
    if (!hubProm) hubProm = fetch("./data/nba_hub.json").then(r => r.json()).then(d => { HUB = d; return d; });
    return hubProm;
  }
  function ensurePlogs() {
    if (PLOGS) return Promise.resolve(PLOGS);
    if (!plogsProm) plogsProm = fetch("./data/plogs_nba.json").then(r => r.json()).then(d => { PLOGS = d; return d; }).catch(() => ({}));
    return plogsProm;
  }
  function ensureLive() {
    if (LIVE) return Promise.resolve(LIVE);
    if (!liveProm) liveProm = fetch("./data/live_stats.json").then(r => r.json()).then(d => { LIVE = d; return d; }).catch(() => ({ g: {} }));
    return liveProm;
  }

  function openPlayerProfile(aid, market) {
    if (window.NBAHubProfiles && typeof window.NBAHubProfiles.openPlayer === "function") {
      window.NBAHubProfiles.openPlayer(String(aid), market || undefined);
    }
  }

  function playerBtn(aid, name, market) {
    return `<button type="button" class="nv-plink" data-nv-aid="${E(aid)}" data-nv-mkt="${E(market || "")}">${E(name)}</button>`;
  }

  function mountSidebar() {
    const side = document.querySelector(".sl-side");
    if (!side || side.querySelector(".sl-viz-hd")) return !!side;
    const brand = side.querySelector(".sl-brand");
    const frag = document.createDocumentFragment();
    const h = document.createElement("h4");
    h.className = "sl-viz-hd";
    h.textContent = "NBA Visuals";
    frag.appendChild(h);
    VIEWS.forEach(([key, label]) => {
      const a = document.createElement("a");
      a.href = "#viz=" + key;
      a.dataset.nvKey = key;
      a.textContent = label;
      a.addEventListener("click", ev => {
        ev.preventDefault();
        if (window.innerWidth < 768) document.body.classList.remove("sl-open");
        if (location.hash !== "#viz=" + key) location.hash = "#viz=" + key;
        else syncView();
      });
      frag.appendChild(a);
    });
    if (brand && brand.nextSibling) side.insertBefore(frag, brand.nextSibling);
    else side.prepend(frag);
    updateSidebarActive();
    return true;
  }

  function updateSidebarActive() {
    document.querySelectorAll(".sl-side a[data-nv-key]").forEach(a => {
      a.classList.toggle("nv-cur", a.dataset.nvKey === activeView);
    });
  }

  function closeViz() {
    activeView = null;
    document.body.classList.remove("nba-viz-on");
    if (root) root.hidden = true;
    updateSidebarActive();
    if (/^#viz=/.test(location.hash)) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function syncView() {
    const v = getHashView();
    activeView = v;
    updateSidebarActive();
    if (!v) {
      document.body.classList.remove("nba-viz-on");
      if (root) root.hidden = true;
      return;
    }
    document.body.classList.add("nba-viz-on");
    if (!root) {
      root = document.createElement("section");
      root.id = "nba-viz-root";
      root.setAttribute("aria-live", "polite");
      const anchor = document.getElementById("hub-tabs");
      if (anchor) anchor.after(root);
      else document.querySelector(".w")?.prepend(root);
      wireEvents();
    }
    root.hidden = false;
    root.innerHTML = `<div class="nv-panel"><div class="nv-empty">Loading interactive NBA data…</div></div>`;

    const needs = [ensureHub()];
    if (v === "prop-trends") needs.push(ensurePlogs());
    if (v === "game-flow") needs.push(ensureLive());
    Promise.all(needs).then(render).catch(() => {
      root.innerHTML = `<div class="nv-panel"><div class="nv-empty">Could not load NBA visualization data.</div></div>`;
    });
  }

  function topBar(subText) {
    return `<div class="nv-top">
      <div>
        <div class="nv-title">🏀 NBA Interactive Visuals <span class="nv-badge ok">Live Data</span></div>
        <div class="nv-sub">${E(subText)}</div>
      </div>
      <div class="nv-pills">
        ${VIEWS.map(([k, l]) => `<button type="button" class="nv-pill${activeView === k ? " on" : ""}" data-nv-nav="${k}">${l}</button>`).join("")}
        <button type="button" class="nv-pill ghost" data-nv-close="1">← Back to Hub</button>
      </div>
    </div>`;
  }

  /* ================= VIEW 1: PROP TREND SPARKLINES ================= */
  function statValFromLog(g, mkShort) {
    const s = g && g.s;
    if (!s) return null;
    const pts = Number(s.points) || 0;
    const reb = Number(s.totalRebounds) || 0;
    const ast = Number(s.assists) || 0;
    const tpm = Number(s["threePointFieldGoalsMade-threePointFieldGoalsAttempted"]) || 0;
    const stl = Number(s.steals) || 0;
    const blk = Number(s.blocks) || 0;
    switch (mkShort) {
      case "PTS": return pts;
      case "REB": return reb;
      case "AST": return ast;
      case "3PM": return tpm;
      case "PRA": return pts + reb + ast;
      case "PR": return pts + reb;
      case "PA": return pts + ast;
      case "AR": return ast + reb;
      case "STL": return stl;
      case "BLK": return blk;
      case "SB": return stl + blk;
      default: return pts;
    }
  }

  function renderPropTrends() {
    const props = (HUB.props || []).slice();
    const q = ST.ptSearch.trim().toLowerCase();
    let list = props.filter(p => {
      if (ST.ptMkt !== "ALL" && p.mk_short !== ST.ptMkt) return false;
      if (ST.ptSpot === "spot" && p.spot_cls !== "spot") return false;
      if (ST.ptSpot === "high" && !p.highlighted && p.spot_cls !== "spot") return false;
      if (q && !(String(p.player || "").toLowerCase().includes(q) || String(p.team || "").toLowerCase().includes(q) || String(p.opp || "").toLowerCase().includes(q))) return false;
      return true;
    });
    list.sort((a, b) => (b.edge_pct || 0) - (a.edge_pct || 0) || (b.l10_pct || 0) - (a.l10_pct || 0));

    const mkts = ["ALL", "PTS", "REB", "AST", "3PM", "PRA", "PA", "PR", "AR"];
    const cardsHtml = list.slice(0, 24).map(p => {
      const pKey = p.aid + "|" + p.mk_short + "|" + p.line;
      const rawLogs = (PLOGS && PLOGS[String(p.aid)]) || [];
      const logs = rawLogs.slice(0, ST.ptWin).reverse(); // oldest -> newest
      const line = Number(p.line) || 0;
      const vals = logs.map(g => statValFromLog(g, p.mk_short));
      const hits = vals.filter(v => v != null && v > line).length;
      const selIdx = ST.ptBarSel[pKey] != null ? Math.min(ST.ptBarSel[pKey], logs.length - 1) : (logs.length ? logs.length - 1 : -1);

      const W = 330, H = 104, PL = 10, PR = 10, PT = 16, PB = 18;
      const mx = Math.max(line * 1.35, ...vals.map(v => v || 0), 4);
      const ly = H - PB - (line / mx) * (H - PT - PB);
      const bw = logs.length ? Math.max(10, Math.floor((W - PL - PR) / logs.length) - 5) : 16;

      const bars = logs.map((g, i) => {
        const v = vals[i] ?? 0;
        const x = PL + i * ((W - PL - PR) / logs.length) + 2.5;
        const bh = Math.max(3, (v / mx) * (H - PT - PB));
        const y = H - PB - bh;
        const over = v > line;
        const isSel = i === selIdx;
        return `<g class="nv-bar-hit" data-ptkey="${E(pKey)}" data-ptidx="${i}">
          <rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${over ? "#53e3a6" : "#ff5d6c"}" opacity="${isSel ? 1 : 0.78}" stroke="${isSel ? "#ffffff" : "none"}" stroke-width="${isSel ? 1.5 : 0}"/>
          <text x="${x + bw / 2}" y="${y - 3}" fill="${isSel ? "#ffffff" : "#cbd5e1"}" font-size="9.5" font-weight="800" text-anchor="middle">${v}</text>
          <text x="${x + bw / 2}" y="${H - 4}" fill="#8fa3c4" font-size="8.5" text-anchor="middle">${E(g.o || "")}</text>
        </g>`;
      }).join("");

      const selLog = selIdx >= 0 ? logs[selIdx] : null;
      const selVal = selIdx >= 0 ? vals[selIdx] : null;
      const detailStrip = selLog ? (() => {
        const diff = (selVal - line).toFixed(1);
        const s = selLog.s || {};
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;background:#162035;border:1px solid #243554;border-radius:10px;padding:6px 9px;font-size:11.5px">
          <span><b>${E(selLog.d)}</b> ${E(selLog.at || "vs")} ${E(selLog.o)} · ${s.minutes || 0}m</span>
          <span style="color:#cbd5e1">${s.points || 0}p / ${s.totalRebounds || 0}r / ${s.assists || 0}a</span>
          <span class="nv-badge ${selVal > line ? "ok" : "bad"}">${selVal} (${selVal > line ? "+" : ""}${diff})</span>
        </div>`;
      })() : '<div class="nv-sub">No recent game logs available</div>';

      return `<div class="nv-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div>
            ${playerBtn(p.aid, p.player, p.market)}
            <div class="nv-sub">${E(p.team)} ${E(p.matchup)} · ${E(p.pos_slot || p.pos)} · ${f1(p.min_l5)}m L5</div>
          </div>
          <div style="text-align:right">
            <span class="nv-badge info">${E(p.mk_short)} o${line}</span>
            <div class="nv-sub" style="margin-top:2px">Proj <b style="color:#e6ebf5">${f1(p.proj)}</b></div>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="nv-badge ${logs.length && hits / logs.length >= 0.6 ? "ok" : "warn"}">L${logs.length}: ${hits}/${logs.length} (${logs.length ? Math.round((hits / logs.length) * 100) : 0}%)</span>
          <span class="nv-badge">L10: ${p.l10_pct ?? "—"}%</span>
          ${p.dvp_szn ? `<span class="nv-badge ${p.dvp_szn <= 10 ? "ok" : p.dvp_szn >= 22 ? "bad" : ""}">DvP #${p.dvp_szn}</span>` : ""}
          ${p.spot_cls === "spot" ? `<span class="nv-badge ok">Confirmed Spot</span>` : ""}
        </div>
        <div class="nv-svg-wrap">
          <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${E(p.player)} ${E(p.mk_short)} trend">
            <line x1="${PL}" y1="${ly}" x2="${W - PR}" y2="${ly}" stroke="#ffb020" stroke-width="1.6" stroke-dasharray="4,3"/>
            <text x="${W - PR}" y="${Math.max(11, ly - 3)}" fill="#ffb020" font-size="9.5" font-weight="800" text-anchor="end">Line ${line}</text>
            ${bars}
          </svg>
        </div>
        ${detailStrip}
      </div>`;
    }).join("") || '<div class="nv-empty">No player props match this filter.</div>';

    return topBar("Tap any game bar in a sparkline to inspect that box score vs the prop line. Click any player name to open their full side profile.")
      + `<div class="nv-ctl">
          <div class="nv-pills">
            ${mkts.map(m => `<button type="button" class="nv-pill${ST.ptMkt === m ? " on" : ""}" data-ptm="${m}">${m}</button>`).join("")}
          </div>
          <div class="nv-pills" style="margin-left:6px">
            ${[5, 10, 15].map(w => `<button type="button" class="nv-pill alt${ST.ptWin === w ? " on" : ""}" data-ptw="${w}">L${w}</button>`).join("")}
          </div>
          <div class="nv-pills" style="margin-left:6px">
            <button type="button" class="nv-pill alt${ST.ptSpot === "all" ? " on" : ""}" data-pts="all">All</button>
            <button type="button" class="nv-pill alt${ST.ptSpot === "spot" ? " on" : ""}" data-pts="spot">Confirmed Spot</button>
          </div>
          <input class="nv-input" data-ptq="1" value="${E(ST.ptSearch)}" placeholder="Search player or team…" style="margin-left:auto">
        </div>
        <div class="nv-grid">${cardsHtml}</div>`;
  }

  /* ================= VIEW 2: TEAMMATE ON/OFF SPLITS ================= */
  function renderTeammateSplits() {
    const emp = HUB.emp_cascades || {};
    const empKeys = Object.keys(emp);
    if (!ST.tsKey || !emp[ST.tsKey]) ST.tsKey = empKeys[0] || null;
    const cascades = HUB.cascade || [];

    let bodyHtml = "";
    if (ST.tsMode === "emp") {
      const rows = (ST.tsKey && emp[ST.tsKey]) || [];
      const [tm, star] = (ST.tsKey || "|").split("|");
      const sorted = rows.slice().sort((a, b) => (b.delta || 0) - (a.delta || 0));
      const maxV = Math.max(10, ...sorted.map(r => Math.max(r.wo_avg || 0, r.w_avg || 0, r.line || 0)));

      bodyHtml = `<div class="nv-strip">
        ${empKeys.map(k => {
          const [t, nm] = k.split("|");
          return `<button type="button" class="nv-pill${ST.tsKey === k ? " on" : ""}" data-tsk="${E(k)}">${E(nm)} (${E(t)})</button>`;
        }).join("")}
      </div>
      <div class="nv-panel">
        <h3><span>Without ${E(star)} (${E(tm)}) · Empirical On/Off Production Splits</span><span class="nv-badge ok">${sorted.length} prop splits</span></h3>
        <div class="nv-sub" style="margin-bottom:10px">Blue dot = avg WITH ${E(star)} · Green/Red dot = avg WITHOUT ${E(star)} · Amber tick = current line.</div>
        ${sorted.map(r => {
          const wPct = Math.min(94, Math.max(4, ((r.w_avg || 0) / maxV) * 100));
          const woPct = Math.min(94, Math.max(4, ((r.wo_avg || 0) / maxV) * 100));
          const linePct = Math.min(96, Math.max(2, ((r.line || 0) / maxV) * 100));
          const lo = Math.min(wPct, woPct), hi = Math.max(wPct, woPct);
          const pos = (r.delta || 0) >= 0;
          return `<div class="nv-split-row">
            <div>
              ${playerBtn(r.aid, r.player, r.market)}
              <div class="nv-sub">${E(r.market)} · Line <b>${r.line}</b> · ${E(r.pos || "")}</div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;color:#8fa3c4;margin-bottom:5px">
                <span>With: <b style="color:#6ec0ff">${f1(r.w_avg)}</b></span>
                <span>Line: <b style="color:#ffc452">${r.line}</b></span>
                <span>Without: <b style="color:${pos ? "#53e3a6" : "#ff7a87"}">${f1(r.wo_avg)}</b></span>
              </div>
              <div style="height:18px;position:relative;background:#0b111d;border-radius:999px;border:1px solid #1d2a42">
                <div style="position:absolute;top:7px;left:${lo}%;width:${Math.max(2, hi - lo)}%;height:4px;background:${pos ? "#53e3a6" : "#ff5d6c"};border-radius:999px"></div>
                <span style="position:absolute;top:2px;bottom:2px;left:${linePct}%;width:2px;background:#ffb020" title="Line ${r.line}"></span>
                <span style="position:absolute;top:4px;left:calc(${wPct}% - 5px);width:10px;height:10px;border-radius:999px;background:#3fa9ff;border:1.5px solid #0b111d" title="With: ${f1(r.w_avg)}"></span>
                <span style="position:absolute;top:3px;left:calc(${woPct}% - 6px);width:12px;height:12px;border-radius:999px;background:${pos ? "#53e3a6" : "#ff5d6c"};border:2px solid #fff" title="Without: ${f1(r.wo_avg)}"></span>
              </div>
            </div>
            <div style="text-align:right;display:flex;flex-direction:column;gap:4px;align-items:flex-end">
              <span class="nv-badge ${pos ? "ok" : "bad"}">${pos ? "+" : ""}${f1(r.delta)} delta</span>
              <span class="nv-badge">Hit w/o: ${E(r.wo_hit || "—")} (${r.wo_pct ?? 0}%)</span>
            </div>
          </div>`;
        }).join("") || '<div class="nv-empty">No empirical splits available.</div>'}
      </div>`;
    } else {
      bodyHtml = `<div class="nv-grid">${cascades.slice(0, 18).map(c => `<div class="nv-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b style="font-size:15px">${E(c.team)}</b>
          <span class="nv-badge bad">${(c.out || []).length} Out</span>
        </div>
        <div class="nv-sub">Out: <b style="color:#ff7a87">${E((c.out || []).join(", "))}</b></div>
        ${(c.gets || []).slice(0, 4).map(g => `<div style="background:#152035;border:1px solid #243554;border-radius:10px;padding:7px 9px;font-size:12px">
          <b>${E(g.player)}</b> <span class="nv-badge info">${E(g.pos || "")}</span>
          <div class="nv-sub" style="margin-top:3px">${E((g.because || "").slice(0, 130))}</div>
        </div>`).join("")}
      </div>`).join("")}</div>`;
    }

    return topBar("Visualize how player production shifts with vs without key teammates, plus tonight's active injury usage cascades.")
      + `<div class="nv-ctl">
          <div class="nv-pills">
            <button type="button" class="nv-pill${ST.tsMode === "emp" ? " on" : ""}" data-tsm="emp">📊 Empirical On/Off Splits (${empKeys.length} stars)</button>
            <button type="button" class="nv-pill${ST.tsMode === "active" ? " on" : ""}" data-tsm="active">🏥 Active Team Cascades (${cascades.length} teams)</button>
          </div>
        </div>${bodyHtml}`;
  }

  /* ================= VIEW 3: PACE & POSITIONAL MATCHUP HEAT MAP ================= */
  function renderPaceHeatmap() {
    const winMap = (HUB.dvp && HUB.dvp.windows && HUB.dvp.windows[ST.hmWin]) || {};
    const teamsObj = HUB.teams || {};
    const slate = HUB.slate || [];
    const slateTeams = new Set();
    const oppMap = {};
    slate.forEach(g => {
      slateTeams.add(g.away); slateTeams.add(g.home);
      oppMap[g.away] = { opp: g.home, game: g };
      oppMap[g.home] = { opp: g.away, game: g };
    });

    const positions = ["PG", "SG", "SF", "PF", "C"];
    let tKeys = Object.keys(winMap).filter(t => teamsObj[t]);
    if (ST.hmScope === "slate" && slateTeams.size) tKeys = tKeys.filter(t => slateTeams.has(t));

    tKeys.sort((a, b) => {
      if (ST.hmSort === "pace") return (teamsObj[b].pace || 0) - (teamsObj[a].pace || 0);
      if (ST.hmSort === "net") return (teamsObj[b].net || 0) - (teamsObj[a].net || 0);
      // Softest overall = lowest average r (r=1 is softest)
      const avgR = t => positions.reduce((s, p) => s + ((winMap[t]?.[p]?.[ST.hmStat]?.r) || 15), 0) / 5;
      return avgR(a) - avgR(b);
    });

    if (!ST.hmSel && tKeys.length) ST.hmSel = { team: tKeys[0], pos: "PG" };

    function cellStyle(r) {
      // r=1 softest (emerald), r=30 toughest (rose)
      if (!r) return "background:#141e32;color:#8fa3c4";
      if (r <= 6) return "background:rgba(83,227,166,.24);color:#7cf2bf";
      if (r <= 11) return "background:rgba(83,227,166,.12);color:#a7f3d0";
      if (r <= 19) return "background:#162035;color:#cbd5e1";
      if (r <= 24) return "background:rgba(255,93,108,.14);color:#fca5a5";
      return "background:rgba(255,93,108,.26);color:#ff8a96";
    }

    const inspector = ST.hmSel && winMap[ST.hmSel.team] ? (() => {
      const tm = ST.hmSel.team, pos = ST.hmSel.pos;
      const cell = winMap[tm]?.[pos]?.[ST.hmStat];
      const tInfo = teamsObj[tm] || {};
      const oppInfo = oppMap[tm];
      const oppTeam = oppInfo ? oppInfo.opp : null;
      const matchingProps = oppTeam ? (HUB.props || []).filter(p => p.team === oppTeam && (p.pos_slot === pos || p.pos === pos[0])).slice(0, 5) : [];
      return `<div class="nv-panel">
        <h3>
          <span>Matchup Inspector: ${E(tInfo.name || tm)} Defense vs ${E(pos)} (${E(ST.hmStat.toUpperCase())})</span>
          <span class="nv-badge ${cell && cell.r <= 10 ? "ok" : cell && cell.r >= 21 ? "bad" : "info"}">Rank #${cell ? cell.r : "—"} / 30 (${cell && cell.r <= 10 ? "Soft" : cell && cell.r >= 21 ? "Tough" : "Neutral"})</span>
        </h3>
        <div class="nv-kpis">
          <div class="nv-kpi"><div class="l">${E(ST.hmStat.toUpperCase())} Allowed / G</div><div class="v" style="color:#53e3a6">${cell ? f1(cell.v) : "—"}</div><div class="s">${E(ST.hmWin.toUpperCase())} window</div></div>
          <div class="nv-kpi"><div class="l">Team Pace</div><div class="v">${f1(tInfo.pace)}</div><div class="s">Rank #${tInfo.pace_rk || "—"}</div></div>
          <div class="nv-kpi"><div class="l">Def Rating</div><div class="v">${f1(tInfo.drtg)}</div><div class="s">Rank #${tInfo.drtg_rk || "—"}</div></div>
          <div class="nv-kpi"><div class="l">Tonight's Opponent</div><div class="v" style="color:#6ec0ff">${oppTeam ? E(oppTeam) : "Off"}</div><div class="s">${oppInfo ? fmtTip(oppInfo.game.time) : "Not on slate"}</div></div>
        </div>
        ${matchingProps.length ? `<div style="margin-top:8px"><div style="font-size:11.5px;font-weight:800;color:#8fa3c4;margin-bottom:6px">Opposing ${E(oppTeam)} ${E(pos)} Props Targeting This Spot:</div>
          <div class="nv-pills">${matchingProps.map(p => `<span class="nv-badge" style="padding:5px 10px">${playerBtn(p.aid, p.player, p.market)} &nbsp;${E(p.mk_short)} o${p.line} (Proj ${f1(p.proj)})</span>`).join("")}</div></div>` : ""}
      </div>`;
    })() : "";

    const rowsHtml = tKeys.map(t => {
      const ti = teamsObj[t];
      const paceW = Math.max(12, Math.min(100, (((ti.pace || 98) - 94) / 12) * 100));
      return `<tr>
        <td style="padding:6px 8px;white-space:nowrap">
          <div style="font-weight:800;font-size:13px">${E(t)} <span style="color:#8fa3c4;font-weight:600;font-size:11px">${oppMap[t] ? "vs " + E(oppMap[t].opp) : ""}</span></div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:3px">
            <div style="width:68px;height:5px;border-radius:999px;background:#1a2640;overflow:hidden"><div style="width:${paceW}%;height:100%;background:linear-gradient(90deg,#3fa9ff,#53e3a6)"></div></div>
            <span style="font-size:10.5px;color:#8fa3c4">${f1(ti.pace)}</span>
          </div>
        </td>
        ${positions.map(pos => {
          const c = winMap[t]?.[pos]?.[ST.hmStat];
          const isSel = ST.hmSel && ST.hmSel.team === t && ST.hmSel.pos === pos;
          return `<td><div class="nv-hm-cell${isSel ? " sel" : ""}" style="${cellStyle(c && c.r)}" data-hm="${E(t)}:${pos}">
            <div style="font-size:13px;font-weight:900">${c ? f1(c.v) : "—"}</div>
            <div style="font-size:10px;opacity:.85">#${c ? c.r : "—"}</div>
          </div></td>`;
        }).join("")}
      </tr>`;
    }).join("");

    return topBar("Emerald = softest positional defense (#1–#10). Crimson = toughest (#21–#30). Tap any cell to inspect opposing props attacking that spot.")
      + `<div class="nv-ctl">
          <div class="nv-pills">
            ${["pts", "reb", "ast", "3pm", "pra"].map(s => `<button type="button" class="nv-pill${ST.hmStat === s ? " on" : ""}" data-hms="${s}">${s.toUpperCase()}</button>`).join("")}
          </div>
          <div class="nv-pills" style="margin-left:6px">
            ${[["szn", "Season"], ["l10", "L10"], ["l5", "L5"]].map(([k, l]) => `<button type="button" class="nv-pill alt${ST.hmWin === k ? " on" : ""}" data-hmw="${k}">${l}</button>`).join("")}
          </div>
          <div class="nv-pills" style="margin-left:6px">
            <button type="button" class="nv-pill alt${ST.hmScope === "slate" ? " on" : ""}" data-hmsc="slate">Tonight's Slate</button>
            <button type="button" class="nv-pill alt${ST.hmScope === "all" ? " on" : ""}" data-hmsc="all">All 30 Teams</button>
          </div>
          <div class="nv-pills" style="margin-left:auto">
            <button type="button" class="nv-pill ghost${ST.hmSort === "pace" ? " on" : ""}" data-hmso="pace">Sort: Pace</button>
            <button type="button" class="nv-pill ghost${ST.hmSort === "soft" ? " on" : ""}" data-hmso="soft">Softest</button>
          </div>
        </div>
        ${inspector}
        <div class="nv-hm-wrap">
          <table class="nv-hm-tbl">
            <thead><tr><th>Team &amp; Pace</th><th>PG</th><th>SG</th><th>SF</th><th>PF</th><th>C</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>`;
  }

  /* ================= VIEW 4: LIVE GAME FLOW ================= */
  function estimateLiveWinHome(preHome, awayScore, homeScore, detail) {
    const pre = Math.max(0.05, Math.min(0.95, Number(preHome) || 0.5));
    const preLogit = Math.log(pre / (1 - pre));
    // Estimate fraction of game remaining from clock string like "8:02 - 4th"
    let remFrac = 0.5;
    const m = /(d+):(d+)s*-s*(d+)/.exec(detail || "");
    if (m) {
      const mins = Number(m[1]) + Number(m[2]) / 60;
      const q = Number(m[3]);
      const remMins = Math.max(0.5, (4 - Math.min(4, q)) * 12 + mins);
      remFrac = Math.max(0.03, Math.min(1, remMins / 48));
    } else if (/half/i.test(detail || "")) remFrac = 0.5;
    const diff = homeScore - awayScore;
    const sd = 12 * Math.sqrt(remFrac);
    const liveLogit = preLogit * remFrac + (diff / (sd || 1)) * 1.45;
    return 1 / (1 + Math.exp(-liveLogit));
  }

  function renderGameFlow() {
    const slate = (HUB.slate || []).slice();
    const liveG = (LIVE && LIVE.g) || {};
    const enriched = slate.map(g => {
      const lg = liveG["nba|" + g.id];
      const state = lg ? lg[0] : "pre";
      const detail = lg ? lg[1] : fmtTip(g.time);
      const aScore = lg ? Number(lg[3]) : null;
      const hScore = lg ? Number(lg[5]) : null;
      return { ...g, _state: state, _detail: detail, _aScore: aScore, _hScore: hScore };
    });

    const list = enriched.filter(g => {
      if (ST.gfFilter === "live") return g._state === "in";
      if (ST.gfFilter === "pre") return g._state === "pre";
      if (ST.gfFilter === "post") return g._state === "post";
      return true;
    });

    if (!ST.gfSel || !list.some(g => String(g.id) === String(ST.gfSel))) {
      const pref = list.find(g => g._state === "in") || list.find(g => g._state === "pre") || list[0];
      ST.gfSel = pref ? String(pref.id) : null;
    }
    const sel = list.find(g => String(g.id) === String(ST.gfSel)) || null;

    const counts = {
      all: enriched.length,
      live: enriched.filter(g => g._state === "in").length,
      pre: enriched.filter(g => g._state === "pre").length,
      post: enriched.filter(g => g._state === "post").length
    };

    const panelHtml = sel ? (() => {
      const preH = Number(sel.win_home) || 0.5;
      const liveH = sel._state === "in" ? estimateLiveWinHome(preH, sel._aScore, sel._hScore, sel._detail) : sel._state === "post" ? (sel._hScore > sel._aScore ? 1 : 0) : preH;
      const hPct = Math.round(liveH * 100), aPct = 100 - hPct;
      const preHPct = Math.round(preH * 100);
      const spots = (sel.game_script && sel.game_script.top_spots) || [];
      return `<div class="nv-panel">
        <h3>
          <span>${E(sel.away_name)} @ ${E(sel.home_name)}</span>
          <span class="nv-badge ${sel._state === "in" ? "bad" : sel._state === "post" ? "info" : "ok"}">${sel._state === "in" ? "🔴 " + E(sel._detail) : E(sel._detail)}</span>
        </h3>
        <div class="nv-kpis">
          <div class="nv-kpi"><div class="l">${E(sel.away)} (${E(sel.away_rec)})</div><div class="v" style="color:#6ec0ff">${sel._aScore != null ? sel._aScore : aPct + "%"}</div><div class="s">Proj ${f1(sel.itt_away)} pts</div></div>
          <div class="nv-kpi"><div class="l">${E(sel.home)} (${E(sel.home_rec)})</div><div class="v" style="color:#53e3a6">${sel._hScore != null ? sel._hScore : hPct + "%"}</div><div class="s">Proj ${f1(sel.itt_home)} pts</div></div>
          <div class="nv-kpi"><div class="l">Total (Model vs Book)</div><div class="v">${f1(sel.model_total)} vs ${f1(sel.book_total)}</div><div class="s">Pace ${f1(sel.proj_pace)} poss</div></div>
          <div class="nv-kpi"><div class="l">Blowout Risk</div><div class="v" style="color:${(sel.blowout_pct || 0) >= 25 ? "#ffc452" : "#53e3a6"}">${sel.blowout_pct ?? 0}%</div><div class="s">${E(sel.blowout_tier || "Standard")}</div></div>
        </div>
        <div style="margin:10px 0">
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;margin-bottom:4px">
            <span style="color:#6ec0ff">${E(sel.away)} ${aPct}%</span>
            <span style="color:#8fa3c4">${sel._state === "in" ? "Live Win Prob (Pregame " + (100 - preHPct) + "/" + preHPct + ")" : "Model Win Probability"}</span>
            <span style="color:#53e3a6">${hPct}% ${E(sel.home)}</span>
          </div>
          <div style="height:12px;border-radius:999px;background:#0b111d;overflow:hidden;display:flex">
            <div style="width:${aPct}%;background:linear-gradient(90deg,#3fa9ff,#60d5ff)"></div>
            <div style="width:${hPct}%;background:linear-gradient(90deg,#53e3a6,#22c55e)"></div>
          </div>
        </div>
        ${(sel.mismatches || []).length ? `<div class="nv-pills" style="margin:10px 0">${sel.mismatches.slice(0, 4).map(m => `<span class="nv-badge">${E(m.txt)}</span>`).join("")}</div>` : ""}
        ${spots.length ? `<div style="margin-top:10px"><div style="font-size:11.5px;font-weight:800;color:#8fa3c4;margin-bottom:6px">Highlighted Spots in This Game Flow:</div>
          <div style="display:flex;flex-direction:column;gap:6px">${spots.slice(0, 3).map(sp => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#152035;border:1px solid #243554;border-radius:11px;padding:8px 11px">
            <div>${playerBtn(sp.aid, sp.player, sp.market)} <span class="nv-badge info">${E(sp.market)} o${sp.line}</span></div>
            <span class="nv-badge ok">${E(sp.badge || "Highlighted")}</span>
          </div>`).join("")}</div></div>` : ""}
      </div>`;
    })() : `<div class="nv-panel"><div class="nv-empty">No games match this filter.</div></div>`;

    return topBar("Track live NBA scores, dynamic win probability shifts, model vs book pace/totals, and highlighted game-flow spots.")
      + `<div class="nv-ctl">
          <div class="nv-pills">
            <button type="button" class="nv-pill${ST.gfFilter === "all" ? " on" : ""}" data-gff="all">All (${counts.all})</button>
            <button type="button" class="nv-pill${ST.gfFilter === "live" ? " on" : ""}" data-gff="live">🔴 Live Now (${counts.live})</button>
            <button type="button" class="nv-pill${ST.gfFilter === "pre" ? " on" : ""}" data-gff="pre">Upcoming (${counts.pre})</button>
            <button type="button" class="nv-pill${ST.gfFilter === "post" ? " on" : ""}" data-gff="post">Final (${counts.post})</button>
          </div>
        </div>
        ${panelHtml}
        <div class="nv-gf-grid">
          ${list.map(g => {
            const hPct = Math.round((g._state === "in" ? estimateLiveWinHome(g.win_home, g._aScore, g._hScore, g._detail) : Number(g.win_home) || 0.5) * 100);
            return `<div class="nv-gf-card${sel && String(sel.id) === String(g.id) ? " sel" : ""}" data-gfsel="${E(g.id)}">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#8fa3c4">
                <span>Pace ${f1(g.proj_pace)} · Tot ${f1(g.model_total)}</span>
                <span class="nv-badge ${g._state === "in" ? "bad" : g._state === "post" ? "info" : "ok"}">${E(g._detail)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-weight:800;font-size:13.5px">
                <span>${E(g.away)} <span style="color:#8fa3c4;font-weight:600;font-size:11.5px">${E(g.away_rec)}</span></span>
                <span style="color:#6ec0ff">${g._aScore != null ? g._aScore : (100 - hPct) + "%"}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-weight:800;font-size:13.5px">
                <span>${E(g.home)} <span style="color:#8fa3c4;font-weight:600;font-size:11.5px">${E(g.home_rec)}</span></span>
                <span style="color:#53e3a6">${g._hScore != null ? g._hScore : hPct + "%"}</span>
              </div>
              <div style="height:5px;border-radius:999px;background:#0b111d;overflow:hidden;display:flex">
                <div style="width:${100 - hPct}%;background:#3fa9ff"></div>
                <div style="width:${hPct}%;background:#53e3a6"></div>
              </div>
            </div>`;
          }).join("")}
        </div>`;
  }

  function render() {
    if (!root || !HUB || !activeView) return;
    if (activeView === "prop-trends") root.innerHTML = renderPropTrends();
    else if (activeView === "teammate-splits") root.innerHTML = renderTeammateSplits();
    else if (activeView === "pace-heatmap") root.innerHTML = renderPaceHeatmap();
    else if (activeView === "game-flow") root.innerHTML = renderGameFlow();
  }

  function wireEvents() {
    root.addEventListener("click", ev => {
      const t = ev.target;
      const pl = t.closest("[data-nv-aid]");
      if (pl) { openPlayerProfile(pl.dataset.nvAid, pl.dataset.nvMkt); return; }
      const nav = t.closest("[data-nv-nav]");
      if (nav) { location.hash = "#viz=" + nav.dataset.nvNav; return; }
      if (t.closest("[data-nv-close]")) { closeViz(); return; }
      const ptm = t.closest("[data-ptm]");
      if (ptm) { ST.ptMkt = ptm.dataset.ptm; render(); return; }
      const ptw = t.closest("[data-ptw]");
      if (ptw) { ST.ptWin = Number(ptw.dataset.ptw); render(); return; }
      const pts = t.closest("[data-pts]");
      if (pts) { ST.ptSpot = pts.dataset.pts; render(); return; }
      const bar = t.closest("[data-ptkey]");
      if (bar) { ST.ptBarSel[bar.dataset.ptkey] = Number(bar.dataset.ptidx); render(); return; }
      const tsm = t.closest("[data-tsm]");
      if (tsm) { ST.tsMode = tsm.dataset.tsm; render(); return; }
      const tsk = t.closest("[data-tsk]");
      if (tsk) { ST.tsKey = tsk.dataset.tsk; render(); return; }
      const hms = t.closest("[data-hms]");
      if (hms) { ST.hmStat = hms.dataset.hms; render(); return; }
      const hmw = t.closest("[data-hmw]");
      if (hmw) { ST.hmWin = hmw.dataset.hmw; render(); return; }
      const hmsc = t.closest("[data-hmsc]");
      if (hmsc) { ST.hmScope = hmsc.dataset.hmsc; render(); return; }
      const hmso = t.closest("[data-hmso]");
      if (hmso) { ST.hmSort = hmso.dataset.hmso; render(); return; }
      const hm = t.closest("[data-hm]");
      if (hm) { const [team, pos] = hm.dataset.hm.split(":"); ST.hmSel = { team, pos }; render(); return; }
      const gff = t.closest("[data-gff]");
      if (gff) { ST.gfFilter = gff.dataset.gff; render(); return; }
      const gfs = t.closest("[data-gfsel]");
      if (gfs) { ST.gfSel = gfs.dataset.gfsel; render(); return; }
    });

    root.addEventListener("input", ev => {
      if (ev.target.dataset.ptq) { ST.ptSearch = ev.target.value; render(); }
    });
  }

  function boot() {
    document.head.insertAdjacentHTML("beforeend", CSS);
    document.addEventListener("click", ev => {
      if (ev.target.closest("#hub-tabs button")) {
        if (activeView) closeViz();
      }
    });
    if (!mountSidebar()) {
      const obs = new MutationObserver(() => { if (mountSidebar()) obs.disconnect(); });
      obs.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => obs.disconnect(), 6000);
    }
    window.addEventListener("hashchange", syncView);
    syncView();
  }

  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
