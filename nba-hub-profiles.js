/* NBA Hub profiles. Uses shared SLPlayerPopup + lazy-loaded Bet Lab market feed; no app routing. */
(function () {
  "use strict";
  const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num = v => v != null && v !== "" && Number.isFinite(Number(v));
  const val = v => num(v) ? Number(v).toFixed(1) : "—";
  const publicNote = note => String(note || "")
    .replace(/,\s*[^,]*(?:\s+of\s+[^,]+)?\s+reports?\.?$/i, ".")
    .replace(/,\s*Anthony Slater and Shams Charania reported[^.]*\.?$/i, ".")
    .replace(/,\s*NBA (?:reporter|writer)\.?$/i, ".")
    .replace(/\b(?:ClutchPoints|AllPHLY|Forbes\.com|Forbes|Shams Charania|NBA reporter|NBA writer)\b/gi, "")
    .replace(/\s{2,}/g, " ").trim();
  const dateET = t => t ? new Date(t).toLocaleString("en-US", {timeZone:"America/New_York",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}) + " ET" : "";
  const stats = [["MIN","minutes"],["PTS","points"],["REB","totalRebounds"],["AST","assists"],["STL","steals"],["BLK","blocks"]];
  let D, ov, md, people = new Map(), byName = new Map(), matcher, targets, logsPromise, litePropsPromise;
  let request = 0, stack = [], lastFocus, bodyOverflow, inertState = [];
  const shots = new Map();
  const playerLink = p => `<button type="button" class="profile-link" data-player-aid="${E(p.id)}">${E(p.name)}</button>`;
  const teamLink = (t, label) => D && D.teams && D.teams[t] ? `<button type="button" class="profile-link" data-team="${E(t)}">${E(label || t)}</button>` : E(label || t);
  const section = (id, title, html) => html ? `<section class="profile-section" id="profile-${id}"><h3>${E(title)}</h3>${html}</section>` : "";
  const table = (head, rows) => rows.length ? `<div class="tw"><table><thead><tr>${head.map(h=>`<th>${E(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>` : "";
  const cell = s => `<td>${s}</td>`;
  const kpis = entries => `<div class="profile-kpis">${entries.filter(x=>x[1]!=null && x[1]!=="").map(x=>`<div class="kpi"><div class="l">${E(x[0])}</div><div class="v">${E(x[1])}</div></div>`).join("")}</div>`;
  const seasonStart = () => `${String(D.season || "").slice(0,4)}-10-01`;
  function statusPill(status, onHold) {
    if (window.SLPlayerPopup && typeof window.SLPlayerPopup.statusBadgeHTML === "function") {
      return window.SLPlayerPopup.statusBadgeHTML(status, onHold);
    }
    if (!status && !onHold) return "";
    const out = [];
    if (status) out.push(`<span class="inj-pill">${E(status)}</span>`);
    if (onHold) out.push(`<span class="inj-pill inj-hold">On hold</span>`);
    return out.join(" ");
  }
  function seasonLogs(logs, team) {
    return logs.filter(g => g.d >= seasonStart() && (!team || g.t === team));
  }
  function average(logs, key) {
    const values = logs.map(g=>g.s && g.s[key]).filter(num).map(Number);
    return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
  }
  function add(p) {
    if (!p || !p.name) return;
    const existing = byName.get(p.name);
    const id = String(p.id || (existing && existing.id) || "name:" + p.name);
    const prev = people.get(id) || {};
    const item = Object.assign({}, prev, p, {id});
    if (prev.source === "official" && p.source !== "official" && prev.status) {
      item.status = prev.status;
      item.source = prev.source;
    }
    people.set(id, item); byName.set(item.name, item);
  }
  async function init(data) {
    D=data; ov=document.getElementById("nba-modal-ov"); md=document.getElementById("nba-modal");
    people=new Map(); byName=new Map();
    try {
      const response=await fetch("data/player_index.json?v="+Math.floor(Date.now()/6e5));
      if(response.ok){
        const index=await response.json();
        (index.p||[]).filter(p=>p[0]==="nba"&&D.teams[p[3]]).forEach(p=>add({id:p[1],name:p[2],team:p[3],pos:p[4],...(p[6]?{status:p[6]}:{})}));
      }
    } catch (_) { /* The hub's own identities remain usable offline. */ }
    (D.units||[]).forEach(u=>[...(u.first?.players||[]),...(u.second?.players||[])].forEach(p=>add({...p, role:(u.first?.players||[]).includes(p)?"Projected starter":"Second unit"})));
    (D.props||[]).forEach(p=>add({id:p.aid,name:p.player,team:p.team,pos:p.pos_slot||p.pos}));
    (D.units||[]).forEach(u=>(u.out||[]).forEach(p=>add({...p,team:u.team})));
    (D.injuries||[]).forEach(add);
    (D.cascade||[]).forEach(c=>{
      (c.gets||[]).forEach(p=>add({name:p.player,team:c.team,pos:p.pos,cascade:p}));
      (c.out||[]).forEach(name=>{if(!byName.has(name))add({name,team:c.team,status:"Out"});});
    });
    Object.values(D.emp_cascades||{}).flat().forEach(p=>{if(!byName.has(p.player))add({id:p.aid,name:p.player});});
    targets=new Map();
    byName.forEach(p=>targets.set(p.name,{player:p.id}));
    Object.entries(D.teams||{}).forEach(([t,p])=>{targets.set(t,{team:t}); if(p.name){
      targets.set(p.name,{team:t});
      const nickname=p.name.replace(/^(?:Atlanta|Boston|Brooklyn|Charlotte|Chicago|Cleveland|Dallas|Denver|Detroit|Golden State|Houston|Indiana|Los Angeles|LA|Memphis|Miami|Milwaukee|Minnesota|New Orleans|New York|Oklahoma City|Orlando|Philadelphia|Phoenix|Portland|Sacramento|San Antonio|Toronto|Utah|Washington) /, "");
      if(nickname!==p.name)targets.set(nickname,{team:t});
    }});
    const escapeRE = s => s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    matcher = new RegExp("(?<![\\w])("+[...targets.keys()].sort((a,b)=>b.length-a.length).map(escapeRE).join("|")+")(?![\\w])","g");
    ov.addEventListener("click",e=>{if(e.target===ov)close();});
    document.addEventListener("keydown",e=>{
      if(!ov.classList.contains("open"))return;
      if(e.key==="Escape"){e.preventDefault();close();}
      if(e.key==="Tab"){
        const items=[...md.querySelectorAll('button:not([disabled]),a[href],select,input,[tabindex="0"]')];
        const first=items[0],last=items[items.length-1];
        if(!first){e.preventDefault();md.focus();}
        else if(e.shiftKey&&(document.activeElement===first||document.activeElement===md)){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
      }
    });
    document.addEventListener("keydown",e=>{
      if((e.key==="Enter"||e.key===" ")&&e.target.matches("a[data-player-aid]:not([href])")){e.preventDefault();e.target.click();}
    });
  }
  function wire(root) {
    if(!root || !matcher)return;
    root.querySelectorAll("[data-player-aid]").forEach(a=>{if(a.tagName==="A"&&!a.hasAttribute("href")){a.tabIndex=0;a.setAttribute("role","button");}});
    root.querySelectorAll("img").forEach(img=>{
      if(img.closest("button,a,[data-team]"))return;
      const found=Object.entries(D.teams||{}).find(([,t])=>t.logo && img.getAttribute("src")===t.logo);
      if(found){const b=document.createElement("button");b.type="button";b.className="team-link";b.dataset.team=found[0];b.setAttribute("aria-label","Open "+found[1].name+" profile");img.replaceWith(b);b.append(img);}
    });
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{
      acceptNode:n=>n.parentElement.closest("button,a,select,option,script,style,textarea,th,.kpi .l,[data-player-aid],[data-team],h2,.inj-pill,.sl-pill,.sl-seg-btn")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT
    });
    const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
    nodes.forEach(n=>{
      matcher.lastIndex=0; const text=n.textContent; let match, pos=0; const frag=document.createDocumentFragment();
      while((match=matcher.exec(text))){
        frag.append(document.createTextNode(text.slice(pos,match.index)));
        const target=targets.get(match[0]),b=document.createElement("button");b.type="button";b.className="profile-link";b.textContent=match[0];
        if(target.player)b.dataset.playerAid=target.player;else b.dataset.team=target.team;
        frag.append(b);pos=matcher.lastIndex;
      }
      if(pos){frag.append(document.createTextNode(text.slice(pos)));n.replaceWith(frag);}
    });
  }
  function loadLogs() {
    if(!logsPromise){
      const read=path=>{
        if(!["data/logs_nba.json","data/plogs_nba.json"].includes(path))throw Error("Unexpected stats path");
        return fetch(path+"?v="+Math.floor(Date.now()/6e5)).then(r=>{if(!r.ok)throw Error("logs");return r.json();});
      };
      logsPromise=read("data/logs_nba.json").catch(()=>read("data/plogs_nba.json")).catch(()=>{logsPromise=null;return null;});
    }
    return logsPromise;
  }
  function loadLiteProps() {
    if(!litePropsPromise){
      litePropsPromise=fetch("data/props_nba_lite.json?v="+Math.floor(Date.now()/6e5))
        .then(r=>{if(!r.ok)throw Error("lite");return r.json();})
        .then(j=>Array.isArray(j)?j:(j.rows||[]))
        .catch(()=>{litePropsPromise=null;return [];});
    }
    return litePropsPromise;
  }
  function loadShots(id) {
    if(!/^\d+$/.test(id))return Promise.resolve(null);
    if(!shots.has(id))shots.set(id,fetch("data/shots_nba/"+encodeURIComponent(id)+".json?v="+Math.floor(Date.now()/6e5)).then(r=>r.ok?r.json():null).catch(()=>null));
    return shots.get(id);
  }
  function shell(title, content, extraActions) {
    md.innerHTML=`<div class="profile-actions">
      <div class="profile-actions-l"><button type="button" class="sl-act-btn" data-profile-back ${stack.length>1?"":"hidden"}>← Back</button></div>
      <div class="profile-actions-r">${extraActions||""}<button type="button" class="sl-act-btn sl-close-btn" data-profile-close aria-label="Close profile">✕ Close</button></div>
    </div>${content}`;
    ov.setAttribute("aria-label",title);ov.removeAttribute("aria-labelledby");
    md.querySelector("[data-profile-close]").onclick=close;
    md.querySelector("[data-profile-back]").onclick=()=>{stack.pop();show(stack[stack.length-1]);};
    wire(md);
  }
  function open(item) {
    if(!ov.classList.contains("open")){
      lastFocus=document.activeElement;bodyOverflow=document.body.style.overflow;
      document.body.style.overflow="hidden";
      document.body.classList.add("sl-modal-open");
      inertState=[...document.body.children].filter(el=>el!==ov).map(el=>[el,el.inert]);inertState.forEach(([el])=>el.inert=true);
      stack=[];ov.classList.add("open");
    }
    stack.push(item);show(item);
  }
  function close() {
    request++;ov.classList.remove("open");document.body.style.overflow=bodyOverflow;
    document.body.classList.remove("sl-modal-open");
    inertState.forEach(([el,state])=>el.inert=state);stack=[];
    if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
  }
  async function show(item) {
    const renderVersion=++request;
    shell("NBA profile",'<h2 id="nba-profile-title">Loading profile…</h2><p class="mut" role="status">Loading available stats…</p>');
    md.scrollTop=0;md.querySelector("[data-profile-close]").focus({preventScroll:true});
    const [logs,shot,liteRows]=await Promise.all([
      loadLogs(),
      item.type==="player"?loadShots(item.id):Promise.resolve(null),
      item.type==="player"?loadLiteProps():Promise.resolve([])
    ]);
    if(renderVersion!==request)return;
    if(item.type==="team")renderTeam(item.id,logs);else renderPlayer(item.id,item.market,logs,shot,liteRows||[]);
    md.querySelector("[data-profile-close]").focus({preventScroll:true});
  }
  function matchup(team) {
    const g=(D.slate||[]).find(g=>g.home===team||g.away===team);
    if(!g)return "";
    const home=g.home===team,opp=home?g.away:g.home;
    return section("matchup","Upcoming matchup",`<div class="profile-note">${teamLink(team)} ${home?"vs":"@"} ${teamLink(opp,D.teams[opp]?.name||opp)} · ${E(dateET(g.time))}${num(g.proj_pace)?`<br>Projected pace: ${E(g.proj_pace)}`:""}${num(home?g.itt_home:g.itt_away)?` · Implied team total: ${E(home?g.itt_home:g.itt_away)}`:""}</div>`);
  }
  function injuryCards(list) {
    return list.map(p=>{
      const srcLbl=p.source==="official"?`Official NBA Report${p.official_edition?" ("+E(p.official_edition.replace("_",":"))+")":""}`:"Secondary feed";
      const noteTxt=publicNote(p.note||p.reason||"");
      return `<div class="profile-note">${byName.has(p.name)?playerLink(byName.get(p.name)):E(p.name)} ${statusPill(p.status,false)}${p.reason&&p.reason!==noteTxt?`<div class="mut" style="margin-top:3px">${E(p.reason)}</div>`:""}${noteTxt?`<div style="margin-top:3px">${E(noteTxt)}</div>`:""}<div class="mut" style="margin-top:3px;font-size:11px">${srcLbl}${p.date?" · Updated "+E(dateET(p.date)):""}</div></div>`;
    }).join("");
  }
  function propRowsFallback(props) {
    return table(["Market","Line","Projection","Median","L10","Price"],props.map(p=>`<tr>${cell(E(p.market))}${cell(E(p.line))}${cell(val(p.proj))}${cell(val(p.median))}${cell(num(p.l10_pct)?E(p.l10_pct)+"%":"—")}${cell(p.ov_odds!=null?E((p.ov_odds>0?"+":"")+p.ov_odds)+" · "+E(/^Book [A-Z]$/.test(p.book)?p.book:""):"—")}</tr>`));
  }
  function renderPlayer(id,market,allLogs,shot,liteRows) {
    const p=people.get(String(id));
    if(!p){shell("Player unavailable",'<h2 id="nba-profile-title">Profile unavailable</h2><p class="mut">This player is not in the current hub feed.</p>');return;}
    const logs=(allLogs?.[id]||[]).slice().sort((a,b)=>b.d.localeCompare(a.d));
    const season=seasonLogs(logs,p.team),recent=logs.slice(0,15);
    const injuries=(D.injuries||[]).filter(x=>String(x.id)===id||x.name===p.name);
    const primaryInj=injuries[0]||null;
    const hubProps=(D.props||[]).filter(x=>String(x.aid)===id);
    const SL=window.SLPlayerPopup;
    const mergedMarkets=SL?SL.mergeMarkets(hubProps,liteRows,id,p.name):hubProps;
    const g=(D.slate||[]).find(g=>g.home===p.team||g.away===p.team);
    const opp=g?(g.home===p.team?g.away:g.home):null;
    const oppName=opp?(D.teams[opp]?.name||opp):null;
    const h2h=opp?logs.filter(x=>x.o===opp):[];
    const isHeld=mergedMarkets.some(m=>m.on_hold);
    const hdrStatus=primaryInj?primaryInj.status:(p.status||"");

    const statSummary=rows=>kpis([["Games",rows.length],...stats.map(([label,key])=>[label,val(average(rows,key))])]);
    const logTable=table(["Date","Matchup",...stats.map(x=>x[0])],recent.map(g=>`<tr>${cell(E(g.d))}${cell(E(g.at)+" "+teamLink(g.o))}${stats.map(([,key])=>cell(num(g.s?.[key])?E(g.s[key]):"—")).join("")}</tr>`));
    const shotSeason=shot?.seasons?.[D.season]?D.season:Object.keys(shot?.seasons||{}).sort().reverse()[0];
    const zones=shot?.seasons?.[shotSeason]?.zones||[];
    const shotTable=table(["Zone","FGM / FGA","FG%"],zones.filter(z=>z.fga>0&&num(z.fgm)).map(z=>`<tr>${cell(E(z.k))}${cell(E(z.fgm)+" / "+E(z.fga))}${cell((100*z.fgm/z.fga).toFixed(1)+"%")}</tr>`));

    const quickLinks = (g || mergedMarkets.length) ? `<div class="sl-quick-links">
      ${g?`<button type="button" class="sl-link-pill" data-profile-jump-game="${E(g.id)}">🎯 ${E(g.away)} @ ${E(g.home)} Props</button>`:""}
      <a class="sl-link-pill" href="nba-game-script.html${g?"#game="+encodeURIComponent(g.id):""}">📋 NBA Game Script ↗</a>
      <a class="sl-link-pill" href="index.html#sport=nba">⚡ Bet Lab NBA ↗</a>
    </div>` : "";

    const navTabs = `<nav class="profile-tabs" aria-label="Player profile sections">
      ${mergedMarkets.length?'<a href="#profile-props">Props &amp; Charts</a>':""}
      ${season.length?'<a href="#profile-season">Season</a>':""}
      ${opp?'<a href="#profile-h2h">H2H vs '+E(opp)+'</a>':""}
      ${g?'<a href="#profile-matchup">Matchup</a>':""}
      ${recent.length?'<a href="#profile-logs">Game Logs</a>':""}
      ${zones.length?'<a href="#profile-shots">Shot Zones</a>':""}
    </nav>`;

    const propsSection = mergedMarkets.length
      ? (SL
          ? section("props", `Available props (${mergedMarkets.length} market${mergedMarkets.length===1?"":"s"})`, '<div id="profile-props-body"></div>')
          : section("props", "Available props", propRowsFallback(hubProps)))
      : "";

    const h2hSection = opp
      ? (SL && mergedMarkets.length
          ? section("h2h", "Exact head-to-head vs " + opp, '<div id="profile-h2h-body"></div>')
          : section("h2h", "Recorded games vs " + opp, h2h.length ? statSummary(h2h) + `<p class="mut">${h2h.length} available games across recorded seasons · ${E(h2h[h2h.length-1].d)} – ${E(h2h[0].d)}</p>` : ""))
      : "";

    const copyBtn = /^\d+$/.test(id) ? `<button type="button" class="sl-act-btn" data-profile-copy-link="${E(id)}" title="Copy shareable player link">🔗 Share</button>` : "";

    shell(p.name+" · Player profile",`<header class="profile-header">${/^\d+$/.test(id)?`<img src="https://a.espncdn.com/i/headshots/nba/players/full/${E(id)}.png" alt="" onerror="this.hidden=true">`:""}<div><h2 id="nba-profile-title">${E(p.name)}</h2><div class="mut" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:3px"><span>${teamLink(p.team,D.teams[p.team]?.name||p.team)}${p.pos?" · "+E(p.pos):""}${p.role?" · "+E(p.role):""}</span>${statusPill(hdrStatus,isHeld)}</div></div></header>
      ${quickLinks}
      ${navTabs}
      ${!allLogs?'<p class="mut" role="status">Game stats are temporarily unavailable. Close and reopen to retry.</p>':""}
      ${propsSection}
      ${section("injuries","Status & updates",injuryCards(injuries))}
      ${matchup(p.team)}
      ${h2hSection}
      ${section("season",D.season+" · Current-team season averages",season.length?statSummary(season):"")}
      ${p.cascade?section("opportunity","Injury-adjusted opportunity",table(["","MIN","PTS","REB","AST"],[ ["Baseline",p.cascade.base],["Projection",p.cascade.est] ].filter(([,v])=>v).map(([label,v])=>`<tr>${cell(label)}${["min","pts","reb","ast"].map(k=>cell(val(v[k]))).join("")}</tr>`))):""}
      ${section("logs","Recent games · recorded seasons",logTable)}
      ${section("shots","Shot zones · "+shotSeason,shotTable)}
      ${!season.length&&!recent.length&&!mergedMarkets.length&&!injuries.length?'<p class="mut">No recorded game stats or props are available for this player yet.</p>':""}`, copyBtn);

    if (SL && mergedMarkets.length) {
      SL.mountInteractiveProps({
        root: md,
        markets: mergedMarkets,
        seasonLogs: season,
        allLogs: logs,
        h2hLogs: h2h,
        opp,
        oppName,
        initialMarket: market,
        marketsMap: SL.NBA_MARKETS,
        teamLinkFn: teamLink,
        onWire: wire
      });
    }

    md.querySelectorAll('.profile-tabs a').forEach(a=>a.onclick=e=>{
      e.preventDefault();
      const target=md.querySelector(a.getAttribute("href"));
      if(target)md.scrollTo({top:md.scrollTop+target.getBoundingClientRect().top-md.getBoundingClientRect().top-60,behavior:"smooth"});
    });
    const jg=md.querySelector("[data-profile-jump-game]");
    if(jg)jg.onclick=()=>{
      const gid=jg.dataset.profileJumpGame;
      close();
      if(window.NBAHubJumpToGame)window.NBAHubJumpToGame(gid);
    };
    const cp=md.querySelector("[data-profile-copy-link]");
    if(cp)cp.onclick=()=>{
      const shareUrl=location.origin+location.pathname+"#player="+encodeURIComponent(cp.dataset.profileCopyLink);
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(shareUrl).then(()=>{cp.textContent="✓ Copied";setTimeout(()=>{cp.textContent="🔗 Share";},1600);}).catch(()=>{});
      }
    };
  }
  function renderTeam(team,allLogs) {
    const t=D.teams[team];if(!t)return;
    const roster=[...people.values()].filter(p=>p.team===team).sort((a,b)=>(a.role==="Projected starter"?-1:1)-(b.role==="Projected starter"?-1:1)||a.name.localeCompare(b.name));
    const injuries=(D.injuries||[]).filter(p=>p.team===team);
    const season=section("season",D.season+" · Season",kpis([["Record",t.record_26],["Offensive rating",t.ortg],["Defensive rating",t.drtg],["Net rating",t.net],["Pace",t.pace],["Points / game",t.ppg],["Allowed / game",t.oppg],["Projected W-L",t.proj_wl]]));
    const rosterHTML=table(["Player","Role / status","GP",...stats.map(x=>x[0])],roster.map(p=>{
      const logs=seasonLogs(allLogs?.[p.id]||[],team);
      const rolePart=p.role?E(p.role):"";
      const stPart=p.status?statusPill(p.status,false):"";
      return `<tr>${cell(playerLink(p)+` <span class="mut">${E(p.pos||"")}</span>`)}${cell([rolePart,stPart].filter(Boolean).join(" "))}${cell(logs.length||"—")}${stats.map(([,key])=>cell(logs.length?val(average(logs,key)):"—")).join("")}</tr>`;
    }));
    const results=table(["Date","Opponent","Result","Pace"],(t.l5_form||[]).map(g=>`<tr>${cell(E(g.d.replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3")))}${cell(E(g.opp))}${cell(E(g.res))}${cell(val(g.pace))}</tr>`));
    const unit=(D.units||[]).find(u=>u.team===team);
    const depth=unit?section("rotation","Projected rotation",[ ["Starting five",unit.first?.players],["Second unit",unit.second?.players] ].filter(([,ps])=>ps?.length).map(([label,ps])=>`<div class="profile-note"><b>${label}</b><br>${ps.map(p=>playerLink(people.get(String(p.id)))+" "+E(p.slot||p.pos||"")).join(" · ")}</div>`).join("")):"";
    shell(t.name+" · Team profile",`<header class="profile-header">${t.logo?`<img src="${E(t.logo)}" alt="">`:""}<div><h2 id="nba-profile-title">${E(t.name)}</h2><div class="mut">${E(team)} · ${E(t.conf)} · ${E(t.div)}</div></div></header>
      <nav class="profile-tabs" aria-label="Team profile sections"><a href="#profile-season">Season</a>${roster.length?'<a href="#profile-roster">Roster</a>':""}${depth?'<a href="#profile-rotation">Rotation</a>':""}${injuries.length?'<a href="#profile-injuries">Injuries ('+injuries.length+')</a>':""}${results?'<a href="#profile-results">Results</a>':""}</nav>
      ${season}${matchup(team)}${depth}
      ${section("roster",D.season+" · Hub roster & current-team season averages",rosterHTML)}
      ${!allLogs?'<p class="mut" role="status">Roster game stats are temporarily unavailable. Close and reopen to retry.</p>':""}
      ${section("injuries","Injuries & updates ("+injuries.length+")",injuryCards(injuries))}${section("results","Recent results",results)}`);
    md.querySelectorAll('.profile-tabs a').forEach(a=>a.onclick=e=>{e.preventDefault();const target=md.querySelector(a.getAttribute("href"));if(target)md.scrollTo({top:md.scrollTop+target.getBoundingClientRect().top-md.getBoundingClientRect().top-60,behavior:"smooth"});});
  }
  window.NBAHubProfiles={init,wire,openPlayer:(id,market)=>open({type:"player",id:String(id),market}),openTeam:id=>{if(D.teams[id])open({type:"team",id});},close};
})();
