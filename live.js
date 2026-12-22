// Live round page: scores and events from 365Scores (read straight from the phone), fantasy picks and
// official points from squads.json. Points for matches the fantasy site has not processed yet are estimated.
{
const T=window.RSL;
const API='https://webws.365scores.com/web/';
const Q='appTypeId=5&langId=1&timezoneName=Asia/Riyadh&userCountryId=-1';
// 365 team id -> fantasy short name
const T365={14895:'HAZ',8947:'QAD',8946:'AHL',8943:'ETT',8942:'FAT',55800:'KLD',8945:'SHB',55793:'NEO',20733:'FYH',7549:'NAS',12135:'RIY',8593:'ITT',5457:'HIL',14898:'ABH',12138:'KLJ',13801:'DIR',8941:'TWN',8949:'FSL'};
// RSL Fantasy scoring (bootstrap game_config.scoring); bonus is left out until the fantasy site adds it
const SC={goal:{1:6,2:6,3:5,4:5},cs:{1:5,2:4,3:1,4:0},gc:{1:-1,2:-1,3:0,4:0},assist:3,yellow:-1,red:-3,og:-2,penmiss:-2};

let S,g,timer=0,clock=0,games=[],det={},last=0,err='',seen=null,fresh=new Set(),view={e:0,a:0,b:0},memo={};
const esc=T.esc,nick=T.nick,pn=T.pn,pteam=T.pteam,ppos=T.ppos;
const tidOf={};
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/ø/g,'o').replace(/ł/g,'l').replace(/[^a-z ]/g,' ').replace(/\b(al|el|bin|ibn)\b/g,' ').replace(/\s+/g,' ').trim();

function fixtures(){return (S.fx?.[g]||[]).map(([h,a,ko,st,dn])=>({h,a,ko,st,dn,game:games.find(x=>tidOf[x.homeCompetitor.id]==h&&tidOf[x.awayCompetitor.id]==a)}))}

// match a fantasy player to a 365 squad member of the same club
function member(pid,gm,d){
  const k=gm.id+':'+pid;if(k in memo)return memo[k];
  const side=tidOf[gm.homeCompetitor.id]==pteam(pid)?gm.homeCompetitor.id:gm.awayCompetitor.id;
  const full=norm(S.players[pid]?.[3]).split(' ').filter(Boolean),web=norm(String(pn(pid)).replace(/^[A-Z]\.\s*/,'')).split(' ').filter(Boolean);
  let best=null,bs=0;
  for(const m of d.members||[]){if(m.competitorId!=side)continue;
    const t=new Set([...norm(m.name).split(' '),...norm(m.shortName).split(' ')].filter(Boolean));
    let s=(web.length&&web.every(w=>t.has(w))?3:0)+full.filter(w=>t.has(w)).length;
    if(s>bs){bs=s;best=m}}
  return memo[k]=bs>=2||(bs>=1&&web.length==1&&full.length<=2)?best:null;
}
const lineupOf=(d,cid,mid)=>[d.homeCompetitor,d.awayCompetitor].find(c=>c.id==cid)?.lineups?.members?.find(x=>x.id==mid);
const stat=(lm,re)=>{const s=lm?.stats?.find(x=>re.test(x.name));return s?parseFloat(String(s.value)):0};

// estimate one player's points this round (a club can play twice in a round)
function est(pid){
  const t=pteam(pid),fs=fixtures().filter(f=>f.h==t||f.a==t),off=S.pts[g]?.[pid]??0,om=S.mins[g]?.[pid]>0;
  if(!fs.length)return {st:'none',p:0,ev:[]};
  if(T.isFinal(g)||S.done?.[g]?.includes(t)||fs.every(f=>f.dn))return {st:om?'done':'dnp',p:off,ev:[],off:1};
  const parts=fs.map(f=>f.dn?null:one(pid,f));
  if(parts.some(x=>x&&x.off)||(parts.includes(null)&&parts.some(x=>x&&x.st!='pre')))return {st:parts.some(x=>x?.st=='live')?'live':parts.some(x=>x?.st=='pre')?'pre':om?'done':'dnp',p:off,ev:[],off:1};
  const ok=parts.filter(Boolean),p=ok.reduce((a,x)=>a+x.p,0)+(parts.includes(null)?off:0),ev=ok.flatMap(x=>x.ev);
  const st=['live','pre','bench','done','dnp'].find(k=>ok.some(x=>x.st==k))||'dnp';
  return {st:st=='done'&&ok.some(x=>x.st=='pre')?'pre':st,p,ev,ko:ok.find(x=>x.ko)?.ko};
}
function one(pid,f){
  const pos=ppos(pid),gm=f.game,d=gm&&det[gm.id];
  if(!gm)return f.st?{off:1}:{st:'pre',p:0,ev:[],ko:f.ko};
  if(gm.statusGroup<3)return {st:'pre',p:0,ev:[],ko:gm.startTime};
  if(!d)return {off:1};
  const live=d.statusGroup==3,m=member(pid,gm,d);
  if(!m)return {off:1};
  const lm=lineupOf(d,m.competitorId,m.id),ev=[];
  let mins=stat(lm,/^Minutes$/i);
  const evs=d.events||[];
  const subIn=evs.find(x=>/sub/i.test(x.eventType?.name)&&x.playerId==m.id),subOut=evs.find(x=>/sub/i.test(x.eventType?.name)&&(x.extraPlayers||[]).includes(m.id));
  if(!mins&&lm){if(lm.status==1)mins=Math.max(1,Math.round((subOut?.gameTime)||d.gameTime||0));else if(subIn)mins=Math.max(1,Math.round((d.gameTime||90)-subIn.gameTime))}
  if(!mins)return {st:live&&lm?.status!=1&&!subOut?'bench':'dnp',p:0,ev:[]};
  let p=mins>=60?2:1;
  for(const x of evs){const n=x.eventType?.name||'',sub=x.eventType?.subTypeName||'';
    if(/goal/i.test(n)&&!/own/i.test(sub+n)&&x.playerId==m.id){p+=SC.goal[pos];ev.push(['goal',x,gm])}
    else if(/goal/i.test(n)&&!/own/i.test(sub+n)&&(x.extraPlayers||[])[0]==m.id){p+=SC.assist;ev.push(['assist',x,gm])}
    else if(/own/i.test(sub+n)&&x.playerId==m.id){p+=SC.og;ev.push(['og',x,gm])}
    else if(/red/i.test(n)&&x.playerId==m.id){p+=SC.red;ev.push(['red',x,gm])}
    else if(/yellow/i.test(n)&&x.playerId==m.id){p+=SC.yellow;ev.push(['yellow',x,gm])}
    else if(/miss/i.test(n+sub)&&/pen/i.test(n+sub)&&x.playerId==m.id){p+=SC.penmiss;ev.push(['penmiss',x,gm])}}
  const opp=[d.homeCompetitor,d.awayCompetitor].find(c=>c.id!=m.competitorId),con=Math.max(0,opp?.score??0);
  if(mins>=60&&con==0)p+=SC.cs[pos];
  // per-stat points, thresholds read from the fantasy site's own live breakdown
  if(pos==1){p-=Math.max(0,con-1);p+=Math.floor(stat(lm,/^Goalkeeper Saves$/i)/2)}
  else{if(pos==2)p-=Math.floor(con/2);
    if(stat(lm,/^Tackles Won$/i)>=2)p+=1;
    if(stat(lm,/^Passes Completed$/i)>=40)p+=1;
    p+=Math.min(2,Math.floor((stat(lm,/^Clearances$/i)+stat(lm,/^Interceptions$/i)+stat(lm,/^Blocks$/i))/6));
    p+=Math.floor(stat(lm,/^Shots On Target$/i)/3);
    p+=stat(lm,/^Big Chances Created$/i);
    p-=Math.floor(stat(lm,/^Big Chances Missed$/i)/2)}
  if(mins>=90)p+=1;
  return {st:live&&!subOut&&(lm?.status==1||subIn)?'live':'done',p,ev,mins};
}

function table(){
  const ents=T.order(T.R.at(-1).gw).filter(e=>S.picks[g]?.[e]);
  const rows=ents.map(e=>{const pk=S.picks[g][e],h=T.H(e,g)||[0,0,0,0,0],hit=h[3];
    let gross=0,c={done:0,live:0,left:0};const pl=pk.map(([id,m,f])=>{const x=est(id);const v=x.p*m;gross+=v;
      if(m>0){if(x.st=='live')c.live++;else if(x.st=='pre'||x.st=='bench')c.left++;else c.done++}return {id,m,f,...x,v}});
    const prev=h[1]-(h[0]-hit),net=gross-hit;
    const cap=pl.filter(x=>x.m>=2&&(x.f==1||S.chip[g]?.[e]=='2capt'));
    return {e,pl,net,hit,total:prev+net,prev,c,cap}});
  const byPrev=[...rows].sort((a,b)=>b.prev-a.prev).map(x=>x.e);
  rows.sort((a,b)=>b.total-a.total||b.net-a.net);
  rows.forEach((r,i)=>{r.rank=i+1;r.was=byPrev.indexOf(r.e)+1});
  return rows;
}

function feed(rows){
  const own={};rows.forEach(r=>r.pl.forEach(x=>{(own[x.id]=own[x.id]||[]).push({e:r.e,m:x.m,f:x.f})}));
  const sold={};Object.entries(S.tr?.[g]||{}).forEach(([e,l])=>l.forEach(([o])=>(sold[o]=sold[o]||[]).push(+e)));
  const ids=new Set([...Object.keys(own),...Object.keys(sold)].map(Number)),out=[];
  const lbl={goal:'⚽ هدف',assist:'🅰️ أسيست',og:'🙈 هدف بالخطأ',red:'🟥 طرد',yellow:'🟨 إنذار',penmiss:'❌ ضيّع بلنتي'};
  const val={goal:p=>SC.goal[ppos(p)],assist:()=>SC.assist,og:()=>SC.og,red:()=>SC.red,yellow:()=>SC.yellow,penmiss:()=>SC.penmiss};
  for(const id of ids){const x=est(id);for(const [k,ev,gm] of x.ev){
    const key=gm.id+':'+ev.num+':'+ev.order+':'+k;
    const pts=val[k](id),ow=(own[id]||[]).map(o=>({...o,d:pts*o.m}));
    const jab=[];
    ow.forEach(o=>{if(o.m>=2&&pts>0)jab.push(`الكابتن شغّال يا ${nick(o.e)} 🔥`);else if(o.m>=2&&pts<0)jab.push(`كابتن ${nick(o.e)} يخرّب عليه 🤡`);else if(o.m==0&&pts>0)jab.push(`و${nick(o.e)} حاطه على الدكة 🙃`)});
    (sold[id]||[]).forEach(e=>{if(pts>0)jab.push(`${nick(e)} باعه هالجولة 😂`)});
    out.push({key,k,id,min:ev.gameTimeDisplay||Math.round(ev.gameTime)+"'",t:new Date(gm.startTime).getTime()+ev.gameTime*60000,gm,ow,pts,jab:jab.slice(0,2)})}}
  return out.sort((a,b)=>b.t-a.t);
}

const ago=()=>{const s=Math.round((Date.now()-last)/1000);return last?(s<5?'الحين':`قبل ${s} ثانية`):'…'};
const short=t=>S.teams[t]?.[1]||'';
const badge=t=>{const k=T.kit(t);return `<span class="sh xs" style="background:${k[0]};color:${k[1]};border-color:${k[2]}">${esc(short(t))}</span>`};
const when=iso=>new Date(iso).toLocaleString('ar-SA-u-nu-latn',{weekday:'long',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'});
const ST={done:['✓','لعب'],dnp:['✗','ما لعب'],live:['▶','يلعب'],pre:['⏳','باقي'],bench:['⏳','دكة'],none:['–','ما عنده مباراة']};

function strip(rows){
  const owned={};rows.forEach(r=>r.pl.forEach(x=>{if(x.m>0)owned[pteam(x.id)]=(owned[pteam(x.id)]||new Set()).add(x.id)}));
  return `<div class="mx">${fixtures().sort((a,b)=>a.ko.localeCompare(b.ko)).map(f=>{const gm=f.game,lv=gm?.statusGroup==3,dn=f.dn||gm?.statusGroup==4;
    const sc=gm&&gm.statusGroup>=3?`${gm.homeCompetitor.score} - ${gm.awayCompetitor.score}`:'–';const n=(owned[f.h]?.size||0)+(owned[f.a]?.size||0);
    return `<div class="mc${lv?' on':''}"><div class="mt">${badge(f.h)}<b>${sc}</b>${badge(f.a)}</div><div class="ms">${lv?`<i class="pulse"></i>${esc(gm.gameTimeDisplay||'')}`:dn?'انتهت':esc(when(f.ko))}</div>${n?`<div class="mo">${n} من لاعبيكم</div>`:''}</div>`}).join('')}</div>`;
}

function render(){
  if(!S.picks[g]||!Object.keys(S.picks[g]).length){T.v2.innerHTML=head('التشكيلات تطلع بعد ديدلاين الجولة')+`<div class="wrap pull">${strip([])}</div>`;return}
  const rows=table(),fd=feed(rows),allDone=fixtures().every(f=>f.dn||f.game?.statusGroup==4);
  if(seen){fd.forEach(x=>{if(!seen.has(x.key))fresh.add(x.key)})}seen=new Set(fd.map(x=>x.key));
  if(view.e)return team(rows,fd);
  const nets=rows.map(r=>r.net),hi=Math.max(...nets),lo=Math.min(...nets);
  const anyLive=fixtures().some(f=>f.game?.statusGroup==3);
  let h=head(anyLive?'المباريات شغالة':allDone?(T.isFinal(g)?'الجولة انتهت ونقاطها رسمية':'المباريات خلصت، النقاط تنتظر اعتماد موقع الفانتزي'):'ما فيه مباراة شغالة الحين')+`<div class="wrap pull">${strip(rows)}`;
  const tk=fd.filter(x=>fresh.has(x.key))[0];
  if(tk)h+=`<div class="toast">${item(tk,1)}</div>`;
  h+=`<div class="box lt"><table><thead><tr><th>#</th><th>اللاعب</th><th>الجولة</th><th>المجموع</th></tr></thead><tbody>${rows.map(r=>{const d=r.was-r.rank;
    return `<tr data-e="${r.e}"><td class="n">${r.rank}${d>0?`<span class="mv u">▲${d}</span>`:d<0?`<span class="mv d">▼${-d}</span>`:''}</td><td class="who"><b>${esc(nick(r.e))}${r.net==hi?' <em class="w">بطل</em>':r.net==lo?' <em class="l">مرقعة</em>':''}</b><span>✓${r.c.done} · ▶${r.c.live} · ⏳${r.c.left}${r.cap.length?` · C ${r.cap.map(x=>`<bdi>${esc(pn(x.id))}</bdi> ${x.v}`).join(' + ')}`:''}</span></td><td class="n big">${r.net}${r.hit?`<small>-${r.hit}</small>`:''}</td><td class="n">${T.num(r.total)}</td></tr>`}).join('')}</tbody></table>
   <p class="hint">✓ لعبوا · ▶ يلعبون الحين · ⏳ باقي لهم. النقاط تقديرية للمباريات اللي ما اعتمدها موقع الفانتزي (بدون البونص). اضغط على أي اسم تشوف تشكيلته لايف.</p></div></div>`;
  h+=`<section><div class="wrap"><h2>الأخبار العاجلة</h2>${fd.length?`<div class="box fd">${fd.map(x=>item(x)).join('')}</div>`:'<div class="box"><p class="nt m" style="margin:0">للحين ما صار شي يخص لاعبينكم.</p></div>'}</div></section>`;
  h+=duel(rows);
  if(allDone&&S.next&&S.fx?.[S.next]?.length){const nf=[...S.fx[S.next]].sort((a,b)=>a[2].localeCompare(b[2]));
    h+=`<section><div class="wrap"><h2>الجولة ${S.next} الجاية</h2><div class="box"><p class="nt" style="margin-top:0">أول مباراة ${esc(when(nf[0][2]))}، وتبدأ الصفحة تتحدث لحالها أول ما تنطلق.</p><div class="nx">${nf.map(([h,a,ko])=>`<div>${badge(h)}<span>${esc(when(ko))}</span>${badge(a)}</div>`).join('')}</div></div></div></section>`}
  T.v2.innerHTML=h;fresh.clear();
}
function head(sub){return `<div class="vh"><div class="wrap"><h1>لايف · الجولة ${g}</h1><p class="sub">${esc(sub)} · <span id="ago">آخر تحديث ${ago()}</span>${err=='gh'?` · <span style="color:#ffb4c4">هذي الصفحة ما تقدر توصل لنتايج المباريات، اللايف يشتغل على </span><a class="lk" href="https://sultanalrashidi.github.io/yelo-fantasy/#live" target="_blank" rel="noopener">رابط GitHub</a>`:err?` · <span style="color:#ffb4c4">${esc(err)}</span>`:''}</p></div></div>`}
function item(x,big){
  const lbl={goal:'⚽ هدف',assist:'🅰️ أسيست',og:'🙈 هدف بالخطأ',red:'🟥 طرد',yellow:'🟨 إنذار',penmiss:'❌ ضيّع بلنتي'}[x.k];
  const vs=`${short(tidOf[x.gm.homeCompetitor.id])} ${x.gm.homeCompetitor.score}-${x.gm.awayCompetitor.score} ${short(tidOf[x.gm.awayCompetitor.id])}`;
  return `<div class="fi${fresh.has(x.key)&&!big?' new':''}"><div class="fh"><span class="fk">${lbl}</span><bdi class="fp">${esc(pn(x.id))}</bdi><span class="fm"><bdi dir="ltr">${esc(x.min)}</bdi> · <bdi dir="ltr">${esc(vs)}</bdi></span></div>
   <div class="fo">${x.ow.length?x.ow.map(o=>`<span class="${o.m==0?'b':o.d>0?'u':o.d<0?'dn':''}">${esc(nick(o.e))} ${o.m==0?'(دكة)':`${o.d>0?'+':''}${o.d}${o.m>=2?' (C)':''}`}</span>`).join(''):'<span class="m">محد عنده إياه</span>'}</div>${x.jab.length?`<p class="fj">${esc(x.jab.join(' · '))}</p>`:''}</div>`;
}
function duel(rows){
  const ents=rows.map(r=>r.e);if(ents.length<2)return '';
  const a=ents.includes(view.a)?view.a:ents[0],b=ents.includes(view.b)&&view.b!=a?view.b:ents.find(x=>x!=a);
  const ra=rows.find(r=>r.e==a),rb=rows.find(r=>r.e==b);
  const xi=r=>new Map(r.pl.filter(x=>x.m>0).map(x=>[x.id,x]));const A=xi(ra),B=xi(rb);
  const only=(X,Y)=>[...X.values()].filter(x=>!Y.has(x.id)).sort((p,q)=>q.v-p.v);
  const sel=(id,v,o)=>`<select id="${id}">${ents.map(x=>`<option value="${x}"${x==v?' selected':''}${x==o?' disabled':''}>${esc(nick(x))}</option>`).join('')}</select>`;
  const li=l=>l.length?l.map(x=>`<span><bdi>${esc(pn(x.id))}</bdi> <b>${x.v}</b> <i>${ST[x.st]?.[0]||''}</i></span>`).join(''):'<span class="m">ولا أحد</span>';
  const d=ra.net-rb.net;
  return `<section><div class="wrap"><h2>مواجهة لايف</h2><div class="box"><div class="vsl">${sel('la',a,b)}<span>ضد</span>${sel('lb',b,a)}</div>
   <div class="vsb"><div><small>${esc(nick(a))}</small><b>${ra.net}</b></div><div class="vd">${d==0?'متعادلين':`${esc(nick(d>0?a:b))} متقدم بـ${Math.abs(d)}`}</div><div><small>${esc(nick(b))}</small><b>${rb.net}</b></div></div>
   <p class="nt" style="font-weight:700">عند ${esc(nick(a))} بس</p><div class="pp">${li(only(A,B))}</div>
   <p class="nt" style="font-weight:700">عند ${esc(nick(b))} بس</p><div class="pp">${li(only(B,A))}</div>
   <p class="hint">الأساسيين بس، والكابتن محسوب مضاعف. ✓ لعب · ▶ يلعب · ⏳ باقي.</p></div></div></section>`;
}
function team(rows,fd){
  const r=rows.find(x=>x.e==view.e)||rows[0];const e=r.e;
  const card=x=>{const t=pteam(x.id),k=T.kit(t),s=ST[x.st]||['',''];
    return `<div class="pl${x.st=='dnp'?' off':''}"><div class="sh" style="background:${k[0]};color:${k[1]};border-color:${k[2]}">${esc(short(t))}</div>${x.f==1?'<span class="cv">C</span>':x.f==2?'<span class="cv v">V</span>':''}<span class="sb st ${x.st}">${s[0]}</span><div class="nmx">${esc(pn(x.id))}</div><div class="px">${x.m>0?x.v:x.p}</div></div>`};
  const xi=r.pl.slice(0,11),bench=r.pl.slice(11);
  let p='<div class="pitch">';for(const ps of[1,2,3,4]){const row=xi.filter(x=>ppos(x.id)==ps);if(row.length)p+=`<div class="ln2">${row.map(card).join('')}</div>`}
  p+=`<div class="bench"><small>الدكة</small><div class="ln2">${bench.map(card).join('')}</div></div></div>`;
  const mine=fd.filter(x=>x.ow.some(o=>o.e==e));
  T.v2.innerHTML=`<div class="vh"><div class="wrap"><div class="chips" role="group" aria-label="الفرق">${rows.map(x=>`<button type="button" data-h="#live-${x.e}" aria-pressed="${x.e==e}">${esc(nick(x.e))}</button>`).join('')}</div>
   <h1 style="margin-top:14px">${esc(nick(e))} لايف</h1><p class="sub"><a class="lk" href="#live">← الترتيب اللايف</a> · <span id="ago">آخر تحديث ${ago()}</span></p></div></div>
   <div class="wrap pull"><div class="kp"><div><small>نقاط الجولة</small><b>${r.net}</b><i>${r.hit?'بعد خصم '+r.hit:'تقديري'}</i></div><div><small>المجموع</small><b>${T.num(r.total)}</b><i>المركز ${r.rank}</i></div>
   <div><small>لعبوا / يلعبون / باقي</small><b>${r.c.done} / ${r.c.live} / ${r.c.left}</b><i>من الأساسيين</i></div><div><small>الكابتن</small><b>${r.cap.reduce((t,x)=>t+x.v,0)}</b><i>${r.cap.map(x=>esc(pn(x.id))).join(' + ')||'—'}</i></div></div>
   ${p}<p class="hint">✓ لعب · ▶ يلعب الحين · ⏳ باقي · ✗ ما لعب. التبديل التلقائي من الدكة ما ينحسب إلا بعد ما يعتمده موقع الفانتزي.</p>
   ${mine.length?`<div class="box fd" style="margin-top:12px">${mine.map(x=>item(x)).join('')}</div>`:''}</div>`;
}

async function poll(){
  try{
    const r=await fetch(`${API}games/current/?${Q}&competitions=649`,{cache:'no-store'});if(!r.ok)throw 0;
    games=(await r.json()).games||[];err='';
    const need=fixtures().filter(f=>f.game&&!f.dn&&(f.game.statusGroup==3||(f.game.statusGroup==4&&!det[f.game.id]?.done)));
    await Promise.all(need.map(async f=>{try{const x=await fetch(`${API}game/?${Q}&gameId=${f.game.id}`,{cache:'no-store'});if(x.ok){const d=(await x.json()).game;d.done=d.statusGroup==4;det[f.game.id]=d}}catch(e){}}));
  }catch(e){err=/github\.io$/.test(location.hostname)?'ما قدرت أوصل لنتايج المباريات، أعرض آخر نقاط رسمية':'gh'}
  last=Date.now();render();
  const live=fixtures().some(f=>f.game?.statusGroup==3),soon=fixtures().some(f=>!f.dn&&Date.parse(f.ko)-Date.now()<2*3600e3&&Date.parse(f.ko)>Date.now()-3*3600e3);
  clearTimeout(timer);timer=setTimeout(poll,live?15000:soon?60000:300000);
}

window.RSLlive={
  start(e){S=T.S;g=S.cur||S.gws.at(-1);T.setTab('t6');
    for(const [k,v] of Object.entries(T365)){const t=Object.entries(S.teams).find(([,x])=>x[1]==v);if(t)tidOf[k]=+t[0]}
    view.e=e||0;
    if(last&&Date.now()-last<14000){render();clearTimeout(timer);timer=setTimeout(poll,15000-(Date.now()-last))}else{T.v2.innerHTML=head('جاري التحميل');poll()}
    clearInterval(clock);clock=setInterval(()=>{const a=document.getElementById('ago');if(a)a.textContent='آخر تحديث '+ago()},1000);
  },
  stop(){clearTimeout(timer);clearInterval(clock);timer=0},
  est:id=>est(id)
};
T.v2.addEventListener('click',ev=>{const tr=ev.target.closest('.lt tr[data-e]');if(tr)location.hash='#live-'+tr.dataset.e});
T.v2.addEventListener('change',ev=>{if(ev.target.id=='la'||ev.target.id=='lb'){view[ev.target.id=='la'?'a':'b']=+ev.target.value;render()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&timer&&Date.now()-last>15000){clearTimeout(timer);poll()}});
if(/^#live/.test(location.hash))dispatchEvent(new HashChangeEvent('hashchange'));
}
