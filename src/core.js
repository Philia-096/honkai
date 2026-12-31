(function(){
'use strict';
const G=window.GAME=window.GAME||{};
const D=G.DATA;
const E=G.engine={};

const LV80_BREAK_BASE=3767;   // 80级击破基础伤害
const DEF_LV=80;
const RELIC={ // +15 五星主词条
  flat:{hp:705,atk:352,def:352},
  body:{cr:.324,cd:.648,hpPct:.432,atkPct:.432,defPct:.54,heal:.3456},
  feet:{spd:25,hpPct:.432,atkPct:.432,defPct:.54},
  sphere:{elem:.3888,hpPct:.432,atkPct:.432,defPct:.54},
  rope:{be:.648,err:.1944,atkPct:.432,hpPct:.432,defPct:.54}
};
const ELEM_NAME={fire:'火',ice:'冰',lightning:'雷',wind:'风',physical:'物理',quantum:'量子',imaginary:'虚数'};
function keyOfStat(k){return k;}

/* 遗器副词条池（+15 五星档位 1~6 阶） */
const SUB_POOL=['hp','atk','def','hpPct','atkPct','defPct','spd','cr','cd','be','effRes','effHit'];
const SUB_LABEL={hp:'生命',atk:'攻击',def:'防御',hpPct:'生命%',atkPct:'攻击%',defPct:'防御%',spd:'速度',cr:'暴击率',cd:'暴击伤害',be:'击破特攻',effRes:'效果抵抗',effHit:'效果命中'};
const SUB_VAL={
  hp:[33,38,42,46,50,55], atk:[17,19,21,23,25,28], def:[17,19,21,23,25,28],
  hpPct:[3.45,3.88,4.32,4.75,5.18,5.61], atkPct:[3.45,3.88,4.32,4.75,5.18,5.61], defPct:[3.45,3.88,4.32,4.75,5.18,5.61],
  spd:[2.3,2.6,2.9,3.2,3.5,3.8], cr:[2.3,2.6,2.9,3.2,3.5,3.8], cd:[4.6,5.2,5.8,6.4,7.0,7.7],
  be:[4.6,5.2,5.8,6.4,7.0,7.7], effRes:[3.45,3.88,4.32,4.75,5.18,5.61], effHit:[3.45,3.88,4.32,4.75,5.18,5.61]
};
function subValue(k,lv){ const a=SUB_VAL[k]||SUB_VAL.hp; return a[Math.max(0,Math.min(a.length-1,(lv|0)-1))]; }
E.SUB_POOL=SUB_POOL; E.SUB_LABEL=SUB_LABEL; E.SUB_VAL=SUB_VAL; E.subValue=subValue;
function subPct(k){ return k!=='hp'&&k!=='atk'&&k!=='def'&&k!=='spd'; }
E.subPct=subPct;

function defaultSubs(main){
  const out={};
  ['body','feet','sphere','rope'].forEach(slot=>{
    const list=SUB_POOL.filter(k=>k!==main[slot]).slice(0,4).map(k=>({k,lv:2}));
    out[slot]=list;
  });
  return out;
}
E.defaultSubs=defaultSubs;

function normalizeCfg(cfg){
  if(!cfg) return cfg;
  if(!cfg.main) cfg.main=defaultMain(cfg.charId);
  if(!cfg.relicSubs) cfg.relicSubs=defaultSubs(cfg.main);
  ['body','feet','sphere','rope'].forEach(slot=>{
    if(!Array.isArray(cfg.relicSubs[slot])||cfg.relicSubs[slot].length<4){
      cfg.relicSubs[slot]=defaultSubs(cfg.main)[slot];
    }
  });
  if(!cfg.lcSup) cfg.lcSup=1;
  return cfg;
}
E.normalizeCfg=normalizeCfg;

/* 默认遗器主词条（按角色定位） */
function defaultMain(cid){
  switch(cid){
    case 'liuying': return {body:'atkPct',feet:'spd',sphere:'elem',rope:'be'};
    case 'jingliu': return {body:'cd',feet:'spd',sphere:'elem',rope:'atkPct'};
    case 'sparkle': return {body:'cd',feet:'spd',sphere:'hpPct',rope:'err'};
    case 'luocha': return {body:'heal',feet:'spd',sphere:'atkPct',rope:'err'};
    case 'bronya': return {body:'cd',feet:'spd',sphere:'elem',rope:'err'};
    case 'tingyun': return {body:'atkPct',feet:'spd',sphere:'elem',rope:'err'};
    case 'natasha': return {body:'heal',feet:'spd',sphere:'hpPct',rope:'err'};
    case 'march7': return {body:'defPct',feet:'spd',sphere:'defPct',rope:'err'};
  }
  return {body:'atkPct',feet:'spd',sphere:'elem',rope:'err'};
}
E.defaultMain=defaultMain;

/* 默认配队（4人） */
E.defaultTeam=function(){
  return [
    {charId:'liuying',lc:'比阳光更明亮的',relicA:'ironcav',relicB:'ironcav',eidolon:0,skillLv:{basic:6,skill:10,ult:10,talent:10},main:defaultMain('liuying')},
    {charId:'sparkle',lc:'游戏尘寰',relicA:'messenger',relicB:'messenger',eidolon:0,skillLv:{basic:6,skill:10,ult:10,talent:10},main:defaultMain('sparkle')},
    {charId:'luocha',lc:'时节不居',relicA:'passer',relicB:'passer',eidolon:0,skillLv:{basic:6,skill:10,ult:10,talent:10},main:defaultMain('luocha')},
    {charId:'march7',lc:'制胜的瞬间',relicA:'knight',relicB:'knight',eidolon:0,skillLv:{basic:6,skill:10,ult:10,talent:10},main:defaultMain('march7')}
  ];
};

let _uid=0;
function newId(){ return ++_uid; }

function lcByName(name){ return D.LCS.find(x=>x.name===name)||null; }

/* 创建我方单位（把配装算成最终面板） */
function mkAlly(cfg, slot){
  cfg=normalizeCfg(cfg);
  const ch=D.CHARS[cfg.charId];
  const lc=lcByName(cfg.lc);
  const main=Object.assign({},defaultMain(cfg.charId),cfg.main||{});
  const u={
    uid:'a'+slot, side:'ally', slot, cfg, ch, lc,
    name:ch.name, element:ch.element, img:ch.img, lvl:80,
    maxHp:0,hp:0,maxEnergy:ch.stats.energy,energy:0,
    critRate:0.05,critDmg:0.5,spd:0,
    dmgBonus:{}, dmgAll:0, resPen:0, defShred:0, defIgnore:0,
    breakEffect:0, energyRegen:1.0, healBonus:0, shieldBonus:0, effRes:0, effHit:0,
    buffs:[], av:0, alive:true, shield:0, shieldTurns:0,
    extra:0,// 额外回合队列计数
    marks:{}, // 角色专属标记
    ultUsedTurn:-1
  };
  // 副词条汇总
  let subFlatHp=0,subFlatAtk=0,subFlatDef=0;
  let hpPct=0,atkPct=0,defPct=0,spdFlat=0,cr=0,cd=0,be=0,err=0,heal=0,elem=0;
  let effResSub=0,effHitSub=0;
  ['body','feet','sphere','rope'].forEach(slot=>{
    const list=cfg.relicSubs[slot]||[];
    list.forEach(x=>{
      if(!x||!SUB_VAL[x.k]) return;
      const v=subValue(x.k,x.lv);
      const f=subPct(x.k)?v/100:v;
      switch(x.k){
        case 'hp':subFlatHp+=v;break; case 'atk':subFlatAtk+=v;break; case 'def':subFlatDef+=v;break;
        case 'hpPct':hpPct+=f;break; case 'atkPct':atkPct+=f;break; case 'defPct':defPct+=f;break;
        case 'spd':spdFlat+=v;break; case 'cr':cr+=f;break; case 'cd':cd+=f;break;
        case 'be':be+=f;break; case 'effRes':effResSub+=f;break; case 'effHit':effHitSub+=f;break;
      }
    });
  });
  u.effRes+=effResSub; u.effHit=(u.effHit||0)+effHitSub;
  // 基础
  const baseHp=ch.stats.hp+(lc?lc.hp:0)+RELIC.flat.hp+subFlatHp;
  const baseAtk=ch.stats.atk+(lc?lc.atk:0)+RELIC.flat.atk+subFlatAtk;
  const baseDef=ch.stats.def+(lc?lc.def:0)+RELIC.flat.def+subFlatDef;
  const baseSpd=ch.stats.spd;
  const addMain=(m)=>{
    if(m==='hpPct')hpPct+=.432;else if(m==='atkPct')atkPct+=.432;else if(m==='defPct')defPct+=.54;
    else if(m==='spd')spdFlat+=25;else if(m==='cr')cr+=.324;else if(m==='cd')cd+=.648;
    else if(m==='heal')heal+=.3456;else if(m==='elem')elem+=.3888;else if(m==='be')be+=.648;
    else if(m==='err')err+=.1944;
  };
  addMain(main.body);addMain(main.feet);addMain(main.sphere);addMain(main.rope);
  // 遗器套装 2/4
  u.lcFx={};
  const setA=cfg.relicA, setB=cfg.relicB;
  const sets={};
  if(setA)sets[setA]=(sets[setA]||0)+2;
  if(setB)sets[setB]=(sets[setB]||0)+2;
  const other={};
  function setFx(id){
    const cnt=sets[id]||0;
    if(cnt>=2){
      switch(id){
        case 'passer': heal+=.10;break;
        case 'knight': defPct+=.15;break;
        case 'hunter': elem+=.10;/*冰伤*/ u.dmgBonus.ice=(u.dmgBonus.ice||0)+.10;break;
        case 'prisoner': atkPct+=.12;break;
        case 'eagle': u.dmgBonus.wind=(u.dmgBonus.wind||0)+.10;break;
        case 'thief': be+=.16;break;
        case 'band': u.dmgBonus.lightning=(u.dmgBonus.lightning||0)+.10;break;
        case 'genius': u.dmgBonus.quantum=(u.dmgBonus.quantum||0)+.10;break;
        case 'ironcav': be+=.16;break;
        case 'musketeer': atkPct+=.12;break;
        case 'messenger': u.spdPctBase=(u.spdPctBase||0)+.06;break;
        default: break;
      }
    }
    if(cnt>=4){ u.set4=u.set4||{}; u.set4[id]=true; if(id==='musketeer') u.spdPctBase=(u.spdPctBase||0)+.06; if(cnt>=4&&['passer','knight','hunter','prisoner','eagle','thief','band','genius','ironcav','musketeer','messenger'].indexOf(id)<0) relicStatic(id,4); }
  }
  function relicStatic(id,cnt){
    const RN=(window.__RELICS_NEW)||{};
    const r=RN[id]; if(!r) return;
    const tiers=[[2,'two'],[4,'four']];
    const applyObj=(o,isCond)=>{
      if(!o||typeof o!=='object') return;
      for(const k in o){
        if(['desc','hook','note','threshold','cond','stacks','duration','stack','buff','removeHook'].indexOf(k)>=0) continue;
        const raw=o[k]; if(raw==null) continue;
        const pickVal=(x)=>{
          if(typeof x==='number') return x/100;
          if(x&&typeof x==='object'){
            if('lo' in x) return (cnt>=4?x.hi:x.lo)/100;
            if('cap' in x){ const b=(k==='cr'||k==='cd'||k==='spdPct')?0:0; return x.cap/100; }
            return 0;
          }
          return 0;
        };
        if(k==='dmgBonus'&&typeof raw==='object'){
          for(const el in raw){ const v=pickVal(raw[el]); u.dmgBonus[el]=(u.dmgBonus[el]||0)+v; if(el==='basic'||el==='skill'||el==='ult'||el==='dot') u.lcFx['dmg'+el.charAt(0).toUpperCase()+el.slice(1)]=(u.lcFx['dmg'+el.charAt(0).toUpperCase()+el.slice(1)]||0)+v; }
          continue;
        }
        const v=pickVal(raw); if(!v) continue;
        switch(k){
          case 'hpPct':hpPct+=v;break; case 'atkPct':atkPct+=v;break; case 'defPct':defPct+=v;break;
          case 'spd':spdFlat+=v;break; case 'spdPct':u.spdPctBase=(u.spdPctBase||0)+v;break;
          case 'cr':cr+=v;break; case 'cd':cd+=v;break; case 'be':be+=v;break; case 'err':err+=v;break;
          case 'healBonus':case 'heal':heal+=v;break;
          case 'effRes':u.effRes+=v;break; case 'effHit':u.effHit=(u.effHit||0)+v;break;
          case 'shieldBonus':u.shieldBonus+=v;break;
          case 'dmgAll':u.lcFx.dmgAll=(u.lcFx.dmgAll||0)+v;break;
          case 'dmgBasic':u.lcFx.dmgBasic=(u.lcFx.dmgBasic||0)+v;break;
          case 'dmgSkill':u.lcFx.dmgSkill=(u.lcFx.dmgSkill||0)+v;break;
          case 'dmgUlt':u.lcFx.dmgUlt=(u.lcFx.dmgUlt||0)+v;break;
          case 'dotDmg':u.lcFx.dotDmg=(u.lcFx.dotDmg||0)+v;break;
          case 'defIgnore':u.lcFx.defIgnore=(u.lcFx.defIgnore||0)+v;break;
          case 'resPen':u.lcFx.resPen=(u.lcFx.resPen||0)+v;break;
          case 'defShred':u.lcFx.defShredStatic=(u.lcFx.defShredStatic||0)+v;break;
          case 'dmgTaken':u.lcFx.dmgTakenAll=(u.lcFx.dmgTakenAll||0)+v;break;
        }
      }
    };
    tiers.forEach(([need,key])=>{
      if(cnt<need) return;
      if(need===4&&cnt<4) return;
      const o=r[key]; if(!o) return;
      if(need===4 && o.hook){
        const clean={};
        for(const kk in o){ if(kk==='spdPct'&&o.spdPct<0) clean.spdPct=o.spdPct; }
        applyObj(clean,false);
      } else applyObj(o,false);
      if(o.cond) (Array.isArray(o.cond)?o.cond:[o.cond]).forEach(c=>{ if(c&&c.stat) applyObj(c.stat,true); });
    });
  }
  u.sets=sets; u.relicHooks=[];
  // 光锥叠影上限微调（部分新光锥叠影影响初始速度%）
  u.maxEnergy=ch.stats.energy;
  Object.keys(sets).forEach(setFx);
  // 2件效果对纯2件/4件套都生效（cnt>=2 时传 tier=2）
  Object.keys(sets).forEach(id=>{ if(sets[id]>=2&&['passer','knight','hunter','prisoner','eagle','thief','band','genius','ironcav','musketeer','messenger'].indexOf(id)<0) relicStatic(id,2); });
  // 行迹（10个节点全点）
  ch.minor.forEach(m=>{
    const v=m.v/100;
    switch(m.k){
      case 'hpPct': hpPct+=v;break; case 'atkPct': atkPct+=v;break; case 'defPct': defPct+=v;break;
      case 'spdFlat': spdFlat+=m.v;break; case 'cdPct': cd+=v;break; case 'be': be+=v;break;
      case 'cr': cr+=v;break; case 'cd': cd+=v;break; case 'critRate': cr+=v;break; case 'critDmg': cd+=v;break;
      case 'effHit': u.effHit=(u.effHit||0)+v;break;
      case 'effRes': u.effRes+=v;break;
      case 'fireDmg': u.dmgBonus.fire=(u.dmgBonus.fire||0)+v;break;
      case 'iceDmg': u.dmgBonus.ice=(u.dmgBonus.ice||0)+v;break;
      case 'lightningDmg': u.dmgBonus.lightning=(u.dmgBonus.lightning||0)+v;break;
      case 'windDmg': u.dmgBonus.wind=(u.dmgBonus.wind||0)+v;break;
      case 'physicalDmg': u.dmgBonus.physical=(u.dmgBonus.physical||0)+v;break;
      case 'quantumDmg': u.dmgBonus.quantum=(u.dmgBonus.quantum||0)+v;break;
      case 'imaginaryDmg': u.dmgBonus.imaginary=(u.dmgBonus.imaginary||0)+v;break;
    }
  });
  // 位面球元素增伤并入对应属性增伤
  if(elem) u.dmgBonus[ch.element]=(u.dmgBonus[ch.element]||0)+elem;
  // 行迹/天赋的常驻命途属性：流萤效果抵抗等由 minor 统一处理
  // 星魂等级加成
  const eid=Math.min(6,Math.max(0,cfg.eidolon|0));
  // 星魂等级：E3 普攻+1 战技+2；E5 终结技+2 天赋+2
  const lv={
    basic:Math.min(10,(cfg.skillLv.basic|0)+(eid>=3?1:0)),
    skill:Math.min(15,(cfg.skillLv.skill|0)+(eid>=3?2:0)),
    ult:Math.min(15,(cfg.skillLv.ult|0)+(eid>=5?2:0)),
    talent:Math.min(15,(cfg.skillLv.talent|0)+(eid>=5?2:0))
  };
  u.lv=lv; u.eid=eid;
  u.lcFx=u.lcFx||{};
  // 光锥基础属性（叠影1=第1档）
  applyLcStatic(u,lc);
  u.atkPctBase=atkPct;u.hpPctBase=hpPct;u.defPctBase=defPct;
  u.crBase=cr;u.cdBase=cd;u.beBase=be;u.errBase=err;u.healBase=heal;
  u.spdFlatBase=spdFlat;u.spd=baseSpd;u.baseSpd=baseSpd;
  u.baseHpAll=baseHp;u.baseAtkAll=baseAtk;u.baseDefAll=baseDef;
  recalc(u);
  u.hp=u.maxHp;
  u.energy=ch.stats.energy>=240?ch.stats.energy*0.5:ch.stats.energy*0.5; // 开局半能量
  u.av=10000/u.spd;
  return u;
}

/* 从光锥描述里解析 5 档叠影数值 */
const _lcTierCache={};
function lcTiers(lc){
  if(_lcTierCache[lc.name]) return _lcTierCache[lc.name];
  const out=[];
  const re=/(\d+(?:\.\d+)?)(%?)((?:\/\d+(?:\.\d+)?%?)+)/g;
  let m;
  while((m=re.exec(lc.effect||''))){
    const nums=(m[1]+m[3]).split('/').map(parseFloat);
    out.push({v:nums, pct:m[2]==='%'});
  }
  _lcTierCache[lc.name]=out;
  return out;
}
E.lcTiers=lcTiers;
function lcTier(lc, idx, sup){
  const g=lcTiers(lc)[idx];
  if(!g) return null;
  const raw=g.v[Math.min(g.v.length-1,Math.max(0,(sup|0)-1))];
  return g.pct? raw/100 : raw;
}
E.lcTier=lcTier;

function applyLcStatic(u,lc){
  if(!lc)return;
  const f=u.lcFx;
  const sup=u.cfg.lcSup||1;
  const T=(i,fallback)=>{ const v=lcTier(lc,i,sup); return v==null?fallback:v; };
  switch(lc.name){
    case '一场术后对话': f.err=T(0,.08);f.ultHeal=T(1,.12);break;
    case '但战斗还未结束': f.err=T(0,.10);f.spAfterUlt=true;f.nextDmg=T(1,.30);break;
    case '制胜的瞬间': f.defPct=T(0,.24);f.effHit=T(1,.24);f.taunt=true;break;
    case '同一种心情': f.heal=T(0,.10);f.skillTeamEnergy=T(1,2.0);break;
    case '宇宙市场趋势': f.defPct=T(0,.16);f.burnOnHit=T(1,.40);break;
    case '我们是地火': f.startDmgRed=T(0,.08);f.startHealLost=T(1,.30);break;
    case '无可取代的东西': f.atkPct=T(0,.24);f.killHeal=T(1,.08);f.killDmg=T(2,.24);break;
    case '时节不居': f.hpPct=T(0,.18);f.heal=T(1,.12);f.recordHeal=T(2,.36);break;
    case '暖夜不会漫长': f.hpPct=T(0,.16);f.afterAtkTeamHealPct=T(1,.02);break;
    case '朗道的选择': f.taunt=true;f.dmgTakenRed=T(0,.16);break;
    case '此身为剑': f.cd=T(0,.20);f.perStack=T(1,.14);f.defIgnoreMax=T(2,.12);f.moonEclipse=true;break;
    case '比阳光更明亮的': f.cr=T(0,.18);f.dragon=true;f.dragonAtk=T(1,.18);f.dragonErr=T(2,.06);break;
    case '游戏尘寰': f.cd=T(0,.32);f.fakeMask=true;f.teamCr=T(1,.10);f.teamCd=T(2,.28);break;
    case '秘密誓心': f.dmgAll=T(0,.20);f.secretHeart=true;f.secretHeart2=T(1,.20);break;
    case '舞！舞！舞！': f.ultTeamAdvance=T(0,.16);break;
    case '记一位星神的陨落': f.atkStack=T(0,.08);f.breakDmg=T(1,.12);break;
    case '记忆中的模样': f.be=T(0,.28);f.atkEnergy=T(1,4);break;
    case '轮契': f.atkEnergy=T(0,4);break;
    case '过往未来': f.nextDmg=T(0,.16);break;
    case '鼹鼠党欢迎你': f.naughty=true;f.moleAtk=T(0,.12);break;
  }
  // 新光锥（design/lc_parsed.js，fx 已是5档数组）
  const LCP=window.__LC_PARSED||window.__LC_NEW||{};
  const N=LCP[lc.name];
  if(N){
    const nf=N.fx||{};
    for(const k in nf){
      const arr=nf[k];
      let v=0;
      if(Array.isArray(arr)) v=arr[Math.min(arr.length-1,Math.max(0,(sup|0)-1))]||0;
      else v=T(arr,0);
      if(!v) continue;
      switch(k){
        case 'spdPct': u.lcSpdPctBase=(u.lcSpdPctBase||0)+v; u.spdPctBase=(u.spdPctBase||0)+v; break;
        case 'spdFlat': u.spdFlatBase=(u.spdFlatBase||0)+v; break;
        case 'cr': f.cr=(f.cr||0)+v; break;
        case 'cd': f.cd=(f.cd||0)+v; break;
        case 'atkPct': f.atkPct=(f.atkPct||0)+v; break;
        case 'hpPct': f.hpPct=(f.hpPct||0)+v; break;
        case 'defPct': f.defPct=(f.defPct||0)+v; break;
        case 'be': f.be=(f.be||0)+v; break;
        case 'err': f.err=(f.err||0)+v; break;
        case 'heal': f.heal=(f.heal||0)+v; break;
        case 'dmgAll': f.dmgAll=(f.dmgAll||0)+v; break;
        case 'effHit': u.effHit=(u.effHit||0)+v; break;
        case 'effRes': u.effRes+=v; break;
        case 'shieldBonus': u.shieldBonus+=v; break;
        case 'defIgnore': f.defIgnore=(f.defIgnore||0)+v; break;
        case 'resPen': f.resPen=(f.resPen||0)+v; break;
        case 'joyPct': u.joyPct=(u.joyPct||0)+v; break;
        case 'spMaxAdd': u.spMaxAdd=(u.spMaxAdd||0)+v; break;
        default: f[k]=(f[k]||0)+v; break;
      }
    }
  }
}

/* 重算面板（含buff） */
function recalc(u){
  if(u.baseHpAll==null) return;
  let hpPct=u.hpPctBase||0,atkPct=u.atkPctBase||0,defPct=u.defPctBase||0;
  let spdPct=u.spdPctBase||0,spdFlat=u.spdFlatBase||0;
  let cr=u.crBase||0,cd=u.cdBase||0,be=u.beBase||0,err=u.errBase||0,heal=u.healBase||0;
  let resPen=0,defShred=0,defIgnore=0,dmgAll=0;
  let dmgBonus=Object.assign({},u.dmgBonus||{});
  if(u.lc){
    const f=u.lcFx||{};
    if(f.err)err+=f.err;
    if(f.hpPct)hpPct+=f.hpPct;
    if(f.atkPct)atkPct+=f.atkPct;
    if(f.defPct)defPct+=f.defPct;
    if(f.cr)cr+=f.cr;
    if(f.cd)cd+=f.cd;
    if(f.be)be+=f.be;
    if(f.heal)heal+=f.heal;
    if(f.dmgAll)dmgAll+=f.dmgAll;
    if(f.resPen)resPen+=f.resPen;
    if(f.defIgnore)defIgnore+=f.defIgnore;
  }
  (u.buffs||[]).forEach(b=>{
    const m=b.mods||{};
    if(m.hpPct)hpPct+=m.hpPct; if(m.atkPct)atkPct+=m.atkPct; if(m.defPct)defPct+=m.defPct;
    if(m.spdPct)spdPct+=m.spdPct; if(m.spdFlat)spdFlat+=m.spdFlat;
    if(m.cr)cr+=m.cr; if(m.cd)cd+=m.cd; if(m.be)be+=m.be; if(m.err)err+=m.err;
    if(m.heal)heal+=m.heal; if(m.resPen)resPen+=m.resPen; if(m.defShred)defShred+=m.defShred;
    if(m.defIgnore)defIgnore+=m.defIgnore; if(m.dmgAll)dmgAll+=m.dmgAll;
    if(m.dmg){ for(const k in m.dmg) dmgBonus[k]=(dmgBonus[k]||0)+m.dmg[k]; }
  });
  // 特殊：此身为剑 月蚀
  if(u.lcFx&&u.lcFx.moonEclipse){ u.markEclipse=u.markEclipse||0; }
  u.maxHp=Math.round(u.baseHpAll*(1+hpPct));
  u.atk=Math.round(u.baseAtkAll*(1+atkPct));
  u.def=Math.round(u.baseDefAll*(1+defPct));
  u.spd=Math.max(1,Math.round((u.baseSpd*(1+spdPct)+spdFlat)*10)/10);
  u.critRate=Math.min(1,cr);
  u.critDmg=cd;
  u.dmgAll=dmgAll;
  u.dmgBonusNow=dmgBonus;
  u.resPen=resPen;
  u.defShred=defShred;
  u.defIgnore=defIgnore;
  u.breakEffect=be;
  u.energyRegen=1+err;
  u.healBonus=heal;
  if(u.hp>u.maxHp)u.hp=u.maxHp;
}
E.recalc=recalc;

/* 添加buff */
function addBuff(u,b){
  b.turns=b.turns||1;
  b.mods=b.mods||{};
  if(b.id){
    const ex=u.buffs.find(x=>x.id===b.id&&x.source===b.source);
    if(ex){ if(b.stack){ex.stacks=Math.min(b.maxStacks||99,(ex.stacks||1)+1); if(ex.onStack)ex.onStack(ex);} else { ex.turns=Math.max(ex.turns,b.turns); ex.mods=b.mods; } return ex; }
  }
  u.buffs.push(b);
  return b;
}
E.addBuff=addBuff;
function removeBuff(u,id){ u.buffs=u.buffs.filter(b=>b.id!==id); recalc(u); }
E.removeBuff=removeBuff;

/* 我方单位基础（用于敌人） */
function mkEnemy(t,idx){
  const u={
    uid:'e'+idx, side:'enemy', name:t.name, el:t.el||'physical',
    maxHp:t.hp, hp:t.hp, atk:t.atk, def:t.def, spd:t.spd, lvl:t.lvl||80,
    toughMax:t.tough, tough:t.tough, weak:t.weak||[], broken:false,
    energy:0, maxEnergy:100, buffs:[], av:0, alive:true, isElite:!!t.elite,
    dmgBonus:{}, dmgAll:0, resPen:0, defShred:0, defIgnore:0, critRate:.05, critDmg:.5,
    dot:[], marks:{}, resist:t.resist||{},
    ai:t.ai||'strike',
    baseHp:t.hp, maxHp:t.hp, toughMax:t.tough||t.toughMax||0,
    baseHpAll:t.hp, baseAtkAll:t.atk, baseDefAll:t.def, baseSpd:t.spd,
    hpPctBase:0, atkPctBase:0, defPctBase:0, spdFlatBase:0, spdPctBase:0,
    crBase:0.05, cdBase:0.5, beBase:0, errBase:0, healBase:0, dmgBonusNow:{}
  };
  u.av=10000/u.spd;
  return u;
}

/* 伤害计算与执行 */
function resMultOf(target, element, resPen){
  let res=0;
  if(target.resist&&target.resist[element]!=null) res=target.resist[element];
  else if(target.weak&&target.weak.includes(element)) res=0; // 弱点也未必0抗，简化
  res=res||0;
  const eff=res-(resPen||0);
  return eff>0 ? 1-eff : 1-eff/2;
}
function defMultOf(att, tgt, opts){
  const shred=Math.min(.9, (opts.defShred||0)+(tgt.defShred||0));
  const ignore=Math.min(.9, (opts.defIgnore||0)+(att.defIgnore||0));
  const denom=(att.lvl+20)+(tgt.lvl+20)*(1-shred)*(1-ignore);
  return (att.lvl+20)/denom;
}
function vulnOf(tgt){
  let v=0;
  (tgt.buffs||[]).forEach(b=>{ if(b.mods&&b.mods.dmgTaken) v+=b.mods.dmgTaken; });
  return v;
}

/* 一次普通伤害（含暴击/增伤/抗性/防御/易伤） */
function hitDamage(att,tgt,opt){
  opt=opt||{};
  const scale=opt.scale||'atk';
  const base=(att[scale]||0)*(opt.mult||1);
  const el=opt.element||att.element||'physical';
  let dBonus=1+(att.dmgAll||0)+((att.dmgBonusNow&&att.dmgBonusNow[el])||0);
  if(opt.tag==='ult'&&att.eid===1&&att.ch&&att.ch.id==='jingliu') dBonus+=0.20;
  let crit=1;
  let isCrit=false;
  if(opt.canCrit!==false){
    let cr=att.critRate||0;
    if(att.ch&&att.ch.id==='bronya'&&opt.tag==='basic') cr=1;
    if(Math.random()<cr){ isCrit=true; crit=1+(att.critDmg||0); }
  }
  const dmg=base*dBonus*crit*defMultOf(att,tgt,opt)*resMultOf(tgt,el,att.resPen+(opt.resPen||0))*(1+vulnOf(tgt));
  return {dmg:Math.max(1,Math.round(dmg)), isCrit, el, base};
}

/* 主攻击（单目标） */
function doAttack(att, tgt, opt){
  if(!att||!tgt||!tgt.alive) return 0;
  opt=opt||{};
  const r=hitDamage(att,tgt,opt);
  const el=opt.element||att.element;
  const dealt=Math.min(tgt.hp, r.dmg);
  tgt.hp-=r.dmg;
  // 能量（攻击者）
  gainEnergy(att, opt.energyGain!=null?opt.energyGain:0);
  // 削韧
  if(opt.toughness && tgt.tough>0 && tgt.weak&&tgt.weak.includes(el)){
    let tb=opt.toughness;
    let eff=1+((att.breakEff||0));
    if(att.flags&&att.flags.breakEff) eff+=att.flags.breakEff;
    // 流萤强化攻击 削韧效率+50%
    if(opt.tag==='eskill'||opt.tag==='ebasic'){ if(att.ch&&att.ch.id==='liuying'&&att.marks&&att.marks.combust) eff+=.5; }
    if(att.ch&&att.ch.id==='liuying'&&att.eid>=6&&att.marks&&att.marks.combust) eff+=.5;
    reduceTough(att,tgt,tb*eff,el,opt);
  }
  // 触发（被击系）效果
  afterHit(att,tgt,opt,r);
  // 罗刹结界：任意敌方受到攻击后，攻击者治疗
  if(tgt.side==='enemy'){
    const luocha=S.units.find(x=>x.side==='ally'&&x.alive&&x.ch&&x.ch.id==='luocha');
    if(luocha&&S.field&&S.field.luocha&&luocha.marks.fieldTurns>0){
      const healAmt=luocha.atk*0.18+240;
      healUnit(luocha,att,healAmt,{silent:false,src:'结界'});
      if(luocha.eid>=1){ addBuff(att,{id:'luocha_e1',name:'濯洗生者',turns:2,source:'luocha',mods:{atkPct:.2},desc:'攻击力+20%'}); }
    }
  }
  if(tgt.hp<=0){ tgt.hp=0; killUnit(tgt); }
  return r.dmg;
}
E.doAttack=doAttack;

function afterHit(att,tgt,opt,r){
  // 此身为剑 月蚀层
  if(att.lcFx&&att.lcFx.moonEclipse){ }
  // 记一位星神的陨落
  if(att.lc&&att.lc.name==='记一位星神的陨落'&&(opt.tag==='basic'||opt.tag==='skill'||opt.tag==='ult'||opt.tag==='eskill')){
    addBuff(att,{id:'lc_star',name:'星神的陨落',turns:99,source:'lc',mods:{atkPct:.08},stack:true,maxStacks:4,desc:'攻击力+8%×层'});
    recalc(att);
  }
  // 鼹鼠党
  if(att.lc&&att.lc.name==='鼹鼠党欢迎你'){
    addBuff(att,{id:'lc_mole',name:'淘气值',turns:99,source:'lc',mods:{atkPct:.12},stack:true,maxStacks:3});
    recalc(att);
  }
  // 比阳光更明亮的 龙吟
  if(att.lc&&att.lc.name==='比阳光更明亮的'&&opt.tag==='basic'){
    addBuff(att,{id:'lc_dragon',name:'龙吟',turns:2,source:'lc',mods:{atkPct:.18,err:.06},stack:true,maxStacks:2});
    recalc(att);
  }
}

/* 削韧与击破 */
function reduceTough(att,tgt,val,el,opt){
  if(tgt.tough<=0||tgt.broken) return;
  tgt.tough=Math.max(0,tgt.tough-val);
  if(tgt.tough<=0){ triggerBreak(att,tgt,el,val,opt); }
}
function triggerBreak(att,tgt,el,toughVal,opt){
  tgt.broken=true;
  const toughPts=tgt.toughMax/10; // 韧性点数
  const coef={physical:2,fire:2,ice:1,lightning:1,wind:1.5,quantum:.5,imaginary:.5}[el]||1;
  let dmg=Math.round(LV80_BREAK_BASE*coef*((toughPts+2)/4)*(1+att.breakEffect));
  // 铁骑4: 击破特攻≥150% 无视10%防
  let extraIgnore=0;
  if(att.set4&&att.set4.ironcav&&att.breakEffect>=1.5) extraIgnore+=.10;
  // 击破易伤 / 击破伤害提高（流萤终结技）
  let dmgUp=0;
  if(att.ch&&att.ch.id==='liuying'&&opt&&opt.fireflyBreakUp) dmgUp+=opt.fireflyBreakUp;
  if(att.lc&&att.lc.name==='记一位星神的陨落') dmgUp+=0;
  // 防御/抗性
  const dm=defMultOf(att,tgt,{defIgnore:extraIgnore,defShred:opt&&opt.defShred||0});
  const rm=resMultOf(tgt,el,0);
  dmg=Math.round(dmg*dm*rm*(1+vulnOf(tgt))* (1+dmgUp) );
  tgt.hp-=dmg;
  S.totalDamage+=dmg;
  S.log.push({t:'break',src:att.name,tgt:tgt.name,dmg,el});
  // 推条25%
  tgt.av+=0.25*10000/tgt.spd;
  // 属性异常
  applyBreakStatus(att,tgt,el);
  // 击破回能：怪盗4
  if(att.set4&&att.set4.thief) gainEnergy(att,3);
  if(tgt.hp<=0){tgt.hp=0;killUnit(tgt);}
}
function applyBreakStatus(att,tgt,el){
  const be=att.breakEffect||0;
  if(el==='fire'){ addBuff(tgt,{id:'burn',name:'灼烧',turns:2,source:'break',mods:{dmgTaken:0},dot:true,dotDmg:Math.round(LV80_BREAK_BASE*1*(1+be)*0.5)}); }
  if(el==='lightning'){ addBuff(tgt,{id:'shock',name:'触电',turns:2,source:'break',dot:true,dotDmg:Math.round(LV80_BREAK_BASE*2*(1+be)*0.5)}); }
  if(el==='wind'){ addBuff(tgt,{id:'wind',name:'风化',turns:2,source:'break',dot:true,dotDmg:Math.round(LV80_BREAK_BASE*1*(1+be)*0.5),stacks:tgt.isElite?3:1}); }
  if(el==='physical'){ addBuff(tgt,{id:'bleed',name:'裂伤',turns:2,source:'break',dot:true,dotDmg:Math.round(tgt.maxHp*(tgt.isElite?.07:.16)*0.5)}); }
  if(el==='ice'){ addBuff(tgt,{id:'frozen',name:'冻结',turns:1,source:'break',mods:{},control:true}); }
  if(el==='quantum'){ addBuff(tgt,{id:'entangle',name:'纠缠',turns:1,source:'break',dot:true,dotDmg:Math.round(LV80_BREAK_BASE*.6*(1+be))}); }
  if(el==='imaginary'){ addBuff(tgt,{id:'imprison',name:'禁锢',turns:1,source:'break',mods:{},control:true}); }
}

/* 超击破（流萤） */
function superBreak(att,tgt,toughVal,mult){
  if(!tgt||tgt.tough>0) return 0;
  const base=LV80_BREAK_BASE;
  const dmg=Math.round(base*1*(toughVal/10)*(1+att.breakEffect)*(mult||1)*defMultOf(att,tgt,{})*resMultOf(tgt,'fire',0)*(1+vulnOf(tgt)));
  tgt.hp-=dmg; S.totalDamage+=dmg;
  S.log.push({t:'super',src:att.name,tgt:tgt.name,dmg});
  if(tgt.hp<=0){tgt.hp=0;killUnit(tgt);}
  return dmg;
}

function gainEnergy(u,amt){
  if(!u||!u.alive||u.side!=='ally')return;
  if(!amt)return;
  const real=amt*(u.energyRegen||1);
  u.energy=Math.min(u.maxEnergy,u.energy+real);
}
function healUnit(src,tgt,amount,opt){
  if(!tgt||!tgt.alive)return 0;
  opt=opt||{};
  let amt=amount*(1+((src&&src.healBonus)||0));
  if(tgt.hp/tgt.maxHp<=0.3&&src&&src.ch&&src.ch.id==='natasha') amt*=1.5;
  if(src&&src.lc&&src.lc.name==='一场术后对话'&&opt.isUlt) amt*=1+(src.lcFx.ultHeal||.12);
  amt=Math.round(amt);
  const real=Math.min(tgt.maxHp-tgt.hp,amt);
  tgt.hp+=real;
  S.log.push({t:'heal',src:src?src.name:'',tgt:tgt.name,amt:real});
  if(src&&src.lc&&src.lc.name==='时节不居'){ src.marks=src.marks||{}; src.marks.healRec=(src.marks.healRec||0)+amt; }
  if(G.hooks&&G.hooks.heal) G.hooks.heal(src,tgt,real);
  return real;
}
function killUnit(u){
  u.hp=0;u.alive=false;u.buffs=[];
  S.log.push({t:'die',uid:u.uid,name:u.name});
}

E.LV80_BREAK_BASE=LV80_BREAK_BASE;
E.ELEM_NAME=ELEM_NAME;
E.mkAlly=mkAlly;E.mkEnemy=mkEnemy;
E.hitDamage=hitDamage;E.reduceTough=reduceTough;E.gainEnergy=gainEnergy;E.healUnit=healUnit;
E.defMultOf=defMultOf;E.resMultOf=resMultOf;E.vulnOf=vulnOf;

/* 状态设置 */
let S=null;
E.getS=()=>S; E.setS=(s)=>{S=s;};
E.S=()=>S;
})();
