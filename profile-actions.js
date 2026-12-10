/* Bet Lab player-card actions (additive). Fixes the header buttons of the player card (Add to slip, Watchlist star, Track):
   - the slip and watchlist now show up inside the profile pop-up that opens over the other Bet Lab pages (it was hidden there);
   - the + / ★ / Track buttons show their new state right away, and say so (they used to change nothing on screen);
   - the star also saves the player to the shared watchlist (the one every lab shows), and is available when no line is posted today;
   - Track can no longer log the same prop twice by double-tapping;
   - links from the other labs ("?sport=..&addleg=aid|market") add the leg and open the slip. They used to be dropped silently.
   Uses only Bet Lab's own data. No odds or lines are created here. */
(function () {
  "use strict";
  if (window.__blpa) return; window.__blpa = 1;
  var EMBED = /[?&]plembed=1/.test(location.search);
  function T(m) { try { if (window.SLTray) SLTray.toast(m); } catch (e) {} }
  function Q(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* 1. The profile pop-up on the other Bet Lab pages is an embedded copy of this page that hides everything but the drawer.
        Let the slip button and slip panel through, so adding a leg there is visible. */
  if (EMBED) {
    var es = document.createElement("style");
    es.textContent = "body>#slip{display:block!important}body>#slipbtn{display:inline-block!important;bottom:calc(12px + env(safe-area-inset-bottom))}";
    document.head.appendChild(es);
  }

  /* 2. State refresh for the drawer buttons */
  function wl() { try { return JSON.parse(localStorage.getItem("betlab:v1:watchlist") || "[]"); } catch (e) { return []; } }
  function inSlip(s, k) { try { return typeof SLIP !== "undefined" && SLIP.some(function (l) { return l.s == s && l.k == k; }); } catch (e) { return false; } }
  function playerWatched(sp, aid) { try { return !!(window.SLTray && SLTray.isWatched({ sport: sp, aid: aid })); } catch (e) { return false; } }
  function drawerId() { var d = document.getElementById("drawer"), po = d && d.getAttribute("data-pl-open"); if (po) { var a = po.split(":"); return { sp: a[0], aid: a[1] }; } var b = d && Q("h2 .add", d); if (b) return { sp: b.dataset.s, aid: String(b.dataset.k).split("|")[0] }; return null; }
  function sync() {
    var d = document.getElementById("drawer"); if (!d) return;
    d.querySelectorAll("button.add[data-s][data-k]").forEach(function (b) {
      var on = inSlip(b.dataset.s, b.dataset.k); b.classList.toggle("in", on); b.textContent = on ? "✓" : "+"; b.setAttribute("aria-pressed", on); b.title = on ? "In your slip. Tap to remove" : "Add to slip";
    });
    d.querySelectorAll(".bld-star[data-bld-watch]").forEach(function (b) {
      var p = b.dataset.bldWatch.split("|"), on = wl().some(function (x) { return x.s === p[0] && x.k === p.slice(1).join("|"); }); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    });
    d.querySelectorAll(".bld-star[data-pa-watch]").forEach(function (b) {
      var id = drawerId(), on = id && playerWatched(id.sp, id.aid); b.classList.toggle("on", !!on); b.textContent = on ? "★ Watching" : "☆ Watch"; b.setAttribute("aria-pressed", !!on);
    });
  }

  /* 3. A player-level Watch button for profiles that have no posted line today (they got no ★ at all) */
  function ensureWatch() {
    var d = document.getElementById("drawer"); if (!d || !d.classList.contains("open")) return;
    var h = Q("h2", d); if (!h || Q("[data-pa-watch]", d) || Q(".bld-star", h)) return;
    var id = drawerId(); if (!id || !id.sp || !id.aid) return;
    h.insertAdjacentHTML("beforeend", ' <button type="button" class="bld-star" data-pa-watch="1" title="Save this player to your watchlist" style="font-size:12px;padding:3px 9px">☆ Watch</button>');
    sync();
  }

  /* 4. Click wiring (window capture runs before the page's own handlers) */
  window.addEventListener("click", function (e) {
    var t = e.target;
    var trk = t.closest && t.closest("[data-bld-trk].done");
    if (trk) {                                                                    // already logged: do not log it again
      e.stopImmediatePropagation(); e.preventDefault(); T("Already in My Bets. Open the Tracker tab to see it"); return;
    }
    var pw = t.closest && t.closest("[data-pa-watch]");
    if (pw) {
      e.stopImmediatePropagation(); e.preventDefault(); var id = drawerId();
      if (id && window.SLTray) {
        var h = Q("#drawer h2"), nm = ((h && Q(".plk", h)) || h || { textContent: "" }).textContent.trim(), team = ((h && Q(".pos", h)) || { textContent: "" }).textContent.split("·").pop().trim();
        SLTray.watch({ sport: id.sp, aid: id.aid, name: nm, team: team, lab: "betlab" }); sync();
      }
      return;
    }
  }, true);
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t.closest) return;
    var add = t.closest(".add[data-s][data-k]"), st = t.closest(".bld-star[data-bld-watch]"), tr = t.closest("[data-bld-trk]");
    if (!add && !st && !tr) return;
    setTimeout(function () {                                                      // after the page's own handler has run
      sync();
      if (add) { var on = inSlip(add.dataset.s, add.dataset.k); T(on ? "✓ Added to slip" : "Removed from slip"); }
      if (st) {                                                                   // keep the shared watchlist in step with the prop star
        var p = st.dataset.bldWatch.split("|"), aid = p[1], sp = p[0], on2 = st.classList.contains("on") || wl().some(function (x) { return x.s === sp && x.k === p.slice(1).join("|"); }), pl = wl().some(function (x) { return x.s === sp && String(x.k).split("|")[0] === aid; });
        if (window.SLTray && pl !== playerWatched(sp, aid)) {
          var d = document.getElementById("drawer"), h = d && Q("h2", d), nm = ((h && Q(".plk", h)) || h || { textContent: "" }).textContent.trim(), team = ((h && Q(".pos", h)) || { textContent: "" }).textContent.split("·").pop().trim();
          SLTray.watch({ sport: sp, aid: aid, name: nm, team: team, lab: "betlab" });
        } else T(on2 ? "★ Saved to your watchlist" : "Removed from your watchlist");
        sync();
      }
      if (tr && tr.classList.contains("done")) T("✓ Logged in My Bets (Tracker tab)");
    }, 60);
  }, false);
  document.addEventListener("sl:watch", sync);

  /* 5. Links from the other labs: ?sport=nfl&addleg=<aid>|<market>[,..]  (kept while the page data finishes loading) */
  function ingest() {
    var q = new URLSearchParams(location.search), hq = new URLSearchParams((location.hash || "").replace(/^#/, "").includes("=") ? location.hash.replace(/^#/, "") : "");
    var raw = q.get("addleg") || q.get("addlegs") || hq.get("addleg") || hq.get("addlegs"); if (!raw) return;
    var sp = (q.get("sport") || hq.get("sport") || "nfl").toLowerCase(), items = decodeURIComponent(raw).split(",").map(function (s) { return s.trim(); }).filter(Boolean), tries = 0;
    (function go() {
      var ready = typeof DATA !== "undefined" && typeof toggleLeg === "function" && typeof SLIP !== "undefined";
      if (ready && !(DATA[sp] && DATA[sp].length) && typeof ensure === "function" && tries === 0) { try { ensure(sp); } catch (e) {} }
      if (!ready || !(DATA[sp] && DATA[sp].length)) { if (++tries < 80) return void setTimeout(go, 300); return T("This line is not posted on Bet Lab right now"); }
      var added = 0, miss = 0, first = null;
      items.forEach(function (it) {
        var p = it.split("|"), aid = (p[0] || "").trim(), mk = (p[1] || "").trim().toLowerCase();
        var r = DATA[sp].find(function (x) { return String(x.aid) === aid && String(x.market).toLowerCase() === mk; });
        if (!r) { miss++; return; } var k = r.aid + "|" + r.market; first = first || r;
        if (!inSlip(sp, k)) { toggleLeg(sp, k); added++; }
      });
      try { var u = new URL(location.href); ["addleg", "addlegs"].forEach(function (n) { u.searchParams.delete(n); }); history.replaceState(null, "", u.pathname + u.search + u.hash); } catch (e) {}
      if (added) { if (typeof renderSlip === "function") renderSlip(true); T("✓ " + added + " leg" + (added > 1 ? "s" : "") + " added to your slip"); }
      else if (miss && !first) T("That line is not posted on Bet Lab right now");
      else if (first) { if (typeof renderSlip === "function") renderSlip(true); T("Already in your slip"); }
    })();
  }
  if (!EMBED) { if (document.readyState === "complete") setTimeout(ingest, 300); else window.addEventListener("load", function () { setTimeout(ingest, 300); }); }

  var mo = new MutationObserver(function () { clearTimeout(window.__bpaT); window.__bpaT = setTimeout(function () { ensureWatch(); sync(); }, 80); });
  function arm() { var d = document.getElementById("drawer"); if (!d) return void setTimeout(arm, 300); mo.observe(d, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] }); ensureWatch(); sync(); }
  arm();
})();
