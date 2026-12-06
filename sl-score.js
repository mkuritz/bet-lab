/* SL Score for NBA props (Bet Lab + NBA Hub). Additive module: reads data/sl_score_nba.json and decorates existing rows.
   - pill on NBA prop rows (tap for the breakdown), "Top SL Score props" card, collapsible results.
   - never edits existing scores, rankings, Top 10, Top Plays, Star Watch or validation. If the file is missing, the page is unchanged. */
(function(){
if(window.SLScore)return;
const URL_='data/sl_score_nba.json';
const css=`
.slp{display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:2px 8px 2px 6px;border-radius:999px;border:1px solid var(--line,#243049);background:#0b1220;color:var(--mut,#8b97b0);font:800 11px/1.25 system-ui,sans-serif;white-space:nowrap;cursor:pointer;vertical-align:middle}
.slp i{font-style:normal;font-size:9.5px;letter-spacing:.06em;opacity:.8}
.slp em{font-style:normal;font-size:10px;padding:0 4px;border-radius:5px;background:rgba(255,255,255,.07)}
.slp.a{color:#53e3a6;border-color:rgba(83,227,166,.55);background:rgba(83,227,166,.12)}
.slp.b{color:#7cc4ff;border-color:rgba(63,169,255,.5);background:rgba(63,169,255,.1)}
.slp.c{color:#f5c451;border-color:rgba(245,196,81,.45);background:rgba(245,196,81,.08)}
.slp:hover,.slp:focus-visible{outline:none;border-color:var(--acc2,#3fa9ff)}
.slp[aria-expanded=true]{box-shadow:0 0 0 2px rgba(63,169,255,.35)}
tr.slx>td{background:var(--panel2,#182135);padding:10px 12px;border-bottom:1px solid var(--line,#243049);white-space:normal}
.slcard:not([data-sl-done]){display:none}
.slcard{grid-column:1/-1;min-width:0;box-sizing:border-box;width:100%;max-width:100%;margin:0 0 14px;padding:14px;border-radius:16px;border:1px solid rgba(63,169,255,.35);background:linear-gradient(180deg,rgba(63,169,255,.07),rgba(18,24,38,.9));color:var(--txt,#e6ebf5);font-family:system-ui,sans-serif}
.slcard h3{margin:0;font-size:16px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.slcard .sub{margin:4px 0 10px;font-size:12px;color:var(--mut,#8b97b0);line-height:1.45}
.slcard .cnt{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}
.slcard .cnt span{font:700 11px/1.3 system-ui;padding:3px 8px;border-radius:99px;border:1px solid var(--line,#243049);background:#0b1220;color:var(--mut,#8b97b0)}
.slcard .cnt span b{color:var(--txt,#e6ebf5)}
.slr{border:1px solid var(--line,#243049);border-radius:12px;background:#0b1220;margin:0 0 6px;overflow:hidden}
.slr>summary{list-style:none;display:grid;grid-template-columns:22px minmax(0,1fr) auto auto 14px;gap:8px;align-items:center;padding:8px 10px;cursor:pointer}
.slr>summary::-webkit-details-marker{display:none}
.slr>summary::after{content:"▾";color:var(--mut,#8b97b0);font-size:11px;grid-column:5}
.slr[open]>summary::after{content:"▴"}
.slr .rk{font:800 11px system-ui;color:var(--mut,#8b97b0)}
.slr .who{min-width:0}
.slr .who b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.slr .who small{display:block;color:var(--mut,#8b97b0);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.slr .px{font:800 12px system-ui;text-align:right;white-space:nowrap}
.slr .px small{display:block;font-weight:600;color:var(--mut,#8b97b0);font-size:10px}
.slr .px .slest{color:#f5c451}
.slr .slp{margin:0}
.slb{padding:4px 12px 12px;font-size:12px;line-height:1.5;color:var(--txt,#e6ebf5)}
.slb .why{margin:2px 0 8px;font-size:12.5px}
.slb .chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}
.slb .chips span{padding:3px 8px;border-radius:8px;background:var(--panel2,#182135);border:1px solid var(--line,#243049);font-size:11px;color:var(--mut,#8b97b0)}
.slb .chips span b{color:var(--txt,#e6ebf5)}
.slb .bar{display:grid;grid-template-columns:118px 1fr 40px;gap:8px;align-items:center;margin:3px 0;font-size:11px;color:var(--mut,#8b97b0)}
.slb .bar div{height:6px;border-radius:4px;background:rgba(255,255,255,.07);position:relative;overflow:hidden}
.slb .bar div i{position:absolute;top:0;bottom:0;border-radius:4px}
.slb .bar div i.pos{left:50%;background:#53e3a6}
.slb .bar div i.neg{right:50%;background:#ff5d6c}
.slb .bar span:last-child{text-align:right;color:var(--txt,#e6ebf5)}
tr.slx .slb{position:sticky;left:12px;width:min(720px,calc(100vw - 280px));box-sizing:border-box;padding-left:0}
@media(max-width:700px){tr.slx .slb{width:calc(100vw - 56px)}}
.slb .note{margin-top:8px;font-size:11px;color:var(--mut,#8b97b0)}
.slb .note.warn{color:#f5c451}
.slcard .ctl{display:flex;align-items:center;gap:8px;margin:8px 0 2px;font-size:12px;color:var(--mut,#8b97b0);flex-wrap:wrap}
.slcard .ctl label{display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.slres{min-width:0;overflow-x:auto;margin-top:10px;border:1px solid var(--line,#243049);border-radius:12px;background:#0b1220}
.slres>summary{padding:9px 12px;cursor:pointer;font:800 12.5px system-ui;color:var(--txt,#e6ebf5)}
.slres .in{padding:0 12px 12px;font-size:12px;color:var(--mut,#8b97b0);line-height:1.5}
.slres table{width:100%;border-collapse:collapse;margin:6px 0 8px;font-size:11.5px}
.slres th,.slres td{text-align:right;padding:4px 6px;border-bottom:1px solid var(--line,#243049)}
.slres th:first-child,.slres td:first-child{text-align:left}
.slres th{color:var(--mut,#8b97b0);font-weight:700}
.slres td{color:var(--txt,#e6ebf5)}
.slempty{padding:10px;border:1px dashed var(--line,#243049);border-radius:10px;font-size:12px;color:var(--mut,#8b97b0)}
@media(max-width:560px){.slr>summary{grid-template-columns:18px minmax(0,1fr) auto 12px}.slr>summary .slp{grid-column:2;grid-row:2;justify-self:start}.slr>summary::after{grid-column:4;grid-row:1}.slb .bar{grid-template-columns:92px 1fr 36px}}
`;
const st=document.createElement("style");st.textContent=css;document.head.appendChild(st);

const MIN=70;let SL=null,incEst=false,mo=null,timer=0;
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const key=(g,a,m,l)=>{l=+l;return g+"|"+a+"|"+m+"|"+(Number.isInteger(l)?l.toFixed(1):String(l))};
const band=s=>s>=90?"a":s>=80?"b":s>=70?"c":"d";
const am=n=>{if(n==null||isNaN(+n))return"–";n=Math.round(+n);return n>0?"+"+n:String(n).replace("-","−")};
const SIDE={O:"Over",U:"Under"};
const GL={"Engine read":"Board score read","Market type":"Prop type","Market":"Price and line","Role/injuries":"Role and injuries","Coaching/rotation":"Coaching and rotation","Game script":"Game script"};
const WHY={started:"the game has started","trap filter":"the fake-out trap check flags it",hold:"it is on hold pending a lineup check","no time":"no start time"};
function whyNot(no){if(!no)return"";if(no.indexOf("tagged")===0){const t=no.split(": ")[1];return"Tagged"+(t?" "+t:"")+": it stays on the board with its tag and the pill, and is kept off the card"}return"Left off the card: "+(WHY[no]||no)}
function etTime(iso){try{const d=new Date(iso);const n=new Date();const f=x=>x.toLocaleDateString("en-US",{timeZone:"America/New_York"});const t=d.toLocaleTimeString("en-US",{timeZone:"America/New_York",hour:"numeric",minute:"2-digit"});return(f(d)===f(n)?"":d.toLocaleDateString("en-US",{timeZone:"America/New_York",weekday:"short"})+" ")+t+" ET"}catch(e){return""}}
function get(g,a,m,l){return SL&&SL.rows[key(g,a,m,l)]||null}
function pill(k,r,btn){const t=`<i>SL</i>${Math.round(+r.s)||0}<em>${r.sd==="U"?"U":"O"}</em>`;const ttl=`SL Score ${Math.round(r.s)}: ${SIDE[r.sd]} ${r.l}. Tap for the breakdown`;
  return btn?`<button type="button" class="slp ${band(r.s)}" data-slk="${E(k)}" aria-expanded="false" title="${E(ttl)}">${t}</button>`:`<span class="slp ${band(r.s)}" title="${E(ttl)}">${t}</span>`}
function breakdown(k,r){
  const fair=r.v!=null?r.p-r.v:null;
  const px=r.px==null?"no price":`${r.est?"":(r.pb||"Book A")+" "}${am(r.px)}${r.est?" (estimated)":""}`;
  const mx=Math.max(1,...r.g.map(x=>Math.abs(x[1])));
  const bars=r.g.map(([n,v])=>`<div class="bar"><span>${E(GL[n]||n)}</span><div><i class="${v>=0?"pos":"neg"}" style="width:${Math.min(50,Math.abs(v)/mx*50).toFixed(0)}%"></i></div><span>${v>0?"+":""}${v.toFixed(1)}</span></div>`).join("");
  return `<div class="slb"><div class="why"><b>${E(SIDE[r.sd])} ${E(r.l)} ${E(r.m)}.</b> ${E(r.r||"")}</div>
  <div class="chips"><span>Hit chance <b>${(r.p*100).toFixed(1)}%</b></span>${fair!=null?`<span>Price implies <b>${(fair*100).toFixed(1)}%</b></span><span>Edge <b>${r.v>0?"+":""}${(r.v*100).toFixed(1)} pts</b></span>`:`<span>Price implies <b>–</b></span>`}<span>${E(px)}</span>${r.old!=null?`<span>Existing board score <b>${E(Math.round(+r.old))}/99</b> (unchanged)</span>`:""}</div>
  <div style="font-size:11px;color:var(--mut,#8b97b0);margin-bottom:3px">What moved this score (points of hit chance)</div>${bars}
  ${r.est?`<div class="note warn">No real Under price captured yet for this prop. The price shown is estimated from the Over price and the usual hold, so treat the edge as a guess until a real quote posts.</div>`:""}
  ${!r.ok?`<div class="note">${E(whyNot(r.no))}</div>`:""}
  <div class="note">SL Score is the share of past props whose side had a lower hit chance than this one. A price worse than the fair number caps it at 69. It is a research ranking, not a guarantee.</div></div>`}
function liveBlock(k){ // recheck against live Bet Lab rows when present (tag, hold, trap, started)
  try{if(typeof sport!=="undefined"&&sport==="nba"&&typeof rows!=="undefined"){const p=k.split("|");const r=rows.find(x=>x.game==p[0]&&x.aid==p[1]&&x.market==p[2]&&+x.line===+p[3]);
    if(r){if(r.unav||r.status_tag||r.lineup_status)return"tagged";const v=r.spot&&r.spot.verdict;if(v==="fakeout"||v==="hold")return v}}}catch(e){}return null}
function pick(inc){
  const now=Date.now(),all=[];let nReal=0,nEst=0,nTag=0;
  for(const k in SL.rows){const r=SL.rows[k];
    if(r.no&&r.no.indexOf("tagged")===0)nTag++;
    if(!r.ok||r.s<MIN||Date.parse(r.tm)<=now||liveBlock(k))continue;
    if(r.est){nEst++;if(!inc)continue}else nReal++;
    all.push([k,r])}
  all.sort((a,b)=>b[1].s-a[1].s||b[1].p-a[1].p);
  const mk={},pl={},out=[];
  for(const x of all){const r=x[1];if((mk[r.m]||0)>=2||pl[r.n])continue;mk[r.m]=(mk[r.m]||0)+1;pl[r.n]=1;out.push(x);if(out.length===10)break}
  return{out,nReal,nEst,nTag,pool:all.length}}
function results(){
  const R=SL.record;let h=`<details class="slres"><summary>Results: live record and backtest</summary><div class="in">`;
  const Lv=SL.live;
  if(Lv&&Lv.graded>0){
    const u=+Lv.units||0;
    h+=`<div><b style="color:var(--txt,#e6ebf5)">Live record</b> (since ${E(Lv.since)}; card logged before each tip-off, graded after the game): <b style="color:var(--txt,#e6ebf5)">${+Lv.w}-${+Lv.l}</b>${Lv.p?`, ${+Lv.p} push${Lv.p>1?"es":""}`:""}${Lv.v?`, ${+Lv.v} void (did not play)`:""} · hit rate ${Lv.hit!=null?(+Lv.hit)+"%":"–"} · <b style="color:${u>=0?"#53e3a6":"#ff5d6c"}">${u>0?"+":""}${u.toFixed(2)}u</b> at real prices, 1u per leg.</div>`;
    const RL={W:"✅",L:"❌",P:"➖",V:"void"};
    h+=`<table><tr><th>Night</th><th>W-L</th><th>Units</th></tr>${Lv.nights.slice().reverse().map(n=>`<tr><td>${E(n.date.slice(5))}</td><td>${+n.w}-${+n.l}${n.p?" ("+(+n.p)+"P)":""}${n.v?" ("+(+n.v)+"V)":""}</td><td>${(+n.u>0?"+":"")+(+n.u).toFixed(2)}</td></tr>`).join("")}</table>`;
    const last=Lv.nights[Lv.nights.length-1];
    if(last)h+=`<div style="margin-bottom:6px">${E(last.date)}: ${last.legs.map(g=>`${E(g.n)} ${g.sd==="U"?"U":"O"}${E(g.l)} ${E(g.m)} ${g.r?RL[g.r]||"":"pending"}${g.a!=null?" ("+E(g.a)+")":""}`).join(" · ")}</div>`;
  } else {
    h+=`<div><b style="color:var(--txt,#e6ebf5)">Live record:</b> ${Lv&&Lv.logged?`${+Lv.logged} card legs logged before tip-off so far, none graded yet.`:"starts at launch."} Every card is logged before tip-off and graded after the games, so nothing here can be edited later.</div>`;
  }
  if(!R)return h+`</div></details>`;
  const old=R.old_bands||[];
  h+=`<div style="margin-top:8px"><b style="color:var(--txt,#e6ebf5)">Backtest (separate from the live record), ${E(R.window)}</b> (${R.n.toLocaleString()} NBA props, each scored only with data available before tip-off)</div>`;
  h+=`<table><tr><th>SL Score</th><th>Props</th><th>Hit rate</th><th>Existing /99</th></tr>`;
  const ord=["90+","80-89","70-79","<70"];
  for(const b of ord){const x=R.bands.find(y=>y.band===b),o=old.find(y=>y.band===b);if(x)h+=`<tr><td>${E(b)}</td><td>${x.n}</td><td>${x.hit}%</td><td>${o?o.hit+"% ("+o.n+")":"–"}</td></tr>`}
  h+=`</table>`;
  const c=R.card;h+=`<div>Top 10 per night (max 2 per market, 1 per player, tagged and trap-flagged props left off): <b style="color:var(--txt,#e6ebf5)">${c.total} of ${c.legs}</b> hit (${Math.round(100*c.total/c.legs)}%), against ${c.old} of ${c.legs} for the existing top 10 on the same nights. Nightly: ${R.nights.map(n=>`${n.date.slice(5)} ${n.all}/10`).join(", ")}.</div>`;
  h+=`<div style="margin-top:6px">Unders in the backtest use estimated prices, so the hit rate is the cleaner measure. It is a short window (${R.nights.length} nights), so read it as a preview, not a track record.</div></div></details>`;return h}
function cardInner(){
  const P=pick(incEst),rowsH=P.out.map(([k,r],i)=>{
    const px=r.px==null?`<b>–</b>`:`<b class="${r.est?"slest":""}">${am(r.px)}</b><small>${r.est?"est. price":E(r.pb||"Book A")}</small>`;
    return `<details class="slr"><summary><span class="rk">${i+1}</span><span class="who"><b>${E(r.n)}</b><small>${SIDE[r.sd]} ${E(r.l)} ${E(r.m)} · ${E(r.t)} vs ${E(r.o)} · ${E(etTime(r.tm))}</small></span><span class="px">${px}</span>${pill(k,r,false)}</summary>${breakdown(k,r)}</details>`}).join("");
  return `<h3>🎯 Top SL Score props <span class="slp a" style="margin:0"><i>NBA</i></span></h3>
  <div class="sub">Up to ten NBA props whose side has the best hit chance for the price, SL Score 70 or higher. Tap a row for the breakdown. Max 2 per market and 1 per player. Players on injury report stay on the board with their tag but are kept off this card.</div>
  <div class="cnt"><span><b>${P.pool}</b> eligible</span><span><b>${P.nReal}</b> with real prices</span><span><b>${P.nEst}</b> unders with estimated prices ${incEst?"included":"held back"}</span>${P.nTag?`<span><b>${P.nTag}</b> tagged, kept off the card</span>`:""}</div>
  ${rowsH||`<div class="slempty">No eligible props right now.</div>`}
  <div class="ctl"><label><input type="checkbox" data-sl-est ${incEst?"checked":""}> Include unders with estimated prices (${P.nEst})</label></div>
  ${results()}`}
function fill(el){el.innerHTML=cardInner();el.dataset.slDone="1"}
function decorate(){
  if(!SL)return;
  if(mo)mo.disconnect();
  try{
    // Bet Lab table rows
    if(typeof sport!=="undefined"&&sport==="nba"&&typeof rows!=="undefined"){
      document.querySelectorAll("#tb tr[data-i]:not([data-sl])").forEach(tr=>{tr.dataset.sl="1";const r=rows[+tr.dataset.i];if(!r)return;const k=key(r.game,r.aid,r.market,r.line),s=SL.rows[k];
        const td=tr.querySelector("td");if(s&&td)td.insertAdjacentHTML("beforeend",pill(k,s,true))});
      // dashboard card after the NBA Hub Command Center card
      const d=document.getElementById("dash");
      if(d&&!d.hidden){const hc=d.querySelector(".bl-nba-hub-card");let c=d.querySelector(".slcard");if(!c){const a=hc||d.firstElementChild;if(a){c=document.createElement("div");c.className="slcard";c.dataset.slMode="lab";a.after(c)}}else if(hc&&c.previousElementSibling!==hc)hc.after(c)}
    }
    // NBA Hub rows (cells rendered with data-slk-cell)
    document.querySelectorAll("[data-slk-cell]:not([data-sl])").forEach(td=>{td.dataset.sl="1";const k=td.dataset.slkCell,s=SL.rows[k];if(s)td.innerHTML=pill(k,s,true)});
    document.querySelectorAll(".slcard:not([data-sl-done])").forEach(fill);
  }finally{if(mo)mo.observe(document.body,{childList:true,subtree:true})}
}
function schedule(){if(timer)return;timer=setTimeout(()=>{timer=0;decorate()},80)}
function onMut(ms){for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1&&!(n.classList&&(n.classList.contains("slx"))))return schedule()}
document.addEventListener("click",e=>{
  const est=e.target.closest&&e.target.closest("[data-sl-est]");
  if(est){incEst=est.checked;document.querySelectorAll(".slcard").forEach(fill);return}
  const b=e.target.closest&&e.target.closest("button.slp");if(!b)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  const k=b.dataset.slk,r=SL&&SL.rows[k],tr=b.closest("tr");if(!r||!tr)return;
  const nx=tr.nextElementSibling;
  if(nx&&nx.classList.contains("slx")&&nx.dataset.slk===k){nx.remove();b.setAttribute("aria-expanded","false");return}
  document.querySelectorAll("tr.slx").forEach(x=>{const p=x.previousElementSibling;const pb=p&&p.querySelector("button.slp");if(pb)pb.setAttribute("aria-expanded","false");x.remove()});
  const n=document.createElement("tr");n.className="slx";n.dataset.slk=k;const cols=tr.children.length;n.innerHTML=`<td colspan="${cols}">${breakdown(k,r)}</td>`;
  if(mo)mo.disconnect();tr.after(n);if(mo)mo.observe(document.body,{childList:true,subtree:true});b.setAttribute("aria-expanded","true")
},true);
fetch(URL_+"?v="+Math.floor(Date.now()/180000)).then(r=>r.ok?r.json():null).then(j=>{
  if(!j||!j.rows)return;SL=j;window.SLScore.ready=true;
  mo=new MutationObserver(onMut);decorate();mo.observe(document.body,{childList:true,subtree:true});
  window.dispatchEvent(new Event("slscore:ready"))}).catch(e=>{try{console.error("sl-score",e)}catch(_){}});
window.SLScore={ready:false,key,get,pick:()=>SL&&pick(incEst),refresh:schedule,run:decorate,data:()=>SL};
})();
