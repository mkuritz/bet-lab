/* NFL Command Center (Bet Lab tab): interactive weekly scouting cards + graded results.
   Data: data/nfl_command_center.json (built each NFL refresh) + data/nfl_status.json overlay. */
(function(){
"use strict";
var V=Math.floor(Date.now()/3e5),D=null,HIST=null,OLDW={},resOpen=false,wkOpen={},TOPW=null,ST={},cur=0,dir="",selPos={},showAll={},statIx={},thrIx={},openPl={},tip=null;
var filt={team:"",pos:"",m:"",sort:"kick"};
var BAD=/^(out|doubtful|injured reserve|ir|suspension|suspended|physically unable to perform|pup|non-football injury|nfi)$/i;
var POSN={QB:"QB pass + rush yards",RB:"RB rush + rec yards",WR:"WR yards",TE:"TE yards"};
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function J(u){return fetch(u,{cache:"no-store"}).then(function(r){if(!r.ok)throw r.status;return r.json()})}
function N(s){return String(s||"").toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g,"").replace(/[^a-z]/g,"")}
function ord(n){var s=n%100;return n+(s>=11&&s<=13?"th":({1:"st",2:"nd",3:"rd"})[n%10]||"th")}
function am(p){return p==null?"":p>0?"+"+p:"\u2212"+Math.abs(p)}
function T(t){return(D.teams||{})[t]||{place:t,nick:t,c1:"#334155",c2:"#64748b"}}
function hx(c){c=String(c||"#888").replace("#","");if(c.length==3)c=c.replace(/./g,"$&$&");var n=parseInt(c,16);return[n>>16&255,n>>8&255,n&255]}
function lum(c){var a=hx(c).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*a[0]+.7152*a[1]+.0722*a[2]}
function mix(c,w,k){var a=hx(c),b=hx(w);return"rgb("+a.map(function(v,i){return Math.round(v+(b[i]-v)*k)}).join(",")+")"}
function rgba(c,a){var x=hx(c);return"rgba("+x.join(",")+","+a+")"}
function acc(t){var m=T(t),a=m.c1,b=m.c2,l1=lum(a),l2=lum(b),c=l1>=.09?a:(l2>l1&&l2>=.09&&l2<.9?b:a),l=lum(c);return l<.09?mix(c,"#ffffff",.55):l<.16?mix(c,"#ffffff",.3):c}
function badge(t,big){var m=T(t);return'<span class="ncc-b'+(big?" lgb":"")+'" style="background:linear-gradient(135deg,'+E(m.c1)+','+E(mix(m.c1,m.c2,.55))+')" aria-hidden="true">'+E(t)+'</span>'}
function isBad(s){return BAD.test(String(s||"").trim())}
function stat(team,name){return ST[team+"|"+N(name)]}
function fmtD(d){if(!d)return"";var x=new Date(d+"T12:00:00");return isNaN(x)?d:x.toLocaleDateString("en-US",{month:"short",day:"numeric"})}
function hitTxt(m,thr,h,n,strk){var lab=({ "Passing Yards":"pass yds","Rushing Yards":"rush yds","Receiving Yards":"rec yds","Receptions":"catches","Rushing Plus Receiving Yards":"rush + rec yds","Passing Touchdowns":"pass TDs","Carries":"carries","Pass Completions":"completions","Anytime TD":"TD"})[m]||"";
  if(m=="Anytime TD")return strk>=n?"A TD in "+n+" straight games":"A TD in "+h+" of "+n+" games";
  var t=thr+"+ "+lab;return strk==n?t+" in "+n+" straight games":t+" in "+h+" of "+n+" games"+(strk>=3?" · "+strk+" straight":"")}
function useStat(x,k){var list=x.stats||[],ix=(statIx[k]||0)%Math.max(list.length,1),s=list[ix];if(!s)return null;
  var alts=s.alts||[{thr:s.thr,price:s.price,book:s.book,posted:true}],ti=thrIx[k];if(ti==null)ti=alts.findIndex(function(a){return a.posted}) , ti=ti<0?0:ti;
  var alt=alts[ti%alts.length]||{thr:s.thr,price:s.price,book:s.book,posted:true},thr=alt.thr,vals=s.vals||[],hits=vals.map(function(v){return v.v>=thr}),h=hits.filter(Boolean).length,n=vals.length,strk=0;
  for(var i=hits.length-1;i>=0;i--){if(!hits[i])break;strk++}
  if(alts.length>8){var mid=s.thr,keep=alts.filter(function(a){return a.posted||Math.abs(a.thr-mid)<=20});if(keep.length>8)keep=keep.filter(function(a,i){return a.posted||i%2==0}).slice(0,8);alts=keep;if(ti>=alts.length)ti=alts.findIndex(function(a){return a.posted});if(ti<0)ti=0;alt=alts[ti]||alt;thr=alt.thr}
  return Object.assign({},s,{thr:thr,price:alt.price,book:alt.book,posted:!!alt.posted,h:h,n:n,streak:strk,txt:hitTxt(s.m,thr,h,n,strk),alts:alts,ti:ti%alts.length})}
function overlay(){(D.games||[]).forEach(function(g){if(g.started||g.final)return;var out=[],q=(g.q||[]).slice();
  (g.out||[]).forEach(function(o){var s=stat(o.team,o.name);if(s&&!isBad(s)){if(/questionable/i.test(s)&&!q.some(function(x){return N(x.name)==N(o.name)}))q.push({name:o.name,team:o.team,pos:o.pos})}else{if(s)o.st=/injured reserve|^ir$/i.test(s)?"IR":s;out.push(o)}});
  q=q.filter(function(x){var s=stat(x.team,x.name);if(s&&isBad(s)){if(!out.some(function(o){return N(o.name)==N(x.name)}))out.push({name:x.name,team:x.team,pos:x.pos,st:/injured reserve/i.test(s)?"IR":s});return false}return!s||/questionable/i.test(s)});
  (g.panels||[]).forEach(function(p){p.players=(p.players||[]).filter(function(x){var s=stat(p.off,x.name);if(s&&isBad(s)){if(!out.some(function(o){return N(o.name)==N(x.name)}))out.push({name:x.name,team:p.off,pos:x.pos,st:/injured reserve/i.test(s)?"IR":s});return false}x.q=s?/questionable/i.test(s):x.q;if(x.q&&!q.some(function(y){return N(y.name)==N(x.name)}))q.push({name:x.name,team:p.off,pos:x.pos});return true})});
  g.out=out;g.q=q})}
function slides(){return 1+(D.games||[]).length}
function hash(){var p=[];if(cur){p.push("g="+D.games[cur-1].id);var op=Object.keys(openPl)[0];if(op)p.push("p="+op.split(":").pop())}if(location.hash.indexOf("results")>=0&&!cur)p.push("results");
  try{history.replaceState(null,"",p.length?"#"+p.join("&"):(location.pathname+location.search))}catch(e){}}
function go(i,d){var n=slides();if(i<0||i>=n)return;dir=d||(i>cur?"r":"l");cur=i;if(i)openPl={};hash();draw();pill(true)}
function pill(sm){var st=ROOT.querySelector(".ncc-strip"),s=st&&st.querySelector(".on");if(!s)return;var x=s.offsetLeft-(st.clientWidth-s.offsetWidth)/2;try{st.scrollTo({left:Math.max(0,x),behavior:sm?"smooth":"auto"})}catch(e){st.scrollLeft=Math.max(0,x)}}
var ROOT;
function scoreline(g){var s=g.score;if(!s||s.away==null||s.home==null)return"";return E(g.away)+" "+s.away+" – "+s.home+" "+E(g.home)}
function head(){var n=slides();
 return'<div class="ncc-top"><div><div class="ncc-k">Bet Lab · NFL</div><h1 class="ncc-h1">'+E(D.label||"NFL Command Center")+'</h1></div><div class="ncc-nav"><button type="button" class="ncc-arrow" data-nav="-1" aria-label="Previous"'+(cur?"":" disabled")+'>‹</button><span class="ncc-count">'+(cur?cur+" / "+(n-1):"Overview")+'</span><button type="button" class="ncc-arrow" data-nav="1" aria-label="Next"'+(cur<n-1?"":" disabled")+'>›</button></div></div>'+
 '<div class="ncc-strip" role="tablist"><button type="button" class="ncc-pill'+(cur?"":" on")+'" data-go="0" role="tab" aria-selected="'+!cur+'">Overview</button>'+(D.games||[]).map(function(g,i){return'<button type="button" class="ncc-pill'+(cur==i+1?" on":"")+'" data-go="'+(i+1)+'" role="tab" aria-selected="'+(cur==i+1)+'"><span class="dot" style="background:'+E(acc(g.away))+'"></span>'+E(g.away)+(g.final?" "+((g.score&&g.score.away!=null)?g.score.away:"✓"):"")+' @ '+E(g.home)+(g.final&&g.score&&g.score.home!=null?" "+g.score.home:"")+'</button>'}).join("")+'</div>'}
function ovLine(g){if(g.final&&g.score)return'<b>'+scoreline(g)+'</b>'+(g.ov?' · <b>'+E(T(g.ov.def).nick)+' D</b> was '+E(g.ov.word)+' in '+E(g.ov.pos)+' yards → <b style="color:'+E(acc(g.ov.team))+'">'+E(g.ov.player)+'</b>':'');
 var o=g.ov;if(!o)return'<span class="mut">No locked scouting call</span>';
 var w=o.rank<=10?o.word:ord(o.rank)+" most";
 return'<b>'+E(T(o.def).nick)+' D</b> '+E(w)+' in '+E(o.pos)+' yards allowed → <b style="color:'+E(acc(o.team))+'">'+E(o.player)+'</b>'}
function visible(){var G=(D.games||[]).map(function(g,i){return{g:g,i:i}}).filter(function(x){var g=x.g;
  if(filt.team&&g.away!=filt.team&&g.home!=filt.team)return false;
  if(filt.pos&&(!g.ov||g.ov.pos!=filt.pos))return false;
  if(filt.m&&(!g.ov||g.ov.m!=filt.m))return false;return true});
 if(filt.sort=="soft")G.sort(function(a,b){return((a.g.ov&&a.g.ov.rank)||99)-((b.g.ov&&b.g.ov.rank)||99)});
 return G}
function filters(){var teams=[],seen={};(D.games||[]).forEach(function(g){[g.away,g.home].forEach(function(t){if(!seen[t]){seen[t]=1;teams.push(t)}})});
 var mkts=[],ms={};(D.games||[]).forEach(function(g){if(g.ov&&g.ov.m&&!ms[g.ov.m]){ms[g.ov.m]=1;mkts.push(g.ov.m)}});
 function opt(v,l,cur){return'<option value="'+E(v)+'"'+(cur==v?" selected":"")+'>'+E(l)+'</option>'}
 return'<div class="ncc-filters" role="group" aria-label="Filter and sort the slate"><label>Team <select data-f="team">'+opt("","All teams",filt.team)+teams.map(function(t){return opt(t,t,filt.team)}).join("")+'</select></label>'+
  '<label>Position <select data-f="pos">'+opt("","All positions",filt.pos)+["QB","RB","WR","TE"].map(function(p){return opt(p,p,filt.pos)}).join("")+'</select></label>'+
  '<label>Softest prop <select data-f="m">'+opt("","All",filt.m)+mkts.map(function(m){return opt(m,m,filt.m)}).join("")+'</select></label>'+
  '<label>Sort <select data-f="sort">'+opt("kick","Earliest kickoff",filt.sort)+opt("soft","Softest matchup first",filt.sort)+'</select></label></div>'}
function overview(){var G=visible(),all=D.games||[];
 return'<section class="ncc-slide '+dir+'" style="--g1:'+rgba("#53e3a6",.10)+';--g2:'+rgba("#3fa9ff",.10)+'"><div class="ncc-k">'+E(D.kicker||"")+'</div><div class="ncc-ov-t">Week '+E(D.week||"")+' scouting report.</div><div class="ncc-ov-s">Every game on its own card: where each defense gives up the most, and the players who get that matchup. Tap a game, a bar, or a player — everything on this page is interactive.</div>'+
 filters()+'<div class="ncc-sec">Each game\u2019s softest spot'+(G.length!=all.length?" · "+G.length+" of "+all.length:"")+'</div><div class="ncc-ovl">'+(G.length?G.map(function(x){var g=x.g;return'<button type="button" class="ncc-ovr" data-go="'+(x.i+1)+'"><span class="lg">'+badge(g.away)+badge(g.home)+'</span><span class="ab">'+E(g.away)+'–'+E(g.home)+'</span><span class="tx">'+ovLine(g)+'</span><span class="kt">'+(g.final?scoreline(g)||"Final":g.started?"In progress":E(g.kick))+'</span></button>'}).join(""):'<div class="ncc-empty">No games match those filters.</div>')+'</div>'+
 '<div class="ncc-foot">'+(D.through?"Defense ranks through "+E(D.through)+". ":"")+'Tap a game for its full card. Sort and filter above.</div></section>'}
function bars(p,gi,pi){var k=gi+":"+pi,sel=selPos[k],B=p.bars||{};
 return'<div class="ncc-bars"><div class="cap">Yards allowed a game · line = NFL avg</div>'+["QB","RB","WR","TE"].filter(function(x){return B[x]}).map(function(x){var b=B[x],sc=(b.avg||b.yds)*1.7,w=Math.min(100,b.yds/sc*100),a=Math.min(100,(b.avg||0)/sc*100);
  return'<button type="button" class="ncc-bar'+(x==p.soft?" hi":"")+(sel==x?" sel":"")+'" data-pos="'+x+'" data-k="'+k+'" aria-pressed="'+(sel==x)+'" title="'+E(POSN[x])+': '+E(b.yds)+' a game (NFL avg '+E(b.avg)+'). Tap to see who faces it."><span class="p">'+x+'</span><span class="tr"><span class="fl" style="width:'+w.toFixed(1)+'%"></span><span class="avg" style="left:'+a.toFixed(1)+'%"></span></span><span class="v"><b>'+Math.round(b.yds)+'</b><span>'+(b.rank?ord(b.rank):"")+'</span></span></button>'}).join("")+
  '<div class="ncc-rk">Rank: 1st = most allowed. Tap a position to see who faces it.</div>'+(p.note?'<div class="ncc-note">'+E(p.note)+'</div>':"")+'</div>'}
function chart(s,pk){var vals=s.vals||[],mx=Math.max.apply(null,vals.map(function(v){return v.v}).concat([s.thr*1.25,1])),th=Math.min(100,s.thr/mx*100);
 return'<div class="ncc-ch" aria-label="Last '+vals.length+' games">'+vals.map(function(v,i){var ok=v.v>=s.thr,hgt=Math.max(3,Math.max(0,v.v)/mx*100);
   var tip=fmtD(v.d)+' '+(v.at=="@"?"@":"vs")+' '+(v.o||"")+' · '+(s.m=="Anytime TD"?(v.v>=1?"TD":"no TD"):(Math.round(v.v)+" "+s.lab));
   return'<button type="button" class="cb'+(ok?" ok":"")+'" data-tip="'+E(tip)+'" style="flex:1" title="'+E(tip)+'"><i style="height:'+hgt.toFixed(1)+'%"></i><span>'+E(s.m=="Anytime TD"?(v.v>=1?"TD":"–"):Math.round(v.v))+'</span></button>'}).join("")+(s.m=="Anytime TD"?"":'<div class="th" style="bottom:calc(18px + '+(th*.78).toFixed(1)+'px)"><b>'+E(s.thr)+'</b></div>')+'</div>'}
function resTag(res){if(!res||res=="pending")return"";var m={hit:["Hit","ok"],miss:["Miss","no"],void:["Void","vd"]};var x=m[res]||[res,"vd"];return'<span class="ncc-res '+x[1]+'">'+x[0]+(arguments[1]!=null&&res!="void"?" · "+arguments[1]:"")+'</span>'}
function player(x,p,gi,pi){var k=gi+":"+pi+":"+x.aid,s=useStat(x,k),pc=acc(p.off);if(!s)return"";
 var open=!!openPl[k];
 return'<div class="ncc-plw" style="--pt:'+E(pc)+';--pc:'+E(pc)+';--pc2:'+E(rgba(T(p.off).c1,.75))+'"><button type="button" class="ncc-pl'+(open?" on":"")+'" data-pl="'+E(k)+'" aria-expanded="'+open+'"><div><div class="nm">'+E(x.name)+'<small>'+E(x.pos)+'</small></div>'+(x.use&&x.use.length?'<div class="us">'+E(x.use.join(" · "))+'</div>':"")+
 (x.match?'<div class="mt '+E(x.heat||"")+'">'+E(x.match)+'</div>':"")+'<div class="hr">'+E(s.txt)+'</div>'+resTag(s.res,s.actual)+(x.q?'<span class="q">Questionable this week</span>':"")+
 '<div class="px">'+(s.price!=null?'<span>'+E(s.side)+(s.posted?"":" (alt)")+' <span class="pr">'+E(am(s.price))+'</span>'+(s.book?' <span class="bk">'+E(s.book)+'</span>':"")+'</span>':'<span class="bk">'+(s.posted?E(s.side):s.thr+"+")+' · no price posted</span>')+'<a href="./index.html#player=nfl:'+encodeURIComponent(x.aid)+'" data-link="1">All props ›</a></div></div>'+chart(s,k)+'</button>'+
 (x.stats.length>1||(s.alts&&s.alts.length>1)?'<div class="ncc-switch">'+
   (x.stats.length>1?'<div class="ncc-pills" role="tablist" aria-label="Stat">'+x.stats.map(function(st,i){return'<button type="button" class="ncc-sp'+(i==(statIx[k]||0)?" on":"")+'" data-stat="'+E(k)+'" data-i="'+i+'">'+E(st.lab)+'</button>'}).join("")+'</div>':'')+
   (s.alts&&s.alts.length>1?'<div class="ncc-pills" role="tablist" aria-label="Threshold">'+s.alts.map(function(a,i){return'<button type="button" class="ncc-sp'+(i==s.ti?" on":"")+'" data-thr="'+E(k)+'" data-i="'+i+'" title="'+(a.posted?"Posted line":"Book alt")+(a.price!=null?" "+am(a.price):"")+'">'+(a.posted?"Line ":"")+a.thr+"+"+(a.posted?" ✓":"")+'</button>'}).join("")+'</div>':'')+'</div>':'')+
 (open?expand(x,s,p):"")+'</div>'}
function expand(x,s,p){var log=s.season&&s.season.length?s.season:s.vals||[];
 var tbl=log.length?'<table class="ncc-log"><thead><tr><th>Date</th><th>Opp</th><th>'+E(s.lab)+'</th><th></th></tr></thead><tbody>'+log.map(function(v){var ok=v.v>=s.thr;return'<tr class="'+(ok?"ok":"")+'"><td>'+E(fmtD(v.d))+'</td><td>'+E((v.at=="@"?"@":"vs")+" "+(v.o||""))+'</td><td>'+(s.m=="Anytime TD"?(v.v>=1?"TD":"–"):E(v.v))+'</td><td>'+(ok?"Hit":"")+'</td></tr>'}).join("")+'</tbody></table><div class="ncc-foot">Season: '+E(hitTxt(s.m,s.thr,log.filter(function(v){return v.v>=s.thr}).length,log.length,0))+' at this mark.</div>':'<div class="ncc-empty">No game log for this stat yet.</div>';
 var pr=(x.props||[]).map(function(r){return'<div class="ncc-pr"><span>'+E(r.m)+'</span><span>'+E(r.side||"—")+'</span><span>'+(r.price!=null?E(am(r.price))+(r.book?" <span class=bk>"+E(r.book)+"</span>":""):'<span class=bk>no price</span>')+'</span></div>'}).join("");
 return'<div class="ncc-ex"><div class="ncc-sec">Game log</div>'+tbl+(pr?'<div class="ncc-sec">All props on our board</div>'+pr:"")+'</div>'}
function panel(p,gi,pi){var k=gi+":"+pi,sel=selPos[k],L=p.players||[],m=T(p.def),o=T(p.off);
 var list=sel?L.filter(function(x){return x.pos==sel}):(showAll[k]?L:L.filter(function(x){return x.featured}));
 var rest=sel?0:L.length-L.filter(function(x){return x.featured}).length;
 return'<div class="ncc-pn" style="--p1:'+E(rgba(m.c1,.38))+';--pt:'+E(acc(p.def))+'"><div class="ncc-ph"><span class="d">'+E(m.nick)+' defense</span><span class="f">facing '+E(o.nick)+' offense'+(p.qb_out?' · <b>QB '+E(p.qb_out)+' out</b>':"")+'</span></div>'+bars(p,gi,pi)+
 '<div class="ncc-pls">'+(sel?'<div class="ncc-pf"><span>'+E(o.nick)+' '+E(sel)+'s on our board vs this defense</span><button type="button" class="ncc-more" data-clear="'+k+'">Show featured</button></div>':"")+
 (list.length?list.map(function(x){return player(x,p,gi,pi)}).join(""):'<div class="ncc-empty">'+(sel?"No "+E(o.nick)+" "+E(sel)+" with a prop on our board right now.":(p.soft?E(o.nick)+" has no locked scouting call for this game.":"No "+E(o.nick)+" players with props on our board yet."))+'</div>')+
 (!sel&&rest>0?'<button type="button" class="ncc-more" data-more="'+k+'">'+(showAll[k]?"Show fewer":"More players ("+rest+")")+'</button>':"")+'</div></div>'}
function game(gi){var g=D.games[gi],a=T(g.away),h=T(g.home);
 var outs=(g.out||[]).length?'<div class="ncc-out">Out: '+g.out.map(function(o){return E(o.name)+" ("+E(o.team)+" "+E(o.pos)+(o.st&&o.st!="Out"?", "+E(o.st):"")+")"}).join(", ")+'</div>':(g.final?"":'<div class="ncc-out none">No skill starters ruled out</div>');
 var qs=(g.q||[]).length?'<div class="ncc-qq">Questionable: '+g.q.map(function(o){return E(o.name)+" ("+E(o.team)+" "+E(o.pos)+")"}).join(", ")+'</div>':"";
 return'<section class="ncc-slide '+dir+'" style="--g1:'+E(rgba(a.c1,.45))+';--g2:'+E(rgba(h.c1,.45))+'"><div class="ncc-gh"><span class="lg">'+badge(g.away,1)+badge(g.home,1)+'</span><div><div class="ncc-gt">'+E(a.nick)+' at '+E(h.nick)+(g.final&&g.score?' <span class="ncc-sc">'+scoreline(g)+'</span>':"")+'</div><div class="ncc-gm">'+(g.final?"Final":g.started?"In progress · ":"")+(!g.final?E(g.kick)+" ET":"")+(g.venue?" · "+E(g.venue):"")+(g.env?" · "+E(g.env):"")+(g.spread?" · "+E(g.spread):"")+(g.total?" · O/U "+E(g.total):"")+'</div></div></div>'+outs+qs+
 (g.panels||[]).map(function(p,pi){return panel(p,gi,pi)}).join("")+'<div class="ncc-foot">Bars: last 6 games, highlighted at the dashed mark. Tap a bar for the date, opponent and exact value. Tap a player to open his game log and every prop on our board. Pills switch the stat or the threshold and recompute the hit rate live. Usage over his last 3 games.</div></section>'}
/* ---- Results: one consolidated drop-down, one drop-down per week (newest first), saved weeks come from the append-only history file ---- */
function pct(h,m){var n=(h||0)+(m||0);return n?Math.round(1000*(h||0)/n)/10+"%":"–"}
function cnts(rows){var c={hit:0,miss:0,void:0,pending:0};rows.forEach(function(r){var k=r.res&&c[r.res]!=null?r.res:"pending";c[k]++});return c}
function ctrs(c,hr){return'<span class="ncc-ctrs">'+[['hit','Hit',c.hit],['miss','Miss',c.miss],['void','Void',c.void]].concat(c.pending?[['pending','Pending',c.pending]]:[]).map(function(x){return'<span class="ncc-ct '+x[0]+'"><b>'+(x[2]||0)+'</b> '+x[1]+'</span>'}).join("")+(hr?'<span class="ncc-ct rec"><b>'+pct(c.hit,c.miss)+'</b> hit rate</span>':"")+'</span>'}
function weekData(){var W={};
  var H=(HIST&&HIST.weeks)||{};Object.keys(H).forEach(function(k){var e=H[k];W[k]={week:+k,rows:(e.rows||[]).slice(),games:(e.games||[]).slice()}});
  Object.keys(OLDW).forEach(function(k){if(!W[k])W[k]={week:+k,rows:(OLDW[k].rows||[]).slice(),games:(OLDW[k].games||[]).slice()}});
  var wk=String(D.week||"");
  if(wk){var w=W[wk]||(W[wk]={week:+wk,rows:[],games:[]}),have={};w.rows.forEach(function(r,i){have[r.game+"|"+r.aid+"|"+r.m]=i});
    var started={};(D.games||[]).forEach(function(g){if(g.started||g.final)started[g.id]=1});
    ((D.results||{}).rows||[]).forEach(function(r){if(!started[r.game])return;var k=r.game+"|"+r.aid+"|"+r.m;
      if(have[k]==null){have[k]=w.rows.length;w.rows.push(r)}else{var o=w.rows[have[k]];if((!o.res||o.res=="pending")&&r.res&&r.res!="pending")w.rows[have[k]]=Object.assign({},o,{res:r.res,actual:r.actual,final:r.final})}});
    var gh={};w.games.forEach(function(g,i){gh[g.id]=i});
    (D.games||[]).forEach(function(g){var o={id:g.id,away:g.away,home:g.home,kick:g.kick,final:!!g.final,score:g.score||null};if(gh[g.id]==null)w.games.push(o);else w.games[gh[g.id]]=Object.assign({},w.games[gh[g.id]],o,{score:o.score||w.games[gh[g.id]].score})})}
  return Object.keys(W).map(function(k){return W[k]}).filter(function(w){return w.rows.length||w.games.length}).sort(function(a,b){return b.week-a.week})}
function weekBlock(w,isCur){var c=cnts(w.rows),by={},order=[];
  w.rows.forEach(function(r){if(!by[r.game]){by[r.game]=[];order.push(r.game)}by[r.game].push(r)});
  var gm={};w.games.forEach(function(g){gm[g.id]=g});
  var gl=(w.games.length?w.games.map(function(g){return g.id}):order);order.forEach(function(id){if(gl.indexOf(id)<0)gl.push(id)});
  var none=[];
  var body=gl.map(function(id){var rs=by[id];var g=gm[id]||(rs&&{away:rs[0].away,home:rs[0].home,kick:rs[0].kick,final:rs[0].final,score:rs[0].score})||{};
    if(!rs||!rs.length){none.push(g);return""}
    var gc=cnts(rs),sc=g.score&&g.score.away!=null&&g.score.home!=null?" · "+E(g.away)+" "+g.score.away+"–"+g.score.home+" "+E(g.home):"";
    return'<div class="ncc-wg"><div class="ncc-wgh"><span class="lg">'+badge(g.away)+badge(g.home)+'</span><span class="tx"><b>'+E(g.away)+' at '+E(g.home)+'</b> <span class="mut">'+E(g.kick||"")+(g.final?" · Final"+sc:" · Not final")+'</span></span><span class="ncc-wgc">'+gc.hit+'–'+gc.miss+(gc.void?' · '+gc.void+' void':"")+(gc.pending?' · '+gc.pending+' pending':"")+'</span></div>'+
      rs.map(function(r){var inner='<span class="tx"><b>'+E(r.player)+'</b> <span class="mut">'+E(r.pos)+'</span><br>'+E(r.thr+(r.lab?"+ "+r.lab:""))+(r.actual!=null?" · actual "+E(r.actual):"")+(r.soft?' · softest spot':"")+'</span>'+resTag(r.res,r.actual)+(r.res=="pending"?'<span class="ncc-res pd">Pending</span>':"");
        var live=isCur&&(D.games||[]).some(function(x){return x.id==r.game});
        return live?'<button type="button" class="ncc-rr" data-gid="'+E(r.game)+'" data-aid="'+E(r.aid)+'">'+inner+'</button>':'<div class="ncc-rr static">'+inner+'</div>'}).join("")+'</div>'}).join("");
  var foot=none.length?'<div class="ncc-foot">No scouting call was saved for: '+none.map(function(g){return E(g.away)+" at "+E(g.home)+(g.score&&g.score.away!=null?" "+g.score.away+"–"+g.score.home:"")}).join("; ")+'. Those games were played before the board began saving calls, or no player was listed for them before kickoff.</div>':"";
  var open=wkOpen[w.week]!=null?wkOpen[w.week]:(isCur||w.week==TOPW);
  return'<details class="ncc-hw" data-wk="'+w.week+'"'+(open?" open":"")+'><summary><span class="ncc-wt">Week '+E(w.week)+'<span class="ncc-rec">'+c.hit+'–'+c.miss+(c.void?' · '+c.void+' void':"")+'</span></span>'+ctrs(c,true)+'</summary><div class="ncc-wb">'+(body||'<div class="ncc-empty">No scouting calls were saved for this week.</div>')+foot+'</div></details>'}
function results(){var W=weekData(),open=resOpen||/#results\b/.test(location.hash),all=cnts([].concat.apply([],W.map(function(w){return w.rows}))),oldest=W.length?W[W.length-1].week:null;TOPW=W.length?W[0].week:null;
  return'<details class="ncc-results"'+(open?" open":"")+' id="ncc-results"><summary><span><b>Results</b> <span class="mut">Scouting calls by week'+(W.length>1?' · Week '+W[0].week+' to Week '+oldest:"")+'</span></span>'+ctrs(all,true)+'</summary><div class="ncc-rin">'+
    (W.length?'<div class="ncc-foot ncc-top">Graded from our box scores after each game is final. A player who did not play is a void, not a miss. Calls lock at kickoff and every locked call is saved here, so a refresh never removes a week.</div>'+W.map(function(w){return weekBlock(w,w.week==D.week)}).join("")+(oldest&&oldest>1?'<div class="ncc-foot">Weeks before Week '+oldest+' were played before this board began saving scouting calls, so there are no results to show for them.</div>':""):'<div class="ncc-empty">No scouting calls have been graded yet. Results appear here automatically as each game goes final.</div>')+
    '</div></details>'}
function draw(){if(!D)return;ROOT.innerHTML=head()+(cur?game(cur-1):overview())+results()+'<div class="ncc-foot">Updated '+E(new Date(D.updated).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",hour:"numeric",minute:"2-digit"}))+' ET · refreshes with every NFL board update. After Monday night, once every game is final, next week’s cards take over on the next refresh.</div>';dir=""}
function bind(){
 ROOT.addEventListener("click",function(e){var t=e.target;if(t.closest("[data-link]"))return;var b;
  if(b=t.closest("[data-go]")){go(+b.dataset.go);return}
  if(b=t.closest("[data-nav]")){go(cur+(+b.dataset.nav));return}
  if(b=t.closest("[data-pos]")){var k=b.dataset.k,p=b.dataset.pos;selPos[k]=selPos[k]==p?null:p;draw();return}
  if(b=t.closest("[data-clear]")){selPos[b.dataset.clear]=null;draw();return}
  if(b=t.closest("[data-more]")){showAll[b.dataset.more]=!showAll[b.dataset.more];draw();return}
  if(b=t.closest("[data-stat]")){statIx[b.dataset.stat]=+b.dataset.i;thrIx[b.dataset.stat]=undefined;draw();return}
  if(b=t.closest("[data-thr]")){thrIx[b.dataset.thr]=+b.dataset.i;draw();return}
  if(b=t.closest("[data-tip]")){e.stopPropagation();return}
  if(b=t.closest("[data-gid]")){var i=(D.games||[]).findIndex(function(g){return g.id==b.dataset.gid});if(i>=0){if(b.dataset.aid){openPl[(i)+":0:"+b.dataset.aid]=1;/* panel unknown; open on arrival */}go(i+1)}return}
  if(b=t.closest("[data-pl]")){var k=b.dataset.pl;if(openPl[k])delete openPl[k];else{openPl={};openPl[k]=1}hash();draw();return}});
 ROOT.addEventListener("change",function(e){var s=e.target.closest("select[data-f]");if(!s)return;filt[s.dataset.f]=s.value;draw()});
 ROOT.addEventListener("toggle",function(e){var d=e.target;if(!d||!d.matches)return;if(d.matches("details.ncc-results")){resOpen=d.open;return}if(d.matches("details.ncc-hw[data-wk]"))wkOpen[+d.dataset.wk]=d.open},true);
 var x0=null,y0=null;ROOT.addEventListener("touchstart",function(e){if(e.target.closest(".ncc-strip,.ncc-filters,.ncc-results"))return;x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
 ROOT.addEventListener("touchend",function(e){if(x0==null)return;var dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)go(cur+(dx<0?1:-1))},{passive:true});
 document.addEventListener("keydown",function(e){if(/input|textarea|select/i.test((e.target.tagName||"")))return;if(e.key=="ArrowRight")go(cur+1);else if(e.key=="ArrowLeft")go(cur-1)});
 addEventListener("hashchange",function(){applyHash(true)})}
function applyHash(redraw){var h=location.hash,m=h.match(/g=(\w+)/),i=m?(D.games||[]).findIndex(function(g){return g.id==m[1]})+1:0,pm=h.match(/p=(\w+)/);
  if(pm&&i){var aid=pm[1],g=D.games[i-1];(g.panels||[]).forEach(function(p,pi){(p.players||[]).forEach(function(x){if(x.aid==aid)openPl=(function(o){o[(i-1)+":"+pi+":"+aid]=1;return o})({})})})}
  if(i!=cur){cur=Math.max(0,i);if(redraw){draw();pill(true)}}}
window.SLNflCC={mount:function(el){ROOT=el;
 Promise.all([J("data/nfl_command_center.json?v="+V),J("data/nfl_status.json?v="+V).catch(function(){return{}}),J("data/nfl_command_center_history.json?v="+V).catch(function(){return null})]).then(function(r){D=r[0];HIST=r[2];(r[1].players||[]).forEach(function(p){ST[p[1]+"|"+N(p[0])]=p[2]});overlay();
  if(D.label){document.title=D.label+" · Bet Lab";var a=document.querySelector('.sl-side a[data-k="nfl-command-center"]');if(a)a.textContent="📡 "+D.label}
  applyHash(false);bind();draw();pill(false);
  var miss=(D.history||[]).filter(function(h){return h.file&&!(HIST&&HIST.weeks&&HIST.weeks[h.week])});
  if(miss.length)Promise.all(miss.map(function(h){return J(h.file+"?v="+V).then(function(x){OLDW[h.week]={rows:x.rows||[],games:(x.games||[]).map(function(g){return{id:g.id,away:g.away,home:g.home,kick:g.kick,final:true,score:g.score}})}}).catch(function(){})})).then(function(){if(Object.keys(OLDW).length)draw()})}).catch(function(){el.innerHTML='<div class="ncc-empty">NFL Command Center is unavailable right now. Try again in a few minutes.</div>'})}};
})();
