(function(){
'use strict';
const G=window.GAME, D=G.DATA, E=G.engine;
const B=G.battle={};
let S=null;
const rnd=(a,b)=>a+Math.random()*(b-a);
const pick=arr=>arr[Math.floor(Math.random()*arr.length)];

const ENEMY_TPL={
 xuzu:{name:'虚卒·抹消者',el:'lightning',hp:42000,atk:760,def:900,lvl:80,spd:106,tough:120,weak:['fire','ice','quantum'],resist:{lightning:.4,physical:.2,wind:.2},ai:'strike'},
 jian:{name:'虚卒·篡改者',el:'imaginary',hp:38000,atk:700,def:820,lvl:80,spd:112,tough:120,weak:['fire','ice','lightning'],resist:{imaginary:.4},ai:'strike'},
 boss:{name:'蚕食者之影',el:'physical',hp:160000,atk:1750,def:1400,lvl:80,spd:134,tough:300,weak:['fire','ice','quantum'],resist:{physical:.2,wind:.2,lightning:.2},elite:true,ai:'boss'}
};

function mkWave(n){
  const w=[];
  if(n===1){ w.push(E.mkEnemy(ENEMY_TPL.xuzu,'e1')); w.push(E.mkEnemy(ENEMY_TPL.jian,'e2')); }
  else { const b=E.mkEnemy(ENEMY_TPL.boss,'e1'); w.push(b); w.push(E.mkEnemy(ENEMY_TPL.xuzu,'e2')); }
  return w;
}

B.start=function(teamCfg,waveN){
  S={units:[],allies:[],enemies:[],totalDamage:0,turnCount:0,phase:'battle',wave:waveN||1,waves:2,
     current:null,sp:3,spMax:5,spRecord:0,field:{},speed:1,auto:false,paused:false,log:[],round:0,usedUlt:0};
  E.setS(S);
  // allies
  teamCfg.forEach((cfg,slot)=>{
    const u=E.mkAlly(cfg,slot);
    u.uid='a'+slot; u.slot=slot;
    S.allies.push(u); S.units.push(u);
  });
  const sparkle=S.allies.find(x=>x.ch.id==='sparkle');
  if(sparkle) S.spMax=5+2+((sparkle.eid>=4)?1:0);
  S.sp=3;
  S.enemies=mkWave(S.wave);
  S.enemies.forEach(e=>S.units.push(e));
  // 战前效果（秘技/行迹/星魂/光锥）
  S.allies.forEach(u=>{
    const id=u.ch.id;
    if(id==='liuying'){ addE(u,{id:'firefly_start',name:'开场',mods:{}}); }
    if(id==='sparkle'){ E.gainEnergy(u,20); S.sp=Math.min(S.spMax,S.sp+3); }
    if(id==='tingyun'){ E.gainEnergy(u,50); }
    if(id==='bronya'){ addE(u,{id:'bronya_a',name:'阵地',turns:2,mods:{defPct:.20},desc:'防御+20%'}); }
    if(id==='jingliu'){ u.marks.shuo=1; }
    if(id==='luocha'){ /* 愚者的悲悯 */ u.marks.white=1; }
    if(id==='march7'&&u.eid>=2){ shieldAlly(u,lowestAlly(),u.def*.24+320,3); }
    if(u.lc&&u.lc.name==='我们是地火'){
      addE(u,{id:'lc_earth',name:'地火',turns:5,mods:{dmgTaken:-(u.lcFx.startDmgRed||.08)}});
      S.allies.forEach(a=>{ if(a.alive&&a.maxHp>a.hp) E.healUnit(u,a,(a.maxHp-a.hp)*(u.lcFx.startHealLost||.30),{silent:true}); });
    }
    if(u.lc&&u.lc.name==='朗道的选择'){ addE(u,{id:'lc_landau',name:'朗道',turns:99,noDec:true,mods:{dmgTaken:-(u.lcFx.dmgTakenRed||.16)}}); }
    if(u.lc&&u.lc.name==='游戏尘寰'){ addE(u,{id:'lc_mask',name:'假面',turns:3,mods:{}}); S.allies.forEach(a=>{ if(a!==u) addE(a,{id:'lc_mask_team',name:'假面·队',turns:3,mods:{cr:u.lcFx.teamCr||.10,cd:u.lcFx.teamCd||.28}}); }); }
  });
  // 云无留迹 4件套 开局+1战技点
  if(S.allies.some(u=>u.set4&&u.set4.passer)) S.sp=Math.min(S.spMax,S.sp+1);
  // 加速/行动值
  S.allies.forEach(u=>{ u.av=10000/u.spd; });
  S.enemies.forEach(u=>{ u.av=10000/u.spd; });
  S.current=null;
  B.S=S;
  return S;
};

function addE(u,b){ b.turns=b.turns||1; b.mods=b.mods||{}; u.buffs.push(b); E.recalc(u); return b; }
function lowestAlly(){ let best=null; S.allies.forEach(a=>{ if(a.alive&&(!best||a.hp/a.maxHp<best.hp/best.maxHp)) best=a; }); return best; }
function shieldAlly(src,tgt,amt,turns){
  if(!tgt||!tgt.alive)return;
  let v=Math.round(amt*(1+((src&&src.shieldBonus)||0)));
  if(src&&src.set4&&src.set4.knight) v=Math.round(v*1.2);
  tgt.shield=Math.max(tgt.shield,v); tgt.shieldTurns=Math.max(tgt.shieldTurns||0,turns||3);
  S.log.push({t:'shield',src:src?src.name:'',tgt:tgt.name,amt:v});
}
// 数据里部分角色技能倍率为空（wiki 只抓到了描述文本），这里按描述里的「Lv1/Lv10」数值线性插值兜底
const MULT_FALLBACK={
  'luocha.basic.单体伤害':[50,100,6], 'luocha.skill.回复生命值':[40,60], 'luocha.ult.全体伤害':[120,200], 'luocha.talent.回复生命值':[12,18],
  'natasha.basic.单体伤害':[50,100,6], 'natasha.skill.立即回复量':[7,10.5], 'natasha.skill.持续回复量':[4.8,7.2], 'natasha.ult.全体回复量':[9.2,13.8],
  'march7.basic.单体伤害':[50,100,6], 'march7.skill.护盾盾量':[38,57], 'march7.ult.全体伤害':[90,150], 'march7.ult.附加伤害':[30,60], 'march7.talent.反击伤害':[50,100],
  'tingyun.basic.单体伤害':[50,100,6], 'tingyun.skill.攻击力提高上限':[15,25], 'tingyun.skill.附加伤害':[20,40], 'tingyun.talent.附加伤害':[30,60],
  'bronya.basic.单体伤害':[50,100,6], 'bronya.ult.暴击伤害提升':[12,16],
  'sparkle.basic.单体伤害':[50,100,6],
  'jingliu.basic.单体伤害':[25,50,6]
};
function lvMult(u,skillType,key){
  const sk=u.ch.skills[skillType]; if(!sk)return 0;
  const arr=sk.mults&&sk.mults[key];
  const lv=Math.min(15,Math.max(1,u.lv[skillType]||1));
  let v=arr?arr[Math.min(arr.length-1,lv-1)]:null;
  if(v==null){
    const fb=MULT_FALLBACK[u.ch.id+'.'+skillType+'.'+key];
    if(!fb) return 0;
    const maxLv=fb[2]||10;
    const t=Math.min(1,Math.max(0,(lv-1)/(maxLv-1)));
    return (fb[0]+(fb[1]-fb[0])*t)/100;
  }
  return v/100;
}

/* 行动序列 */
B.nextTurn=function(){
  if(S.phase==='battle' && S.enemies.every(e=>!e.alive)) B.checkEnd();
  if(S.phase!=='battle') return null;
  const alive=S.units.filter(u=>u.alive);
  if(!alive.length) return null;
  let min=Infinity; alive.forEach(u=>{ if(u.av<min) min=u.av; });
  alive.forEach(u=>{ u.av=Math.max(0,u.av-min); });
  // 取 av 最小（同值取我方在前）
  let cand=null;
  alive.forEach(u=>{ if(!cand||u.av<cand.av-1e-6) cand=u; });
  if(!cand)return null;
  // 行动者回到下一轮：重置行动值（否则速度最快者会无限连续行动）
  cand.av=10000/(cand.spd||100);
  S.current=cand;
  return cand;
};

/* 回合开始处理：DOT、buff计时、控制 */
B.beginTurn=function(u){
  if(!u.alive)return {skip:true};
  const ev=[];
  // 持续伤害
  const aliveTargets=[u];
  u.buffs.forEach(b=>{ if(b.dot&&b.dotDmg){ const d=Math.round(b.dotDmg); u.hp-=d; S.log.push({t:'dot',src:b.name,tgt:u.name,dmg:d}); ev.push({type:'fx',kind:'dot',target:u,dmg:d}); } });
  if(u.hp<=0){ u.hp=0; u.alive=false; ev.push({type:'die',unit:u}); return {skip:true,events:ev,dead:true}; }
  // 控制
  const ctrl=u.buffs.find(b=>b.control);
  if(ctrl){ ev.push({type:'skip',unit:u,reason:ctrl.name}); return {skip:true,events:ev}; }
  // 三月七 E6 护盾回血
  if(u.shield>0&&u.side==='ally'){
    const m=S.allies.find(x=>x.ch.id==='march7'&&x.alive);
    if(m&&m.eid>=6){ E.healUnit(m,u,u.maxHp*.04+106,{}); ev.push({type:'fx',kind:'heal',target:u}); }
  }
  // 停云 赐福：目标攻击后触发
  return {skip:false,events:ev};
};

/* 回合结束：减buff、护盾、额外回合 */
B.endTurn=function(u){
  const ev=[];
  u.buffs.forEach(b=>{ if(b.turns!=null&&!b.noDec) b.turns--; });
  u.buffs=u.buffs.filter(b=>{ if(b.turns<=0){ if(b.onEnd)b.onEnd(u); return false;} return true; });
  E.recalc(u);
  if(u.shield>0){ u.shieldTurns--; if(u.shieldTurns<=0){ u.shield=0; } }
  return ev;
};

/* 检查胜负 */
B.checkEnd=function(){
  if(S.phase!=='battle')return;
  if(S.allies.filter(a=>!a.isMemosprite).every(a=>!a.alive)){ S.phase='lose'; return 'lose'; }
  if(S.enemies.every(e=>!e.alive)){
    if(S.wave<S.waves){
      S.wave++;
      // 移除旧敌人单位，避免 uid 冲突
      S.units=S.units.filter(u=>u.side!=='enemy'&&u.side!=='countdown');
      S.enemies=mkWave(S.wave);
      S.enemies.forEach(e=>S.units.push(e));
      S.current=null;
      S.log.push({t:'wave',n:S.wave});
      return 'nextwave';
    }
    S.phase='win'; return 'win';
  }
};

/* 伤害事件收集 */
function pushDmg(tgt,amt,crit,el,tag){
  S.totalDamage+=amt;
  S.log.push({t:'dmg',src:tag||'',tgt:tgt.name,dmg:amt,crit:!!crit,el});
}
function dealDamage(att,tgt,opt){
  if(!tgt||!tgt.alive) return {dmg:0,events:[]};
  opt=opt||{};
  const scale=opt.scale||'atk';
  const mult=opt.mult!=null?opt.mult:1;
  const el=opt.element||att.element||'physical';
  let base=(att[scale]||0)*mult;
  let dmgUp=1+(att.dmgAll||0)+((att.dmgBonusNow&&att.dmgBonusNow[el])||0);
  // 光锥：此身为剑【月蚀】每层增伤，施放攻击后解除
  if(att.lcFx&&att.lcFx.moonEclipse&&(att.marks.eclipse||0)>0&&opt.tag!=='counter'){
    dmgUp+=(att.lcFx.perStack||0.14)*(att.marks.eclipse||0);
    if((att.marks.eclipse||0)>=3) opt=Object.assign({},opt,{defIgnore:(opt.defIgnore||0)+(att.lcFx.defIgnoreMax||0.12)});
    att.marks.eclipse=0;
  }
  // 光锥：秘密誓心 敌方生命%≥自身时额外增伤
  if(att.lc&&att.lc.name==='秘密誓心'&&tgt.maxHp&&att.maxHp){
    if(tgt.hp/tgt.maxHp>=att.hp/att.maxHp) dmgUp+=att.lcFx.secretHeart2||0.20;
  }
  if(att.marks&&att.marks.nextDmg>0&&tgt.side==='enemy'){
    dmgUp+=att.marks.nextDmg; att.marks.nextDmg=0;
  }
  // 遗器：野穗伴行的快枪手 4件 普攻伤害+10%
  if(att.set4&&att.set4.musketeer&&opt.tag==='basic') dmgUp+=0.10;
  let crit=1,isCrit=false;
  if(opt.canCrit!==false){
    let cr=att.critRate||0;
    if(opt.tag==='basic'&&att.lc&&att.lc.name==='比阳光更明亮的'){/*no*/}
    if(att.ch&&att.ch.id==='bronya'&&opt.tag==='basic') cr=1;
    if(Math.random()<cr){ isCrit=true; crit=1+(att.critDmg||0); }
  }
  let defShred=(att.defShred||0)+(opt.defShred||0);
  let defIgnore=(att.defIgnore||0)+(opt.defIgnore||0);
  if(att.flags&&opt.tag!=='super'&&att.flags.defIgnore) defIgnore+=att.flags.defIgnore;
  if(att.set4&&att.set4.ironcav&&att.breakEffect>=1.5){ defIgnore+=(opt.tag==='super'?.15:.10); }
  if(att.set4&&att.set4.genius){ defIgnore+=.10; if((tgt.weak||[]).includes('quantum')) defIgnore+=.10; }
  if(att.set4&&att.set4.prisoner){ const dots=(tgt.buffs||[]).filter(b=>b.dot).length; defIgnore+=Math.min(3,dots)*.06; }
  const dm=E.defMultOf(att,tgt,{defShred,defIgnore});
  const rm=E.resMultOf(tgt,el,(att.resPen||0)+(opt.resPen||0));
  const vuln=1+E.vulnOf(tgt);
  let dmg=base*dmgUp*crit*dm*rm*vuln;
  dmg=Math.max(1,Math.round(dmg));
  tgt.hp-=dmg;
  pushDmg(tgt,dmg,isCrit,el,att.name);
  // 削韧
  if(opt.tough&&tgt.tough>0&&!tgt.broken&&(tgt.weak||[]).includes(el)){
    let eff=1;
    if(att.flags&&att.flags.breakEff) eff+=att.flags.breakEff;
    if(att.ch&&att.ch.id==='liuying'){
      if((opt.tag==='ebasic'||opt.tag==='eskill')){
        if(att.marks.combust) eff+=0.5;
        if(att.eid>=6&&att.marks.combust) eff+=0.5;
        if(att.ch.extras&&att.extrasAlpha&&att.marks.combust) eff+=0.25;
      }
    }
    const tn=opt.tough*eff;
    reduceTough(att,tgt,tn,el,opt);
  }
  // 攻击后触发
  postHit(att,tgt,opt);
  if(tgt.hp<=0){ tgt.hp=0; tgt.alive=false; tgt.buffs=[]; S.log.push({t:'die',name:tgt.name,uid:tgt.uid}); }
  // 罗刹结界
  if(!opt.silent) fieldAfterHit(att,tgt);
  return {dmg,isCrit,el};
}

function reduceTough(att,tgt,val,el,opt){
  if(tgt.tough<=0||tgt.broken)return;
  tgt.tough=Math.max(0,tgt.tough-val);
  if(tgt.tough<=0){ triggerBreak(att,tgt,el,opt); }
}

function triggerBreak(att,tgt,el,opt){
  tgt.broken=true;
  const toughPts=tgt.toughMax/10;
  const coef={physical:2,fire:2,ice:1,lightning:1,wind:1.5,quantum:.5,imaginary:.5}[el]||1;
  let base=E.LV80_BREAK_BASE*coef*((toughPts+2)/4)*(1+(att.breakEffect||0));
  let defIgnore=0,defShred=0;
  if(att.set4&&att.set4.ironcav&&att.breakEffect>=1.5) defIgnore+=.10;
  let dmgUp=1;
  if(att.ch&&att.ch.id==='liuying'&&opt&&opt.fireflyUp) dmgUp*=1+opt.fireflyUp;
  if(att.ch&&att.ch.id==='liuying'&&att.marks&&att.marks.combust){
    dmgUp*=1+(lvMult(att,'ult','击破伤害提高')||0.20);
    if(att.eid>=4) dmgUp*=1.20;
  }
  if(att.lc&&att.lc.name==='记一位星神的陨落') dmgUp*=1;
  const dm=E.defMultOf(att,tgt,{defIgnore,defShred:(att.defShred||0)});
  const rm=E.resMultOf(tgt,el,(att.resPen||0));
  const dmg=Math.max(1,Math.round(base*dmgUp*dm*rm*(1+E.vulnOf(tgt))));
  tgt.hp-=dmg;
  S.totalDamage+=dmg;
  S.log.push({t:'break',src:att.name,tgt:tgt.name,dmg,el});
  // 推条
  tgt.av+=0.25*10000/tgt.spd;
  applyBreakStatus(att,tgt,el);
  if(att.set4&&att.set4.thief) E.gainEnergy(att,3);
  // 流萤 α模组：倒计时延后 10%
  if(att.ch&&att.ch.id==='liuying'&&att.marks.combust&&att.marks.alphaCount<3){
    const cd=S.units.find(x=>x.uid==='countdown');
    if(cd&&cd.alive){ cd.av+=0.10*10000/70; att.marks.alphaCount++; }
  }
  // 流萤 E2：击破→额外回合
  if(att.ch&&att.ch.id==='liuying'&&att.eid>=2&&att.marks.combust&&!att.marks.e2Used){ att.extra=(att.extra||0)+1; att.marks.e2Used=true; }
  // 三月七 E1: 冻结回能 (handled in freeze)
  if(tgt.hp<=0){ tgt.hp=0; tgt.alive=false; tgt.buffs=[]; S.log.push({t:'die',name:tgt.name,uid:tgt.uid}); }
  S.log.push({t:'fx',kind:'break',target:tgt.uid,el});
  if(G.hooks&&G.hooks.event) G.hooks.event({type:'break',target:tgt,el});
}
function applyBreakStatus(att,tgt,el){
  const be=att.breakEffect||0;
  const base=E.LV80_BREAK_BASE;
  const mk=(id,name,dotDmg,turns,extra)=>{
    const b={id,name,turns,source:'break',dot:true,dotDmg,mods:{}};
    if(extra)Object.assign(b,extra);
    if(b.control){ b.turns=1; b.mods={}; }
    if(tgt.buffs.find(x=>x.id===id&&x.source==='break'&&x.name===name)){ tgt.buffs.find(x=>x.id===id&&x.source==='break').turns=turns; }
    else tgt.buffs.push(b);
  };
  if(el==='fire') mk('burn','灼烧',Math.round(base*1*(1+be)),2);
  if(el==='lightning') mk('shock','触电',Math.round(base*2*(1+be)),2);
  if(el==='wind'){ const b={id:'wind',name:'风化',turns:2,source:'break',dot:true,dotDmg:Math.round(base*1*(1+be)),stacks:tgt.isElite?3:1,mods:{}}; const ex=tgt.buffs.find(x=>x.id==='wind'&&x.source==='break'); if(ex){ex.stacks=(ex.stacks||1)+(tgt.isElite?3:1);ex.turns=2;ex.dotDmg=Math.round(base*1*(1+be))*(ex.stacks||1);} else tgt.buffs.push(b); }
  if(el==='physical') mk('bleed','裂伤',Math.round(tgt.maxHp*(tgt.isElite?.07:.16)*(1+be)),2);
  if(el==='ice'){ mk('frozen','冻结',Math.round(base*1*(1+be)),1,{control:true,dot:false}); }
  if(el==='quantum') mk('entangle','纠缠',Math.round(base*.6*(1+be)*(tgt.toughMax/10+2)/4),1);
  if(el==='imaginary'){ mk('imprison','禁锢',0,1,{control:true,dot:false}); tgt.spd=tgt.spd?tgt.spd:1; addE(tgt,{id:'imprison_spd',name:'禁锢·减速',turns:1,mods:{spdPct:-.10}}); }
}
function postHit(att,tgt,opt){
  // 光锥：记一位星神的陨落 叠层
  if(att.lc&&att.lc.name==='记一位星神的陨落'&&(opt.tag==='basic'||opt.tag==='skill'||opt.tag==='ult'||opt.tag==='eskill'||opt.tag==='counter')){
    const per=att.lcFx.atkStack||0.08;
    let b=att.buffs.find(x=>x.id==='lc_star');
    if(!b) addE(att,{id:'lc_star',name:'星神',turns:99,mods:{atkPct:per},stacks:1});
    else { b.stacks=Math.min(4,(b.stacks||1)+1); b.mods={atkPct:per*b.stacks}; E.recalc(att); }
  }
  // 鼹鼠党
  if(att.lc&&att.lc.name==='鼹鼠党欢迎你'&&(opt.tag==='basic'||opt.tag==='skill'||opt.tag==='ult')){
    const per=att.lcFx.moleAtk||0.12;
    let b=att.buffs.find(x=>x.id==='lc_mole');
    if(!b) addE(att,{id:'lc_mole',name:'淘气值',turns:99,mods:{atkPct:per},stacks:1});
    else { b.stacks=Math.min(3,(b.stacks||1)+1); b.mods={atkPct:per*b.stacks}; E.recalc(att); }
  }
  // 记忆中的模样/轮契：攻击后额外回能（单回合限1次）
  if(att.lc&&(att.lc.name==='记忆中的模样'||att.lc.name==='轮契')&&(opt.tag==='basic'||opt.tag==='skill'||opt.tag==='ult'||opt.tag==='eskill'||opt.tag==='ebasic')){
    if(att.marks.lcEnergyTurn!==S.turnCount){ att.marks.lcEnergyTurn=S.turnCount; E.gainEnergy(att,att.lcFx.atkEnergy||4); }
  }
  // 记一位星神的陨落：击破后增伤 2 回合
  if(att.lc&&att.lc.name==='记一位星神的陨落'&&opt._broke){
    addE(att,{id:'lc_star_brk',name:'星神·击破',turns:2,mods:{dmgAll:att.lcFx.breakDmg||0.12}});
  }
  // 时节不居：任意我方攻击后按记录治疗量追加伤害（每回合1次）
  if(tgt.side==='enemy'&&S.allies.some(x=>x.alive&&x.lc&&x.lc.name==='时节不居')){
    const owner=S.allies.find(x=>x.alive&&x.lc&&x.lc.name==='时节不居');
    if(owner.marks.healRec>0&&owner.marks.lcHealTurn!==S.turnCount){
      owner.marks.lcHealTurn=S.turnCount;
      const d=Math.round(owner.marks.healRec*(owner.lcFx.recordHeal||0.36));
      owner.marks.healRec=0;
      if(d>0){ tgt.hp-=d; S.totalDamage+=d; S.log.push({t:'dmg',src:'时节不居',tgt:tgt.name,dmg:d,el:'imaginary'});
        if(G.hooks&&G.hooks.event) G.hooks.event({type:'dmg',target:tgt,dmg:d,crit:false,el:'imaginary'});
        if(tgt.hp<=0){tgt.hp=0;tgt.alive=false;tgt.buffs=[];S.log.push({t:'die',name:tgt.name,uid:tgt.uid});}
      }
    }
  }
  // 无可取代的东西：击杀回复 + 增伤
  if(att.lc&&att.lc.name==='无可取代的东西'&&tgt.hp<=0&&!att.marks.lcKillTurn){
    att.marks.lcKillTurn=S.turnCount;
    E.healUnit(att,att,att.atk*(att.lcFx.killHeal||0.08),{});
    addE(att,{id:'lc_unc',name:'无可取代',turns:1,mods:{dmgAll:att.lcFx.killDmg||0.24}});
  }
  if(att.lc&&att.lc.name==='比阳光更明亮的'&&opt.tag==='basic'){
    let b=att.buffs.find(x=>x.id==='lc_dragon');
    const a=att.lcFx.dragonAtk||0.18, e=att.lcFx.dragonErr||0.06;
    if(!b) addE(att,{id:'lc_dragon',name:'龙吟',turns:2,mods:{atkPct:a,err:e},stacks:1});
    else { b.stacks=Math.min(2,(b.stacks||1)+1); b.turns=2; b.mods={atkPct:a*b.stacks,err:e*b.stacks}; E.recalc(att); }
  }
  // 停云 赐福 附加伤害
  if(att.buffs.find(b=>b.id==='tingyun_bless')&&opt.tag!=='dmg'){
    const b=att.buffs.find(b=>b.id==='tingyun_bless');
    const ty=S.allies.find(x=>x.ch.id==='tingyun'&&x.alive);
    if(ty&&tgt&&tgt.alive){
      const extra=Math.round(att.atk*((ty.eid>=4?.60:.40))*0.6);
      if(extra>0){ tgt.hp-=extra; S.totalDamage+=extra; S.log.push({t:'dmg',src:'赐福',tgt:tgt.name,dmg:extra,el:'lightning'}); if(tgt.hp<=0){tgt.hp=0;tgt.alive=false;S.log.push({t:'die',name:tgt.name,uid:tgt.uid});} }
    }
  }
}
function fieldAfterHit(att,tgt){
  if(tgt.side!=='enemy')return;
  const luocha=S.allies.find(x=>x.ch.id==='luocha'&&x.alive);
  if(luocha&&luocha.marks&&luocha.marks.fieldTurns>0){
    const healAmt=luocha.atk*0.18+240;
    E.healUnit(luocha,att,healAmt,{});
    if(luocha.eid>=1) addE(att,{id:'luocha_e1',name:'濯洗生者',turns:2,mods:{atkPct:.2}});
    S.allies.forEach(a=>{ if(a!==att&&a.alive) E.healUnit(luocha,a,luocha.atk*.07+93,{}); });
  }
}

/* 目标 */
B.allyTargets=function(u,filter){
  return S.allies.filter(a=>a.alive&&(!filter||filter(a)));
};
B.enemyTargets=function(){ return S.enemies.filter(e=>e.alive); };

/* ===== 角色技能 ===== */
function consumeSP(n){
  S.sp=Math.max(0,S.sp-(n||1));
  // 花火 天赋 幻相
  const sp=S.allies.find(x=>x.ch.id==='sparkle'&&x.alive);
  if(sp){
    let st=sp.marks.mirage||0; st=Math.min(3,st+1); sp.marks.mirage=st;
    if(sp.flags) sp.flags.mirageTurns=2;
  }
  // 花火 人造花：单回合消耗≥3
  if(S.spTurnCost==null||S.spTurnOwner!==S.turnCount){ S.spTurnCost=0; S.spTurnOwner=S.turnCount; }
  S.spTurnCost++;
  if(sp){ if(S.spTurnCost>=3&&sp.eid>=0&&sp.extras&&sp.flags&&!sp.marks.freeSkill){ sp.marks.freeSkill=true; } }
}
function gainSP(n){
  S.sp=Math.min(S.spMax,S.sp+n);
  if(S.sp>0&&S.spRecord>0){ /* 花火记录 */ }
  const sp=S.allies.find(x=>x.ch.id==='sparkle'&&x.alive);
  if(sp&&n>0){ // 恢复战技点 → 彩焰
    let st=(sp.marks.colorFlame||0)+n;
    if(sp.lc&&sp.lc.name==='游戏尘寰'){
      if(st>=4){ st-=4; sp.marks.maskTurns=4; S.allies.forEach(a=>{ if(a!==sp) addE(a,{id:'lc_mask_team',name:'假面·队',turns:4,mods:{cr:sp.lcFx.teamCr||.10,cd:sp.lcFx.teamCd||.28}}); }); }
    }
    sp.marks.colorFlame=st;
  }
}
B.gainSP=gainSP;
B.consumeSP=consumeSP;

function dmgAction(u,tgt,opt){
  const r=dealDamage(u,tgt,opt);
  if(r.dmg>0) S.log.push({t:'hit',src:u.name,tgt:tgt.name,dmg:r.dmg,crit:r.isCrit,el:r.el});
  if(G.hooks&&G.hooks.event) G.hooks.event({type:'dmg',target:tgt,dmg:r.dmg,crit:r.isCrit,el:r.el});
  return r;
}
B.dmgAction=dmgAction;

/* 行动执行 */
B.act=function(u,actionType,targetUid,allyUid,opts){
  const S=G.engine.getS();
  if(S.phase!=='battle'||!u||!u.alive) return null;
  const insert=!!(opts&&opts.insert);
  if(!insert){ if(S.current&&S.current!==u) return null; S.turnCount=(S.turnCount||0)+1; }
  else if(actionType!=='ult') return null;
  const res={ok:true,events:[],logs:[]};
  const logStart=S.log.length;
  const tgt=S.units.find(x=>x.uid===targetUid&&x.alive)||S.enemies.find(e=>e.alive);
  const ally=S.allies.find(x=>x.uid===allyUid&&x.alive)||u;
  const id=u.ch.id;
  u.marks=u.marks||{};
  S.turnCount=S.turnCount;
  let name='';
  if(actionType==='basic') name=skillName(u,'basic');
  if(actionType==='skill') name=skillName(u,'skill');
  if(actionType==='ult') name=skillName(u,'ult');

  if(actionType==='ult'&&u.energy<u.maxEnergy-1e-6){ return {ok:false,reason:'能量不足'}; }
  if(actionType==='skill'&&!canUseSkill(u)) { return {ok:false,reason:'战技点不足'}; }
  if(actionType==='basic'&&u.ch&&u.ch.id==='liuying'&&u.marks&&u.marks.combust){ /* 强化普攻不耗点 */ }
  if(actionType==='skill'&&u.ch&&u.ch.id==='liuying'&&u.marks&&u.marks.combust){ /* 强化战技由actLiuying处理耗点 */ }


  const handlers={
    liuying:actLiuying, jingliu:actJingliu, sparkle:actSparkle, luocha:actLuocha,
    bronya:actBronya, tingyun:actTingyun, natasha:actNatasha, march7:actMarch7
  };
  const fn=handlers[id];
  if(!fn) return {ok:false,reason:'未知角色'};
  fn(u,actionType,tgt,ally,res);
  res.logs=S.log.slice(logStart);
  // 额外回合处理
  checkSupport(u,actionType,tgt);
  B.checkEnd();
  return res;
};

function skillName(u,type){
  const ch=u.ch;
  if(ch.id==='liuying'&&u.marks.combust&&type==='basic') return ch.skills.ebasic.name;
  if(ch.id==='liuying'&&u.marks.combust&&type==='skill') return ch.skills.eskill.name;
  if(ch.id==='jingliu'&&u.marks.tian&&type==='skill') return ch.skills.eskill.name;
  return ch.skills[type].name;
}
function canUseSkill(u){
  const S=G.engine.getS();
  if(u.marks&&u.marks.freeSkill) return true;
  const cost=(u.marks&&u.marks.skillNoCost)?0:1;
  return S.sp>=cost;
}

function checkSupport(u,type,tgt){
  // 布洛妮娅天赋：普攻后下次行动提前
  if(u.ch.id==='bronya'&&type==='basic'){
    const pct=lvMult(u,'talent','行动提前')||0.3;
    advanceAV(u,pct*100,'布洛妮娅·先人一步');
  }
  // 布洛妮娅 4件套 风套 (eagle) 终结技后拉条25%
  if(u.set4&&u.set4.eagle&&type==='ult') advanceAV(u,25,'翔鹰');
  // 信使4 终结技后全队加速
  if(u.set4&&u.set4.messenger&&type==='ult'){ S.allies.forEach(a=>{ if(a.alive) addE(a,{id:'messenger_spd',name:'信使',turns:1,mods:{spdPct:.12}}); }); }
  // 冰套4：终结技后暴伤+25% 2回合
  if(u.set4&&u.set4.hunter&&type==='ult') addE(u,{id:'hunter_cd',name:'猎人',turns:2,mods:{cd:.25}});
  // 雷套4：战技后攻击+20% 1回合
  if(u.set4&&u.set4.band&&type==='skill') addE(u,{id:'band_atk',name:'乐队',turns:1,mods:{atkPct:.20}});
  // 舞舞舞 终结技后全队拉条
  if(u.lc&&u.lc.name==='舞！舞！舞！'&&type==='ult'){ S.allies.forEach(a=>{ if(a.alive) advanceAV(a,(u.lcFx.ultTeamAdvance||0.16)*100,'舞！舞！舞！'); }); }
  // 过往未来/但战斗还未结束：装备者之外的下个行动我方目标增伤
  if(type==='skill'&&u.lc&&(u.lc.name==='过往未来'||u.lc.name==='但战斗还未结束')){
    const val=u.lcFx.nextDmg||0.16;
    const nxt=S.allies.filter(a=>a.alive&&a!==u).sort((a,b)=>a.av-b.av)[0];
    if(nxt) addE(nxt,{id:'lc_next',name:'下次行动增伤',turns:1,mods:{dmgAll:val}});
  }
  // 同一种心情：战技全队回能
  if(type==='skill'&&u.lc&&u.lc.name==='同一种心情'){ S.allies.forEach(a=>E.gainEnergy(a,u.lcFx.skillTeamEnergy||2.0)); }
  // 暖夜不会漫长：普攻或战技后全队回血
  if((type==='basic'||type==='skill')&&u.lc&&u.lc.name==='暖夜不会漫长'){
    S.allies.forEach(a=>{ if(a.alive) E.healUnit(u,a,a.maxHp*(u.lcFx.afterAtkTeamHealPct||0.02),{}); });
  }
  // 花火 岁时记：普攻额外能量（已加上）
  // 停云 驻晴：战技后自身速度+20% 1回合
  if(u.ch.id==='tingyun'&&type==='skill') addE(u,{id:'tingyun_spd',name:'驻晴',turns:1,mods:{spdPct:.20}});
  // 罗刹 战技触发次数重置
  if(u.ch.id==='natasha'&&type==='basic'&&u.eid>=6){ if(tgt&&tgt.alive) dealDamage(u,tgt,{scale:'maxHp',mult:.40,tag:'basic',canCrit:false,element:'physical'}); }
  // 三月七 护盾自动?
  // 布洛妮娅 E4: 风弱点普攻后追击
  if(u.ch.id==='bronya'&&u.eid>=4&&type==='basic'&&tgt&&tgt.alive&&(tgt.weak||[]).includes('wind')&&!u.marks.e4Used){
    u.marks.e4Used=true;
    dealDamage(u,tgt,{scale:'atk',mult:.80*2,tag:'counter',element:'wind'});
  }
  // 星神陨落：击破后增伤
}

function advanceAV(u,pct,src){
  if(!u.alive)return;
  const full=10000/u.spd;
  const before=u.av;
  u.av=Math.max(0,u.av-full*(pct/100));
  const moved=before-u.av;
  if(moved>0){
    S.log.push({t:'adv',src:src||'',tgt:u.name,pct});
    if(G.hooks&&G.hooks.event) G.hooks.event({type:'adv',target:u,pct});
  }
}
B.advanceAV=advanceAV;
function delayAV(u,pct,src){
  if(!u.alive)return;
  u.av+=10000/u.spd*(pct/100);
  S.log.push({t:'delay',src:src||'',tgt:u.name,pct});
  if(G.hooks&&G.hooks.event) G.hooks.event({type:'delay',target:u,pct});
}

/* 流萤 */
function actLiuying(u,type,tgt,ally,res){
  const S=G.engine.getS(); u.marks=u.marks||{};
  const eb=u.ch.skills, combust=!!u.marks.combust;
  const beCap=Math.min(3.6,u.breakEffect||0);
  if(type==='ult'){
    u.energy=0;
    u.marks.combust=true; u.marks.combustTurns=3; u.marks.alphaCount=0; u.marks.e2Used=false;
    // 弱点击破效率与击破易伤
    u.flags={breakEff:0};
    addE(u,{id:'firefly_combust',name:'完全燃烧',turns:3,noDec:true,mods:{spdFlat:Math.round(lvMult(u,'ult','速度提高')*1)||60}});
    // 行动提前100%
    advanceAV(u,100,'完全燃烧');
    addE(u,{id:'firefly_combust_be',name:'完全燃烧·击破',turns:99,noDec:true,mods:{be:.25}});
    // 倒计时单位
    const cd={uid:'countdown',side:'countdown',name:'完全燃烧倒计时',spd:70,av:10000/70,alive:true,owner:u.uid,buffs:[],marks:{}};
    const ex=S.units.find(x=>x.uid==='countdown'); if(ex){ex.alive=true;ex.av=10000/70;}
    else { S.units.push(cd); }
    S.log.push({t:'skill',src:u.name,name:'完全燃烧'});
    if(G.hooks&&G.hooks.event) G.hooks.event({type:'combust',target:u});
    return;
  }
  if(type==='basic'){
    if(combust){
      const m=lvMult(u,'ebasic','单体伤害');
      // 火弱点 & 击破伤害提高
      u.flags.fireflyUp=0.20;
      dmgAction(u,tgt,{scale:'atk',mult:m,tag:'ebasic',tough:15,element:'fire'});
      E.healUnit(u,u,u.maxHp*.20,{});
      if(u.ch.id==='liuying'&&u.eid>=2&&tgt&&tgt.alive&&!u.marks.e2Used&&tgt.tough<=0){/*handled in break*/}
    } else {
      dmgAction(u,tgt,{scale:'atk',mult:lvMult(u,'basic','单体伤害'),tag:'basic',tough:10,element:'fire'});
      E.gainEnergy(u,20); gainSP(1);
    }
    return;
  }
  if(type==='skill'){
    if(combust){
      const m=lvMult(u,'eskill','中心攻击倍率');
      const m2=lvMult(u,'eskill','扩散攻击倍率');
      const beAdd=Math.min(3.6,u.breakEffect||0);
      // 上弱点：主目标+相邻
      const adj=enemiesAdjacent(tgt);
      [tgt].concat(adj).forEach(e=>{ if(e&&e.alive){ if(!(e.weak||[]).includes('fire')) e.weak=(e.weak||[]).concat('fire');
        addE(e,{id:'ff_weak',name:'火弱点',turns:2,mods:{},weakFire:true}); } });
      u.flags.fireflyUp=0.20;
      dmgAction(u,tgt,{scale:'atk',mult:(0.2*beAdd+m),tag:'eskill',tough:30,element:'fire',fireflyUp:0.20});
      adj.forEach(e=>{ if(e&&e.alive) dmgAction(u,e,{scale:'atk',mult:(0.1*beAdd+m2),tag:'eskill',tough:15,element:'fire',fireflyUp:0.20}); });
      E.healUnit(u,u,u.maxHp*.25,{});
      if(u.eid>=1){ u.flags=u.flags||{}; u.flags.defIgnore=.15; }
      if(u.eid<1){ consumeSP(1); }
      // 超击破
      trySuperBreak(u,tgt,adj);
    } else {
      // 战技：消耗40%生命换能量，伤害，行动提前25%
      const cost=u.maxHp*0.40;
      if(u.hp-cost<1) u.hp=1; else u.hp-=cost;
      E.gainEnergy(u,u.maxEnergy*lvMult(u,'skill','能量恢复'));
      dmgAction(u,tgt,{scale:'atk',mult:lvMult(u,'skill','战技伤害'),tag:'skill',tough:20,element:'fire'});
      advanceAV(u,25,'天火轰击');
      consumeSP(1);
    }
    return;
  }
}
function enemiesAdjacent(tgt){
  const S=G.engine.getS();
  const list=S.enemies.filter(e=>e.alive);
  const i=list.indexOf(tgt);
  if(i<0)return [];
  return [list[i-1],list[i+1]].filter(Boolean);
}
function trySuperBreak(u,tgt,adj){
  // 流萤 额外能力2：击破特攻≥150%/300% → 削韧值转超击破 100%/150%
  const be=u.breakEffect||0;
  const mult=be>=3.0?1.5:(be>=1.5?1.0:0);
  if(!mult) return;
  const list=[tgt].concat(adj||[]);
  list.forEach(e=>{
    if(!e||!e.alive||e.tough>0)return;
    const toughVal=30;
    let dmg=Math.round(E.LV80_BREAK_BASE*(toughVal/10)*(1+be)*mult);
    let defIgnore=0;
    if(u.set4&&u.set4.ironcav&&be>=2.5) defIgnore+=.15;
    const dm=E.defMultOf(u,e,{defIgnore,defShred:u.defShred||0});
    const rm=E.resMultOf(e,'fire',u.resPen||0);
    dmg=Math.max(1,Math.round(dmg*dm*rm*(1+E.vulnOf(e))));
    e.hp-=dmg; S.totalDamage+=dmg;
    S.log.push({t:'super',src:u.name,tgt:e.name,dmg});
    if(G.hooks&&G.hooks.event) G.hooks.event({type:'dmg',target:e,dmg,crit:false,el:'fire',superBreak:true});
    if(e.hp<=0){e.hp=0;e.alive=false;S.log.push({t:'die',name:e.name,uid:e.uid});}
  });
  if(u.eid>=2&&tgt&&tgt.tough<=0&&!u.marks.e2Used){ u.extra=(u.extra||0)+1; u.marks.e2Used=true; }
}

/* 镜流 */
function actJingliu(u,type,tgt,ally,res){
  const S=G.engine.getS(); u.marks=u.marks||{};
  const tian=!!u.marks.tian;
  if(type==='ult'){
    u.energy=0;
    const m=lvMult(u,'ult','单体伤害'), m2=lvMult(u,'ult','扩散伤害');
    dmgAction(u,tgt,{scale:'maxHp',mult:m,tag:'ult',tough:20,element:'ice'});
    enemiesAdjacent(tgt).forEach(e=>{ if(e.alive) dmgAction(u,e,{scale:'maxHp',mult:m2,tag:'ult',tough:10,element:'ice'}); });
    if(u.eid>=1){ addE(u,{id:'jl_e1',name:'月犯天关',turns:1,mods:{cd:.36}}); dmgAction(u,tgt,{scale:'maxHp',mult:.80,tag:'ult',canCrit:true,element:'ice'}); }
    if(u.eid>=2) u.marks.nextEskillUp=.80;
    gainShuo(u,1);
    return;
  }
  if(type==='basic'){
    dmgAction(u,tgt,{scale:'maxHp',mult:0.25+(u.lv.basic-1)*0.05,tag:'basic',tough:10,element:'ice'});
    E.gainEnergy(u,20); gainSP(1);
    return;
  }
  if(type==='skill'){
    if(tian){
      // 寒川映月
      const m=lvMult(u,'eskill','单体伤害'), m2=lvMult(u,'eskill','扩散伤害');
      u.marks.tianHits=(u.marks.tianHits||0)+1;
      let bonus=1;
      if(u.eid>=2&&u.marks.nextEskillUp){ bonus*=1+u.marks.nextEskillUp; u.marks.nextEskillUp=0; }
      dmgAction(u,tgt,{scale:'maxHp',mult:m*bonus,tag:'eskill',tough:20,element:'ice'});
      enemiesAdjacent(tgt).forEach(e=>{ if(e.alive) dmgAction(u,e,{scale:'maxHp',mult:m2*bonus,tag:'eskill',tough:10,element:'ice'}); });
      E.gainEnergy(u,30+8);
      // 消耗队友5%生命
      S.allies.forEach(a=>{ if(a!==u&&a.alive){ const d=a.maxHp*.05; if(a.hp-d>1){a.hp-=d; addYuese(u);
        S.allies.forEach(x=>{ if(x.alive&&x.lcFx&&x.lcFx.moonEclipse) x.marks.eclipse=Math.min(3,(x.marks.eclipse||0)+1); }); } } });
      // 消耗1层朔望
      u.marks.shuo=(u.marks.shuo||0)-1;
      if(u.marks.shuo<=0){ exitTian(u); }
      if(u.eid>=1){ addE(u,{id:'jl_e1',name:'月犯天关',turns:1,mods:{cd:.36}}); dmgAction(u,tgt,{scale:'maxHp',mult:.80,tag:'eskill',canCrit:true,element:'ice'}); }
      if(u.eid>=6&&u.flags){ u.flags.resPen=.30; }
    } else {
      // 无罅飞光
      dmgAction(u,tgt,{scale:'maxHp',mult:lvMult(u,'skill','单体伤害'),tag:'skill',tough:20,element:'ice'});
      E.gainEnergy(u,20+15);
      gainShuo(u,1);
      consumeSP(1);
    }
    return;
  }
}
function gainShuo(u,n){
  const cap=u.eid>=6?5:4;
  let cur=u.marks.shuo||0;
  u.marks.shuo=cur+n;
  if(u.marks.shuo>=2&&!u.marks.tian){
    u.marks.tian=true;
    u.marks.shuo=Math.min(cap,u.marks.shuo+1+(u.eid>=6?2:0));
    u.marks.yuese=0;
    addE(u,{id:'jl_tian',name:'转魄',turns:99,noDec:true,mods:{cr:lvMult(u,'talent','暴击率提高')||0.5}});
    advanceAV(u,100,'转魄');
    S.log.push({t:'skill',src:u.name,name:'进入【转魄】'});
    if(G.hooks&&G.hooks.event) G.hooks.event({type:'tian',target:u});
  }
  if(u.marks.shuo>cap){ u.marks.shuo=cap; u.flags=Object.assign(u.flags||{},{defIgnore:.25}); }
  if(u.marks.shuo>=cap){ u.flags=Object.assign(u.flags||{},{defIgnore:.25}); }
}
function addYuese(u){
  if(!u.marks.tian)return;
  const max=u.eid>=4?5:5;
  u.marks.yuese=Math.min(5,(u.marks.yuese||0)+1);
  // 更新 cd buff
  let b=u.buffs.find(x=>x.id==='jl_yuese');
  const per=(lvMult(u,'talent','每层暴击伤害提高')||0.44)*(u.eid>=4?1.2:1);
  if(!b) addE(u,{id:'jl_yuese',name:'月色',turns:99,noDec:true,mods:{cd:per*(u.marks.yuese)}});
  else { b.mods={cd:per*u.marks.yuese}; E.recalc(u); }
}
function exitTian(u){
  u.marks.tian=false; u.marks.yuese=0; u.marks.shuo=0;
  u.buffs=u.buffs.filter(b=>b.id!=='jl_tian'&&b.id!=='jl_yuese');
  E.recalc(u);
  S.log.push({t:'skill',src:u.name,name:'退出【转魄】'});
}
B.addYuese=addYuese;

/* 花火 */
function actSparkle(u,type,tgt,ally,res){
  const S=G.engine.getS(); u.marks=u.marks||{};
  if(type==='basic'){
    dmgAction(u,tgt,{scale:'atk',mult:lvMult(u,'basic','单体伤害'),tag:'basic',tough:10,element:'quantum'});
    E.gainEnergy(u,30);
    gainSP(1);
    return;
  }
  if(type==='skill'){
    // 梦游鱼
    const cdPct=lvMult(u,'skill','暴击伤害'), flat=lvMult(u,'skill','固定数值');
    let cdVal=cdPct*u.critDmg+flat;
    if(u.eid>=6) cdVal+=0.30*u.critDmg;
    const dur=2;
    const targets=[ally];
    if(u.eid>=6&&u.marks.mysteryAll) S.allies.forEach(a=>{ if(a.alive&&a!==ally&&a.buffs.find(b=>b.id==='mystery')) targets.push(a); });
    targets.forEach(a=>{
      a.buffs=a.buffs.filter(b=>b.id!=='sparkle_cd');
      addE(a,{id:'sparkle_cd',name:'梦游鱼',turns:dur,source:'sparkle',mods:{cd:cdVal},desc:'暴击伤害+'+Math.round(cdVal*100)+'%'});
      if(a!==u) advanceAV(a,50,'梦游鱼');
      if(u.eid<6&&a!==u) advanceAV(a,0,''); // no-op
      // 夜想曲：持有战技cd效果 → 抗性穿透+10%
    });
    // 夜想曲：全队攻击+45% 已作为常驻?
    E.gainEnergy(u,30);
    consumeSP(1);
    // E1: 持有谜诡 攻击+40%、速度+15%
    if(u.eid>=1){ S.allies.forEach(a=>{ if(a.alive&&a.buffs.find(b=>b.id==='mystery')) addE(a,{id:'sparkle_e1',name:'悬置怀疑',turns:2,mods:{atkPct:.40,spdPct:.15}}); }); }
    return;
  }
  if(type==='ult'){
    u.energy=0;
    // 恢复6(+1 E4)点
    let gain=6+(u.eid>=4?1:0);
    const before=S.sp;
    S.sp=Math.min(S.spMax,S.sp+gain);
    const overflow=Math.max(0,before+gain-S.spMax);
    u.marks.recordSp=Math.min(10,overflow);
    S.allies.forEach(a=>{ if(a.alive){ addE(a,{id:'mystery',name:'谜诡',turns:3,mods:{}}); } });
    // 全队 sp 消耗时记录
    S.spAfterTurn=true;
    // 彩焰
    gainSP(0);
    u.marks.spGainCount=(u.marks.spGainCount||0)+gain;
    if(u.lc&&u.lc.name==='游戏尘寰'){ let st=(u.marks.colorFlame||0)+gain; if(st>=4){ st-=4; u.marks.maskTurns=4; } u.marks.colorFlame=st; }
    addE(u,{id:'mystery',name:'谜诡',turns:3,mods:{}});
    E.gainEnergy(u,5);
    return;
  }
}
B.sparkleOnTurnEnd=function(u){};

/* 罗刹 */
function actLuocha(u,type,tgt,ally,res){
  const S=G.engine.getS(); u.marks=u.marks||{};
  if(type==='basic'){
    dmgAction(u,tgt,{scale:'atk',mult:lvMult(u,'basic','单体伤害'),tag:'basic',tough:10,element:'imaginary'});
    E.gainEnergy(u,20); gainSP(1);
    return;
  }
  if(type==='skill'){
    const amt=lvMult(u,'skill','回复生命值')*u.atk;
    let amt2=u.atk*0.60+800;
    const real=E.healUnit(u,ally,amt2,{});
    if(u.eid>=2){
      if(ally.hp/ally.maxHp<0.5){ /* heal 30% more */ if(u.eid>=2){} }
      else shieldAlly(u,ally,u.atk*.18+240,2);
    }
    u.marks.white=(u.marks.white||0)+1;
    checkField(u);
    E.gainEnergy(u,30); consumeSP(1);
    return;
  }
  if(type==='ult'){
    u.energy=0;
    S.enemies.forEach(e=>{ if(e.alive){ e.buffs=e.buffs.filter(b=>!b.source||b.source==='break'); } });
    S.enemies.forEach(e=>{ if(e.alive) dmgAction(u,e,{scale:'atk',mult:lvMult(u,'ult','全体伤害'),tag:'ult',tough:20,element:'imaginary'}); });
    u.marks.white=(u.marks.white||0)+1;
    if(u.eid>=6){ S.enemies.forEach(e=>{ if(e.alive) addE(e,{id:'luocha_e6',name:'皆归尘土',turns:2,mods:{}}); }); S.enemies.forEach(e=>{ if(e.alive) e.resDown=0.20; }); }
    checkField(u);
    return;
  }
}
function checkField(u){
  if((u.marks.white||0)>=2){
    u.marks.white=0; u.marks.fieldTurns=2;
    S.field.luocha=true;
    S.log.push({t:'skill',src:u.name,name:'展开结界'});
    if(G.hooks&&G.hooks.event) G.hooks.event({type:'field',target:u});
    if(u.eid>=4) S.enemies.forEach(e=>{ if(e.alive) addE(e,{id:'weak_aura',name:'虚弱',turns:2,mods:{}}); });
  }
}

/* 布洛妮娅 */
function actBronya(u,type,tgt,ally,res){
  const S=G.engine.getS(); u.marks=u.marks||{};
  if(type==='basic'){
    dmgAction(u,tgt,{scale:'atk',mult:lvMult(u,'basic','单体伤害'),tag:'basic',tough:10,element:'wind',cr:1});
    E.gainEnergy(u,20); gainSP(1);
    return;
  }
  if(type==='skill'){
    const dmgUp=lvMult(u,'skill','伤害提高')||0.66;
    // 解负面
    ally.buffs=ally.buffs.filter(b=>!(b.control||b.debuff));
    addE(ally,{id:'bronya_dmg',name:'作战再部署',turns:u.eid>=6?2:1,mods:{dmgAll:dmgUp}});
    advanceAV(ally,100,'作战再部署');
    if(ally!==u){ /* 立即行动标志 */ ally.advanceToNow=true; }
    if(u.eid>=1&&!u.marks.e1Cd){ u.marks.e1Cd=2; if(Math.random()<0.5) gainSP(1); }
    if(u.eid>=2){ addE(ally,{id:'bronya_spd',name:'快速行军',turns:1,mods:{spdPct:.30}}); }
    E.gainEnergy(u,30); consumeSP(1);
    return;
  }
  if(type==='ult'){
    u.energy=0;
    const atkUp=lvMult(u,'ult','攻击力提高')||0.55;
    const cdUp=u.critDmg*0.16+0.16;
    S.allies.forEach(a=>{ if(a.alive) addE(a,{id:'bronya_ult',name:'贝洛伯格进行曲',turns:2,mods:{atkPct:atkUp,cd:cdUp}}); });
    return;
  }
}

/* 停云 */
function actTingyun(u,type,tgt,ally,res){
  const S=G.engine.getS(); u.marks=u.marks||{};
  if(type==='basic'){
    dmgAction(u,tgt,{scale:'atk',mult:lvMult(u,'basic','单体伤害')*1.4,tag:'basic',tough:10,element:'lightning'});
    E.gainEnergy(u,20); gainSP(1);
    // 天赋：敌方受到停云攻击后，赐福目标附加伤害
    S.allies.forEach(a=>{ if(a.alive&&a.buffs.find(b=>b.id==='tingyun_bless')&&tgt&&tgt.alive){ const ex=Math.round(a.atk*0.60); tgt.hp-=ex; S.totalDamage+=ex; S.log.push({t:'dmg',src:'紫电扶摇',tgt:tgt.name,dmg:ex,el:'lightning'}); if(tgt.hp<=0){tgt.hp=0;tgt.alive=false;S.log.push({t:'die',name:tgt.name,uid:tgt.uid});} } });
    return;
  }
  if(type==='skill'){
    const atkUp=lvMult(u,'skill','攻击力提高')||0.50;
    const cap=u.atk*(lvMult(u,'skill','攻击力提高上限')||0.25);
    const val=Math.min(u.atk*0.50, u.atk*0.25);
    // 移除旧赐福
    S.allies.forEach(a=>{ a.buffs=a.buffs.filter(b=>b.id!=='tingyun_bless'); E.recalc(a); });
    addE(ally,{id:'tingyun_bless',name:'赐福',turns:3,source:'tingyun',mods:{atkPct:atkUp},desc:'攻击力+50%'});
    ally.marks.blessCap=cap;
    E.gainEnergy(u,30); consumeSP(1);
    return;
  }
  if(type==='ult'){
    u.energy=0;
    const e=50+(u.eid>=6?10:0);
    E.gainEnergy(ally,e);
    addE(ally,{id:'tingyun_ult',name:'庆云光覆仪祷',turns:2,mods:{dmgAll:lvMult(u,'ult','伤害提高')||0.50}});
    if(u.eid>=1&&ally.buffs.find(b=>b.id==='tingyun_bless')) addE(ally,{id:'tingyun_e1',name:'春风得意',turns:1,mods:{spdPct:.20}});
    return;
  }
}

/* 娜塔莎 */
function actNatasha(u,type,tgt,ally,res){
  const S=G.engine.getS(); u.marks=u.marks||{};
  if(type==='basic'){
    dmgAction(u,tgt,{scale:'atk',mult:lvMult(u,'basic','单体伤害'),tag:'basic',tough:10,element:'physical'});
    E.gainEnergy(u,20); gainSP(1);
    return;
  }
  if(type==='skill'){
    const amt=u.maxHp*lvMult(u,'skill','立即回复量')+280;
    E.healUnit(u,ally,amt,{});
    ally.buffs=ally.buffs.filter(b=>!b.debuff&&!b.control);
    addE(ally,{id:'natasha_hot',name:'持续回复',turns:3,init:false,mods:{}});
    ally.marks.hotDmg=u.maxHp*lvMult(u,'skill','持续回复量')+192;
    ally.marks.hotSrc=u.uid;
    E.gainEnergy(u,30); consumeSP(1);
    return;
  }
  if(type==='ult'){
    u.energy=0;
    const amt=u.maxHp*lvMult(u,'ult','全体回复量')+368;
    S.allies.forEach(a=>{ if(a.alive) E.healUnit(u,a,amt,{isUlt:true}); });
    if(u.eid>=2){ S.allies.forEach(a=>{ if(a.alive&&a.hp/a.maxHp<=0.3) { addE(a,{id:'natasha_hot',name:'持续回复',turns:1,mods:{}}); a.marks.hotDmg=u.maxHp*.06+160; a.marks.hotSrc=u.uid; } }); }
    return;
  }
}

/* 三月七 */
function actMarch7(u,type,tgt,ally,res){
  const S=G.engine.getS(); u.marks=u.marks||{};
  if(type==='basic'){
    dmgAction(u,tgt,{scale:'atk',mult:lvMult(u,'basic','单体伤害'),tag:'basic',tough:10,element:'ice'});
    E.gainEnergy(u,20); gainSP(1);
    return;
  }
  if(type==='skill'){
    const amt=u.def*lvMult(u,'skill','护盾盾量')+760;
    ally.buffs=ally.buffs.filter(b=>!b.debuff&&!b.control);
    shieldAlly(u,ally,amt,4);
    if(ally.hp/ally.maxHp>=0.3) addE(ally,{id:'march_taunt',name:'吸引攻击',turns:4,mods:{taunt:1}});
    E.gainEnergy(u,30); consumeSP(1);
    return;
  }
  if(type==='ult'){
    u.energy=0;
    const m=lvMult(u,'ult','全体伤害');
    let frozen=0;
    S.enemies.forEach(e=>{ if(e.alive){ const r=dmgAction(u,e,{scale:'atk',mult:m,tag:'ult',tough:20,element:'ice',canCrit:false}); if(e.alive&&Math.random()<0.65){ addE(e,{id:'frozen',name:'冻结',turns:1,mods:{},control:true}); frozen++; } } });
    if(u.eid>=1) E.gainEnergy(u,frozen*6);
    return;
  }
}

/* 我方回合开始：HoT、圣骑、月色、花火等 */
B.turnStart=function(u){
  const S=G.engine.getS();
  if(!u||!u.alive) return;
  u.marks=u.marks||{};
  if(u.side==='ally'){
    if(u.marks.hotDmg){
      const src=S.allies.find(x=>x.uid===u.marks.hotSrc&&x.alive);
      E.healUnit(src,u,u.marks.hotDmg,{});
      const b=u.buffs.find(x=>x.id==='natasha_hot');
      if(b){ } else { u.marks.hotDmg=0;u.marks.hotSrc=null; }
    }
    if(u.ch.id==='tingyun') E.gainEnergy(u,5);
    // 每回合重置 制式/花火 状态
    S.allies.forEach(a=>{ if(a.ch&&a.ch.id==='sparkle'){ a.marks.e1Cd=Math.max(0,(a.marks.e1Cd||0)-1); } });
    if(u.ch.id==='bronya') u.marks.e4Used=false;
    if(u.ch.id==='march7') u.marks.counterUsed=0;
    if(u.ch.id==='liuying') u.marks.e2Used=false;
    if(u.ch.id==='luocha'&&u.marks.fieldTurns>0){ u.marks.fieldTurns--; if(u.marks.fieldTurns===0){ S.field.luocha=false; S.log.push({t:'skill',src:u.name,name:'结界消失'}); } }
    // 花火 幻相/谜诡持续时间
  }
  if(u.side==='enemy'){
    // 易伤/灼烧等在 beginTurn 处理
  }
};
B.turnEnd=function(u){
  const S=G.engine.getS();
  if(!u||!u.alive)return;
  // 花火 战技 幻相等层数自然过期
  const sp=S.allies.find(x=>x.ch.id==='sparkle'&&x.alive);
  if(sp){
    if(sp.marks.mirageTurns!=null){ sp.marks.mirageTurns--; if(sp.marks.mirageTurns<=0){ sp.marks.mirage=0; sp.marks.mirageTurns=null; } }
  }
  // 花火 终结技记录的战技点：回合结束后补
  if(sp&&sp.marks.recordSp>0&&S.sp<S.spMax){
    const add=Math.min(sp.marks.recordSp,S.spMax-S.sp);
    S.sp+=add; sp.marks.recordSp-=add;
  }
  if(u.side==='ally'&&u.advanceToNow){ u.advanceToNow=false; }
  // 布洛妮娅 战技 立即行动：回合结束不消耗
  B.endTurn(u);
  if(u.ch&&u.ch.id==='liuying'&&u.marks.combust){
    u.marks.combustTurns--;
    if(u.marks.combustTurns<=0){ exitCombust(u); }
  }
};
function exitCombust(u){
  u.marks.combust=false;
  u.buffs=u.buffs.filter(b=>b.id!=='firefly_combust'&&b.id!=='firefly_combust_be');
  const cd=S.units.find(x=>x.uid==='countdown'); if(cd) cd.alive=false;
  E.recalc(u);
  S.log.push({t:'skill',src:u.name,name:'解除完全燃烧'});
  if(G.hooks&&G.hooks.event) G.hooks.event({type:'combustEnd',target:u});
}
B.exitCombust=exitCombust;

/* 回合开始（含dot与HoT） */
B.onUnitTurnStart=function(u){
  const S=G.engine.getS();
  if(!u||!u.alive) return {skip:true};
  // 持续伤害
  u.buffs.slice().forEach(b=>{
    if(b.dot&&b.dotDmg){
      const d=Math.round(b.dotDmg);
      u.hp-=d; S.log.push({t:'dot',name:b.name,tgt:u.name,dmg:d});
      if(G.hooks&&G.hooks.event) G.hooks.event({type:'dot',target:u,dmg:d,name:b.name});
    }
  });
  if(u.hp<=0){ u.hp=0; u.alive=false; u.buffs=[]; S.log.push({t:'die',name:u.name,uid:u.uid}); B.checkEnd(); return {skip:true,dead:true}; }
  B.turnStart(u);
  const ctrl=u.buffs.find(b=>b.control);
  if(ctrl){ if(G.hooks&&G.hooks.event) G.hooks.event({type:'skip',target:u,reason:ctrl.name}); return {skip:true,control:true}; }
  return {skip:false};
};

/* 敌人 AI */
B.enemyAct=function(u){
  const S=G.engine.getS();
  const targets=S.allies.filter(a=>a.alive);
  if(!targets.length){ B.checkEnd(); return null; }
  // 嘲讽
  let taunt=targets.filter(a=>a.buffs.find(b=>b.id==='march_taunt'));
  const pool=taunt.length?taunt:targets;
  const tgt=pick(pool);
  const el=u.el;
  const mult=(u.ai==='boss'&&Math.random()<0.35)?2.0:1.0;
  const tough=mult*10;
  // 伤害：按防御减伤（简化：防御公式）
  const def=E.defMultOf(u,tgt,{});
  let dmg=Math.round(u.atk*mult*def*(1+ E.vulnOf(tgt) ));
  // 减伤：朗道/我们是地火/流萤天赋
  const dr=tgt.buffs.filter(b=>b.mods&&b.mods.dmgTaken<0).reduce((s,b)=>s+b.mods.dmgTaken,0);
  dmg=Math.round(dmg*(1+dr));
  if(tgt.ch&&tgt.ch.id==='liuying'){ const reduce=Math.min(0.40,(1-tgt.hp/tgt.maxHp)*0.40); dmg=Math.round(dmg*(1-reduce)); }
  // 护盾吸收
  if(tgt.shield>0){ const ab=Math.min(tgt.shield,dmg); tgt.shield-=ab; dmg-=ab; }
  tgt.hp-=dmg;
  S.log.push({t:'edmg',src:u.name,tgt:tgt.name,dmg});
  if(G.hooks&&G.hooks.event) G.hooks.event({type:'dmg',target:tgt,dmg,crit:false,el,enemy:true});
  // 镜流 月色
  const jl=S.allies.find(x=>x.ch.id==='jingliu'&&x.alive);
  if(jl&&tgt.alive){ addYuese(jl); }
  // 光锥：此身为剑【月蚀】队友受击/消耗生命后叠层
  S.allies.forEach(a=>{ if(a.alive&&a.lcFx&&a.lcFx.moonEclipse) a.marks.eclipse=Math.min(3,(a.marks.eclipse||0)+1); });
  // 光锥：无可取代的东西 受击回复+增伤
  if(tgt.alive&&tgt.lc&&tgt.lc.name==='无可取代的东西'&&!tgt.marks.lcHitTurn){
    tgt.marks.lcHitTurn=1;
    E.healUnit(tgt,tgt,tgt.atk*(tgt.lcFx.killHeal||0.08),{});
    addE(tgt,{id:'lc_unc',name:'无可取代',turns:1,mods:{dmgAll:tgt.lcFx.killDmg||0.24}});
  }
  // 光锥：宇宙市场趋势 受击灼烧
  if(tgt.alive&&tgt.lc&&tgt.lc.name==='宇宙市场趋势'&&Math.random()<0.6&&u.alive&&u.side==='enemy'){
    if(!u.buffs.find(b=>b.id==='lc_burn')) addE(u,{id:'lc_burn',name:'灼烧',turns:2,dot:true,dotDmg:Math.round(tgt.def*(tgt.lcFx.burnOnHit||0.40)),source:'lc'});
  }
  // 制胜的瞬间 受击后防御额外提高
  if(tgt.alive&&tgt.lc&&tgt.lc.name==='制胜的瞬间'){ addE(tgt,{id:'lc_win',name:'制胜',turns:1,mods:{defPct:tgt.lcFx.defPct||0.24}}); }
  // 三月七 反击
  const m=S.allies.find(x=>x.ch.id==='march7'&&x.alive);
  if(m&&tgt.shield>0){ m.marks.counterUsed=m.marks.counterUsed||0; const maxC=m.eid>=4?3:2; if(m.marks.counterUsed<maxC){ m.marks.counterUsed++; dealDamage(m,u,{scale:'atk',mult:(lvMult(m,'talent','反击伤害')||1.0),tag:'counter',tough:10,element:'ice'}); } }
  // 娜塔莎 E1/E4
  if(tgt.ch&&tgt.ch.id==='natasha'){ if(tgt.eid>=4) E.gainEnergy(tgt,5); if(tgt.eid>=1&&!tgt.marks.n1&&tgt.hp/tgt.maxHp<=0.3){ tgt.marks.n1=true; E.healUnit(tgt,tgt,tgt.maxHp*.15+400,{}); } }
  if(tgt.hp<=0){ tgt.hp=0; tgt.alive=false; tgt.buffs=[]; S.log.push({t:'die',name:tgt.name,uid:tgt.uid}); }
  // 罗刹 自动战技（50%）
  const lc=S.allies.find(x=>x.ch.id==='luocha'&&x.alive);
  if(lc&&tgt.alive&&tgt.hp/tgt.maxHp<=0.5&&(lc.marks.autoCd||0)<=0){
    lc.marks.autoCd=2;
    E.healUnit(lc,tgt,lc.atk*0.60+800,{});
    lc.marks.white=(lc.marks.white||0)+1; checkField(lc);
  }
  if(u.ai==='boss'&&Math.random()<0.3){ // 上负面
    addE(tgt,{id:'boss_debuff',name:'侵蚀',turns:2,mods:{dmgTaken:.10},debuff:true});
  }
  B.checkEnd();
  return dmg;
};

/* 自动战斗AI */
B.autoAction=function(u){
  const S=G.engine.getS();
  if(!u.alive)return null;
  const id=u.ch.id;
  const enemies=S.enemies.filter(e=>e.alive);
  if(!enemies.length)return null;
  // 优先终结技
  if(u.energy>=u.maxEnergy){
    if(id==='natasha'||id==='luocha'){ if(S.allies.some(a=>a.hp/a.maxHp<0.55)) return {type:'ult',target:null,ally:u.uid}; }
    if(id==='sparkle'||id==='bronya'||id==='tingyun') return {type:'ult',target:null,ally:S.allies.reduce((b,a)=>(a.atk>b.atk?a:b),S.allies[0]).uid};
    return {type:'ult',target:enemies[0].uid,ally:u.uid};
  }
  if(id==='march7'){ const low=S.allies.reduce((b,a)=>(a.hp/a.maxHp<b.hp/b.maxHp?a:b)); if(low.shield<=0&&S.sp>0) return {type:'skill',target:enemies[0].uid,ally:low.uid}; }
  if(id==='natasha'||id==='luocha'){ const low=S.allies.reduce((b,a)=>(a.hp/a.maxHp<b.hp/b.maxHp?a:b)); if(low.alive&&low.hp/low.maxHp<0.6&&S.sp>0) return {type:'skill',target:enemies[0].uid,ally:low.uid}; }
  if(id==='sparkle'){ const tgt=S.allies.reduce((b,a)=>(a.atk>b.atk&&a!==u?a:b),S.allies[0]); if(S.sp>0&&tgt!==u) return {type:'skill',target:enemies[0].uid,ally:tgt.uid}; }
  if(id==='bronya'){ const tgt=S.allies.reduce((b,a)=>(a.atk>b.atk&&a!==u?a:b),S.allies[0]); if(S.sp>0&&tgt!==u) return {type:'skill',target:enemies[0].uid,ally:tgt.uid}; }
  if(id==='tingyun'){ const tgt=S.allies.reduce((b,a)=>(a.atk>b.atk&&a!==u?a:b),S.allies[0]); if(S.sp>0) return {type:'skill',target:enemies[0].uid,ally:tgt.uid}; }
  if(id==='jingliu'){ if(u.marks.tian) return {type:'skill',target:enemies[0].uid,ally:u.uid}; if(S.sp>0) return {type:'skill',target:enemies[0].uid,ally:u.uid}; }
  if(id==='liuying'){
    if(u.marks.combust){ if(u.eid>=1||S.sp>=1) return {type:'skill',target:enemies[0].uid,ally:u.uid}; return {type:'basic',target:enemies[0].uid,ally:u.uid}; }
    if(u.energy>=u.maxEnergy-1e-6) return {type:'ult',target:enemies[0].uid,ally:u.uid};
    if(S.sp>=1) return {type:'skill',target:enemies[0].uid,ally:u.uid};
    return {type:'basic',target:enemies[0].uid,ally:u.uid};
  }
  if(S.sp>=1) return {type:'skill',target:enemies[0].uid,ally:u.uid};
  return {type:'basic',target:enemies[0].uid,ally:u.uid};
};

/* 描述每角色技能（给UI显示） */
B.skillMeta=function(u){
  const S=G.engine.getS();
  const list=[];
  const id=u.ch.id;
  const mk=(type,name,desc,extra)=>{ list.push(Object.assign({type,name,desc},extra||{})); };
  const base={type:'basic',name:skillName(u,'basic'),desc:u.ch.skills.basic.desc.split('\n')[0]};
  list.push(base);
  list.push({type:'skill',name:skillName(u,'skill'),desc:(u.ch.id==='liuying'&&u.marks.combust?u.ch.skills.eskill.desc:u.ch.skills.skill.desc).split('\n')[0]});
  list.push({type:'ult',name:u.ch.skills.ult.name,desc:u.ch.skills.ult.desc.split('\n')[0]});
  return list;
};
B.lvMult=lvMult;
})();
