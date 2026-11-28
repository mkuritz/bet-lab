/* NFL Command Center (Bet Lab tab): one interactive scouting card per game on this week's board.
   Data: data/nfl_command_center.json (built each NFL refresh in bet-lab-engine) + data/nfl_status.json (newest availability overlay). */
(function(){
"use strict";
var V=Math.floor(Date.now()/3e5),D=null,ST={},cur=0,dir="",selPos={},showAll={},statIx={};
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
/* readable accent on a dark card: brighter of the two team colors, lifted toward white when still too dark */
function acc(t){var m=T(t),a=m.c1,b=m.c2,l1=lum(a),l2=lum(b),c=l1>=.09?a:(l2>l1&&l2>=.09&&l2<.9?b:a),l=lum(c);return l<.09?mix(c,"#ffffff",.55):l<.16?mix(c,"#ffffff",.3):c}
function badge(t,big){var m=T(t);return'<span class="ncc-b'+(big?" lgb":"")+'" style="background:linear-gradient(135deg,'+E(m.c1)+','+E(mix(m.c1,m.c2,.55))+')" aria-hidden="true">'+E(t)+'</span>'}
function isBad(s){return BAD.test(String(s||"").trim())}
function stat(team,name){return ST[team+"|"+N(name)]}
/* newest availability (gold copy) wins over the build-time snapshot */
function overlay(){(D.games||[]).forEach(function(g){var out=[],q=g.q.slice();
  g.out.forEach(function(o){var s=stat(o.team,o.name);if(s&&!isBad(s)){if(/questionable/i.test(s)&&!q.some(function(x){return N(x.name)==N(o.name)}))q.push({name:o.name,team:o.team,pos:o.pos})}else{if(s)o.st=/injured reserve|^ir$/i.test(s)?"IR":s;out.push(o)}});
  q=q.filter(function(x){var s=stat(x.team,x.name);if(s&&isBad(s)){if(!out.some(function(o){return N(o.name)==N(x.name)}))out.push({name:x.name,team:x.team,pos:x.pos,st:/injured reserve/i.test(s)?"IR":s});return false}return!s||/questionable/i.test(s)});
  g.panels.forEach(function(p){p.players=p.players.filter(function(x){var s=stat(p.off,x.name);if(s&&isBad(s)){if(!out.some(function(o){return N(o.name)==N(x.name)}))out.push({name:x.name,team:p.off,pos:x.pos,st:/injured reserve/i.test(s)?"IR":s});return false}x.q=s?/questionable/i.test(s):x.q;if(x.q&&!q.some(function(y){return N(y.name)==N(x.name)}))q.push({name:x.name,team:p.off,pos:x.pos});return true})});
  g.out=out;g.q=q})}
function slides(){return 1+(D.games||[]).length}
function go(i,d){var n=slides();if(i<0||i>=n)return;dir=d||(i>cur?"r":"l");cur=i;try{history.replaceState(null,"",i?"#g="+D.games[i-1].id:location.pathname+location.search)}catch(e){}draw();pill(true)}
function pill(sm){var st=ROOT.querySelector(".ncc-strip"),s=st&&st.querySelector(".on");if(!s)return;var x=s.offsetLeft-(st.clientWidth-s.offsetWidth)/2;try{st.scrollTo({left:Math.max(0,x),behavior:sm?"smooth":"auto"})}catch(e){st.scrollLeft=Math.max(0,x)}}
var ROOT;
function head(){var n=slides();
 return'<div class="ncc-top"><div><div class="ncc-k">Bet Lab · NFL</div><h1 class="ncc-h1">'+E(D.label||"NFL Command Center")+'</h1></div><div class="ncc-nav"><button class="ncc-arrow" data-nav="-1" aria-label="Previous game"'+(cur?"":" disabled")+'>‹</button><span class="ncc-count">'+(cur?cur+" / "+(n-1):"Overview")+'</span><button class="ncc-arrow" data-nav="1" aria-label="Next game"'+(cur<n-1?"":" disabled")+'>›</button></div></div>'+
 '<div class="ncc-strip" role="tablist"><button class="ncc-pill'+(cur?"":" on")+'" data-go="0" role="tab" aria-selected="'+!cur+'">Overview</button>'+(D.games||[]).map(function(g,i){return'<button class="ncc-pill'+(cur==i+1?" on":"")+'" data-go="'+(i+1)+'" role="tab" aria-selected="'+(cur==i+1)+'"><span class="dot" style="background:'+E(acc(g.away))+'"></span>'+E(g.away)+' @ '+E(g.home)+'</button>'}).join("")+'</div>'}
function ovLine(g){var o=g.ov;if(!o)return'<span class="mut">No matchup data yet</span>';
 var w=o.rank<=10?o.word:ord(o.rank)+" most";
 return'<b>'+E(T(o.def).nick)+' D</b> '+E(w)+' in '+E(o.pos)+' yards allowed → <b style="color:'+E(acc(o.team))+'">'+E(o.player)+'</b>'}
function overview(){var G=D.games||[],c1=G[0]?T(G[0].home).c1:"#1b2440";
 return'<section class="ncc-slide '+dir+'" style="--g1:'+rgba("#53e3a6",.10)+';--g2:'+rgba("#3fa9ff",.10)+'"><div class="ncc-k">'+E(D.kicker||"")+'</div><div class="ncc-ov-t">Week '+E(D.week||"")+' scouting report.</div><div class="ncc-ov-s">Every game on its own card: where each defense gives up the most, and the players who get that matchup.</div>'+
 '<div class="ncc-sec">Each game\u2019s softest spot</div><div class="ncc-ovl">'+(G.length?G.map(function(g,i){return'<button class="ncc-ovr" data-go="'+(i+1)+'"><span class="lg">'+badge(g.away)+badge(g.home)+'</span><span class="ab">'+E(g.away)+'–'+E(g.home)+'</span><span class="tx">'+ovLine(g)+'</span><span class="kt">'+(g.started?"Kicked off":E(g.kick))+'</span></button>'}).join(""):'<div class="ncc-empty">No NFL games on the board right now. The next week\u2019s cards appear as soon as its games are posted.</div>')+'</div>'+
 '<div class="ncc-foot">'+(D.through?"Defense ranks through "+E(D.through)+". ":"")+'Earliest kickoff first. Tap a game for its full card.</div></section>'}
function bars(p,gi,pi){var k=gi+":"+pi,sel=selPos[k],B=p.bars||{},pc=acc(p.def),pc2=mix(T(p.def).c1,"#000",.1);
 var h='<div class="ncc-bars" style="--pc:'+E(pc)+';--pc2:'+E(rgba(T(p.def).c1,.85))+'"><div class="cap">Yards allowed a game · line = NFL avg</div>'+["QB","RB","WR","TE"].filter(function(x){return B[x]}).map(function(x){var b=B[x],sc=(b.avg||b.yds)*1.7,w=Math.min(100,b.yds/sc*100),a=Math.min(100,(b.avg||0)/sc*100);
  return'<button class="ncc-bar'+(x==p.soft?" hi":"")+(sel==x?" sel":"")+'" data-pos="'+x+'" data-k="'+k+'" aria-pressed="'+(sel==x)+'" title="'+E(POSN[x])+': '+E(b.yds)+' a game (NFL avg '+E(b.avg)+'). Tap to see who faces it."><span class="p">'+x+'</span><span class="tr"><span class="fl" style="width:'+w.toFixed(1)+'%"></span><span class="avg" style="left:'+a.toFixed(1)+'%"></span></span><span class="v"><b>'+Math.round(b.yds)+'</b><span>'+(b.rank?ord(b.rank):"")+'</span></span></button>'}).join("")+
  '<div class="ncc-rk">Rank: 1st = most allowed. Tap a position to see who faces it.</div>'+(p.note?'<div class="ncc-note">'+E(p.note)+'</div>':"")+'</div>';return h}
function chart(s){var vals=s.vals||[],mx=Math.max.apply(null,vals.map(function(v){return v.v}).concat([s.thr*1.25,1])),th=Math.min(100,s.thr/mx*100);
 return'<div class="ncc-ch" aria-label="Last '+vals.length+' games: '+E(vals.map(function(v){return v.v}).join(", "))+'">'+vals.map(function(v){var ok=v.v>=s.thr,hgt=Math.max(3,Math.max(0,v.v)/mx*100);return'<div class="cb'+(ok?" ok":"")+'" title="'+E((v.at||"")+" "+(v.o||"")+": "+v.v)+'"><i style="height:'+hgt.toFixed(1)+'%"></i><span>'+E(s.m=="Anytime TD"?(v.v>=1?"TD":"–"):Math.round(v.v))+'</span></div>'}).join("")+(s.m=="Anytime TD"?"":'<div class="th" style="bottom:calc(18px + '+(th*.78).toFixed(1)+'px)"><b>'+E(s.thr)+'</b></div>')+'</div>'}
function player(x,p,gi,pi){var k=gi+":"+pi+":"+x.aid,ix=(statIx[k]||0)%x.stats.length,s=x.stats[ix],pc=acc(p.off);
 var mt=x.match;
 return'<button class="ncc-pl" data-pl="'+E(k)+'" style="--pt:'+E(pc)+';--pc:'+E(pc)+';--pc2:'+E(rgba(T(p.off).c1,.75))+'" aria-label="'+E(x.name)+': tap to switch stat"><div><div class="nm">'+E(x.name)+'<small>'+E(x.pos)+'</small></div>'+(x.use&&x.use.length?'<div class="us">'+E(x.use.join(" · "))+'</div>':"")+
 (mt?'<div class="mt '+E(x.heat||"")+'">'+E(mt)+'</div>':"")+'<div class="hr">'+E(s.txt)+'</div>'+(x.q?'<span class="q">Questionable this week</span>':"")+
 '<div class="px">'+(s.price!=null?'<span>'+E(s.side)+(s.m=="Anytime TD"?" TD":" "+s.lab)+' <span class="pr">'+E(am(s.price))+'</span>'+(s.book?' <span class="bk">'+E(s.book)+'</span>':"")+'</span>':'<span class="bk">'+E(s.side)+(s.m=="Anytime TD"?" TD":" "+s.lab)+' · no price posted</span>')+'<a href="./index.html#player=nfl:'+encodeURIComponent(x.aid)+'" data-link="1">All props ›</a></div>'+
 (x.stats.length>1?'<div class="ncc-sw" aria-hidden="true">'+x.stats.map(function(_,i){return'<i class="'+(i==ix?"on":"")+'"></i>'}).join("")+'</div>':"")+'</div>'+chart(s)+'</button>'}
function panel(p,gi,pi){var k=gi+":"+pi,sel=selPos[k],L=p.players||[],m=T(p.def),o=T(p.off);
 var list=sel?L.filter(function(x){return x.pos==sel}):(showAll[k]?L:L.filter(function(x){return x.featured}));
 var rest=sel?0:L.length-L.filter(function(x){return x.featured}).length;
 return'<div class="ncc-pn" style="--p1:'+E(rgba(m.c1,.38))+';--pt:'+E(acc(p.def))+'"><div class="ncc-ph"><span class="d">'+E(m.nick)+' defense</span><span class="f">facing '+E(o.nick)+' offense'+(p.qb_out?' · <b>QB '+E(p.qb_out)+' out</b>':"")+'</span></div>'+bars(p,gi,pi)+
 '<div class="ncc-pls">'+(sel?'<div class="ncc-pf"><span>'+E(o.nick)+' '+E(sel)+'s on our board vs this defense</span><button class="ncc-more" data-clear="'+k+'">Show featured</button></div>':"")+
 (list.length?list.map(function(x){return player(x,p,gi,pi)}).join(""):'<div class="ncc-empty">'+(sel?"No "+E(o.nick)+" "+E(sel)+" with a prop on our board right now.":"No "+E(o.nick)+" players with props on our board yet.")+'</div>')+
 (!sel&&rest>0?'<button class="ncc-more" data-more="'+k+'">'+(showAll[k]?"Show fewer":"More players ("+rest+")")+'</button>':"")+'</div></div>'}
function game(gi){var g=D.games[gi],a=T(g.away),h=T(g.home);
 var outs=g.out.length?'<div class="ncc-out">Out: '+g.out.map(function(o){return E(o.name)+" ("+E(o.team)+" "+E(o.pos)+(o.st&&o.st!="Out"?", "+E(o.st):"")+")"}).join(", ")+'</div>':'<div class="ncc-out none">No skill starters ruled out</div>';
 var qs=g.q.length?'<div class="ncc-qq">Questionable: '+g.q.map(function(o){return E(o.name)+" ("+E(o.team)+" "+E(o.pos)+")"}).join(", ")+'</div>':"";
 return'<section class="ncc-slide '+dir+'" style="--g1:'+E(rgba(a.c1,.45))+';--g2:'+E(rgba(h.c1,.45))+'"><div class="ncc-gh"><span class="lg">'+badge(g.away,1)+badge(g.home,1)+'</span><div><div class="ncc-gt">'+E(a.nick)+' at '+E(h.nick)+'</div><div class="ncc-gm">'+(g.started?"Kicked off · ":"")+E(g.kick)+' ET'+(g.venue?" · "+E(g.venue):"")+(g.env?" · "+E(g.env):"")+(g.spread?" · "+E(g.spread):"")+(g.total?" · O/U "+E(g.total):"")+'</div></div></div>'+outs+qs+
 g.panels.map(function(p,pi){return panel(p,gi,pi)}).join("")+'<div class="ncc-foot">Bars: his last 6 games, highlighted at the dashed mark (the posted line). Usage over his last 3 games. Tap a player to switch stats. Swipe or use the arrows for the next game.</div></section>'}
function draw(){if(!D)return;ROOT.innerHTML=head()+(cur?game(cur-1):overview())+'<div class="ncc-foot">Updated '+E(new Date(D.updated).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",hour:"numeric",minute:"2-digit"}))+' ET · refreshes with every NFL board update.</div>';dir=""}
function bind(){
 ROOT.addEventListener("click",function(e){var t=e.target;if(t.closest("[data-link]"))return;var b;
  if(b=t.closest("[data-go]")){go(+b.dataset.go);return}
  if(b=t.closest("[data-nav]")){go(cur+(+b.dataset.nav));return}
  if(b=t.closest("[data-pos]")){var k=b.dataset.k,p=b.dataset.pos;selPos[k]=selPos[k]==p?null:p;draw();return}
  if(b=t.closest("[data-clear]")){selPos[b.dataset.clear]=null;draw();return}
  if(b=t.closest("[data-more]")){showAll[b.dataset.more]=!showAll[b.dataset.more];draw();return}
  if(b=t.closest("[data-pl]")){statIx[b.dataset.pl]=(statIx[b.dataset.pl]||0)+1;draw();return}});
 var x0=null,y0=null;ROOT.addEventListener("touchstart",function(e){if(e.target.closest(".ncc-strip"))return;x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
 ROOT.addEventListener("touchend",function(e){if(x0==null)return;var dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)go(cur+(dx<0?1:-1))},{passive:true});
 addEventListener("hashchange",function(){var m=location.hash.match(/g=(\w+)/),i=m?(D.games||[]).findIndex(function(g){return g.id==m[1]})+1:0;if(i!=cur){cur=Math.max(0,i);draw();pill(true)}});
 document.addEventListener("keydown",function(e){if(/input|textarea|select/i.test((e.target.tagName||"")))return;if(e.key=="ArrowRight")go(cur+1);else if(e.key=="ArrowLeft")go(cur-1)})}
window.SLNflCC={mount:function(el){ROOT=el;
 Promise.all([J("data/nfl_command_center.json?v="+V),J("data/nfl_status.json?v="+V).catch(function(){return{}})]).then(function(r){D=r[0];(r[1].players||[]).forEach(function(p){ST[p[1]+"|"+N(p[0])]=p[2]});overlay();
  if(D.label){document.title=D.label+" · Bet Lab";var a=document.querySelector('.sl-side a[data-k="nfl-command-center"]');if(a)a.textContent="📡 "+D.label}
  var m=location.hash.match(/g=(\w+)/);if(m){var i=(D.games||[]).findIndex(function(g){return g.id==m[1]});if(i>=0)cur=i+1}
  bind();draw();pill(false)}).catch(function(){el.innerHTML='<div class="ncc-empty">NFL Command Center is unavailable right now. Try again in a few minutes.</div>'})}};
})();
