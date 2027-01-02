{
const D=JSON.parse(document.getElementById('data').textContent);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nick=e=>D.league.nick?.[e]||e;
const R=[...D.rounds].sort((a,b)=>a.gw-b.gw);
const RG={};R.forEach(r=>RG[r.gw]=r);
// from this round on, a round's score, winner and loser are before the transfer cost (totals still pay it)
const GROSS=17;
R.filter(r=>r.gw>=GROSS).forEach(r=>{const l=[...r.managers].sort((a,b)=>b.pts-a.pts),at=e=>l.find(m=>m.entry==e)?.pts;
  if(at(r.champ)!=l[0].pts)r.champ=l[0].entry;if(at(r.loser)!=l.at(-1).pts)r.loser=l.at(-1).entry});
const latest=R[R.length-1].gw;
const byNick={};Object.entries(D.league.nick||{}).forEach(([e,n])=>byNick[n]=+e);
const CH={uteam:'التشكيلة المفتوحة','2capt':'الكابتن المزدوج',wildcard:'الوايلد كارد',pdbus:'بطاقة pdbus'};
const chipName=c=>CH[c]||c;
// real club colours: [shirt, text, ring]
const KIT={AHL:['#0b7a3e','#fff','#fff'],FAT:['#1565c0','#fff','#fff'],FYH:['#f47b20','#13294b','#13294b'],HIL:['#0055a5','#fff','#fff'],ETT:['#007a3d','#fff','#d7262e'],ITT:['#ffd100','#111','#111'],KLJ:['#1e8449','#ffd100','#ffd100'],NAS:['#fcd116','#1b2a6b','#1b2a6b'],RIY:['#c8102e','#fff','#111'],SHB:['#ffffff','#111','#111'],TWN:['#ffc20e','#13294b','#13294b'],QAD:['#d71920','#ffd100','#ffd100'],KLD:['#1f7a3c','#e8c15a','#e8c15a'],NEO:['#f05a28','#fff','#fff'],HAZ:['#f7941d','#111','#111'],ABH:['#1b6b3a','#ffd100','#ffd100'],FSL:['#5b2c83','#fff','#fff'],DIR:['#ffffff','#0d4d2e','#c9a227']};
const kit=t=>KIT[S.teams[t]?.[1]]||['#334155','#fff','#fff'];
// the lineup is drawn like the official fantasy site: a pitch seen from behind the goal, club shirts, a white name
// bar and a coloured bar under it (lime: playing now, blue: finished, grey: still to play, with the opponent)
const CODE={AHL:6770,FAT:6772,FYH:10483,HIL:1317,ETT:5680,ITT:1316,KLJ:1364,NAS:6780,RIY:9622,SHB:6774,TWN:6778,QAD:6775,KLD:15213,NEO:15209,HAZ:6846,ABH:9619,FSL:6777,DIR:9621};
const shBad=new Set();
// a shirt picture that fails to load gives way to a drawn shirt in the club's colours
window.RSLsh=el=>{shBad.add(el.getAttribute('src'));el.parentNode.classList.add('noimg');el.remove()};
function shirt(t,gk){
  const sn=S.teams[t]?.[1]||'',c=CODE[sn],k=kit(t),src=c?`https://fantasy.spl.com.sa/dist/img/shirts/standard/shirt_${c}${gk?'_1':''}-110.webp`:'',ok=src&&!shBad.has(src);
  return `<span class="sht${ok?'':' noimg'}" style="--k:${k[0]};--kt:${k[1]}">${ok?`<img src="${src}" alt="" width="46" height="46" onerror="RSLsh(this)">`:''}<b>${esc(sn)}</b></span>`}
// o: {id, badge:'C'|'V'|'×2', sub:'in'|'out', tag, bon, bar, cls:'live'|'done'|'pre', off}
function pcard(o,lbl){const nm=pn(o.id),L=nm.length;
  return `<div class="pl${o.off?' off':''}">${shirt(pteam(o.id),ppos(o.id)==1)}${o.badge?`<span class="cv${o.badge.length>1?' x':''}">${o.badge}</span>`:''}${o.sub?`<span class="sb ${o.sub}">${o.sub=='in'?'↑':'↓'}</span>`:o.tag?`<span class="sb tg">${o.tag}</span>`:''}${o.bon?`<span class="bn">+${o.bon}B</span>`:''}<div class="pb"><div class="nmx" style="--n:${L}">${esc(nm)}</div><div class="px ${o.cls||'done'}">${o.bar}</div></div>${lbl!=null?`<small class="bl">${lbl}</small>`:''}<button type="button" class="pt" data-p="${o.id}" aria-haspopup="dialog" aria-label="تفاصيل نقاط ${esc(nm)}"></button></div>`}
const FIELD=`<svg class="ft" viewBox="0 0 100 200" preserveAspectRatio="none" aria-hidden="true"><rect x="40" y="6" width="20" height="28" fill="rgba(255,255,255,.14)"/><path d="M44 6V34M48 6V34M52 6V34M56 6V34M40 13H60M40 20H60M40 27H60" stroke-width="1" opacity=".55"/><path d="M40 34V6H60V34" stroke-width="3"/><path d="M14 34H86M14 34L0 200M86 34L100 200M25 34L22.5 124H77.5L75 34M36 34L35.2 72H64.8L64 34"/></svg><svg class="fb" viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 64H100"/><ellipse cx="50" cy="64" rx="29" ry="60"/></svg>`;
// at: whose lineup it is and of which round ({e,g}, with lv when the live page is counting it), so that a tap on a
// player can open his points
function pitchBox(xi,bench,at){
  let h=`<div class="pitch"${at?` data-e="${at.e}" data-g="${at.g}"${at.lv?' data-lv="1"':''}`:''}><div class="fld">${FIELD}<i class="brd r">فانتزي يلو</i><i class="brd l">دوري يلو</i>`;
  for(const ps of[1,2,3,4]){const row=xi.filter(o=>ppos(o.id)==ps);if(row.length)h+=`<div class="ln2">${row.map(o=>pcard(o)).join('')}</div>`}
  let n=0;
  return h+`</div><div class="bench"><div class="ln2">${bench.map(o=>pcard(o,ppos(o.id)==1?'حارس المرمى':++n)).join('')}</div></div></div>`}
// who a club plays in a round, as the official site writes it: the opponent and (H) or (A)
const tname=t=>(S.teams[t]?.[0]||'').replace(/ـ/g,'').trim();
const oppTxt=(fs,t)=>fs.map(f=>{const h=f[0]??f.h,a=f[1]??f.a,o=h==t?a:h;return `${esc(fs.length>1?S.teams[o]?.[1]||'':tname(o))} (${h==t?'H':'A'})`}).join('، ');
const times=n=>n==0?'ولا مرة':n==1?'مرة':n==2?'مرتين':n+' مرات';
const num=n=>Number(n).toLocaleString('en-US');
let S=null;

const v2=document.createElement('div');v2.id='v2';
document.querySelector('footer').before(v2);
const tabs=document.createElement('nav');tabs.className='tabs';tabs.setAttribute('aria-label','الصفحات');
tabs.innerHTML=`<a id="t1" href="#gw${latest}">ملخص <br>الجولة</a><a id="t7" href="#next">الجولة <br>الجاية</a><a id="t5" href="#stats">الأرقام</a><a id="t6" href="#live" class="lv">لايف</a><a id="t3" href="#team">الفرق</a><a id="t4" href="#h2h">المقارنة</a>`;
document.querySelector('.top .wrap').prepend(tabs);
const setTab=id=>tabs.querySelectorAll('a').forEach(a=>{if(a.id===id){a.setAttribute('aria-current','page');const n=tabs.closest('nav')||tabs,r=a.getBoundingClientRect(),p=n.getBoundingClientRect();if(r.left<p.left||r.right>p.right)n.scrollBy({left:r.left-p.left-(p.width-r.width)/2})}else a.removeAttribute('aria-current')});
// sub-pages inside every page: each block gets a tab number and only the chosen tab shows. Nothing is removed.
const SUBS=[
  [/^#live-\d/,'lt',['التشكيلة','أخباره'],(el)=>el.matches('.fd')?1:0],
  [/^#live/,'lv',['الترتيب','الأخبار','المواجهة'],(el,t)=>el.matches('.toast')?-1:/^الأخبار/.test(t)?1:/^مواجهة/.test(t)?2:0],
  [/^#next/,'nx',['الددلاين','المباريات'],(el,t)=>/^المباريات/.test(t)?1:0],
  [/^#team/,'tm',['التشكيلة','التقرير','الجولات','الانتقالات'],(el,t)=>/^(التقرير|إحصائيات)/.test(t)?1:/^(نقاط كل|أكثر اللاعبين)/.test(t)?2:/^سجل/.test(t)?3:0],
  [/^#stats/,'st',['البطاقات','الفلتات','سواد الوجه','المستحنكين'],(el,t)=>/^فلتات/.test(t)?1:/^سواد/.test(t)?2:/^المستحنكين/.test(t)?3:el.tagName=='SECTION'?-1:0],
  [/^#h2h/,'hh',['الملخص','البطاقات','اللاعبين','الجولات'],(el,t)=>/^البطاقات/.test(t)?1:/^(اللي صنع|الأساسيين)/.test(t)?2:/^كل جولة/.test(t)?3:0],
  [/^#moves/,'',[],null],
  [/^(#gw\d+)?$/,'hm',['الجولة','الترتيب','الإحصائيات'],null],
];
const subs=document.createElement('nav');subs.className='subs';subs.setAttribute('aria-label','أقسام الصفحة');
document.querySelector('.top .wrap').append(subs);
let subKey='',subAt=0;
function subDraw(){
  const c=SUBS.find(x=>x[0].test(location.hash))||SUBS.at(-1),[,key,labels,pick]=c;
  if(key!==subKey){subKey=key;subAt=0}
  if(pick)[...v2.children].forEach(ch=>{
    const us=ch.matches('.wrap.pull')?[...ch.children]:ch.tagName=='SECTION'?[ch]:[];
    us.forEach(u=>{const t=pick(u,(u.querySelector('h2')?.textContent||'').trim());if(t>=0)u.dataset.t=t;else delete u.dataset.t})});
  if(subAt>=labels.length)subAt=0;
  const b=document.body;
  if(labels.length>1)b.dataset.sub=subAt;else delete b.dataset.sub;
  const pull=v2.querySelector(':scope>.wrap.pull');
  b.classList.toggle('flat',!!pick&&labels.length>1&&!(pull&&[...pull.children].some(u=>u.dataset.t==subAt)));
  const h=labels.length>1?labels.map((l,i)=>`<button type="button" data-s="${i}" aria-pressed="${i==subAt}">${l}</button>`).join(''):'';
  if(subs.innerHTML!==h)subs.innerHTML=h;
  subs.hidden=!h;
}
subs.addEventListener('click',ev=>{const x=ev.target.closest('button[data-s]');if(!x)return;subAt=+x.dataset.s;subDraw();scrollTo(0,0)});
new MutationObserver(subDraw).observe(v2,{childList:true});
addEventListener('hashchange',subDraw);subDraw();

const pn=id=>S.players[id]?.[0]??String(id);
const pteam=id=>S.players[id]?.[1];
const ppos=id=>S.players[id]?.[2];
// The running round is counted by the live page's own engine (live.js), so every page shows the numbers the live page
// shows: official points plus its estimates, one minute late. LV is null when no round is running or it has no answer yet.
let LV=null;
const lvRow=(e,g)=>LV&&g==LV.g?LV.by[e]:null;
const pts=(g,id)=>LV&&g==LV.g?LV.p(id):S.pts[g]?.[id]??0;
const Hraw=(e,g)=>S.hist[e]?.[g];
// [points, total, transfers, transfer cost, points left on the bench, overall rank, squad value]
const H=(e,g)=>{const h=Hraw(e,g),r=h&&lvRow(e,g);return r?[r.gross,r.total,h[2],r.hit,r.burn,h[5],h[6]]:h};
// a round's lineup as [player, multiplier, captain flag]; the running round comes with the substitutions the live page expects
const lineOf=(g,e)=>{const r=lvRow(e,g);return r?r.pl.map(x=>[x.id,x.m,x.f]):S.picks[g]?.[e]};
// rounds where the whole squad may change: a player-for-player comparison means nothing there
const swapAll=(g,e)=>['wildcard','uteam'].includes(S.chip[g]?.[e]);
const lr=(g,e)=>RG[g]?.managers.find(m=>m.entry==e);
const order=g=>{const r=RG[g]||RG[latest];return [...r.managers].sort((a,b)=>a.rank-b.rank||(b.pts-b.hit)-(a.pts-a.hit)).map(m=>m.entry)};
// the captain(s) whose points count double. A round played with the defenders chip (pdbus) has none.
const capOf=(g,e)=>{const p=lineOf(g,e);if(!p)return null;if(S.chip[g]?.[e]=='pdbus')return [];const d=p.filter(x=>x[1]>=2&&(x[2]==1||S.chip[g]?.[e]=='2capt'));if(d.length)return d;const v=p.find(x=>x[2]==2&&x[1]>=2);return v?[v]:[p.find(x=>x[2]==1)]};
const capPts=(g,e)=>(capOf(g,e)||[]).reduce((s,x)=>s+pts(g,x[0])*Math.max(x[1],1),0);
const capName=(g,e)=>(capOf(g,e)||[]).map(x=>pn(x[0])).join(' + ');
// pdbus chip: every defender counts double and nobody is captain
const isBus=(g,e)=>S.chip[g]?.[e]=='pdbus';
const busPts=(g,e)=>(lineOf(g,e)||[]).filter(x=>x[1]>=2).reduce((s,x)=>s+pts(g,x[0])*x[1],0);
const isFinal=g=>S.final.includes(g);
const net=(e,g)=>{const h=H(e,g);return h?h[0]-(g>=GROSS?0:h[3]):null};

// confirmed transfers: the squad the round started with vs the squad before it
// (after a free-hit style "uteam" round the squad goes back, so compare with the round before that)
function netTransfers(){
  const tr={};
  for(const g of S.gws){tr[g]={};
    for(const e in S.picks[g]||{}){
      let p=g-1;while(p>=1&&S.chip[p]?.[e]=='uteam')p--;
      const base=S.picks[p]?.[e];if(!base)continue;
      const cur=new Set(S.picks[g][e].map(x=>x[0])),old=new Set(base.map(x=>x[0]));
      const outs=[...old].filter(x=>!cur.has(x)),ins=[...cur].filter(x=>!old.has(x));
      const pairs=[];
      for(const pos of[1,2,3,4]){const o=outs.filter(x=>ppos(x)==pos),i=ins.filter(x=>ppos(x)==pos);while(o.length&&i.length)pairs.push([o.shift(),i.shift()])}
      if(pairs.length)tr[g][e]=pairs}}
  S.tr=tr;
}
const playedXI=(g,e)=>lvRow(e,g)?lvRow(e,g).pl.filter(x=>x.m>0&&x.st!='dnp').map(x=>x.id):(S.picks[g]?.[e]||[]).filter(([id,m])=>m>0&&!((isFinal(g)||S.done?.[g]?.includes(pteam(id)))&&!(S.mins[g]?.[id]>0))).map(x=>x[0]);
async function load(){
  if(S)return true;
  v2.innerHTML='<div class="wrap ld">جاري التحميل…</div>';
  try{const r=await fetch('squads.json',{cache:'no-cache'});if(!r.ok)throw 0;S=await r.json();
    for(const k of['pts','mins','picks','tr','subs','chip'])for(const g in S[k])S[k][+g]=S[k][g];
    netTransfers();return true}
  catch(err){v2.innerHTML='<div class="wrap ld">ما قدرت أحمّل بيانات الفرق. حدّث الصفحة وجرّب مرة ثانية.</div>';return false}
}

// While a round runs the pages are drawn again whenever the live numbers move. The page is replaced only if something
// changed, an unchanged lineup keeps its element (so the shirts do not blink) and a picker in use is left alone.
let shown='',fresh=true,selAt=0;
function show(h,field=''){
  if(h===shown&&!fresh)return;
  const a=document.activeElement;
  if(!fresh&&a?.tagName=='SELECT'&&v2.contains(a)&&Date.now()-selAt<20000)return;
  const sc=fresh?[]:[...v2.querySelectorAll('.chips')].map(x=>x.scrollLeft),old=fresh?null:v2.querySelector('.pitch');
  v2.innerHTML=h;shown=h;fresh=false;
  v2.querySelectorAll('.chips').forEach((x,i)=>{if(sc[i])x.scrollLeft=sc[i]});
  const np=v2.querySelector('.pitch');
  if(np){if(old&&old._src===field)np.replaceWith(old);else np._src=field}
}
v2.addEventListener('focusin',ev=>{if(ev.target.tagName=='SELECT')selAt=Date.now()});
function gwChips(list,cur,href){return `<div class="chips" role="group" aria-label="الجولات">${[...list].reverse().map(g=>`<button type="button" data-h="${href(g)}" aria-pressed="${g==cur}">ج${g}${isFinal(g)?'':LV&&g==LV.g&&!LV.over?' · لايف':' · مبدئي'}</button>`).join('')}</div>`}
// plain: a wildcard or open-squad round, where who replaced whom is only a pairing by position, so no gain or loss is shown
function trRow(g,o,i,plain){const d=pts(g,i)-pts(g,o);return `<div class="tr"><span class="o">${esc(pn(o))} (${pts(g,o)})</span><span class="ar">←</span><span class="i">${esc(pn(i))} (${pts(g,i)})</span>${plain?'':`<span class="d ${d>0?'u':d<0?'dn':''}">${d>0?'+':''}${d}</span>`}</div>`}
const SWAPNOTE='<p class="nt m">الفريق تغيّر كله بالبطاقة، فالمقارنة لاعب بلاعب ما تنحسب صفقات.</p>';

function moves(g){
  setTab('t2');
  g=S.gws.includes(g)?g:S.gws[S.gws.length-1];
  const ents=order(g).filter(e=>S.picks[g]?.[e]);
  const ins={},outs={};let hits=0,ntr=0;
  ents.forEach(e=>{(S.tr[g]?.[e]||[]).forEach(([o,i])=>{ins[i]=(ins[i]||0)+1;outs[o]=(outs[o]||0)+1;ntr++});hits+=H(e,g)?.[3]||0});
  const top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1])[0];
  const ti=top(ins),to=top(outs);
  const chips=ents.filter(e=>S.chip[g]?.[e]).map(e=>`${nick(e)} (${chipName(S.chip[g][e])})`);
  let h=`<div class="vh"><div class="wrap"><h1>تحديثات الجولة ${g}</h1><p class="sub">${isFinal(g)?'نتائج نهائية':'نتائج مبدئية، ممكن تتغير قبل اعتماد الجولة'} · الانتقالات والكابتن والتبديلات لكل فريق</p>${gwChips(S.gws,g,x=>'#moves-gw'+x)}</div></div>
  <div class="wrap pull"><div class="kp">
   <div><small>انتقالات بالقروب</small><b>${ntr}</b></div>
   <div><small>نقاط خصومات</small><b>${hits}</b></div>
   <div><small>أكثر لاعب انشرى</small><b>${ti?esc(pn(ti[0])):'—'}</b><i>${ti?ti[1]+' من القروب':''}</i></div>
   <div><small>أكثر لاعب انباع</small><b>${to?esc(pn(to[0])):'—'}</b><i>${to?to[1]+' من القروب':''}</i></div>
  </div>${chips.length?`<p class="hint">البطاقات بهالجولة: ${esc(chips.join('، '))}</p>`:''}</div>
  <section><div class="wrap">`;
  h+=ents.map(e=>{
    const hh=H(e,g),r=lr(g,e),c=capOf(g,e),pc=capOf(g-1,e);
    const cn=capName(g,e),pcn=pc?capName(g-1,e):'';
    const capTxt=isBus(g,e)?`🛡️ الدفاع ×2 (${busPts(g,e)})، بدون كابتن`:pc&&!isBus(g-1,e)&&pcn!==cn?`غيّر الكابتن من ${esc(pcn)} إلى ${esc(cn)} (${capPts(g,e)})`:`الكابتن ${esc(cn)} (${capPts(g,e)})`;
    const d=r?r.last_rank-r.rank:0;
    const mv=r?(r.new?'جديد':d>0?`▲ ${d}`:d<0?`▼ ${-d}`:'ثابت'):'';
    const trs=S.tr[g]?.[e]||[],subs=S.subs[g]?.[e]||[];
    return `<div class="box"><div class="mh"><a href="#team-${e}-gw${g}">${esc(nick(e))}</a><span class="rk">${r?'المركز '+r.rank+' · '+mv:''}</span></div>
     <div class="row"><span>${net(e,g)} نقطة</span>${S.chip[g]?.[e]?`<span class="chip">${esc(chipName(S.chip[g][e]))}</span>`:''}${hh?.[3]?`<span class="hit">خصم ${hh[3]}</span>`:''}${hh?.[4]?`<span>الدكة ${hh[4]}</span>`:''}</div>
     <p class="nt">${capTxt}</p>
     ${S.chip[g]?.[e]=='uteam'?'<p class="nt m">تشكيلة مؤقتة لهالجولة بس، وترجع الجولة الجاية.</p>':''}${trs.length?trs.map(([o,i])=>trRow(g,o,i,swapAll(g,e))).join('')+(swapAll(g,e)?SWAPNOTE:''):'<p class="nt m">ما سوّى ولا انتقال.</p>'}
     ${subs.map(([i,o])=>`<p class="nt">من الدكة: ${esc(pn(i))} دخل بدال ${esc(pn(o))} وجاب ${pts(g,i)}</p>`).join('')}</div>`}).join('');
  h+='</div></section>';
  show(h);
}

function pitch(g,e){
  const p=S.picks[g][e],sub=S.subs[g]?.[e]||[];
  const sin=new Set(sub.map(x=>x[0])),sout=new Set(sub.map(x=>x[1]));
  // a round that is still running: a club whose match has not started shows its opponent instead of points
  const wait=t=>{if(isFinal(g))return null;const fs=(S.fx?.[g]||[]).filter(f=>f[0]==t||f[1]==t);return fs.length&&fs.every(f=>!f[3])?fs:null};
  const card=x=>{const[id,m,f]=x,t=pteam(id),w=wait(t);
    return {id,badge:isBus(g,e)?(m>=2?'×2':''):f==1?'C':f==2?'V':'',sub:sin.has(id)?'in':sout.has(id)?'out':'',off:m==0&&sout.has(id),bar:w?oppTxt(w,t):pts(g,id)*Math.max(m,1),cls:w?'pre':'done'}};
  return pitchBox(p.slice(0,11).map(card),p.slice(11).map(card),{e,g});
}

// A tap on a player opens his points for that round line by line: what he earned and what he lost. The lines come
// from the live page's engine: its own count for the round being played, the fantasy site's lines for an old round.
const POS={1:'حارس',2:'مدافع',3:'وسط',4:'مهاجم'};
// the fantasy site's stats, in the site's own order
const STAT={minutes:'دقائق اللعب',goals_scored:'أهداف',assists:'صناعة',clean_sheets:'كلين شيت',goals_conceded:'أهداف استقبلها',penalties_saved:'صد بلنتي',penalties_missed:'بلنتي ضايع',yellow_cards:'إنذار',red_cards:'طرد',saves:'تصديات',own_goals:'هدف بالخطأ',bonus:'بونص',fmmp:'رجل المباراة بالتصويت',winning_goals:'هدف الفوز',won_tackle:'افتكاكات ناجحة',accurate_pass:'تمريرات ناجحة',clearances_blocks_interceptions:'أنشطة دفاعية',shot_target:'تسديدات على المرمى',big_chance_created:'صناعة فرص محققة',big_chance_missed:'إضاعة فرص محققة'};
const STATS=Object.keys(STAT),ltr=n=>`<bdi dir="ltr">${n}</bdi>`;
const sheet=document.createElement('dialog');sheet.className='psh';sheet.setAttribute('aria-labelledby','pshn');
sheet.innerHTML='<div class="psp"><div class="psx"></div><div class="psb" tabindex="0" role="group" aria-label="تفاصيل النقاط"></div></div>';document.body.append(sheet);
// the open sheet: player, team and round, lv when the live page counts that round, ex/err for an old round's lines
let ps=null;
function psBody(){
  const {id,e,g,lv}=ps,t=pteam(id),who=esc(nick(e));
  // his place in this team's lineup: multiplier, captaincy, automatic substitution
  let c=null;
  if(lv){const r=window.RSLlive.row(e),i=r?r.pl.findIndex(y=>y.id==id):-1,x=r?.pl[i];if(x)c={m:x.m,f:x.f,sub:x.in?'in':x.out?'out':'',bench:i>=11}}
  else{const p=S.picks[g]?.[e]||[],i=p.findIndex(y=>y[0]==id),sb=S.subs[g]?.[e]||[];if(i>=0)c={m:p[i][1],f:p[i][2],sub:sb.some(x=>x[0]==id)?'in':sb.some(x=>x[1]==id)?'out':'',bench:i>=11}}
  const ex=lv?window.RSLlive.explain(id):ps.ex,p=lv?ex.p:pts(g,id),ms=ex?.ms||[];
  const sum=l=>l.reduce((a,x)=>a+x[2],0),all=ms.flatMap(m=>m.rows||[]),gain=sum(all.filter(x=>x[2]>0)),loss=sum(all.filter(x=>x[2]<0));
  const begun=ms.some(m=>m.on||m.over||m.wait)||p!=0;
  const match=m=>{const rows=m.rows&&[...m.rows].sort((a,b)=>STATS.indexOf(a[0])-STATS.indexOf(b[0]));
    const note=m.wait?'المباراة شغالة، تفاصيلها بصفحة اللايف.':!rows?'نقاط هالمباراة محسوبة، بس تفاصيلها ما وصلت من موقع الفانتزي.':rows.length?'':m.tag=='مؤجلة'?'مباراته تأجلت، فما له نقاط بهالجولة إلا لو انلعبت قبل اعتمادها.':m.st=='bench'?'على دكة فريقه للحين.':m.st=='dnp'||m.over?'ما لعب، ما له نقاط.':m.on?'ما له نقاط للحين.':'مباراته ما بدت.';
    const src=!rows?.length?'':m.src=='est'?`تقديري من أحداث المباراة${m.offSoFar==null?'':m.offSoFar==sum(rows)?'، ومطابق لموقع الفانتزي للحين':`، وموقع الفانتزي معطيه ${ltr(m.offSoFar)} للحين`}. الرسمي يعتمد بعد نهايتها.`:'رسمي من موقع الفانتزي.';
    return `<div class="psm"><p class="psf"><span${m.h==t?' class="me"':''}>${esc(tname(m.h))}</span>${m.sc?`<b>${+m.sc[0]}</b><i>-</i><b>${+m.sc[1]}</b>`:'<i>ضد</i>'}<span${m.a==t?' class="me"':''}>${esc(tname(m.a))}</span><em${m.on?' class="on"':''}>${m.on?'<i class="pulse"></i>':''}<bdi>${esc(m.tag)}</bdi></em></p>
     ${rows?.length?`<table class="pst"><thead><tr><th scope="col">البند</th><th scope="col">العدد</th><th scope="col">النقاط</th></tr></thead><tbody>${rows.map(([k,v,n])=>`<tr${n<0?' class="dn"':n>0?' class="u"':''}><th scope="row">${STAT[k]||esc(k)}</th><td>${esc(v)}</td><td><b>${sgn(+n)}</b></td></tr>`).join('')}</tbody>${ms.length>1?`<tfoot><tr><th scope="row" colspan="2">نقاط هالمباراة</th><td><b>${sgn(sum(rows))}</b></td></tr></tfoot>`:''}</table>`:''}
     ${note?`<p class="psn">${note}</p>`:''}${src?`<p class="psn">${src}</p>`:''}</div>`};
  let h='';
  if(lv||ps.ex)h+=ms.length?ms.map(match).join(''):'<p class="psn">فريقه ما له مباراة بهالجولة.</p>';
  else if(ps.err)h+=`<div class="psm"><p class="nt" style="margin-top:0">ما قدرت أجيب تفاصيل النقاط من موقع الفانتزي.</p><button type="button" class="psr" data-retry>جرّب مرة ثانية</button></div>`;
  else h+=`<div class="psm" aria-busy="true"><p class="psk"></p><p class="psk"></p><p class="psk"></p><p class="psk"></p><span class="vhid">جاري تحميل التفاصيل</span></div>`;
  // the total is the number the lineup counts; lines that do not add up to it (the site corrected something since) are said so
  if(begun){const whole=(lv||ps.ex)&&!ms.some(m=>!m.rows);
    h+=`<div class="pss"><p class="pso"><span>المجموع</span><b>${ltr(p)}</b></p>${loss?`<p class="psg"><span class="u">كسب ${ltr('+'+gain)}</span><span class="dn">خسر ${ltr(loss)}</span></p>`:''}${whole&&gain+loss!=p?`<p class="psn">البنود اللي فوق مجموعها ${ltr(gain+loss)}، والمحسوب بالتشكيلة ${ltr(p)}.</p>`:''}</div>`}
  if(c){const two=S.chip[g]?.[e]=='2capt',cap=isBus(g,e)?'دبل الدفاع':c.f==1?'كابتن':two?'الكابتن الثاني':'نائب الكابتن وصار هو الكابتن';
    const role=c.m>=2?(begun?`${cap} عند ${who}: ${ltr(p)} × ${c.m} = ${ltr(p*c.m)}`:`${cap} عند ${who}، ونقاطه تنحسب ×${c.m}.`)
      :c.m==0?(c.sub=='out'?`${lv?'ما لعب، ومتوقع يطلع':'ما لعب وطلع'} بالتبديل التلقائي، فما ينحسب لـ${who}.`:c.bench?`على دكة ${who}${begun?'، ونقاطه ما تنحسب له':''}.`:`ما ينحسب لـ${who}.`)
      :c.sub=='in'?`${lv?'متوقع يدخل':'دخل'} من الدكة بالتبديل التلقائي${begun?`، وينحسب لـ${who}`:''}.`:'';
    if(role)h+=`<p class="psl">${role}</p>`}
  // who in the group has him this round, and how: captain, doubled defender, or left on the bench
  const all7=ents0().filter(x=>S.picks[g]?.[x]),own=all7.map(x=>{const q=(lineOf(g,x)||[]).find(y=>y[0]==id);return q&&{e:x,m:q[1]}}).filter(Boolean);
  // overall ownership is the fantasy site's figure of today, not of that round
  const pct=S.players[id]?.[4];
  h+=`<div class="psw">${pct!=null?`<p>ملكيته بالفانتزي كله: <b>${ltr(esc(pct)+'%')}</b>${isFinal(g)&&g!=S.gws.at(-1)?' <span class="m">(الحين)</span>':''}</p>`:''}<p>ملكيته بالقروب: <b>${own.length} من ${all7.length}</b></p><div class="fo">${own.map(o=>`<span class="${o.m==0?'b':o.m>=2?'u':''}">${esc(nick(o.e))}${o.m==0?' (دكة)':o.m>=2?(isBus(g,o.e)?' (×2)':' (C)'):''}</span>`).join('')}</div></div>`;
  return h}
function psDraw(){if(!ps)return;const h=psBody();if(h!==ps.h){ps.h=h;sheet.querySelector('.psb').innerHTML=h}}
async function psLoad(){const my=ps;my.err=false;my.ex=null;psDraw();
  try{const x=await window.RSLlive.old(my.id,my.g);if(ps===my){my.ex=x;psDraw()}}catch(err){if(ps===my){my.err=true;psDraw()}}}
function psOpen(id,e,g,lv,from){
  ps={id,e,g,lv,from,ex:null,err:false,h:null};const t=pteam(id);
  sheet.querySelector('.psx').innerHTML=`${shirt(t,ppos(id)==1)}<div><h2 id="pshn"><bdi>${esc(pn(id))}</bdi></h2><p>${esc(tname(t))} · ${POS[ppos(id)]||''} · الجولة ${g}</p></div><button type="button" class="x" data-x aria-label="إغلاق">✕</button>`;
  if(lv)psDraw();else psLoad();
  // the page behind stops scrolling; where the scrollbar takes room (desktop) that room is kept, so nothing shifts
  if(!sheet.open){const de=document.documentElement;de.style.setProperty('--sbw',Math.max(0,innerWidth-de.clientWidth)+'px');de.classList.add('lock');if(sheet.showModal)sheet.showModal();else sheet.setAttribute('open','')}
  sheet.querySelector('.psb').scrollTop=0}
// closing hands the keyboard back to the player's card, also when the lineup was drawn again meanwhile
function psDone(){if(sheet.open)return;const o=ps;ps=null;document.documentElement.classList.remove('lock');if(!o)return;
  const b=o.from?.isConnected?o.from:v2.querySelector(`.pitch[data-e="${o.e}"] .pt[data-p="${o.id}"]`);
  if(b&&(!document.activeElement||document.activeElement==document.body))b.focus({preventScroll:true})}
function psClose(){if(!sheet.open)return;if(sheet.close)sheet.close();else{sheet.removeAttribute('open');psDone()}}
sheet.addEventListener('close',psDone);
sheet.addEventListener('click',ev=>{if(ev.target===sheet||ev.target.closest('[data-x]'))psClose();else if(ev.target.closest('[data-retry]')&&ps)psLoad()});
addEventListener('hashchange',psClose);
v2.addEventListener('click',ev=>{const b=ev.target.closest('.pt[data-p]'),box=b?.closest('.pitch[data-e]');if(box&&window.RSLlive)psOpen(+b.dataset.p,+box.dataset.e,+box.dataset.g,!!box.dataset.lv,b)});

// where a team stands in the group right now: the live table while a round runs, else the last confirmed round
function standing(e){
  if(LV&&LV.by[e]){const l=Object.values(LV.by),at=n=>l.find(x=>x.rank==n),r=LV.by[e],a=at(1),b=at(2);
    return {rank:r.rank,total:r.total,lead:a&&{e:a.e,total:a.total},second:b&&{e:b.e,total:b.total}}}
  const r=lr(latest,e),o=order(latest),a=lr(latest,o[0]),b=lr(latest,o[1]);
  return r&&{rank:r.rank,total:r.total,lead:a&&{e:a.entry,total:a.total},second:b&&{e:b.entry,total:b.total}}}
function team(e,g){
  setTab('t3');
  const ents=order(latest).filter(x=>S.hist[x]);
  e=ents.includes(e)?e:ents[0];
  const gl=S.gws.filter(x=>S.picks[x]?.[e]);
  g=gl.includes(g)?g:gl[gl.length-1];
  const last=gl[gl.length-1],hl=H(e,last),hg=H(e,g),rg=lr(g,e),lv=lvRow(e,g),st=standing(e);
  // a round that has not finished counts in the totals, but never in the average, the best and worst round or the deals
  const fin=gl.filter(isFinal),done=fin.length?fin:gl,open=!isFinal(last)&&fin.length>0;
  let sum=0,best=null,worst=null,hits=0,bench=0,ntr=0,capT=0,bestCap=null;const contrib={},ledger=[],chips=[];
  gl.forEach(x=>{const n=net(e,x),hh=H(e,x);hits+=hh[3];bench+=hh[4];ntr+=(S.tr[x]?.[e]||[]).length;
    if(done.includes(x)){sum+=hh[0]-hh[3];if(!best||n>best[1])best=[x,n];if(!worst||n<worst[1])worst=[x,n]}
    if(!isBus(x,e)){const cp=capPts(x,e);capT+=cp;if(!bestCap||cp>bestCap[1])bestCap=[x,cp,capName(x,e)]}
    lineOf(x,e).forEach(([id,m])=>{if(m>0)contrib[id]=(contrib[id]||0)+pts(x,id)*m});
    (S.tr[x]?.[e]||[]).forEach(([o,i])=>ledger.push([x,o,i,pts(x,i)-pts(x,o)]));
    if(S.chip[x]?.[e])chips.push(`${chipName(S.chip[x][e])} (ج${x})`)});
  const w=R.filter(x=>x.champ==e).length,l=R.filter(x=>x.loser==e).length;
  const top5=Object.entries(contrib).sort((a,b)=>b[1]-a[1]).slice(0,5);
  // a deal is one player bought for another in a finished round, not a whole squad changed by a chip
  const deals=ledger.filter(x=>done.includes(x[0])&&!swapAll(x[0],e)).sort((a,b)=>b[3]-a[3]);
  const avg=Math.round(sum/done.length);
  // report
  const rp=[];
  const where=st?`وهو الحين بالمركز ${st.rank}${st.rank==1&&st.second?` ومتقدم بفارق ${st.total-st.second.total} عن ${esc(nick(st.second.e))}`:st.rank>1&&st.lead?` ويبعد ${st.lead.total-st.total} نقطة عن المتصدر ${esc(nick(st.lead.e))}`:''}`:'';
  rp.push([open?`<strong>${esc(nick(e))}</strong> جمع ${num(hl[1])} نقطة للحين والجولة ${last} ما خلصت، ومعدله ${avg} نقطة بالجولة في ${done.length} جولة خلصت`:`<strong>${esc(nick(e))}</strong> جمع ${num(hl[1])} نقطة بعد ${gl.length} جولة، بمعدل ${avg} نقطة للجولة`,where].filter(Boolean).join('، ')+'.');
  rp.push(`أفضل جولة له كانت الجولة ${best[0]} بـ${best[1]} نقطة، وأسوأها الجولة ${worst[0]} بـ${worst[1]}. كسب الجولة ${times(w)}، وطلع مرقعة الجولة ${times(l)}.`);
  if(top5.length)rp.push(`أكثر لاعب خدمه ${esc(pn(top5[0][0]))} بـ${top5[0][1]} نقطة${top5[1]?`، وبعده ${esc(pn(top5[1][0]))} بـ${top5[1][1]}`:''}. الكباتن جابوا له ${capT} نقطة بالموسم${bestCap?`، وأفضل كابتن كان ${esc(bestCap[2])} بالجولة ${bestCap[0]} (${bestCap[1]})`:''}.`);
  const deal=x=>`${esc(pn(x[2]))} بدال ${esc(pn(x[1]))} بالجولة ${x[0]} (${sgn(x[3])})`;
  rp.push(ledger.length?`سوّى ${ntr} انتقال ودفع ${hits?hits+' نقطة خصومات':'ولا نقطة خصومات'}.${deals.length?` أنجح صفقة: ${deal(deals[0])}${deals.length>1?`، وأسوأها ${deal(deals.at(-1))}`:''}.`:''}`:'ما سوّى ولا انتقال طول الموسم.');
  rp.push(`ضيّع ${bench} نقطة على الدكة. ${chips.length?'البطاقات اللي لعبها: '+esc(chips.join('، '))+'.':'ما لعب ولا بطاقة للحين.'}`);
  if(!isFinal(last))rp.push(`<span style="color:var(--mute)">${open?`المجموع ونقاط اللاعبين تشمل الجولة ${last} وهي ما خلصت${lvRow(e,last)?'، بنفس أرقام صفحة اللايف':''}. المعدل وأفضل وأسوأ جولة والصفقات من الجولات اللي خلصت بس.`:`الأرقام تشمل الجولة ${last}، ونتائجها مبدئية للحين.`}</span>`);
  const mx=Math.max(...gl.map(x=>net(e,x)),1);
  const trs=S.tr[g]?.[e]||[],subs=S.subs[g]?.[e]||[],sw=swapAll(g,e);
  const hitTxt=hg[3]?(g>=GROSS?`<bdi dir="ltr">-${hg[3]}</bdi> خصم من المجموع`:'بعد خصم '+hg[3]):'';
  const field=lv?window.RSLlive.lineup(lv):pitch(g,e);
  // an old round's lines are asked for now, so a tap on a player finds them ready
  if(!lv)window.RSLlive?.warm(g);
  let h=`<div class="vh"><div class="wrap"><div class="chips" role="group" aria-label="الفرق">${ents.map(x=>`<button type="button" data-h="#team-${x}-gw${g}" aria-pressed="${x==e}">${esc(nick(x))}</button>`).join('')}</div>
   <h1 style="margin-top:14px">${esc(nick(e))}</h1><p class="sub">${esc(lr(latest,e)?.team||'')} · ${st?'المركز '+st.rank+' بالدوري':''} · <a class="lk" href="#h2h-${e}-${order(latest).find(x=>x!=e)}">قارنه بفريق ثاني</a></p>
   ${gwChips(gl,g,x=>`#team-${e}-gw${x}`)}</div></div>
  <div class="wrap pull"><div class="kp">
   <div><small>نقاط الجولة ${g}</small><b>${net(e,g)}</b><i>${lv?[LV.over?'مبدئي':'لايف',window.RSLlive.qTxt(lv),hitTxt].filter(Boolean).join(' · '):hitTxt||(isFinal(g)?'':'مبدئي')}</i></div>
   <div><small>المجموع بعد الجولة ${g}</small><b>${num(hg[1])}</b><i>${rg?'المركز '+rg.rank+' بالقروب':lv?'المركز '+lv.rank+' بالقروب الحين':''}</i></div>
   <div><small>الترتيب العام</small><b>${hg[5]?num(hg[5]):'—'}</b><i>بين كل اللاعبين</i></div>
   <div><small>قيمة الفريق</small><b>${hg[6]?(hg[6]/10).toFixed(1):'—'}</b><i>مليون</i></div>
  </div>
  ${field}${lv?window.RSLlive.key:isFinal(g)?'<p class="hint">اضغط على أي لاعب تشوف تفاصيل نقاطه.</p>':'<p class="hint pk"><i class="k done"></i>انحسبت نقاطه <i class="k pre"></i>باقي له، ومكتوب الخصم. النقاط اللحظية بصفحة اللايف. اضغط على أي لاعب تشوف تفاصيل نقاطه.</p>'}
  <div class="box" style="margin-top:12px"><div class="row" style="margin-top:0"><span>${isBus(g,e)?`🛡️ الدفاع ×2: ${busPts(g,e)} · بدون كابتن`:`الكابتن: ${esc(capName(g,e))} (${capPts(g,e)})`}</span>${S.chip[g]?.[e]?`<span class="chip">${esc(chipName(S.chip[g][e]))}</span>`:''}${hg[3]?`<span class="hit">خصم ${hg[3]}</span>`:''}<span>الدكة ${hg[4]}</span></div>
   ${trs.length?'<p class="nt" style="font-weight:700">انتقالات الجولة</p>'+trs.map(([o,i])=>trRow(g,o,i,sw)).join('')+(sw?SWAPNOTE:''):'<p class="nt m">ما سوّى انتقالات بهالجولة.</p>'}
   ${subs.map(([i,o])=>`<p class="nt">من الدكة: ${esc(pn(i))} دخل بدال ${esc(pn(o))} وجاب ${pts(g,i)}</p>`).join('')}${lv?lv.subs.map(([i,o])=>`<p class="nt">↑ <bdi>${esc(pn(i))}</bdi> بيدخل بدال <bdi>${esc(pn(o))}</bdi> (ما لعب)</p>`).join(''):''}
   ${RG[g]?.cards?.[e]?`<p class="nt" style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px">${esc(RG[g].cards[e])}</p>`:''}</div></div>
  <section><div class="wrap"><h2>التقرير</h2><div class="box rep">${rp.map(x=>`<p>${x}</p>`).join('')}</div></div></section>
  <section><div class="wrap"><h2>إحصائيات الموسم</h2><div class="st2">
   <div><small>المعدل بالجولة</small><b>${avg}</b><p>نقطة صافية${open?' · بدون ج'+last:''}</p></div>
   <div><small>أفضل جولة</small><b>${best[1]}</b><p>الجولة ${best[0]}</p></div>
   <div><small>بطل / مرقعة</small><b>${w} / ${l}</b><p>عدد الجولات</p></div>
   <div><small>نقاط الكباتن</small><b>${capT}</b><p>${bestCap?`أفضلها ${esc(bestCap[2])} (${bestCap[1]})`:''}</p></div>
   <div><small>الخصومات</small><b>${hits}</b><p>${ntr} انتقال بالموسم</p></div>
   <div><small>نقاط الدكة</small><b>${bench}</b><p>ضاعت على الدكة</p></div>
  </div></div></section>
  <section><div class="wrap"><h2>نقاط كل جولة</h2><div class="box bars">${gl.map(x=>{const n=net(e,x);return `<div class="bar"><span>ج${x}</span><i class="${RG[x]?.champ==e?'w':RG[x]?.loser==e?'l':''}${isFinal(x)?'':' now'}" style="width:${Math.max(4,Math.round(n/mx*100))}%"></i><b>${n}</b></div>`}).join('')}<p class="hint">الأخضر: بطل الجولة · الأحمر: مرقعة الجولة${isFinal(last)?'':' · المخطط: جولة ما خلصت'}</p></div></div></section>
  <section><div class="wrap"><h2>أكثر اللاعبين نقاطاً له</h2><div class="box top5">${top5.map(([id,v])=>`<div><span>${esc(pn(id))}</span><b>${v}</b></div>`).join('')}</div></div></section>
  <section><div class="wrap"><h2>سجل الانتقالات</h2><div class="box">${ledger.length?[...new Set(ledger.map(x=>x[0]))].map(x=>`<p class="nt" style="font-weight:700">الجولة ${x}${swapAll(x,e)?' · '+esc(chipName(S.chip[x][e])):''}${H(e,x)[3]?' · خصم '+H(e,x)[3]:''}</p>`+ledger.filter(y=>y[0]==x).map(y=>trRow(x,y[1],y[2],swapAll(x,e))).join('')).join('')+(ledger.some(x=>swapAll(x[0],e))?'<p class="hint">بجولات الوايلد كارد والتشكيلة المفتوحة يتغير الفريق كله، فما تنحسب صفقة بصفقة.</p>':''):'<p class="nt m">ما سوّى ولا انتقال.</p>'}</div></div></section>`;
  show(h,field);
}

const ents0=()=>order(latest).filter(x=>S.hist[x]);
const FG=()=>S.gws.filter(isFinal);
const lnk=(e,g)=>`<a href="#team-${e}${g?'-gw'+g:''}">${esc(nick(e))}</a>`;
const sgn=n=>(n>0?'+':'')+n;
function chipState(e){
  const names=[...new Set((S.chipset||[]).map(c=>c[0]))];
  const L=S.gws.at(-1);
  return names.map(n=>{const ws=S.chipset.filter(c=>c[0]==n);const w=ws.find(c=>L>=c[1]&&L<=c[2])||ws.find(c=>c[1]>L)||ws.at(-1);
    const used=S.gws.find(g=>g>=w[1]&&g<=w[2]&&S.chip[g]?.[e]==n);return {n,w,used}});
}

function stats(){
  setTab('t5');
  const ents=ents0(),fg=FG(),L=S.gws.at(-1);
  // chips
  const half=(S.chipset||[]).filter(c=>L>=c[1]&&L<=c[2]);
  const stop=half.length?Math.min(...half.map(c=>c[2])):null;
  const nxt=(S.chipset||[]).filter(c=>c[1]>L).map(c=>c[1]);
  const crows=ents.map(e=>{const cs=chipState(e);return {e,cs,left:cs.filter(c=>!c.used&&L<=c.w[2]).length}}).sort((a,b)=>b.left-a.left);
  // records
  const rec={};const put=(k,v,e,g,d,lo)=>{if(rec[k]==null||(lo?v<rec[k].v:v>rec[k].v))rec[k]={v,e,g,d}};
  const own={};
  fg.forEach(g=>{
    const r=RG[g];
    ents.forEach(e=>{const h=H(e,g);if(!h||!S.picks[g]?.[e])return;const n=net(e,g),c=S.chip[g]?.[e];
      put('top',n,e,g,'');put('low',n,e,g,'',1);
      if(!isBus(g,e)){const cp=capPts(g,e);put('bcap',cp,e,g,capName(g,e));put('wcap',cp,e,g,capName(g,e),1)}
      if(!swapAll(g,e))(S.tr[g]?.[e]||[]).forEach(([o,i])=>{const d=pts(g,i)-pts(g,o);const t=`${pn(i)} بدال ${pn(o)}`;put('bdeal',d,e,g,t);put('wdeal',d,e,g,t,1)});
      if(c){put('bchip',n,e,g,chipName(c));put('wchip',n,e,g,chipName(c),1)}
      put('bench',h[4],e,g,'');put('hit',h[3],e,g,'');
      const m=r?.managers.find(x=>x.entry==e);if(m&&!m.new&&m.last_rank){put('jump',m.last_rank-m.rank,e,g,`من ${m.last_rank} إلى ${m.rank}`);put('drop',m.last_rank-m.rank,e,g,`من ${m.last_rank} إلى ${m.rank}`,1)}
    });
  });
  const cnt=k=>{const o={};fg.forEach(g=>{const x=RG[g]?.[k];if(x)o[x]=(o[x]||0)+1});const t=Object.entries(o).sort((a,b)=>b[1]-a[1])[0];return t?{e:+t[0],v:t[1]}:null};
  const wins=cnt('champ'),losses=cnt('loser');
  let dr=null;ents.forEach(e=>{let c=0,st=0;fg.forEach(g=>{if(!H(e,g))return;if(RG[g]?.champ==e){c=0}else{c++;if(c>st)st=c}});if(!dr||st>dr.v)dr={e,v:st}});
  const card=(t,o,val,d,bad)=>o?`<div class="rc${bad?' bad':''}"><small>${t}</small><b><bdi dir="ltr">${val}</bdi></b><div class="who2">${lnk(o.e,o.g)}${o.g?` <span>· الجولة ${o.g}</span>`:''}</div>${d?`<p>${esc(d)}</p>`:''}</div>`:'';
  const fame=[card('أعلى جولة بالموسم',rec.top,rec.top?.v+' نقطة'),card('أفضل كابتن',rec.bcap,rec.bcap?.v+' نقطة',rec.bcap?.d),card('أنجح صفقة',rec.bdeal,rec.bdeal&&sgn(rec.bdeal.v),rec.bdeal?.d),
    card('أفضل بطاقة',rec.bchip,rec.bchip?.v+' نقطة',rec.bchip?.d),wins&&card('أكثر واحد كسب الجولة',wins,times(wins.v)),rec.jump?.v>0&&card('أكبر قفزة بالترتيب',rec.jump,'▲ '+rec.jump.v,rec.jump.d)].filter(Boolean).join('');
  const shame=[card('أسوأ جولة بالموسم',rec.low,rec.low?.v+' نقطة','',1),card('أسوأ كابتن',rec.wcap,rec.wcap?.v+' نقطة',rec.wcap?.d,1),card('أسوأ صفقة',rec.wdeal,rec.wdeal&&sgn(rec.wdeal.v),rec.wdeal?.d,1),
    card('أسوأ بطاقة',rec.wchip,rec.wchip?.v+' نقطة',rec.wchip?.d,1),rec.bench?.v>0&&card('أكثر نقاط انحرقت على الدكة',rec.bench,rec.bench.v+' نقطة','',1),rec.hit?.v>0&&card('أكبر خصم بجولة',rec.hit,'-'+rec.hit.v,'',1),
    losses&&card('أكثر واحد طلع مرقعة',losses,times(losses.v),'',1),dr&&card('أطول سلسلة بدون فوز',dr,dr.v+' جولة','',1),rec.drop?.v<0&&card('أكبر طيحة بالترتيب',rec.drop,'▼ '+(-rec.drop.v),rec.drop.d,1)].filter(Boolean).join('');
  // differentials
  const hits=[],tot={};
  fg.forEach(g=>{const c={};ents.forEach(e=>(S.picks[g]?.[e]||[]).forEach(([id])=>c[id]=(c[id]||0)+1));
    const rk=ents.filter(e=>H(e,g)).sort((x,y)=>net(y,g)-net(x,g));
    ents.forEach(e=>(S.picks[g]?.[e]||[]).forEach(([id,m])=>{if(m>0&&c[id]==1){const v=pts(g,id)*m;hits.push({e,g,id,v,m,r:rk.indexOf(e)+1,n:rk.length});const t=tot[e]=tot[e]||{v:0,n:0,pl:{}};t.v+=v;t.n++;t.pl[id]=(t.pl[id]||0)+v}}))});
  hits.sort((a,b)=>b.v-a.v);
  const tl=ents.map(e=>({e,...(tot[e]||{v:0,n:0,pl:{}})})).sort((a,b)=>b.v-a.v);const tmx=Math.max(...tl.map(x=>x.v),1);
  let h=`<div class="vh"><div class="wrap"><h1>أرقام الموسم</h1><p class="sub">البطاقات المتبقية، والفلتات وسواد الوجه، واللاعبين اللي محد عنده إلا واحد</p></div></div>
  <div class="wrap pull"><div class="box"><h2 class="bh">البطاقات المتبقية</h2>
   ${stop?`<p class="hint" style="margin-top:0">بطاقات النص الأول تنتهي بعد الجولة ${stop}${stop-L>0?`، يعني باقي ${stop-L==1?'جولة وحدة':stop-L==2?'جولتين':(stop-L)+' جولات'} وتحترق اللي ما انلعبت`:''}.${nxt.length?` بطاقات جديدة تنفتح من الجولة ${Math.min(...nxt)}.`:''}</p>`:''}
   ${crows.map(({e,cs,left})=>`<div class="cr"><div class="mh"><a href="#team-${e}">${esc(nick(e))}</a><span class="rk">${left?'باقي له '+left:'خلّص بطاقاته'}</span></div><div class="cg">${cs.map(c=>`<span class="${c.used?'u':'a'}">${esc(chipName(c.n))}<i>${c.used?'انلعبت ج'+c.used:'متوفرة'}</i></span>`).join('')}</div></div>`).join('')}
  </div></div>
  <section><div class="wrap"><h2>فلتات الموسم</h2><div class="rg">${fame}</div></div></section>
  <section><div class="wrap"><h2>سواد الوجه</h2><div class="rg">${shame}</div></div></section>
  <section><div class="wrap"><h2>المستحنكين</h2><p class="hint" style="margin:-4px 0 10px">المستحنك: اللي لعب بلاعب أساسي محد بالقروب انتبه له غيره بتلك الجولة. كل نقطة يجيبها تدخل جيبه لحاله، والباقين يتفرجون والفارق يكبر.</p>
   <div class="box"><p class="nt" style="margin-top:0;font-weight:700">أقوى 10 حنكات</p>${hits.slice(0,10).map((x,i)=>`<div class="dh"><span class="dn">${i+1}</span><div class="sh sm" style="background:${kit(pteam(x.id))[0]};color:${kit(pteam(x.id))[1]};border-color:${kit(pteam(x.id))[2]}">${esc(S.teams[pteam(x.id)]?.[1]||'')}</div><div class="dt"><div class="dp"><bdi>${esc(pn(x.id))}</bdi>${x.m>1?` <span class="cv2">${isBus(x.g,x.e)?'دبل الدفاع':'كابتن'}</span>`:''}</div><p>${lnk(x.e,x.g)} لحاله كان يملكه بالجولة ${x.g}. جاب له ${x.v} نقطة${x.m>1?` (${pts(x.g,x.id)} × ${x.m})`:''} ما أخذها أحد غيره، وجولته كانت ${net(x.e,x.g)} نقطة${RG[x.g]?.champ==x.e?' وطلع <b>بطل الجولة</b>':`، المركز ${x.r} من ${x.n} بالجولة`}.</p></div><b class="dv">${x.v}</b></div>`).join('')}</div>
   <h3 class="h3">مين استفاد أكثر</h3>
   ${tl.map((x,i)=>{const pl=Object.entries(x.pl||{}).sort((a,b)=>b[1]-a[1]);const best=hits.find(y=>y.e==x.e);return `<div class="box du"><div class="mh"><a href="#team-${x.e}">${i+1}. ${esc(nick(x.e))}</a><span class="rk"><b>${x.v}</b> نقطة فريدة</span></div>
    ${x.n?`<p class="nt">استحنك ${x.n} مرة. أقوى حنكة له ${best?`<bdi>${esc(pn(best.id))}</bdi> بالجولة ${best.g} (${best.v} نقطة)`:''}، وهذول أكثر اللاعبين اللي استحنك فيهم:</p><div class="pp">${pl.slice(0,5).map(([id,v])=>`<span><bdi>${esc(pn(id))}</bdi> <b>${v}</b></span>`).join('')}</div>`:'<p class="nt m">ما عنده ولا لاعب فريد، يمشي ورا القطيع.</p>'}</div>`}).join('')}
   <p class="hint">النقاط من الجولات النهائية، والكابتن محسوب مضاعف.</p>
  </div></section>
  <section><div class="wrap"><p class="hint">الأرقام من الجولات النهائية بس (حتى الجولة ${fg.at(-1)}). البطاقات تشمل الجولة ${L}.</p></div></section>`;
  show(h);
}

function chipUses(e){
  const out=[];
  S.gws.forEach(g=>{const c=S.chip[g]?.[e];if(!c||!S.picks[g]?.[e])return;const pk=lineOf(g,e);let ben=0,txt='';
    if(c=='wildcard'||c=='uteam'){let p=g-1;while(p>=1&&S.chip[p]?.[e]=='uteam')p--;const old=new Set((S.picks[p]?.[e]||[]).map(x=>x[0]));
      const nw=pk.filter(([id,m])=>m>0&&!old.has(id));ben=nw.reduce((t,[id,m])=>t+pts(g,id)*m,0);
      txt=nw.length?`${nw.length} لاعبين جدد لعبوا وجابوا ${ben}`:'ولا لاعب جديد لعب'}
    else{const extra=pk.filter(([id,m,f])=>m>(f==1?2:1)&&!(f==2&&pk.find(x=>x[2]==1)?.[1]==0));ben=extra.reduce((t,[id,m,f])=>t+pts(g,id)*(m-(f==1?2:1)),0);
      txt=c=='2capt'?(()=>{const l=pk.filter(x=>x[1]>=2||x[2]==1||x[2]==2);const tot=l.reduce((t,x)=>t+pts(g,x[0])*Math.max(x[1],1),0);ben=tot;
        return `القائدين: ${l.map(x=>`<bdi>${esc(pn(x[0]))}</bdi> (${pts(g,x[0])*Math.max(x[1],1)}${x[1]==0?'، ما لعب':''})`).join(' + ')}<br>جابوا ${tot} نقطة`})():`المضاعفة زادت ${ben}${extra.length?' من '+extra.length+' لاعبين':''}`}
    out.push({c,g,n:net(e,g),ben,txt,champ:RG[g]?.champ==e,loser:RG[g]?.loser==e})});
  return out;
}
function h2h(a,b){
  setTab('t4');
  const ents=ents0(),ord=order(latest).filter(x=>ents.includes(x));
  a=ents.includes(a)?a:ord[0];b=ents.includes(b)&&b!=a?b:ord.find(x=>x!=a);
  const gl=S.gws.filter(g=>S.picks[g]?.[a]&&S.picks[g]?.[b]);const last=gl.at(-1);
  // a round that has not finished counts in the totals, but not in rounds won, the average or the best round
  const fin=gl.filter(isFinal),done=fin.length?fin:gl;
  const sel=(id,v,o)=>`<label class="vs"><span>${id=='sa'?'الفريق الأول':'الفريق الثاني'}</span><select id="${id}">${ents.map(x=>`<option value="${x}"${x==v?' selected':''}${x==o?' disabled':''}>${esc(nick(x))}</option>`).join('')}</select></label>`;
  let wa=0,wb=0,dw=0;const sa={best:null,cap:0,hit:0,bench:0,tr:0,sum:0},sb={best:null,cap:0,hit:0,bench:0,tr:0,sum:0};
  const ca={},cb={};
  gl.forEach(g=>{const na=net(a,g),nb=net(b,g),ok=done.includes(g);if(ok)na>nb?wa++:nb>na?wb++:dw++;
    [[a,sa,ca],[b,sb,cb]].forEach(([e,s,c])=>{const h=H(e,g),n=net(e,g);if(ok){s.sum+=h[0]-h[3];if(!s.best||n>s.best[1])s.best=[g,n]}s.cap+=capPts(g,e);s.hit+=h[3];s.bench+=h[4];s.tr+=(S.tr[g]?.[e]||[]).length;
      lineOf(g,e).forEach(([id,m])=>{if(m>0)c[id]=(c[id]||0)+pts(g,id)*m})})});
  const ta=H(a,last)[1],tb=H(b,last)[1],gap=ta-tb;
  const diff=[...new Set([...Object.keys(ca),...Object.keys(cb)])].map(id=>[id,(ca[id]||0)-(cb[id]||0)]);
  const fa=diff.filter(x=>x[1]>0).sort((x,y)=>y[1]-x[1]).slice(0,4),fb=diff.filter(x=>x[1]<0).sort((x,y)=>x[1]-y[1]).slice(0,4);
  const wc=e=>R.filter(x=>x.champ==e).length,lc=e=>R.filter(x=>x.loser==e).length;
  const cl=e=>chipState(e).filter(c=>!c.used&&S.gws.at(-1)<=c.w[2]).length;
  const rows=[['المجموع',num(ta),num(tb),ta-tb],['المعدل بالجولة',Math.round(sa.sum/done.length),Math.round(sb.sum/done.length),sa.sum-sb.sum],['أفضل جولة',`${sa.best[1]} (ج${sa.best[0]})`,`${sb.best[1]} (ج${sb.best[0]})`,sa.best[1]-sb.best[1]],
    ['نقاط الكباتن',sa.cap,sb.cap,sa.cap-sb.cap],['بطل الجولة',times(wc(a)),times(wc(b)),wc(a)-wc(b)],['مرقعة الجولة',times(lc(a)),times(lc(b)),lc(b)-lc(a)],
    ['الخصومات',sa.hit,sb.hit,sb.hit-sa.hit],['نقاط الدكة',sa.bench,sb.bench,sb.bench-sa.bench],['الانتقالات',sa.tr,sb.tr,0],['بطاقات متبقية',cl(a),cl(b),0]];
  const pa=new Set(playedXI(last,a)),pb=new Set(playedXI(last,b));
  const com=[...pa].filter(x=>pb.has(x)),oa=[...pa].filter(x=>!pb.has(x)),ob=[...pb].filter(x=>!pa.has(x));
  const pl=l=>l.length?l.map(id=>`<span>${esc(pn(id))} <b>${pts(last,id)}</b></span>`).join(''):'<span class="m">ولا أحد</span>';
  const mx=Math.max(...gl.flatMap(g=>[net(a,g),net(b,g)]),1);
  const lead=gap>0?a:b,trail=gap>0?b:a;
  const line=gap==0?`متعادلين بالمجموع بعد ${gl.length} جولة.`:`${esc(nick(lead))} متقدم على ${esc(nick(trail))} بـ${Math.abs(gap)} نقطة.`;
  let h=`<div class="vh"><div class="wrap"><h1>مواجهة</h1><div class="vsrow">${sel('sa',a,b)}<span class="x">ضد</span>${sel('sb',b,a)}</div></div></div>
  <div class="wrap pull"><div class="kp">
   <div><small>${esc(nick(a))}</small><b>${num(ta)}</b><i>المجموع</i></div>
   <div><small>${esc(nick(b))}</small><b>${num(tb)}</b><i>المجموع</i></div>
   <div><small>الفارق</small><b>${Math.abs(gap)}</b><i>${gap?'لصالح '+esc(nick(lead)):'تعادل'}</i></div>
   <div><small>الجولات</small><b>${wa==wb?wa+' لكل واحد':Math.max(wa,wb)+' من '+done.length}</b><i>${wa==wb?'متعادلين':'غلب فيها '+esc(nick(wa>wb?a:b))}</i></div>
  </div>
  <div class="box" style="margin-top:12px"><p class="nt" style="margin:0">${line} ${esc(nick(a))} جاب نقاط أكثر في ${times(wa)} من ${done.length} جولة، و${esc(nick(b))} في ${times(wb)}.${isFinal(last)?'':` <span class="m">(المجموع يشمل الجولة ${last} وهي ما خلصت، وما تنحسب بعدد الجولات ولا بالمعدل)</span>`}</p></div></div>
  <section><div class="wrap"><h2>وجهاً لوجه</h2><div class="box"><table class="cmp"><thead><tr><th></th><th>${lnk(a)}</th><th>${lnk(b)}</th></tr></thead><tbody>${rows.map(([t,x,y,d])=>`<tr><th>${t}</th><td class="${d>0?'win':''}">${x}</td><td class="${d<0?'win':''}">${y}</td></tr>`).join('')}</tbody></table></div></div></section>
  <section><div class="wrap"><h2>البطاقات</h2><div class="box"><table class="cmp chp"><thead><tr><th></th><th>${lnk(a)}</th><th>${lnk(b)}</th></tr></thead><tbody>${(()=>{const ua=chipUses(a),ub=chipUses(b);const names=[...new Set([...(S.chipset||[]).map(c=>c[0]),...ua.map(x=>x.c),...ub.map(x=>x.c)])];
   const cell=(l,n)=>{const u=l.filter(x=>x.c==n);return u.length?u.map(x=>`<div class="cu"><b>ج${x.g} · ${x.n} نقطة</b><span>${x.txt}</span>${x.champ?'<em class="w">بطل الجولة</em>':x.loser?'<em class="l">مرقعة الجولة</em>':''}</div>`).join(''):'<span class="m">ما استخدمها</span>'};
   const sb=(l,n)=>l.filter(x=>x.c==n).reduce((t,x)=>t+x.ben,0);
   return names.map(n=>{const x=sb(ua,n),y=sb(ub,n),hu=ua.some(z=>z.c==n),hv=ub.some(z=>z.c==n);return `<tr><th>${esc(chipName(n))}</th><td class="${hu&&x>y?'win':''}">${cell(ua,n)}</td><td class="${hv&&y>x?'win':''}">${cell(ub,n)}</td></tr>`}).join('')})()}</tbody></table>
   <p class="hint">النقاط: صافي الجولة اللي انلعبت فيها البطاقة. الفايدة: الكابتن الثاني أو المضاعفة كم زادت فوق العادي، وبالوايلد كارد والتشكيلة المفتوحة: نقاط اللاعبين الجدد اللي لعبوا. المظلل: اللي استفاد أكثر.</p></div></div></section>
  <section><div class="wrap"><h2>اللي صنع الفارق</h2><div class="box"><p class="nt" style="margin-top:0;font-weight:700">لاعبين جابوا لـ${esc(nick(a))} أكثر</p><div class="top5" style="margin-top:4px">${fa.map(([id,v])=>`<div><span>${esc(pn(id))}</span><b class="pos" dir="ltr">+${v}</b></div>`).join('')||'<div><span class="m">ولا أحد</span></div>'}</div>
   <p class="nt" style="font-weight:700;margin-top:14px">لاعبين جابوا لـ${esc(nick(b))} أكثر</p><div class="top5" style="margin-top:4px">${fb.map(([id,v])=>`<div><span>${esc(pn(id))}</span><b class="pos" dir="ltr">+${-v}</b></div>`).join('')||'<div><span class="m">ولا أحد</span></div>'}</div>
   <p class="hint">نقاط اللاعب للأول ناقص نقاطه للثاني طول الموسم، والكابتن محسوب مضاعف.</p></div></div></section>
  <section><div class="wrap"><h2>كل جولة</h2><div class="box"><div class="lg"><span class="ka">${esc(nick(a))}</span><span class="kb">${esc(nick(b))}</span></div>${gl.map(g=>{const x=net(a,g),y=net(b,g);return `<div class="dl"><span>ج${g}</span><div><div class="bar"><i class="ia${x>y?' bold':''}" style="width:${Math.max(3,Math.round(x/mx*100))}%"></i><b>${x}</b></div><div class="bar"><i class="ib${y>x?' bold':''}" style="width:${Math.max(3,Math.round(y/mx*100))}%"></i><b>${y}</b></div></div></div>`}).join('')}</div></div></section>
  <section><div class="wrap"><h2>الأساسيين بالجولة ${last}</h2><div class="box"><p class="hint" style="margin-top:0">${isFinal(last)?'اللاعبين اللي لعبوا أساسيين بس، بدون الدكة واللي ما لعبوا.':'اللاعبين الأساسيين اللي لعبوا أو باقي لهم مباراة، بدون الدكة واللي ما لعبوا.'}</p><p class="nt" style="margin-top:0;font-weight:700">مشتركين (${com.length})</p><div class="pp">${pl(com)}</div>
   <p class="nt" style="font-weight:700">عند ${esc(nick(a))} بس</p><div class="pp">${pl(oa)}</div>
   <p class="nt" style="font-weight:700">عند ${esc(nick(b))} بس</p><div class="pp">${pl(ob)}</div></div></div></section>`;
  show(h);
  const go=()=>{location.hash=`#h2h-${v2.querySelector('#sa').value}-${v2.querySelector('#sb').value}`};
  v2.querySelector('#sa').onchange=go;v2.querySelector('#sb').onchange=go;
}

// shared with live.js
window.RSL={load,get S(){return S},D,R,RG,v2,setTab,pitchBox,oppTxt,esc,nick,pn,pteam,ppos,kit,order,isFinal,H:Hraw,lnk,times,num,chipName,
  // live.js calls this with its table every time it counts the running round. A replay of an old round is not the
  // running round, and a count made with no match data and no official points (dead) is only the stored numbers again.
  // over: every match of the round has been played and the round only waits for the fantasy site to confirm it
  live(rows,{g,demo,dead,over}){const c=new Map();
    if(demo||g!==S.cur||isFinal(g))LV=null;
    else if(!dead)LV={g,over,by:Object.fromEntries(rows.map(r=>[r.e,r])),p:id=>{let v=c.get(id);if(v==null)c.set(id,v=window.RSLlive.est(id).p);return v}};
    // an open player sheet follows the count
    if(ps?.lv)psDraw()}};

let busy=0;
const running=()=>!!(window.RSLlive&&S.cur&&!isFinal(S.cur)&&Object.keys(S.picks[S.cur]||{}).length);
async function route(){
  const h=location.hash,t=++busy;let m;
  window.RSLlive?.stop();
  if((m=h.match(/^#moves(?:-gw(\d+))?$/))||(m=h.match(/^#team(?:-(\d+))?(?:-gw(\d+))?$/))||(m=h.match(/^#h2h(?:-(\d+))?(?:-(\d+))?$/))||(m=h.match(/^#stats$/))||(m=h.match(/^#live(?:-(\d+))?(?:-(\d+))?$/))||(m=h.match(/^#next$/))){
    document.body.classList.add('v2');
    if(!(await load())||t!==busy)return;
    if(h=='#next')window.RSLlive?.next();
    else if(h.startsWith('#live'))window.RSLlive?.start(+m[1]||0,+m[2]||0);
    else{
      const go=()=>{if(h.startsWith('#moves'))moves(+m[1]);else if(h.startsWith('#h2h'))h2h(+m[1],+m[2]);else if(h=='#stats')stats();else team(+m[1],+m[2])};
      // a running round: wait a moment for the live numbers, then keep the page in step with them
      if(running()){let ready,drawn=false;const first=new Promise(r=>ready=r);
        window.RSLlive.watch(()=>{if(t!==busy)return;if(drawn)go();else ready()});
        if(!LV)await Promise.race([first,new Promise(r=>setTimeout(r,2500))]);
        if(t!==busy)return;
        drawn=true}
      fresh=true;go();
    }
    scrollTo(0,0);
  }else{document.body.classList.remove('v2');setTab('t1')}
}
v2.addEventListener('click',ev=>{const b=ev.target.closest('button[data-h]');if(b)location.hash=b.dataset.h});
document.addEventListener('click',ev=>{
  if(document.body.classList.contains('v2'))return;
  const el=ev.target.closest('.hc,.cd,#rows tr,#srows tr');if(!el)return;
  const n=el.querySelector('.nm,.who b')?.textContent.trim();const e=byNick[n];if(!e)return;
  const g=document.querySelector('.pills button[aria-pressed=true]')?.dataset.gw||latest;
  location.hash=`#team-${e}-gw${g}`;
});
addEventListener('hashchange',route);
route();

// home-screen apps have no refresh button: when the app comes back (and every 5 minutes) look for a newer
// page or newer squads.json and reload once if there is one. The hash keeps the visitor on the same tab.
const stamps=t=>(t.match(/(?:team\.css|team\.js|live\.js)\?v=\w+/g)||[]).sort().join();
const myStamps=()=>stamps([...document.querySelectorAll('link[href],script[src]')].map(x=>x.getAttribute('href')||x.getAttribute('src')).join(' '));
let checked=Date.now();
async function checkNew(){
  if(document.hidden||Date.now()-checked<30000)return;checked=Date.now();
  try{
    const [a,b]=await Promise.all([fetch(location.pathname,{cache:'no-cache'}),fetch('squads.json',{cache:'no-cache'})]);if(!a.ok||!b.ok)return;
    const html=await a.text(),sq=await b.json(),st=stamps(html);if(!st)return;
    const data=new DOMParser().parseFromString(html,'text/html').getElementById('data')?.textContent;
    if(st==myStamps()&&data==document.getElementById('data').textContent&&(!S||sq.updated==S.updated))return;
    const key=st+'|'+sq.updated+'|'+(data||'').length;
    if(sessionStorage.getItem('rsl_new')==key)return; // already reloaded for this version: never loop
    sessionStorage.setItem('rsl_new',key);location.reload();
  }catch(e){}
}
if(/github\.io$|^localhost$/.test(location.hostname)){
  document.addEventListener('visibilitychange',checkNew);addEventListener('pageshow',checkNew);setInterval(checkNew,300000)}
}
