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

let S,g,timer=0,clock=0,gen=0,games=[],det={},last=0,err='',seen=null,fresh=new Set(),view={e:0,a:0,b:0},memo={},lastRows=[],lastFeed=[],lastPitch='',pitchEl=null;
let me=+(localStorage.getItem('rsl_me')||0),ac=null;
// demo mode (demo.json): replays a finished round's real matches as if live, sped up, in waves
let demo=null,raw={};
// official fantasy live points through our Cloudflare proxy (the fantasy API blocks phones directly)
const FAPI='https://yelo-fantasy.sa-1818-e23.workers.dev/';
let OFF=null,OFX=null,offAt=0;const OSEEN={};
async function offLoad(){if(demo&&!window.RSL_OFFTEST||Date.now()-offAt<45000)return;offAt=Date.now();
  try{const [a,b]=await Promise.all([fetch(`${FAPI}event/${g}/live/?lite=1`,{cache:'no-store'}),fetch(`${FAPI}fixtures/?event=${g}`,{cache:'no-store'})]);
    if(!a.ok||!b.ok)throw 0;const [x,y]=await Promise.all([a.json(),b.json()]);offRaw=x;ofxRaw=y}catch(e){offAt-=35000}}
// everything from a running match is shown DELAY late, so the page never gives a goal away before the broadcast does.
// Each poll is kept as a snapshot and the page draws the newest one that is old enough. Right after opening there is
// none yet: until then it draws the first snapshot without the last 2 minutes of play.
const DELAY=60000;
let offRaw=null,ofxRaw=null,buf=[];
// 365Scores books an own goal to the team that gains it, so competitorId is always the side whose score goes up
const isOwn=x=>/own/i.test((x.eventType?.subTypeName||'')+(x.eventType?.name||''));
function trim(s){
  const det={...s.det};let OFF=s.OFF;
  const games=s.games.map(gm=>{const d=det[gm.id];if(gm.statusGroup!=3||!d||d.statusGroup!=3)return gm;
    const cut=(d.gameTime||0)-2,late=(d.events||[]).filter(x=>x.gameTime>=cut),goals=late.filter(isGoal);
    const side=c=>({...c,score:Math.max(0,(c.score||0)-goals.filter(x=>x.competitorId==c.id).length)});
    const shown=String(d.gameTimeDisplay||'').replace(/^(\d+)'$/,(_,m)=>Math.max(1,m-2)+"'");
    const t={...d,events:(d.events||[]).filter(x=>x.gameTime<cut),gameTimeDisplay:shown,homeCompetitor:side(d.homeCompetitor),awayCompetitor:side(d.awayCompetitor)};
    det[gm.id]=t;
    // the official numbers could give the hidden event away too
    const fx=late.length&&s.OFX?.find(x=>x.team_h==tidOf[gm.homeCompetitor.id]&&x.team_a==tidOf[gm.awayCompetitor.id]);
    if(fx&&OFF)OFF=Object.fromEntries(Object.entries(OFF).map(([k,v])=>[k,v.filter(x=>x.fixture!=fx.id)]));
    return {...gm,gameTimeDisplay:shown,homeCompetitor:{...gm.homeCompetitor,score:t.homeCompetitor.score},awayCompetitor:{...gm.awayCompetitor,score:t.awayCompetitor.score}}});
  return {...s,games,det,OFF}}
const running=()=>buf.some(s=>s.games.some(x=>x.statusGroup==3));
function pick(){
  const now=Date.now();buf=buf.filter(s=>now-s.t<DELAY+45000);if(!buf.length)return;
  const old=buf.filter(s=>now-s.t>=DELAY).at(-1),s=!running()?buf.at(-1):old||trim(buf[0]);
  games=s.games;det=s.det;OFF=s.OFF;OFX=s.OFX}
// one player's official line for one match; null until the official numbers are here
const sumPts=x=>(x?.stats||[]).reduce((a,s)=>a+(s.points||0),0);
// a player's lines for one match as [stat, how many, points], named as the fantasy site names them
const rowsOf=x=>(x?.stats||[]).map(s=>[s.identifier,s.value,s.points||0]),sumRows=l=>l.reduce((a,x)=>a+x[2],0);
function offOf(pid,f){
  const fx=OFF&&OFX?.find(x=>x.team_h==f.h&&x.team_a==f.a);if(!fx)return null;
  const ex=OFF[pid]?.find(x=>x.fixture==fx.id),sv=k=>ex?.stats.find(s=>s.identifier==k);
  return {ex,sv,fin:fx.finished||fx.finished_provisional,tot:sumPts(ex),mins:sv('minutes')?.value||0,bon:sv('bonus')?.points||0}}
// what the fantasy site itself shows for a player in this round right now
const offPts=pid=>OFF&&!demo&&!T.isFinal(g)?(OFF[pid]||[]).reduce((a,x)=>a+sumPts(x),0):S.pts[g]?.[pid]??0;
const offMin=pid=>OFF&&!demo&&!T.isFinal(g)?(OFF[pid]||[]).some(x=>x.stats.some(s=>s.identifier=='minutes'&&s.value>0)):S.mins[g]?.[pid]>0;
// corrections to a running match from the official numbers: assists 365 does not show (penalty won, deflections),
// fan MOTM, winning goal, official bonus once added
function offFix(pid,f,gm,d,r){
  const o=offOf(pid,f);if(!o?.ex)return r;
  const oa=o.sv('assists')?.value||0,ea=r.ev.filter(e=>e[0]=='assist').length;
  for(let k=ea;k<oa;k++){const key=pid+':'+o.ex.fixture+':'+k;OSEEN[key]??=Math.max(1,Math.round(d.gameTime||90));
    r.ev.push(['assist',{num:'f'+k,order:pid,gameTime:OSEEN[key],addedTime:0,gameTimeDisplay:OSEEN[key]+"'"},gm])}
  if(oa>ea)r.bd=[...r.bd.filter(x=>x[0]!='assists'),['assists',oa,oa*SC.assist]];
  for(const k of['fmmp','winning_goals']){const s=o.sv(k);if(s?.points)r.bd.push([k,s.value,s.points])}
  if(o.bon){r.bd.push(['bonus',o.sv('bonus').value,o.bon]);r.bon=o.bon}
  r.p=sumRows(r.bd);
  return r}
const esc=T.esc,nick=T.nick,pn=T.pn,pteam=T.pteam,ppos=T.ppos;
const tidOf={};
// 365Scores keeps a goal cancelled by VAR in the list as "Goal Disallowed": it is not a goal
const isGoal=x=>/goal/i.test(x.eventType?.name||'')&&!/disallow|cancel/i.test(x.eventType.name);
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/ø/g,'o').replace(/ł/g,'l').replace(/[^a-z ]/g,' ').replace(/\b(al|el|bin|ibn)\b/g,' ').replace(/\s+/g,' ').trim();

const REAL=()=>demo?.mode=='real';
function fixtures(){if(REAL())return games.map(d=>({h:tidOf[d.homeCompetitor.id],a:tidOf[d.awayCompetitor.id],ko:d.startTime,st:false,dn:false,game:d}));return (S.fx?.[g]||[]).map(([h,a,ko,st,dn,hs,as])=>({h,a,ko,st,hs,as,dn:demo?false:dn,game:games.find(x=>tidOf[x.homeCompetitor.id]==h&&tidOf[x.awayCompetitor.id]==a)}))}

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
  const t=pteam(pid),fs=fixtures().filter(f=>f.h==t||f.a==t),off=REAL()?0:offPts(pid),om=!REAL()&&offMin(pid);
  if(!fs.length)return {st:'none',p:0,ev:[]};
  if(!demo&&(T.isFinal(g)||S.done?.[g]?.includes(t)||fs.every(f=>f.dn)))return {st:om?'done':'dnp',p:off,ev:[],off:1};
  const parts=fs.map(f=>f.dn&&(demo||!offOf(pid,f))?null:one(pid,f));
  if(parts.some(x=>x&&x.off)||(parts.includes(null)&&parts.some(x=>x&&x.st!='pre')))return {st:parts.some(x=>x?.st=='live')?'live':parts.some(x=>x?.st=='pre')?'pre':om?'done':'dnp',p:off,ev:[],off:1};
  const ok=parts.filter(Boolean),p=ok.reduce((a,x)=>a+x.p,0)+(parts.includes(null)?off:0),ev=ok.flatMap(x=>x.ev),bon=ok.reduce((a,x)=>a+(x.bon||0),0);
  const st=['live','pre','bench','done','dnp'].find(k=>ok.some(x=>x.st==k))||'dnp';
  return {st:st=='done'&&ok.some(x=>x.st=='pre')?'pre':st,p,ev,bon,ko:ok.find(x=>x.ko)?.ko,parts};
}
// a match the fantasy site has finished counts exactly what the site gives; bonus shows only once the site adds it
function one(pid,f){
  const r=estOne(pid,f),o=demo?null:offOf(pid,f);if(!o?.fin)return r;
  return {st:o.mins>0?'done':'dnp',p:o.tot,ev:r.ev||[],mins:o.mins,bon:o.bon,bd:rowsOf(o.ex),src:'off'}}
function estOne(pid,f){
  const pos=ppos(pid),gm=f.game,d=gm&&det[gm.id];
  if(!gm)return f.st?{off:1}:{st:'pre',p:0,ev:[],ko:f.ko};
  // a postponed match: its players have not played this round, so the bench comes on for them as for anyone who did not play
  if(gm.pp)return {st:'dnp',p:0,ev:[]};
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
  // every line of the count is kept as [stat, how many, points]; the player's points are their sum
  const bd=[['minutes',mins,mins>=60?2:1]],add=(k,v,pt)=>{if(pt)bd.push([k,v,pt])},n={goal:0,assist:0,og:0,red:0,yellow:0,penmiss:0},hit=(k,x)=>{n[k]++;ev.push([k,x,gm])};
  for(const x of evs){const nm=x.eventType?.name||'',sub=x.eventType?.subTypeName||'';
    if(isGoal(x)&&!/own/i.test(sub+nm)&&x.playerId==m.id)hit('goal',x);
    else if(isGoal(x)&&!/own/i.test(sub+nm)&&(x.extraPlayers||[])[0]==m.id)hit('assist',x);
    else if(/own/i.test(sub+nm)&&x.playerId==m.id)hit('og',x);
    else if(/red/i.test(nm)&&x.playerId==m.id)hit('red',x);
    else if(/yellow/i.test(nm)&&x.playerId==m.id)hit('yellow',x);
    else if(/miss/i.test(nm+sub)&&/pen/i.test(nm+sub)&&x.playerId==m.id)hit('penmiss',x)}
  add('goals_scored',n.goal,n.goal*SC.goal[pos]);add('assists',n.assist,n.assist*SC.assist);add('own_goals',n.og,n.og*SC.og);
  add('red_cards',n.red,n.red*SC.red);add('yellow_cards',n.yellow,n.yellow*SC.yellow);add('penalties_missed',n.penmiss,n.penmiss*SC.penmiss);
  const opp=[d.homeCompetitor,d.awayCompetitor].find(c=>c.id!=m.competitorId),con=Math.max(0,opp?.score??0);
  if(mins>=60&&con==0)add('clean_sheets',1,SC.cs[pos]);
  // per-stat points, thresholds read from the fantasy site's own live breakdown
  const cbi=stat(lm,/^Clearances$/i)+stat(lm,/^Interceptions$/i)+stat(lm,/^Blocks$/i),per=(k,re,by,sign=1)=>{const v=stat(lm,re);add(k,v,sign*Math.floor(v/by))};
  if(pos==1){add('goals_conceded',con,-Math.max(0,con-1));per('saves',/^Goalkeeper Saves$/i,2);add('clearances_blocks_interceptions',cbi,Math.floor(cbi/10))}
  else{if(pos==2)add('goals_conceded',con,-Math.floor(con/2));
    per('won_tackle',/^Tackles Won$/i,pos==4?2:3);
    per('accurate_pass',/^Passes Completed$/i,40);
    add('clearances_blocks_interceptions',cbi,Math.floor(cbi/6));
    per('shot_target',/^Shots On Target$/i,pos==2?2:3);
    per('big_chance_created',/^Big Chances Created$/i,pos==2?1:2);
    per('big_chance_missed',/^Big Chances Missed$/i,2,-1)}
  return offFix(pid,f,gm,d,{st:live&&!subOut&&(lm?.status==1||subIn)?'live':'done',p:sumRows(bd),ev,mins,bon:0,bd,src:'est'});
}

// What a player's number is made of, one entry per match of his club this round. The lines are the fantasy site's own
// once it has settled the match (src 'off'); while a match runs they are this page's count from the match events
// ('est'). rows is null when a match has points but their lines could not be read. offSoFar: what the site gives so far.
function explain(pid){
  const t=pteam(pid),x=est(pid);
  const ms=fixtures().filter(f=>f.h==t||f.a==t).map((f,i)=>{const gm=f.game,pt=x.parts?.[i],o=demo?null:offOf(pid,f),on=gm?.statusGroup==3;
    const over=!on&&!!(f.dn||gm?.statusGroup==4||offFin(f));
    return {h:f.h,a:f.a,on,over,sc:gm&&gm.statusGroup>=3?[gm.homeCompetitor.score,gm.awayCompetitor.score]:f.dn&&f.hs!=null?[f.hs,f.as]:null,
      tag:on?String(gm.gameTimeDisplay||''):over?'انتهت':gm?.pp?'مؤجلة':when(gm?.startTime||f.ko),
      rows:x.parts?(pt?pt.bd||[]:null):o?rowsOf(o.ex):null,src:x.parts?pt?.src||'':'off',st:pt?.st||'',offSoFar:o?.ex?o.tot:null}});
  return {p:x.p,st:x.st,ms}}
// the same for a round this page is not counting (an old one): its official lines are fetched when a player is opened
const RND={};
function roundOff(n){
  const c=RND[n];if(c&&(c.fin||Date.now()-c.t<60000))return c.p;
  const p=Promise.all([fetch(`${FAPI}event/${n}/live/?lite=1`,{cache:'no-store'}),fetch(`${FAPI}fixtures/?event=${n}`,{cache:'no-store'})])
    .then(async([a,b])=>{if(!a.ok||!b.ok)throw 0;return {off:await a.json(),fx:await b.json()}});
  RND[n]={t:Date.now(),fin:T.isFinal(n),p};p.catch(()=>{if(RND[n]?.p==p)delete RND[n]});return p}
async function explainOld(pid,n){
  const {off,fx}=await roundOff(n),ex=off[pid]||[],t=pteam(pid),fin=T.isFinal(n);
  // the matches he has lines for; a player with none is shown against his club's matches of that round
  const ms=fx.filter(f=>ex.length?ex.some(x=>x.fixture==f.id):f.team_h==t||f.team_a==t).sort((a,b)=>String(a.kickoff_time).localeCompare(String(b.kickoff_time))).map(f=>{
    const over=!!(f.finished||f.finished_provisional),on=!!f.started&&!over;
    // a match still running in a round that is not final: its lines stay on the live page, one minute late
    return {h:f.team_h,a:f.team_a,on:false,over,wait:on&&!fin,sc:over&&f.team_h_score!=null?[f.team_h_score,f.team_a_score]:null,
      tag:over?'انتهت':on?'شغالة':f.kickoff_time?when(f.kickoff_time):'',rows:on&&!fin?null:rowsOf(ex.find(x=>x.fixture==f.id)),src:'off',st:'',offSoFar:null}});
  return {ms}}

// live auto-subs as the fantasy site will apply them: a starter whose matches are over without playing makes way
// for the first bench player (in bench order) who has played, keeping at least 1 GK, 3 DEF, 2 MID, 1 FWD
// pdbus chip: every defender counts double and nobody is captain
const bus=e=>S.chip[g]?.[e]=='pdbus';
const dbl=o=>o.m>=2?(bus(o.e)?' (×2)':' (C)'):'';
function autosub(pl,e){
  if(T.isFinal(g)&&!demo)return [];
  const subs=[],act=()=>pl.filter(x=>x.m>0),cnt=ps=>act().filter(x=>ppos(x.id)==ps).length,MIN={1:1,2:3,3:2,4:1};
  // a captain who did not play hands the double to his vice, whether or not someone comes on for him
  const cp=pl.find(x=>x.f==1&&x.m>1&&x.st=='dnp'),vc=cp&&S.chip[g]?.[e]!='2capt'&&!bus(e)&&pl.find(y=>y.f==2&&y.m>0&&y.st!='dnp');
  if(vc){vc.m=cp.m;cp.m=1}
  for(const x of pl.slice(0,11)){if(x.m<=0||x.st!='dnp')continue;
    for(const b of pl.slice(11)){if(b.m>0||b.in||!(b.st=='done'||b.st=='live'))continue;
      const po=ppos(x.id),pi=ppos(b.id);if((po==1)!=(pi==1))continue;
      if(po!=pi&&cnt(po)-1<MIN[po])continue;
      b.m=bus(e)&&pi==2?2:1;b.in=x.id;x.m=0;x.out=b.id;subs.push([b.id,x.id]);break}}
  return subs;
}
function table(){
  const ents=T.order(T.R.at(-1).gw).filter(e=>S.picks[g]?.[e]);
  const rows=ents.map(e=>{const pk=S.picks[g][e],h=T.H(e,g)||[0,0,0,0,0],hit=REAL()?0:h[3];
    const pl=pk.map(([id,m,f])=>({id,m,f,...est(id)})),offG=pl.reduce((a,x)=>a+offPts(x.id)*x.m,0);
    const subs=autosub(pl,e);let gross=0,c={done:0,live:0,left:0},burn=0;
    pl.forEach((x,i)=>{x.v=x.p*x.m;gross+=x.v;
      if(x.m>0&&!(REAL()&&x.st=='none')){if(x.st=='live')c.live++;else if(x.st=='pre'||x.st=='bench')c.left++;else c.done++}
      else if(i>=11&&(x.st=='done'||x.st=='live'))burn+=x.p});
    const prev=REAL()?h[1]:h[1]-(h[0]-hit),net=gross-hit;
    const cap=bus(e)?[]:pl.filter(x=>x.m>=2&&(x.f==1||x.f==2||S.chip[g]?.[e]=='2capt'));
    const def=bus(e)?pl.filter(x=>x.m>=2).reduce((a,x)=>a+x.v,0):null;
    return {e,pl,def,net,gross,q:demo?0:gross-offG,hit,total:prev+net,prev,c,cap,subs,burn}});
  const byPrev=[...rows].sort((a,b)=>b.prev-a.prev).map(x=>x.e);
  rows.sort((a,b)=>b.total-a.total||b.net-a.net);
  rows.forEach((r,i)=>{r.rank=i+1;r.was=byPrev.indexOf(r.e)+1});
  return rows;
}

function feed(rows){
  const own={};rows.forEach(r=>r.pl.forEach(x=>{(own[x.id]=own[x.id]||[]).push({e:r.e,m:x.m,f:x.f})}));
  const sold={};Object.entries(REAL()?{}:S.tr?.[g]||{}).forEach(([e,l])=>l.forEach(([o])=>(sold[o]=sold[o]||[]).push(+e)));
  const ids=new Set([...Object.keys(own),...Object.keys(sold)].map(Number)),out=[];
  const lbl={goal:'⚽ هدف',assist:'🅰️ أسيست',og:'🙈 هدف بالخطأ',red:'🟥 طرد',yellow:'🟨 إنذار',penmiss:'❌ ضيّع بلنتي'};
  const val={goal:p=>SC.goal[ppos(p)],assist:()=>SC.assist,og:()=>SC.og,red:()=>SC.red,yellow:()=>SC.yellow,penmiss:()=>SC.penmiss};
  for(const id of ids){const x=est(id);for(const [k,ev,gm] of x.ev){
    const key=gm.id+':'+ev.num+':'+ev.order+':'+k;
    const pts=val[k](id),ow=(own[id]||[]).map(o=>({...o,d:pts*o.m}));
    const jab=[];
    ow.forEach(o=>{if(o.m>=2&&pts>0)jab.push(bus(o.e)?`دفاع ${nick(o.e)} بالدبل شغّال 🔥`:`الكابتن شغّال يا ${nick(o.e)} 🔥`);else if(o.m>=2&&pts<0)jab.push(bus(o.e)?`دفاع ${nick(o.e)} بالدبل يخرّب عليه 🤡`:`كابتن ${nick(o.e)} يخرّب عليه 🤡`);else if(o.m==0&&pts>0)jab.push(`و${nick(o.e)} حاطه على الدكة 🙃`)});
    (sold[id]||[]).forEach(e=>{if(pts>0)jab.push(`${nick(e)} باعه هالجولة 😂`)});
    const uq=(own[id]||[]).length==1&&ow[0].m>0&&pts>0?ow[0]:null;
    out.push({key,k,id,min:ev.gameTimeDisplay||Math.round(ev.gameTime)+"'",t:(gm._t0??Date.parse(gm.startTime))+(ev.gameTime+(ev.addedTime||0)/100+(ev.gameTime>45?15:0))*60000/(demo&&demo.speed||1),gm,ow,pts,uq,jab:jab.slice(0,2)})}}
  // 🧤 clean sheet gone: the first goal a team concedes costs its GK/DEF/MID owners their clean-sheet points
  for(const f of fixtures()){const d=f.game&&det[f.game.id];if(!d)continue;
    const goals=(d.events||[]).filter(x=>isGoal(x)).sort((a,b)=>a.gameTime-b.gameTime);
    for(const side of [d.homeCompetitor,d.awayCompetitor]){const tid=tidOf[side.id];if(!tid)continue;
      const g1=goals.find(x=>x.competitorId!=side.id);if(!g1)continue;
      const lost={};
      rows.forEach(r=>r.pl.forEach(x=>{if(x.m<=0||pteam(x.id)!=tid||!SC.cs[ppos(x.id)])return;
        const mb=member(x.id,f.game,d);if(!mb)return;const lm=lineupOf(d,mb.competitorId,mb.id);
        const evs=d.events||[],inn=evs.find(y=>/sub/i.test(y.eventType?.name)&&y.playerId==mb.id),out=evs.find(y=>/sub/i.test(y.eventType?.name)&&(y.extraPlayers||[]).includes(mb.id));
        const on=(lm?.status==1&&!(out&&out.gameTime<g1.gameTime))||(inn&&inn.gameTime<=g1.gameTime&&!(out&&out.gameTime<g1.gameTime));if(!on)return;
        const L=lost[r.e]=lost[r.e]||{e:r.e,m:1,d:0,names:[]};L.d-=SC.cs[ppos(x.id)]*x.m;L.names.push(pn(x.id))}));
      const ow=Object.values(lost);if(!ow.length)continue;
      const scorer=isOwn(g1)?null:(()=>{for(const [id,list] of Object.entries(own)){const mb=member(+id,f.game,d);if(mb&&mb.id==g1.playerId)return {id:+id,list}}return null})();
      const jab=[];const by=scorer?.list.filter(o=>o.m>0).map(o=>o.e)||[];
      ow.sort((p,q)=>p.d-q.d);const big=ow[0],hit=by.filter(e=>e!=big.e);
      jab.push(hit.length?`لاعب ${hit.slice(0,2).map(nick).join(' و')}${hit.length>2?' وغيرهم':''} سجل وطيّر الكلين شيت عن ${nick(big.e)} (${big.d}) 😂`:`أكبر متضرر ${nick(big.e)} (${big.d})`);
      out.push({key:f.game.id+':cs:'+side.id,k:'cs',tid,id:scorer?.id||null,min:g1.gameTimeDisplay||Math.round(g1.gameTime)+"'",
        t:(f.game._t0??Date.parse(f.game.startTime))+(g1.gameTime+(g1.gameTime>45?15:0))*60000/(demo&&demo.speed||1)+1,gm:f.game,ow,pts:-1,jab:jab.slice(0,3)})}}
  return out.sort((a,b)=>b.t-a.t);
}

const ago=()=>{const s=Math.round((Date.now()-last)/1000);return last?(s<5?'الحين':`قبل ${s} ثانية`):'…'};
// under a round score: how much of it the fantasy site has not given yet, and the transfer cost
const ltr=n=>`<bdi dir="ltr">${n}</bdi>`;
const qTxt=r=>r.q>0?`منها ${r.q} تقديري`:r.q<0?`${ltr(r.q)} تقديري`:'';
const sub2=r=>`${r.q?`<small class="q">${qTxt(r)}</small>`:''}${r.hit?`<small>${ltr(-r.hit)} خصم</small>`:''}`;
const short=t=>S.teams[t]?.[1]||'';
const badge=t=>{const k=T.kit(t);return `<span class="sh xs" style="background:${k[0]};color:${k[1]};border-color:${k[2]}">${esc(short(t))}</span>`};
const when=iso=>new Date(iso).toLocaleString('ar-SA-u-nu-latn',{weekday:'long',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'});
const ST={done:['✓','لعب'],dnp:['✗','ما لعب'],live:['▶','يلعب'],pre:['⏳','باقي'],bench:['⏳','دكة'],none:['–','ما عنده مباراة']};

// matches row: running first, then the coming ones (today's are the nearest), finished ones last with the newest first
const mxGroup=f=>f.game?.statusGroup==3?0:f.dn||f.game?.statusGroup==4||offFin(f)?2:1;
const offFin=f=>{const x=!demo&&OFX?.find(x=>x.team_h==f.h&&x.team_a==f.a);return !!(x&&(x.finished||x.finished_provisional))};
const mxOrder=(a,b)=>{const p=mxGroup(a),q=mxGroup(b);return p-q||(p==2?b.ko.localeCompare(a.ko):a.ko.localeCompare(b.ko))};
function strip(rows){
  const owned={};rows.forEach(r=>r.pl.forEach(x=>{if(x.m>0)owned[pteam(x.id)]=(owned[pteam(x.id)]||new Set()).add(x.id)}));
  return `<div class="mx">${fixtures().sort(mxOrder).map(f=>{const gm=f.game,lv=gm?.statusGroup==3,dn=f.dn||gm?.statusGroup==4;
    const sc=gm&&gm.statusGroup>=3?`${gm.homeCompetitor.score} - ${gm.awayCompetitor.score}`:f.dn&&f.hs!=null?`${f.hs} - ${f.as}`:'–';const n=(owned[f.h]?.size||0)+(owned[f.a]?.size||0);
    const k=f.h+'-'+f.a;
    return `<div class="mc${lv?' on':''}${view.mx==k?' sel':''}" data-k="${k}" role="button" tabindex="0" aria-expanded="${view.mx==k}"><div class="mt">${badge(f.h)}<b>${sc}</b>${badge(f.a)}</div><div class="ms">${lv?`<i class="pulse"></i><bdi dir="ltr">${esc(gm.gameTimeDisplay||'')}</bdi>`:dn?'انتهت':gm?.pp?'مؤجلة':demo&&gm&&!REAL()?`تبدأ بعد ${gm._in} د`:esc(when(f.ko))}</div>${scorers(gm)}${n?`<div class="mo">${n} من لاعبيكم</div>`:''}</div>`}).join('')}</div>`;
}
// goal summary under the score: scorer, minute and assist (from 365 events)
function scorers(gm){if(!gm||gm.statusGroup<3)return '';const d=det[gm.id]||gm,M={};(d.members||[]).forEach(m=>M[m.id]=m);
  const nm=id=>{const m=M[id];return m?esc(m.shortName||m.name):''};
  const gs=(d.events||[]).filter(x=>isGoal(x)).sort((a,b)=>a.gameTime-b.gameTime);if(!gs.length)return '';
  return `<div class="mg">${gs.map(x=>{const og=/own/i.test((x.eventType?.subTypeName||'')+(x.eventType?.name||'')),pen=/pen/i.test(x.eventType?.subTypeName||''),a=(x.extraPlayers||[])[0],tm=tidOf[x.competitorId];
    return `<div><b>⚽ <bdi>${nm(x.playerId)||'هدف'}</bdi>${og?' (عكسي)':pen?' (بلنتي)':''} <bdi dir="ltr">${Math.ceil(x.gameTime)}'</bdi>${tm?` <small>${esc(short(tm))}</small>`:''}</b>${a&&!og&&nm(a)?`<span>صناعة <bdi>${nm(a)}</bdi></span>`:''}</div>`}).join('')}</div>`}

// 1. my team: sound and vibration when one of my players does something
function audio(){if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}ac?.resume?.();return ac}
function beep(up){const a=audio();if(!a||localStorage.getItem('rsl_snd')!='1')return;const t=a.currentTime;
  (up?[660,880,1100]:[420,300]).forEach((f,i)=>{const o=a.createOscillator(),gn=a.createGain();o.frequency.value=f;o.type='triangle';gn.gain.setValueAtTime(.0001,t+i*.14);gn.gain.exponentialRampToValueAtTime(.25,t+i*.14+.02);gn.gain.exponentialRampToValueAtTime(.0001,t+i*.14+.13);o.connect(gn).connect(a.destination);o.start(t+i*.14);o.stop(t+i*.14+.14)})}
function alertMine(x){const o=x.ow.find(o=>o.e==me&&o.m>0);if(!o||!o.d)return null;
  if(navigator.userActivation?.hasBeenActive!==false)navigator.vibrate?.(o.d>0?[200,80,200]:[400]);beep(o.d>0);
  const t={cs:'🧤 طار الكلين شيت عنك',goal:'⚽ لاعبك سجل!',assist:'🅰️ لاعبك صنع!',og:'🙈 لاعبك سجل بالغلط',red:'🟥 لاعبك انطرد',yellow:'🟨 لاعبك أخذ إنذار',penmiss:'❌ لاعبك ضيّع بلنتي'}[x.k];
  return `<div class="toast mine ${o.d>0?'up':'dn'}"><b>${t} ${o.d>0?'+':''}${o.d}</b><span><bdi>${esc(x.k=='cs'?short(x.tid):pn(x.id))}</bdi> · <bdi dir="ltr">${esc(x.min)}</bdi></span></div>`}
// everyone: sound and vibration for any league event
function ping(x){const up=x.k=='goal'||x.k=='assist';
  if(navigator.userActivation?.hasBeenActive!==false)navigator.vibrate?.(up?[200,80,200]:[400]);beep(up)}
// 5. who wins the round, who is the مرقعة, and what it takes
function race(rows,allDone){
  const s=[...rows].sort((a,b)=>b.gross-a.gross),top=s[0],bot=s.at(-1),left=r=>r.c.left+r.c.live,pl=n=>n==1?'لاعب واحد':n==2?'لاعبين':n+' لاعبين';
  if(s.length<2)return '';
  const ch=s.slice(1).filter(r=>left(r)>0).slice(0,2),up=s.at(-2);
  let a=`<b>${esc(nick(top.e))}</b> ${allDone?'بطل الجولة':'يتصدر الجولة'} بـ${ltr(top.gross)}`;
  if(!allDone)a+=ch.length?'، '+ch.map(r=>`${esc(nick(r.e))} يبعد ${top.gross-r.gross} وباقي له ${pl(left(r))}`).join('، و'):'، ومحد باقي له لاعبين يلحقونه';
  let b=`<b>${esc(nick(bot.e))}</b> ${allDone?'مرقعة الجولة':'بالمرقعة'} بـ${ltr(bot.gross)}`;
  if(!allDone)b+=left(bot)?`، يحتاج ${up.gross-bot.gross+1} نقطة عشان يطلع ويعدّي ${esc(nick(up.e))}، وباقي له ${pl(left(bot))}`:`، وما باقي له لاعبين، أمره بيد غيره 🙃`;
  return `<div class="box race"><p>🏆 ${a}</p><p>🩹 ${b}</p></div>`;
}
// 7. picture of the live table for the group chat
async function shareImg(){
  const rows=lastRows,W=1080,rh=104,H=330+rows.length*rh+170,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  await document.fonts?.ready;const F='"IBM Plex Sans Arabic",Tajawal,sans-serif';
  const gr=x.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#1e0b54');gr.addColorStop(1,'#2d1480');x.fillStyle=gr;x.fillRect(0,0,W,H);
  x.direction='rtl';x.textAlign='right';x.fillStyle='#fff';x.font=`900 66px ${F}`;x.fillText(`لايف · الجولة ${g}`,W-60,120);
  x.font=`500 32px ${F}`;x.fillStyle='rgba(255,255,255,.75)';x.fillText(new Date().toLocaleString('ar-SA-u-nu-latn',{weekday:'long',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'}),W-60,180);
  const nets=rows.map(r=>r.gross),hi=Math.max(...nets),lo=Math.min(...nets);
  rows.forEach((r,i)=>{const y=250+i*rh;x.fillStyle=r.gross==hi?'#2ff3c3':r.gross==lo?'#ff2e63':'rgba(255,255,255,.08)';x.beginPath();x.roundRect(50,y,W-100,rh-16,22);x.fill();
    const dark=r.gross==hi;x.fillStyle=dark?'#0b0626':'#fff';x.font=`800 40px ${F}`;x.textAlign='right';x.fillText(`${r.rank}. ${nick(r.e)}`,W-90,y+60);
    x.textAlign='left';x.font=`900 46px ${F}`;x.fillText(String(r.gross),300,y+62);const gw=x.measureText(String(r.gross)).width;x.font=`500 30px ${F}`;if(r.hit){x.direction='ltr';x.fillText('-'+r.hit,312+gw,y+60);x.direction='rtl'}x.fillStyle=dark?'#0b0626':'rgba(255,255,255,.7)';x.fillText(T.num(r.total),90,y+60)});
  const n=lastFeed[0];x.textAlign='right';x.fillStyle='#fff';x.font=`700 34px ${F}`;
  if(n)x.fillText(`آخر خبر: ${({goal:'هدف',assist:'أسيست',og:'هدف بالخطأ',red:'طرد',yellow:'إنذار',penmiss:'بلنتي ضايع',cs:'طار الكلين شيت'})[n.k]} ${n.k=='cs'?short(n.tid):pn(n.id)} ${n.min}`,W-60,H-110);
  x.font=`500 28px ${F}`;x.fillStyle='rgba(255,255,255,.6)';x.fillText('sultanalrashidi.github.io/yelo-fantasy',W-60,H-55);
  const blob=await new Promise(r=>c.toBlob(r,'image/png')),file=new File([blob],`live-gw${g}.png`,{type:'image/png'});
  if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:`لايف الجولة ${g}`})}catch(e){}}
  else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click()}
}

// a redraw must not move the sideways rows (matches, teams) back to their start
function render(){
  const pos=['.mx','.chips'].map(q=>[q,T.v2.querySelector(q)?.scrollLeft||0]);
  draw();
  pos.forEach(([q,x])=>{const el=x&&T.v2.querySelector(q);if(el)el.scrollLeft=x});
}
function draw(){
  if(!S.picks[g]||!Object.keys(S.picks[g]).length){if(!view.watch)T.v2.innerHTML=head('التشكيلات تطلع بعد ديدلاين الجولة')+`<div class="wrap pull">${strip([])}</div>`;return}
  // the table goes to the other pages too, so they count the running round exactly as this page does
  const rows=lastRows=table(),allDone=fixtures().every(f=>f.dn||f.game?.statusGroup==4||f.game?.pp);
  T.live?.(rows,{g,demo:!!demo,dead:!games.length&&!OFF,over:allDone});
  if(view.watch)return view.watch();
  const fd=feed(rows);lastFeed=fd;
  if(seen){fd.forEach(x=>{if(!seen.has(x.key))fresh.add(x.key)})}seen=new Set(fd.map(x=>x.key));
  if(view.e)return team(rows,fd);
  const nets=rows.map(r=>r.gross),hi=Math.max(...nets),lo=Math.min(...nets);
  const anyLive=fixtures().some(f=>f.game?.statusGroup==3);
  let h=head(anyLive?(demo?'المباريات شغالة':'المباريات شغالة، ومتأخرين دقيقة عشان ما نحرق عليكم'):allDone?REAL()?'المباراة خلصت، والتجربة ما تنحسب':(T.isFinal(g)&&!demo?'الجولة انتهت ونقاطها رسمية':'المباريات خلصت، النقاط تنتظر اعتماد موقع الفانتزي'):'ما فيه مباراة شغالة الحين')+`<div class="wrap pull">${strip(rows)}${mxPanel(rows)}`;
  const nw=fd.filter(x=>fresh.has(x.key)),mx=me&&nw.find(x=>x.ow.some(o=>o.e==me&&o.m>0&&o.d)),mine=mx&&alertMine(mx);
  if(mine)h+=mine;else if(nw[0]){if(me==-1)ping(nw[0]);h+=`<div class="toast">${item(nw[0],1)}</div>`}
  h+=`<div class="mybar"><label>فريقي <select id="me"><option value="0">—</option><option value="-1"${me==-1?' selected':''}>📣 الكل</option>${rows.map(r=>`<option value="${r.e}"${r.e==me?' selected':''}>${esc(nick(r.e))}</option>`).join('')}</select></label><button type="button" id="snd" aria-pressed="${localStorage.getItem('rsl_snd')=='1'}">${localStorage.getItem('rsl_snd')=='1'?'🔔 الصوت شغال':'🔕 شغّل الصوت'}</button><button type="button" id="shot">📸 صورة للقروب</button></div>`;
  h+=race(rows,allDone);
  h+=`<div class="box lt"><table><thead><tr><th>#</th><th>اللاعب</th><th>الجولة</th><th>المجموع</th></tr></thead><tbody>${rows.map(r=>{const d=r.was-r.rank;
    return `<tr data-e="${r.e}"${r.e==me?' class="me"':''}><td class="n">${r.rank}${d>0?`<span class="mv u">▲${d}</span>`:d<0?`<span class="mv d">▼${-d}</span>`:''}</td><td class="who"><b>${esc(nick(r.e))}${r.gross==hi?' <em class="w">بطل</em>':r.gross==lo?' <em class="l">مرقعة</em>':''}</b><span>✓${r.c.done} · ▶${r.c.live} · ⏳${r.c.left}${r.cap.length?` · C ${r.cap.map(x=>`<bdi>${esc(pn(x.id))}</bdi> ${x.v}`).join(' + ')}`:''}${r.def!=null?` · 🛡️ الدفاع ×2: ${r.def}`:''}${r.subs.length?` · ↑ ${r.subs.map(([i])=>`<bdi>${esc(pn(i))}</bdi>`).join('، ')}`:''}${r.burn?` · 🔥 دكة ${r.burn}`:''}</span></td><td class="n big">${r.gross}${sub2(r)}</td><td class="n">${T.num(r.total)}</td></tr>`}).join('')}</tbody></table>
   <p class="hint">✓ لعبوا · ▶ يلعبون الحين · ⏳ باقي لهم. ↑ دخل من الدكة · 🔥 نقاط انحرقت على الدكة. الجولة والبطل والمرقعة قبل خصم الانتقالات، والخصم ينحسب في المجموع بس. "تقديري" يعني نقاط ما نزلت في موقع الفانتزي للحين، والبونص ينحسب أول ما ينزل رسمي. اضغط على أي اسم تشوف تشكيلته لايف.</p></div></div>`;
  h+=`<section><div class="wrap"><h2>الأخبار العاجلة</h2>${fd.length?`<div class="box fd">${fd.map(x=>item(x)).join('')}</div>`:'<div class="box"><p class="nt m" style="margin:0">للحين ما صار شي يخص لاعبينكم.</p></div>'}</div></section>`;
  h+=duel(rows);
  T.v2.innerHTML=h;fresh.clear();
}
// next round: countdown to the deadline, fixtures, doubles, blanks and postponed matches
const day=iso=>new Date(iso).toLocaleString('ar-SA-u-nu-latn-ca-gregory',{weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'});
const BIG=new Set(['HIL','NAS','AHL','ITT']);
const tn=t=>`<span class="tnm">${badge(t)}<b>${esc(S.teams[t]?.[0]||'')}</b></span>`;
const hm=iso=>new Date(iso).toLocaleString('ar-SA-u-nu-latn',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'});
const dayOnly=iso=>new Date(iso).toLocaleString('ar-SA-u-nu-latn-ca-gregory',{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Riyadh'});
function nextPage(){S=T.S;T.setTab('t7');const n=S.next,dl=S.dl?.[n],nf=[...(S.fx?.[n]||[])].sort((a,b)=>a[2].localeCompare(b[2]));
  const vh=sub=>`<div class="vh"><div class="wrap"><h1>الجولة ${n||''} الجاية</h1><p class="sub">${sub}</p></div></div>`;
  if(!n||!nf.length){T.v2.innerHTML=vh('للحين ما نزلت مباريات الجولة الجاية')+'<div class="wrap pull"><div class="box"><p class="nt m" style="margin:0">ارجع بعدين.</p></div></div>';return}
  const open=dl&&Date.parse(dl)>Date.now();
  const rn=k=>+k==n?'هالجولة':'الجولة '+k,notes=[];
  Object.entries(S.ahead||{}).forEach(([k,x])=>{
    if(x.d.length)notes.push(`🔥 ${rn(k)} فيها دبل: ${x.d.map(tn).join(' و')} يلعبون مرتين، لاعبينهم ذهب.`);
    if(x.b.length)notes.push(`🚫 ${rn(k)} ${x.b.map(tn).join(' و')} ما يلعبون، اللي عنده منهم يحسب حسابه.`)});
  if(S.uns?.length)notes.push(`⏸️ مباريات مؤجلة ما لها موعد: ${S.uns.map(([h,a])=>`${tn(h)} ضد ${tn(a)}`).join('، ')}. أول ما تنحط بجولة يصير فيها دبل للفريقين.`);
  nf.filter(([h,a])=>BIG.has(short(h))&&BIG.has(short(a))).forEach(([h,a,ko])=>notes.push(`⭐ قمة الجولة: ${tn(h)} ضد ${tn(a)}، ${esc(when(ko))}.`));
  const days=[];nf.forEach(f=>{const d=dayOnly(f[2]);(days.at(-1)?.[0]==d?days.at(-1)[1]:(days.push([d,[]]),days.at(-1)[1])).push(f)});
  T.v2.innerHTML=vh(open?`الددلاين ${esc(day(dl))}`:'الددلاين راح، الجولة بدت')+`<div class="wrap pull">
   ${open?`<div class="box nxb"><p class="nt" style="margin:0 0 10px;font-weight:700">⏳ باقي على الددلاين</p><div class="cdn" data-cd="${dl}" role="timer" aria-label="الوقت الباقي على الددلاين">${cdHTML(dl)}</div><p class="nt m">بعده ما تقدر تغير تشكيلتك ولا تسوي انتقالات.</p>
     <div class="calb"><a class="cal" href="webcal://sultanalrashidi.github.io/yelo-fantasy/rsl.ics">🔔 ذكّرني بالجوال</a><a class="cal2" href="rsl.ics" download="rsl.ics">أو حمّل الملف</a></div>
     <p class="hint">يضيف كل ددلاين لتقويم جوالك، ويجيك تنبيه قبله بيوم و3 ساعات وساعة حتى لو الموقع مسكّر. بالآيفون لا تشغّل "حذف التنبيهات" وقت الاشتراك.</p></div>`:''}
  </div>
  <section><div class="wrap"><h2>انتبه</h2><div class="box">${notes.length?`<ul class="nnotes">${notes.map(x=>`<li>${x}</li>`).join('')}</ul>`:''}${!(S.uns?.length||Object.keys(S.ahead||{}).length)?'<p class="nt m"'+(notes.length?'':' style="margin:0"')+'>ما فيه دبل ولا فرق غايبة ولا مباريات مؤجلة بالجولات الجاية.</p>':''}</div></div></section>
  <section><div class="wrap"><h2>المباريات</h2>${days.map(([d,fs])=>`<div class="box fxd"><p class="fxdh">${esc(d)}</p>${fs.map(([h,a,ko])=>`<div class="fxr${BIG.has(short(h))&&BIG.has(short(a))?' big':''}">${tn(h)}<span class="fxt">${esc(hm(ko))}</span>${tn(a)}</div>`).join('')}</div>`).join('')}</div></section>`;
  scrollTo(0,0)}
function cdHTML(dl){let s=Math.max(0,Math.floor((Date.parse(dl)-Date.now())/1000));const u=[[Math.floor(s/86400),'يوم'],[Math.floor(s/3600)%24,'ساعة'],[Math.floor(s/60)%60,'دقيقة'],[s%60,'ثانية']];
  return u.map(([v,l])=>`<span><b>${String(v).padStart(2,'0')}</b><i>${l}</i></span>`).join('')}
setInterval(()=>document.querySelectorAll('[data-cd]').forEach(el=>{el.innerHTML=el.classList.contains('cdl')?cdLine(el.dataset.cd):cdHTML(el.dataset.cd)}),1000);
function cdLine(dl){const s=Math.max(0,Math.floor((Date.parse(dl)-Date.now())/1000)),d=Math.floor(s/86400),h=Math.floor(s/3600)%24,m=Math.floor(s/60)%60;
  return `⏳ ددلاين الجولة ${S.next} بعد <b>${d?d+' يوم و':''}${h} ساعة و${m} دقيقة</b>`}
// small banner on the round page
(async()=>{const el=document.getElementById('nxt');if(!el||!(await T.load()))return;S=S||T.S;const dl=S.dl?.[S.next];
  if(!dl||Date.parse(dl)<Date.now())return;const dbl=S.ahead?.[S.next]?.d?.length;
  el.href='#next';el.innerHTML=`<span class="cdl" data-cd="${dl}">${cdLine(dl)}</span>${dbl?' · 🔥 فيها دبل':''}<em>الجولة الجاية ←</em>`;el.hidden=false})();
// players of one match that someone in the league owns, opened by tapping the match
function mxPanel(rows){
  if(!view.mx)return '';const [h,a]=view.mx.split('-').map(Number),f=fixtures().find(x=>x.h==h&&x.a==a);if(!f)return '';
  const by={};rows.forEach(r=>r.pl.forEach(x=>{const t=pteam(x.id);if(t!=h&&t!=a)return;(by[x.id]=by[x.id]||{id:x.id,p:x.p,st:x.st,t,o:[]}).o.push({e:r.e,m:x.m})}));
  const l=Object.values(by).sort((p,q)=>q.p-p.p||q.o.length-p.o.length);
  return `<div class="box mp"><div class="mph">${badge(h)}<b>${esc(short(h))} ضد ${esc(short(a))}</b>${badge(a)}<button type="button" class="x" data-close="1" aria-label="إغلاق">✕</button></div>
   ${l.length?l.map(x=>`<div class="mpr"><div class="mpn">${badge(x.t)}<bdi>${esc(pn(x.id))}</bdi><span class="m">${ST[x.st]?.[0]||''}</span><b>${x.p}</b></div><div class="fo">${x.o.map(o=>`<span class="${o.m==0?'b':o.m>=2?'u':''}">${esc(nick(o.e))}${o.m==0?' (دكة)':dbl(o)}</span>`).join('')}</div></div>`).join(''):'<p class="nt m" style="margin:0">محد عنده لاعبين من هالمباراة.</p>'}</div>`;
}
function head(sub){return `<div class="vh"><div class="wrap"><h1>لايف · ${REAL()?esc(demo.label):'الجولة '+(demo?demo.label:g)}${demo?' <span class="demo">تجريبي</span>':''}</h1>${REAL()?`<p class="sub demob">🧪 تجربة على مباراة حقيقية لايف، ما تنحسب أبداً. كل واحد بتشكيلته وكابتنه حق الجولة ${demo.gw}، وتنحسب بس نقاط لاعبين الفريقين.</p>`:demo?`<p class="sub demob">🧪 تجربة: إعادة لمباريات الجولة ${demo.gw} الحقيقية بسرعة ×${demo.speed}، على ثلاث دفعات، وتعيد من أول كل ساعة.</p>`:''}<p class="sub">${esc(sub)} · <span id="ago">آخر تحديث ${ago()}</span>${err=='gh'?` · <span style="color:#ffb4c4">هذي الصفحة ما تقدر توصل لنتايج المباريات، اللايف يشتغل على </span><a class="lk" href="https://sultanalrashidi.github.io/yelo-fantasy/#live" target="_blank" rel="noopener">رابط GitHub</a>`:err?` · <span style="color:#ffb4c4">${esc(err)}</span>`:''}</p></div></div>`}
function item(x,big){
  const lbl={goal:'⚽ هدف',assist:'🅰️ أسيست',og:'🙈 هدف بالخطأ',red:'🟥 طرد',yellow:'🟨 إنذار',penmiss:'❌ ضيّع بلنتي',cs:'🧤 طار الكلين شيت'}[x.k];
  const vs=`${short(tidOf[x.gm.homeCompetitor.id])} ${x.gm.homeCompetitor.score}-${x.gm.awayCompetitor.score} ${short(tidOf[x.gm.awayCompetitor.id])}`;
  return `<div class="fi${fresh.has(x.key)&&!big?' new':''}${x.uq?' uq':''}">${x.uq?`<p class="uqb">💥 ضربة فريدة! ${esc(nick(x.uq.e))} لحاله ياخذ +${x.uq.d}</p>`:''}<div class="fh"><span class="fk">${lbl}</span><bdi class="fp">${x.k=='cs'?esc(short(x.tid))+(x.id?` · هدف <bdi>${esc(pn(x.id))}</bdi>`:''):esc(pn(x.id))}</bdi><span class="fm"><bdi dir="ltr">${esc(x.min)}</bdi> · <bdi dir="ltr">${esc(vs)}</bdi></span></div>
   <div class="fo">${x.ow.length?x.ow.map(o=>`<span class="${o.m==0?'b':o.d>0?'u':o.d<0?'dn':''}">${esc(nick(o.e))} ${o.m==0?'(دكة)':`${o.d>0?'+':''}${o.d}${dbl(o)}`}${o.names?` <small>(${o.names.map(esc).join('، ')})</small>`:''}</span>`).join(''):'<span class="m">محد عنده إياه</span>'}</div>${x.jab.length?`<p class="fj">${esc(x.jab.join(' · '))}</p>`:''}</div>`;
}
function duel(rows){
  const ents=rows.map(r=>r.e);if(ents.length<2)return '';
  const a=ents.includes(view.a)?view.a:ents[0],b=ents.includes(view.b)&&view.b!=a?view.b:ents.find(x=>x!=a);
  const ra=rows.find(r=>r.e==a),rb=rows.find(r=>r.e==b);
  const xi=r=>new Map(r.pl.filter(x=>x.m>0).map(x=>[x.id,x]));const A=xi(ra),B=xi(rb);
  const only=(X,Y)=>[...X.values()].filter(x=>!Y.has(x.id)).sort((p,q)=>q.v-p.v);
  const sel=(id,v,o)=>`<select id="${id}">${ents.map(x=>`<option value="${x}"${x==v?' selected':''}${x==o?' disabled':''}>${esc(nick(x))}</option>`).join('')}</select>`;
  const li=l=>l.length?l.map(x=>`<span><bdi>${esc(pn(x.id))}</bdi> <b>${x.v}</b> <i>${ST[x.st]?.[0]||''}</i></span>`).join(''):'<span class="m">ولا أحد</span>';
  const d=ra.gross-rb.gross;
  return `<section><div class="wrap"><h2>مواجهة لايف</h2><div class="box"><div class="vsl">${sel('la',a,b)}<span>ضد</span>${sel('lb',b,a)}</div>
   <div class="vsb"><div><small>${esc(nick(a))}</small><b>${ra.gross}</b>${ra.hit?`<small>${ltr(-ra.hit)} خصم</small>`:''}</div><div class="vd">${d==0?'متعادلين':`${esc(nick(d>0?a:b))} متقدم بـ${Math.abs(d)}`}</div><div><small>${esc(nick(b))}</small><b>${rb.gross}</b>${rb.hit?`<small>${ltr(-rb.hit)} خصم</small>`:''}</div></div>
   <p class="nt" style="font-weight:700">عند ${esc(nick(a))} بس</p><div class="pp">${li(only(A,B))}</div>
   <p class="nt" style="font-weight:700">عند ${esc(nick(b))} بس</p><div class="pp">${li(only(B,A))}</div>
   <p class="hint">الأساسيين بس، والكابتن محسوب مضاعف. ✓ لعب · ▶ يلعب · ⏳ باقي.</p></div></div></section>`;
}
// one team's lineup right now. The bar under the name is as on the official site: lime while his match is on,
// blue once it is over, grey with the opponent before it
function lineup(r){const e=r.e;
  const card=x=>{const t=pteam(x.id),fs=fixtures().filter(f=>f.h==t||f.a==t),pp=x.st=='dnp'&&fs.length>0&&fs.every(f=>f.game?.pp),pre=pp||x.st=='pre'||x.st=='none';
    return {id:x.id,badge:bus(e)?(x.m>=2?'×2':''):x.f==1?'C':x.f==2?'V':'',sub:x.in?'in':x.out?'out':'',tag:x.st=='dnp'||x.st=='bench'?ST[x.st][0]:'',bon:x.bon,off:x.st=='dnp',
      bar:pre?(fs.length?(pp?'مؤجلة':T.oppTxt(fs,t)):'–'):x.m>0?x.v:x.p,cls:pre?'pre':x.st=='live'||x.st=='bench'?'live':'done'}};
  return T.pitchBox(r.pl.slice(0,11).map(card),r.pl.slice(11).map(card),{e,g,lv:1})}
const KEY='<p class="hint pk"><i class="k live"></i>يلعب الحين <i class="k done"></i>خلصت مباراته <i class="k pre"></i>باقي له، ومكتوب الخصم · ⏳ على دكة فريقه · ✗ ما لعب · ↑↓ تبديل تلقائي متوقع · B بونص رسمي. اضغط على أي لاعب تشوف تفاصيل نقاطه.</p>';
function team(rows,fd){
  const r=rows.find(x=>x.e==view.e)||rows[0];const e=r.e;
  const p=lineup(r);
  const mine=fd.filter(x=>x.ow.some(o=>o.e==e));
  // an unchanged lineup keeps its drawn element, so the shirts do not blink on every refresh
  const keep=p===lastPitch&&pitchEl?.isConnected?pitchEl:null;lastPitch=p;
  T.v2.innerHTML=`<div class="vh"><div class="wrap"><div class="chips" role="group" aria-label="الفرق">${rows.map(x=>`<button type="button" data-h="#live-${x.e}" aria-pressed="${x.e==e}">${esc(nick(x.e))}</button>`).join('')}</div>
   <h1 style="margin-top:14px">${esc(nick(e))} لايف</h1><p class="sub"><a class="lk" href="#live">← الترتيب اللايف</a> · <span id="ago">آخر تحديث ${ago()}</span></p></div></div>
   <div class="wrap pull"><div class="kp"><div><small>نقاط الجولة</small><b>${r.gross}</b><i>${[qTxt(r)||'رسمي',r.hit?`${ltr(-r.hit)} خصم`:''].filter(Boolean).join(' · ')}</i></div><div><small>المجموع</small><b>${T.num(r.total)}</b><i>المركز ${r.rank}</i></div>
   <div><small>لعبوا / يلعبون / باقي</small><b>${r.c.done} / ${r.c.live} / ${r.c.left}</b><i>من الأساسيين</i></div>${r.def!=null?`<div><small>الدفاع ×2</small><b>${r.def}</b><i>بدون كابتن</i></div>`:`<div><small>الكابتن</small><b>${r.cap.reduce((t,x)=>t+x.v,0)}</b><i>${r.cap.map(x=>esc(pn(x.id))).join(' + ')||'—'}</i></div>`}</div>${r.subs.length||r.burn?`<div class="box" style="margin-top:10px">${r.subs.map(([i,o])=>`<p class="nt" style="margin:0 0 4px">↑ <bdi>${esc(pn(i))}</bdi> بيدخل بدال <bdi>${esc(pn(o))}</bdi> (ما لعب)</p>`).join('')}${r.burn?`<p class="nt" style="margin:0">🔥 انحرق على الدكة ${r.burn} نقطة</p>`:''}</div>`:''}
   ${p}${KEY}
   ${mine.length?`<div class="box fd" style="margin-top:12px">${mine.map(x=>item(x)).join('')}</div>`:''}</div>`;
  if(keep)T.v2.querySelector('.pitch')?.replaceWith(keep);
  pitchEl=T.v2.querySelector('.pitch');
}

function demoTick(){if(window.RSL_OFFTEST)offLoad();
  const ids=Object.keys(raw).sort((a,b)=>raw[a].startTime.localeCompare(raw[b].startTime)),per=Math.ceil(ids.length/3);
  const el=(Date.now()-Date.parse(demo.start))/60000*demo.speed,cyc=60*demo.speed;
  const t0=((el%cyc)+cyc)%cyc;games=[];det={};
  ids.forEach((id,i)=>{const r=raw[id],w=Math.floor(i/per),m=t0-w*20*demo.speed;
    // m: simulated minutes since kick-off; 45-60 is half time
    const dm=m<=0?0:m<45?m:m<60?45:Math.min(90,m-15),st=m<=0?2:m<105?3:4,frac=dm/90;
    const evs=(r.events||[]).filter(x=>x.gameTime<=dm||st==4);
    const sc=c=>evs.filter(x=>isGoal(x)&&x.competitorId==c.id).length;
    const comp=c=>({...c,score:st==2?-1:st==4?c.score:Math.min(c.score,sc(c)),lineups:c.lineups&&{...c.lineups,members:(c.lineups.members||[]).map(mb=>{const mins=parseFloat(String(mb.stats?.find(x=>/^Minutes$/i.test(x.name))?.value||0));
      const nm=st==4?mins:mb.status==1?Math.min(mins,dm):Math.max(0,Math.min(mins,dm-(90-mins)));
      return {...mb,stats:(mb.stats||[]).map(x=>/^Minutes$/i.test(x.name)?{...x,value:nm+"'"}:/^\d+(\.\d+)?$|^\d+\//.test(String(x.value))&&st!=4?{...x,value:String(Math.floor(parseFloat(String(x.value))*frac))}:x)}})}});
    const d={...r,statusGroup:st,gameTime:dm,gameTimeDisplay:st==2?'':st==4?'':m>=45&&m<60?'استراحة':Math.floor(dm)+"'",events:evs,homeCompetitor:comp(r.homeCompetitor),awayCompetitor:comp(r.awayCompetitor),_bm:null,_in:m<=0?Math.ceil(-m/demo.speed):0,_t0:Date.now()-m/demo.speed*60000};
    games.push(d);if(st>2)det[id]=d});
  last=Date.now();render();clearTimeout(timer);timer=setTimeout(demoTick,4000);
}
const LIVE_MS=5000; // refresh every 5s while a match is live (15s after an error)
// real-match test (demo.json mode "real"): one real match polled live, nothing counts
async function realTick(){const my=gen;
  if(Date.now()>Date.parse(demo.until)){demo=null;games=[];det={};seen=null;g=S.cur||S.gws.at(-1);return poll()}
  try{const ds=await Promise.all(demo.games.map(async id=>{const x=await fetch(`${API}game/?${Q}&gameId=${id}`,{cache:'no-store'});if(!x.ok)throw 0;return (await x.json()).game}));
    games=ds;det={};ds.forEach(d=>{if(d.statusGroup>=3){d.done=d.statusGroup==4;det[d.id]=d}});err=''}
  catch(e){err=/github\.io$/.test(location.hostname)?'ما قدرت أوصل لنتيجة المباراة، أحاول مرة ثانية':'gh'}
  if(my!==gen)return;
  last=Date.now();render();
  const live=games.some(d=>d.statusGroup==3),soon=games.some(d=>d.statusGroup<3&&Date.parse(d.startTime)-Date.now()<2*3600e3);
  clearTimeout(timer);timer=setTimeout(realTick,live?(err?15000:LIVE_MS):soon?60000:300000);
}
async function poll(){const my=gen;
  if(demo===null){try{const r=await fetch('demo.json',{cache:'no-cache'});let c=r.ok?await r.json():null;if(c?.mode=='real'&&Date.now()>Date.parse(c.until))c=c.after;demo=c&&c.on?c:false}catch(e){demo=false}
    if(demo&&REAL()){g=demo.gw}
    else if(demo){g=demo.gw;await Promise.all(demo.games.map(async id=>{try{const x=await fetch(`${API}game/?${Q}&gameId=${id}`,{cache:'no-store'});if(x.ok)raw[id]=(await x.json()).game}catch(e){}}));
      if(!Object.keys(raw).length){demo=false;g=S.cur||S.gws.at(-1)}}}
  if(my!==gen)return;
  if(REAL())return realTick();
  if(demo)return demoTick();
  try{
    const r=await fetch(`${API}games/current/?${Q}&competitions=649`,{cache:'no-store'});if(!r.ok)throw 0;
    const gs=(await r.json()).games||[],ds={...buf.at(-1)?.det};err='';
    // 365Scores files a postponed match with the finished ones: it is marked, so the page can say so
    gs.forEach(x=>{if(x.statusGroup==4&&/postpon|cancel|abandon|suspend|delay/i.test(x.statusText||'')){x.statusGroup=2;x.pp=1}});
    const dn=new Set(fixtures().filter(f=>f.dn).map(f=>f.h+'-'+f.a)),mine=x=>{const k=tidOf[x.homeCompetitor.id]+'-'+tidOf[x.awayCompetitor.id];return !dn.has(k)&&(S.fx?.[g]||[]).some(f=>f[0]+'-'+f[1]==k)};
    const need=gs.filter(x=>mine(x)&&(x.statusGroup==3||(x.statusGroup==4&&!ds[x.id]?.done)));
    // official points come with the first draw; a slow answer does not hold the scores back, it joins when it lands
    let snap=null;const offP=offLoad().then(()=>{if(snap&&timer&&my===gen&&snap.OFF!=offRaw){snap.OFF=offRaw;snap.OFX=ofxRaw;pick();render()}});
    await Promise.all(need.map(async f=>{try{const x=await fetch(`${API}game/?${Q}&gameId=${f.id}`,{cache:'no-store'});if(x.ok){const d=(await x.json()).game;d.done=d.statusGroup==4;ds[f.id]=d}}catch(e){}}));
    if(!offRaw)await Promise.race([offP,new Promise(r=>setTimeout(r,4000))]);
    buf.push(snap={t:Date.now(),games:gs,det:ds,OFF:offRaw,OFX:ofxRaw});
  }catch(e){err=/github\.io$/.test(location.hostname)?'ما قدرت أوصل لنتايج المباريات، أعرض آخر نقاط رسمية':'gh'}
  if(my!==gen)return;
  pick();
  last=Date.now();render();
  const live=running(),soon=fixtures().some(f=>!f.dn&&Date.parse(f.ko)-Date.now()<2*3600e3&&Date.parse(f.ko)>Date.now()-3*3600e3);
  clearTimeout(timer);timer=setTimeout(poll,live?(err?15000:LIVE_MS):soon?60000:300000);
}

function begin(){S=T.S;g=demo?demo.gw:(S.cur||S.gws.at(-1));
  for(const [k,v] of Object.entries(T365)){const t=Object.entries(S.teams).find(([,x])=>x[1]==v);if(t)tidOf[k]=+t[0]}}
window.RSLlive={
  start(e){begin();T.setTab('t6');
    view.e=e||0;view.watch=null;
    if(last&&Date.now()-last<LIVE_MS){render();clearTimeout(timer);timer=setTimeout(poll,LIVE_MS-(Date.now()-last))}else{T.v2.innerHTML=head('جاري التحميل');poll()}
    clearInterval(clock);clock=setInterval(()=>{const a=document.getElementById('ago');if(a)a.textContent='آخر تحديث '+ago()},1000);
  },
  // another page follows the running round: fn runs after every recount (the numbers reach it through RSL.live)
  watch(fn){begin();view.watch=fn;
    if(last&&Date.now()-last<LIVE_MS){render();clearTimeout(timer);timer=setTimeout(poll,LIVE_MS-(Date.now()-last))}else poll()},
  next(){nextPage()},
  stop(){gen++;clearTimeout(timer);clearInterval(clock);timer=0},
  est:id=>est(id),lineup,qTxt:r=>qTxt(r),key:KEY,
  // one player's points line by line: in the round being counted now (explain) or in an old round (old)
  explain,old:explainOld,warm:n=>{roundOff(n).catch(()=>{})},row:e=>lastRows.find(r=>r.e==e),
  replay(){seen=new Set();render()}
};
T.v2.addEventListener('click',ev=>{const tr=ev.target.closest('.lt tr[data-e]');if(tr)location.hash='#live-'+tr.dataset.e;
  const mc=ev.target.closest('.mc[data-k]');if(mc){view.mx=view.mx==mc.dataset.k?'':mc.dataset.k;render()}
  if(ev.target.closest('[data-close]')){view.mx='';render()}});
T.v2.addEventListener('keydown',ev=>{const mc=ev.target.closest?.('.mc[data-k]');if(mc&&(ev.key=='Enter'||ev.key==' ')){ev.preventDefault();mc.click()}});
T.v2.addEventListener('change',ev=>{if(ev.target.id=='la'||ev.target.id=='lb'){view[ev.target.id=='la'?'a':'b']=+ev.target.value;render()}
  if(ev.target.id=='me'){me=+ev.target.value;localStorage.setItem('rsl_me',me);audio();render()}});
T.v2.addEventListener('click',ev=>{
  if(ev.target.closest('#snd')){const on=localStorage.getItem('rsl_snd')!='1';localStorage.setItem('rsl_snd',on?'1':'0');if(on){audio();beep(true);navigator.vibrate?.(120)}render()}
  if(ev.target.closest('#shot'))shareImg();
  if(localStorage.getItem('rsl_snd')=='1')audio()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&timer&&Date.now()-last>LIVE_MS){clearTimeout(timer);poll()}});
if(/^#live/.test(location.hash))dispatchEvent(new HashChangeEvent('hashchange'));
}
