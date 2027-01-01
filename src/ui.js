(function(){
'use strict';
const G=window.GAME, D=G.DATA, E=G.engine, B=G.battle;
const $=id=>document.getElementById(id);
const stage=$('stage'), fx=$('fx');

const EL_COLOR={fire:'#d9d9d9',ice:'#f2f2f2',lightning:'#bdbdbd',wind:'#e6e6e6',quantum:'#cfcfcf',imaginary:'#ffffff',physical:'#a8a8a8'};
const ELEM=E.ELEM_NAME;
const STORE='sr_team_v2';

const MAIN_LABEL={
  cr:'暴击率', cd:'暴击伤害', hpPct:'生命%', atkPct:'攻击%', defPct:'防御%', heal:'治疗量', spd:'速度',
  elem:'属性伤害', be:'击破特攻', err:'能量恢复'
};
const MAIN_OPTS={
  body:['cr','cd','hpPct','atkPct','defPct','heal'],
  feet:['spd','hpPct','atkPct','defPct'],
  sphere:['elem','hpPct','atkPct','defPct'],
  rope:['be','err','atkPct','hpPct','defPct']
};
const MAIN_SLOT={body:'躯干',feet:'脚部',sphere:'位面球',rope:'连接绳'};
const MAIN_VAL={cr:'32.4%',cd:'64.8%',hpPct:'43.2%',atkPct:'43.2%',defPct:'54%',heal:'34.56%',spd:'25',elem:'38.88%',be:'64.8%',err:'19.44%'};

const DEF_LC={liuying:'比阳光更明亮的',jingliu:'此身为剑',sparkle:'游戏尘寰',luocha:'时节不居',bronya:'但战斗还未结束',tingyun:'舞！舞！舞！',natasha:'一场术后对话',march7:'制胜的瞬间'};
const DEF_RELIC={liuying:'ironcav',jingliu:'hunter',sparkle:'messenger',luocha:'passer',bronya:'eagle',tingyun:'band',natasha:'passer',march7:'knight'};

/* 目标类型 */
const TARGET={
  liuying:{basic:'enemy',skill:'enemy',ult:'self'},
  jingliu:{basic:'enemy',skill:'enemy',ult:'enemy'},
  sparkle:{basic:'enemy',skill:'ally',ult:'self'},
  luocha:{basic:'enemy',skill:'ally',ult:'self'},
  bronya:{basic:'enemy',skill:'ally',ult:'self'},
  tingyun:{basic:'enemy',skill:'ally',ult:'ally'},
  natasha:{basic:'enemy',skill:'ally',ult:'self'},
  march7:{basic:'enemy',skill:'ally',ult:'self'}
};
const DEF_RELIC_NEW={};
['aglaea','tbrem','cyrene','castorice'].forEach(id=>DEF_RELIC_NEW[id]='r04');
['phainon','ellen','saber','blade','mydei'].forEach(id=>DEF_RELIC_NEW[id]='r14');
['archer','ashveil','cipher'].forEach(id=>DEF_RELIC_NEW[id]='genius');
['theherta','anaxa','himekonova','rin','dahlia','hysilens'].forEach(id=>DEF_RELIC_NEW[id]='genius');
['danhengpt'].forEach(id=>DEF_RELIC_NEW[id]='knight');
['evanescia','sparxie','tbela','aventurine','pearl','aha','yaoguang','sw999'].forEach(id=>DEF_RELIC_NEW[id]='r06');
['hyacine','pearl'].forEach(id=>DEF_RELIC_NEW[id]='passer');
['cerydra','tribbie','robin','astra'].forEach(id=>DEF_RELIC_NEW[id]='messenger');
Object.keys(D.CHARS).forEach(function(id){
  const ch=D.CHARS[id];
  const lc=D.LCS.find(l=>l.rarity===5&&l.path===ch.path&&Math.abs((l.version||0)-(ch.version||0))<0.12) ||
            D.LCS.find(l=>l.rarity===5&&l.path===ch.path);
  if(lc && !DEF_LC[id]) DEF_LC[id]=lc.name;
});
// 修正个别专属光锥版本相邻误差
const SPEC_LC={aglaea:'将光阴织成黄金',tbrem:'记忆永不落幕',cyrene:'爱如此刻永恒',castorice:'让告别，更美一些',
phainon:'黎明恰如此燃烧',ellen:'血火啊，燃烧前路',saber:'没有回报的加冕',mydei:'血火啊，燃烧前路',
archer:'理想燃烧的地狱',ashveil:'一场谎言的终幕',
theherta:'向着不可追问处',anaxa:'生命当付之一炬',himekonova:'星火悄然闪耀',rin:'当一颗星照亮夜空',
danhengpt:'愿旅途永远坦然',
dahlia:'灼尽炼狱的新骸',hysilens:'海洋为何而歌',cipher:'谎言在风中飘扬',
evanescia:'邂逅于下一个花季',sparxie:'花花世界迷人眼',tbela:'欢愉满溢祝福',pearl:'献给明日的色彩',
aha:'当第一声「阿哈」响起',yaoguang:'花花世界迷人眼',sw999:'当她决定看见',aventurine:'欢迎来到银河城',
hyacine:'愿虹光永驻天空',evernight:'致长夜的星光',robin:'你将起身歌唱',
cerydra:'金血铭刻的时代',tribbie:'如果时间是一朵花',astra:'闪亮如她',gilgamesh:'所见即我',blade:'所见即我'};
Object.keys(SPEC_LC).forEach(k=>DEF_LC[k]=SPEC_LC[k]);

/* ===== 配队 ===== */
function defaultCfg(charId){
  return {
    charId,
    lc:DEF_LC[charId]||D.LCS[0].name,
    relicA:DEF_RELIC[charId]||DEF_RELIC_NEW[charId]||'musketeer',
    relicB:DEF_RELIC[charId]||DEF_RELIC_NEW[charId]||'musketeer',
    eidolon:0,
    skillLv:{basic:6,skill:10,ult:10,talent:10},
    main:E.defaultMain(charId)
  };
}
function validCfg(c){
  return c && D.CHARS[c.charId] && D.LCS.some(l=>l.name===c.lc) && D.RELICS[c.relicA] && D.RELICS[c.relicB] && c.skillLv;
}
function loadTeam(){
  try{
    const raw=localStorage.getItem(STORE);
    if(raw){ const t=JSON.parse(raw); if(Array.isArray(t)&&t.length===4&&t.every(validCfg)) return t; }
  }catch(e){}
  return E.defaultTeam();
}
function saveTeam(){ try{ localStorage.setItem(STORE,JSON.stringify(team)); }catch(e){} }
let team=loadTeam();

function renderSetup(){
  $('teamRow').innerHTML=team.map((cfg,i)=>{
    const ch=D.CHARS[cfg.charId];
    const u=E.mkAlly(cfg,i);
    return '<div class="tcard" data-slot="'+i+'">'+
      '<img class="tava" src="'+ch.img+'" alt="">'+
      '<div class="tinfo">'+
        '<div class="tname">'+ch.name+
          '<span class="elem" style="--c:'+(EL_COLOR[ch.element]||'#ccc')+'">'+(ELEM[ch.element]||ch.element)+'</span>'+
          '<span class="tpath">'+ch.path+' · '+'★'.repeat(ch.rarity)+'</span>'+
        '</div>'+
        '<div class="tsub">'+cfg.lc+(cfg.eidolon?'　'+cfg.eidolon+'星魂':'')+'</div>'+
        '<div class="tsub">'+(D.RELICS[cfg.relicA]?D.RELICS[cfg.relicA].name:'')+
          (cfg.relicA===cfg.relicB?'（4件）':' + '+(D.RELICS[cfg.relicB]?D.RELICS[cfg.relicB].name:''))+'</div>'+
        '<div class="tstat">HP '+u.maxHp+' · 攻 '+u.atk+' · 速 '+u.spd+' · 暴 '+Math.round(u.critRate*100)+'/'+Math.round(u.critDmg*100)+'</div>'+
        '<div class="tstat">技能 '+cfg.skillLv.basic+' / '+cfg.skillLv.skill+' / '+cfg.skillLv.ult+' / '+cfg.skillLv.talent+'</div>'+
      '</div>'+
      '<div class="tedit">修改</div>'+
    '</div>';
  }).join('');
  $('teamRow').querySelectorAll('.tcard').forEach(el=>{
    el.onclick=function(){ openEditor(+el.dataset.slot); };
  });
}

let editSlot=-1;
function openEditor(slot){ editSlot=slot; renderEditor(); $('editor').classList.add('show'); }
function closeEditor(){ editSlot=-1; $('editor').classList.remove('show'); saveTeam(); renderSetup(); }

function chip(act,val,label,sel,extra){
  return '<button class="chip'+(sel?' sel':'')+(extra||'')+'" data-act="'+act+'" data-val="'+val+'">'+label+'</button>';
}

function renderEditor(){
  if(editSlot<0) return;
  const cfg=team[editSlot];
  const ch=D.CHARS[cfg.charId];
  const u=E.mkAlly(cfg,editSlot);
  const lcs=D.LCS.slice().sort((a,b)=>b.rarity-a.rarity);
  const sets=Object.keys(D.RELICS);
  $('edTitle').innerHTML='<b>'+ch.name+'</b><span class="ed-sub">'+ch.path+' · '+(ELEM[ch.element]||'')+' · '+'★'.repeat(ch.rarity)+'</span>';
  let h='';
  h+='<div class="ed-stats">'+
    'HP <b>'+u.maxHp+'</b>　攻 <b>'+u.atk+'</b>　防 <b>'+u.def+'</b>　速 <b>'+u.spd+'</b><br>'+
    '暴击 <b>'+Math.round(u.critRate*100)+'%</b> / <b>'+Math.round(u.critDmg*100)+'%</b>　击破 <b>'+Math.round(u.breakEffect*100)+'%</b>　充能 <b>'+Math.round(u.energyRegen*100)+'%</b>　治疗 <b>'+Math.round(u.healBonus*100)+'%</b>'+
    '</div>';

  h+='<div class="ed-sec"><div class="ed-label">角色</div><div class="ed-grid chars">';
  Object.keys(D.CHARS).forEach(id=>{
    const c=D.CHARS[id];
    h+='<button class="chip char'+(id===cfg.charId?' sel':'')+'" data-act="char" data-val="'+id+'">'+
      '<img src="'+c.img+'" alt=""><span>'+c.name+'</span></button>';
  });
  h+='</div></div>';

  h+='<div class="ed-sec"><div class="ed-label">光锥</div><div class="ed-list">';
  lcs.forEach(l=>{
    const ok=l.path===ch.path;
    h+='<button class="chip lc'+(l.name===cfg.lc?' sel':'')+(ok?'':' dim')+'" data-act="lc" data-val="'+l.name+'">'+
      '<span class="stars">'+'★'.repeat(l.rarity)+'</span> '+l.name+
      '<span class="lcp">'+l.path+'</span>'+
      '<span class="lce">'+l.effect.split('。')[0]+'。</span></button>';
  });
  h+='</div></div>';

  h+='<div class="ed-sec"><div class="ed-label">遗器（外圈 2 件 + 内圈 2 件）</div>';
  ['relicA','relicB'].forEach((key,idx)=>{
    h+='<div class="ed-sublabel">'+(idx===0?'套装 A':'套装 B')+'</div><div class="ed-list relics">';
    sets.forEach(id=>{
      const r=D.RELICS[id];
      h+='<button class="chip relic'+(cfg[key]===id?' sel':'')+'" data-act="'+key+'" data-val="'+id+'">'+
        r.name+'<span class="relicfx">2件：'+r.two+(cfg.relicA===id&&cfg.relicB===id?'　4件：'+r.four:'')+'</span></button>';
    });
    h+='</div>';
  });
  h+='</div>';

  h+='<div class="ed-sec"><div class="ed-label">光锥叠影</div><div class="ed-row">';
  for(let i=1;i<=5;i++) h+=chip('sup',i,'叠影 '+i,i===(cfg.lcSup||1));
  const lcsSel=D.LCS.find(l=>l.name===cfg.lc);
  if(lcsSel) h+='<div class="ed-eidnote">'+lcsSel.effect+'</div>';
  h+='</div>';

  h+='<div class="ed-sec"><div class="ed-label">星魂</div><div class="ed-row">';
  for(let i=0;i<=6;i++) h+=chip('eid',i,String(i),i===cfg.eidolon);
  h+='</div>';
  if(cfg.eidolon>0){
    h+='<div class="ed-eidnote">';
    for(let i=0;i<cfg.eidolon;i++) h+='<div>E'+(i+1)+' '+ch.eidolons[i].name+'：'+ch.eidolons[i].desc+'</div>';
    h+='</div>';
  }
  h+='</div>';

  h+='<div class="ed-sec"><div class="ed-label">技能等级</div><div class="ed-row lvs">';
  const lvRows=[
    ['basic','普攻',10],['skill','战技',15],['ult','终结技',15],['talent','天赋',15]
  ];
  lvRows.forEach(([k,name,max])=>{
    h+='<div class="lvrow"><span class="lvname">'+name+'</span>'+
      '<button class="lvb" data-act="lv" data-val="'+k+'" data-d="-1">−</button>'+
      '<b>'+cfg.skillLv[k]+'</b>'+
      '<button class="lvb" data-act="lv" data-val="'+k+'" data-d="1">+</button>'+
      '<span class="lvmax">/ '+max+'</span></div>';
  });
  h+='</div></div>';

  h+='<div class="ed-sec"><div class="ed-label">主词条</div><div class="ed-mains">';
  Object.keys(MAIN_SLOT).forEach(slot=>{
    h+='<label class="ed-main"><span>'+MAIN_SLOT[slot]+'</span><select data-main="'+slot+'">';
    MAIN_OPTS[slot].forEach(k=>{
      h+='<option value="'+k+'"'+(cfg.main[slot]===k?' selected':'')+'>'+MAIN_LABEL[k]+' '+MAIN_VAL[k]+'</option>';
    });
    h+='</select></label>';
  });
  h+='</div></div>';

  h+='<div class="ed-sec"><div class="ed-label">副词条</div>';
  Object.keys(MAIN_SLOT).forEach(slot=>{
    const subs=cfg.relicSubs&&cfg.relicSubs[slot]||[];
    h+='<div class="ed-sublabel">'+MAIN_SLOT[slot]+'</div><div class="ed-subs">';
    for(let i=0;i<subs.length;i++){
      const x=subs[i];
      h+='<div class="subrow">';
      h+='<select data-sub="'+slot+'" data-i="'+i+'" data-f="k">';
      E.SUB_POOL.forEach(k=>{ h+='<option value="'+k+'"'+(x.k===k?' selected':'')+'>'+E.SUB_LABEL[k]+'</option>'; });
      h+='</select>';
      h+='<select data-sub="'+slot+'" data-i="'+i+'" data-f="lv">';
      for(let l=1;l<=6;l++){ const v=E.subValue(x.k,l); h+='<option value="'+l+'"'+(x.lv===l?' selected':'')+'>'+l+'阶 '+E.SUB_LABEL[x.k]+' +'+(E.subPct(x.k)?v.toFixed(1)+'%':v)+'</option>'; }
      h+='</select>';
      h+='</div>';
    }
    h+='</div>';
  });
  h+='</div>';

  $('editorBody').innerHTML=h;
}

$('editor').addEventListener('click',function(e){
  const b=e.target.closest('[data-act]');
  if(!b) return;
  const cfg=team[editSlot]; if(!cfg) return;
  const act=b.dataset.act, val=b.dataset.val;
  if(act==='close'){ closeEditor(); return; }
  if(act==='char'){ team[editSlot]=defaultCfg(val); }
  else if(act==='lc'){ cfg.lc=val; }
  else if(act==='relicA'){ cfg.relicA=val; }
  else if(act==='relicB'){ cfg.relicB=val; }
  else if(act==='eid'){ cfg.eidolon=+val; }
  else if(act==='sup'){ cfg.lcSup=+val; }
  else if(act==='lv'){
    const k=val, d=+b.dataset.d, max=(k==='basic'?10:15);
    cfg.skillLv[k]=Math.max(1,Math.min(max,(cfg.skillLv[k]||1)+d));
  }
  renderEditor();
});
$('editor').addEventListener('change',function(e){
  const s=e.target;
  const cfg=team[editSlot]; if(!cfg) return;
  if(s&&s.dataset&&s.dataset.main){
    cfg.main[s.dataset.main]=s.value;
    renderEditor(); return;
  }
  if(s&&s.dataset&&s.dataset.sub){
    const slot=s.dataset.sub, i=+s.dataset.i, f=s.dataset.f;
    if(!cfg.relicSubs) cfg.relicSubs=E.defaultSubs(cfg.main);
    const row=cfg.relicSubs[slot][i]; if(!row) return;
    if(f==='k'){ row.k=s.value; } else if(f==='lv'){ row.lv=+s.value; }
    renderEditor();
  }
});

/* ===== 战斗界面 ===== */
let S=null, gen=0, activeGen=0;
let choiceResolver=null, choiceUi=null, choiceActor=null;
let paused=false, auto=false, speed=1;

function wait(ms){
  const g=gen;
  return new Promise(function(res){
    let left=Math.max(1,ms)/Math.max(1,speed);
    const step=function(){
      if(g!==gen){ res(); return; }
      if(paused || (S&&S.paused)){ setTimeout(step,100); return; }
      const d=Math.min(left,50); left-=d;
      if(left<=0) setTimeout(res,d); else setTimeout(step,d);
    };
    step();
  });
}
function toast(text){
  const el=$('toast');
  el.textContent=text;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t=setTimeout(function(){ el.classList.remove('show'); },1800);
}

function floatOn(target,text,cls){
  if(!target||!target.uid) return;
  const sel=target.side==='enemy'?'.enemy[data-uid="'+target.uid+'"]':'.unit[data-uid="'+target.uid+'"]';
  const el=document.querySelector(sel);
  if(!el) return;
  const r=el.getBoundingClientRect(), s=stage.getBoundingClientRect();
  const d=document.createElement('div');
  d.className='float '+(cls||'');
  d.textContent=text;
  d.style.left=(r.left-s.left+r.width/2+(Math.random()*26-13))+'px';
  d.style.top=(r.top-s.top+r.height*0.28)+'px';
  fx.appendChild(d);
  setTimeout(function(){ d.remove(); },1150);
  if(target.side==='enemy'){
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
    setTimeout(function(){ el.classList.remove('hit'); },360);
  }
}
function banner(text,cls){
  const b=document.createElement('div');
  b.className='banner '+(cls||'');
  b.textContent=text;
  stage.appendChild(b);
  setTimeout(function(){ b.remove(); },1050);
}

G.hooks=G.hooks||{};
G.hooks.event=function(ev){
  if(!S||gen!==activeGen||!ev) return;
  if(ev.type==='dmg'){
    if(ev.superBreak) floatOn(ev.target,'超击破 '+ev.dmg,'crit');
    else floatOn(ev.target,(ev.crit?'暴击 ':'')+ev.dmg,ev.crit?'crit':(ev.enemy?'hurt':''));
  }
  else if(ev.type==='break'){ banner('弱点击破','break'); floatOn(ev.target,'击破','crit'); }
  else if(ev.type==='adv'){ floatOn(ev.target,'行动提前 '+Math.round(ev.pct)+'%','adv'); }
  else if(ev.type==='delay'){ floatOn(ev.target,'行动延后 '+Math.round(ev.pct)+'%','adv'); }
  else if(ev.type==='combust'){ banner('完全燃烧','gold'); }
  else if(ev.type==='combustEnd'){ floatOn(ev.target,'燃烧结束','adv'); }
  else if(ev.type==='tian'){ banner('转魄','gold'); }
  else if(ev.type==='field'){ banner('生息结界','gold'); }
  else if(ev.type==='dot'){ floatOn(ev.target,ev.name+' '+ev.dmg,ev.target.side==='ally'?'hurt':''); }
  else if(ev.type==='skip'){ floatOn(ev.target,'无法行动：'+ev.reason,'adv'); }
};

function renderHeader(){
  if(!S) return;
  $('wave').textContent=S.wave+' / '+S.waves;
  const boss=S.enemies.filter(e=>e.alive).sort((a,b)=>b.maxHp-a.maxHp)[0]||S.enemies[0];
  $('enemyTitle').textContent=boss?boss.name:'—';
  $('totalDmg').textContent=Math.round(S.totalDamage).toLocaleString('en-US');
  $('spNum').textContent=S.sp;
  let pips='';
  for(let i=0;i<S.spMax;i++) pips+='<span class="pip'+(i<S.sp?' on':'')+'"></span>';
  $('pips').innerHTML=pips;
  $('btnSpeed').classList.toggle('on',speed===2);
  $('btnAuto').classList.toggle('on',auto);
  $('btnPause').classList.toggle('on',paused);
}

function renderTurnbar(){
  const curUid=S.current&&S.current.uid;
  const list=S.units.filter(u=>u.alive).sort(function(a,b){
    if(a.uid===curUid) return -1;
    if(b.uid===curUid) return 1;
    return a.av-b.av;
  }).slice(0,8);
  $('turnbar').innerHTML=list.map(function(u){
    const cur=S.current&&u.uid===S.current.uid;
    let ava;
    if(u.side==='enemy') ava='<div class="tb-ava enemy">'+u.name.charAt(0)+'</div>';
    else if(u.side==='countdown') ava='<div class="tb-ava cd">⏳</div>';
    else ava='<img class="tb-ava" src="'+u.img+'" alt=""'+(u.isMemosprite?' style="opacity:.72;border:1px dashed #ffd479" title="'+u.name+'"':'')+'>';
    return '<li class="tb-item'+(u.side==='enemy'?' is-enemy':'')+(cur?' current':'')+'" data-uid="'+u.uid+'">'+
      ava+'<span class="tb-spd">'+(u.side==='countdown'?'倒计时':(u.side==='enemy'?'敌':'')).trim()+(u.side==='enemy'?'':'')+
      '</span></li>';
  }).join('');
}

function buffChips(u){
  if(!u.buffs||!u.buffs.length) return '';
  return '<div class="buffs">'+u.buffs.slice(0,5).map(function(b){
    const t=(b.turns!=null&&b.turns<50)?' '+b.turns:'';
    return '<span title="'+(b.desc||b.name)+'">'+(b.name||'')+t+'</span>';
  }).join('')+'</div>';
}

function renderEnemies(){
  const ePend=choiceUi&&choiceUi.side==='enemy';
  $('enemies').innerHTML=S.enemies.map(function(e,i){
    const cur=S.current&&S.current.uid===e.uid;
    const hpPct=e.maxHp?Math.max(0,Math.min(100,e.hp/e.maxHp*100)):0;
    const toughPct=e.toughMax?Math.max(0,Math.min(100,e.tough/e.toughMax*100)):0;
    const weak=(e.weak||[]).map(function(w){ return '<i style="--c:'+(EL_COLOR[w]||'#ccc')+'">'+(ELEM[w]||w).charAt(0)+'</i>'; }).join('');
    return '<div class="enemy'+(!e.alive?' dead':'')+(cur?' acting':'')+(ePend&&e.alive?' targetable':'')+'" data-uid="'+e.uid+'">'+
      '<div class="e-bars">'+
        '<div class="e-title"><span>'+e.name+'</span><em>'+Math.ceil(e.hp)+' / '+e.maxHp+'</em></div>'+
        '<div class="e-weak">'+weak+(e.broken?'<b class="broken-tag">已击破</b>':'')+'</div>'+
        '<div class="e-tough'+(e.broken?' broken':'')+'"><i style="width:'+toughPct+'%"></i></div>'+
        '<div class="e-hp"><i style="width:'+hpPct+'%"></i></div>'+
        buffChips(e)+
      '</div>'+
      '<div class="e-figure"><div class="e-glyph el-'+(e.el||'physical')+'">'+(e.name.charAt(0))+'</div></div>'+
    '</div>';
  }).join('');
  $('enemies').querySelectorAll('.enemy').forEach(function(el){
    el.onclick=function(){
      if(!choiceUi||choiceUi.side!=='enemy') return;
      const tgt=S.enemies.find(function(e){ return e.uid===el.dataset.uid&&e.alive; });
      if(!tgt) return;
      if(choiceUi.insert){
        const actor=S.allies.find(function(a){ return a.uid===choiceUi.insertActor; });
        if(actor) doInsertUlt(actor,tgt.uid);
        return;
      }
      const u=S.current; if(!u||u.side!=='ally') return;
      submitChoice(u,choiceUi.type,tgt.uid,u.uid);
    };
  });
}

function renderParty(){
  const aPend=choiceUi&&choiceUi.side==='ally';
  $('party').innerHTML=S.allies.map(function(c){
    const cur=S.current&&S.current.uid===c.uid;
    const hpPct=Math.max(0,Math.min(100,c.hp/c.maxHp*100));
    const enPct=c.maxEnergy?Math.round(c.energy/c.maxEnergy*100):0;
    const ultReady=canUseUltNow(c);
    return '<div class="unit'+(cur?' current':'')+(c.alive?'':' dead')+(aPend&&c.alive?' targetable':'')+(ultReady?' ult-ready':'')+'" data-uid="'+c.uid+'" style="--ec:'+(EL_COLOR[c.element]||'#ffffff')+'">'+
      '<div class="orb" style="--p:'+enPct+'%"><span>'+Math.floor(c.energy)+'/'+c.maxEnergy+'</span></div>'+
      '<div class="idx">'+(c.slot+1)+'</div>'+
      '<img class="avatar" src="'+c.img+'" alt="'+c.name+'">'+
      '<div class="hp'+(c.shield>0?' has-shield':'')+'"><i style="width:'+hpPct+'%"></i>'+(c.shield>0?'<u style="width:'+Math.min(100,c.shield/c.maxHp*100)+'%"></u>':'')+'</div>'+
    '</div>';
  }).join('');
  $('party').querySelectorAll('.unit').forEach(function(el){
    el.onclick=function(){
      const c=S.allies.find(function(a){ return a.uid===el.dataset.uid; });
      if(!c) return;
      if(choiceUi&&choiceUi.insert){
        if(c.uid===choiceUi.insertActor){ choiceUi=null; renderAll(); return; }
        tryInsertUlt(c);
        return;
      }
      if(choiceUi&&choiceUi.side==='ally'){
        const u=S.current; if(!u||u.side!=='ally') return;
        const t=S.allies.find(function(a){ return a.uid===el.dataset.uid&&a.alive; });
        if(!t) return;
        submitChoice(u,choiceUi.type,null,t.uid);
        return;
      }
      // 终结技满了点头像：插入终结技（不消耗回合）
      if(c.alive&&canUseUltNow(c)&&S.phase==='battle'&&!auto){
        tryInsertUlt(c);
        return;
      }
      openDetail(c);
    };
  });
}

let detailUid=null;
const MARKS_NAME={combust:'完全燃烧',shuo:'朔望',tian:'魄月',yuese:'月蚀',nextDmg:'下次伤害提升',
  combatE2:'额外回合',freeSkill:'免费战技',skillNoCost:'战技免耗点',nextEskillUp:'下次强化战技',
  recordSp:'记录战技点',spGainCount:'战技点增益',colorFlame:'色焰',maskTurns:'假面'};
function pct(v){ return Math.round((v||0)*100)+'%'; }
function detailBuffHtml(c){
  var bs=(c.buffs||[]);
  if(!bs.length) return '<div class="dt-empty">当前没有增益 / 减益</div>';
  return bs.map(function(b){
    var stacks=b.stacks?(' ×'+b.stacks):'';
    var turns=(b.turns!=null&&b.turns<50)?(' · '+b.turns+'回合'):'';
    return '<div class="dt-buff"><b>'+b.name+stacks+'</b><span>'+turns+'</span>'+
      (b.desc?'<small>'+b.desc+'</small>':'')+'</div>';
  }).join('');
}
function detailMarksHtml(c){
  var ks=Object.keys(c.marks||{}).filter(function(k){ return c.marks[k]&&MARKS_NAME[k]; });
  if(!ks.length) return '';
  return '<div class="dt-line"><span>角色状态</span><b>'+ks.map(function(k){
    var v=c.marks[k]; return MARKS_NAME[k]+(typeof v==='number'&&v!==1?' '+v:'');
  }).join('、')+'</b></div>';
}
function renderDetailBody(c){
  if(!c) return '';
  var ch=c.ch||{}, lc=c.lc||{}, cfg=c.cfg||{};
  var sets=[];
  if(cfg.relicA) sets.push((D.RELICS[cfg.relicA]||{}).name||cfg.relicA);
  if(cfg.relicB&&cfg.relicB!==cfg.relicA) sets.push((D.RELICS[cfg.relicB]||{}).name||cfg.relicB);
  var elName=ELEM[c.element]||c.element||'';
  var h='<div class="dt-head">'+
    '<img src="'+c.img+'" alt="">'+
    '<div><div class="dt-name">'+c.name+'<span class="dt-elem" style="--c:'+(EL_COLOR[c.element]||'#ccc')+'">'+elName+'</span></div>'+
    '<div class="dt-sub">'+(ch.path||'')+' · '+(ch.rarity?'★'.repeat(ch.rarity):'')+' · '+(cfg.eidolon||0)+'星魂</div>'+
    '<div class="dt-sub">光锥：'+(lc.name||cfg.lc||'—')+'</div>'+
    '<div class="dt-sub">遗器：'+(sets.length?sets.join(' / '):'—')+'</div></div></div>';
  h+='<div class="dt-sec"><div class="dt-label">面板</div>'+
    '<div class="dt-grid">'+
      '<span>生命</span><b>'+Math.ceil(c.hp)+' / '+c.maxHp+'</b>'+
      '<span>能量</span><b>'+Math.floor(c.energy)+' / '+c.maxEnergy+'</b>'+
      '<span>攻击</span><b>'+c.atk+'</b>'+
      '<span>防御</span><b>'+c.def+'</b>'+
      '<span>速度</span><b>'+c.spd+'</b>'+
      '<span>暴击</span><b>'+pct(c.critRate)+' / '+pct(c.critDmg)+'</b>'+
      '<span>击破</span><b>'+pct(c.breakEffect)+'</b>'+
      '<span>充能</span><b>'+pct(c.energyRegen)+'</b>'+
      '<span>治疗</span><b>'+pct(c.healBonus)+'</b>'+
      '<span>护盾</span><b>'+(c.shield>0?Math.round(c.shield):'—')+'</b>'+
      '<span>增伤</span><b>'+pct(c.dmgAll)+'</b>'+
      '<span>抗性穿透</span><b>'+pct(c.resPen)+'</b>'+
      '<span>防御降低</span><b>'+pct(c.defShred)+'</b>'+
    '</div></div>';
  h+=detailMarksHtml(c);
  h+='<div class="dt-sec"><div class="dt-label">增益 / 减益</div>'+detailBuffHtml(c)+'</div>';
  return h;
}
function openDetail(c){
  detailUid=c.uid;
  $('detailBody').innerHTML=renderDetailBody(c);
  $('detail').classList.add('show');
}
function refreshDetail(){
  if(!detailUid||!S) return;
  const c=S.allies.find(function(a){ return a.uid===detailUid; });
  if(!c){ closeDetail(); return; }
  $('detailBody').innerHTML=renderDetailBody(c);
}
function closeDetail(){
  detailUid=null;
  $('detail').classList.remove('show');
}

function canUseSkillNow(u){
  if(!u||u.side!=='ally'||!u.alive||u.isMemosprite) return false;
  if(u.ch && u.ch.id!=='liuying' && u.ch.id!=='jingliu' && B.canUseSkillNew) return B.canUseSkillNew(u);
  if(u.marks&&u.marks.freeSkill) return true;
  if(u.ch&&u.ch.id==='liuying'&&u.marks&&u.marks.combust&&u.eid>=1) return true;
  return S.sp>=1;
}
function canUseUltNow(u){
  if(!u||u.side!=='ally'||!u.alive||u.isMemosprite) return false;
  const id=u.ch&&u.ch.id;
  if(id==='aha') return (u.marks.yuanli||0)>=8;
  if(id==='cyrene') return (u.marks.zhuiyi||0)>=24 || ((u.marks.zhuiyi||0)>=12&&u.marks.lianyi);
  if(id==='sw999') return !u.marks.invincible && (u.marks.hideScore||0)>=60;
  if(id==='blade' && u.marks.noEnergyUlt) return false;
  if(u.energy<u.maxEnergy-1e-6) return false;
  if(u.ch&&u.ch.id==='liuying'&&u.marks&&u.marks.combust) return false;
  return true;
}

function renderSkills(){
  const u=S.current;
  const myTurn=!!(u&&u.side==='ally'&&u.alive&&!auto&&choiceResolver&&gen===activeGen&&S.phase==='battle');
  const meta=u&&u.side==='ally'?B.skillMeta(u):[];
  const basicM=meta.find(m=>m.type==='basic');
  const skillM=meta.find(m=>m.type==='skill');
  const ultM=meta.find(m=>m.type==='ult');
  const basicOk=myTurn&&u.side==='ally';
  const skillOk=myTurn&&canUseSkillNow(u);
  const inserting=!!(choiceUi&&choiceUi.insert);
  const ultOk=myTurn&&canUseUltNow(u)&&!inserting;
  $('btnBasic').disabled=!basicOk;
  $('btnSkill').disabled=!skillOk;
  $('btnUlt').disabled=!ultOk;
  $('btnUlt').classList.toggle('ready',!!ultOk);
  $('basicName').textContent=basicM?basicM.name:'—';
  $('skillName').textContent=skillM?skillM.name:'—';
  $('ultName').textContent=ultM?ultM.name:'—';
  const actorName=u?(u.side==='enemy'?u.name+'　行动中':(u.side==='countdown'?'完全燃烧倒计时':u.name+'　的回合')):'';
  $('actorName').textContent=actorName;
  // hint
  const hint=$('hint');
  if(choiceUi&&choiceUi.insert&&choiceUi.side==='enemy'){ hint.innerHTML='插入终结技：选择目标 <button type="button" id="hintCancel">取消</button>'; hint.classList.add('show'); bindHintCancel(); }
  else if(choiceUi&&choiceUi.side==='enemy'){ hint.innerHTML='选择攻击目标 <button type="button" id="hintCancel">取消</button>'; hint.classList.add('show'); bindHintCancel(); }
  else if(choiceUi&&choiceUi.side==='ally'){ hint.innerHTML='选择我方目标 <button type="button" id="hintCancel">取消</button>'; hint.classList.add('show'); bindHintCancel(); }
  else { hint.textContent=''; hint.classList.remove('show'); }
}

function bindHintCancel(){ const b=$('hintCancel'); if(b) b.onclick=function(e){ e.stopPropagation(); choiceUi=null; renderAll(); }; }

function renderAll(){
  if(!S) return;
  renderHeader(); renderTurnbar(); renderEnemies(); renderParty(); renderSkills(); refreshDetail();
}

/* ===== 回合流程 ===== */
function waitChoice(u){
  return new Promise(function(res){ choiceResolver=res; choiceUi=null; choiceActor=u; renderAll(); });
}
function tryInsertUlt(c){
  if(!c||!c.alive||!canUseUltNow(c)||!S||S.phase!=='battle') return;
  const map=Object.assign({},TARGET[c.ch.id]||{},(B.targetMapNew||{})[c.ch.id]||{});
  const side=map.ult;
  if(side==='enemy'){
    const list=B.enemyTargets();
    if(!list.length) return;
    if(list.length===1){ doInsertUlt(c,list[0].uid); return; }
    choiceUi={type:'ult',side:'enemy',insert:true,insertActor:c.uid};
    renderAll();
    return;
  }
  let allyUid=c.uid;
  if(side==='ally'){
    const list=B.allyTargets();
    if(list.length) allyUid=list.reduce(function(b,a){ return (a.atk>b.atk?a:b); }).uid;
  }
  doInsertUlt(c,null,allyUid);
}
function doInsertUlt(c,targetUid,allyUid){
  if(!c||!S) return;
  const r=B.act(c,'ult',targetUid,allyUid||c.uid,{insert:true});
  choiceUi=null;
  if(r&&r.ok){
    if(handleEnd()) return;
    renderAll();
    toast(c.name+' 插入终结技');
  } else {
    renderAll();
    toast(r&&r.reason||'无法释放终结技');
  }
}

function requestAction(type){
  if(choiceUi&&choiceUi.insert) choiceUi=null;
  const u=S.current;
  if(!u||u.side!=='ally'||!u.alive||!choiceResolver||S.phase!=='battle') return;
  if(type==='skill'&&!canUseSkillNow(u)){ toast('战技点不足'); return; }
  if(type==='ult'&&!canUseUltNow(u)){ toast('终结技尚未就绪'); return; }
  const map=Object.assign({},TARGET[u.ch.id]||{},(B.targetMapNew||{})[u.ch.id]||{});
  const side=map[type];
  if(!side||side==='self'){ submitChoice(u,type,null,u.uid); return; }
  if(choiceUi&&choiceUi.type===type&&choiceUi.side===side){ choiceUi=null; renderAll(); return; }
  choiceUi={type,side};
  renderAll();
  const list=side==='enemy'?B.enemyTargets():B.allyTargets();
  if(list.length===1){
    submitChoice(u,type,side==='enemy'?list[0].uid:null,side==='ally'?list[0].uid:u.uid);
  }
}
function submitChoice(u,type,targetUid,allyUid){
  if(!choiceResolver) return;
  const res=choiceResolver; choiceResolver=null; choiceUi=null; choiceActor=null;
  res({type,targetUid:targetUid||null,allyUid:allyUid||u.uid});
}

function handleEnd(){
  if(!S) return false;
  if(S.phase==='win'||S.phase==='lose'){
    gen++;
    choiceResolver=null; choiceUi=null; renderAll();
    showResult(S.phase==='win');
    return true;
  }
  return false;
}

async function battleLoop(myGen){
  while(gen===myGen && S.phase==='battle'){
    if(handleEnd()) return;
    const u=B.nextTurn();
    if(!u) break;
    renderAll();
    await wait(200);
    if(gen!==myGen) return;
    if(u.side==='countdown'){
      const owner=S.units.find(x=>x.uid===u.owner&&x.alive);
      if(owner) B.exitCombust(owner);
      u.alive=false;
      renderAll();
      await wait(320);
      if(handleEnd()) return;
      continue;
    }
    const st=B.onUnitTurnStart(u);
    if(handleEnd()) return;
    if(st&&st.skip){
      renderAll();
      await wait(320);
      if(B.checkEnd()!=='battle'){}
      if(u.alive) B.turnEnd(u);
      renderAll();
      if(handleEnd()) return;
      continue;
    }
    if(u.side==='enemy'){
      await wait(380);
      if(gen!==myGen) return;
      B.enemyAct(u);
      renderAll();
      await wait(460);
      if(handleEnd()) return;
      if(u.alive) B.turnEnd(u);
      renderAll();
      continue;
    }
    // 我方回合
    if(auto){
      await wait(300);
      const a=B.autoAction(u);
      if(a){ const r=B.act(u,a.type,a.target,a.ally); if(!r||!r.ok){ const e=B.enemyTargets()[0]; B.act(u,'basic',e?e.uid:null,u.uid); } }
      else { B.checkEnd(); }
      if(handleEnd()) return;
      renderAll(); await wait(340);
    } else {
      let guard=0;
      while(gen===myGen && S.phase==='battle' && u.alive && guard<8){
        guard++;
        const c=await waitChoice(u);
        if(gen!==myGen) return;
        const r=B.act(u,c.type,c.targetUid,c.allyUid);
        if(r&&r.ok){ renderAll(); await wait(380); break; }
        toast(r&&r.reason||'无法行动');
        renderAll();
      }
    }
    if(handleEnd()) return;
    // 额外回合
    let extraGuard=0;
    while(u.extra>0 && gen===myGen && S.phase==='battle' && u.alive && extraGuard<6){
      extraGuard++;
      u.extra--;
      toast(u.name+' 获得额外回合');
      renderAll(); await wait(260);
      if(auto){
        const a=B.autoAction(u);
        if(a){ const r=B.act(u,a.type,a.target,a.ally); if(!r||!r.ok){ const e=B.enemyTargets()[0]; B.act(u,'basic',e?e.uid:null,u.uid); } }
        else { B.checkEnd(); }
        if(handleEnd()) return;
        renderAll(); await wait(340);
      } else {
        let g2=0;
        while(gen===myGen && S.phase==='battle' && u.alive && g2<8){
          g2++;
          const c=await waitChoice(u);
          if(gen!==myGen) return;
          const r=B.act(u,c.type,c.targetUid,c.allyUid);
          if(r&&r.ok){ renderAll(); await wait(340); break; }
          toast(r&&r.reason||'无法行动');
          renderAll();
        }
      }
      if(handleEnd()) return;
    }
    if(u.alive) B.turnEnd(u);
    renderAll();
  }
}

/* ===== 结算 ===== */
function showResult(win){
  const per={};
  S.log.forEach(function(l){
    if((l.t==='hit'||l.t==='break'||l.t==='super')&&l.src) per[l.src]=(per[l.src]||0)+(l.dmg||0);
  });
  const rows=S.allies.map(function(a){
    return '<div class="rrow"><span>'+a.name+'</span><b>'+(per[a.name]||0).toLocaleString('en-US')+'</b></div>';
  }).join('');
  const surv=S.allies.filter(a=>a.alive).length;
  const v=$('veil');
  v.classList.add('show','result');
  $('veilText').textContent=win?'战斗胜利':'全 灭';
  $('veilStats').innerHTML=
    '<div class="rbig">'+Math.round(S.totalDamage).toLocaleString('en-US')+'<small>总伤害</small></div>'+
    '<div class="rmeta">行动 '+S.turnCount+' 次　·　存活 '+surv+' / '+S.allies.length+'　·　波次 '+S.wave+' / '+S.waves+'</div>'+
    '<div class="rrows">'+rows+'</div>';
}
function hideResult(){
  const v=$('veil');
  v.classList.remove('show','result');
}

function startBattle(){
  if(choiceResolver){ const r=choiceResolver; choiceResolver=null; r(null); }
  gen++;
  activeGen=gen;
  choiceUi=null; choiceActor=null;
  paused=false;
  hideResult();
  S=B.start(team.map(function(c){ return JSON.parse(JSON.stringify(c)); }),1);
  G.engine.setS(S);
  S.auto=false; S.paused=false; S.speed=1;
  $('setup').classList.remove('show');
  $('battle').classList.add('show');
  renderAll();
  battleLoop(gen);
}
function backToSetup(){
  gen++;
  if(choiceResolver){ const r=choiceResolver; choiceResolver=null; r(null); }
  hideResult();
  S=null;
  $('battle').classList.remove('show');
  $('setup').classList.add('show');
  renderSetup();
}

/* ===== 交互绑定 ===== */
$('btnBasic').onclick=function(){ requestAction('basic'); };
$('btnSkill').onclick=function(){ requestAction('skill'); };
$('btnUlt').onclick=function(){ requestAction('ult'); };
$('stage').addEventListener('click',function(e){
  if(choiceUi && (e.target===stage || e.target.id==='fx' || e.target.classList.contains('sky'))){ choiceUi=null; renderAll(); }
});

$('btnSpeed').onclick=function(){ speed=speed===1?2:1; if(S) S.speed=speed; renderAll(); toast(speed===2?'加速 ×2':'正常速度'); };
$('btnAuto').onclick=function(){
  auto=!auto;
  if(S) S.auto=auto;
  renderAll(); toast(auto?'自动战斗 开':'自动战斗 关');
};
$('btnPause').onclick=function(){
  paused=!paused;
  $('veil').classList.toggle('show',paused && !(S&&(S.phase==='win'||S.phase==='lose')));
  renderAll();
};
$('veilBtn').onclick=function(){
  paused=false;
  if(S&&(S.phase==='win'||S.phase==='lose')) startBattle();
  else { hideResult(); renderAll(); }
};
$('veilBack').onclick=function(){ paused=false; backToSetup(); };

$('btnStart').onclick=function(){ startBattle(); };
$('btnReset').onclick=function(){ team=E.defaultTeam(); saveTeam(); renderSetup(); toast('已重置为默认配队'); };


document.addEventListener('keydown',function(e){
  if(e.repeat) return;
  const k=e.key.toLowerCase();
  if(k==='q') requestAction('basic');
  else if(k==='e') requestAction('skill');
  else if(k==='r') requestAction('ult');
  else if(k==='escape'){ if(choiceUi){ choiceUi=null; renderAll(); } else closeDetail(); }
});

$('detailClose').onclick=closeDetail;
$('detail').onclick=function(e){ if(e.target===$('detail')) closeDetail(); };

/* 启动 */
renderSetup();
})();
