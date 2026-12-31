/* ============================================================================
 * design/lc_new.js —— 59 条新光锥效果结构化数据（纯数据，无副作用，由主代理接入）
 * 用法：
 *   <script src="design/lc_new.js"></script>   →  window.__LC_NEW[name] = { fx, hooks }
 *   const LC_NEW = { 光锥名: { fx: {...}, hooks: [...] } }
 *   可选：window.__LC_NEW_META = { FIELDS, HOOKS, OLD_LC_NAMES }
 *
 * ── fx（常驻/无条件属性）──────────────────────────────────────────────────
 *   fx = { 字段名: tierIdx }，tierIdx 是 lcTiers(lc) 返回数组的下标（0 = 第一个
 *   百分比/数值组），取值得：lcTier(lc, tierIdx, sup)（百分比已换算成小数）。
 *   例：{ cr: 0 } → cr = lcTier(lc, 0, sup)。
 *   以下字段名与 core.js 现有 u.* 面板字段对齐：
 *     cr            暴击率(%)
 *     cd            暴击伤害(%)
 *     atkPct        攻击力(%)
 *     hpPct         生命上限(%)
 *     defPct        防御力(%)
 *     spdPct        速度(%, 乘算)
 *     spdFlat       速度(固定点数, 加算)
 *     be            击破特攻(%)
 *     err           能量恢复效率(%)
 *     heal          治疗量提高(%)
 *     effHit        效果命中(%)
 *     effRes        效果抵抗(%)
 *     shieldBonus   护盾量提高(%)
 *     dmgAll        造成伤害提高(%)
 *     dmgBasic      普攻伤害提高(%)
 *     dmgSkill      战技伤害提高(%)
 *     dmgUlt        终结技伤害提高(%)
 *     dmgFollow     追加攻击伤害提高(%)
 *     dmgBasicUlt   普攻和终结技伤害提高(%)         [复合类别]
 *     dmgSkillUlt   战技和终结技伤害提高(%)         [复合类别]
 *     dmgSkillFollow战技和追加攻击伤害提高(%)       [复合类别]
 *     dmgUltFollow  终结技和追加攻击伤害提高(%)     [复合类别]
 *     dmgMemosprite 忆灵造成的伤害提高(%)
 *     dmgMemospriteAll 装备者与忆灵造成的伤害提高(%)
 *     dmgBreak      击破伤害提高(%)
 *     dmgJoy        欢愉伤害提高(%)
 *     joyPct        欢愉度提高(%)（欢愉体系面板属性）
 *     defIgnore     无视防御(%)
 *     resPen        抗性穿透(%)
 *     defShred      使敌方防御力降低(%)（施加到目标）
 *     dmgTaken      使敌方受到的伤害提高(%)
 *     critDmgTaken  使敌方受到的暴击伤害提高(%)
 *     dotTaken      使敌方受到的持续伤害提高(%)
 *     joyDmgTaken   使敌方受到的欢愉伤害提高(%)
 *     spMaxAdd      战技点上限增加(点)
 *     advancePct    行动提前(%)
 *     energyFixed   固定恢复能量(点)
 *
 * ── hooks（条件/触发型）──────────────────────────────────────────────────
 *   每条 = { id, name, on, desc, cond?, mods?, flat?, turns?, stack?, note? }
 *     on     建议挂载点（见下方 HOOK_POINTS）
 *     desc   一句话效果描述（中文，含档位含义）
 *     mods   本效果提供的数值：{ 字段名: tierIdx }，值 = lcTier(lc, tierIdx, sup)
 *            （若效果是"每层"数值，mods 仍写字段名:tierIdx，由 stack/max 描述层数）
 *     flat   非档位的固定值（数字或 {字段:数值}），如固定回能、固定+1战技点
 *     cond   触发条件文字（可省略）
 *     turns  持续回合（可省略 = 常驻/直到移除）
 *     stack  叠加层数上限 { max, perStack:true }（可省略）
 *     note   实现建议（挂载点、叠加/刷新/上限规则）
 *   每个 hook 只需按字段取值，不要重复写 lcTiers 解析。
 *
 * ── HOOK_POINTS 建议命名 ─────────────────────────────────────────────────
 *   onBattleStart   进战/首回合开始
 *   onWaveStart     每个波次开始
 *   onTurnStart     装备者回合开始
 *   onUlt           装备者施放终结技
 *   onUltAlly       装备者对我方单体施放终结技
 *   onUltSelf       装备者对自身施放终结技
 *   onSkill         装备者施放战技
 *   onSkillAlly     装备者对我方单体施放战技
 *   onSkillAllyOther同 onSkillAlly 但目标为"我方其他单体"
 *   onSkillAttack   装备者施放攻击型战技
 *   onAssist        装备者施放助战技
 *   onJoySkill      装备者施放欢愉技（onJoySkillTeam = 对我方全体）
 *   onBasic         装备者施放普攻
 *   onFollowUp      装备者施放追加攻击
 *   afterAttack     装备者攻击后（任意攻击）
 *   onHit           受击/攻击命中后（对敌方施加效果）
 *   onSelfLoseHp    装备者或忆灵在自身回合损失生命
 *   onMemospriteSkill 忆灵施放技能
 *   onMemospriteAttack 忆灵攻击后
 *   onMemospriteSummon 首次召唤忆灵
 *   onMemospriteGone 忆灵消失
 *   onAllySpConsume4   我方任意角色同一回合累计消耗>=4战技点
 *   onShowSnacAdd   装备者添加弱点
 *   onEnemyDebuff   敌方陷入装备者施加的负面效果
 *   onAhaMoment     「阿哈」时刻发动
 *   onSpendSp       装备者消耗战技点
 *
 * 覆盖：59 条（data.js GAME.LCS 第 21–79 条）；旧 20 条由 core.js applyLcStatic 处理，不在此文件。
 * ========================================================================== */
(function () {
  'use strict';

  var LC_NEW = {

    '当她决定看见': {
      fx: { spdPct: 0 },
      hooks: [
        { id: 'lc_shangshangqian', name: '上上签', on: 'onBattleStart|onUltAlly', turns: 3,
          trigger: '进入战斗或对我方目标施放终结技',
          modsTeam: { cr: 1, cd: 2 }, modsSelf: { err: 3 },
          desc: '装备者获得【上上签】3回合：全队暴击率+idx1、暴击伤害+idx2，装备者自身能量恢复效率+idx3',
          note: 'onBattleStart 直接挂3回合；onUltAlly 时刷新到3回合。' },
        { id: 'lc_wave_energy', name: '波次回能', on: 'onWaveStart', flat: { energy: 15 },
          desc: '每个波次开始时固定恢复15点能量（非档位）',
          note: '波次初始化时 E.gainEnergy(owner, 15)。' }
      ]
    },

    '当一颗星照亮夜空': {
      fx: { defIgnore: 0 },
      hooks: [
        { id: 'lc_assist_energy', name: '启航回能', on: 'onAssist', flat: { energy: 6 },
          desc: '施放助战技恢复6点能量（非档位）', note: 'onAssist 入口 E.gainEnergy(u,6)。' },
        { id: 'lc_qi_hang', name: '启航', on: 'onAssist', turns: 2, stack: { max: 3 },
          mods: { dmgAssist: 1 }, modsUlt: { dmgUlt: 2 },
          desc: '每层【启航】使助战技伤害+idx1；满3层时每层另使终结技伤害+idx2（最多3层）',
          cond: '启航满层(3层)时', stack2: { max: 3 },
          note: 'onAssist 叠层，2回合刷新；满3层同时在终结技伤害结算中加 idx2*层数。' }
      ]
    },

    '当第一声「阿哈」响起': {
      fx: { spdFlat: 0 },
      hooks: [
        { id: 'lc_aha_xiaodian', name: '笑点', on: 'onSkillAllyOther',
          desc: '对我方其他单体施放战技时获得【10/12/14/16/18】个笑点（idx1 档位），每间隔1回合最多触发1次',
          mods: { xiaodianGain: 1 }, cooldownTurns: 1,
          note: 'onSkillAllyOther 且冷却已过才触发；数值取 idx1。' },
        { id: 'lc_aha_team_def', name: '阿哈·全队无视防御', on: 'onSkillAllyOther', permanent: true,
          modsTeam: { defIgnore: 2 },
          desc: '触发后我方全体本场战斗造成伤害无视目标idx2（16/18/20/22/24%）防御力，无法叠加',
          note: '全队挂永久 buff，仅首次触发生效。' }
      ]
    },

    '多流汗，少流泪': {
      fx: { cr: 0 },
      hooks: [
        { id: 'lc_memosprite_dmg', name: '忆灵在场增伤', on: 'onBattleStart|常驻条件', cond: '装备者忆灵在场上',
          modsSelf: { dmgAll: 1 }, modsMemosprite: { dmgAll: 1 },
          desc: '装备者与忆灵造成的伤害+idx1（24/27/30/33/36%），忆灵在场上时生效',
          note: 'memospresent 判定，动态解挂 buff。' }
      ]
    },

    '放个短假': {
      fx: { joyPct: 0 },
      hooks: [
        { id: 'lc_joy_defignore', name: '欢愉技无视防御', on: 'onJoySkill',
          mods: { defIgnore: 1 }, scope: 'joySkill',
          desc: '施放欢愉技期间无视目标idx1（8/10/12/14/16%）防御力',
          note: 'onJoySkill 伤害结算时加 defIgnore=idx1。' }
      ]
    },

    '谎言在风中飘扬': {
      fx: { spdPct: 0 },
      hooks: [
        { id: 'lc_mangran', name: '茫然', on: 'afterAttack', turns: 2,
          modsEnemy: { defShred: 1 }, prob: 1.20,
          desc: '攻击后120%基础概率使敌方每个单体陷入【茫然】：防御力降低idx1（16/18/20/22/24%），2回合',
          note: 'afterAttack 对全体敌人生效；命中/效果命中判定后施加。' },
        { id: 'lc_shiqie', name: '失窃', on: 'afterAttack', turns: 2, cond: '装备者速度>=170',
          modsEnemy: { defShred: 2 }, prob: 1.20,
          desc: '速度>=170时120%基础概率使敌方每个单体陷入【失窃】：防御力降低idx2（8/9/10/11/12%），2回合',
          note: '与茫然同为防御降低但取值 idx2；重复施加仅最新生效。' }
      ]
    },

    '花儿不会忘记': {
      fx: { cd: 0 },
      hooks: [
        { id: 'lc_memosprite_cd', name: '忆灵暴击伤害', on: '常驻(忆灵面板)', cond: '仅忆灵',
          modsMemosprite: { cd: 1 },
          desc: '装备者忆灵造成的暴击伤害额外+idx1（24/30/36/42/48%）',
          note: '给忆灵单位面板的 cd 追加 idx1。' }
      ]
    },

    '花花世界迷人眼': {
      fx: { cd: 0 },
      hooks: [
        { id: 'lc_joy_spmax', name: '欢愉命途·战技点上限', on: 'onBattleStart', cond: '每有1名「欢愉」命途角色',
          flat: { spMaxAdd: 1 }, stack: { max: 3 },
          desc: '队伍中每有1名「欢愉」命途角色，战技点上限+1，最多+3',
          note: 'onBattleStart 计算队伍欢愉命途人数。' },
        { id: 'lc_joy_sp_defignore', name: '消耗战技点叠层', on: 'onSpendSp', stack: { max: 4 },
          mods: { defIgnore: 1 }, scope: 'joyDmg',
          desc: '每消耗1个战技点，自身欢愉伤害无视敌方idx1（5/6/7/8/9%）防御力，最多4层',
          note: 'onSpendSp 叠层；回合/整场由配置决定，默认战斗内。' },
        { id: 'lc_tuiliu', name: '推流', on: 'onSpendSp', cond: '同一回合内消耗>=4战技点', permanent: true,
          modsTeam: { joyPct: 2 },
          desc: '同回合消耗>=4战技点获得【推流】：我方全体欢愉度+idx2（20/24/28/32/36%）',
          note: '同回合战技点消耗计数达到4时触发一次，永久生效（同类不叠）。' }
      ]
    },

    '欢愉满溢祝福': {
      fx: { atkPct: 0 },
      hooks: [
        { id: 'lc_joy_buff_ally', name: '欢愉度赐福', on: 'onSkillAlly|onUltAlly', turns: 2,
          modsTarget: { joyPct: 1 },
          desc: '对我方单体施放战技或终结技后，目标欢愉度+idx1（12/15/18/21/24%），2回合',
          note: 'onSkillAlly / onUltAlly 给目标挂2回合 joyPct。' }
      ]
    },

    '欢迎来到银河城': {
      fx: { spdPct: 0 },
      hooks: [
        { id: 'lc_joy_defignore2', name: '欢愉伤害无视防御', on: '常驻(欢愉伤害结算)',
          mods: { defIgnore: 1 }, scope: 'joyDmg',
          desc: '造成的欢愉伤害无视目标idx1（20/24/28/32/36%）防御力',
          note: '欢愉伤害结算时加 defIgnore=idx1。' },
        { id: 'lc_xiaodian', name: '笑点', on: 'onUltSelf',
          desc: '对自身单体施放终结技时获得20/25/30/35/40点【笑点】（idx2 档位），每3次普攻后重置',
          mods: { xiaodianGain: 2 }, resetOnBasicCount: 3,
          note: 'onUltSelf 触发一次后置冷却标记，计数3次 onBasic 后重置。' }
      ]
    },

    '将光阴织成黄金': {
      fx: { spdFlat: 0 },
      hooks: [
        { id: 'lc_zhijin', name: '织锦', on: 'afterAttack|onMemospriteAttack', turns: 99, stack: { max: 6 },
          modsSelf: { cd: 1 }, modsMemosprite: { cd: 1 },
          desc: '装备者或忆灵攻击后叠1层【织锦】，每层使装备者与忆灵暴击伤害+idx1（9/10.5/12/13.5/15%），最多6层',
          note: 'afterAttack / onMemospriteAttack 同源叠层，上限6。' },
        { id: 'lc_zhijin_basic', name: '织锦·满层普攻', on: 'afterAttack|onMemospriteAttack',
          cond: '织锦达到6层', modsSelf: { dmgBasic: 2 }, modsMemosprite: { dmgBasic: 2 },
          desc: '叠至上限(6层)时，每层另使普攻伤害+idx2（9/10.5/12/13.5/15%）',
          note: '满层后在普攻伤害结算中按层数(6)*idx2 计入。' }
      ]
    },

    '记忆永不落幕': {
      fx: { spdPct: 0 },
      hooks: [
        { id: 'lc_team_dmg_skill', name: '战技后全队增伤', on: 'onSkill', turns: 3,
          modsTeam: { dmgAll: 1 },
          desc: '施放战技后我方全体造成的伤害+idx1（8/10/12/14/16%），3回合',
          note: 'onSkill 后给全队挂3回合 dmgAll。' }
      ]
    },

    '假日浴场大冒险': {
      fx: { dmgAll: 0 },
      hooks: [
        { id: 'lc_vuln', name: '易伤', on: 'afterAttack', turns: 2, prob: 1.00,
          modsEnemy: { dmgTaken: 1 },
          desc: '攻击后100%基础概率使被攻击目标陷入易伤：受到伤害+idx1（10/11/13/14/16%），2回合，不可叠加',
          note: 'afterAttack 施加；同类仅最新生效。' }
      ]
    },

    '金血铭刻的时代': {
      fx: { atkPct: 0 },
      hooks: [
        { id: 'lc_sp_ult', name: '终结技回技点', on: 'onUlt', flat: { sp: 1 },
          desc: '施放终结技攻击后恢复1个战技点（非档位）', note: 'onUlt 攻击判定后 gainSP(1)。' },
        { id: 'lc_skill_dmg_buff', name: '战技伤害赐福', on: 'onSkillAlly', turns: 3,
          modsTarget: { dmgSkill: 1 },
          desc: '对我方单体施放战技后，目标造成的战技伤害+idx1（54/67.5/81/94.5/108%），3回合',
          note: 'onSkillAlly 给目标挂 dmgSkill。' }
      ]
    },

    '今日好手气': {
      fx: { cr: 0 },
      hooks: [
        { id: 'lc_joy_stack', name: '欢愉技叠层', on: 'onJoySkill', stack: { max: 2 },
          mods: { joyPct: 1 },
          desc: '施放欢愉技时欢愉度+idx1（12/14/16/18/20%），最多叠加2次',
          note: 'onJoySkill 叠层上限2。' }
      ]
    },

    '黎明恰如此燃烧': {
      fx: { spdFlat: 0, defIgnore: 1 },
      hooks: [
        { id: 'lc_lieyang', name: '烈阳', on: 'onUlt', cond: '回合开始时移除',
          mods: { dmgAll: 2 }, removeOn: 'onTurnStart',
          desc: '施放终结技后获得【烈阳】：造成的伤害+idx2（60/78/96/114/132%），回合开始时移除',
          note: 'onUlt 获得，onTurnStart 移除。' }
      ]
    },

    '理想燃烧的地狱': {
      fx: { cr: 0 },
      hooks: [
        { id: 'lc_spmax_atk', name: '战技点上限转攻', on: 'onBattleStart', cond: '我方战技点上限>=6',
          modsSelf: { atkPct: 1 },
          desc: '进入战斗时若我方战技点上限>=6，攻击力+idx1（40/50/60/70/80%）',
          note: 'onBattleStart 检查 spMax>=6。' },
        { id: 'lc_sp_atk_stack', name: '战技叠攻', on: 'onSkill', stack: { max: 4 },
          modsSelf: { atkPct: 2 },
          desc: '每次施放战技后攻击力+idx2（10/12/15/17/20%），最多4层',
          note: 'onSkill 叠层上限4。' }
      ]
    },

    '没有回报的加冕': {
      fx: { cd: 0 },
      hooks: [
        { id: 'lc_ult_atk', name: '终结技攻击力', on: 'onUlt', turns: 2,
          modsSelf: { atkPct: 1 },
          desc: '施放终结技时攻击力+idx1（40/50/60/70/80%）',
          note: 'onUlt 挂 atkPct。' },
        { id: 'lc_ult_energy300', name: '能量上限200/300回能', on: 'onUlt', cond: '装备者能量上限>=300',
          flat: { energyPct: 0.10 }, modsSelf: { atkPct: 2 }, turns: 2,
          desc: '若能量上限>=300点：固定恢复等同于能量上限10%的能量，并再次使攻击力+idx2（40/50/60/70/80%），2回合',
          note: '结算顺序：回能后再叠加第二次 atkPct（独立buff同源同档）。' }
      ]
    },

    '让告别，更美一些': {
      fx: { hpPct: 0 },
      hooks: [
        { id: 'lc_minghua', name: '冥花', on: 'onSelfLoseHp', turns: 2,
          mods: { defIgnore: 1 }, modsMemosprite: { defIgnore: 1 },
          desc: '装备者或忆灵在自身回合内损失生命时获得【冥花】：装备者与忆灵造成伤害无视目标idx1（30/35/40/45/50%）防御力，2回合',
          note: 'onSelfLoseHp 挂 defIgnore 给装备者与忆灵。' },
        { id: 'lc_memo_advance', name: '忆灵消失推条', on: 'onMemospriteGone',
          cond: '每场最多1次，施放终结技重置', mods: { advancePct: 2 },
          desc: '忆灵消失时装备者行动提前idx2（12/15/18/21/24%），每次终结技重置触发次数',
          note: 'onMemospriteGone + onUlt 重置计数；advanceAV(owner, idx2*100)。' }
      ]
    },

    '你将起身歌唱': {
      fx: { hpPct: 0 },
      hooks: [
        { id: 'lc_ult_sp', name: '终结技回技点', on: 'onUlt', flat: { sp: 1 },
          desc: '施放终结技后恢复1个战技点（非档位）', note: 'onUlt 后 gainSP(1)。' },
        { id: 'lc_xinsheng', name: '进战推条+新声', on: 'onBattleStart',
          mods: { advancePct: 1 }, turns: 2, modsTeam: { spdPct: 2 },
          desc: '进入战斗时行动提前idx1（30/32/35/37/40%），并获得【新声】2回合：我方全体速度+idx2（20/25/30/35/40%）',
          note: 'onBattleStart 先 advanceAV，再给全队挂 spdPct。' }
      ]
    },

    '胜利只在朝夕间': {
      fx: { cd: 0 },
      hooks: [
        { id: 'lc_memo_team_dmg', name: '忆灵技能全队增伤', on: 'onMemospriteSkill', turns: 3,
          cond: '忆灵对我方目标施放技能时', modsTeam: { dmgAll: 1 },
          desc: '忆灵对我方目标施放技能时，我方全体造成的伤害+idx1（8/10/12/14/16%），3回合',
          note: 'onMemospriteSkill 目标为我方时挂全队 dmgAll。' }
      ]
    },

    '如果时间是一朵花': {
      fx: { cd: 0 },
      hooks: [
        { id: 'lc_follow_energy', name: '追加攻击回能', on: 'onFollowUp', flat: { energy: 12 },
          desc: '施放追加攻击后额外恢复12点能量（非档位）', note: 'onFollowUp gainEnergy(owner,12)。' },
        { id: 'lc_yushi', name: '谕示', on: 'onFollowUp|onBattleStart', turns: 2, modsTeam: { cd: 1 },
          desc: '追加攻击后/进战获得【谕示】2回合：我方全体暴击伤害+idx1（48/60/72/84/96%）',
          note: 'onFollowUp 与 onBattleStart 均刷新/挂2回合；进战额外+21点能量。' },
        { id: 'lc_start_energy', name: '进战回能', on: 'onBattleStart', flat: { energy: 21 },
          desc: '进入战斗时恢复21点能量（非档位）', note: '与谕示同时触发。' }
      ]
    },

    '生命当付之一炬': {
      fx: {},
      hooks: [
        { id: 'lc_turn_energy', name: '回合回能', on: 'onTurnStart', flat: { energy: 10 },
          desc: '装备者回合开始时恢复10点能量（非档位）', note: 'onTurnStart gainEnergy(owner,10)。' },
        { id: 'lc_weak_dmg', name: '弱点增伤', on: '常驻条件', cond: '敌方拥有装备者添加的弱点',
          mods: { dmgAll: 0 },
          desc: '若敌方目标拥有装备者添加的弱点，装备者对其造成的伤害+idx0（60/70/80/90/100%）',
          note: '伤害结算时按目标是否带 owner 标记弱点判断。' },
        { id: 'lc_defshred_hit', name: '攻击降防', on: 'afterAttack', turns: 2,
          modsEnemy: { defShred: 1 },
          desc: '敌方目标受装备者攻击时防御力降低idx1（12/15/18/21/24%），2回合，不可叠加',
          note: 'afterAttack 给目标挂 defShred。' }
      ]
    },

    '闪亮如她': {
      fx: { atkPct: 0 },
      hooks: [
        { id: 'lc_ult_advance', name: '终结技全队推条', on: 'onUlt', flat: { advancePct: 24 },
          desc: '施放终结技后我方全体行动提前24%（固定值，与档位无关；flat=固定值勿当档位取）',
          note: 'onUlt 后对全队 advanceAV(24%)。' },
        { id: 'lc_melody', name: '你我的旋律', on: 'onUlt', turns: 4, modsTeam: { cd: 1 },
          desc: '施放终结技后获得【你我的旋律】：我方全体暴击伤害+idx1（40/50/60/70/80%），4回合',
          note: 'onUlt 给全队挂 cd。' }
      ]
    },

    '溯忆': {
      fx: {},
      hooks: [
        { id: 'lc_mianhuai', name: '缅怀', on: 'onMemospriteTurnStart', stack: { max: 4 },
          mods: { dmgAll: 0 }, modsMemosprite: { dmgAll: 0 },
          desc: '忆灵回合开始时装备者与忆灵各获得1层【缅怀】：造成的伤害+idx0（8/9/10/11/12%）/层，最多4层',
          note: 'onMemospriteTurnStart 双层各叠1；忆灵消失时清空双方缅怀。' }
      ]
    },

    '天才们的问候': {
      fx: { atkPct: 0 },
      hooks: [
        { id: 'lc_basic_dmg', name: '终结技后普攻增伤', on: 'onUlt', turns: 3,
          mods: { dmgBasic: 1 }, modsMemosprite: { dmgBasic: 1 },
          desc: '施放终结技后，装备者与忆灵造成的普攻伤害+idx1（20/25/30/35/40%），3回合',
          note: 'onUlt 挂 dmgBasic 给装备者与忆灵。' }
      ]
    },

    '所见即我': {
      fx: { atkPct: 0, err: 1 },
      hooks: [
        { id: 'lc_ult_energy_dmg', name: '终结技按耗能增伤', on: 'onUlt',
          mods: { ultPerEnergy: 2, ultDmgMax: 3 },
          desc: '施放终结技时每消耗1点能量使本次终结技伤害+idx2（0.20/0.25/0.30/0.35/0.40%），最多+idx3（72/90/108/126/144%）',
          note: 'onUlt 计算 math.min(cost*idx2, idx3)。' },
        { id: 'lc_wangzhi', name: '王之娱乐', on: 'onBattleStart|onUlt', turns: 3, modsTeam: { cd: 4 },
          desc: '进入战斗或施放终结技时获得【王之娱乐】3回合：我方全体暴击伤害+idx4（24/30/36/42/48%）',
          note: '两个触发都刷新到3回合，同类不叠。' }
      ]
    },

    '未来，有我们一起': {
      fx: { cd: 0 },
      hooks: [
        { id: 'lc_joy_team', name: '终结技全队欢愉度', on: 'onUlt', turns: 1, modsTeam: { joyPct: 1 },
          desc: '施放终结技后我方全体欢愉度+idx1（8/9/10/11/12%），1回合',
          note: 'onUlt 挂全队 joyPct。' }
      ]
    },

    '勿忘她的火焰': {
      fx: { be: 0 },
      hooks: [
        { id: 'lc_break_dmg', name: '进战击破增伤', on: 'onBattleStart', permanent: true,
          modsSelf: { dmgBreak: 1 }, modsAlly: { dmgBreak: 1 },
          desc: '进入战斗时装备者与另一位开战队友（否则击破特攻最高队友）造成的击破伤害+idx1（32/42/52/62/72%），同类不叠',
          note: 'onBattleStart 选目标：另一位开战队友，否则最高 be 队友。' },
        { id: 'lc_weak_sp', name: '添加弱点回技点', on: 'onShowSnacAdd', flat: { sp: 1 },
          cond: '每场最多1次，施放终结技重置', resetOn: 'onUlt',
          desc: '为敌方添加弱点时恢复1个战技点，终结技重置可触发次数',
          note: '标记已触发；onUlt 清零。' }
      ]
    },

    '向着不可追问处': {
      fx: { cr: 0 },
      hooks: [
        { id: 'lc_skill_ult_dmg', name: '终结技后技伤', on: 'onUlt', turns: 3,
          mods: { dmgSkillUlt: 1 },
          desc: '施放终结技后造成的战技和终结技伤害+idx1（60/70/80/90/100%），3回合',
          note: 'onUlt 挂 dmgSkillUlt 3回合。' },
        { id: 'lc_ult_energy140', name: '耗能>=140回技点', on: 'onUlt', cond: '本次终结技消耗能量>=140',
          flat: { sp: 1 },
          desc: '若本次终结技消耗能量>=140点，恢复1个战技点',
          note: 'onUlt 检查消耗能量。' }
      ]
    },

    '邂逅于下一个花季': {
      fx: { cd: 0, err: 1 },
      hooks: [
        { id: 'lc_err_cap', name: '能量上限转效率', on: 'onBattleStart|常驻', cond: '能量上限>120',
          flat: { errPer10: 0.003, capExcessEnergy: 360 },
          desc: '能量上限>120时，每超出10点能量上限额外使能量恢复效率+0.3%，最多计入360点超出能量上限',
          note: '面板计算：err += min(floor((maxEnergy-120)/10),36)*0.003。' },
        { id: 'lc_joy_vuln', name: '欢愉技易伤', on: 'onJoySkill', turns: 2, modsEnemy: { dmgTaken: 2 },
          desc: '施放欢愉技时敌方全体受到的伤害+idx2（15/18.7/22.5/26.2/30%），2回合，不可叠加',
          note: 'onJoySkill 给全体敌人挂 dmgTaken。' }
      ]
    },

    '向浪花掷下盛夏': {
      fx: { cr: 0 },
      hooks: [
        { id: 'lc_fengkou', name: '风口', on: 'onJoySkill', modsSelf: { spdPct: 1 },
          desc: '施放欢愉技时获得【风口】：速度+idx1（24/28/32/36/40%）',
          note: 'onJoySkill 挂 spdPct。' },
        { id: 'lc_chaoliu', name: '潮流', on: 'onJoySkill', cond: '本次与上次欢愉技不同',
          modsSelf: { joyPct: 2 },
          desc: '与上一次欢愉技不同则额外获得【潮流】：欢愉度+idx2（40/55/70/85/100%）',
          note: '记录上一次欢愉技 id 做比较。' },
        { id: 'lc_joy_sp', name: '波次/3次欢愉技回技点', on: 'onWaveStart|onJoySkill', flat: { sp: 1 },
          desc: '每个波次开始时或每施放3次欢愉技后恢复1个战技点',
          note: 'onJoySkill 计数到3触发并清零；onWaveStart 也触发。' }
      ]
    },

    '向着地平线的终点': {
      fx: { atkPct: 0 },
      hooks: [
        { id: 'lc_follow_cd', name: '追加攻击叠暴伤', on: 'onFollowUp', turns: 2, stack: { max: 10 },
          modsSelf: { cd: 1 },
          desc: '施放追加攻击后暴击伤害+idx1（3/3.5/4/4.5/5%），2回合，最多叠加10层',
          note: 'onFollowUp 叠层上限10，2回合刷新。' }
      ]
    },

    '献给明日的色彩': {
      fx: { defPct: 0 },
      hooks: [
        { id: 'lc_joy_team_vuln', name: '全队欢愉技易伤', on: 'onJoySkillTeam', turns: 3, modsEnemy: { dmgTaken: 1 },
          desc: '对我方全体施放欢愉技时，敌方全体受到的伤害+idx1（22/27/33/38/44%），3回合',
          note: 'onJoySkillTeam 给全体敌人挂 dmgTaken。' },
        { id: 'lc_joy_energy', name: '欢愉技回能', on: 'onJoySkillTeam', flat: { energy: 10 },
          desc: '为装备者固定恢复10点能量（非档位）', note: 'onJoySkillTeam gainEnergy(owner,10)。' },
        { id: 'lc_joy_heal', name: '防御力转治疗', on: 'onJoySkillTeam', mods: { healPctOfDef: 2 },
          desc: '为我方全体回复等同于装备者防御力idx2（10/12/15/17/20%）的生命值',
          note: 'onJoySkillTeam 对全队 healUnit(owner, ally, owner.def*idx2)。' }
      ]
    },

    '血火啊，燃烧前路': {
      fx: { hpPct: 0, heal: 1 },
      hooks: [
        { id: 'lc_consume_hp_dmg', name: '耗血增伤', on: 'onSkill|onUlt',
          mods: { hpCostPct: 2, dmgAll: 3 }, mods2: { dmgAll: 4 },
          desc: '施放战技或终结技时消耗等同于自身idx2（6/6.5/7/7.5/8%）生命上限的生命值；本次攻击伤害+idx3（30/35/40/45/50%）；若消耗>500点，额外+idx4（30/35/40/45/50%）',
          note: '消耗不超过当前生命值-1（最低保留1点）；按消耗绝对值判断是否>500。' }
      ]
    },

    '一场谎言的终幕': {
      fx: { cr: 0 },
      hooks: [
        { id: 'lc_yingshi', name: '影噬', on: 'onBattleStart|每4次追加攻击', turns: 3,
          modsSelf: { atkPct: 1 }, modsEnemy: { dmgTaken: 2 },
          desc: '战斗开始或每累计4次追加攻击获得【影噬】3回合：攻击力+idx1（40/50/60/70/80%），并使敌方全体受到的伤害+idx2（20/22/25/27/30%）',
          note: 'onBattleStart 触发；追加攻击计数到4触发并清零。' }
      ]
    },

    '星火悄然闪耀': {
      fx: { cr: 0 },
      hooks: [
        { id: 'lc_shine_crown', name: '闪耀王冠', on: 'onAllySpConsume4', turns: 3,
          modsTeam: { defIgnore: 1 }, modsSelf: { dmgSkill: 2 },
          desc: '我方任意角色同一回合累计消耗>=4战技点时获得【闪耀王冠】3回合：我方全体造成伤害无视目标idx1（20/24/28/32/36%）防御力，装备者战技伤害+idx2（72/84/96/108/120%）',
          note: 'onAllySpConsume4 记录触发源；同类不叠。' }
      ]
    },

    '一行往日的血': {
      fx: { cr: 0, dmgSkillUlt: 1 },
      hooks: []
    },

    '氤氲麦香的梦': {
      fx: { cr: 0, dmgUltFollow: 1 },
      hooks: []
    },

    '永远的迷境饭': {
      fx: { atkPct: 0 },
      hooks: [
        { id: 'lc_skill_atk', name: '战技叠攻', on: 'onSkill', stack: { max: 3 },
          modsSelf: { atkPct: 1 },
          desc: '施放战技后攻击力+idx1（8/10/12/14/16%），最多叠加3层',
          note: 'onSkill 叠层上限3。' }
      ]
    },

    '宇宙大生意': {
      fx: { atkPct: 0 },
      hooks: [
        { id: 'lc_weak_types', name: '弱点属性增伤', on: '伤害结算', cond: '按敌方弱点种类计数，最多7个',
          mods: { dmgAll: 1 },
          desc: '敌方目标每拥有1个不同属性的弱点，装备者对其造成的伤害+idx1（4/5/6/7/8%），最多计入7个',
          note: '伤害计算时按目标弱点数*idx1 计入（最多7种）。' }
      ]
    },

    '于那终点再见': {
      fx: { cd: 0, dmgSkillFollow: 1 },
      hooks: []
    },

    '雨天请勿排班': {
      fx: { cd: 0, err: 1 },
      hooks: [
        { id: 'lc_lingshi', name: '零食', on: 'onBasic', turns: 2, modsSelf: { atkPct: 2 },
          desc: '施放普攻时获得【零食】2回合：攻击力+idx2（20/23/26/28/32%）',
          note: 'onBasic 挂 atkPct。' },
        { id: 'lc_bingyin', name: '冰饮', on: 'onBattleStart|onUlt', turns: 3,
          mods: { defIgnore: 3 }, scope: 'basicUlt',
          desc: '战斗开始或施放终结技时获得【冰饮】3回合：普攻和终结技无视目标idx3（12/14/16/18/20%）防御力',
          note: 'onBattleStart/onUlt 挂 defIgnore，仅对 basic/ult 生效。' },
        { id: 'lc_haoxinqing', name: '好心情', on: '常驻条件', cond: '同时持有【零食】和【冰饮】',
          mods: { defIgnore: 4 }, scope: 'basicUlt',
          desc: '同时持有零食与冰饮时额外获得【好心情】：普攻和终结技再无视目标idx4（12/14/16/18/20%）防御力',
          note: '每次伤害结算检查双 buff 同时存在。' }
      ]
    },

    '愿虹光永驻天空': {
      fx: { spdPct: 0 },
      hooks: [
        { id: 'lc_hp_consume', name: '全队耗血', on: 'onBasic|onSkill|onUlt', mods: { hpCostPct: 1 },
          desc: '施放普攻/战技/终结技时消耗我方全体当前生命值 idx1（1/1.2/1.5/1.7/2%）的生命值',
          note: 'onBasic/onSkill/onUlt 各扣一次，累计到 marks.hpConsumed。' },
        { id: 'lc_memo_extra_dmg', name: '忆灵附加伤害', on: 'onMemospriteAttack',
          cond: '忆灵下一次攻击后结算，随后清空消耗总量', mods: { hpConsumedPct: 2 },
          desc: '忆灵下一次攻击后额外对攻击目标造成1次等同于生命值消耗总量 idx2（250/312.5/375/437.5/500%）的附加伤害（基于忆灵属性）',
          note: 'onMemospriteAttack 读取累计消耗并清空；伤害基于忆灵 atk。' },
        { id: 'lc_memo_vuln', name: '忆灵技易伤', on: 'onMemospriteSkill', turns: 2, modsEnemy: { dmgTaken: 3 },
          desc: '忆灵施放忆灵技时，敌方全体受到的伤害+idx3（18/22.5/27/31.5/36%），2回合，不可叠',
          note: 'onMemospriteSkill 给全体敌人挂 dmgTaken。' }
      ]
    },

    '愿旅途永远坦然': {
      fx: { shieldBonus: 0 },
      hooks: [
        { id: 'lc_shield_dmg', name: '持盾增伤', on: '常驻条件', cond: '我方目标持有护盾',
          mods: { dmgAll: 1 }, scope: 'allies',
          desc: '我方目标持有护盾时造成的伤害+idx1（12/14/16/18/20%）',
          note: '伤害结算时检查目标/自身护盾>0。' }
      ]
    },

    '在世界尽头相会吧！': {
      fx: {},
      hooks: [
        { id: 'lc_joy_char_cd', name: '欢愉命途暴伤', on: 'onBattleStart|常驻条件',
          cond: '队伍每有1名「欢愉」命途角色', mods: { cd: 0 }, perChar: true,
          desc: '队伍中每有1名「欢愉」命途角色，装备者暴击伤害+idx0（6/7/8/9/10%），按人数叠加',
          note: '按队伍欢愉命途人数 * idx0 计入面板。' },
        { id: 'lc_aha_cd', name: '阿哈在场暴伤', on: 'onBattleStart|常驻条件', cond: '星神★阿哈在场',
          mods: { cd: 1 },
          desc: '阿哈在场时装备者暴击伤害额外+idx1（12/14/16/18/20%）',
          note: '检查场上是否有阿哈标记。' }
      ]
    },

    '直到明天的明天': {
      fx: { heal: 0 },
      hooks: [
        { id: 'lc_hp50_dmg', name: '高血量增伤', on: '常驻条件', cond: '我方目标当前生命值%>=50%',
          mods: { dmgAll: 1 },
          desc: '我方目标当前生命值百分比>=50%时，造成的伤害+idx1（12/14/16/18/20%）',
          note: '伤害结算时检查自身/目标 hp/maxHp>=0.5。' }
      ]
    },

    '致长夜的星光': {
      fx: { hpPct: 0 },
      hooks: [
        { id: 'lc_yese', name: '夜色', on: 'onMemospriteSkill', cond: '忆灵施放技能时获得',
          modsMemosprite: { defIgnore: 1 }, mods: { dmgMemospriteAll: 2 },
          desc: '忆灵施放技能时装备者获得【夜色】：我方全体忆灵伤害无视目标idx1（20/22/25/27/30%）防御力；装备者与忆灵伤害+idx2（30/37/45/52/60%）',
          note: 'onMemospriteSkill 挂夜色；同类不叠。' },
        { id: 'lc_memo_energy', name: '忆灵消失回能', on: 'onMemospriteGone',
          mods: { energy: 3 },
          desc: '忆灵消失时为装备者恢复idx3点能量（8/10/12/14/16点，非百分比）',
          note: 'onMemospriteGone gainEnergy(owner, idx3)。' }
      ]
    },

    '追逐风的时候': {
      fx: {},
      hooks: [
        { id: 'lc_team_break', name: '全队击破增伤', on: 'onBattleStart', permanent: true,
          modsTeam: { dmgBreak: 0 },
          desc: '进入战斗后我方全体造成的击破伤害+idx0（16/18/20/22/24%），同类不重复',
          note: 'onBattleStart 给全队挂 dmgBreak。' }
      ]
    },

    '纵然山河万程': {
      fx: { atkPct: 0 },
      hooks: [
        { id: 'lc_ult_heal', name: '终结技治疗', on: 'onUlt',
          mods: { healPerAtk: 1, healLowestPerAtk: 2 },
          desc: '施放终结技时为我方全体回复等同于装备者攻击力idx1（10/12/15/17/20%）的生命值，额外为当前生命值最低角色回复攻*idx2',
          note: 'onUlt 两次 healUnit（全队一次、最低血一次）。' },
        { id: 'lc_weisuo', name: '卫戍', on: 'onUlt', turns: 3, modsTeam: { dmgAll: 3 },
          desc: '使全队获得【卫戍】3回合：造成伤害+idx3（24/30/36/42/48%）',
          note: 'onUlt 给全队挂 dmgAll。' },
        { id: 'lc_weisuo_summon', name: '卫戍·召唤物增伤', on: 'onUlt', turns: 3,
          cond: '目标拥有召唤物时', modsTarget: { dmgAll: 4 },
          desc: '拥有召唤物的目标造成伤害再+idx4（12/15/18/21/24%）',
          note: 'onUlt 判断目标是否有召唤物/忆灵。' }
      ]
    },

    '灼尽炼狱的新骸': {
      fx: { hpPct: 0 },
      hooks: [
        { id: 'lc_turn_energy2', name: '回合回能', on: 'onTurnStart', flat: { energy: 20 },
          cond: '每个波次可触发1次',
          desc: '装备者回合开始时固定恢复20点能量（每波次1次）',
          note: 'onTurnStart 检查波次标记。' },
        { id: 'lc_lianyu', name: '炼狱', on: 'onSkillAttack', turns: 2,
          modsEnemy: { critDmgTaken: 1 }, modsEnemySelf: { critDmgTaken: 2 },
          desc: '施放战技攻击后目标陷入【炼狱】2回合：受到的暴击伤害+idx1（30/37/45/52/60%），来自装备者的暴击伤害额外+idx2',
          note: 'onSkillAttack 给目标挂 critDmgTaken（基础+装备者来源额外）。' }
      ]
    },

    '爱如此刻永恒': {
      fx: { spdPct: 0 },
      hooks: [
        { id: 'lc_kongbai', name: '空白', on: 'onMemospriteSkillAlly', modsEnemy: { dmgTaken: 1 },
          desc: '忆灵对我方单体施放忆灵技时获得【空白】：敌方全体受到的伤害+idx1（10/12/14/16/18%）',
          note: 'onMemospriteSkillAlly 挂敌方 dmgTaken。' },
        { id: 'lc_shixing', name: '诗行', on: 'onMemospriteSkillEnemy', modsTeam: { cd: 2 },
          desc: '忆灵对敌方施放忆灵技时获得【诗行】：我方全体暴击伤害+idx2（16/19/22/25/28%）',
          note: 'onMemospriteSkillEnemy 挂全队 cd。' },
        { id: 'lc_both', name: '同时持有加成', on: '常驻条件', cond: '同时持有空白与诗行',
          mods: { effectBoost: 3 },
          desc: '同时持有【空白】与【诗行】时，两者效果提高idx3（60/65/70/75/80%）',
          note: 'effectBoost = lcTier(lc,3,sup)；空白与诗行两项数值各乘 (1+effectBoost)。' }
      ]
    },

    '嗤笑': {
      fx: {},
      hooks: [
        { id: 'lc_aha_joy', name: '阿哈时刻欢愉度', on: 'onAhaMoment', mods: { joyPct: 0 },
          desc: '阿哈时刻发动时装备者欢愉度+idx0（16/20/24/28/32%），持续到阿哈时刻结束',
          note: 'onAhaMoment 挂 joyPct，阿哈时刻结束时移除。' }
      ]
    },

    '残泪': {
      fx: {},
      hooks: [
        { id: 'lc_xiaodian_cd', name: '笑点转暴击伤害', on: '常驻条件', cond: '拥有笑点>=10',
          mods: { cd: 0 },
          desc: '当前拥有的笑点>=10时，装备者暴击伤害+idx0（20/25/30/35/40%）',
          note: '面板/伤害结算时检查笑点资源>=10。' }
      ]
    },

    '焚影': {
      fx: {},
      hooks: [
        { id: 'lc_first_summon', name: '首次召唤回能', on: 'onFirstMemospriteSummon',
          flat: { sp: 1 }, mods: { energy: 0 },
          desc: '首次召唤忆灵时恢复1个战技点并恢复自身idx0点能量（12/14/16/18/20点）',
          note: '仅首次触发；回能 = lcTier(lc,0,sup)。' }
      ]
    },

    '飞向粉色的明天': {
      fx: { cd: 0 },
      hooks: [
        { id: 'lc_tb_team_dmg', name: '开拓者·记忆全队增伤', on: 'onBattleStart|常驻条件',
          cond: '开拓者·记忆装备时', modsTeam: { dmgAll: 1 },
          desc: '开拓者•记忆装备时，我方全体目标造成的伤害+idx1（8/10/12/14/16%）',
          note: '检查装备者是否为开拓者·记忆命途。' },
        { id: 'lc_tb_basic', name: '强化普攻增伤', on: 'onBasic', cond: '强化普攻【明天，一同写下！】',
          mods: { dmgBasic: 2 },
          desc: '强化普攻【明天，一同写下！】造成的伤害+idx2（60/70/80/90/100%）',
          note: '仅对强化普攻标签生效。' }
      ]
    },

    '故事的下一页': {
      fx: { hpPct: 0 },
      hooks: [
        { id: 'lc_memo_heal', name: '忆灵攻击后治疗加成', on: 'onMemospriteAttack', turns: 1,
          mods: { heal: 1 }, modsMemosprite: { heal: 1 },
          desc: '忆灵攻击后装备者与忆灵治疗量+idx1（12/15/18/21/24%），1回合',
          note: 'onMemospriteAttack 挂 heal 1回合。' }
      ]
    },

    '菇菇嘎嘎历险记': {
      fx: { joyPct: 0 },
      hooks: [
        { id: 'lc_joy_vuln2', name: '欢愉技易伤', on: 'onJoySkill', turns: 2, modsEnemy: { joyDmgTaken: 1 },
          desc: '施放欢愉技时，敌方全体受到的欢愉伤害+idx1（6/7/8/9/10%），2回合',
          note: 'onJoySkill 给全体敌人挂 joyDmgTaken。' }
      ]
    },

    '海洋为何而歌': {
      fx: { effHit: 0 },
      hooks: [
        { id: 'lc_hunmi', name: '魂迷', on: 'onEnemyDebuff', turns: 3, prob: 0.80,
          cond: '敌方陷入装备者施加的负面效果时', stack: { max: 6 },
          modsEnemy: { dotTaken: 1 },
          desc: '80%基础概率使目标陷入【魂迷】3回合：每有1个装备者施加的负面效果，其受到的持续伤害+idx1（5/6.2/7.5/8.7/10%），最多6层',
          note: 'onEnemyDebuff 触发；统计目标身上由装备者施加的负面效果数量，上限6。' },
        { id: 'lc_hunmi_spd', name: '魂迷·攻击者提速', on: 'onHit', turns: 3,
          cond: '我方攻击魂迷目标时', modsAttacker: { spdPct: 2 },
          desc: '受到我方攻击时，使攻击者速度+idx2（10/12.5/15/17.5/20%），3回合',
          note: 'onHit 检查目标带魂迷，给攻击者挂 spdPct。' },
        { id: 'lc_hunmi_remove', name: '装备者倒下清除', on: 'onOwnerDie',
          desc: '装备者陷入无法战斗状态时移除所有【魂迷】',
          note: '装备者死亡时清扫敌方魂迷标记。' }
      ]
    }
  };

  /* 程序可直接读取的元信息（字段字典 / 挂载点 / 旧20条名单） */
  var META = {
    FIELDS: ['cr', 'cd', 'atkPct', 'hpPct', 'defPct', 'spdPct', 'spdFlat', 'be', 'err', 'heal',
      'effHit', 'effRes', 'shieldBonus', 'dmgAll', 'dmgBasic', 'dmgSkill', 'dmgUlt', 'dmgFollow',
      'dmgBasicUlt', 'dmgSkillUlt', 'dmgSkillFollow', 'dmgUltFollow', 'dmgMemosprite', 'dmgMemospriteAll',
      'dmgBreak', 'dmgJoy', 'joyPct', 'defIgnore', 'resPen', 'defShred', 'dmgTaken', 'critDmgTaken',
      'dotTaken', 'joyDmgTaken', 'spMaxAdd', 'advancePct', 'energyFixed',
      /* 条件/结算辅助字段（hooks 专用） */
      'xiaodianGain', 'dmgAssist', 'ultPerEnergy', 'ultDmgMax', 'healPctOfDef', 'hpCostPct',
      'hpConsumedPct', 'healPerAtk', 'healLowestPerAtk',
      'energy', 'effectBoost'],
    HOOK_POINTS: ['onBattleStart', 'onWaveStart', 'onTurnStart', 'onUlt', 'onUltAlly', 'onUltSelf',
      'onSkill', 'onSkillAlly', 'onSkillAllyOther', 'onSkillAttack', 'onAssist', 'onJoySkill',
      'onJoySkillTeam', 'onBasic', 'onFollowUp', 'afterAttack', 'onHit', 'onSelfLoseHp',
      'onMemospriteSkill', 'onMemospriteAttack', 'onMemospriteTurnStart', 'onMemospriteSkillAlly',
      'onMemospriteSkillEnemy', 'onMemospriteSummon', 'onFirstMemospriteSummon', 'onMemospriteGone',
      'onAllySpConsume4', 'onShowSnacAdd', 'onEnemyDebuff', 'onAhaMoment', 'onSpendSp', 'onOwnerDie',
      /* 非事件挂载点（结算/面板期判断） */
      '常驻条件', '伤害结算', 'onBattleStart|onUlt'],
    OLD_LC_NAMES: ['一场术后对话', '但战斗还未结束', '制胜的瞬间', '同一种心情', '宇宙市场趋势',
      '我们是地火', '无可取代的东西', '时节不居', '暖夜不会漫长', '朗道的选择', '此身为剑',
      '比阳光更明亮的', '游戏尘寰', '秘密誓心', '舞！舞！舞！', '记一位星神的陨落',
      '记忆中的模样', '轮契', '过往未来', '鼹鼠党欢迎你']
  };

  if (typeof window !== 'undefined') { window.__LC_NEW = LC_NEW; window.__LC_NEW_META = META; }
  if (typeof module !== 'undefined' && module.exports) module.exports = { LC_NEW: LC_NEW, META: META };
})();
