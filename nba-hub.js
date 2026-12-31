/* NBA Hub interactive engine:
   1. Today's NBA Slate, Win-Prob, Fair vs Book Lines, Pace/ITT, Rest/B2B & Blowout Risk Meter
   2. Spot vs. Fake-Out Prop Board (Confirmed Spots, Off-Market Snipes, Fake-Out Traps)
   3. Starting 5, Rotations, Minutes Projections & Active Injury Usage Cascades (With vs Without Teammate)
   4. 30-Team Positional DvP (PG, SG, SF, PF, C across Season / L10 / L5) & 5-Zone Court Shot-Zone Defense Matrix
   5. Hot Streaks, Volume-Due Positive Regression & Correlated Non-Cannibalizing SGP Builder
   5b. Low Hurdles — adjustable statistical alternate floors (display-only)
   6. Interactive Player Profile Modal (Game-log bar chart with Minutes Overlay, Avg/Median toggle, Shot Chart, With/Without Teammate splits & Similar Players vs Opponent)
*/
(function(){"use strict";
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const am=p=>p==null?"—":(p>0?"+"+p:""+p);
const sg=v=>v==null?"—":(v>0?"+"+v.toFixed(1):v.toFixed(1));
const fmtET=t=>t?new Date(t).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})+" ET":"—";
const rkCol=r=>{
  // r: 1 = Softest (Most Allowed -> Green for Over target), 30 = Toughest (Red)
  const x=Math.max(0,Math.min(1,(r-1)/29));
  return `hsl(${Math.round(135-135*x)} 62% 24%)`;
};

const LIVE_API=(window.SL_LIVE_API||(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?"https://sportslabs-api-preview.kuritzmike.workers.dev":"https://api.sportslabshq.com")).replace(/\/$/,"");
const NBA_ESPN_SB="https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";
const NBA_AB={GSW:"GS",SAS:"SA",NYK:"NY",NOP:"NO",UTA:"UTAH",WSH:"WAS",PHX:"PHX"};
const normAb=x=>NBA_AB[x]||x;
const etToday=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"});
const etDay=t=>t?new Date(t).toLocaleDateString("en-CA",{timeZone:"America/New_York"}):"";
const shiftDay=(ymd,delta)=>{const d=new Date(ymd+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10);};
const relDayLabel=(ymd,td)=>{const x=Math.round((new Date(ymd+"T12:00:00Z")-new Date(td+"T12:00:00Z"))/864e5);if(x===-1)return "Yesterday";if(x===0)return "Today";if(x===1)return "Tomorrow";return new Date(ymd+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",weekday:"short",month:"short",day:"numeric"});};
const injPill=(status,onHold)=>{if(window.SLPlayerPopup&&typeof window.SLPlayerPopup.statusBadgeHTML==="function")return window.SLPlayerPopup.statusBadgeHTML(status,onHold);const out=[];if(status)out.push('<span class="inj-pill">'+E(status)+'</span>');if(onHold)out.push('<span class="inj-pill inj-hold">On hold</span>');return out.join(" ");};
function dayPillsHTML(){
  const G=(D&&D.slate)||[];const td=etToday();const yest=shiftDay(td,-1),tom=shiftDay(td,1);
  const counts=new Map();G.forEach(g=>{const d=etDay(g.time);if(d)counts.set(d,(counts.get(d)||0)+1);});
  const ordered=[yest,td,tom,...[...counts.keys()].filter(d=>d!==yest&&d!==td&&d!==tom).sort()];
  const btns=ordered.map(d=>{const c=counts.get(d)||0;const on=F.day===d;return `<button type="button" class="day-pill ${on?"on":""}" data-day="${E(d)}">${E(relDayLabel(d,td))} <span class="dp-c">${c}</span></button>`;});
  btns.push(`<button type="button" class="day-pill ${F.day==="all"?"on":""}" data-day="all">All <span class="dp-c">${G.length}</span></button>`);
  const liveN=G.filter(g=>{const s=getGameLive(g);return s&&s.state==="in"}).length;
  if(liveN||F.day==="live")btns.push(`<button type="button" class="day-pill day-pill-live ${F.day==="live"?"on":""}" data-day="live"><i class="lv-dot" aria-hidden="true"></i>Live <span class="dp-c">${liveN}</span></button>`);
  return `<div class="day-pills" role="group" aria-label="Filter slate by day">${btns.join("")}</div>`;
}
const openScripts=new Set();
let D=null;
let LH=null;
let LIVE_SC={byId:{},byMatch:{},err:false,at:null,timer:null};
function parseNbaBoard(d){
  const byId={},byMatch={};
  for(const ev of (d&&d.events)||[]){
    const c=ev.competitions&&ev.competitions[0];if(!c)continue;
    const st=c.status&&c.status.type||{};
    const aw=(c.competitors||[]).find(t=>t.homeAway==="away");
    const hm=(c.competitors||[]).find(t=>t.homeAway==="home");
    if(!aw||!hm)continue;
    const row={id:String(ev.id),state:st.state||"pre",detail:st.shortDetail||st.detail||"",away:normAb(aw.team&&aw.team.abbreviation||""),home:normAb(hm.team&&hm.team.abbreviation||""),awayScore:aw.score!=null?+aw.score:null,homeScore:hm.score!=null?+hm.score:null,date:ev.date?new Date(ev.date).toLocaleDateString("en-CA",{timeZone:"America/New_York"}):""};
    byId[row.id]=row;
    if(row.away&&row.home){byMatch[row.away+"@"+row.home]=row;if(row.date)byMatch[row.date+"|"+row.away+"@"+row.home]=row;}
  }
  return{byId,byMatch};
}
function getGameLive(g){
  if(LIVE_SC.byId[String(g.id)])return LIVE_SC.byId[String(g.id)];
  const a=normAb(g.away),h=normAb(g.home);
  const dt=g.time?new Date(g.time).toLocaleDateString("en-CA",{timeZone:"America/New_York"}):"";
  return (dt&&LIVE_SC.byMatch[dt+"|"+a+"@"+h])||LIVE_SC.byMatch[a+"@"+h]||null;
}
async function pollNbaScores(){
  clearTimeout(LIVE_SC.timer);
  let data=null;
  try{const r=await fetch(LIVE_API+"/live/scoreboard/nba");if(r.ok)data=await r.json();}catch(_){}
  if(!data){try{const r=await fetch(NBA_ESPN_SB+"?_="+Math.floor(Date.now()/30000));if(r.ok)data=await r.json();}catch(_){}}
  if(data&&Array.isArray(data.events)){
    const parsed=parseNbaBoard(data);
    LIVE_SC.byId=parsed.byId;LIVE_SC.byMatch=parsed.byMatch;LIVE_SC.err=false;LIVE_SC.at=new Date();
    const anyLive=Object.values(parsed.byId).some(x=>x.state==="in");
    LIVE_SC.timer=setTimeout(pollNbaScores,anyLive?60000:5*60000);
  }else{
    LIVE_SC.err=true;LIVE_SC.timer=setTimeout(pollNbaScores,120000);
  }
  if(D&&TAB==="slate")render();
}
let TAB="slate";
let F={
  day:"",q:"",team:"",game:"",mkt:"",spot:"all",
  dvpWin:"szn",dvpStat:"pts",dvpSort:"PG",dvpDir:1,
  rotTeam:"",
  strkSub:"hot",
  tmConf:"",tmSort:"net"
};

function loadHub(){
  const v=Math.floor(Date.now()/18e4);
  return Promise.all([
    fetch("data/nba_hub.json?v="+v).then(r=>r.json()),
    fetch("data/low_hurdles_alternates.json?v="+v).then(r=>r.ok?r.json():null).catch(()=>null)
  ]).then(([d,lh])=>{D=d;LH=lh;const td=etToday();const days=[...new Set((d.slate||[]).map(g=>etDay(g.time)).filter(Boolean))].sort();F.day=days.includes(td)?td:(days[0]||"all");return d});
}
function renderKPIs(){
  const el=document.getElementById("kpi-strip");
  if(!el||!D)return;
  const spots=(D.props||[]).filter(p=>p.spot_cls==="spot").length;
  const snipes=(D.props||[]).filter(p=>p.spot_cls==="snipe").length;
  const fakes=(D.props||[]).filter(p=>p.spot_cls==="fakeout").length;
  const b2bCnt=(D.slate||[]).reduce((s,g)=>s+(g.b2b_away?1:0)+(g.b2b_home?1:0),0);
  el.innerHTML=[
    ["🏀 Slate Games",F.day==="all"?(D.slate||[]).length:F.day==="live"?(D.slate||[]).filter(g=>{const s=getGameLive(g);return s&&s.state==="in"}).length:(D.slate||[]).filter(g=>etDay(g.time)===F.day).length,(F.day==="all"?"All slate days":F.day==="live"?"Live now · "+(D.slate||[]).length+" total":relDayLabel(F.day,etToday())+" · "+(D.slate||[]).length+" total")],
    ["🎯 Confirmed Spots",spots,"L10 ≥ 60% · Med ≥ Line · +2–8% Edge"],
    ["⚡ Off-Market Snipes",snipes,"Book A value vs projection"],
    ["🚨 Fake-Out Traps Flagged",fakes,"Mirage / Skew / DvP Shift warnings"],
    ["🔥 Hot Streaks & Volume-Due",(D.hot_streaks||[]).length+" / "+(D.volume_due||[]).length,"80%+ Hitters & Regression plays"],
    ["Low Hurdles",LH?window.LowHurdlesMath.select(LH.rows,{category:"",pos:"",floor:"",min:5,sort:"streak"}).length:"—","Default statistical floor rows · min 5"],
    ["🔗 Correlated SGP Stacks",(D.sgp_cards||[]).length,"This season only"]
  ].map(x=>`<div class="kpi"><div class="l">${x[0]}</div><div class="v">${x[1]}</div><div class="s">${x[2]}</div></div>`).join("");
  const sub=document.getElementById("hub-sub");
  if(sub)sub.textContent=`Updated ${fmtET(D.updated)} · ${Object.keys(D.teams||{}).length} NBA Teams · ${(D.props||[]).length} Classified Props · 30-Team Positional DvP (Season / L10 / L5) & 5-Zone Court Shot Matrix`;
}


/* ---- Combined preview Dec 30: live prop tracking from data/live_stats.json + matchup summary from nba_hub.json (additive) ---- */
let LIVE_P=null, LIVE_P_TIMER=null;
async function loadLiveProps(){
  try{const r=await fetch("data/live_stats.json?t="+Math.floor(Date.now()/30000),{cache:"no-store"});if(r.ok){const j=await r.json();if(j&&j.p)LIVE_P=j;}}catch(_){}
  return LIVE_P;
}
function liveStatOf(aid,gid,market){
  if(!LIVE_P||!LIVE_P.p)return null;
  const r=LIVE_P.p["nba|"+aid];
  if(!Array.isArray(r)||String(r[0])!==String(gid)||!r[1])return null;
  const st=r[1], n=v=>{const x=parseFloat(v);return isFinite(x)?x:null};
  const three=st["threePointFieldGoalsMade-threePointFieldGoalsAttempted"];
  const t3=three==null?null:n(String(three).split("-")[0]);
  const P=n(st.points),R=n(st.rebounds!=null?st.rebounds:st.totalRebounds),A=n(st.assists),S=n(st.steals),B=n(st.blocks);
  const m=String(market||"");
  if(m==="3-Point Field Goals")return t3;
  if(m==="Points, Rebounds, and Assists")return P!=null&&R!=null&&A!=null?P+R+A:null;
  if(m==="Points and Rebounds")return P!=null&&R!=null?P+R:null;
  if(m==="Points and Assists")return P!=null&&A!=null?P+A:null;
  if(m==="Assists and Rebounds")return A!=null&&R!=null?A+R:null;
  if(m==="Steals and Blocks")return S!=null&&B!=null?S+B:null;
  if(m==="Points")return P;
  if(m==="Rebounds")return R;
  if(m==="Assists")return A;
  if(m==="Steals")return S;
  if(m==="Blocks")return B;
  return null;
}
function livePropsBlock(g,isLive,isFin){
  if(!isLive&&!isFin)return "";
  const outNames=new Set((D.injuries||[]).filter(x=>/^out/i.test(x.status||"")).map(x=>x.name));
  const props=(D.props||[]).filter(p=>String(p.game)===String(g.id)&&p.spot_cls!=="fakeout"&&!outNames.has(p.player)&&!/^out$/i.test(p.inj_status||""));
  const seen=new Set(), rows=[];
  props.forEach(p=>{
    const k=p.aid+"|"+p.market+"|"+p.line;
    if(seen.has(k))return;
    const v=liveStatOf(p.aid,g.id,p.market);
    if(v==null)return;
    seen.add(k);rows.push([p,v]);
  });
  if(!rows.length)return "";
  rows.sort((a,b)=>(b[1]/Math.max(0.5,Number(b[0].line)))-(a[1]/Math.max(0.5,Number(a[0].line))));
  const top=rows.slice(0,4);
  return `<div class="lv-box ${isLive?"lv-on":""}"><div class="lv-hd"><span class="mut" style="font-size:10.5px;font-weight:800;text-transform:uppercase">${isLive?"Live prop tracking":"Final prop results"}</span><span class="mut" style="font-size:10.5px">${rows.length} tracked</span></div>
    <div class="lv-props">${top.map(([p,v])=>{
      const line=Number(p.line), pct=Math.max(0,Math.min(100,Math.round(100*v/(line+0.5)))), hit=v>line;
      return `<div class="lv-pr"><span><a class="plink" data-player-aid="${E(p.aid)}" data-player-mkt="${E(p.market)}" data-player-line="${E(p.line)}">${E(p.player)}</a> ${injPill(p.inj_status,p.on_hold)} <span class="mut">Over ${E(p.line)} ${E(p.mk_short)}</span></span><span class="${hit?"up":""}"><b>${E(v)}</b>${hit?" ✓":""}</span><i class="lv-bar"><i style="width:${pct}%"></i></i></div>`;
    }).join("")}</div></div>`;
}
function unitFor(tm){return (D.units||[]).find(u=>u.team===tm)||null}
function teamInj(tm){
  const rows=(D.injuries||[]).filter(x=>x.team===tm);
  const u=unitFor(tm), names=new Set(rows.map(x=>x.name));
  ((u&&u.out)||[]).forEach(o=>{if(!names.has(o.name)){rows.push({name:o.name,id:o.id,status:o.status||"Out",team:tm});names.add(o.name)}});
  return rows;
}
function matchupSummary(g){
  const side=tm=>{
    const u=unitFor(tm), inj=teamInj(tm);
    const st5=u&&u.first&&u.first.players?u.first.players:[];
    const out=inj.filter(x=>/^out/i.test(x.status||"Out"));
    const other=inj.filter(x=>!/^out/i.test(x.status||"Out")&&!/^available$/i.test(x.status||""));
    const link=x=>`<a class="plink" data-player-aid="${E(x.id||x.aid||"")}">${E(x.name)}</a>`;
    return `<div class="ms-side">
      <div class="ms-h">${E(tm)} projected starters</div>
      <div class="ms-lu">${st5.length?st5.map(p=>`<a class="plink" data-player-aid="${E(p.id)}" data-player-mkt="Points">${E(p.name)}</a>${p.status?` <span class="ms-q">(${E(p.status)})</span>`:""}`).join(", "):'<span class="mut">Not posted</span>'}</div>
      <div class="ms-inj">${out.length?`<b class="dn">Out (${out.length}):</b> ${out.map(link).join(", ")}`:'<span class="mut">No Out players listed</span>'}${other.length?` · <b class="ms-q">Other:</b> ${other.map(x=>link(x)+" ("+E(x.status)+")").join(", ")}`:""}</div>
    </div>`;
  };
  return `<details class="ms-box"><summary class="ms-t">Matchup summary · starters &amp; injuries</summary><div class="ms-grid">${side(g.away)}${side(g.home)}</div></details>`;
}
function scheduleLiveProps(){
  clearTimeout(LIVE_P_TIMER);
  const G=(D&&D.slate)||[], now=Date.now();
  const active=G.some(g=>{const s=getGameLive(g);if(s&&s.state==="in")return true;if(s&&s.state==="post")return false;const t=Date.parse(g.time);return isFinite(t)&&t<=now&&now-t<4.5*3600e3});
  LIVE_P_TIMER=setTimeout(async()=>{
    const before=JSON.stringify(LIVE_P&&LIVE_P.p);
    await loadLiveProps();
    if(JSON.stringify(LIVE_P&&LIVE_P.p)!==before&&D&&TAB==="slate")render();
    scheduleLiveProps();
  },active?45000:5*60000);
}
function renderSlate(){
  const allG=D.slate||[];
  if(!allG.length)return `<div class="card"><div class="mut">No upcoming NBA slate games in the current window.</div></div>`;
  if(F.day==="live"&&LIVE_SC.at&&!allG.some(g=>{const s=getGameLive(g);return s&&s.state==="in"}))F.day=etToday();
  const G=F.day==="all"?allG:F.day==="live"?allG.filter(g=>{const s=getGameLive(g);return s&&s.state==="in"}):allG.filter(g=>etDay(g.time)===F.day);
  const lbl=F.day==="all"?"All Days":F.day==="live"?"Live now":relDayLabel(F.day,etToday());
  const liveCnt=G.filter(g=>{const s=getGameLive(g);return s&&s.state==="in"}).length;
  const finCnt=G.filter(g=>{const s=getGameLive(g);return s&&s.state==="post"}).length;
  const scPill=LIVE_SC.err?`<span class="badge err-pill">Scores unavailable</span>`:liveCnt?`<span class="badge live-pill">${liveCnt} Live</span>`:finCnt?`<span class="badge final-pill">${finCnt} Final</span>`:"";
  const scTime=LIVE_SC.at&&!LIVE_SC.err?`<span class="mut" style="font-size:11px">Scores ${LIVE_SC.at.toLocaleTimeString("en-US",{timeZone:"America/New_York",hour:"numeric",minute:"2-digit"})} ET</span>`:"";
  return `<div class="ctl-bar slate-ctl">${dayPillsHTML()}${scPill}${scTime}<span class="mut" style="font-size:12px">${E(lbl)} · ${G.length} game${G.length===1?"":"s"} · Win-Prob, Fair vs. Book A, Pace &amp; Blowout Risk</span></div>`+
  (!G.length?`<div class="card"><div class="mut">No games scheduled for ${E(lbl)} in this slate window. Choose Today, Tomorrow, or All above.</div></div>`:
  `<div class="grid">${G.map(g=>{
    const sc=getGameLive(g);
    const isLive=!!(sc&&sc.state==="in"),isFin=!!(sc&&sc.state==="post");
    const hasScore=(isLive||isFin)&&sc.awayScore!=null&&sc.homeScore!=null;
    const awLead=hasScore&&sc.awayScore>sc.homeScore,hmLead=hasScore&&sc.homeScore>sc.awayScore;
    const topLeft=isLive?`<span class="badge live-pill">LIVE · ${E(sc.detail||"In progress")}</span>`:isFin?`<span class="badge final-pill">${E(sc.detail&&/OT/i.test(sc.detail)?sc.detail:"FINAL")}</span>`:`<span>${fmtET(g.time)}</span>`;
    const wA=Math.round(g.win_away*100),wH=100-wA;
    const spBook=g.book_spread==null?"—":(g.book_spread===0?"PK":g.book_spread<0?`${g.home} ${g.book_spread}`:`${g.away} -${g.book_spread}`);
    const spMod=g.model_spread===0?"PK":g.model_spread<0?`${g.home} ${g.model_spread}`:`${g.away} -${g.model_spread}`;
    const blCls=g.blowout_tier.includes("High")?"bad":g.blowout_tier.includes("Mod")?"warn":"ok";
    const rAw=g.b2b_away?`<span class="badge b2b">⚡ B2B</span>`:(g.rest_away>=2?`<span class="badge ok">🛌 ${g.rest_away}d</span>`:`<span class="badge">1d</span>`);
    const rHm=g.b2b_home?`<span class="badge b2b">⚡ B2B</span>`:(g.rest_home>=2?`<span class="badge ok">🛌 ${g.rest_home}d</span>`:`<span class="badge">1d</span>`);
    const gProps=(D.props||[]).filter(p=>p.game===g.id&&p.spot_cls!=="fakeout").slice(0,3);
    const scOpen=openScripts.has(g.id);
    return `<div class="gm-card${isLive?" is-live":""}" data-nba-game="${E(g.id)}">
      <div class="gm-top">${topLeft}<span class="badge ${blCls}" title="Estimated Q4 starter bench risk from spread">Blowout: ${E(g.blowout_tier)} (${g.blowout_pct}%)</span></div>
      <div class="gm-tm"><div class="lhs"><button type="button" class="team-link" data-team="${E(g.away)}" aria-label="Open ${E(g.away_name)} profile"><img src="${E(g.away_logo)}" alt=""><span>${E(g.away_name)}</span></button> <span class="mut" style="font-size:11.5px;font-weight:600">(${E(g.away_rec)})</span> ${rAw}</div><div class="gm-odds" style="display:flex;align-items:center;gap:6px">${hasScore?`<span class="gm-score ${awLead?"lead":hmLead?"trail":""}">${sc.awayScore}</span>`:""}<span><b style="font-size:14.5px">${wA}%</b> <span class="mut" style="font-size:11px">Fair ${am(g.fair_mla)} · A ${am(g.mla)}</span></span></div></div>
      <div class="gm-tm"><div class="lhs"><button type="button" class="team-link" data-team="${E(g.home)}" aria-label="Open ${E(g.home_name)} profile"><img src="${E(g.home_logo)}" alt=""><span>${E(g.home_name)}</span></button> <span class="mut" style="font-size:11.5px;font-weight:600">(${E(g.home_rec)})</span> ${rHm}</div><div class="gm-odds" style="display:flex;align-items:center;gap:6px">${hasScore?`<span class="gm-score ${hmLead?"lead":awLead?"trail":""}">${sc.homeScore}</span>`:""}<span><b style="font-size:14.5px">${wH}%</b> <span class="mut" style="font-size:11px">Fair ${am(g.fair_mlh)} · A ${am(g.mlh)}</span></span></div></div>
      <div class="gm-bar" title="Win Probability: ${g.away} ${wA}% vs ${g.home} ${wH}%"><i class="a" style="width:${wA}%"></i><i class="h" style="width:${wH}%"></i></div>
      <div class="gm-cells"><div><div class="l">Book / SL Spread</div><div class="v">${E(spBook)} <span class="mut">/</span> ${E(spMod)}</div></div><div><div class="l">Book / SL Total</div><div class="v">${g.book_total??"—"} <span class="mut">/</span> ${g.model_total}</div></div><div><div class="l">Implied Totals</div><div class="v">${E(g.away)} ${g.itt_away} · ${E(g.home)} ${g.itt_home}</div></div><div><div class="l">Proj Pace</div><div class="v">${g.proj_pace} <span class="mut" style="font-size:10px">poss</span></div></div></div>
      ${(g.mismatches||[]).length?`<div style="display:flex;flex-wrap:wrap;gap:4px">${g.mismatches.map(m=>`<span class="badge ${m.kind==='soft'?'spot':'snipe'}" style="font-size:10px">${E(m.txt)}</span>`).join("")}</div>`:""}
      ${g.game_script?`<div class="gs-wrap"><div class="gs-bar"><button type="button" class="gs-toggle ${scOpen?"on":""}" data-toggle-script="${E(g.id)}" aria-expanded="${scOpen?"true":"false"}">📋 Game script ${scOpen?"▴":"▾"}</button><a href="#" class="gs-props-link" data-jump-game="${E(g.id)}">All Game Props →</a></div>${scOpen?`<div class="gs-body"><div class="mut" style="font-size:11px">${E(g.game_script.pace_tempo||"")}</div>${(g.game_script.flow||[]).map(f=>`<div style="padding-top:3px;border-top:1px dashed rgba(255,255,255,.07)"><b>${E(f.phase)}:</b> ${E(f.text)}</div>`).join("")}<div style="padding-top:4px;border-top:1px solid rgba(255,255,255,.08);color:#53e3a6"><b>🎯 Script Verdict:</b> ${E(g.game_script.verdict||"")}</div></div>`:""}</div>`:""}
      ${livePropsBlock(g,isLive,isFin)}
      ${matchupSummary(g)}
      ${gProps.length?`<div style="border-top:1px solid var(--line);padding-top:6px;font-size:12px"><div style="display:flex;justify-content:space-between;margin-bottom:3px"><span class="mut" style="font-size:10.5px;font-weight:800;text-transform:uppercase">🎯 Top Highlighted Spots</span>${!g.game_script?`<a href="#" data-jump-game="${E(g.id)}" style="font-size:11px;font-weight:700">All Game Props →</a>`:""}</div>${gProps.map(p=>`<div style="display:flex;justify-content:space-between;gap:6px;padding:2px 0;align-items:center"><span><a class="plink" data-player-aid="${E(p.aid)}" data-player-mkt="${E(p.market)}" data-player-line="${E(p.line)}">${E(p.player)}</a> ${injPill(p.inj_status,p.on_hold)} <span class="mut">(${E(p.team)})</span></span><span style="white-space:nowrap"><b>O ${p.line} ${E(p.mk_short)}</b> <span class="up">(${p.proj} · ${p.l10_pct}%)</span></span></div>`).join("")}</div>`:""}
    </div>`;
  }).join("")}</div>`);
}
function renderProps(){
  const allP=D.props||[];
  const gamesAll=D.slate||[];
  const dayGameIds=F.day==="all"?null:F.day==="live"?new Set(gamesAll.filter(g=>{const s=getGameLive(g);return s&&s.state==="in"}).map(g=>g.id)):new Set(gamesAll.filter(g=>etDay(g.time)===F.day).map(g=>g.id));
  const P=dayGameIds?allP.filter(p=>dayGameIds.has(p.game)||etDay(p.time)===F.day):allP;
  const games=dayGameIds?gamesAll.filter(g=>dayGameIds.has(g.id)):gamesAll;
  const teams=[...new Set(P.map(x=>x.team))].sort();
  const mkts=[...new Set(P.map(x=>x.market))].sort();
  const q=F.q.toLowerCase().trim();
  const R=P.filter(p=>{
    if(F.spot==="spot"&&p.spot_cls!=="spot")return false;
    if(F.spot==="snipe"&&p.spot_cls!=="snipe")return false;
    if(F.spot==="verified"&&(p.spot_cls!=="spot"&&p.spot_cls!=="snipe"))return false;
    if(F.spot==="fakeout"&&p.spot_cls!=="fakeout")return false;
    if(F.team&&p.team!==F.team&&p.opp!==F.team)return false;
    if(F.game&&p.game!==F.game)return false;
    if(F.mkt&&p.market!==F.mkt)return false;
    if(q&&!(p.player+" "+p.team+" "+p.opp+" "+p.market).toLowerCase().includes(q))return false;
    return true;
  });
  return `<div class="slcard" data-sl-mode="hub"></div><div class="ctl-bar" id="props-ctl-bar">${dayPillsHTML()}
    <input type="search" id="f-q" placeholder="Search player, team or prop…" value="${E(F.q)}">
    <select id="f-game"><option value="">All ${F.day==="all"?"Slate":F.day==="live"?"Live":E(relDayLabel(F.day,etToday()))} Games (${games.length})</option>${games.map(g=>`<option value="${E(g.id)}" ${F.game===g.id?"selected":""}>${E(g.away)} @ ${E(g.home)}</option>`).join("")}</select>
    <select id="f-team"><option value="">All Teams</option>${teams.map(t=>`<option value="${E(t)}" ${F.team===t?"selected":""}>${E(t)}</option>`).join("")}</select>
    <select id="f-mkt"><option value="">All Markets</option>${mkts.map(m=>`<option value="${E(m)}" ${F.mkt===m?"selected":""}>${E(m)}</option>`).join("")}</select>
    <div class="pills">${[["all","All Props ("+P.length+")"],["verified","🎯 Verified Spots & Snipes"],["spot","🎯 Confirmed Spots Only"],["snipe","⚡ Off-Market Snipes"],["fakeout","🚨 Fake-Out Traps"]].map(x=>`<button type="button" data-spot="${x[0]}" class="${F.spot===x[0]?"on":""}">${x[1]}</button>`).join("")}</div>
  </div>
  <div class="card" style="padding:0"><div class="tw"><table><thead><tr>
    <th class="l-al">Player &amp; Matchup</th><th class="l-al">Market</th><th>Line</th><th>Proj / Med</th><th>L10 Hit%</th><th>L5 Hit%</th><th>MIN (L5 vs Szn)</th><th>Opp DvP (Szn/L5)</th><th>Book A Price</th><th>SL Score</th><th>Conviction</th><th class="l-al">Spot vs. Fake-Out Diagnosis</th>
  </tr></thead><tbody>${!R.length?`<tr><td colspan="12" class="mut" style="text-align:center;padding:18px">No props match the current day and filter selection.</td></tr>`:R.slice(0,180).map(p=>{
    const why=(p.spot_cls==="fakeout"?p.fakeout_flags:p.reasons)||[];
    const dMin=p.min_delta>0?`+${p.min_delta}`:p.min_delta;
    return `<tr>
      <td class="l-al"><a class="plink" data-player-aid="${E(p.aid)}" data-player-mkt="${E(p.market)}" data-player-line="${E(p.line)}">${E(p.player)}</a> ${injPill(p.inj_status,p.on_hold)} <span class="mut">${E(p.pos_slot)} · ${E(p.team)} ${E(p.matchup)}</span></td>
      <td class="l-al"><b>${E(p.mk_short)}</b></td>
      <td><b>${p.line}</b></td>
      <td><b class="${p.proj>p.line?'up':''}">${p.proj}</b> <span class="mut">/ ${p.median}</span></td>
      <td><b class="${p.l10_pct>=60?'up':p.l10_pct<=40?'dn':''}">${p.l10_pct}%</b> <span class="mut">(${p.l10_h}/${p.l10_n})</span></td>
      <td><b>${p.l5_pct}%</b> <span class="mut">(${p.l5_h}/${p.l5_n})</span></td>
      <td><b>${p.min_l5||"—"}m</b> <span class="${p.min_delta>=1.5?'up':p.min_delta<=-2?'dn':'mut'}">(${dMin}m)</span></td>
      <td><span class="rk-box" style="background:${rkCol(p.dvp_szn)}">#${p.dvp_szn}</span> <span class="mut">/ #${p.dvp_l5}</span></td>
      <td><b>${am(p.ov_odds)}</b> <span class="mut">${E(p.book)}</span></td>
      <td data-slk-cell="${p.game}|${p.aid}|${p.market}|${Number.isInteger(+p.line)?(+p.line).toFixed(1):String(+p.line)}"></td>
      <td><b>${p.conviction}/100</b></td>
      <td class="l-al"><span class="badge ${p.spot_cls}">${E(p.spot_tag)}</span> <span class="mut" style="font-size:11.5px">${E((p.execution_thesis&&p.execution_thesis.why_edge)?(p.execution_thesis.why_edge+" · "+p.execution_thesis.catalyst):(why.join(" · ")||"Standard projection"))}</span></td>
    </tr>`;
  }).join("")}</tbody></table></div></div>`;
}
function renderRotations(){
  const U=D.units||[];
  const CAS=D.cascade||[];
  const EMP=D.emp_cascades||{};
  const teams=U.map(u=>u.team).sort();
  const fltU=F.rotTeam?U.filter(u=>u.team===F.rotTeam):U;

  return `<div class="ctl-bar">
    <span style="font-weight:800">📋 Starting 5, Second Unit Rotations &amp; Active Injury Usage Cascades</span>
    <select id="f-rot-tm"><option value="">All 30 NBA Teams</option>${teams.map(t=>`<option value="${E(t)}" ${F.rotTeam===t?"selected":""}>${E(t)}</option>`).join("")}</select>
  </div>
  <div class="card">
    <h3>🩹 Active Injury Usage Cascade Board (Empirical With vs. Without Teammate Deltas)</h3>
    <div class="mut" style="font-size:12px;margin-bottom:10px">When a starter or high-usage rotation player is ruled Out, here is who absorbs the minutes and usage—backed by actual shared box-score splits.</div>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(330px,1fr))">
      ${CAS.filter(c=>!F.rotTeam||c.team===F.rotTeam).slice(0,18).map(c=>{
        const empList=[];
        (c.out||[]).forEach(outNm=>{
          const k=c.team+"|"+outNm;
          if(EMP[k])empList.push(...EMP[k]);
        });
        return `<div class="gm-card" style="background:var(--panel2)">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <b style="font-size:15px">${E(c.team)} Injury Cascade</b>
            <span class="badge bad">Out: ${E((c.out||[]).join(", "))}</span>
          </div>
          ${(c.gets||[]).slice(0,4).map(o=>`<div style="font-size:12.5px;display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:5px">
            <span><b>${E(o.player)}</b> <span class="mut">(${E(o.pos)})</span></span>
            <span>${o.base.min}→<b class="up">${o.est.min}m</b> · ${o.base.pts}→<b class="up">${o.est.pts} PTS</b> · ${o.base.reb} REB · ${o.base.ast} AST</span>
          </div>`).join("")}
          ${empList.length?`<div style="margin-top:4px;padding-top:5px;border-top:1px dashed var(--line);font-size:11.5px">
            <div class="mut" style="font-weight:800;font-size:10px;text-transform:uppercase;margin-bottom:3px">📊 Empirical Box-Score Splits Without Starter</div>
            ${empList.slice(0,3).map(e=>`<div style="display:flex;justify-content:space-between">
              <span><a class="plink" data-player-aid="${E(e.aid)}" data-player-mkt="${E(e.market)}" data-player-line="${E(e.line)}">${E(e.player)}</a> (${E(e.market)})</span>
              <span class="up"><b>${e.wo_avg} w/o</b> vs ${e.w_avg} w/ (${e.delta>=0?"+":""}${e.delta}) · Hits ${e.wo_hit} (${e.wo_pct}%)</span>
            </div>`).join("")}
          </div>`:""}
        </div>`;
      }).join("")}
    </div>
  </div>
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(370px,1fr))">
    ${fltU.map(u=>{
      const tr=D.teams[u.team]||{};
      const st5=(u.first&&u.first.players)||[];
      const bn5=(u.second&&u.second.players)||[];
      return `<div class="card" style="margin:0">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div style="display:flex;align-items:center;gap:8px">
            ${tr.logo?`<img src="${E(tr.logo)}" width="24" height="24" alt="">`:""}
            <div><b>${E(u.name||u.team)}</b> <div class="mut" style="font-size:11px">Proj ${E(tr.proj_wl||"—")} · Pace ${tr.pace||"—"} · Bench Share ${u.bench_share||0}%</div></div>
          </div>
          ${(()=>{const outs=(u.out||[]).filter(x=>/out/i.test(x.status||"Out")).length;const qs=(u.out||[]).length-outs;return (u.out||[]).length?`<span class="badge ${outs?"bad":"warn"}">${outs?outs+" Out":""}${outs&&qs?" · ":""}${qs?qs+" Q/P":""}</span>`:`<span class="badge ok">Full Strength</span>`;})()}
        </div>
        <div style="font-size:10.5px;font-weight:800;color:var(--acc);text-transform:uppercase;margin:4px 0">★ Projected Starting 5 (${u.first.total.pts} PTS / ${u.first.total.reb} REB / ${u.first.total.ast} AST)</div>
        <table>
          <thead><tr><th class="l-al">Slot</th><th class="l-al">Player</th><th>Proj MIN</th><th>PTS</th><th>REB</th><th>AST</th></tr></thead>
          <tbody>
            ${st5.map(p=>`<tr>
              <td class="l-al"><span class="badge spot">${E(p.slot||p.pos)}</span></td>
              <td class="l-al"><a class="plink" data-player-aid="${E(p.id)}" data-player-mkt="Points">${E(p.name)}</a>${p.status?` <span class="dn" style="font-size:10.5px">(${E(p.status)})</span>`:""}</td>
              <td><b>${p.proj?p.proj.min:"—"}</b></td>
              <td><b>${p.proj?p.proj.pts:"—"}</b></td>
              <td>${p.proj?p.proj.reb:"—"}</td>
              <td>${p.proj?p.proj.ast:"—"}</td>
            </tr>`).join("")}
          </tbody>
        </table>
        <div style="font-size:10.5px;font-weight:800;color:var(--acc2);text-transform:uppercase;margin:10px 0 4px">Second Unit Rotation (${u.second.total.pts} PTS / ${u.second.total.reb} REB / ${u.second.total.ast} AST)</div>
        <table>
          <tbody>
            ${bn5.map(p=>`<tr>
              <td class="l-al"><span class="badge">${E(p.pos)}</span></td>
              <td class="l-al"><a class="plink" data-player-aid="${E(p.id)}" data-player-mkt="Points">${E(p.name)}</a>${p.status?` <span class="dn" style="font-size:10.5px">(${E(p.status)})</span>`:""}</td>
              <td>${p.proj?p.proj.min:"—"}</td>
              <td><b>${p.proj?p.proj.pts:"—"}</b></td>
              <td>${p.proj?p.proj.reb:"—"}</td>
              <td>${p.proj?p.proj.ast:"—"}</td>
            </tr>`).join("")}
          </tbody>
        </table>
        ${(u.out||[]).length?`<div style="font-size:11.5px;margin-top:8px;display:flex;flex-wrap:wrap;gap:5px;align-items:center"><b class="mut">Injury Report:</b> ${u.out.map(x=>`<span><a class="plink" data-player-aid="${E(x.id)}">${E(x.name)}</a> ${injPill(x.status,false)}</span>`).join("")}</div>`:""}
      </div>`;
    }).join("")}
  </div>`;
}

function renderDvP(){
  const W=D.dvp.windows[F.dvpWin]||D.dvp.windows.szn;
  const st=F.dvpStat;
  const POS=["PG","SG","SF","PF","C"];
  const ks=Object.keys(W).sort((a,b)=>{
    if(F.dvpSort==="team")return a.localeCompare(b)*F.dvpDir;
    const ra=W[a][F.dvpSort][st].r,rb=W[b][F.dvpSort][st].r;
    return (ra-rb)*F.dvpDir;
  });

  const SZ=(D.shot_zones&&D.shot_zones.teams)||{};
  const szKeys=Object.keys(SZ).sort((a,b)=>{
    const ra=((SZ[a].active||{}).rim||{}).r||15;
    const rb=((SZ[b].active||{}).rim||{}).r||15;
    return ra-rb;
  });

  return `<div class="ctl-bar">
    <span style="font-weight:800">🛡️ 30-Team Defense vs. Position (DvP) Matrix</span>
    <div class="pills">
      ${[["szn","Full Season Prior+Current"],["l10","Last 10 Games (L10)"],["l5","Last 5 Games (L5)"]].map(x=>`<button type="button" data-dvp-win="${x[0]}" class="${F.dvpWin===x[0]?"on":""}">${x[1]}</button>`).join("")}
    </div>
    <div class="pills" style="margin-left:auto">
      ${[["pts","Points (PTS)"],["reb","Rebounds (REB)"],["ast","Assists (AST)"],["3pm","3-Pointers (3PM)"],["pra","Pts+Reb+Ast (PRA)"],["fd","Fantasy Pts"]].map(x=>`<button type="button" data-dvp-st="${x[0]}" class="${F.dvpStat===x[0]?"on":""}">${x[1]}</button>`).join("")}
    </div>
  </div>
  <div class="card">
    <div class="mut" style="font-size:12px;margin-bottom:8px">Rank <b class="up">#1 = Softest Defense (Allows Most ${E(st.toUpperCase())} — Prime Over Target)</b> to <b class="dn">#30 = Toughest Defense (Stingiest)</b>. Click any column header to sort.</div>
    <div class="tw">
      <table>
        <thead>
          <tr>
            <th class="l-al" data-dvp-sort="team">Team Defense</th>
            ${POS.map(p=>`<th data-dvp-sort="${p}">vs ${p} ${F.dvpSort===p?(F.dvpDir>0?"▲":"▼"):""}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${ks.map(t=>{
            const tr=D.teams[t]||{};
            const row=W[t];
            return `<tr>
              <td class="l-al"><img src="${E(tr.logo||'')}" width="18" height="18" style="vertical-align:middle;margin-right:6px" alt=""><b>${E(t)}</b> <span class="mut">${E(tr.name||"")} · DRtg #${tr.drtg_rk||"—"}</span></td>
              ${POS.map(p=>{
                const cell=row[p][st];
                return `<td><span class="rk-box" style="background:${rkCol(cell.r)}">#${cell.r}</span> <span class="mut" style="font-size:11.5px">${cell.v}</span></td>`;
              }).join("")}
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <h3>🎯 30-Team Court Shot-Zone Defense Matrix (Play-by-Play Locations)</h3>
    <div class="mut" style="font-size:12px;margin-bottom:8px">Opponent FG% and Attempts Allowed per game across all 5 court zones (<b class="up">#1 = Highest FG% Allowed / Softest</b> to <b class="dn">#30 = Best Zone Suppression</b>).</div>
    <div class="tw">
      <table>
        <thead>
          <tr>
            <th class="l-al">Defense</th>
            <th>Rim (&lt;4 ft)</th>
            <th>Paint (Non-RA)</th>
            <th>Mid-Range</th>
            <th>Corner 3</th>
            <th>Above-the-Break 3</th>
            <th>All 3PT Allowed</th>
          </tr>
        </thead>
        <tbody>
          ${szKeys.map(t=>{
            const tr=D.teams[t]||{};
            const s=(SZ[t]&&SZ[t].active)||{};
            const zc=z=>{
              const o=s[z];
              if(!o)return `<td class="mut">—</td>`;
              return `<td><span class="rk-box" style="background:${rkCol(o.r)}">#${o.r}</span> <b>${(o.fg*100).toFixed(1)}%</b> <span class="mut" style="font-size:11px">(${o.fga_g}/g)</span></td>`;
            };
            return `<tr>
              <td class="l-al"><img src="${E(tr.logo||'')}" width="18" height="18" style="vertical-align:middle;margin-right:6px" alt=""><b>${E(t)}</b></td>
              ${zc("rim")}${zc("paint")}${zc("mid")}${zc("c3")}${zc("ab3")}${zc("three")}
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>
  </div>`;
}

function renderStreaks(){
  const H=D.hot_streaks||[];
  const V=D.volume_due||[];
  const SGP=D.sgp_cards||[];
  return `<div class="ctl-bar">
    <div class="pills">
      ${[["hot","🔥 Hot Finishers & L10 Hit Streaks ("+H.length+")"],["vol","📈 Volume-Due Positive Regression ("+V.length+")"],["sgp","🔗 Same-Game Parlays ("+SGP.length+")"]].map(x=>`<button type="button" data-strk-sub="${x[0]}" class="${F.strkSub===x[0]?"on":""}">${x[1]}</button>`).join("")}
    </div>
  </div>
  ${F.strkSub==="hot"?`<div class="card">
    <h3>🔥 NBA Hot Streaks &amp; High-Floor Hitters (70%+ L10 with Stable/Expanding Minutes)</h3>
    <div class="grid">
      ${H.map(p=>`<div class="gm-card" style="background:var(--panel2)">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div><a class="plink" style="font-size:15px" data-player-aid="${E(p.aid)}" data-player-mkt="${E(p.market)}" data-player-line="${E(p.line)}">${E(p.player)}</a> <span class="mut">(${E(p.team)} ${E(p.matchup)})</span></div>
          <span class="badge spot">🔥 ${p.streak?p.streak+" Straight · ":""}L10 ${p.l10_h}/${p.l10_n} (${p.l10_pct}%)</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px">
          <span><b>Over ${p.line} ${E(p.market)}</b> (${am(p.ov_odds)} ${E(p.book)})</span>
          <span>Proj <b class="up">${p.proj}</b> · Med <b>${p.median}</b></span>
        </div>
        <div class="mut" style="font-size:11.5px">L10 Avg: <b>${p.l10_avg}</b> · L5 Avg: <b>${p.l5_avg}</b> · Minutes: <b>${p.min_l5||p.min_proj}m</b> · Opp DvP: <b>#${p.dvp_szn}</b></div>
      </div>`).join("")}
    </div>
  </div>`:""}
  ${F.strkSub==="vol"?`<div class="card">
    <h3>📈 Volume-Due Positive Regression Targets (High Minutes/Role + Projection Above Line After Cold L5)</h3>
    <div class="grid">
      ${V.map(p=>`<div class="gm-card" style="background:var(--panel2)">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div><a class="plink" style="font-size:15px" data-player-aid="${E(p.aid)}" data-player-mkt="${E(p.market)}" data-player-line="${E(p.line)}">${E(p.player)}</a> <span class="mut">(${E(p.team)} ${E(p.matchup)})</span></div>
          <span class="badge snipe">📈 Volume Due (+${(p.proj-p.line).toFixed(1)} vs Line)</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px">
          <span><b>Over ${p.line} ${E(p.market)}</b> (${am(p.ov_odds)} ${E(p.book)})</span>
          <span>Our Proj <b class="up">${p.proj}</b> (L10 Avg ${p.l10_avg} vs L5 ${p.l5_avg})</span>
        </div>
        <div class="mut" style="font-size:11.5px">Workload: <b>${p.min_l5||p.min_proj}m L5</b> (${p.min_delta>=0?"+":""}${p.min_delta}m vs Szn) · Opp DvP: <b>#${p.dvp_szn}</b></div>
      </div>`).join("")}
    </div>
  </div>`:""}
  ${F.strkSub==="sgp"?`<div class="card">
    <h3>🔗 NBA Same-Game Parlays (This Season Only)</h3>
    <div class="mut" style="font-size:12px;margin-bottom:10px">Every leg uses this season’s games only, on the player’s current team and in tonight’s role (starter or bench). Our projection and the median both have to clear the line, and our chance has to beat the best available price. Correlation is measured from games the two players played together; pairs from opposing teams get no boost.</div>
    <div class="grid">
      ${SGP.map(s=>`<div class="gm-card" style="background:var(--panel2);border-color:#2c5282">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div><b>${E(s.matchup)}</b> · <span style="color:var(--acc)">${E(s.corr_type)}</span></div>
          <span class="badge spot">ρ ${E(s.corr_r)} · Fair ${am(s.fair_odds)} (${s.combined_prob}%)</span>
        </div>
        <div class="mut" style="font-size:11px;color:#86efac">✓ ${E(s.cannibalization_check)}</div>
        ${s.script_thesis?`<div style="background:rgba(11,15,23,.65);border:1px solid rgba(63,169,255,.3);border-radius:7px;padding:6px 8px;font-size:11.5px;color:#cbd5e1"><b>Pace &amp; style:</b> ${E(s.script_thesis)}</div>`:""}
        ${s.legs.map((l,i)=>`<div style="border-top:1px solid var(--line);padding-top:6px;display:flex;justify-content:space-between;align-items:center;font-size:12.5px">
          <div><b>Leg ${i+1}: <a class="plink" data-player-aid="${E(l.aid)}" data-player-mkt="${E(l.market)}" data-player-line="${E(l.line)}">${E(l.player)}</a></b> (${E(l.team)})<br><span class="mut" style="font-size:11px">${E(l.l10)} · ${E(l.role||"")} · ~${l.exp_min||l.min_l5||"—"} min · Proj ${l.proj} (Med ${l.median})${l.edge_pct!=null?` · Edge +${l.edge_pct}`:""}${l.outs&&l.outs.length?` · Out tonight: ${E(l.outs.join(", "))}`:""}</span></div>
          <div style="text-align:right"><b>Over ${l.line} ${E(l.mk_short)}</b><br><span class="up" style="font-size:11.5px">${am(l.odds)} (${E(l.book)})</span></div>
        </div>`).join("")}
      </div>`).join("")}
    </div>
  </div>`:""}`;
}


function renderLowHurdles(){
 setTimeout(()=>window.mountAlternateHurdles(document.getElementById('alternate-hurdles'),'nba'),0);
 return '<div class="card" id="alternate-hurdles"></div>';
}


function renderTeams(){

  const T=Object.values(D.teams||{});
  const flt=T.filter(t=>!F.tmConf||t.conf===F.tmConf).sort((a,b)=>{
    const k=F.tmSort;
    if(k==="drtg")return a.drtg-b.drtg;
    return (b[k]||0)-(a[k]||0);
  });
  return `<div class="ctl-bar">
    <span style="font-weight:800">📊 30-Team Efficiency, Four-Factors, Pace &amp; Rest Splits</span>
    <div class="pills">
      ${[["","All 30 Teams"],["East","Eastern Conference"],["West","Western Conference"]].map(x=>`<button type="button" data-tm-conf="${x[0]}" class="${F.tmConf===x[0]?"on":""}">${x[1]}</button>`).join("")}
    </div>
    <select id="f-tm-sort" style="margin-left:auto">
      <option value="net" ${F.tmSort==="net"?"selected":""}>Sort: Net Rating</option>
      <option value="ortg" ${F.tmSort==="ortg"?"selected":""}>Sort: Offensive Rating (OffRtg)</option>
      <option value="drtg" ${F.tmSort==="drtg"?"selected":""}>Sort: Defensive Rating (DefRtg)</option>
      <option value="pace" ${F.tmSort==="pace"?"selected":""}>Sort: Tempo / Pace</option>
      <option value="bpi" ${F.tmSort==="bpi"?"selected":""}>Sort: Power Index</option>
    </select>
  </div>
  <div class="card" style="padding:0">
    <div class="tw">
      <table>
        <thead>
          <tr>
            <th class="l-al">#</th>
            <th class="l-al">Team</th>
            <th>26-27 / Proj W-L</th>
            <th>Net Rtg</th>
            <th>OffRtg</th>
            <th>DefRtg</th>
            <th>Pace</th>
            <th>PPG / Opp PPG</th>
            <th>3PM/g</th>
            <th>TOV%</th>
            <th>FTR</th>
            <th>Home / Away Net</th>
            <th>0d B2B / 2+d Rest Net</th>
            <th>Playoffs / Title</th>
          </tr>
        </thead>
        <tbody>
          ${flt.map((t,i)=>`<tr>
            <td class="l-al">${i+1}</td>
            <td class="l-al"><img src="${E(t.logo)}" width="20" height="20" style="vertical-align:middle;margin-right:6px" alt=""><b>${E(t.team)}</b> <span class="mut">${E(t.name)}</span></td>
            <td><b>${E(t.record_26)}</b> <span class="mut">(${E(t.proj_wl)})</span></td>
            <td class="${t.net>=0?'up':'dn'}"><b>${sg(t.net)}</b> <span class="mut">#${t.net_rk}</span></td>
            <td><b>${t.ortg}</b> <span class="mut">#${t.ortg_rk}</span></td>
            <td><b>${t.drtg}</b> <span class="mut">#${t.drtg_rk}</span></td>
            <td><b>${t.pace}</b> <span class="mut">#${t.pace_rk}</span></td>
            <td>${t.ppg} / ${t.oppg}</td>
            <td>${t.tpm_g}</td>
            <td>${t.tov_pct}%</td>
            <td>${t.ftr}%</td>
            <td><span class="${t.home_net>=0?'up':'dn'}">${sg(t.home_net)}</span> / <span class="${t.away_net>=0?'up':'dn'}">${sg(t.away_net)}</span></td>
            <td><span class="${t.b2b_net>=0?'up':'dn'}">${sg(t.b2b_net)}</span> / <span class="${t.rest_net>=0?'up':'dn'}">${sg(t.rest_net)}</span></td>
            <td><b>${E(t.playoffs)}</b> · <span class="mut">${E(t.title)}</span></td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>
  </div>`;
}

// Names rendered after the hub itself (High Hurdles notes, SL Score results) get the same profile links.
let LATE_MO=null, LATE_T=null;
function watchLateNames(out){
  if(LATE_MO||!out||typeof MutationObserver!=="function")return;
  LATE_MO=new MutationObserver(muts=>{
    if(!muts.some(m=>m.addedNodes&&m.addedNodes.length))return;
    clearTimeout(LATE_T);
    LATE_T=setTimeout(()=>{try{NBAHubProfiles.wire(out);document.querySelectorAll("dialog.lhx-dialog").forEach(d=>NBAHubProfiles.wire(d));}catch(_){}},120);
  });
  LATE_MO.observe(out,{childList:true,subtree:true});
  if(typeof MutationObserver==="function"){const bm=new MutationObserver(muts=>{if(muts.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&n.matches&&n.matches("dialog.lhx-dialog")))){clearTimeout(LATE_T);LATE_T=setTimeout(()=>{try{document.querySelectorAll("dialog.lhx-dialog").forEach(d=>NBAHubProfiles.wire(d));}catch(_){}},120);}});bm.observe(document.body,{childList:true});}
}

function render(){
  document.documentElement.classList.toggle("lhx-active",TAB==="lowhurdles");
  if(!D)return;
  document.querySelectorAll("#hub-tabs button").forEach(b=>b.classList.toggle("on",b.dataset.tab===TAB));
  const out=document.getElementById("hub-out");
  if(!out)return;
  if(TAB==="slate")out.innerHTML=renderSlate();
  else if(TAB==="props")out.innerHTML=renderProps();
  else if(TAB==="rotations")out.innerHTML=renderRotations();
  else if(TAB==="dvp")out.innerHTML=renderDvP();
  else if(TAB==="streaks")out.innerHTML=renderStreaks();
  else if(TAB==="lowhurdles")out.innerHTML=renderLowHurdles();
  else if(TAB==="highhurdles"){out.innerHTML='<div id="nba-hh"></div>';window.NBAHH&&window.NBAHH.render(document.getElementById("nba-hh"))}
  else if(TAB==="teams")out.innerHTML=renderTeams();

  NBAHubProfiles.wire(out);
  watchLateNames(out);

  const fq=document.getElementById("f-q");
  if(fq)fq.oninput=e=>{F.q=e.target.value;render()};
  const fg=document.getElementById("f-game");
  if(fg)fg.onchange=e=>{F.game=e.target.value;render()};
  const ft=document.getElementById("f-team");
  if(ft)ft.onchange=e=>{F.team=e.target.value;render()};
  const fm=document.getElementById("f-mkt");
  if(fm)fm.onchange=e=>{F.mkt=e.target.value;render()};
  const fr=document.getElementById("f-rot-tm");
  if(fr)fr.onchange=e=>{F.rotTeam=e.target.value;render()};
  const fts=document.getElementById("f-tm-sort");
  if(fts)fts.onchange=e=>{F.tmSort=e.target.value;render()};
}

document.addEventListener("visibilitychange",()=>{if(!document.hidden&&D){loadLiveProps().then(()=>{if(TAB==="slate")render();scheduleLiveProps()})}});
document.addEventListener("click",e=>{
  const tb=e.target.closest("#hub-tabs button[data-tab]");
  if(tb){TAB=tb.dataset.tab;render();return}
  const sp=e.target.closest("[data-spot]");
  if(sp){F.spot=sp.dataset.spot;render();return}
  const dw=e.target.closest("[data-dvp-win]");
  if(dw){F.dvpWin=dw.dataset.dvpWin;render();return}
  const ds=e.target.closest("[data-dvp-st]");
  if(ds){F.dvpStat=ds.dataset.dvpSt;render();return}
  const dso=e.target.closest("[data-dvp-sort]");
  if(dso){
    const k=dso.dataset.dvpSort;
    if(F.dvpSort===k)F.dvpDir*=-1;
    else{F.dvpSort=k;F.dvpDir=1}
    render();return;
  }
  const ss=e.target.closest("[data-strk-sub]");
  if(ss){F.strkSub=ss.dataset.strkSub;render();return}
  const tc=e.target.closest("[data-tm-conf]");
  if(tc){F.tmConf=tc.dataset.tmConf;render();return}
  const dp=e.target.closest("[data-day]");
  if(dp){F.day=dp.dataset.day;F.game="";renderKPIs();render();return}
  const ts=e.target.closest("[data-toggle-script]");
  if(ts){const id=ts.dataset.toggleScript;if(openScripts.has(id))openScripts.delete(id);else openScripts.add(id);render();return}
  const jg=e.target.closest("[data-jump-game]");
  if(jg){e.preventDefault();jumpToGame(jg.dataset.jumpGame);return}
  const pl=e.target.closest("[data-player-aid]");
  if(pl){e.preventDefault();NBAHubProfiles.openPlayer(pl.dataset.playerAid,pl.dataset.playerMkt,pl.dataset.playerLine);return}
  const tm=e.target.closest("[data-team]");
  if(tm){e.preventDefault();NBAHubProfiles.openTeam(tm.dataset.team);return}
});

loadHub().then(async()=>{
  await NBAHubProfiles.init(D);
  if(location.hash==="#dvp")TAB="dvp";
  else if(location.hash==="#rotations")TAB="rotations";
  else if(location.hash==="#props")TAB="props";
  else if(location.hash==="#streaks")TAB="streaks";
  else if(location.hash==="#low-hurdles"||location.hash==="#lowhurdles")TAB="lowhurdles";
  else if(location.hash==="#teams")TAB="teams";
  else if(location.hash==="#high-hurdles"||location.hash==="#highhurdles"||location.hash==="#stars")TAB="highhurdles";
  renderKPIs();
  render();
  pollNbaScores();
  loadLiveProps().then(()=>{if(TAB==="slate")render();scheduleLiveProps()});
  const pm=/^#player=(\d+)$/.exec(location.hash||"");
  if(pm&&window.NBAHubProfiles)window.NBAHubProfiles.openPlayer(pm[1]);
});
// Matchup links inside the profile drawer jump to that game's card on the slate.
function showMatchup(game,team){
  if(!D)return;
  const g=(D.slate||[]).find(x=>String(x.id)===String(game))||(team?(D.slate||[]).find(x=>x.home===team||x.away===team):null);
  if(!g)return;
  TAB="slate";F.game="";F.team="";F.q="";
  if(F.day!=="all"&&(F.day==="live"||etDay(g.time)!==F.day))F.day=etDay(g.time)||"all";
  renderKPIs();render();
  const card=document.querySelector(`.gm-card[data-nba-game="${CSS.escape(String(g.id))}"]`);
  if(card){card.scrollIntoView({behavior:"smooth",block:"center"});card.classList.remove("nba-game-focus");void card.offsetWidth;card.classList.add("nba-game-focus");}
}
document.addEventListener("nba-hub:matchup",e=>showMatchup(e.detail&&e.detail.game,e.detail&&e.detail.team));

function jumpToGame(gid){
  const g=(D&&D.slate||[]).find(x=>x.id===gid);
  if(g&&F.day!=="all"&&etDay(g.time)!==F.day)F.day=etDay(g.time);
  F.game=gid;TAB="props";renderKPIs();render();
  const scrollCtl=()=>{
    const el=document.getElementById("props-ctl-bar")||document.getElementById("hub-tabs");
    if(el&&typeof el.scrollIntoView==="function")el.scrollIntoView({behavior:"auto",block:"start"});
  };
  requestAnimationFrame(scrollCtl);
  const slc=document.querySelector("#hub-out .slcard");
  if(slc&&typeof MutationObserver==="function"){
    const mo=new MutationObserver(()=>{scrollCtl();mo.disconnect();});
    mo.observe(slc,{childList:true,subtree:true});
    setTimeout(()=>mo.disconnect(),1500);
  }
}
window.NBAHubJumpToGame=jumpToGame;
})();
