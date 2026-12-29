/* Shared Sports Labs Player Pop-Up Component (reusable across NBA Hub, CBB Hub, etc.).
   Lazy-loads full Bet Lab market feeds on first pop-up open; zero page-load cost, never freezes. */
(function () {
  "use strict";

  const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
  const num = v => v != null && v !== "" && Number.isFinite(Number(v));
  const val = (v, d = 1) => num(v) ? Number(v).toFixed(d) : "—";
  const am = p => num(p) ? (Number(p) > 0 ? "+" + Number(p) : String(Number(p))) : "—";

  // Default NBA market definitions (adapters for CBB / other hubs can pass their own markets map)
  const NBA_MARKETS = {
    "Points":                        { short: "PTS",     fn: s => s.points },
    "Rebounds":                      { short: "REB",     fn: s => s.totalRebounds },
    "Assists":                       { short: "AST",     fn: s => s.assists },
    "3-Point Field Goals":           { short: "3PM",     fn: s => s["threePointFieldGoalsMade-threePointFieldGoalsAttempted"] },
    "Points, Rebounds, and Assists": { short: "PRA",     fn: s => num(s.points) && num(s.totalRebounds) && num(s.assists) ? Number(s.points) + Number(s.totalRebounds) + Number(s.assists) : null },
    "Points and Rebounds":           { short: "P+R",     fn: s => num(s.points) && num(s.totalRebounds) ? Number(s.points) + Number(s.totalRebounds) : null },
    "Points and Assists":            { short: "P+A",     fn: s => num(s.points) && num(s.assists) ? Number(s.points) + Number(s.assists) : null },
    "Assists and Rebounds":          { short: "A+R",     fn: s => num(s.assists) && num(s.totalRebounds) ? Number(s.assists) + Number(s.totalRebounds) : null },
    "Steals":                        { short: "STL",     fn: s => s.steals },
    "Blocks":                        { short: "BLK",     fn: s => s.blocks },
    "Steals and Blocks":             { short: "STL+BLK", fn: s => num(s.steals) && num(s.blocks) ? Number(s.steals) + Number(s.blocks) : null },
  };

  const MARKET_ORDER = [
    "Points", "Rebounds", "Assists", "3-Point Field Goals",
    "Points, Rebounds, and Assists", "Points and Rebounds", "Points and Assists", "Assists and Rebounds",
    "Steals", "Blocks", "Steals and Blocks"
  ];

  function statusBadgeHTML(status, onHold) {
    const out = [];
    if (status) {
      const s = String(status);
      const cls = /out/i.test(s) ? "inj-out"
        : /doubt/i.test(s) ? "inj-doubt"
        : /quest|day-to-day/i.test(s) ? "inj-q"
        : /prob/i.test(s) ? "inj-prob"
        : /avail/i.test(s) ? "inj-avail"
        : "inj-q";
      out.push(`<span class="inj-pill ${cls}">${E(s)}</span>`);
    }
    if (onHold) {
      out.push(`<span class="inj-pill inj-hold" title="Held due to availability status">On hold</span>`);
    }
    return out.join(" ");
  }

  function computeStat(logEntry, market, marketsMap) {
    if (!logEntry || !logEntry.s) return null;
    const def = (marketsMap || NBA_MARKETS)[market];
    if (!def || typeof def.fn !== "function") return null;
    const v = def.fn(logEntry.s);
    return num(v) ? Number(v) : null;
  }

  function shortMarket(market, marketsMap) {
    const def = (marketsMap || NBA_MARKETS)[market];
    return def ? def.short : String(market || "");
  }

  function hitStats(logs, market, line, marketsMap) {
    const vals = logs.map(g => computeStat(g, market, marketsMap)).filter(num);
    if (!vals.length) return { h: 0, n: 0, pct: null, avg: null };
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    if (!num(line)) return { h: 0, n: vals.length, pct: null, avg };
    const h = vals.filter(v => v > Number(line)).length;
    return { h, n: vals.length, pct: Math.round((100 * h) / vals.length), avg };
  }

  function mergeMarkets(hubProps, liteRows, playerId, playerName) {
    const byMkt = new Map();
    const idStr = String(playerId || "");
    const nmLow = String(playerName || "").toLowerCase();

    for (const r of (liteRows || [])) {
      const sameId = idStr && String(r.aid || "") === idStr;
      const sameNm = nmLow && String(r.player || "").toLowerCase() === nmLow;
      if (!sameId && !sameNm) continue;
      const mkt = r.market;
      if (!mkt) continue;
      byMkt.set(mkt, {
        market: mkt,
        line: r.line,
        ov_odds: r.ov,
        book: "Book A",
        proj: null,
        median: null,
        spot_tag: null,
        spot_cls: null,
        game: r.game ? String(r.game) : "",
        team: r.team || "",
        opp: r.oa || "",
        on_hold: (r.lineup_status || "").toLowerCase() === "out" || r.status_tag === "Out" || r.status_tag === "Doubtful",
        status_tag: r.status_tag || "",
        x: r.x || null,
        source: "betlab"
      });
    }

    for (const p of (hubProps || [])) {
      const mkt = p.market;
      if (!mkt) continue;
      const prev = byMkt.get(mkt) || {};
      byMkt.set(mkt, Object.assign({}, prev, {
        market: mkt,
        line: p.line != null ? p.line : prev.line,
        ov_odds: p.ov_odds != null ? p.ov_odds : prev.ov_odds,
        book: /^Book [A-Z]$/.test(p.book || "") ? p.book : (prev.book || "Book A"),
        proj: p.proj != null ? p.proj : prev.proj,
        median: p.median != null ? p.median : prev.median,
        l5_h: p.l5_h, l5_n: p.l5_n, l5_pct: p.l5_pct, l5_avg: p.l5_avg,
        l10_h: p.l10_h, l10_n: p.l10_n, l10_pct: p.l10_pct, l10_avg: p.l10_avg,
        spot_tag: p.spot_tag || prev.spot_tag,
        spot_cls: p.spot_cls || prev.spot_cls,
        inj_status: p.inj_status || prev.inj_status,
        on_hold: Boolean(p.on_hold || prev.on_hold),
        game: p.game ? String(p.game) : (prev.game || ""),
        team: p.team || prev.team || "",
        opp: p.opp || prev.opp || "",
        source: "hub"
      }));
    }

    return [...byMkt.values()].sort((a, b) => {
      const ia = MARKET_ORDER.indexOf(a.market);
      const ib = MARKET_ORDER.indexOf(b.market);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.market.localeCompare(b.market);
    });
  }

  function renderChartHTML(logs, market, line, marketsMap, teamLinkFn) {
    const pts = logs
      .map(g => ({ g, v: computeStat(g, market, marketsMap) }))
      .filter(x => num(x.v));
    if (pts.length < 2) {
      return '<p class="mut" style="font-size:12px;margin:8px 0 0">Not enough games in this split to draw a chart.</p>';
    }
    const ordered = pts.slice().reverse();
    const ln = num(line) ? Number(line) : null;
    const maxV = Math.max(...ordered.map(x => x.v), ln != null ? ln : 0, 1);
    const refPct = ln != null ? Math.min(95, Math.max(4, (ln / maxV) * 82)) : null;

    return `<div class="bar-chart">
      ${refPct != null ? `<div class="ref-line" style="bottom:${(refPct + 14).toFixed(1)}%"><span>Line ${E(ln)}</span></div>` : ""}
      ${ordered.map(({ g, v }) => {
        const over = ln != null ? v > ln : true;
        const hPct = Math.max(4, (v / maxV) * 82);
        const mins = num(g.s && g.s.minutes) ? Math.round(Number(g.s.minutes)) + "m" : "";
        const col = ln == null ? "var(--acc2)" : (over ? "var(--acc)" : "var(--bad)");
        const oppLbl = teamLinkFn ? teamLinkFn(g.o) : E(g.o || "");
        return `<div class="bar-col" title="${E(g.d)} ${E(g.at || "")} ${E(g.o || "")}: ${E(v)}${mins ? " (" + mins + ")" : ""}">
          <div class="bar-val" style="color:${col}">${E(v)}</div>
          ${mins ? `<div class="bar-min">${E(mins)}</div>` : ""}
          <div class="bar-fill" style="height:${hPct.toFixed(1)}%;background:${col}"></div>
          <div class="bar-lbl">${E(g.at === "@" ? "@" : "")}${oppLbl}</div>
        </div>`;
      }).join("")}
    </div>`;
  }

  function renderH2HTableHTML(h2hLogs, market, line, marketsMap, oppName, teamLinkFn) {
    if (!h2hLogs.length) {
      return `<p class="mut" style="font-size:12px">No recorded head-to-head games vs ${E(oppName || "opponent")}.</p>`;
    }
    const short = shortMarket(market, marketsMap);
    const hs = hitStats(h2hLogs, market, line, marketsMap);
    const ln = num(line) ? Number(line) : null;
    const summary = `<div class="sl-h2h-sum">
      <span><b>${h2hLogs.length}</b> recorded game${h2hLogs.length === 1 ? "" : "s"} vs ${E(oppName || "")}</span>
      ${hs.avg != null ? `<span>Avg ${E(short)}: <b>${val(hs.avg)}</b></span>` : ""}
      ${ln != null && hs.n ? `<span>Over ${E(ln)}: <b class="${hs.pct >= 60 ? "up" : hs.pct <= 40 ? "dn" : ""}">${hs.h}/${hs.n} (${hs.pct}%)</b></span>` : ""}
    </div>`;

    const rows = h2hLogs.slice(0, 10).map(g => {
      const sv = computeStat(g, market, marketsMap);
      const cls = (ln != null && num(sv)) ? (sv > ln ? "up" : "dn") : "";
      const s = g.s || {};
      return `<tr>
        <td>${E(g.d)}</td>
        <td>${E(g.at || "vs")} ${teamLinkFn ? teamLinkFn(g.o) : E(g.o || "")}</td>
        <td>${num(s.minutes) ? E(s.minutes) : "—"}</td>
        <td class="${cls}"><b>${num(sv) ? E(sv) : "—"}</b></td>
        <td>${num(s.points) ? E(s.points) : "—"}</td>
        <td>${num(s.totalRebounds) ? E(s.totalRebounds) : "—"}</td>
        <td>${num(s.assists) ? E(s.assists) : "—"}</td>
        <td>${num(s["threePointFieldGoalsMade-threePointFieldGoalsAttempted"]) ? E(s["threePointFieldGoalsMade-threePointFieldGoalsAttempted"]) : "—"}</td>
      </tr>`;
    }).join("");

    return `${summary}<div class="tw"><table><thead><tr>
      <th>Date</th><th>Matchup</th><th>MIN</th><th>${E(short)}</th><th>PTS</th><th>REB</th><th>AST</th><th>3PM</th>
    </tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  /**
   * Mount interactive market pills + chart + L5/L10 + H2H into container elements inside a player modal.
   * Reusable across NBA Hub, CBB Hub, and other Sports Labs hubs.
   */
  function mountInteractiveProps(cfg) {
    const {
      root, markets, seasonLogs, allLogs, h2hLogs, opp, oppName,
      initialMarket, marketsMap, teamLinkFn, onWire
    } = cfg;
    if (!root || !markets || !markets.length) return;

    let activeMarket = (markets.find(m => m.market === initialMarket) || markets.find(m => m.market === "Points") || markets[0]).market;
    let windowSize = 10; // 5 or 10
    let split = "all";   // "all" | "home" | "away"

    function paint() {
      const m = markets.find(x => x.market === activeMarket) || markets[0];
      const short = shortMarket(m.market, marketsMap);
      const ln = num(m.line) ? Number(m.line) : null;

      const baseLogs = seasonLogs.length ? seasonLogs : allLogs;
      const splitLogs = split === "home"
        ? baseLogs.filter(g => g.at === "vs")
        : split === "away"
          ? baseLogs.filter(g => g.at === "@")
          : baseLogs;

      const l5 = hitStats(baseLogs.slice(0, 5), m.market, ln, marketsMap);
      const l10 = hitStats(baseLogs.slice(0, 10), m.market, ln, marketsMap);
      const szn = hitStats(baseLogs, m.market, ln, marketsMap);
      const h2h = hitStats(h2hLogs || [], m.market, ln, marketsMap);

      const pillsHTML = `<div class="sl-mkt-pills" role="tablist" aria-label="Available prop markets">
        ${markets.map(x => {
          const on = x.market === m.market;
          return `<button type="button" role="tab" aria-selected="${on ? "true" : "false"}" class="sl-pill ${on ? "on" : ""}" data-sl-mkt="${E(x.market)}">${E(shortMarket(x.market, marketsMap))} <b>${num(x.line) ? E(x.line) : "—"}</b>${x.on_hold ? ' <span class="sl-pill-dot" title="On hold">•</span>' : ""}</button>`;
        }).join("")}
      </div>`;

      const kpiItems = [
        ["Line", num(ln) ? String(ln) : "—"],
        ["Book A Over", am(m.ov_odds)],
        ["Projection", num(m.proj) ? val(m.proj) : (l10.avg != null ? val(l10.avg) + " (L10)" : "—")],
        ["L5 Hit", l5.n ? `${l5.h}/${l5.n} (${l5.pct != null ? l5.pct + "%" : "—"}) · ${val(l5.avg)}` : "—"],
        ["L10 Hit", l10.n ? `${l10.h}/${l10.n} (${l10.pct != null ? l10.pct + "%" : "—"}) · ${val(l10.avg)}` : "—"],
        ["Season", szn.n ? `${szn.h}/${szn.n} (${szn.pct != null ? szn.pct + "%" : "—"}) · ${val(szn.avg)}` : "—"],
      ];
      if (opp) {
        kpiItems.push([`H2H vs ${opp}`, h2h.n ? `${h2h.h}/${h2h.n} (${h2h.pct != null ? h2h.pct + "%" : "—"}) · ${val(h2h.avg)}` : "0 games"]);
      }

      const metaBadges = [
        m.spot_tag ? `<span class="badge ${E(m.spot_cls || "")}">${E(m.spot_tag)}</span>` : "",
        m.on_hold ? statusBadgeHTML(m.inj_status || "", true) : (m.inj_status ? statusBadgeHTML(m.inj_status, false) : ""),
        m.source === "betlab" ? '<span class="badge" style="font-size:10.5px">Bet Lab Market</span>' : ""
      ].filter(Boolean).join(" ");

      const chartLogs = splitLogs.slice(0, windowSize);
      const chartControls = `<div class="sl-chart-ctl">
        <div class="sl-seg" role="group" aria-label="Game window">
          <button type="button" class="sl-seg-btn ${windowSize === 5 ? "on" : ""}" data-sl-win="5">L5</button>
          <button type="button" class="sl-seg-btn ${windowSize === 10 ? "on" : ""}" data-sl-win="10">L10</button>
        </div>
        <div class="sl-seg" role="group" aria-label="Location split">
          <button type="button" class="sl-seg-btn ${split === "all" ? "on" : ""}" data-sl-split="all">All</button>
          <button type="button" class="sl-seg-btn ${split === "home" ? "on" : ""}" data-sl-split="home">Home</button>
          <button type="button" class="sl-seg-btn ${split === "away" ? "on" : ""}" data-sl-split="away">Road</button>
        </div>
      </div>`;

      const propsSec = root.querySelector("#profile-props-body");
      if (propsSec) {
        propsSec.innerHTML = `
          ${pillsHTML}
          ${metaBadges ? `<div class="sl-meta-row">${metaBadges}</div>` : ""}
          <div class="profile-kpis">${kpiItems.map(x => `<div class="kpi"><div class="l">${E(x[0])}</div><div class="v" style="font-size:14px">${E(x[1])}</div></div>`).join("")}</div>
          <div id="profile-trend">
            <div class="sl-chart-hd">
              <span style="font-weight:800;font-size:13px">${E(m.market)} · Line ${num(ln) ? E(ln) : "—"} (${split === "all" ? "All" : split === "home" ? "Home" : "Road"} L${windowSize})</span>
              ${chartControls}
            </div>
            ${renderChartHTML(chartLogs, m.market, ln, marketsMap, teamLinkFn)}
          </div>
        `;
      }

      const h2hSec = root.querySelector("#profile-h2h-body");
      if (h2hSec && opp) {
        h2hSec.innerHTML = renderH2HTableHTML(h2hLogs || [], m.market, ln, marketsMap, oppName || opp, teamLinkFn);
      }

      // Wire pill & toggle clicks
      root.querySelectorAll("[data-sl-mkt]").forEach(btn => {
        btn.onclick = () => { activeMarket = btn.dataset.slMkt; paint(); };
      });
      root.querySelectorAll("[data-sl-win]").forEach(btn => {
        btn.onclick = () => { windowSize = Number(btn.dataset.slWin) || 10; paint(); };
      });
      root.querySelectorAll("[data-sl-split]").forEach(btn => {
        btn.onclick = () => { split = btn.dataset.slSplit || "all"; paint(); };
      });
      if (typeof onWire === "function") onWire(root);
    }

    paint();
  }

  window.SLPlayerPopup = {
    NBA_MARKETS,
    MARKET_ORDER,
    statusBadgeHTML,
    computeStat,
    shortMarket,
    hitStats,
    mergeMarkets,
    renderChartHTML,
    renderH2HTableHTML,
    mountInteractiveProps,
  };
})();
