/* 新角色（3.0~4.8）通用机制引擎 + 新光锥 hooks + 新遗器 hooks
   挂载到 window.GAME.battle (B) 与 window.GAME.engine (E) */
(function(){
  const G=window.GAME=window.GAME||{}, D=G.DATA, E=G.engine, B=G.battle;
  if(!E||!B){ console.error('roles.js requires core.js & battle.js loaded first'); return; }
  const OLD_IDS=['liuying','jingliu','sparkle','luocha','bronya','tingyun','natasha','march7'];
  function S(){ return E.getS(); }
  function aliveEnemies(){ const s=S(); return s?s.enemies.filter(e=>e.alive):[]; }
  function aliveAllies(){ const s=S(); return s?s.allies.filter(a=>a.alive):[]; }
  function rand(a){ a=a&&a.length?a:[null]; return a[Math.floor(Math.random()*a.length)]; }
  function adj(tgt){ const s=S(); if(!tgt||!tgt.side||tgt.side!=='enemy') return [tgt,null,null]; const i=s.enemies.indexOf(tgt); return [tgt, s.enemies[i-1], s.enemies[i+1]]; }
  function adjAlive(tgt){ return adj(tgt).filter(x=>x&&x.alive); }

  /* ---------- 数值提取 ---------- */
  // 从技能描述按序提取数值对 "A%/B%" 或 "A/B"（支持 6.0%/12.0%），返回按等级插值的小数（非百分号则原数）
  const pairCache={};
  function descPairs(sk){
    if(!sk||!sk.desc) return [];
    if(pairCache[sk.name+sk.desc.length]) return pairCache[sk.name+sk.desc.length];
    const out=[];
    const re=/(\d+(?:\.\d+)?)\s*%?\s*(?:\/|\/)\s*(\d+(?:\.\d+)?)(\s*%)?/g;
    let m;
    while((m=re.exec(sk.desc))){
      const after=sk.desc.slice(re.lastIndex,re.lastIndex+2);
      const isPct = m[3] ? true : after.startsWith('%');
      const pct = isPct || m[0].indexOf('%')>=0;
      let a=parseFloat(m[1]), b=parseFloat(m[2]);
      // 处理 "120%240%" 漏斜杠的文本
      out.push({a:a,b:b,pct:pct,at:m.index});
    }
    pairCache[sk.name+sk.desc.length]=out;
    return out;
  }
  function skLv(u,type){ return Math.min(15,Math.max(1,(u.lv&&u.lv[type])||1)); }
  // pairN: 第 n 个档位对（0起），返回比率（若 pct）或数值
  function pairN(u,type,n,forcePct){
    const sk=u.ch.skills[type]||u.ch.skills.skill;
    const ps=descPairs(sk);
    const p=ps[Math.min(n,ps.length-1)];
    if(!p) return 0;
    const maxLv=(type==='basic'?6:10);
    const lv=skLv(u,type);
    // 6级满普攻、10级满战技/天赋，15级终结技（此处按 lv/10 平滑插值到15级上限由 maxLv 决定）
    const cap=type==='basic'?6:10;
    const t=Math.min(1,Math.max(0,(lv-1)/(cap-1)));
    const val=p.a+(p.b-p.a)*t;
    const pct=(forcePct!=null)?forcePct:p.pct;
    return pct?val/100:val;
  }
  // 直接取技能 mults 第 idx 个键
  function mKey(u,type,idx){
    const sk=u.ch.skills[type]; if(!sk||!sk.mults) return 0;
    const ks=Object.keys(sk.mults); const k=ks[idx]; if(k==null) return 0;
    const arr=sk.mults[k]; if(!arr||arr[0]==null) return 0;
    const lv=skLv(u,type); const cap=(type==='basic'?6:10);
    const t=Math.min(1,Math.max(0,(lv-1)/(cap-1)));
    const a=arr[0], b=arr[Math.min(arr.length-1,cap-1)]||arr[arr.length-1];
    return (a+(b-a)*t)/100;
  }
  function skillMult(u,type,fallback){
    // 依次找 mults 里的伤害类值，否则解析描述第1个对，再兜底 fallback
    const sk=u.ch.skills[type]; if(!sk) return fallback||1;
    if(sk.mults){
      for(const k of Object.keys(sk.mults)){
        if(/伤害|攻击|生命/.test(k) && !/提高|降低|回复|恢复|减|防|抵抗|穿透/.test(k)){
          const v=mKey(u,type,Object.keys(sk.mults).indexOf(k)); if(v>0) return v;
        }
      }
    }
    const ps=descPairs(sk);
    if(ps.length){
      // 找第一个「伤害」前面的对
      const idx=sk.desc.indexOf('伤害');
      let pick=ps[0];
      for(const p of ps){ if(p.at<idx && idx>=0) pick=p; }
      const cap=type==='basic'?6:10; const t=Math.min(1,Math.max(0,(skLv(u,type)-1)/(cap-1)));
      const v=pick.a+(pick.b-pick.a)*t; return pick.pct?v/100:v/100;
    }
    return fallback||1;
  }
  function scaleOf(u,type){
    const sk=u.ch.skills[type]; if(!sk||!sk.desc) return 'atk';
    const d=sk.desc;
    if(/防御力的/.test(d)) return 'def';
    if(/生命上限的/.test(d) && !/攻击力的/.test(d)) return 'maxHp';
    if(/生命上限.*攻击力/.test(d) && d.indexOf('生命上限')<d.indexOf('攻击力')) return 'maxHp';
    return 'atk';
  }
  function hasE(u,n){ return (u.eid||0)>=n; }

  /* ---------- 附加伤害 / DOT / 真伤 / 超击破 ---------- */
  function pureExtra(att,tgt,amt,label,el){
    if(!tgt||!tgt.alive||amt<=0) return 0;
    const d=Math.max(1,Math.round(amt*(1+(att.dmgAll||0))*(1+E.vulnOf(tgt))));
    tgt.hp-=d; S().totalDamage=(S().totalDamage||0)+d;
    S().log.push({t:'dmg',src:att.name+(label?'·'+label:''),tgt:tgt.name,dmg:d,el:el||att.element});
    if(G.hooks&&G.hooks.event) G.hooks.event({type:'dmg',target:tgt,dmg:d,crit:false,el:el||att.element});
    onDamaged(att,tgt,d,true);
    if(tgt.hp<=0){ tgt.hp=0; tgt.alive=false; tgt.buffs=[]; S().log.push({t:'die',name:tgt.name,uid:tgt.uid}); }
    return d;
  }
  function addDot(att,tgt,kind){
    const names={wind:'风化',fire:'灼烧',lightning:'触电',physical:'裂伤'};
    const elMap={wind:'wind',fire:'fire',lightning:'lightning',physical:'physical'};
    if(!tgt||!tgt.alive) return;
    const mult=pairN(att,'talent',0)||0.2;
    const dotDmg=kind==='physical'?Math.min(tgt.maxHp*0.2, att.atk*mult):att.atk*mult;
    E.addBuff(tgt,{id:'dot_'+kind+'_'+att.uid,name:names[kind],turns:2,source:att.uid,mods:{},dot:true,dotDmg:Math.round(dotDmg*(1+(att.lcFx&&att.lcFx.dotDmg||0))),element:elMap[kind]});
  }
  function addWeak(tgt,el){
    if(!tgt||!tgt.alive) return;
    tgt.weak=tgt.weak||[];
    if(!tgt.weak.includes(el)){ tgt.weak.push(el); if(S().log) S().log.push({t:'skill',src:'',name:tgt.name+' 获得弱点',tgt:tgt.name}); }
  }
  function deal(att,tgt,opt){
    opt=opt||{};
    if(!tgt||!tgt.alive) return 0;
    if(!opt.element) opt=Object.assign({},opt,{element:att.element});
    const r=B.dmgAction(att,tgt,opt);
    const d=r&&r.dmg||0;
    onDamaged(att,tgt,d,false,opt);
    // 昔涟结界：额外真伤
    const cy=aliveAllies().find(a=>a.marks.cyField>0);
    if(cy && d>0 && !opt.noCy){
      const ratio=pairN(cy,'skill',0)||0.12;
      pureExtra(cy,tgt,d*ratio,'涟漪',cy.element);
    }
    // 缇宝结界：每个受击目标，对血量最高者附加伤害
    const tb=aliveAllies().find(a=>a.marks.tribbieField>0);
    if(tb && tgt.side==='enemy'){
      const tmax=aliveEnemies().sort((a,b)=>b.hp-a.hp)[0];
      if(tmax) pureExtra(tb,tmax,skillMult(tb,'ult',0.12)*0.4,'结界附加','quantum');
    }
    // 光锥钩
    lcAfterHit(att,tgt,d,opt);
    // 队友追伤触发型光锥/星魂
    return d;
  }
  function hitAll(att,mult,type,opt){
    aliveEnemies().forEach(e=>deal(att,e,Object.assign({scale:scaleOf(att,type),mult,tough:10,tag:type},opt||{})));
  }
  function hitBounce(att,times,mult,type,el){
    for(let i=0;i<times;i++){ const es=aliveEnemies(); if(!es.length) break; const e=rand(es); deal(att,e,{scale:scaleOf(att,type),mult,tag:type,tough:5,element:el||att.element}); }
  }
  function hitBlast(u,type,mMain,mAdj,opt){
    const tgt=opt&&opt.target||aliveEnemies()[0]; if(!tgt) return;
    const sc=scaleOf(u,type);
    deal(u,tgt,{scale:sc,mult:mMain,tag:type,tough:20},tgt);
    adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:sc,mult:mAdj!=null?mAdj:mMain*0.5,tag:type,tough:10},e); });
  }

  /* ---------- 忆灵 / 特殊召唤物 ---------- */
  // 简化忆灵：作为我方单位加入 units（side='ally'，isMemosprite=true，不给玩家手操，轮到它时自动行动）
  function summonSprite(owner,key,name,opt){
    opt=opt||{};
    const s=S();
    let sp=s.units.find(u=>u.isMemosprite&&u.marks.ownerUid===owner.uid&&u.spriteKey===key&&u.alive);
    if(sp){
      E.healUnit(owner,sp,sp.maxHp*0.5,{});
      return sp;
    }
    sp={
      uid:'m_'+key+'_'+owner.uid, side:'ally', isMemosprite:true, spriteKey:key, name:name,
      ch:{id:'_memo_'+key,name:name,element:owner.element,path:owner.path,skills:{basic:{name:name,desc:''},skill:{name:name,desc:''},ult:{name:name,desc:''}},minor:[]}, lvl:80, eid:0,
      element:owner.element, img:owner.img, maxHp:Math.round((opt.hp||owner.maxHp*0.6)), hp:0,
      atk:Math.round((opt.atk||owner.atk*0.8)), def:owner.def, spd:opt.spd||120, baseSpd:opt.spd||120,
      baseHpAll:Math.round((opt.hp||owner.maxHp*0.6)), baseAtkAll:Math.round((opt.atk||owner.atk*0.8)), baseDefAll:owner.def,
      critRate:owner.critRate, critDmg:owner.critDmg, dmgBonus:Object.assign({},owner.dmgBonus), dmgAll:owner.dmgAll||0, resPen:0, defShred:0, defIgnore:0,
      breakEffect:0, energyRegen:1, healBonus:owner.healBonus||0, energy:0, maxEnergy:100, buffs:[], av:0, alive:true, shield:0, shieldTurns:0,
      marks:{ownerUid:owner.uid}, lv:{basic:10,skill:10,ult:10,talent:10}, eid:0, lcFx:{}, lc:null, sideMemo:true
    };
    sp.hp=sp.maxHp;
    E.recalc(sp);
    sp.hp=sp.maxHp; sp.crBase=owner.crBase||0.05; sp.cdBase=owner.cdBase||0.5; E.recalc(sp); sp.hp=sp.maxHp;
    sp.av=10000/(sp.spd||100);
    s.allies.push(sp); s.units.push(sp);
    S().log.push({t:'skill',src:owner.name,name:'召唤 '+name});
    return sp;
  }
  function removeSprite(owner,key){
    const s=S();
    const sp=s.units.find(u=>u.isMemosprite&&u.marks.ownerUid===owner.uid&&u.spriteKey===key&&u.alive);
    if(sp){ sp.alive=false; sp.hp=0; S().log.push({t:'skill',src:owner.name,name:key+' 消失'}); onMemoGone(owner,sp); }
  }
  function onMemoGone(owner,sp){
    // 光锥 onMemospriteGone
    lcHooksFire('onMemospriteGone',owner,{target:sp});
  }

  /* ---------- 欢愉体系：笑点 / 好活当赏 / 欢愉度 ---------- */
  function joyLv(u){ // 欢愉度：基础50% + 欢愉命途加成 + buff
    let j=(u.joyPctBase||0.5)+(u.joyPct||0);
    (u.buffs||[]).forEach(b=>{ if(b.mods&&b.mods.joyPct) j+=b.mods.joyPct; });
    if(u.marks.joyPct) j+=u.marks.joyPct;
    return j;
  }
  function gainXiaodian(u,n){
    const s=S(); if(!s) return;
    s.xiaodian=(s.xiaodian||0)+n;
    s.totalXiaodian=(s.totalXiaodian||0)+n;
    // 银狼LV.999 隐藏分
    aliveAllies().forEach(a=>{ if(a.ch.id==='sw999'){ a.marks.hideScore=Math.min(300,(a.marks.hideScore||0)+n); syncSw999(a); } });
  }
  function gainHaohuo(u,n){
    const s=S(); if(!s) return;
    u.marks.haohuo=(u.marks.haohuo||0)+n;
    u.marks.haohuoTurns=99;
  }
  function syncSw999(u){
    const hs=u.marks.hideScore||0;
    const cr=Math.min(1, 0.05+hs*0.002);
    u.crBase=cr;
    if(cr>=1) u.cdBase=(u.cdBase||0.5)+ (hs-(1-0.05)/0.002)*0.004;
    E.recalc(u);
  }
  // 欢愉技：消耗好活当赏/笑点的一次爆发（自动触发或按钮）
  function joySkill(u,kind){
    const s=S(); const el=u.element;
    if(kind==='sw999'){
      const r=pairN(u,'ult',0)||1.2;
      hitAll(u,r*0.6,'skill',{element:el,tag:'joy'});
    } else if(kind==='sparxie'){
      deal(u,aliveEnemies()[0]||u,{scale:'atk',mult:1.5,tag:'skill'});
    }
  }

  /* ---------- 新角色行动实现 ---------- */
  // 表驱动 + 特判，覆盖 34 个新角色
  const NO_SKILL_COST={blade:1,mydei:1,sparxie:1};
  const TARGETS={
    aglaea:{basic:'enemy',skill:'self',ult:'self'},
    phainon:{basic:'enemy',skill:'enemy',ult:'self'},
    archer:{basic:'enemy',skill:'enemy',ult:'enemy'},
    ellen:{basic:'enemy',skill:'enemy',ult:'self'},
    theherta:{basic:'enemy',skill:'enemy',ult:'self'},
    danhengpt:{basic:'enemy',skill:'ally',ult:'self'},
    dahlia:{basic:'enemy',skill:'enemy',ult:'self'},
    evanescia:{basic:'enemy',skill:'enemy',ult:'self'},
    ashveil:{basic:'enemy',skill:'enemy',ult:'enemy'},
    hyacine:{basic:'enemy',skill:'self',ult:'self'},
    hysilens:{basic:'enemy',skill:'self',ult:'self'},
    sparxie:{basic:'enemy',skill:'self',ult:'self'},
    himekonova:{basic:'enemy',skill:'self',ult:'self'},
    gilgamesh:{basic:'enemy',skill:'enemy',ult:'self'},
    tbrem:{basic:'enemy',skill:'self',ult:'self'},
    cerydra:{basic:'enemy',skill:'ally',ult:'self'},
    tbela:{basic:'enemy',skill:'self',ult:'ally'},
    anaxa:{basic:'enemy',skill:'enemy',ult:'self'},
    saber:{basic:'enemy',skill:'enemy',ult:'self'},
    blade:{basic:'enemy',skill:'self',ult:'self'},
    tribbie:{basic:'enemy',skill:'self',ult:'self'},
    cipher:{basic:'enemy',skill:'enemy',ult:'enemy'},
    aventurine:{basic:'enemy',skill:'self',ult:'self'},
    mydei:{basic:'enemy',skill:'enemy',ult:'enemy'},
    castorice:{basic:'enemy',skill:'self',ult:'self'},
    cyrene:{basic:'enemy',skill:'self',ult:'self'},
    pearl:{basic:'enemy',skill:'self',ult:'ally'},
    evernight:{basic:'enemy',skill:'self',ult:'self'},
    rin:{basic:'enemy',skill:'enemy',ult:'enemy'},
    robin:{basic:'enemy',skill:'self',ult:'ally'},
    aha:{basic:'enemy',skill:'ally',ult:'self'},
    yaoguang:{basic:'enemy',skill:'self',ult:'self'},
    sw999:{basic:'enemy',skill:'self',ult:'self'},
    astra:{basic:'enemy',skill:'self',ult:'self'}
  };
  B.targetMapNew=TARGETS;

  function isSkillFree(u){
    if(u.marks.freeSkill){ u.marks.freeSkill=false; return true; }
    if(u.marks.skillNoCost) return true;
    if(NO_SKILL_COST[u.ch.id]) return true;
    if(u.ch.id==='saber'&&u.marks.ebasicReady) return false;
    return false;
  }
  function skillCost(u){
    if(isSkillFree(u)) return 0;
    const c=u.ch.skills.skill&&u.ch.skills.skill.cost;
    if(c==='-1') return 1;
    if(c==='0') return 0;
    const n=parseInt(c,10); return isNaN(n)?1:Math.max(0,n);
  }
  function canUseSkillNew(u){
    if(!u.alive) return false;
    if(u.ch.id==='archer'&&u.marks.skillCount>=5) return false;
    if(u.ch.id==='gilgamesh'&&u.marks.xq>0&&u.marks.xq<10) return false;
    if(u.ch.id==='aglaea'&&u.marks.supreme) return false;
    return S().sp>=skillCost(u);
  }
  B.canUseSkillNew=canUseSkillNew;
  B.isSkillFreeNew=isSkillFree;

  function lossHp(u,ratio,minOne){
    if(!u||!u.alive||u.maxHp<=0) return;
    const amt=u.maxHp*ratio;
    u.hp=Math.max(minOne?1:0, u.hp-amt);
    u.marks.lostTotal=(u.marks.lostTotal||0)+amt;
    onSelfLoseHp(u,amt);
    if(u.hp<=0){ u.hp=0; u.alive=false; S().log.push({t:'die',name:u.name,uid:u.uid}); }
  }
  function onSelfLoseHp(u,amt){
    // 遐蝶新蕊 / 光锥 冥花
    const cs=S().allies.find(a=>a.ch&&a.ch.id==='castorice'&&a.alive);
    if(cs && amt>0){
      cs.marks.xinRui=(cs.marks.xinRui||0)+amt;
      addBuffSame(cs,{id:'cs_rage',name:'殇',turns:3,mods:{dmgAll:pairN(cs,'talent',0)||0.1},stack:true,maxStacks:3});
    }
    if(u.ch&&u.ch.id==='mydei'){
      u.marks.mydeiCharge=(u.marks.mydeiCharge||0)+100*amt/u.maxHp;
      checkMydei(u);
    }
    lcHooksFire('onSelfLoseHp',u,{amount:amt});
  }

  function addBuffSame(u,b){
    E.addBuff(u,b);
    if(b.stack){ const ex=u.buffs.filter(x=>x.id===b.id); ex.forEach(x=>{ x.stacks=x.stacks||1; }); }
    E.recalc(u);
  }

  function genericAct(u,type,tgt,ally,res){
    u.marks=u.marks||{};
    const id=u.ch.id, el=u.element, s=S();
    tgt=(tgt&&tgt.alive)?tgt:(type==='skill'&&TARGETS[id]&&TARGETS[id].skill==='enemy'?aliveEnemies()[0]||tgt:u);
    ally=(ally&&ally.alive)?ally:u;
    if(type==='ult'){
      // 能量扣除（特殊能量上限角色直接扣 maxEnergy 或按数值）
      u.energy=Math.max(0,u.energy-u.maxEnergy);
      s.usedUlt=(s.usedUlt||0)+1;
      if(id==='cyrene') u.marks.lianyi=(u.marks.lianyi||0);
      ultLogic(u,tgt,ally);
      lcHooksFire('onUlt',u,{target:tgt,ally:ally,cost:u.maxEnergy});
      if(TARGETS[id].ult==='ally'||TARGETS[id].ult==='self') lcHooksFire('onUltAlly',u,{target:(TARGETS[id].ult==='ally'?ally:u)});
      if(u.ch.skills.ult&&u.ch.skills.ult.energy) E.gainEnergy(u,u.ch.skills.ult.energy||0);
    } else if(type==='skill'){
      const cost=skillCost(u);
      if(cost>0){ s.sp=Math.max(0,s.sp-cost); s.spSpentRound=(s.spSpentRound||0)+cost; onSpChange(u,cost); }
      // 技能自带能量（非默认30）：部分辅助技能量由配置给
      const se=u.ch.skills.skill&&u.ch.skills.skill.energy;
      E.gainEnergy(u,se!=null?se:30);
      skillLogic(u,tgt,ally,false);
      lcHooksFire('onSkill',u,{target:tgt,ally:ally});
      if(TARGETS[id].skill==='ally'&&ally!==u) lcHooksFire('onSkillAlly',u,{target:ally,ally:ally});
      if(TARGETS[id].skill==='ally'&&ally!==u) lcHooksFire('onSkillAllyOther',u,{target:ally,ally:ally});
    } else {
      // basic / 强化普攻
      const eb=isEnhancedBasic(u);
      if(eb) basicLogic(u,tgt,true);
      else basicLogic(u,tgt,false);
      if(!u.marks.noBasicEnergy) E.gainEnergy(u,(u.ch.skills.basic&&u.ch.skills.basic.energy)||20);
      lcHooksFire('onBasic',u,{target:tgt});
      u.marks.basicCount=(u.marks.basicCount||0)+1;
    }
    // 通用攻击后事件
    onAfterAction(u,type,tgt);
    E.recalc(u);
  }
  B.genericAct=genericAct;
  B.basicLogicForTest=(u,t,eb)=>basicLogic(u,t,eb);

  function isEnhancedBasic(u){
    return !!(u.marks.ebasicTurns>0 || u.marks.combust || u.marks.supreme || (u.ch.id==='saber'&&u.marks.goldKing) || (u.ch.id==='sw999'&&u.marks.invincible));
  }
  function shieldApply(src,tgt,pct,flat,turns){
    if(!tgt||!tgt.alive) return;
    const amt=Math.round(src.atk*pct+(flat||0)*( (pairN(src,'skill',0)*0+1) ))*(1+(src.shieldBonus||0));
    // 用 pairN 取附加固定值：flat 参数直接传数值
    tgt.shield=Math.max(tgt.shield,amt);
    tgt.shieldTurns=Math.max(tgt.shieldTurns||0,turns||3);
    tgt.marks.shieldOwner=src.uid;
    S().log.push({t:'shield',src:src.name,tgt:tgt.name,amt:amt});
    lcHooksFire('afterBuffApplied',src,{target:tgt});
  }
  function heal(src,tgt,pct,flat,sc){
    if(!tgt||!tgt.alive) return;
    E.healUnit(src,tgt,(src[sc||'maxHp']||src.atk)*pct+(flat||0),{});
  }
  function cleanDebuffs(u){
    if(!u) return;
    u.buffs=u.buffs.filter(b=>!(b.debuff||b.dot||b.control));
    E.recalc(u);
  }

  function basicLogic(u,tgt,eb){
    const id=u.ch.id, el=u.element, sc=scaleOf(u,'basic');
    if(!tgt||!tgt.alive) tgt=aliveEnemies()[0]; if(!tgt) return;
    if(id==='aglaea'&&eb){
      const m1=pairN(u,'ebasic',0)||2.8, m2=pairN(u,'ebasic',1)||1.26;
      deal(u,tgt,{scale:'atk',mult:m1,tag:'ebasic',tough:20,element:el});
      adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:'atk',mult:m2,tag:'ebasic',tough:10,element:el}); });
      return;
    }
    if(id==='phainon'&&u.marks.khaslana){
      const which=u.marks.khaForm||0;
      if(which%2===0){ deal(u,tgt,{scale:'atk',mult:3.0,tag:'ebasic',tough:20,element:'physical'}); }
      else { hitAll(u,2.4,'ebasic',{element:'physical'}); }
      u.marks.khaForm=(u.marks.khaForm||0)+1;
      u.marks.khaExtraLeft--;
      return;
    }
    if(id==='sparxie'&&eb){
      deal(u,tgt,{scale:'atk',mult:1.4,tag:'ebasic',tough:20,element:el});
      adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:'atk',mult:0.7,tag:'ebasic',tough:10,element:el}); });
      if(u.marks.haohuo>0){
        deal(u,tgt,{scale:'atk',mult:pairN(u,'talent',0)||0.2,tag:'joy',tough:0,element:el});
      }
      return;
    }
    if(id==='saber'&&eb){
      u.marks.goldKing=false;
      hitAll(u,skillMult(u,'ebasic',2.0),'ebasic',{element:el,tough:20});
      return;
    }
    if(id==='sw999'&&eb){
      u.marks.invincibleBasic=(u.marks.invincibleBasic||0)+1;
      deal(u,tgt,{scale:'atk',mult:2.5,tag:'ebasic',tough:20,element:el});
      hitBounce(u,3,1.0,'ebasic',el);
      if(u.marks.invincibleBasic>=3){ u.marks.invincible=false; u.marks.invincibleBasic=0; }
      return;
    }
    if(id==='astra'&&eb){ u.marks.ebasicTurns--; }
    // 通用普攻：攻击+100%
    const m=skillMult(u,'basic',1.0);
    deal(u,tgt,{scale:sc,mult:eb?m*1.8:m,tag:eb?'ebasic':'basic',tough:10,element:el});
  }

  function skillLogic(u,tgt,ally,isExtra){
    const id=u.ch.id, el=u.element;
    switch(id){
      case 'aglaea': {
        if(u.marks.supreme) { u.marks.supreme=false; removeSprite(u,'yijiang'); }
        else {
          summonSprite(u,'yijiang','衣匠',{hp:u.maxHp*(pairN(u,'talent',0)||0.5),atk:u.atk*0.9,spd:u.spd*1.4});
          E.healUnit(u,u.marks.sprite||u,u.maxHp*0.2,{});
          u.marks.speedStacks=Math.min(6,(u.marks.speedStacks||0)+1);
          u.av=Math.max(0,u.av*0.5);
        }
        break;
      }
      case 'phainon': {
        u.marks.fireSeed=(u.marks.fireSeed||0)+2;
        hitBlast(u,'skill',skillMult(u,'skill',3),pairN(u,'skill',1)||1.2,{target:tgt});
        if(u.marks.fireSeed>=12 && u.energy>=u.maxEnergy) { /* 等终结技 */ }
        break;
      }
      case 'archer': {
        u.marks.skillCount=(u.marks.skillCount||0)+1;
        const m=pairN(u,'skill',0)||3.6;
        const up=(pairN(u,'skill',1)||0.6)*(u.marks.skillStacks||0);
        addBuffSame(u,{id:'archer_up',name:'回路连接',turns:99,noDec:true,mods:{dmgSkill:up}});
        deal(u,tgt,{scale:'atk',mult:m,tag:'skill',tough:20,element:el});
        if(u.marks.skillCount>=5 || S().sp<2){ u.marks.skillStacks=0; }
        else u.marks.skillStacks=Math.min(2,(u.marks.skillStacks||0)+1);
        break;
      }
      case 'ellen': {
        u.marks.bite=(u.marks.bite||0)+1;
        tgt.buffs=tgt.buffs.filter(b=>b.id!=='bite_mark');
        E.addBuff(tgt,{id:'bite_mark',name:'咬痕',turns:99,mods:{dmgTaken:0.2},source:u.uid});
        const m=pairN(u,'skill',0)||4;
        deal(u,tgt,{scale:'atk',mult:m,tag:'skill',tough:20,element:el});
        adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:'atk',mult:1.2,tag:'skill',tough:10,element:el}); });
        break;
      }
      case 'theherta': {
        if(u.marks.inspire>0 || u.marks.ebasicReady){
          u.marks.inspire=Math.max(0,(u.marks.inspire||0)-1);
          u.marks.ebasicReady=false;
          const jiedu=tgt.buffs.find(b=>b.id==='jiedu');
          const st=jiedu?(jiedu.stacks||1):1;
          const m1=pairN(u,'eskill',0)||0.8, m2=pairN(u,'eskill',1)||0.5;
          const bonus=st*(pairN(u,'talent',0)||0.08);
          deal(u,tgt,{scale:'atk',mult:m1*(1+bonus),tag:'skill',tough:20,element:el});
          aliveEnemies().forEach(e=>{ if(e!==tgt){ const st2=(e.buffs.find(b=>b.id==='jiedu')||{}).stacks||0; deal(u,e,{scale:'atk',mult:m2*(1+st2*0.04),tag:'skill',tough:10,element:el}); } });
        } else {
          const m=pairN(u,'skill',0)||0.7;
          deal(u,tgt,{scale:'atk',mult:m,tag:'skill',tough:20,element:el});
          [1,2].forEach(()=>{
            deal(u,tgt,{scale:'atk',mult:m,tag:'skill',tough:0,element:el});
            adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:'atk',mult:m,tag:'skill',tough:0,element:el}); });
          });
          E.addBuff(tgt,{id:'jiedu',name:'解读',turns:99,stack:true,maxStacks:42,mods:{},source:u.uid});
          const j=tgt.buffs.find(b=>b.id==='jiedu'); if(j) j.stacks=Math.min(42,(j.stacks||1)+1);
        }
        break;
      }
      case 'danhengpt': {
        // 同袍：给目标标记 + 全队护盾
        aliveAllies().forEach(a=>{ E.addBuff(a,{id:'tongpao',name:'同袍',turns:3,mods:{},source:u.uid}); });
        const p=pairN(u,'skill',0)||0.14, f=(pairN(u,'skill',1)||100);
        const sh=u.atk*p+f;
        aliveAllies().forEach(a=>{ a.shield=Math.min(sh*3,Math.max(a.shield,0)+Math.round(sh*(1+(u.shieldBonus||0)))); a.shieldTurns=Math.max(a.shieldTurns,3); });
        summonSprite(u,'longling','龙灵',{hp:u.maxHp*0.5,spd:165,atk:u.atk*0.5});
        S().log.push({t:'shield',src:u.name,tgt:'全队',amt:Math.round(sh)});
        break;
      }
      case 'dahlia': {
        u.marks.dahliaField=3;
        aliveAllies().forEach(a=>{ a.flags=a.flags||{}; a.flags.breakEff=(a.flags.breakEff||0)+0.5; });
        deal(u,tgt,{scale:'atk',mult:pairN(u,'skill',0)||1.6,tag:'skill',tough:30,element:el});
        adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:'atk',mult:0.8,tag:'skill',tough:15,element:el}); });
        break;
      }
      case 'evanescia': {
        hitBlast(u,'skill',pairN(u,'skill',0)||3,1.5,{target:tgt});
        gainXiaodian(u,10);
        if(u.marks.haohuo>0) deal(u,tgt,{scale:'atk',mult:0.08,tag:'joy',tough:0,element:el});
        break;
      }
      case 'ashveil': {
        const wasBait=S().enemies.some(e=>e.alive&&e.marks.bait);
        tgt.marks.bait=true;
        aliveEnemies().forEach(e=>{ if(e!==tgt) e.marks.bait=false; });
        aliveEnemies().forEach(e=>addBuffSame(e,{id:'bait_def',name:'饲饵·减防',turns:99,noDec:true,mods:{defShred:pairN(u,'skill',1)||0.2}}));
        deal(u,tgt,{scale:'atk',mult:pairN(u,'skill',0)||2,tag:'skill',tough:20,element:el});
        if(wasBait||tgt.marks.bait){ deal(u,tgt,{scale:'atk',mult:0.5,tag:'skill',tough:0,element:el}); sGainSp(1); }
        break;
      }
      case 'hyacine': {
        summonSprite(u,'xiaoyika','小伊卡',{hp:u.maxHp*0.5,spd:130,atk:u.atk*0.6});
        aliveAllies().forEach(a=>{ if(a.spriteKey!=='xiaoyika') heal(u,a,0.04,40); });
        const sp=uSprite(u,'xiaoyika'); if(sp) E.healUnit(u,sp,sp.maxHp*0.1,{});
        u.marks.healBuff=(u.marks.healBuff||0)+1;
        break;
      }
      case 'hysilens': {
        aliveEnemies().forEach(e=>{
          addBuffSame(e,{id:'hys_vuln',name:'海瑟音易伤',turns:3,mods:{dmgTaken:pairN(u,'skill',0)||0.2}});
          deal(u,e,{scale:'atk',mult:1.4,tag:'skill',tough:10,element:el});
          addDot(u,e,'wind'); addDot(u,e,'fire');
        });
        break;
      }
      case 'sparxie': {
        // 施放本技能不视为使用战技：返还刚才扣的点并回能量
        sRefundSp(1); E.gainEnergy(u,20);
        u.marks.ebasicTurns=3;
        for(let i=0;i<3;i++){ const es=aliveEnemies(); if(es.length) deal(u,rand(es),{scale:'atk',mult:0.4,tag:'trap',tough:5,element:el}); }
        gainXiaodian(u,4);
        break;
      }
      case 'himekonova': {
        u.marks.flagTurns=3;
        u.marks.assistLeft=3;
        addBuffSame(u,{id:'hime_flag',name:'领航旗语',turns:3,mods:{}});
        aliveAllies().forEach(a=>a.marks.assistReady=1);
        S().log.push({t:'skill',src:u.name,name:'拓星者助战就绪'});
        break;
      }
      case 'gilgamesh': {
        u.marks.kingAck=true;
        addBuffSame(u,{id:'king_ack',name:'王来承认',turns:3,mods:{defIgnore:pairN(u,'skill',1)||0.3}});
        hitBlast(u,'skill',pairN(u,'skill',2)||2.8,pairN(u,'skill',3)||1.4,{target:tgt});
        u.marks.xq=0; u.marks.xqActive=false;
        break;
      }
      case 'tbrem': {
        const sp=summonSprite(u,'mimi','迷迷',{hp:u.maxHp*(pairN(u,'talent',0)||0.6)+400,spd:130,atk:u.atk*1.2});
        E.healUnit(u,sp,sp.maxHp*0.3,{});
        u.marks.mimiCharge=(u.marks.mimiCharge||0)+10;
        break;
      }
      case 'cerydra': {
        u.marks.jungongUid=ally.uid; u.marks.charge=(u.marks.charge||0)+1;
        if(u.marks.charge>=6){ u.marks.juewei=true; cleanDebuffs(ally); }
        applyJungong(u,ally);
        break;
      }
      case 'tbela': {
        hitAll(u,skillMult(u,'skill',0.6),'skill',{element:el});
        gainHaohuo(u,20);
        if(u.marks.haohuo>0) hitAll(u,0.15,'joy',{element:el,tag:'joy'});
        gainXiaodian(u,3);
        break;
      }
      case 'anaxa': {
        const m=pairN(u,'skill',0)||0.7;
        const bonus=1+0.2*aliveEnemies().length;
        deal(u,tgt,{scale:'atk',mult:m*bonus,tag:'skill',tough:20,element:el});
        for(let i=0;i<4;i++){ const es=aliveEnemies(); if(es.length) deal(u,rand(es),{scale:'atk',mult:m*bonus,tag:'skill',tough:0,element:el}); }
        break;
      }
      case 'saber': {
        // 炉心共鸣
        if((u.marks.coreRes||0)>=8 || u.marks.coreRes>=10 || ((u.marks.coreRes||0)>0 && u.energy+(u.marks.coreRes||0)*8>=u.maxEnergy)){
          const cores=u.marks.coreRes||0;
          const bonus=cores*(pairN(u,'skill',2)||0.14);
          u.marks.coreRes=0; E.gainEnergy(u,cores*8);
          deal(u,tgt,{scale:'atk',mult:(pairN(u,'skill',0)||1.5)*(1+bonus),tag:'skill',tough:20,element:el});
        } else {
          u.marks.coreRes=(u.marks.coreRes||0)+3;
          deal(u,tgt,{scale:'atk',mult:pairN(u,'skill',0)||1.5,tag:'skill',tough:20,element:el});
        }
        adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:'atk',mult:pairN(u,'skill',1)||0.75,tag:'skill',tough:10,element:el}); });
        break;
      }
      case 'blade': {
        lossHp(u,0.1,true);
        if(u.hp<=1 && !u.marks.wuliang){ break; }
        hitAll(u,pairN(u,'skill',0)||0.72,'skill',{element:el,scale:'maxHp'});
        hitBounce(u,4,pairN(u,'skill',1)||0.24,'skill',el);
        aliveEnemies().forEach(e=>addBuffSame(e,{id:'shahuo',name:'煞火缠身',turns:2,mods:{defShred:0.1}}));
        break;
      }
      case 'tribbie': {
        addBuffSame(u,{id:'shenqi',name:'神启',turns:3,mods:{resPen:pairN(u,'skill',0)||0.24}});
        aliveAllies().forEach(a=>addBuffSame(a,{id:'trib_res',name:'神启·穿透',turns:3,mods:{resPen:pairN(u,'skill',0)||0.24}}));
        break;
      }
      case 'cipher': {
        u.marks.laoguzhu=tgt.uid;
        tgt.buffs.forEach(b=>{ if(b.id==='weak_body') b.turns=2; });
        E.addBuff(tgt,{id:'weak_body',name:'虚弱',turns:2,source:u.uid,mods:{dmgTaken:0.1},debuff:true});
        addBuffSame(u,{id:'cipher_atk',name:'诡盗',turns:2,mods:{atkPct:0.3}});
        hitBlast(u,'skill',pairN(u,'skill',0)||2,pairN(u,'skill',1)||1,{target:tgt});
        break;
      }
      case 'aventurine': {
        hitAll(u,pairN(u,'skill',0)||2.4,'skill',{element:el});
        gainXiaodian(u,4);
        u.marks.heat=(u.marks.heat||0)+4;
        if(u.marks.haohuo>0) hitAll(u,0.2,'joy',{element:el,tag:'joy'});
        break;
      }
      case 'mydei': {
        const hpLoss=u.hp*0.5; u.hp=Math.max(1,u.hp-hpLoss); onSelfLoseHp(u,hpLoss);
        const m=pairN(u,'skill',0)||0.9;
        deal(u,tgt,{scale:'maxHp',mult:m,tag:'skill',tough:20,element:el});
        adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:'maxHp',mult:0.5,tag:'skill',tough:10,element:el}); });
        break;
      }
      case 'castorice': {
        // 消耗我方全体30%当前生命
        aliveAllies().forEach(a=>lossHp(a,0.3*0.5,true)); // 保守 15% 当前生命，避免自伤过快灭队
        const m=pairN(u,'skill',0)||0.5;
        const sc='maxHp';
        deal(u,tgt,{scale:sc,mult:m,tag:'skill',tough:20,element:el});
        adjAlive(tgt).forEach(e=>{ if(e!==tgt) deal(u,e,{scale:sc,mult:0.3,tag:'skill',tough:10,element:el}); });
        break;
      }
      case 'cyrene': {
        u.marks.zhuiyi=Math.min(27,(u.marks.zhuiyi||0)+3);
        u.marks.cyField=2;
        break;
      }
      case 'pearl': {
        gainHaohuo(u,15);
        const m=pairN(u,'skill',0)||0.12;
        aliveAllies().forEach(a=>heal(u,a,m,120,'def'));
        const low=aliveAllies().sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
        if(low) heal(u,low,m,120,'def');
        break;
      }
      case 'evernight': {
        lossHp(u,0.1,true);
        const sp=summonSprite(u,'changye','长夜',{hp:u.maxHp*0.5,spd:160,atk:u.atk*1.1});
        aliveAllies().forEach(a=>{ if(a.isMemosprite||a===u) addBuffSame(a,{id:'cd_up',name:'忆质',turns:2,mods:{cd:u.critDmg*(pairN(u,'skill',0)||0.12)}}); });
        u.marks.yizhi=(u.marks.yizhi||0)+(u.marks.darkMystery?14:2);
        if(u.marks.yizhi>=16){ const sp2=uSprite(u,'changye'); if(sp2) sp2.av=0; u.marks.yizhi=0; }
        break;
      }
      case 'rin': {
        if(u.marks.gem>=15 || S().sp>=7){
          // 第二魔法实验：弹射+群攻
          hitBounce(u,4,1.1,'skill',el); hitAll(u,0.9,'skill',{element:el});
          u.marks.gem=Math.max(0,(u.marks.gem||0)-15);
        } else deal(u,tgt,{scale:'atk',mult:pairN(u,'skill',0)||1.8,tag:'skill',tough:20,element:el});
        break;
      }
      case 'robin': {
        summonSprite(u,'beixi','晴空乐手·贝茜',{hp:u.maxHp*0.7,spd:u.spd*1.8,atk:u.atk*0.8});
        u.marks.qifen=Math.min(50,(u.marks.qifen||0)+6);
        checkRobinBand(u);
        break;
      }
      case 'aha': {
        E.addBuff(ally,{id:'lingzhe',name:'「欢愉」令使',turns:99,noDec:true,mods:{joyPct:pairN(u,'skill',0)||0.2},source:u.uid});
        hitAll(u,0.5,'skill',{element:el,tag:'joy'});
        u.marks.yuanli=(u.marks.yuanli||0)+1;
        u.energy=u.marks.yuanli||0;
        break;
      }
      case 'yaoguang': {
        u.marks.yaoguangField=3;
        gainXiaodian(u,3);
        aliveAllies().forEach(a=>a.marks.joyField=true);
        break;
      }
      case 'sw999': {
        gainXiaodian(u,5);
        hitAll(u,1.6,'skill',{element:el});
        break;
      }
      case 'astra': {
        const ap=u.atk*(pairN(u,'skill',0)||0.24)+150;
        aliveAllies().forEach(a=>{
          a.marks.astraAtkFlat=(a.marks.astraAtkFlat||0)+ap;
          E.addBuff(a,{id:'astra_atk',name:'耀嘉音·攻击',turns:3,mods:{},onEnd:(u2)=>{ delete u2.marks.astraAtkFlat; E.recalc(u2); }});
        });
        u.marks.ebasicTurns=3;
        E.recalc(u); applyFlatAtk();
        break;
      }
      default: {
        deal(u,tgt,{scale:scaleOf(u,'skill'),mult:skillMult(u,'skill',1.5),tag:'skill',tough:20,element:el});
      }
    }
    if(hasE(u,4)) E.gainEnergy(u,5);
  }
  function sGainSp(n){ const s=S(); s.sp=Math.min(s.spMax,s.sp+n); }
  function sRefundSp(n){ const s=S(); s.sp=Math.min(s.spMax,s.sp+n); }
  function onSpChange(u,delta){
    const s=S();
    const rin=S().allies.find(a=>a.ch&&a.ch.id==='rin'&&a.alive);
    if(rin && Math.abs(delta)>=1){
      aliveAllies().forEach(a=>addBuffSame(a,{id:'rin_cd',name:'宝石',turns:2,mods:{cd:pairN(rin,'talent',0)||0.35}}));
      rin.marks.gem=Math.min(40,(rin.marks.gem||0)+Math.abs(delta));
    }
    lcHooksFire('onSpendSp',u,{delta});
    if(s.spSpentRound>=4) lcHooksFire('onAllySpConsume4',u,{});
  }
  function applyFlatAtk(){
    aliveAllies().forEach(a=>{ if(a.marks.astraAtkFlat) a.atk+=Math.round(a.marks.astraAtkFlat); });
  }
  function applyJungong(u,ally){
    const atkUp=u.atk*(pairN(u,'talent',0)||0.18);
    aliveAllies().forEach(a=>{ delete a.marks.jungongAtk; });
    addBuffSame(ally,{id:'jungong',name:u.marks.juewei?'爵位':'军功',turns:99,noDec:true,mods:{},source:u.uid});
    E.addBuff(ally,{id:'jg_atk',name:'军功·攻',turns:99,mods:{},source:u.uid,onEnd:(t)=>{ E.recalc(t); }});
    ally.marks.jungongAtk=Math.round(atkUp);
    if(u.marks.juewei){ addBuffSame(ally,{id:'juewei_up',name:'爵位',turns:99,mods:{resPen:0.1}}); ally.marks.jueweiFlag=true; }
    applyJungongFlat();
  }
  function applyJungongFlat(){
    aliveAllies().forEach(a=>{ if(a.marks.jungongAtk) a.atk+=a.marks.jungongAtk; });
  }
  function uSprite(owner,key){ const s=S(); return s.units.find(x=>x.isMemosprite&&x.alive&&x.marks.ownerUid===owner.uid&&x.spriteKey===key); }
  function checkRobinBand(u){
    if(u.marks.qifen>=6 && !uSprite(u,'jiumi')) summonSprite(u,'jiumi','晴空乐手·啾米',{hp:u.maxHp*0.7,spd:u.spd*1.8,atk:u.atk*0.9});
    if(u.marks.qifen>=12 && !uSprite(u,'pading')) summonSprite(u,'pading','晴空乐手·派丁',{hp:u.maxHp*0.7,spd:u.spd*1.8,atk:u.atk*1.0});
    if(uSprite(u,'beixi')&&uSprite(u,'jiumi')&&uSprite(u,'pading')&&!u.marks.fever){
      u.marks.fever=true;
      aliveAllies().forEach(a=>{ cleanDebuffs(a); addBuffSame(a,{id:'fever',name:'Fever',turns:99,noDec:true,mods:{defIgnore:0.12,dmgAll:0.2}}); });
    }
  }

  /* ---------- 终结技 ---------- */
  function ultLogic(u,tgt,ally){
    const id=u.ch.id, el=u.element, s=S();
    switch(id){
      case 'aglaea': {
        summonSprite(u,'yijiang','衣匠',{hp:u.maxHp*0.66,spd:u.spd*1.4,atk:u.atk*0.9});
        const sp=uSprite(u,'yijiang'); if(sp){ sp.hp=sp.maxHp; sp.av=0; }
        u.marks.supreme=true; u.marks.ebasicTurns=3;
        u.av=0; break;
      }
      case 'phainon': {
        u.marks.khaslana=true; u.marks.khaExtraLeft=8; u.marks.khaForm=0;
        u.marks.awayOthers=true;
        // 其余队友暂时离场
        aliveAllies().forEach(a=>{ if(a!==u) a.marks.away=true; });
        aliveEnemies().forEach(e=>addWeak(e,'physical'));
        u.extra=0;
        // 立即开启卡厄斯兰那连续额外回合（在 genericAct 末尾由 ui 或本函数直接执行额外回合）
        runKhaslanaTurns(u);
        break;
      }
      case 'archer': {
        deal(u,tgt,{scale:'atk',mult:pairN(u,'ult',0)||10,tag:'ult',tough:30,element:el});
        u.marks.charge=Math.min(4,(u.marks.charge||0)+2);
        break;
      }
      case 'ellen': {
        hitAll(u,4,'ult',{element:el,tough:20});
        aliveEnemies().forEach(e=>{ if(e.buffs.find(b=>b.id==='bite_mark')) deal(u,e,{scale:'atk',mult:2.4,tag:'ult',tough:0,element:el}); });
        break;
      }
      case 'theherta': {
        // 解读层数优先转移给最高稀有度
        let maxSt=1; aliveEnemies().forEach(e=>{ const b=e.buffs.find(x=>x.id==='jiedu'); if(b) maxSt=Math.max(maxSt,b.stacks||1); });
        aliveEnemies().forEach(e=>E.addBuff(e,{id:'jiedu',name:'解读',turns:99,mods:{},source:u.uid}) && (e.buffs.find(x=>x.id==='jiedu').stacks=maxSt));
        hitAll(u,2,'ult',{element:el});
        addBuffSame(u,{id:'herta_atk',name:'大黑塔',turns:3,mods:{atkPct:0.8}});
        u.av=0; u.marks.inspire=(u.marks.inspire||0)+1; u.marks.ebasicReady=true;
        break;
      }
      case 'danhengpt': {
        hitAll(u,pairN(u,'ult',0)||3,'ult',{element:el});
        const p=pairN(u,'ult',1)||0.2, f=400;
        const sh=u.atk*p+f;
        aliveAllies().forEach(a=>{ a.shield=Math.min(a.shield+sh,a.shield+sh); a.shield=Math.min(a.shield+sh, u.atk*p*3+f*3); a.shieldTurns=Math.max(a.shieldTurns||0,3); });
        // 修正叠加逻辑：直接累加到合理上限
        aliveAllies().forEach(a=>{ if(a.marks._dhpBase==null) a.marks._dhpBase=a.shield; });
        const sp=uSprite(u,'longling'); if(sp){ sp.marks.enhanced=true; sp.av=0; }
        break;
      }
      case 'dahlia': {
        aliveEnemies().forEach(e=>{ addBuffSame(e,{id:'baixie',name:'败谢',turns:4,mods:{defShred:0.18,dmgTaken:0.08}}); });
        hitAll(u,pairN(u,'ult',0)||3,'ult',{element:el});
        break;
      }
      case 'evanescia': {
        hitAll(u,1.6,'ult',{element:el}); hitBounce(u,5,1.2,'ult',el);
        if(u.marks.haohuo>0) hitAll(u,0.2,'joy',{element:el,tag:'joy'});
        break;
      }
      case 'ashveil': {
        tgt.marks.bait=true;
        deal(u,tgt,{scale:'atk',mult:4,tag:'ult',tough:20,element:el});
        deal(u,tgt,{scale:'atk',mult:2,tag:'followUp',tough:10,element:el});
        u.marks.charge=(u.marks.charge||0)+3;
        break;
      }
      case 'hyacine': {
        summonSprite(u,'xiaoyika','小伊卡',{hp:u.maxHp*0.5,spd:130,atk:u.atk*0.6});
        aliveAllies().forEach(a=>{ if(a.spriteKey!=='xiaoyika'){ heal(u,a,0.1,50); } });
        addBuffSame(u,{id:'yuguotianqing',name:'雨过天晴',turns:3,mods:{hpPct:0.3}});
        aliveAllies().forEach(a=>{ if(a!==u) addBuffSame(a,{id:'yuguotianqing2',name:'雨过天晴',turns:3,mods:{hpPct:0.3}}); });
        break;
      }
      case 'hysilens': {
        u.marks.hysField=99;
        aliveEnemies().forEach(e=>{ addBuffSame(e,{id:'hys_def',name:'结界减防',turns:99,noDec:true,mods:{defShred:0.25}}); deal(u,e,{scale:'atk',mult:2,tag:'ult',tough:20,element:el}); });
        break;
      }
      case 'sparxie': {
        gainXiaodian(u,2);
        const m=0.3*(joyLv(u))+0.5;
        hitAll(u,m*2,'ult',{element:el,tag:'joy'});
        break;
      }
      case 'himekonova': {
        // 拓星者：单体最多762% + 群体252%
        const maxT=aliveEnemies().sort((a,b)=>b.hp-a.hp)[0]||tgt;
        deal(u,maxT,{scale:'atk',mult:pairN(u,'ult',0)||9.5,tag:'ult',tough:40,element:el});
        aliveEnemies().forEach(e=>{ if(e!==maxT) deal(u,e,{scale:'atk',mult:pairN(u,'ult',1)||3.15,tag:'ult',tough:20,element:el}); });
        hitBounce(u,4,1.0,'ult',el);
        u.marks.flagTurns=3;
        break;
      }
      case 'gilgamesh': {
        hitAll(u,pairN(u,'ult',0)||5,'ult',{element:el});
        hitBounce(u,10,pairN(u,'ult',1)||1.25,'ult',el);
        break;
      }
      case 'tbrem': {
        const sp=summonSprite(u,'mimi','迷迷',{hp:u.maxHp*0.6,spd:130,atk:u.atk*1.2});
        u.marks.mimiCharge=Math.min(100,(u.marks.mimiCharge||0)+40);
        hitAll(u,pairN(u,'ult',0)||3,'ult',{element:el});
        // 迷迷给主C拉条
        const dps=aliveAllies().filter(a=>a!==u&&!a.isMemosprite).sort((a,b)=>b.atk-a.atk)[0];
        if(dps){ dps.av=0; if(u.marks.mimiCharge>=100){ dps.extra=(dps.extra||0)+1; u.marks.mimiCharge=0; } }
        break;
      }
      case 'cerydra': {
        u.marks.charge=Math.min(8,(u.marks.charge||0)+2);
        hitAll(u,2.4,'ult',{element:el});
        const target=aliveAllies().find(a=>a.uid===u.marks.jungongUid)||aliveAllies().find(a=>a!==u&&!a.isMemosprite);
        if(target){ u.marks.jungongUid=target.uid; applyJungong(u,target); }
        break;
      }
      case 'tbela': {
        gainXiaodian(u,5);
        addBuffSame(ally,{id:'tbela_cd',name:'欢愉赐福',turns:3,mods:{cd:pairN(u,'ult',0)||0.5}});
        cleanDebuffs(ally);
        if(ally.ch.path==='欢愉'||u.marks.haohuo>0){ gainHaohuo(ally,10); ally.av=0; }
        else { advancePct(ally,0.5); }
        break;
      }
      case 'anaxa': {
        const ALL=['physical','fire','ice','lightning','wind','quantum','imaginary'];
        aliveEnemies().forEach(e=>{ ALL.forEach(el2=>addWeak(e,el2)); E.addBuff(e,{id:'shenghua',name:'升华',turns:1,mods:{},control:true,source:u.uid}); deal(u,e,{scale:'atk',mult:1.6,tag:'ult',tough:20,element:el}); });
        break;
      }
      case 'saber': {
        hitAll(u,2.8,'ult',{element:el,tough:30});
        hitBounce(u,10,1.1,'ult',el);
        u.marks.goldKing=true;
        break;
      }
      case 'blade': {
        aliveEnemies().forEach(e=>addBuffSame(e,{id:'shahuo',name:'煞火缠身',turns:2,mods:{defShred:0.3,dmgTaken:0.5}}));
        u.marks.wuliang=true;
        addBuffSame(u,{id:'wuliang',name:'无量忿怒',turns:99,noDec:true,mods:{cr:0.2,cd:0.6}});
        lossHp(u,0.2,true);
        break;
      }
      case 'tribbie': {
        u.marks.tribbieField=3;
        aliveEnemies().forEach(e=>addBuffSame(e,{id:'trib_vuln',name:'缇宝结界',turns:99,noDec:true,mods:{dmgTaken:0.3}}));
        hitAll(u,0.3,'ult',{element:el,scale:'maxHp'});
        S().allies.forEach(a=>a.marks.tribUltUsed=false);
        break;
      }
      case 'cipher': {
        u.marks.laoguzhu=tgt.uid;
        deal(u,tgt,{scale:'atk',mult:1.2,tag:'ult',tough:20,element:el});
        const rec=Math.min(u.marks.record||0, u.atk*8);
        pureExtra(u,tgt,rec*0.25,'记录真伤','quantum');
        adjAlive(tgt).forEach(e=>{ deal(u,e,{scale:'atk',mult:0.4,tag:'ult',tough:10,element:el}); });
        u.marks.record=(u.marks.record||0)*0.5;
        break;
      }
      case 'aventurine': {
        hitAll(u,pairN(u,'ult',0)||4,'ult',{element:el});
        gainXiaodian(u,6);
        u.marks.heat=Math.min(30,(u.marks.heat||0)+8);
        addBuffSame(u,{id:'av_spd',name:'戏浪',turns:4,mods:{spdPct:0.3}});
        break;
      }
      case 'mydei': {
        heal(u,u,0.2,0,'maxHp');
        u.marks.mydeiCharge=Math.min(200,(u.marks.mydeiCharge||0)+20);
        hitBlast(u,'ult',pairN(u,'ult',0)||1.6,pairN(u,'ult',1)||1.0,{target:tgt});
        adjAlive(tgt).forEach(e=>E.addBuff(e,{id:'taunt',name:'嘲讽',turns:2,mods:{},source:u.uid}));
        u.marks.nextShenshi=true;
        checkMydei(u);
        break;
      }
      case 'castorice': {
        summonSprite(u,'silon','死龙',{hp:u.maxHp*2.0,spd:165,atk:u.atk*1.2});
        u.marks.silonField=3;
        aliveEnemies().forEach(e=>addBuffSame(e,{id:'silon_res',name:'冥域减抗',turns:3,mods:{}}));
        aliveEnemies().forEach(e=>{ e.marks.resShredAll=0.2; });
        if(uSprite(u,'silon').av!=null) uSprite(u,'silon').av=0;
        break;
      }
      case 'cyrene': {
        if(u.marks.cyreneUltUsed && !(hasE(u,6))) { /* 单场1次 */ return; }
        u.marks.cyreneUltUsed=true;
        summonSprite(u,'demuoge','德谬歌',{hp:u.maxHp,spd:140,atk:u.atk*1.3});
        u.marks.lianyi=true; u.marks.cyField=999; u.marks.noDecCy=true;
        u.marks.ebasicTurns=99;
        aliveAllies().forEach(a=>{ a.energy=a.maxEnergy; });
        break;
      }
      case 'pearl': {
        gainHaohuo(u,20);
        const target=ally&&ally!==u?ally:aliveAllies().filter(a=>a!==u).sort((a,b)=>b.atk-a.atk)[0];
        if(target){
          addBuffSame(target,{id:'meixue',name:'美学底本',turns:3,mods:{cd:0.5}});
          const joyCnt=aliveAllies().filter(a=>a.ch.path==='欢愉').length;
          advancePct(target,joyCnt>=3?0.3:0.15);
          if(joyCnt>=4) target.extra=(target.extra||0)+1;
        }
        break;
      }
      case 'evernight': {
        const sp=summonSprite(u,'changye','长夜',{hp:u.maxHp*0.5,spd:160,atk:u.atk*1.1});
        hitAll(u,2,'ult',{element:el,scale:'maxHp'});
        u.marks.darkMystery=true;
        aliveEnemies().forEach(e=>addBuffSame(e,{id:'dark_vuln',name:'至暗',turns:99,noDec:true,mods:{dmgTaken:0.3}}));
        addBuffSame(u,{id:'dark_self',name:'至暗之谜',turns:99,noDec:true,mods:{dmgAll:0.6,cr:0.5}});
        break;
      }
      case 'rin': {
        deal(u,tgt,{scale:'atk',mult:pairN(u,'ult',0)||6,tag:'ult',tough:30,element:el});
        aliveEnemies().forEach(e=>{ if(e!==tgt) deal(u,e,{scale:'atk',mult:pairN(u,'ult',1)||2,tag:'ult',tough:10,element:el}); });
        sGainSp(1);
        aliveEnemies().forEach(e=>addBuffSame(e,{id:'rin_vuln',name:'凛易伤',turns:3,mods:{dmgTaken:0.2}}));
        break;
      }
      case 'robin': {
        const target=ally&&ally!==u?ally:aliveAllies().filter(a=>a!==u&&!a.isMemosprite).sort((a,b)=>b.atk-a.atk)[0]||u;
        target.av=0; E.gainEnergy(target,u.maxEnergy*0.2);
        E.addBuff(target,{id:'teyue',name:'特邀嘉宾',turns:2,mods:{},source:u.uid});
        u.marks.teyueUid=target.uid;
        break;
      }
      case 'aha': {
        advancePct(u,0.2);
        u.marks.ahaWanxiang=3;
        hitAll(u,2,'ult',{element:el,tag:'joy'});
        hitBounce(u,5,0.6,'joy',el);
        u.energy=0; u.marks.yuanli=0;
        break;
      }
      case 'yaoguang': {
        gainXiaodian(u,5);
        aliveAllies().forEach(a=>addBuffSame(a,{id:'respen_team',name:'爻光穿透',turns:3,mods:{resPen:0.2}}));
        // 阿哈立即额外回合：给队内欢愉角色额外回合
        const j=aliveAllies().find(a=>a.ch.path==='欢愉'&&a!==u)||u;
        j.extra=(j.extra||0)+1;
        break;
      }
      case 'sw999': {
        u.marks.invincible=true; u.marks.invincibleBasic=0;
        u.marks.noEnergyUlt=true;
        u.av=0; cleanDebuffs(u);
        break;
      }
      case 'astra': {
        u.marks.astraField=4;
        hitAll(u,pairN(u,'ult',0)||3.2,'ult',{element:el});
        aliveEnemies().forEach(e=>addBuffSame(e,{id:'astra_vuln',name:'结界易伤',turns:99,noDec:true,mods:{dmgTaken:0.32}}));
        break;
      }
      default: {
        const tgs=(TARGETS[id].ult==='self')?aliveEnemies():[tgt];
        if(TARGETS[id].ult==='ally'){ addBuffSame(ally,{id:'ult_generic',name:u.name+'·增益',turns:3,mods:{dmgAll:0.3,cr:0.15}}); }
        else hitAll(u,skillMult(u,'ult',2.4),'ult',{element:el});
      }
    }
    if(u.ch.id!=='sw999' && u.ch.id!=='aha') u.energy=0;
    u.marks.charge=u.marks.charge||0;
  }

  function runKhaslanaTurns(u){
    // 白厄变身后：立刻打完 8 个额外回合（最后一击）
    let n=0;
    while(u.alive && n<8 && aliveEnemies().length){
      n++;
      basicLogic(u,aliveEnemies()[0],true);
      E.recalc(u);
    }
    // 最后一击
    hitAll(u,pairN(u,'ult',0)||9.6,'ult',{element:'physical',tough:30});
    u.marks.khaslana=false;
    u.marks.awayOthers=false;
    aliveAllies().forEach(a=>{ delete a.marks.away; a.av=Math.min(a.av, 40); });
    u.av=10000/(u.spd||100);
    u.energy=0;
  }
  function advancePct(u,pct){ if(u&&u.alive){ u.av=Math.max(0,u.av*(1-pct)); } }
  function checkMydei(u){
    if(u.marks.xuechou){
      if(u.marks.mydeiCharge>=150){ u.marks.mydeiCharge-=150; u.extra=(u.extra||0)+1; u.marks.nextShenshi=true; }
    } else if(u.marks.mydeiCharge>=100){
      u.marks.mydeiCharge-=100; u.marks.xuechou=true;
      heal(u,u,pairN(u,'talent',0)||0.15,0,'maxHp');
      addBuffSame(u,{id:'xuechou',name:'血仇',turns:99,noDec:true,mods:{hpPct:0.5}});
      u.marks.defZero=true; u.def=0; u.av=0;
    }
  }

  /* ---------- 被动 / 追击 / 受击钩子 ---------- */
  function onDamaged(att,tgt,dmg,isTrue){
    if(!tgt||tgt.side!=='enemy') return;
    const s=S(); if(!s) return;
    // 那刻夏天赋：每次击中添加随机弱点
    if(att.ch&&att.ch.id==='anaxa'){
      const ALL=['physical','fire','ice','lightning','wind','quantum','imaginary'];
      const missing=ALL.filter(x=>!(tgt.weak||[]).includes(x));
      addWeak(tgt,missing.length?rand(missing):rand(ALL));
      if((tgt.weak||[]).length>=5 && !tgt.marks.zhiXing){ tgt.marks.zhiXing=true; }
    }
    // 海瑟音天赋：上 DOT
    const hys=aliveAllies().find(a=>a.ch.id==='hysilens');
    if(hys && Math.random()<0.7){
      const kinds=['wind','fire','lightning','physical'];
      const has=kinds.filter(k=>tgt.buffs.some(b=>b.id.indexOf('dot_'+k+'_')===0));
      const pick=has.length<4?rand(kinds.filter(k=>has.indexOf(k)<0)):rand(kinds);
      addDot(hys,tgt,pick);
    }
    // 光锥 onHit / 魂迷
    if(tgt.marks.hunmi>0) addBuffSame(att,{id:'hunmi_spd',name:'魂迷·提速',turns:3,mods:{spdPct:0.15}});
  }

  // 我方任意攻击/施放技能后的联动（在 genericAct 末尾和 B.act 旧角色后调用）
  function onAfterAction(u,type,tgt){
    const s=S(); if(!s) return;
    // 刻律德菈 爵位奇袭：持有爵位者放战技后，触发一次额外战技伤害
    const cer=aliveAllies().find(a=>a.ch.id==='cerydra');
    if(cer && type==='skill' && u.marks.jueweiFlag && !u.marks.qixIIn){
      u.marks.qixIIn=true;
      skillLogic(u,tgt&&tgt.alive?tgt:aliveEnemies()[0]||u,u,false);
      u.marks.qixIIn=false;
      cer.marks.charge=Math.max(0,(cer.marks.charge||0)-6);
      u.marks.jueweiFlag=false; cer.marks.juewei=false;
      delete u.marks.jueweiAtk;
    }
    if(cer && (type==='basic'||type==='skill') && u.marks.jungongAtk){
      cer.marks.charge=Math.min(8,(cer.marks.charge||0)+1);
      if(u.marks.jungongExtraCount==null) u.marks.jungongExtraCount=0;
      if(u.marks.jungongExtraCount<20){
        u.marks.jungongExtraCount++;
        const t=tgt&&tgt.alive?tgt:aliveEnemies()[0];
        if(t) deal(cer,t,{scale:'atk',mult:pairN(cer,'talent',1)||0.6,tag:'followUp',tough:0,element:'wind'});
      }
    }
    // Archer 队友攻击 -> 消耗充能追击回战技点
    const ar=aliveAllies().find(a=>a.ch.id==='archer');
    if(ar && u!==ar && (type==='basic'||type==='skill'||type==='ult') && (ar.marks.charge||0)>0){
      const t=tgt&&tgt.alive?tgt:aliveEnemies()[0];
      if(t){ ar.marks.charge--; deal(ar,t,{scale:'atk',mult:pairN(ar,'talent',0)||2,tag:'followUp',tough:10,element:ar.element}); sGainSp(1); lcHooksFire('onFollowUp',ar,{target:t}); }
    }
    // 缇宝：队友终结技追击
    const tb=aliveAllies().find(a=>a.ch.id==='tribbie');
    if(tb && u!==tb && type==='ult' && !u.marks.tribUltUsed){
      u.marks.tribUltUsed=true;
      hitAll(tb,0.18,'followUp',{element:'quantum',scale:'maxHp'});
      lcHooksFire('onFollowUp',tb,{});
    }
    // 赛飞儿：老主顾受其他目标攻击追击
    const cf=aliveAllies().find(a=>a.ch.id==='cipher');
    if(cf && u!==cf && tgt && tgt.alive && tgt.uid===cf.marks.laoguzhu && (cf.marks.cipherFuTurn||0)!==s.turnCount){
      cf.marks.cipherFuTurn=s.turnCount;
      deal(cf,tgt,{scale:'atk',mult:pairN(cf,'talent',0)||1.5,tag:'followUp',tough:5,element:'quantum'});
      lcHooksFire('onFollowUp',cf,{target:tgt});
    }
    if(cf && tgt && tgt.marks && tgt.uid===cf.marks.laoguzhu){ cf.marks.record=(cf.marks.record||0)+ (tgt.hp>0?0:0); }
    // 大丽花：另一位共舞者攻击击破目标后的追击（简化：击破状态被攻击时概率追击）
    const dh=aliveAllies().find(a=>a.ch.id==='dahlia');
    if(dh && u!==dh && tgt && tgt.broken){
      dh.marks.dhFuCount=dh.marks.dhFuCount||0;
      if(dh.marks.dhFuCount<2){ dh.marks.dhFuCount++; hitBounce(dh,5,0.3,'followUp',dh.element); }
    }
    // 遐蝶忆灵 / 衣匠追击：阿格莱雅间隙织线
    const ag=aliveAllies().find(a=>a.ch.id==='aglaea');
    if(ag && tgt && (type==='basic'||type==='skill') && (u===ag || uSprite(ag,'yijiang'))){
      if(uSprite(ag,'yijiang')) deal(ag,tgt,{scale:'atk',mult:0.3,tag:'followUp',tough:0,element:ag.element});
    }
    // 爻光大吉大利：持有好活当赏时触发欢愉伤害
    const yg=aliveAllies().find(a=>a.ch.id==='yaoguang');
    if(yg && (type==='basic'||type==='skill') && u!==yg && yg.marks.haohuo>0 && tgt && tgt.alive){
      deal(yg,tgt,{scale:'atk',mult:0.2*joyLv(yg),tag:'joy',tough:0,element:u.element});
    }
    // 耀嘉音：普攻后附加伤害 + 切分音
    const ay=aliveAllies().find(a=>a.ch.id==='astra');
    if(ay){
      if(u.marks && (type==='basic'||type==='skill'||type==='ult') && u!==ay){
        // 天赋切分音
        u.marks._t=1;
      }
      if(ay.marks.astraField>0 && type==='basic' && tgt && tgt.alive){
        deal(ay,tgt,{scale:'atk',mult:0.4,tag:'followUp',tough:0,element:ay.element});
      }
    }
    // 刃：无量忿怒/结界充能满 9 追加战技
    const bd=aliveAllies().find(a=>a.ch.id==='blade');
    if(bd && (type==='basic'||type==='skill'||type==='ult') && (bd.marks.wuliang||bd.marks.bladeField)){
      bd.marks.bladeCharge=(bd.marks.bladeCharge||0)+1;
      if(bd.marks.bladeCharge>=9 && bd.hp>1){ bd.marks.bladeCharge-=9; E.gainEnergy(bd,25); if(bd.marks.spSkillFree){ skillLogic(bd,tgt,allyOf(bd),true); } else { skillLogic(bd,tgt,allyOf(bd),true); } }
    }
    // 艾莲咬痕维持：我方回合开始时若场上无咬痕则给最高生命敌方挂上（在 turnStart 处理）
    // 绯英：能量↔好活当赏转化（简化在 turnStart）
    // 光锥 onBasic / afterAttack 钩子
    lcHooksFire('afterAttack',u,{target:tgt,type});
    if(type==='followUp') lcHooksFire('onFollowUp',u,{target:tgt});
  }
  function allyOf(u){ return u; }

  function onEnemyAttacked(attackerEnemy,tgt,amount){
    const s=S(); if(!s) return;
    // 真珠：好活当赏抵挡 60%（在受伤后按比例回血补偿/护盾）
    const pearl=aliveAllies().find(a=>a.ch.id==='pearl');
    if(pearl && (pearl.marks.haohuo||0)>0 && tgt.alive){
      const healBack=amount*0.5;
      E.healUnit(pearl,tgt,healBack,{});
    }
    // 那刻夏/流萤等已有逻辑不动
  }
  B.onEnemyAttackedNew=onEnemyAttacked;

  // 回合开始/结束钩子
  B.rolesTurnStart=function(u){
    const s=S(); if(!s||!u||!u.alive) return;
    u.marks=u.marks||{};
    if(u.side==='enemy'){
      // 敌人的 DOT 已由 onUnitTurnStart 处理；欢愉记忆敌方计数不动
      return;
    }
    if(u.isMemosprite){ return; }
    s.spSpentRound=0;
    // 艾莲天赋维持咬痕
    const ellen=aliveAllies().find(a=>a.ch.id==='ellen');
    if(ellen && !aliveEnemies().some(e=>e.buffs.some(b=>b.id==='bite_mark'))){
      const top=aliveEnemies().sort((a,b)=>b.hp-a.hp)[0];
      if(top) E.addBuff(top,{id:'bite_mark',name:'咬痕',turns:99,mods:{dmgTaken:0.2},source:ellen.uid});
    }
    // 丹恒腾荒 龙灵行动（作为忆灵回合自动走）
    // 万敌 血仇自动战技
    if(u.ch.id==='mydei' && u.marks.xuechou){
      u.marks.defZero=true; u.def=0;
      if(u.marks.mydeiCharge>=150){ u.marks.mydeiCharge-=150; u.marks.autoShenshi=true; }
      skillLogic(u,aliveEnemies()[0],u,true);
      u.energy=Math.min(u.maxEnergy,u.energy+30);
    }
    if(u.marks.autoShenshi){ u.marks.autoShenshi=false; }
    // 星神阿哈 愿力能量同步
    if(u.ch.id==='aha'){ u.energy=u.marks.yuanli||0; }
    // 昔涟 追忆积攒
    const cyr=aliveAllies().find(a=>a.ch.id==='cyrene');
    if(cyr && u!==cyr){
      cyr.marks.zhuiyi=Math.min(27,(cyr.marks.zhuiyi||0)+1);
      if(u.marks.zhuiyiF!==cyr.uid || u.marks.zhuiyiTurn!==s.round){ cyr.marks.zhuiyi=Math.min(27,(cyr.marks.zhuiyi||0)+1); u.marks.zhuiyiF=cyr.uid; u.marks.zhuiyiTurn=s.round; }
      u.energy=Math.min(u.maxEnergy,u.energy+3); // 记忆/辅助充能
    }
    // 知更鸟·晴歌 气氛值随攻击积攒在 onAfterAction 外补
    const rob=aliveAllies().find(a=>a.ch.id==='robin');
    if(rob && u!==rob){ rob.marks.qifen=Math.min(50,(rob.marks.qifen||0)+1); checkRobinBand(rob); }
    // 米迷充能：能量回复累计
    // 阿格莱雅 至高之姿回合递减
    if(u.marks.supreme){
      u.marks.supremeTurns=(u.marks.supremeTurns||2)-1;
      if(u.marks.supremeTurns<=0){ u.marks.supreme=false; u.marks.supremeTurns=null; }
    }
    if(u.marks.ebasicTurns && u.marks.ebasicTurns>0 && u.marks.ebasicTurns<90) u.marks.ebasicTurns--;
    if(u.marks.dahliaField>0){
      u.marks.dahliaField--;
      if(u.marks.dahliaField===0){ aliveAllies().forEach(a=>{ a.flags.breakEff=Math.max(0,(a.flags.breakEff||0)-0.5); }); }
    }
    if(u.marks.tribbieField>0) u.marks.tribbieField--;
    if(u.marks.astraField>0) u.marks.astraField--;
    if(u.marks.cyField>0 && u.marks.cyField<900) u.marks.cyField--;
    if(u.marks.yaoguangField>0){
      u.marks.yaoguangField--;
      const j=joyLv(u)*0.2;
      aliveAllies().forEach(a=>{ a.marks.joyBuffFromYg=j; });
    }
    if(u.marks.hysField>0 && u.ch.id==='hysilens'){
      // 海瑟音结界持续掉血效果
    }
    // 昔涟战技结界无持续时由 cyField 控制
    // 刃无量忿怒
    if(u.ch.id==='blade' && u.marks.wuliang){ u.marks.bladeField=1; }
    // 光锥 onTurnStart
    lcHooksFire('onTurnStart',u,{});
  };

  function memoAct(sp){
    const owner=aliveAllies().find(a=>a.uid===sp.marks.ownerUid&&!a.isMemosprite);
    const ownerId=owner?owner.ch.id:'';
    const target=aliveEnemies().sort((a,b)=>b.hp-a.hp)[0]||aliveEnemies()[0];
    if(!target) return;
    if(sp.spriteKey==='longling'){
      aliveAllies().forEach(a=>{ cleanDebuffs(a); const sh=owner?owner.atk*0.1+200:800; a.shield=Math.max(a.shield,sh); a.shieldTurns=3; });
      sp.marks.enhanced=false;
    } else if(sp.spriteKey==='xiaoyika'){
      const dmgPct=(owner&&owner.marks.healBuff)||0;
      deal(sp,target,{scale:'atk',mult:1.2*(1+dmgPct*0.4),tag:'skill',tough:10,element:sp.element});
      aliveAllies().forEach(a=>{ if(!a.isMemosprite) heal(sp,a,0.02,0,'atk'); });
    } else if(sp.spriteKey==='mimi'){
      const atkM=(owner&&owner.marks.mimiBuff)||1.5;
      hitAll(owner||sp,1.2,'skill',{element:sp.element});
    } else if(sp.spriteKey==='yijiang'){
      // 衣匠高速攻击
      const spdStacks=(owner&&owner.marks.speedStacks)||0;
      const m=1.5+spdStacks*0.2;
      deal(sp,target,{scale:'atk',mult:m,tag:'skill',tough:10,element:sp.element});
    } else if(sp.spriteKey==='silon'){
      deal(sp,target,{scale:'atk',mult:1.8,tag:'skill',tough:15,element:sp.element});
      adjAlive(target).forEach(e=>{ if(e!==target) deal(sp,e,{scale:'atk',mult:1.0,tag:'skill',tough:10,element:sp.element}); });
      // 死龙3回合消失
      sp.marks.lifeCount=(sp.marks.lifeCount||0)+1;
      if(sp.marks.lifeCount>=3 || sp.hp<=0){ removeSprite(owner||sp,'silon'); }
    } else if(sp.spriteKey==='changye'){
      hitAll(sp,0.7,'skill',{element:sp.element});
      deal(sp,target,{scale:'atk',mult:0.7,tag:'skill',tough:0,element:sp.element});
    } else if(sp.spriteKey==='demuoge'){
      // 德谬歌给主C拉条/充能
      const dps=aliveAllies().filter(a=>!a.isMemosprite&&a.ch.id!=='cyrene').sort((a,b)=>b.atk-a.atk)[0];
      if(dps){ E.gainEnergy(dps,dps.maxEnergy); }
      hitAll(sp,1.0,'skill',{element:sp.element});
    } else if(sp.spriteKey==='beixi'||sp.spriteKey==='jiumi'||sp.spriteKey==='pading'){
      const ownerRob=aliveAllies().find(a=>a.ch.id==='robin');
      if(ownerRob) deal(ownerRob,target,{scale:'atk',mult:sp.spriteKey==='pading'?2.4:1.6,tag:'skill',tough:10,element:ownerRob.element});
      sp.av=10000/(sp.spd||150); // 占位，回合流程会再重置
    } else {
      deal(sp,target,{scale:'atk',mult:1.0,tag:'skill',tough:5,element:sp.element});
    }
    lcHooksFire('onMemospriteAttack',owner||sp,{target});
    if(owner && (owner.ch.path==='记忆')){ /* 忆灵普攻回能 */ E.gainEnergy(owner,10); }
    if(owner && owner.lc){
      const P=(window.__LC_PARSED||{})[owner.lc.name];
      if(P && P.hooks.some(h=>String(h.on).indexOf('onMemospriteSkill')>=0)) lcHooksFire('onMemospriteSkill',owner,{target});
      if(P && P.hooks.some(h=>String(h.on).indexOf('onMemospriteSkillAlly')>=0)) lcHooksFire('onMemospriteSkillAlly',owner,{target});
    }
  }

  B.rolesTurnEnd=function(u){
    const s=S(); if(!s||!u) return;
    // 仅在我方回合结束由 ui 调用（u 为刚行动者）
    if(u.marks && u.marks.archerLoop){ /* handled */ }
  };

  // B.beginTurn / B.turnStart 包装
  const origOnUnitTurnStart=B.onUnitTurnStart;
  B.onUnitTurnStart=function(u){
    if(u&&u.isMemosprite){ const r0=origOnUnitTurnStart(u); if(!(r0&&r0.skip)) memoAct(u); return {skip:true,memo:true}; }
    const r=origOnUnitTurnStart(u);
    if(u && u.marks && u.marks.away){
      // 离场队友直接跳过回合（不消耗状态）
      return {skip:true,away:true};
    }
    if(u && u.side==='ally' && !(r&&r.skip)) B.rolesTurnStart(u);
    // 迷迷/昔涟等光环：我方每次恢复能量时迷迷充能（在 gainEnergy 钩子补）
    return r;
  };
  // 包装 nextTurn 跳过离场（marks.away）或 白厄变身期间的其他队友
  const origNextTurn=B.nextTurn;
  B.nextTurn=function(){
    for(let i=0;i<20;i++){
      const u=origNextTurn();
      if(!u) return null;
      if(u.marks && u.marks.away){ u.av=10000/(u.spd||100); continue; }
      if(u.marks && u.marks.awayOthers){ u.av=10000/(u.spd||100); continue; }
      return u;
    }
    return origNextTurn();
  };

  /* ---------- 光锥 hooks 通用执行器 ---------- */
  const HOOK_EVENTS=['onBattleStart','onWaveStart','onUltAlly','onAssist','onSkillAllyOther','onJoySkill','afterAttack','onSkill','onUlt','onTurnStart','onSelfLoseHp','onMemospriteGone','onBasic','onFollowUp','onMemospriteAttack','onMemospriteSkill','onMemospriteSkillAlly','onSkillAttack','onEnemyDebuff','onHit'];
  function lcHooksFire(ev,u,ctx){
    if(!u||!u.lc||u.side!=='ally') return;
    const P=(window.__LC_PARSED||{})[u.lc.name]; if(!P||!P.hooks) return;
    const s=S(); if(!s) return;
    u.marks.lcState=u.marks.lcState||{};
    const st=u.marks.lcState;
    const sup=(u.cfg&&u.cfg.lcSup)||1;
    const tier=(arr)=>{ if(!Array.isArray(arr)) return arr||0; return arr[Math.min(arr.length-1,Math.max(0,sup-1))]||0; };
    P.hooks.forEach((h,hi)=>{
      const onStr=String(h.on||'');
      const list=onStr.split('|').map(x=>x.trim());
      let matched=list.indexOf(ev)>=0;
      if(ev==='afterAttack' && list.indexOf('onMemospriteAttack')>=0 && ctx&&ctx.isMemo) matched=true;
      if(!matched && onStr.indexOf('常驻')>=0) matched=false; // 常驻在结算里算
      if(!matched) return;
      if(h.cooldownTurns){ const key='cd_'+h.id; if((st[key]||0)>s.turnCount) return; st[key]=s.turnCount+h.cooldownTurns; }
      // 条件判定（常见关键词）
      const cond=h.cond||'';
      if(cond){
        if(/能量上限.*300/.test(cond) && u.maxEnergy<300) return;
        if(/战技点上限.*6/.test(cond) && (s.spMax||5)<6) return;
        if(/速度\s*>=\s*170/.test(cond) && u.spd<170) return;
        if(/忆灵在场上/.test(cond) && !s.units.some(x=>x.isMemosprite&&x.alive&&x.marks.ownerUid===u.uid)) return;
        if(/笑点\s*>=\s*10/.test(cond) && (s.xiaodian||0)<10) return;
        if(/消耗.*能量>=140/.test(cond) && (ctx.cost||0)<140) return;
      }
      // stack 叠层处理（stack 型 modsSelf/mods/modsTeam 由 buff stack 控制）
      const stackMax=h.stack&&h.stack.max?h.stack.max:99;
      const applyMods=(target,modsMap,kindTag)=>{
        if(!modsMap||!target) return;
        const out={};
        for(const k in modsMap){
          let val=tier(modsMap[k]);
          if(k==='defIgnore' && modsMap[k] && modsMap[k].length && Math.max.apply(null,modsMap[k])<1) { /* already ratio */ }
          if(k==='xiaodianGain'){ gainXiaodian(target,val); continue; }
          if(k==='energy'){ E.gainEnergy(target,val); continue; }
          if(k==='advancePct'){ advancePct(target,val); continue; }
          if(k==='hpCostPct'){ lossHp(target,val,true); continue; }
          if(k==='dmgTaken'){ /* target enemy debuff */ }
          out[k]=val;
        }
        if(Object.keys(out).length){
          if(h.permanent) out.noDec=true;
          const bId='lcp_'+u.lc.name+'_'+h.id+(kindTag?'_'+kindTag:'');
          const ex=target.buffs.find(b=>b.id===bId);
          if(ex && h.stack && stackMax>1){
            ex.stacks=Math.min(stackMax,(ex.stacks||1)+1);
            const scaled={};
            for(const kk in out) scaled[kk]=out[kk]*(h.permanent?1:ex.stacks);
            if(h.permanent){ const s2={}; for(const kk in out) s2[kk]=out[kk]; ex.mods=Object.assign({},ex.mods,s2); }
            else ex.mods=scaled;
          } else if(!ex || !h.stack || stackMax===1){
            E.addBuff(target,{id:bId,name:h.name||'光锥',turns:h.turns||3,source:u.uid+'_'+hi+(kindTag||''),mods:out,stack:!!(h.stack&&stackMax>1),maxStacks:stackMax});
          } else if(ex){
            ex.turns=Math.max(ex.turns,h.turns||3); ex.mods=out;
          }
        }
      };
      const idField=h.id;
      applyMods(u,h.modsSelf,'s');
      applyMods(u,h.mods,'m');
      if(h.modsTeam) aliveAllies().forEach(a=>applyMods(a,h.modsTeam,'t'));
      if(h.modsTarget) applyMods(ctx.target||ctx.ally||u,h.modsTarget,'tg');
      if(h.modsAlly) aliveAllies().forEach(a=>applyMods(a,h.modsAlly,'al'));
      if(h.modsEnemy){
        const en=ctx.target&&ctx.target.side==='enemy'?[ctx.target]:aliveEnemies();
        en.forEach(e=>applyMods(e,h.modsEnemy,'e'));
      }
      if(h.modsMemosprite){
        aliveAllies().filter(a=>a.isMemosprite&&a.marks.ownerUid===u.uid).forEach(sp=>applyMods(sp,h.modsMemosprite,'sp'));
      }
      // flat 直发
      if(h.flat){
        const f=h.flat;
        if(f.energy) E.gainEnergy(u,f.energy);
        if(f.sp){ s.sp=Math.min(s.spMax,s.sp+f.sp); }
        if(f.advancePct) advancePct(u,f.advancePct/100);
        if(f.spMaxAdd){ s.spMax+=f.spMaxAdd; s.sp=Math.min(s.spMax,s.sp+1); }
      }
      // 特殊回能与加攻
      if(h.id==='lc_memo_energy'){ /* 在 mods.energy 已处理（点数） */ }
      if(h.id==='lc_ult_heal' && h.mods){
        aliveAllies().forEach(a=>heal(u,a,tier(h.mods.healPerAtk),0,'atk'));
        const low=aliveAllies().sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
        if(low) heal(u,low,tier(h.mods.healLowestPerAtk),0,'atk');
      }
      if(h.id==='lc_joy_heal' && h.mods){ aliveAllies().forEach(a=>heal(u,a,tier(h.mods.healPctOfDef),0,'def')); }
      if(h.id==='lc_ul_advance'||h.id==='lc_ult_advance'){ aliveAllies().forEach(a=>advancePct(a,0.24)); }
      if(h.id==='lc_yingshi'){ /* modsSelf + modsEnemy 已处理 */ }
      // 忆灵消失回能（致长夜的星光 mods.energy 是点数数组）
      E.recalc(u);
      aliveEnemies().forEach(e=>E.recalc(e));
    });
  }
  B.lcHooksFire=lcHooksFire;

  function lcAfterHit(att,tgt,dmg,opt){
    if(!att||!att.lc||att.side!=='ally') return;
    const P=(window.__LC_PARSED||{})[att.lc.name]; if(!P) return;
    lcHooksFire('afterAttack',att,{target:tgt});
    lcHooksFire('onHit',att,{target:tgt});
  }

  // 光锥伤害结算期的特殊加成（在主 deal 外包装）
  function lcDamageBonus(att,tgt,opt,baseDmg){
    if(!att||!att.lc||!tgt||tgt.side!=='enemy') return {extraMult:0,defIgnore:0};
    const P=(window.__LC_PARSED||{})[att.lc.name];
    let extraMult=0, defIgnore=0, extraDmgPct=0;
    const s=S(); const sup=(att.cfg&&att.cfg.lcSup)||1;
    const tier=(arr)=>Array.isArray(arr)?(arr[Math.min(arr.length-1,sup-1)]||0):(arr||0);
    if(P){
      // fx 中的特殊伤害项
      if(P.fx.dmgSkillUlt && (opt.tag==='skill'||opt.tag==='ult')) extraMult+=tier(P.fx.dmgSkillUlt);
      if(P.fx.dmgUltFollow && (opt.tag==='ult'||opt.tag==='followUp')) extraMult+=tier(P.fx.dmgUltFollow);
      if(P.fx.dmgSkillFollow && (opt.tag==='skill'||opt.tag==='followUp')) extraMult+=tier(P.fx.dmgSkillFollow);
      (P.hooks||[]).forEach(h=>{
        if(h.mods){
          if(h.mods.ultPerEnergy && opt.tag==='ult') extraMult+=Math.min((h.mods.ultPerEnergy[sup-1]||0.002)*(opt.ultCost||att.maxEnergy), tier(h.mods.ultDmgMax)||1);
          if(h.mods.dmgAll){
            const desc=h.desc||'';
            if(h.cond&&/弱点/.test(h.cond)&&tgt.weak&&tgt.weak.length){ /* 弱点击破加成 */ if(att.marks.addedWeak) extraMult+=tier(h.mods.dmgAll); }
            else if(h.cond&&/护盾/.test(h.cond)){ if(att.shield>0) extraMult+=tier(h.mods.dmgAll); }
            else if(h.cond&&/50%/.test(h.cond)){ if(att.hp/att.maxHp>=0.5) extraMult+=tier(h.mods.dmgAll); }
            else if(h.cond&&/弱点种类|不同属性/.test(h.cond)){ extraMult+=tier(h.mods.dmgAll)*Math.min(7,(tgt.weak||[]).length); }
          }
        }
        if(h.modsEnemy && h.modsEnemy.dmgTaken && (h.cond||'').indexOf('破绽')<0){
          // 常驻条件的易伤（如 until 直到明天的明天）
        }
      });
    }
    // 星魂常驻数值加成（通用：简单解析常见句式在 hookBattleStart/伤害结算）
    return {extraMult,defIgnore};
  }
  B.lcDamageBonus=lcDamageBonus;

  // 包装 B.dmgAction 加入光锥与星魂乘区
  const origDmgAction=B.dmgAction;
  B.dmgAction=function(att,tgt,opt){
    if(!att||!tgt) return origDmgAction(att,tgt,opt);
    opt=opt||{};
    let bonusMult=0, bonusIgnore=0;
    const lb=lcDamageBonus(att,tgt,opt); bonusMult+=lb.extraMult; bonusIgnore+=lb.defIgnore;
    // 新角色对特定状态增伤（天赋/星魂通用简易实现）
    if(att.marks.zhiXingActive && tgt.marks && tgt.marks.zhiXing) bonusMult+=0.3;
    if(att.marks.extraDmgBuff) bonusMult+=att.marks.extraDmgBuff;
    // 新角色天赋：大丽花/黑塔 等特定增伤从 buff mods.dmgBasic/dmgSkill 取
    (att.buffs||[]).forEach(b=>{
      if(b.mods){
        if(opt.tag==='basic'||opt.tag==='ebasic') bonusMult+=(b.mods.dmgBasic||0);
        if(opt.tag==='skill') bonusMult+=(b.mods.dmgSkill||0);
        if(opt.tag==='ult') bonusMult+=(b.mods.dmgUlt||0);
        if(opt.tag==='skill'||opt.tag==='ult') bonusMult+=(b.mods.dmgSkillUlt||0);
      }
    });
    if(att.lcFx){
      if(opt.tag==='basic'||opt.tag==='ebasic') bonusMult+=(att.lcFx.dmgBasic||0);
      if(opt.tag==='skill') bonusMult+=(att.lcFx.dmgSkill||0);
      if(opt.tag==='ult') bonusMult+=(att.lcFx.dmgUlt||0);
    }
    const scaleMult=(att[opt.scale||'atk']||0);
    if(bonusMult||bonusIgnore){
      // 折算进 mult：额外伤害比例
      const orig=opt.mult||1;
      const newOpt=Object.assign({},opt,{mult:orig*(1+bonusMult),defIgnore:(opt.defIgnore||0)+bonusIgnore});
      return origDmgAction(att,tgt,newOpt);
    }
    return origDmgAction(att,tgt,opt);
  };

  /* ---------- 新遗器 hooks（24套） ---------- */
  const RELIC_STATE={};
  function relicHookFire(type,u,ctx){
    const s=S(); if(!s||!u||u.side!=='ally') return;
    const R=window.__RELICS_NEW||{};
    [u.cfg&&u.cfg.relicA, u.cfg&&u.cfg.relicB].forEach((rid,idx)=>{
      if(!rid||!R[rid]) return;
      const same=u.cfg.relicA===u.cfg.relicB?2:1;
      const cnt=idx===1&&u.cfg.relicB===u.cfg.relicA?0:countRelic(u,rid);
      u.marks._relDone=u.marks._relDone||{};
      const key=rid+'_'+type;
      const four=cnt>=4?R[rid].four:null, two=cnt>=2?R[rid].two:null;
      [two,four].forEach((setObj,ti)=>{
        if(!setObj) return;
        const hooks=Array.isArray(setObj.hook)?setObj.hook:(setObj.hook?[setObj.hook]:[]);
        if(!hooks.length) return;
        // battleStart 处理
        if(type==='battleStart'){
          if(rid==='r00'){ if(u.spd<95) addBuffSame(u,{id:'r00cr',name:'诗人暴击',turns:99,noDec:true,mods:{cr:0.32}}); else if(u.spd<110) addBuffSame(u,{id:'r00cr',name:'诗人暴击',turns:99,noDec:true,mods:{cr:0.2}}); }
          if(rid==='r01'){ if(u.atk>=3600) u.marks.dotBonus=(u.marks.dotBonus||0)+0.24; else if(u.atk>=2400) u.marks.dotBonus=(u.marks.dotBonus||0)+0.12; }
          if(rid==='r04' && uSprite(u,'yijiang')) { /* 在面板动态补 */ }
          if(rid==='r11'){ if(joyLv(u)>=0.4) advancePct(u,0.4); }
          if(rid==='r15'){
            const n=aliveAllies().length; const diff=Math.abs(n-4);
            const per=(n<4?0.12:0.09)*(n<4?Math.min(4,diff):Math.min(4,diff));
            addBuffSame(u,{id:'r15dmg',name:'乐园',turns:99,noDec:true,mods:{dmgAll:per*diff}});
          }
          if(rid==='r16'){ /* 忆灵在场时动态 */ }
          if(rid==='r17'){ if(u.spd>=160) addBuffSame(u,{id:'r17cr',name:'卜者',turns:99,noDec:true,mods:{cr:0.18}}); else if(u.spd>=120) addBuffSame(u,{id:'r17cr',name:'卜者',turns:99,noDec:true,mods:{cr:0.1}}); }
          if(rid==='r18'){ u.marks.r18Stacks=Math.min(3,(u.marks.r18Stacks||0)+1); }
          if(rid==='r19'){ if(u.spd>=145) aliveAllies().forEach(a=>addBuffSame(a,{id:'r19be',name:'亚空击破',turns:99,noDec:true,mods:{be:0.18}})); }
          if(rid==='r23'){ if(aliveAllies().some(a=>a!==u&&a.ch.version===u.ch.version)) addBuffSame(u,{id:'r23cd',name:'领航员',turns:99,noDec:true,mods:{cd:0.32}}); }
        }
        // afterAttack：忆灵攻击 或 条件
        if(type==='afterAttack'){
          if(rid==='r01' && setObj.dotDmg){ /* handled by dot */ }
          if(rid==='r02'){ /* 助力在成为目标时叠 */ }
          if(rid==='r04' && ctx.isMemo){ addBuffSame(u,{id:'r04cd',name:'英豪暴伤',turns:2,mods:{cd:0.3}}); }
          if(rid==='r07' && ctx.target && ctx.target.side==='enemy'){
            // 施加减防 -> 全队助燃
            addBuffSame(ctx.target,{id:'r07shred',name:'异端减防',turns:2,mods:{defShred:0.06}});
            if(!s._r07Active){ aliveAllies().forEach(a=>addBuffSame(a,{id:'zhuran',name:'助燃',turns:2,mods:{dmgAll:0.15}})); }
          }
          if(rid==='r09'){ /* 笑点叠层在伤害结算 */ }
          if(rid==='r14'){ addBuffSame(u,{id:'r14atk',name:'贪噬',turns:2,mods:{atkPct:0.2}}); }
        }
        if(type==='afterBasic' && rid==='r14') addBuffSame(u,{id:'r14atk',name:'贪噬',turns:2,mods:{atkPct:0.2}});
        if(type==='afterBasic'||type==='afterSkill'){
          if(rid==='r22' && uSprite(u,'yijiang')){
            addBuffSame(u,{id:'r22hp',name:'救世主',turns:99,noDec:true,mods:{hpPct:0.24}});
            aliveAllies().forEach(a=>addBuffSame(a,{id:'r22dmg',name:'救世',turns:99,noDec:true,mods:{dmgAll:0.15}}));
          }
        }
        if(type==='afterSkill' && rid==='r12'){
          if((s.spSpentRound||0)>=3) addBuffSame(u,{id:'r12cd',name:'天国',turns:3,mods:{cd:0.32}});
        }
        if(type==='afterBuffApplied'||type==='afterHeal'){
          if(rid==='r05'){
            const last=u.marks.r05Last||-99;
            if(s.turnCount-last>=2){ u.marks.r05Last=s.turnCount; addBuffSame(u,{id:'r05spd',name:'甘霖',turns:2,mods:{spdPct:0.06}}); aliveAllies().forEach(a=>addBuffSame(a,{id:'r05cd',name:'甘霖·暴伤',turns:2,mods:{cd:0.15}})); }
          }
          if(rid==='r13' && ctx.target && ctx.target!==u){
            addBuffSame(ctx.target,{id:'r13joy',name:'伶人欢愉',turns:3,mods:{joyPct:0.16}});
            if((u.marks.haohuo||0)>=10) aliveAllies().forEach(a=>addBuffSame(a,{id:'r13cd',name:'伶人暴伤',turns:3,mods:{cd:0.12}}));
          }
        }
        if(type==='afterUlt' && rid==='r02'){
          if(u.marks.r02Stacks>=2){ u.marks.r02Stacks=0; addBuffSame(u,{id:'r02atk',name:'助力·爆发',turns:1,mods:{atkPct:0.48}}); }
        }
        if(type==='onTargetedByAlly' && rid==='r02'){
          u.marks.r02Stacks=Math.min(2,(u.marks.r02Stacks||0)+1);
        }
      });
    });
  }
  function countRelic(u,id){ return (u.cfg.relicA===id?1:0)+(u.cfg.relicB===id?1:0); }
  B.relicHookFire=relicHookFire;

  // 治疗钩子（core.js G.hooks.heal）+ 战斗开始触发
  G.hooks=G.hooks||{};
  const oldHealHook=G.hooks.heal;
  G.hooks.heal=function(src,tgt,real){
    if(oldHealHook) oldHealHook(src,tgt,real);
    if(src&&src.side==='ally'){ relicHookFire('afterHeal',src,{target:tgt}); }
  };
  const oldEventHook=G.hooks.event;
  G.hooks.event=function(ev){
    if(oldEventHook) oldEventHook(ev);
  };

  // 包装 B.start：开局光锥/遗器/角色被动
  const origStart=B.start;
  B.start=function(teamCfg,waveN){
    const s=origStart(teamCfg,waveN);
    // 欢愉命途人数加战技点上限（部分光锥）
    aliveAllies().forEach(u=>{
      u.marks=u.marks||{};
      u.energy=u.maxEnergy*0.5; // 新角色也半能量起步（旧角色 mkAlly 已半能量，保持一致）
      if(u.ch.id==='saber') u.marks.coreRes=1;
      if(u.ch.id==='castorice') u.marks.xinRui=0;
      if(u.ch.id==='theherta'){ u.marks.inspire=1; aliveEnemies().forEach(e=>E.addBuff(e,{id:'jiedu',name:'解读',turns:99,mods:{},source:u.uid}) && (e.buffs.find(x=>x.id==='jiedu').stacks=3)); }
      if(u.ch.id==='ashveil') u.marks.charge=2;
      if(u.ch.id==='sw999') u.marks.hideScore=0;
      if(u.ch.id==='blade') u.marks.bladeField=1;
      if(u.ch.id==='cyrene') u.marks.zhuiyi=6;
      if(u.ch.id==='hyacine') summonSprite(u,'xiaoyika','小伊卡',{hp:u.maxHp*0.5,spd:130,atk:u.atk*0.6});
      if(u.ch.id==='evernight') summonSprite(u,'changye','长夜',{hp:u.maxHp*0.5,spd:160,atk:u.atk*1.1});
      if(u.ch.id==='himekonova'){ u.marks.assistLeft=2; aliveAllies().forEach(a=>a.marks.assistReady=1); }
      // 风堇/缇宝等光环初始
      if(u.ch.id==='tribbie'){ aliveAllies().forEach(a=>addBuffSame(a,{id:'trib_res0',name:'缇宝穿透',turns:99,noDec:true,mods:{resPen:0.12}})); }
      if(u.ch.id==='cyrene'){ aliveAllies().forEach(a=>addBuffSame(a,{id:'cy_dmg',name:'涟漪祝福',turns:99,noDec:true,mods:{dmgAll:0.2}})); }
      if(u.ch.id==='dahlia'){ E.gainEnergy(u,35); const partner=aliveAllies().filter(a=>a!==u).sort((a,b)=>(b.breakEffect||0)-(a.breakEffect||0))[0]; if(partner){ u.marks.partnerUid=partner.uid; } }
      if(u.ch.id==='aglaea') summonSprite(u,'yijiang','衣匠',{hp:u.maxHp*0.5,spd:u.spd*1.4,atk:u.atk*0.9});
      relicHookFire('battleStart',u,{});
      lcHooksFire('onBattleStart',u,{});
      E.recalc(u);
    });
    // 新光锥 欢愉队伍 spMax 加成
    const joyCnt=aliveAllies().filter(a=>a.ch.path==='欢愉').length;
    aliveAllies().forEach(u=>{
      if(u.lc && u.lc.name==='花花世界迷人眼'){ s.spMax+=Math.min(3,joyCnt); }
    });
    // 光锥波次回能 onWaveStart
    aliveAllies().forEach(u=>lcHooksFire('onWaveStart',u,{}));
    s.avInitDone=true;
    return s;
  };

  // 包装 B.autoAction：支持新角色自动逻辑
  const origAuto=B.autoAction;
  B.autoAction=function(u){
    if(u.side==='enemy') return origAuto(u);
    const s=S(); if(!s) return null;
    if(u.side==='ally' && OLD_IDS.indexOf(u.ch.id)>=0) return origAuto(u);
    const enemies=aliveEnemies(); if(!enemies.length) return null;
    const first=enemies[0];
    const id=u.ch.id;
    // 特殊能量角色判定（aha 愿力、cyrene 追忆、sw999 隐藏分）
    let ultReady=u.energy>=u.maxEnergy-1e-6;
    if(id==='aha') ultReady=(u.marks.yuanli||0)>=8;
    if(id==='cyrene') ultReady=(u.marks.zhuiyi||0)>=24 || ((u.marks.zhuiyi||0)>=12 && u.marks.lianyi);
    if(id==='sw999') ultReady=!u.marks.invincible && (u.marks.hideScore||0)>=60;
    if(u.marks.noEnergyUlt) ultReady=false;
    if(ultReady && !(id==='blade' && u.hp<=1)){
      if(id==='pearl') return {type:'ult',target:null,ally:(aliveAllies().find(a=>a!==u&&!a.isMemosprite)||u).uid};
      if(id==='robin'||id==='tbela'){ const best=aliveAllies().filter(a=>a!==u&&!a.isMemosprite).sort((a,b)=>b.atk-a.atk)[0]; return {type:'ult',target:first.uid,ally:(best||u).uid}; }
      return {type:'ult',target:first.uid,ally:u.uid};
    }
    if(u.marks.away) return null;
    // 流光溢彩 / 强化战技角色（大黑塔有灵感优先战技）
    if(id==='theherta' && (u.marks.inspire>0) && canUseSkillNew(u)) return {type:'skill',target:first.uid,ally:u.uid};
    if(id==='mydei' && u.marks.xuechou) return {type:'skill',target:first.uid,ally:u.uid};
    if(id==='saber' && (u.marks.coreRes||0)>=12) return {type:'skill',target:first.uid,ally:u.uid};
    if(id==='phainon' && !u.marks.khaslana){ return {type:'skill',target:first.uid,ally:u.uid}; }
    if(canUseSkillNew(u)){
      const tg=TARGETS[id].skill;
      if(tg==='ally'){ const best=aliveAllies().filter(a=>!a.isMemosprite).sort((a,b)=>(id==='pearl'?a.hp/a.maxHp-b.hp/b.maxHp:b.atk-a.atk))[0]; return {type:'skill',target:first.uid,ally:(best||u).uid}; }
      return {type:'skill',target:first.uid,ally:u.uid};
    }
    return {type:'basic',target:first.uid,ally:u.uid};
  };

  // 包装 B.act 支持新角色 + 修复 刻律德菈/军功/星神阿哈 终结技条件
  const origAct=B.act;
  B.act=function(u,actionType,targetUid,allyUid,opts){
    const s=S();
    if(s&&s.phase==='battle'&&u&&u.alive){
      const id=u.ch.id;
      // 特殊能量终结技门禁放行
      const insert=!!(opts&&opts.insert);
      const specialUlt = id==='aha' ? (u.marks.yuanli||0)>=8 : id==='cyrene' ? ((u.marks.zhuiyi||0)>=24 || ((u.marks.zhuiyi||0)>=12&&u.marks.lianyi)) : id==='sw999' ? ((u.marks.hideScore||0)>=60 && !u.marks.invincible) : false;
      if(actionType==='ult' && specialUlt){
        if(insert) { /* insert ok */ } else { s.turnCount=(s.turnCount||0)+1; }
        // 处理 u.extra 不额外递增 turnCount
        u.energy=u.maxEnergy;
        const tgt=s.units.find(x=>x.uid===targetUid&&x.alive)||s.enemies.find(e=>e.alive);
        const ally=s.allies.find(x=>x.uid===allyUid&&x.alive)||u;
        ultLogic(u,tgt,ally);
        u.energy=0;
        lcHooksFire('onUlt',u,{target:tgt,ally:ally});
        const res={ok:true,events:[],logs:[]}; B.checkEnd(); return res;
      }
      // 花火等旧角色之外：调用 genericAct
      if(OLD_IDS.indexOf(id)<0){
        if(insert && actionType!=='ult') return null;
        if(!insert){ if(s.current&&s.current!==u) return null; s.turnCount=(s.turnCount||0)+1; }
        else { if(s.phase!=='battle') return null; }
        if(actionType==='skill' && !canUseSkillNew(u)) return {ok:false,reason:'战技点不足'};
        if(actionType==='ult' && u.marks.noEnergyUlt) return {ok:false,reason:'当前状态无法释放'};
        const tgt=s.units.find(x=>x.uid===targetUid&&x.alive)||s.enemies.find(e=>e.alive);
        const ally=s.allies.find(x=>x.uid===allyUid&&x.alive)||u;
        const logStart=s.log.length;
        genericAct(u,actionType,tgt,ally,{});
        // 额外回合（白厄、万敌等 extra 计数由 ui 循环处理；这里给额外回合 flag 同步）
        const res={ok:true,events:[],logs:s.log.slice(logStart)};
        B.checkEnd();
        return res;
      }
      // 旧 8 角色：执行完挂联动（追击/光锥/遗器）
      const r=origAct(u,actionType,targetUid,allyUid,opts);
      if(r&&r.ok){
        const tgt=s.units.find(x=>x.uid===targetUid)||null;
        onAfterAction(u,actionType,tgt);
        relicHookFire(actionType==='ult'?'afterUlt':actionType==='skill'?'afterSkill':'afterBasic',u,{target:tgt});
        if(actionType==='ult'){ lcHooksFire('onUlt',u,{target:tgt}); if(u.lc&&u.lc.name==='舞！舞！舞！'){ aliveAllies().forEach(a=>advancePct(a,0.24)); } }
        if(actionType==='skill') lcHooksFire('onSkill',u,{target:tgt});
        B.checkEnd();
        // 欢愉/星魂简单补能
        E.recalc(u);
      }
      return r;
    }
    return origAct(u,actionType,targetUid,allyUid,opts);
  };

  // 包装 skillMeta 让新角色技能描述与当前强化状态匹配
  const origMeta=B.skillMeta;
  B.skillMeta=function(u){
    const list=origMeta(u);
    if(!u||OLD_IDS.indexOf(u.ch.id)>=0) return list;
    const m=u.ch.skills;
    list[0]={type:'basic',name:(isEnhancedBasic(u)&&m.ebasic?m.ebasic.name:m.basic.name)+(isEnhancedBasic(u)?'（强化）':''),desc:(isEnhancedBasic(u)&&m.ebasic?m.ebasic.desc:m.basic.desc).split('\n')[0]};
    list[1]={type:'skill',name:m.skill.name,desc:m.skill.desc.split('\n')[0]};
    list[2]={type:'ult',name:m.ult.name,desc:m.ult.desc.split('\n')[0]};
    return list;
  };

  // 在 turnStart 时也触发遗器 turnStart（r18 移除层）
  // 修复 E.recalc 后额外固定攻击（星魂/光锥 flat 攻击力）不被覆盖：挂钩 recalc
  const origRecalc=E.recalc;
  E.recalc=function(u){
    origRecalc(u);
    if(u.marks && u.marks.astraAtkFlat) u.atk+=Math.round(u.marks.astraAtkFlat);
    if(u.marks && u.marks.jungongAtk) u.atk+=Math.round(u.marks.jungongAtk);
    if(u.ch && u.ch.id==='sw999' && u.marks.hideScore!=null){
      // 隐藏分转暴击率/暴伤
      const hs=u.marks.hideScore;
      const crBonus=Math.min(0.95, hs*0.002);
      u.critRate=Math.min(1,Math.max(u.critRate,0.05+crBonus));
      if(hs*0.002>0.95) u.critDmg+= (hs*0.002-0.95)*2;
    }
    if(u.marks && u.marks.joyBuffFromYg){ /* 欢愉度结算在 joyLv */ }
  };

  // 受伤时也触发新机制（由 battle.js enemyAct 结束时 G.hooks 调用或包 enemyAct）
  const origEnemyAct=B.enemyAct;
  B.enemyAct=function(u){
    const s=S();
    const before=s.allies.map(a=>({a,hp:a.hp,alive:a.alive}));
    const r=origEnemyAct(u);
    // 对嘲讽目标修正已在 enemyAct 内；这里补新角色受击天赋
    before.forEach(b=>{
      const afterHp=b.a.hp;
      if(b.a.alive && afterHp<b.hp){
        const lost=b.hp-afterHp;
        onSelfLoseHp(b.a,lost);
        // 赛飞儿/砂金/盾反：光锥或星魂受击效果已在 battle.js
        // 存护命途受击反击/盾机制：砂金持有护盾被打简易处理
      }
      if(b.a && b.a.marks && b.a.marks.recordSpGain){}
    });
    // 白厄火种/万敌充能已由 onSelfLoseHp 处理
    return r;
  };

})();
