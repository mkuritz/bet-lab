/* Soccer SGPs & Blowouts: day filter (PPCA-138). Display only. Sorts the EXISTING cards into day buckets; card content, layout, models and data files are untouched.
   Upcoming days: Today, Tomorrow and each later day that has cards. Past: settled matches from data/soccer_sgp_history.json with their graded legs and final score.
   Same pill component and Upcoming vs Past rule as the Soccer Hub / Matchup Board (two-boards.js). */
(function (root) {
  if (!root.TB) return;
  var ST = { sgp: { day: null }, lop: { day: null } }, CALC = false, ET = 'America/New_York';
  var day = function (t) { return root.TB.etDay(t); };
  function rows(kind) {   // the same rows the section already shows (upcoming, or today and not final)
    var A = (kind === 'lop' ? ((root.LOP || {}).rows || []).filter(function (r) { return (!LG || r.lg == LG) && r.tier != '-'; }) : ((root.SGP || {}).cards || []).filter(function (c) { return !LG || c.lg == LG; }));
    return A.filter(function (r) { return keepT(r.time, r); });
  }
  function histGames(kind) { var H = root.SGPH; return ((H && H.games) || []).filter(function (g) { return g && g.status === 'final' && g.final && (kind === 'lop' ? g.blowout : g.sgp); }); }
  function buckets(kind) { var m = {}; rows(kind).forEach(function (r) { var d = day(r.time); m[d] = (m[d] || 0) + 1; }); return m; }
  function pick(kind) {   // default: today, or the next day with cards
    var m = buckets(kind), ds = Object.keys(m).sort(), t = day(Date.now()), s = ST[kind];
    if (s.day === 'past' && histGames(kind).length) return 'past';
    if (s.day && m[s.day]) return s.day;
    return m[t] ? t : (ds[0] || (histGames(kind).length ? 'past' : null));
  }
  /* sdKeep: used by the existing card filters. True for the picked day (or while counting). */
  function keep(kind, t) { if (CALC) return true; var d = ST[kind].cur; return d == null ? true : d !== 'past' && day(t) === d; }
  function bar(kind, m, cur) {
    var T = root.TB, t = day(Date.now()), ds = Object.keys(m).sort(), n = histGames(kind).length;
    var p = ds.map(function (d) { return '<button type="button" class="tb-p' + (cur === d ? ' on' : '') + '" aria-pressed="' + (cur === d) + '" data-sd="' + kind + '|' + d + '">' + T.esc(T.dayLabel(d, t)) + ' <small style="color:#9aa4c7">' + m[d] + '</small></button>'; }).join('');
    var past = n ? '<span class="tb-sep" aria-hidden="true"></span><button type="button" class="tb-p' + (cur === 'past' ? ' on' : '') + '" aria-pressed="' + (cur === 'past') + '" data-sd="' + kind + '|past">Past <small style="color:#9aa4c7">' + n + '</small></button>' : '';
    return '<div class="tb-bar tb-days" role="group" aria-label="Day" style="margin:8px 0">' + p + past + '</div>';
  }
  function pastHTML(kind) {
    if (!root.SoccerHist) return '';
    var H = Object.assign({}, root.SGPH, { games: ((root.SGPH || {}).games || []).filter(function (g) { return kind === 'lop' ? g.blowout : g.sgp; }) });
    var h = root.SoccerHist.html(H, {});
    h = h.replace('<details class="card sh-wrap" id="sgp-history">', '<details class="card sh-wrap" id="sgp-history-' + kind + '" open>').replace('<details class="sh-day"', '<details class="sh-day" open');
    return '<div class="mut sm" style="margin:2px 0 6px">Past: finished matches that had a card, with the final score and graded legs (hit / missed). Pick a date inside.</div>' + h;
  }
  function wrap(kind, orig) {
    return function () {
      var T = root.TB; T.injectCss(); CALC = true; var m = buckets(kind); CALC = false; var cur = pick(kind), s = ST[kind]; s.cur = cur; s.last = cur;
      try {
        if (!Object.keys(m).length && !histGames(kind).length) return orig.apply(this, arguments);
        var h = '', title = kind === 'lop' ? 'Lopsided matchups' : 'Blowout SGPs';
        if (cur !== 'past' && cur) h = orig.apply(this, arguments);
        if (cur === 'past' || !h) h = '<div class="card" style="grid-column:1/-1"><h3>' + (kind === 'lop' ? '📐 Lopsided matchups' : '⚽ Blowout SGPs · lopsided matches') + '</h3><div class="sub"></div>' + (cur === 'past' ? pastHTML(kind) : '<div class="mut">No cards for this day.</div>') + '</div>';
        else {   // keep the existing card; add the day pills under its intro line
          var i = h.indexOf('</div>', h.indexOf('class="sub"')); if (i > 0) h = h.slice(0, i + 6) + '@@BAR@@' + h.slice(i + 6);
        }
        var b = bar(kind, m, cur);
        h = h.indexOf('@@BAR@@') >= 0 ? h.replace('@@BAR@@', b) : h.replace('<div class="sub"></div>', '<div class="sub"></div>' + b);
        if (cur === 'past' && h.indexOf('<div class="sub"></div>') >= 0) h = h;
        return '<div data-sd-sect="' + kind + '" style="grid-column:1/-1">' + h + '</div>';
      } finally { s.cur = null; }
    };
  }
  root.SoccerDays = { keep: keep, past: function (kind) { return ST[kind].last === 'past'; }, state: ST, buckets: buckets, pick: pick, histGames: histGames };
  root.addEventListener('DOMContentLoaded', function () {});
  var o1 = root.lopCard, o2 = root.sgpCards; if (typeof o1 === 'function') root.lopCard = wrap('lop', o1); if (typeof o2 === 'function') root.sgpCards = wrap('sgp', o2);
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-sd]'); if (!b) return; e.preventDefault(); e.stopPropagation();
    var a = b.dataset.sd.split('|'), kind = a[0], el = document.querySelector('[data-sd-sect="' + kind + '"]'); if (!el) return;
    ST[kind].day = a[1]; var l0 = LG, h = '';
    try { if (kind === 'lop') LG = ''; h = (kind === 'lop' ? root.lopCard : root.sgpCards)(); } finally { LG = l0; }
    var t = document.createElement('div'); t.innerHTML = h; var n = t.firstElementChild; if (n) el.replaceWith(n);
    var again = document.querySelector('[data-sd-sect="' + kind + '"] [data-sd="' + kind + '|' + a[1] + '"]'); if (again) again.focus({ preventScroll: true });
  }, true);
})(window);
