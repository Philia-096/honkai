/*
 * starrail-ui / design/relics_new.js  (纯数据，不改 src/)
 * 覆盖 GAME.RELICS 中由 core.js setFx 未处理的新套装 r00~r23（24 套）。
 * 前 11 套（passer/knight/hunter/prisoner/eagle/thief/band/genius/ironcav/musketeer/messenger）
 * 仍由 src/core.js 的 setFx 处理，不在此文件。
 *
 * ── 字段字典 ──────────────────────────────────────────────
 * 数值单位：除 spd 为固定值(点)外，均为百分数数值（10 表示 10%）。
 * 值的三形态：
 *   1) 数字         —— 固定值，如 cd:16 → 暴击伤害+16%
 *   2) {lo,hi}      —— 原文本两档（如 20%/32%），对应档位 idx 0/1
 *   3) [v0,v1,...]  —— 多档，idx 从 0 起（如 5 档叠影/遗器效果）
 *   4) {cap,per,min}—— 动态值：按条件线性成长，实际 = min(cap, (x-min)*per)
 * 字段：
 *   hpPct 生命上限%        atkPct 攻击力%        defPct 防御力%
 *   spd 速度(固定点)       spdPct 速度%          cr 暴击率%        cd 暴击伤害%
 *   dmgAll 造成伤害%       dmgBonus:{el} 某属性/某类伤害%（el: physical/fire/ice/
 *                          lightning/wind/quantum/imaginary；亦支持 basic/skill/ult/dot）
 *   dmgBasic 普攻伤害%     dmgSkill 战技伤害%    dmgUlt 终结技伤害%
 *   dotDmg 持续伤害%       healBonus 治疗量%     shieldBonus 护盾量%
 *   be 击破特攻%           err 能量恢复效率%     effRes 效果抵抗%   effHit 效果命中%
 *   defIgnore 无视防御%（对目标减防/穿防）      defShred 防御力降低%   resPen 抗性穿透%
 *   dmgTaken 易伤%         advance 行动提前%      jubilee 欢愉度%（4.x 特殊机制）
 *   (特殊机制字段: 欢愉度/笑点/好活当赏 仅以数值占位或写入 note，
 *    引擎若未实现则只作备注)
 *
 * two/four 层结构：
 *   stat字段: 值   —— 该档常驻或该档触发后生效的属性
 *   desc           —— 条件/触发说明（触发型必有）
 *   hook           —— 建议挂载点，取自：
 *                     battleStart / afterUlt / afterSkill / afterBasic / afterAttack /
 *                     afterHeal / afterKill / afterBuffApplied / enemyKilled
 *                     （可为数组；r18 的移除时机另见 removeHook）
 *   threshold      —— 条件阈值（按原文本，单位同面板）
 *   duration/stack —— 持续回合 / 叠层规则
 *   team/summon    —— 影响我方全体 / 涉及忆灵
 *   cond           —— 当同一字段既有常驻又有条件加成时，条件加成放此处
 *                     （对象或数组：{stat:{字段:值},desc,hook,...}）
 *   note           —— 特殊机制或实现注意
 *   four:null      —— 位面饰品无 4 件套效果（原数据 four 为空字符串）
 * ──────────────────────────────────────────────────────────
 */
const RELICS_NEW = {
  r00: {
    name: '哀歌覆国的诗人', cat: '隧洞遗器',
    two: { dmgBonus: { quantum: 10 } },
    four: {
      spdPct: -8,
      cr: { lo: 20, hi: 32 },
      desc: '进入战斗前，若装备者速度<110（一档）/95（二档），暴击率+20%/32%，该效果同时对装备者的忆灵生效',
      hook: 'battleStart',
      threshold: { spdLo: 110, spdHi: 95 },
      summon: true,
      note: '速度-8%为常驻；暴击率对装备者与忆灵同时生效（忆灵无独立暴击面板时需在忆灵伤害处叠加）'
    }
  },
  r01: {
    name: '沉欢醉饮的海隅', cat: '位面饰品',
    two: {
      atkPct: 12,
      dotDmg: { lo: 12, hi: 24 },
      desc: '装备者攻击力≥2400（一档）/3600（二档）时，造成的持续伤害额外+12%/24%',
      hook: 'battleStart',
      threshold: { atkLo: 2400, atkHi: 3600 },
      note: '持续伤害加成按战斗中面板攻击力动态判定'
    },
    four: null
  },
  r02: {
    name: '恶海逐波的船长', cat: '隧洞遗器',
    two: { cd: 16 },
    four: {
      atkPct: 48,
      stacks: { buff: '助力', max: 2 },
      desc: '装备者成为其他我方目标的技能目标时获得1层【助力】，最多2层；施放终结技时若持有2层【助力】，消耗全部【助力】使攻击力+48%，持续1回合',
      hook: 'afterUlt',
      duration: 1,
      note: '叠层来源为被友方技能选中（施放战技/终结技时扫描目标）；终结技触发后【助力】清零；若未持有2层则不消耗、不触发'
    }
  },
  r03: {
    name: '寰宇生研院', cat: '位面饰品',
    two: {
      dmgAll: { cap: 32, per: 0.2, min: 200 },
      desc: '进入战斗时，若装备者能量上限≥200，每超过1点使造成的伤害+0.2%，最多+32%',
      hook: 'battleStart',
      threshold: { energyMax: 200, perPoint: 0.2, cap: 32 },
      note: '实际增伤 = min(32, (能量上限-200)*0.2)%；上限200点以外无额外收益'
    },
    four: null
  },
  r04: {
    name: '凯歌祝捷的英豪', cat: '隧洞遗器',
    two: { atkPct: 12 },
    four: {
      spdPct: 6,
      cd: 30,
      desc: '装备者的忆灵在场时，装备者速度+6%；装备者的忆灵攻击时，装备者和忆灵的暴击伤害+30%，持续2回合',
      hook: ['battleStart', 'afterAttack'],
      duration: 2,
      summon: true,
      note: '速度+6%为忆灵在场常驻判定；暴伤为忆灵攻击后触发、同时作用于装备者和忆灵'
    }
  },
  r05: {
    name: '烈阳惊雷的女武神', cat: '隧洞遗器',
    two: { spdPct: 6 },
    four: {
      spdPct: 6,
      cd: 15,
      desc: '装备者及其忆灵为我方目标（不含装备者及忆灵自身）提供治疗后，装备者获得【甘霖】，每回合最多触发1次，持续2回合；持有【甘霖】时装备者速度+6%，我方全体暴击伤害+15%（不可叠加）',
      hook: 'afterHeal',
      duration: 2,
      team: true,
      summon: true,
      buff: '甘霖',
      note: '全队暴伤+15%；每回合仅触发1次并需回合计数重置；治疗来源可为装备者或其忆灵'
    }
  },
  r06: {
    name: '零号关卡朋克洛德', cat: '位面饰品',
    two: {
      jubilee: 8,
      cd: { lo: 20, hi: 32 },
      desc: '使装备者欢愉度提高8%；战斗中欢愉度首次达到40%（一档）/80%（二档）时，装备者暴击伤害+20%/32%',
      hook: 'afterBuffApplied',
      threshold: { jubileeLo: 40, jubileeHi: 80 },
      special: '欢愉度',
      note: '欢愉度为 4.x 特殊机制，需引擎支持；仅“首次达到”时触发一次，之后不重复叠加'
    },
    four: null
  },
  r07: {
    name: '叩问天工的名冶', cat: '隧洞遗器',
    two: { hpPct: 12 },
    four: {
      cd: 28,
      dmgAll: 15,
      desc: '装备者对处于“防御力降低”状态的敌方目标造成的暴击伤害+28%；装备者对敌方目标施加防御力降低状态后，我方全体获得【助燃】，持续2回合（不可叠加），持有【助燃】的我方目标造成伤害+15%；该效果在装备者施放攻击后可再次触发',
      hook: 'afterAttack',
      duration: 2,
      team: true,
      debuff: 'defDown',
      buff: '助燃',
      note: '“防御力降低”必须是真实 debuff 状态（非无视防御/穿防）；全队增伤；触发条件为装备者成功施加该状态，攻击后可再次触发'
    }
  },
  r08: {
    name: '谧宁拾骨地', cat: '位面饰品',
    two: {
      hpPct: 12,
      cd: 28,
      desc: '使装备者生命上限提高12%；当装备者生命上限≥5000点时，装备者及其忆灵暴击伤害+28%',
      hook: 'battleStart',
      threshold: { hp: 5000 },
      summon: true,
      note: '暴伤仅装备者与忆灵，非全队；生命上限按战斗中面板判定'
    },
    four: null
  },
  r09: {
    name: '闪耀功勋的魔法少女', cat: '隧洞遗器',
    two: { cd: 16 },
    four: {
      defIgnore: 10,
      defIgnoreMax: 10,
      desc: '装备者及其忆灵造成的欢愉伤害无视目标10%防御力；我方每累计获得5点笑点，欢愉伤害额外无视目标1%防御力，最多叠加10层',
      hook: 'afterBuffApplied',
      summon: true,
      stackPer: 5,
      maxStacks: 10,
      special: '欢愉伤害/笑点',
      note: '仅对“欢愉伤害”生效；需全队累计笑点计数器（每5点1层，上限10层，合计最多20%穿防）'
    }
  },
  r10: {
    name: '千星荟萃之城', cat: '位面饰品',
    two: {
      atkPct: 24,
      cd: 12,
      desc: '装备者施放追加攻击时，攻击力提高24%，持续2回合；敌方目标被消灭时，我方全体在本场战斗中暴击伤害+12%（不可叠加）',
      hook: ['afterAttack', 'afterKill'],
      duration: 2,
      team: true,
      note: '攻击力提升仅装备者且需 opt.tag 标记追加攻击；全队暴伤为击杀后本场永久+12%一次（不可叠加）'
    },
    four: null
  },
  r11: {
    name: '神的瞬息欢愉', cat: '位面饰品',
    two: {
      spdPct: 6,
      advance: 40,
      desc: '使装备者速度提高6%；当装备者欢愉度≥40%时，进入战斗时立刻使行动提前40%',
      hook: 'battleStart',
      threshold: { jubilee: 40 },
      special: '欢愉度',
      note: '欢愉度为 4.x 特殊机制；行动提前40% → av *= 0.6（仅开局一次）'
    },
    four: null
  },
  r12: {
    name: '天国@直播间', cat: '位面饰品',
    two: {
      cd: 16,
      desc: '使装备者暴击伤害提高16%；若在同一回合内消耗≥3点战技点，额外使装备者暴击伤害提高32%，持续3回合',
      hook: 'afterSkill',
      threshold: { spPerTurn: 3 },
      duration: 3,
      cond: {
        stat: { cd: 32 },
        desc: '同一回合内消耗≥3点战技点时触发',
        hook: 'afterSkill',
        threshold: { spPerTurn: 3 },
        duration: 3
      },
      note: '需按回合统计战技点消耗；条件加成与基础16%可叠加、持续3回合'
    },
    four: null
  },
  r13: {
    name: '戏梦点星的伶人', cat: '隧洞遗器',
    two: { spdPct: 6 },
    four: {
      jubilee: 16,
      cd: 12,
      desc: '装备者对我方其他单体目标施放战技或终结技时，技能目标欢愉度+16%，持续3回合；若装备者持有的“好活当赏”≥10点，额外使我方全体暴击伤害+12%，持续3回合',
      hook: ['afterSkill', 'afterUlt'],
      duration: 3,
      team: true,
      threshold: { haohuo: 10 },
      special: '欢愉度/好活当赏',
      note: '欢愉度作用于被选中的友方单体（非装备者自身）；暴伤为全队；条件为装备者好活当赏≥10点'
    }
  },
  r14: {
    name: '贪噬禁果的异端', cat: '隧洞遗器',
    two: { cd: 12 },
    four: {
      dmgBasic: 36,
      atkPct: 20,
      desc: '使装备者普攻造成的伤害提高36%；装备者施放普攻时，攻击力提高20%，持续2回合',
      hook: 'afterBasic',
      duration: 2,
      note: '普攻增伤为常驻；攻击力加成为施放普攻后触发、持续2回合（可刷新）'
    }
  },
  r15: {
    name: '妖精织梦的乐园', cat: '位面饰品',
    two: {
      dmgAll: { lo: 9, hi: 12 },
      maxStacks: { lo: 4, hi: 3 },
      desc: '队伍中当前在场的我方目标数量不等于4时，每多/少1名我方目标，装备者及其忆灵造成的伤害提高9%/12%，最多叠加4/3层',
      hook: ['battleStart', 'afterKill'],
      summon: true,
      note: '仅装备者与忆灵；层数 = |在场人数-4|；在场人数变化（死亡/召唤）需重算；两档为 9%×4层 / 12%×3层'
    },
    four: null
  },
  r16: {
    name: '永恒之地翁法罗斯', cat: '位面饰品',
    two: {
      cr: 8,
      spdPct: 8,
      desc: '使装备者暴击率提高8%；装备者的忆灵在场时，我方全体速度提高8%（不可叠加）',
      hook: 'battleStart',
      team: true,
      summon: true,
      note: '速度+8%为全队且不可叠加，仅忆灵在场时生效；暴击率仅装备者'
    },
    four: null
  },
  r17: {
    name: '应天涉远的卜者', cat: '隧洞遗器',
    two: { spdPct: 6 },
    four: {
      cr: { lo: 10, hi: 18 },
      jubilee: 10,
      desc: '进入战斗前，若装备者速度≥120（一档）/160（二档），暴击率+10%/18%；装备者每场战斗首次施放欢愉技时，我方全体欢愉度+10%（不可叠加）',
      hook: ['battleStart', 'afterSkill'],
      threshold: { spdLo: 120, spdHi: 160 },
      team: true,
      special: '欢愉度/欢愉技',
      note: '欢愉技为 4.x 特殊技能类型（若引擎无此 tag，建议在施放时按角色标记判定）；全队欢愉度每场仅一次'
    }
  },
  r18: {
    name: '星如我见的领航员', cat: '隧洞遗器',
    two: { atkPct: 12 },
    four: {
      dmgSkill: 18,
      dmgUlt: 18,
      stacks: { max: 3 },
      desc: '装备者进入战斗时/施放战技时，使战技和终结技造成的伤害提高18%，最多叠加3层；装备者回合开始时/施放终结技后，移除1层该效果',
      hook: ['battleStart', 'afterSkill'],
      removeHook: ['turnStart', 'afterUlt'],
      note: '层数制增伤（每层18%，最高3层=54%）；增层与减层时机分离，回合开始/终结技后各移除1层'
    }
  },
  r19: {
    name: '亚空异容所', cat: '位面饰品',
    two: {
      spdPct: 6,
      be: 18,
      desc: '使装备者速度提高6%；装备者速度≥145时，进入战斗后使我方全体击破特攻提高18%（不可叠加）',
      hook: 'battleStart',
      threshold: { spd: 145 },
      team: true,
      note: '击破特攻为全队加成、不可叠加；仅进入战斗时判定一次'
    },
    four: null
  },
  r20: {
    name: '渊思寂虑的巨树', cat: '位面饰品',
    two: {
      spdPct: 6,
      healBonus: { lo: 12, hi: 20 },
      desc: '使装备者速度提高6%；当装备者速度≥135（一档）/180（二档）时，装备者及其忆灵的治疗量提高12%/20%',
      hook: 'battleStart',
      threshold: { spdLo: 135, spdHi: 180 },
      summon: true,
      note: '治疗量加成作用于装备者与忆灵，非全队；按战斗中面板速度判定'
    },
    four: null
  },
  r21: {
    name: '自匿星芒的隐士', cat: '隧洞遗器',
    two: { shieldBonus: 10 },
    four: {
      shieldBonus: 12,
      cd: 15,
      desc: '使装备者提供的护盾量提高12%；我方目标持有装备者提供的护盾时，暴击伤害提高15%',
      hook: 'afterBuffApplied',
      team: true,
      note: '仅“装备者提供”的护盾计入判定（护盾需记录 owner/来源）；全队暴伤在持有该护盾期间生效'
    }
  },
  r22: {
    name: '再创天地的救世主', cat: '隧洞遗器',
    two: { cr: 8 },
    four: {
      hpPct: 24,
      dmgAll: 15,
      desc: '装备者施放普攻或战技后，若装备者的忆灵在场，使装备者及其忆灵生命上限提高24%，我方全体造成的伤害提高15%，持续至装备者下次施放普攻或战技后',
      hook: ['afterBasic', 'afterSkill'],
      team: true,
      summon: true,
      duration: '至装备者下次施放普攻或战技后',
      note: '持续期内再次施放普攻/战技为刷新覆盖而非叠加；生命上限加成仅装备者与忆灵，增伤为全队'
    }
  },
  r23: {
    name: '坠星启航地', cat: '位面饰品',
    two: {
      cr: 8,
      cd: 32,
      desc: '使装备者暴击率提高8%；进入战斗时，若装备者与另一名队友均为“开拓同行”角色，装备者暴击伤害提高32%',
      hook: 'battleStart',
      threshold: { trait: '开拓同行', allies: 1 },
      special: '开拓同行',
      note: '需判定队伍中至少还有1名“开拓同行”角色；暴伤仅装备者'
    },
    four: null
  }
};
if (typeof module !== 'undefined') module.exports = RELICS_NEW;
if (typeof window !== 'undefined') window.__RELICS_NEW = RELICS_NEW;
