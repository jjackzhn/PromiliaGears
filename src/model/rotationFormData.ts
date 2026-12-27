/**
 * Machine-readable 24-character skill-form audit for rotation planning.
 *
 * The catalog records what each form is, whether the rotation currently
 * models it, and what evidence/gap remains. It is descriptive data: adding a
 * record does not by itself add a new executable form to the timeline.
 */
export type RotationFormStatus = 'modeled' | 'modeled_approx' | 'not_modeled' | 'manual_only'

export interface RotationFormRecord {
  id: string
  name: string
  category: string
  status: RotationFormStatus
  comboId: string | null
  multipliersLv12: number | null
  hitCount: number | null
  triggerInput: string
  precondition: string | null
  derivedFrom: string | null
  controlCandidates: string[]
  controlConfidence: string
  gap: string | null
}

export interface RotationFormAuditSummary {
  characters: number
  forms: number
  counts: Record<string, number>
  unusedCombos: string[]
}

export const ROTATION_FORM_AUDIT_SUMMARY: RotationFormAuditSummary = {
  "characters": 24,
  "forms": 296,
  "counts": {
    "total": 296,
    "modeled": 98,
    "modeled_approx": 55,
    "not_modeled": 16,
    "manual_only": 127
  },
  "unusedCombos": [
    "101003-heavy",
    "103002-normal-enhanced"
  ]
}

export const ROTATION_FORM_AUDIT: Record<string, RotationFormRecord[]> = {
  "101003": [
    {
      "id": "101003-normal",
      "name": "普攻 · 鸢回影（5段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "101003-normal",
      "multipliersLv12": 798.0,
      "hitCount": 14,
      "triggerInput": "a1..a6（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100301",
        "10100302",
        "10100303",
        "10100304",
        "10100305"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；5 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "101003-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled_approx",
      "comboId": "101003-heavy",
      "multipliersLv12": 315.0,
      "hitCount": 10,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100310"
      ],
      "controlConfidence": "high",
      "gap": "dataset 的 315% 合成 combo 不再作为 z 使用；z 由 stage1/stage2 两档实际倍率替代。"
    },
    {
      "id": "101003-e",
      "name": "星鸣技 · 花照夜",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "101003-星鸣技-10100312",
      "multipliersLv12": 220.5,
      "hitCount": 7,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100312"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101003-r",
      "name": "星决技 · 沐星雨",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "101003-星决技-10100313",
      "multipliersLv12": 819.0,
      "hitCount": 7,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100313"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101003-x",
      "name": "星携技 · 缚风烟",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "101003-星携技-10100322",
      "multipliersLv12": 273.0,
      "hitCount": 5,
      "triggerInput": "x（离场自动插入 exitX 自动 x）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100322"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101003-limit-counter",
      "name": "极限反击 189%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 189.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101003-precise-defense",
      "name": "精准防御 126%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101003-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101003-dodge-attack",
      "name": "闪击 101%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 101.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100324"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101003-jump-attack",
      "name": "跃击 95%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 95.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100311"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101003-heavy-stage1",
      "name": "重击·第一段（4×32%）",
      "category": "heavy_stage",
      "status": "modeled",
      "comboId": null,
      "multipliersLv12": 128.0,
      "hitCount": 4,
      "triggerInput": "z（重击蓄力第一段）",
      "precondition": "重击蓄力第一段",
      "derivedFrom": "101003-heavy",
      "controlCandidates": [
        "10100310"
      ],
      "controlConfidence": "low",
      "gap": "z1 使用 126% / 4 hit 实际倍率；与 z2 共享 10100310 时序（248/65/65）。"
    },
    {
      "id": "101003-heavy-stage2",
      "name": "重击·第二段（6×32%）",
      "category": "heavy_stage",
      "status": "modeled",
      "comboId": null,
      "multipliersLv12": 192.0,
      "hitCount": 6,
      "triggerInput": "z（重击蓄力第二段满蓄）",
      "precondition": "重击蓄力第二段；e 后首次二段命中得 1 枚火印记",
      "derivedFrom": "101003-heavy",
      "controlCandidates": [
        "10100310"
      ],
      "controlConfidence": "low",
      "gap": "z2/默认 z 使用 189% / 6 hit 实际倍率；与 z1 共享 10100310 时序（248/65/65）。"
    },
    {
      "id": "101003-firework-detonation",
      "name": "焰火引爆（5×32%）",
      "category": "buff_triggered_damage",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 160.0,
      "hitCount": 5,
      "triggerInput": "重击（任一段）命中带「焰火」的敌方",
      "precondition": "101003-星鸣技-10100312 命中赋予「焰火」10 秒",
      "derivedFrom": "101003-星鸣技-10100312",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "e 后 10s「焰火」状态；每次 z 命中额外 5×32% 火伤（160% 对基础重击 189% 逐级缩放近似）；每次引爆叠 1 层「灼灼」（全队超限强度 +8%，24s，至多 2 层）未建模；无独立 skill_control。"
    }
  ],
  "101007": [
    {
      "id": "101007-normal",
      "name": "普攻 · 芃式截拳（4段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "101007-normal",
      "multipliersLv12": 770.7,
      "hitCount": 35,
      "triggerInput": "a1..a4（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100701",
        "10100702",
        "10100703",
        "10100704"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；4 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "101007-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "101007-heavy",
      "multipliersLv12": 126.0,
      "hitCount": 4,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100710"
      ],
      "controlConfidence": "high",
      "gap": "基础重击已建模；派生重击 357% 见 101007-heavy-derived（未建模）"
    },
    {
      "id": "101007-e",
      "name": "星鸣技 · 蛟龙戏珠",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "101007-星鸣技-10100712",
      "multipliersLv12": 346.5,
      "hitCount": 9,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100712"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101007-r",
      "name": "星决技 · 猛虎扑食",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "101007-星决技-10100713",
      "multipliersLv12": 1575.0,
      "hitCount": 9,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100713"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101007-x",
      "name": "星携技 · 来打我啊！",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "101007-星携技-10100722",
      "multipliersLv12": 252.0,
      "hitCount": 4,
      "triggerInput": "x（离场自动插入 exitX 自动 x）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100722"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101007-limit-counter",
      "name": "极限反击 158%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 158.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101007-precise-defense",
      "name": "精准防御 126%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101007-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101007-dodge-attack",
      "name": "闪击 63%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 63.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100724"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101007-jump-attack",
      "name": "跃击 105%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 105.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100711"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101007-normal-a4-rapid",
      "name": "普攻第四段连按（4 段续段）",
      "category": "normal_extension",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "a4 过程中连按攻击键（可连按 1–5 次）",
      "precondition": "普攻第四段",
      "derivedFrom": "101007-normal",
      "controlCandidates": [
        "10100704",
        "10100741",
        "10100742",
        "10100743",
        "10100744",
        "10100745",
        "10100746",
        "10100747"
      ],
      "controlConfidence": "medium",
      "gap": "连按续段未建模；文本「普攻伤害随攻击次数提高」的递增倍率/段数无 dataset combo；a4 只有 1 个动作"
    },
    {
      "id": "101007-heavy-derived",
      "name": "派生重击 357%",
      "category": "derived_heavy",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 357.0,
      "hitCount": null,
      "triggerInput": "a4 中长按攻击键（z）",
      "precondition": "普攻第四段中",
      "derivedFrom": "101007-normal",
      "controlCandidates": [
        "10100705"
      ],
      "controlConfidence": "high",
      "gap": "自动派生：a4 后的 z 使用 10100705（346/54/86，5 命中）；dataset 无 combo，伤害按 Lv12 357% 对基础重击逐级等比缩放（近似）。"
    },
    {
      "id": "101007-e-enhanced",
      "name": "强化星鸣技（派生重击后）",
      "category": "skill_enhanced_effect",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "e（刚施放「派生重击」后）",
      "precondition": "施放派生重击后",
      "derivedFrom": "101007-heavy-derived",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "强化：得 2 枚地印记，全队火/地属性伤害 +10% 24s；无独立 combo/伤害倍率，状态未建模"
    },
    {
      "id": "101007-precise-defense-a3",
      "name": "精准防御后普攻 → 第三段",
      "category": "followup",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "精准防御后施放普攻",
      "precondition": "精准防御命中",
      "derivedFrom": "101007-精准防御",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "受击/时机触发的连段跳转，循环表达式无法稳定表达；无独立伤害"
    }
  ],
  "101008": [
    {
      "id": "101008-normal",
      "name": "普攻 · 佩式拳掌（4段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "101008-normal",
      "multipliersLv12": 676.2,
      "hitCount": 14,
      "triggerInput": "a1..a4（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100801",
        "10100802",
        "10100803",
        "10100804"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；4 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "101008-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "101008-heavy",
      "multipliersLv12": 126.0,
      "hitCount": 4,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100810"
      ],
      "controlConfidence": "high",
      "gap": "基础重击已建模；强化重击 3034.5% 见 101008-heavy-enhanced（未建模）"
    },
    {
      "id": "101008-e",
      "name": "星鸣技 · 聚阴纳阳",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "101008-星鸣技-10100812",
      "multipliersLv12": 756.0,
      "hitCount": 11,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100812"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101008-r",
      "name": "星决技 · 佩佩元气弹",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "101008-星决技-10100813",
      "multipliersLv12": 2783.0,
      "hitCount": null,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100813"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101008-x",
      "name": "星携技 · 侠佩掌",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "101008-星携技-10100821",
      "multipliersLv12": 525.0,
      "hitCount": 4,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100821"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101008-limit-counter",
      "name": "极限反击 273%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 273.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101008-precise-defense",
      "name": "精准防御 252%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 252.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101008-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101008-dodge-attack",
      "name": "闪击 116%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 116.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100824"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101008-jump-attack",
      "name": "跃击 137%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 137.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10100811"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101008-heavy-enhanced",
      "name": "强化重击（至多四段）",
      "category": "heavy_enhanced",
      "status": "modeled",
      "comboId": "101008-heavy-enhanced",
      "multipliersLv12": 3034.5,
      "hitCount": 18,
      "triggerInput": "长按攻击键至闪光后松开 → z 变为至多四段强化重击",
      "precondition": "拥有「阴阳聚气」15 秒（e / r 后获得）",
      "derivedFrom": "101008-星鸣技 / 101008-星决技",
      "controlCandidates": [
        "10100842",
        "10100843"
      ],
      "controlConfidence": "high",
      "gap": "自动派生：e/r 后 15s 阴阳聚气内 z 使用 10100843 P0-P3 聚合（单次 z 表示整套四段）。"
    }
  ],
  "101010": [
    {
      "id": "101010-normal",
      "name": "普攻 · 画扇春（5段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "101010-normal",
      "multipliersLv12": 751.8,
      "hitCount": 27,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101001",
        "10101002",
        "10101003",
        "10101004",
        "10101005"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；5 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "101010-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "101010-heavy",
      "multipliersLv12": 304.5,
      "hitCount": 7,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101010"
      ],
      "controlConfidence": "high",
      "gap": "基础重击已建模；强化重击 284% / 特殊重击 336% / 强化特殊重击 454% 见 variants（未建模）"
    },
    {
      "id": "101010-e",
      "name": "星鸣技 · 落花影",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "101010-星鸣技-10101012",
      "multipliersLv12": 630.0,
      "hitCount": 8,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101012"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101010-r",
      "name": "星决技 · 世间缘",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "101010-星决技-10101013",
      "multipliersLv12": 1596.0,
      "hitCount": 12,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101013"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101010-x",
      "name": "星携技 · 驭仙风",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "101010-星携技-10101021",
      "multipliersLv12": 420.0,
      "hitCount": 8,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101021"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101010-limit-counter",
      "name": "极限反击 353%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 353.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101010-perfect-parry",
      "name": "完美招架 328%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 328.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101010-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101010-dodge-attack",
      "name": "闪击 82%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 82.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101024"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101010-jump-attack",
      "name": "跃击 130%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 130.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101011"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101010-normal-enhanced",
      "name": "强化普攻（3 段，798%）",
      "category": "normal_enhanced",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 798.0,
      "hitCount": null,
      "triggerInput": "拥有「与君结缘」时施放 a（普攻变为三段攻击）",
      "precondition": "「与君结缘」10 秒（缘结值满 100 触发）",
      "derivedFrom": "101010-normal",
      "controlCandidates": [
        "10101001",
        "10101049"
      ],
      "controlConfidence": "low",
      "gap": "无 combo；798% 文本与 5 段普攻相同，但三段逐段/hits 未知；与君结缘/缘结值未建模"
    },
    {
      "id": "101010-heavy-enhanced",
      "name": "强化重击 284%",
      "category": "heavy_enhanced",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 284.0,
      "hitCount": null,
      "triggerInput": "z（与君结缘状态下）",
      "precondition": "「与君结缘」10 秒",
      "derivedFrom": "101010-heavy",
      "controlCandidates": [
        "10101010"
      ],
      "controlConfidence": "low",
      "gap": "自动派生：与君结缘状态内 z 使用 10101010 P0 时序（310/75/75）；284% 文本对基础重击 304.5% 逐级等比缩放（近似）；状态仅由 r 计时建模，缘结值满 100 自动触发未进入时间轴状态。"
    },
    {
      "id": "101010-heavy-special",
      "name": "特殊重击 336%",
      "category": "heavy_special",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 336.0,
      "hitCount": null,
      "triggerInput": "a5 后 / e 后 长按攻击键（z）",
      "precondition": "非「与君结缘」状态",
      "derivedFrom": "101010-normal / 101010-星鸣技-10101012",
      "controlCandidates": [
        "10101042",
        "10101005",
        "10101012"
      ],
      "controlConfidence": "medium",
      "gap": "自动派生：a5/e 后 z 使用 10101042 P0（280 帧，无命中事件，lastHit=ready=120）；336% 文本缩放（近似）；随后裸 a 强制到 a3。"
    },
    {
      "id": "101010-heavy-special-enhanced",
      "name": "强化特殊重击 454%",
      "category": "heavy_special_enhanced",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 454.0,
      "hitCount": null,
      "triggerInput": "a5 / e / r 后按或长按攻击键（与君结缘状态下）",
      "precondition": "「与君结缘」10 秒",
      "derivedFrom": "101010-heavy-special",
      "controlCandidates": [
        "10101042"
      ],
      "controlConfidence": "medium",
      "gap": "自动派生：与君结缘状态内 a5/e/r 后 z 使用 10101042 P0（280/120/120）；454% 文本缩放（近似）；随后裸 a 强制到 a3；G6 特殊重击 2 印消耗未建模。"
    },
    {
      "id": "101010-special-to-a3",
      "name": "特殊重击 / 完美招架后 → 普攻第三段",
      "category": "followup",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "特殊重击或完美招架后施放普攻",
      "precondition": "特殊重击命中 / 完美招架成功",
      "derivedFrom": "101010-heavy-special / 101010-完美招架",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "连段跳转（非新增伤害）；manual/时机触发，循环无法表达"
    }
  ],
  "101014": [
    {
      "id": "101014-normal",
      "name": "普攻 · 湮魂（4段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "101014-normal",
      "multipliersLv12": 438.9,
      "hitCount": 17,
      "triggerInput": "a1..a4（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101401",
        "10101402",
        "10101403",
        "10101404"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；4 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "101014-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "101014-heavy",
      "multipliersLv12": 126.0,
      "hitCount": 7,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101410"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101014-e",
      "name": "星鸣技 · 幽寒柩",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "101014-星鸣技-10101412",
      "multipliersLv12": 283.5,
      "hitCount": 4,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101412"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101014-r",
      "name": "星决技 · 深窟幽兰",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "101014-星决技-10101413",
      "multipliersLv12": 344.0,
      "hitCount": null,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101413"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101014-x",
      "name": "星携技 · 护影箓",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "101014-星携技-10101422",
      "multipliersLv12": 170.1,
      "hitCount": 1,
      "triggerInput": "x（离场自动插入 exitX 自动 x）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101422"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "101014-limit-counter",
      "name": "极限反击 88%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 88.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101014-precise-defense",
      "name": "精准防御 126%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101014-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "101014-dodge-attack",
      "name": "闪击 69%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 69.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101424"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101014-jump-attack",
      "name": "跃击 105%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 105.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10101411"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "101014-coffin-initial",
      "name": "木棺·初始型（每 3 秒 38% 暗伤）",
      "category": "summon",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 38.0,
      "hitCount": null,
      "triggerInput": "e 召唤木棺（初始型）",
      "precondition": "e 命中后场上出现木棺",
      "derivedFrom": "101014-星鸣技-10101412",
      "controlCandidates": [
        "10101412"
      ],
      "controlConfidence": "low",
      "gap": "召唤物持续伤害（每 3 秒）未建模；e combo 只有 e 本体 169.4%"
    },
    {
      "id": "101014-coffin-type2",
      "name": "木棺·第二型（每 3 秒 76% 暗伤）",
      "category": "summon",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 76.0,
      "hitCount": null,
      "triggerInput": "木棺升至第二型：a4 / x / e 各 +1 级；无木棺时施放 r 直接召唤第二型",
      "precondition": "木棺在场",
      "derivedFrom": "101014-coffin-initial",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "升级条件/等级未建模；无倍率 combo"
    },
    {
      "id": "101014-coffin-type3",
      "name": "木棺·第三型（170% 暗 + 42% 冰，每 3 秒）",
      "category": "summon",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 170.0,
      "hitCount": null,
      "triggerInput": "木棺再 +1 级至第三型（或 r +2 级）",
      "precondition": "木棺在场",
      "derivedFrom": "101014-coffin-initial",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "第三型持续伤害 170% 暗 + 42% 冰 / 3s 未建模"
    },
    {
      "id": "101014-r-second-ice",
      "name": "r 无木棺时直接第二型 + 315% 冰伤",
      "category": "skill_extra_damage",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 315.0,
      "hitCount": null,
      "triggerInput": "r（星决技）施放时场上没有木棺",
      "precondition": "场上没有木棺",
      "derivedFrom": "101014-星决技-10101413",
      "controlCandidates": [
        "10101413"
      ],
      "controlConfidence": "low",
      "gap": "无木棺时 r 额外造成 315% 冰伤：按 101014-星决技-10101413 的 344% 逐级缩放、hitCount 1（近似）；木棺存在时 r 只升至第三型，无追加冰伤；木棺召唤物本体伤害未建模。"
    }
  ],
  "102001": [
    {
      "id": "102001-normal",
      "name": "普攻 · 皇家枪术（5段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "102001-normal",
      "multipliersLv12": 514.5,
      "hitCount": 23,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10200101",
        "10200102",
        "10200103",
        "10200104",
        "10200105"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；5 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "102001-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "102001-heavy",
      "multipliersLv12": 126.0,
      "hitCount": 5,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10200110"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "102001-e",
      "name": "星鸣技 · 不屈之心",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "102001-星鸣技-10200112",
      "multipliersLv12": 420.0,
      "hitCount": 5,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10200112"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "102001-r",
      "name": "星决技 · 绝境高墙",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "102001-星决技-10200113",
      "multipliersLv12": 840.0,
      "hitCount": 12,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10200113"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "102001-limit-counter",
      "name": "极限反击 158%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 158.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "102001-precise-defense",
      "name": "精准防御 231%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 231.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "102001-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "102001-dodge-attack",
      "name": "闪击 42%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 42.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10200124"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "102001-jump-attack",
      "name": "跃击 84%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10200111"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "102001-will-auto-parry",
      "name": "「意志」期间受击自动精准防御/完美招架",
      "category": "passive_triggered",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "持有「意志」时受击",
      "precondition": "「意志」24 秒（e / r 后获得，可继承）",
      "derivedFrom": "102001-星鸣技 / 102001-星决技",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "受击触发，循环无法稳定表达；触发后的反击/招架伤害计入 精准防御 231% / 极限反击 158%（同为 manual_only）"
    }
  ],
  "103002": [
    {
      "id": "103002-normal",
      "name": "普攻 · 灵感的火花（3段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "103002-normal",
      "multipliersLv12": 189.0,
      "hitCount": 4,
      "triggerInput": "a1..a3（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10300201",
        "10300202",
        "10300203"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；3 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "103002-e",
      "name": "星鸣技 · 艺术的舞曲",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "103002-星鸣技-10300212",
      "multipliersLv12": 300.3,
      "hitCount": 7,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10300212"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "103002-r",
      "name": "星决技 · 封印，解除！",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "103002-星决技-10300213",
      "multipliersLv12": 2545.2,
      "hitCount": 25,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10300213"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "103002-x",
      "name": "星携技 · 一瞬的灼热",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "103002-星携技-10300221",
      "multipliersLv12": 504.0,
      "hitCount": 5,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10300221"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "103002-limit-counter",
      "name": "极限反击 221%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 221.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "103002-precise-defense",
      "name": "精准防御 221%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 221.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "103002-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "103002-dodge-attack",
      "name": "闪击 82%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 82.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10300224"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "103002-jump-attack",
      "name": "跃击 130%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 130.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10300211"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "103002-normal-enhanced",
      "name": "强化普攻 · 12 连段",
      "category": "normal_enhanced",
      "status": "not_modeled",
      "comboId": "103002-normal-enhanced",
      "multipliersLv12": 1932.0,
      "hitCount": 42,
      "triggerInput": "a3 后有弹药时继续按 a；z 后 4 秒内、e/r/x 后有弹药按 a 也直接进入",
      "precondition": "有弹药（z +1；极限反击/精准防御命中 +1）；r 消耗印记 → 无限弹药 5–10 秒",
      "derivedFrom": "103002-normal",
      "controlCandidates": [
        "10300204",
        "10300225",
        "10300243",
        "10300244",
        "10300248"
      ],
      "controlConfidence": "high",
      "gap": "combo 已有但 prepareDamageCombos 完全未引用；弹药/红温/无限弹药状态、强化连段窗口、闪击不打断强化连段 均未建模；12 连段 42 hit 无拆分"
    }
  ],
  "104001": [
    {
      "id": "104001-normal-1",
      "name": "普攻 · 乱刀·断界·第一段",
      "category": "normal_stage",
      "status": "modeled",
      "comboId": "104001-normal-1",
      "multipliersLv12": 42.0,
      "hitCount": 1,
      "triggerInput": "a1（普攻第 1 段）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400101"
      ],
      "controlConfidence": "high",
      "gap": "逐段 combo 有独立 hitCount/hitParts；a5 可接 fastZ（见 heavy 形态）"
    },
    {
      "id": "104001-normal-2",
      "name": "普攻 · 乱刀·断界·第二段",
      "category": "normal_stage",
      "status": "modeled",
      "comboId": "104001-normal-2",
      "multipliersLv12": 105.0,
      "hitCount": 3,
      "triggerInput": "a2（普攻第 2 段）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400102"
      ],
      "controlConfidence": "high",
      "gap": "逐段 combo 有独立 hitCount/hitParts；a5 可接 fastZ（见 heavy 形态）"
    },
    {
      "id": "104001-normal-3",
      "name": "普攻 · 乱刀·断界·第三段",
      "category": "normal_stage",
      "status": "modeled",
      "comboId": "104001-normal-3",
      "multipliersLv12": 640.5,
      "hitCount": 13,
      "triggerInput": "a3（普攻第 3 段）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400103"
      ],
      "controlConfidence": "high",
      "gap": "逐段 combo 有独立 hitCount/hitParts；a5 可接 fastZ（见 heavy 形态）"
    },
    {
      "id": "104001-normal-4",
      "name": "普攻 · 乱刀·断界·第四段",
      "category": "normal_stage",
      "status": "modeled",
      "comboId": "104001-normal-4",
      "multipliersLv12": 201.6,
      "hitCount": 8,
      "triggerInput": "a4（普攻第 4 段）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400104"
      ],
      "controlConfidence": "high",
      "gap": "逐段 combo 有独立 hitCount/hitParts；a5 可接 fastZ（见 heavy 形态）"
    },
    {
      "id": "104001-normal-5",
      "name": "普攻 · 乱刀·断界·第五段",
      "category": "normal_stage",
      "status": "modeled",
      "comboId": "104001-normal-5",
      "multipliersLv12": 252.0,
      "hitCount": 6,
      "triggerInput": "a5（普攻第 5 段）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400105"
      ],
      "controlConfidence": "high",
      "gap": "逐段 combo 有独立 hitCount/hitParts；a5 可接 fastZ（见 heavy 形态）"
    },
    {
      "id": "104001-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled_approx",
      "comboId": "104001-heavy",
      "multipliersLv12": 556.5,
      "hitCount": 9,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z2",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "104001101",
        "10400110"
      ],
      "controlConfidence": "high",
      "gap": "z1/z2 由文本 189/557 缩放（188.83/556.5）；hitCount/hitParts 沿用 base 104001-heavy（9 hit）；e/r/a5 后 fastZ 见 fastZ 字段；a3→ghost3、a4/5→ghost4/5 见 ghost 形态；缩放后 z 段=188.83/556.5 vs 文本 189/557（heavyStageCombos 取最接近 base 的文本段作参照，产生偏差）"
    },
    {
      "id": "104001-e",
      "name": "星鸣技 · 百斩·一瞬",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "104001-星鸣技-10400112",
      "multipliersLv12": 777.0,
      "hitCount": 7,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400112"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "104001-r",
      "name": "星决技 · 拔刀·胧影",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "104001-星决技-10400113",
      "multipliersLv12": 2520.0,
      "hitCount": 7,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400113"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "104001-x",
      "name": "星携技 · 流刀·化影",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "104001-星携技-10400121",
      "multipliersLv12": 210.0,
      "hitCount": 9,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400121"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "104001-normal-ghost3",
      "name": "普攻 · 第三段·鬼手协同（4层业火）（鬼手3）",
      "category": "ghost",
      "status": "modeled",
      "comboId": "104001-normal-ghost3",
      "multipliersLv12": 756.0,
      "hitCount": 6,
      "triggerInput": "普攻第 3 段时消耗「业火」触发鬼手协同（a3→鬼手3）",
      "precondition": "resource.ghostCount > 0；GHOST_COPIES[3]=4",
      "derivedFrom": "104001-normal",
      "controlCandidates": [],
      "controlConfidence": "high",
      "gap": "倍率整条缩放，hitCount 不随 ghostCount 变化；ghost 资源只在 104001 的模拟里存在"
    },
    {
      "id": "104001-normal-ghost4",
      "name": "普攻 · 第四段·鬼手协同（1层业火）（鬼手4）",
      "category": "ghost",
      "status": "modeled",
      "comboId": "104001-normal-ghost4",
      "multipliersLv12": 189.0,
      "hitCount": 3,
      "triggerInput": "普攻第 4 段时消耗「业火」触发鬼手协同（a4→鬼手4）",
      "precondition": "resource.ghostCount > 0；GHOST_COPIES[4]=1",
      "derivedFrom": "104001-normal",
      "controlCandidates": [],
      "controlConfidence": "high",
      "gap": "倍率整条缩放，hitCount 不随 ghostCount 变化；ghost 资源只在 104001 的模拟里存在"
    },
    {
      "id": "104001-normal-ghost5",
      "name": "普攻 · 第五段·鬼手协同（1层业火）（鬼手5）",
      "category": "ghost",
      "status": "modeled",
      "comboId": "104001-normal-ghost5",
      "multipliersLv12": 189.0,
      "hitCount": 3,
      "triggerInput": "普攻第 5 段时消耗「业火」触发鬼手协同（a5→鬼手5）",
      "precondition": "resource.ghostCount > 0；GHOST_COPIES[5]=1",
      "derivedFrom": "104001-normal",
      "controlCandidates": [],
      "controlConfidence": "high",
      "gap": "倍率整条缩放，hitCount 不随 ghostCount 变化；ghost 资源只在 104001 的模拟里存在"
    },
    {
      "id": "104001-limit-counter",
      "name": "极限反击 378%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 378.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "104001-perfect-parry",
      "name": "完美招架 151%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 151.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "104001-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "104001-dodge-attack",
      "name": "闪击 118%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 118.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400124"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "104001-jump-attack",
      "name": "跃击 210%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 210.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10400111"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "104001-leap-derived",
      "name": "派生跃击（极限反击后起跳）",
      "category": "derived_leap",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 210.0,
      "hitCount": null,
      "triggerInput": "极限反击跳起时按攻击键 → 派生跃击；期间可消耗 1 层业火令鬼手 252% 协同",
      "precondition": "极限反击命中；派生跃击过程无敌",
      "derivedFrom": "104001-极限反击",
      "controlCandidates": [
        "10400122"
      ],
      "controlConfidence": "low",
      "gap": "极限反击（受击/时机）触发，循环无法表达；候选 control 未证实"
    },
    {
      "id": "104001-parry-to-a3",
      "name": "完美招架后普攻 = 第三段",
      "category": "followup",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "完美招架后施放普攻",
      "precondition": "完美招架成功（+2 层业火）",
      "derivedFrom": "104001-完美招架",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "连段跳转，非新增伤害；manual_only"
    }
  ],
  "107001": [
    {
      "id": "107001-normal",
      "name": "普攻 · 疾风之箭（3段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "107001-normal",
      "multipliersLv12": 233.1,
      "hitCount": 6,
      "triggerInput": "a1..a3（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700101",
        "10700102",
        "10700103"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；3 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "107001-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "107001-heavy",
      "multipliersLv12": 100.8,
      "hitCount": 2,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700110"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107001-e",
      "name": "星鸣技 · 穿流之舞",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "107001-星鸣技-10700112",
      "multipliersLv12": 325.5,
      "hitCount": 9,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700112"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107001-r",
      "name": "星决技 · 烈风回旋曲",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "107001-星决技-10700113",
      "multipliersLv12": 420.0,
      "hitCount": 6,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700113"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107001-x",
      "name": "星携技 · 余音之痕",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "107001-星携技-10700121",
      "multipliersLv12": 31.5,
      "hitCount": 1,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700121"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107001-limit-counter",
      "name": "极限反击 53%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 53.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107001-precise-defense",
      "name": "精准防御 126%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107001-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107001-dodge-attack",
      "name": "闪击 113%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 113.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700124"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "107001-jump-attack",
      "name": "跃击 95%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 95.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700111"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "107001-move-attack",
      "name": "可移动攻击 67%（同时按攻击+移动）",
      "category": "derived_normal",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 67.0,
      "hitCount": null,
      "triggerInput": "普攻期间同时按攻击键与移动键",
      "precondition": "普攻中",
      "derivedFrom": "107001-normal",
      "controlCandidates": [
        "10700102",
        "10700103"
      ],
      "controlConfidence": "low",
      "gap": "无 combo；移动派生窗口/倍率未建模；control 候选未证实"
    },
    {
      "id": "107001-e-followup",
      "name": "星鸣技后续攻击（木 168% + 风 158%）",
      "category": "derived_skill",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 168.0,
      "hitCount": null,
      "triggerInput": "e 施放时按方向键移动（前方有可攻击目标）",
      "precondition": "e 施放中，前方存在可攻击目标",
      "derivedFrom": "107001-星鸣技-10700112",
      "controlCandidates": [
        "10700112"
      ],
      "controlConfidence": "medium",
      "gap": "无 combo；e 后续攻击未建模；e 冷却分支 18s 未建模"
    },
    {
      "id": "107001-lumi-auto",
      "name": "露米自动攻击 25.2%",
      "category": "summon",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 25.2,
      "hitCount": null,
      "triggerInput": "露米持续自动攻击西芙莉雅的目标",
      "precondition": "露米跟随",
      "derivedFrom": "107001-被动（交给露米吧）",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "露米自动 DPS 未建模"
    },
    {
      "id": "107001-lumi-heavy",
      "name": "露米响应重击 53%",
      "category": "summon",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 53.0,
      "hitCount": null,
      "triggerInput": "西芙莉雅重击（露米响应）",
      "precondition": "露米跟随",
      "derivedFrom": "107001-heavy",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "重击时露米响应造成 53% 风伤（按基础重击 100.8% 逐级缩放近似、1 hit），计入当次 z 的 stateDamage。"
    },
    {
      "id": "107001-lumi-e",
      "name": "露米响应星鸣技 252%",
      "category": "summon",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 252.0,
      "hitCount": null,
      "triggerInput": "西芙莉雅施放 e（露米响应）",
      "precondition": "露米跟随",
      "derivedFrom": "107001-星鸣技-10700112",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "星鸣技时露米响应造成 252% 风伤（按星鸣技 combo 325.5% 逐级缩放近似、1 hit），计入当次 e 的 stateDamage。"
    },
    {
      "id": "107001-bloom-burst",
      "name": "绽放 4 层额外范围伤害 168%",
      "category": "buff_triggered_damage",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 168.0,
      "hitCount": null,
      "triggerInput": "拥有 4 层「绽放」后命中敌方",
      "precondition": "风息存在时重击命中叠「绽放」，4 层",
      "derivedFrom": "107001-heavy / 被动",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "4 层绽放被重击命中触发时额外 168% 木伤（按基础重击 100.8% 逐级缩放近似、1 hit），直接计入当次 z；同次触发的风/木印记消耗仍按既有规则。"
    }
  ],
  "107002": [
    {
      "id": "107002-normal",
      "name": "普攻 · 轻语（4段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "107002-normal",
      "multipliersLv12": 745.5,
      "hitCount": 26,
      "triggerInput": "a1..a4（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700201",
        "10700202",
        "10700203",
        "10700204"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；4 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "107002-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "107002-heavy",
      "multipliersLv12": 220.5,
      "hitCount": 7,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700210"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107002-e",
      "name": "星鸣技 · 浮茵",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "107002-星鸣技-10700212",
      "multipliersLv12": 756.0,
      "hitCount": 18,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700212"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107002-r",
      "name": "星决技 · 森之祈愿",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "107002-星决技-10700213",
      "multipliersLv12": 1312.5,
      "hitCount": 5,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700213"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107002-limit-counter",
      "name": "极限反击 126%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107002-precise-defense",
      "name": "精准防御 200%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 200.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107002-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107002-dodge-attack",
      "name": "闪击 63%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 63.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700224"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "107002-jump-attack",
      "name": "跃击 84%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700211"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    }
  ],
  "107003": [
    {
      "id": "107003-normal",
      "name": "普攻 · 阿比快打（4段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "107003-normal",
      "multipliersLv12": 564.9,
      "hitCount": 14,
      "triggerInput": "a1..a4（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700301",
        "10700302",
        "10700303",
        "10700304"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；4 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "107003-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "107003-heavy-基础",
      "multipliersLv12": 252.0,
      "hitCount": 4,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700310"
      ],
      "controlConfidence": "high",
      "gap": "基础重击已建模；第二型 336% / 第三型 1302% 见 variants（未建模）"
    },
    {
      "id": "107003-e",
      "name": "星鸣技 · 阿比突击",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "107003-星鸣技-10700312",
      "multipliersLv12": 378.0,
      "hitCount": 9,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700312"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107003-r",
      "name": "星决技 · 饿龙吐息",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "107003-星决技-10700313",
      "multipliersLv12": 2457.0,
      "hitCount": 12,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700313"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107003-x",
      "name": "星携技 · 阿比咆哮",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "107003-星携技-10700321",
      "multipliersLv12": 262.5,
      "hitCount": 4,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700321"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "107003-limit-counter",
      "name": "极限反击 116%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 116.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107003-perfect-parry",
      "name": "完美招架 252%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 252.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107003-star-joint",
      "name": "星结合击 1890%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 1890.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "107003-dodge-attack",
      "name": "闪击 105%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 105.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700324"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "107003-jump-attack",
      "name": "跃击 126%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10700311"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "107003-heavy-type2",
      "name": "重击·第二型 336%",
      "category": "heavy_type2",
      "status": "modeled",
      "comboId": "107003-heavy-第二型",
      "multipliersLv12": 336.0,
      "hitCount": 4,
      "triggerInput": "a2 后长按攻击键（z → 第二型）；e 后一定时间内重击",
      "precondition": "a2 / e 派生窗口",
      "derivedFrom": "107003-normal / 107003-星鸣技-10700312",
      "controlCandidates": [
        "10700310"
      ],
      "controlConfidence": "low",
      "gap": "自动派生：紧接 a2 或 e 后的 z 使用 10700310 P1（237/44/67）。"
    },
    {
      "id": "107003-heavy-type3",
      "name": "重击·第三型 1302%",
      "category": "heavy_type3",
      "status": "modeled_approx",
      "comboId": "107003-heavy-第三型",
      "multipliersLv12": 1302.0,
      "hitCount": 20,
      "triggerInput": "a3 / a4 后长按攻击键（z → 第三型）",
      "precondition": "a3 / a4 派生窗口",
      "derivedFrom": "107003-normal",
      "controlCandidates": [
        "10700310"
      ],
      "controlConfidence": "low",
      "gap": "自动派生：a3/a4 后的 z 使用 10700310 P2（416/255/255）；无伤害事件，lastHit 回退 ready；combo 1302% / 20 命中。"
    },
    {
      "id": "107003-heavy-special-type3",
      "name": "特殊重击·第三型（x / 完美招架后）",
      "category": "heavy_special_type3",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 1302.0,
      "hitCount": 20,
      "triggerInput": "x（星携技）后长按攻击键；完美招架后长按攻击键",
      "precondition": "x / 完美招架后的派生窗口",
      "derivedFrom": "107003-星携技-10700321 / 107003-完美招架",
      "controlCandidates": [
        "10700310"
      ],
      "controlConfidence": "medium",
      "gap": "自动派生：x 后 z 使用 10700310#P4（313f，无 hit 事件；lastHit/ready=141 为 all-5 近似）；复用既有第三型 combo 1302%/20 hit；完美招架后的特殊第三型未建模。"
    }
  ],
  "108001": [
    {
      "id": "108001-normal",
      "name": "普攻 · 狼行焰影（5段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "108001-normal",
      "multipliersLv12": 701.4,
      "hitCount": 25,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800101",
        "10800102",
        "10800103",
        "10800104",
        "10800105"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；5 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "108001-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "108001-heavy",
      "multipliersLv12": 294.0,
      "hitCount": 5,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800110"
      ],
      "controlConfidence": "high",
      "gap": "基础重击已建模；派生重击 756% 见 108001-heavy-derived（未建模）"
    },
    {
      "id": "108001-e",
      "name": "星鸣技 · 跃空行枪",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "108001-星鸣技-10800112",
      "multipliersLv12": 302.4,
      "hitCount": 9,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800112"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108001-r",
      "name": "星决技 · 灼焰烈舞",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "108001-星决技-10800113",
      "multipliersLv12": 441.0,
      "hitCount": 9,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800113"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108001-x",
      "name": "星携技 · 奔野之狼",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "108001-星携技-10800121",
      "multipliersLv12": 302.4,
      "hitCount": 9,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800121"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108001-limit-counter",
      "name": "极限反击 256%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 256.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108001-precise-defense",
      "name": "精准防御 189%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 189.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108001-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108001-dodge-attack",
      "name": "闪击 63%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 63.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800124"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "108001-jump-attack",
      "name": "跃击 95%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 95.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800111"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "108001-heavy-derived",
      "name": "派生重击 756%",
      "category": "derived_heavy",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 756.0,
      "hitCount": null,
      "triggerInput": "「炽腾」持续期间长按攻击键（z）；保持长按可延长/增加段数",
      "precondition": "「炽腾」15 秒（a5 消耗火印记 / e / r / x / 精准防御 获得）",
      "derivedFrom": "108001-normal-a5 / 108001-星鸣技 / 108001-星决技 / 108001-星携技",
      "controlCandidates": [
        "10800110"
      ],
      "controlConfidence": "medium",
      "gap": "自动派生：炽腾（15s，e/r/x/a5）内 z 使用 10800110 P1（317/168/187，32 命中）；dataset 无 combo，伤害按 Lv12 756% 对基础重击逐级等比缩放（近似）；a5 实际仅在消耗火印时授予炽腾，形态选择层近似为总是授予。"
    }
  ],
  "108002": [
    {
      "id": "108002-normal",
      "name": "普攻 · 涟漪之舞（3段）",
      "category": "normal",
      "status": "modeled",
      "comboId": "108002-normal",
      "multipliersLv12": 298.2,
      "hitCount": 14,
      "triggerInput": "a1..a3（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800201",
        "10800202",
        "10800203"
      ],
      "controlConfidence": "high",
      "gap": "逐段倍率/hitCount 由 hitParts 重切（与合并 combo 数学一致）；无逐段独立命中帧/时长（共用 normal 控制链）"
    },
    {
      "id": "108002-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled_approx",
      "comboId": "108002-heavy",
      "multipliersLv12": 52.5,
      "hitCount": 3,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z3",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800210"
      ],
      "controlConfidence": "high",
      "gap": "3 段 z 的倍率由文本缩放（base=52.5 参照段 53 → 52.5/270.42/499.25，略低于文本 53/273/504）；hitCount/hitParts 沿用 base 108002-heavy（52.5%，3 hit）→ 3 段 hits 相同；e 后「派生重击、加快蓄力速度」= fastZ（heavyFastAfterKinds=[\"e\"]）；e 可充能 2 次、场上至多 2 只智慧之灵 未建模；缩放后 z 段=52.5/270.42/499.25 vs 文本 53/273/504（heavyStageCombos 取最接近 base 的文本段作参照，产生偏差）"
    },
    {
      "id": "108002-e",
      "name": "星鸣技 · 洑流之源",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "108002-星鸣技-10800212",
      "multipliersLv12": 336.0,
      "hitCount": null,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800212"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108002-r",
      "name": "星决技 · 万灵的誓约",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "108002-星决技-10800213",
      "multipliersLv12": 315.0,
      "hitCount": 1,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800213"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108002-limit-counter",
      "name": "极限反击 116%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 116.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108002-precise-defense",
      "name": "精准防御 147%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 147.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108002-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108002-dodge-attack",
      "name": "闪击 63%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 63.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800224"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "108002-jump-attack",
      "name": "跃击 84%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800211"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "108002-spirit-wisdom",
      "name": "智慧之灵（e 召唤，10 秒）",
      "category": "summon",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "e 召唤「智慧之灵」",
      "precondition": "e 命中",
      "derivedFrom": "108002-星鸣技-10800212",
      "controlCandidates": [
        "10800212"
      ],
      "controlConfidence": "low",
      "gap": "召唤物（全队暴击率提升等）未建模；e 的 336% 是否即智慧之灵伤害未证"
    },
    {
      "id": "108002-spirit-courage",
      "name": "勇气之灵（r 召唤 40 秒）",
      "category": "summon",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 357.0,
      "hitCount": null,
      "triggerInput": "r 召唤「勇气之灵」",
      "precondition": "r 施放",
      "derivedFrom": "108002-星决技-10800213",
      "controlCandidates": [
        "10800213"
      ],
      "controlConfidence": "low",
      "gap": "40 秒召唤物行为与 4 种伤害（357/59/74/84）未建模"
    },
    {
      "id": "108002-spirit-vitality",
      "name": "活力之灵（x 召唤，12 秒，治疗）",
      "category": "summon",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "x 召唤「活力之灵」",
      "precondition": "x 施放",
      "derivedFrom": "108002-星携技-10800222",
      "controlCandidates": [
        "10800222"
      ],
      "controlConfidence": "low",
      "gap": "召唤物回血未建模（无伤害）"
    }
  ],
  "108003": [
    {
      "id": "108003-normal",
      "name": "普攻 · 破空箭（3段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "108003-normal",
      "multipliersLv12": 357.0,
      "hitCount": 9,
      "triggerInput": "a1..a3（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800301",
        "10800302",
        "10800303"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；3 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "108003-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled_approx",
      "comboId": "108003-heavy",
      "multipliersLv12": 294.0,
      "hitCount": 1,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z3",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800310"
      ],
      "controlConfidence": "high",
      "gap": "3 段 z 共用同一 control 10800310（86f/25/25）：3 段时长相同、命中数/hitParts 沿用最大段；闪电球 6×16.8 / 12×16.8 与 追猎 未建模"
    },
    {
      "id": "108003-e",
      "name": "星鸣技 · 迅风箭",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "108003-星鸣技-10800312",
      "multipliersLv12": 441.0,
      "hitCount": 11,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800312"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108003-r",
      "name": "星决技 · 雷电强袭",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "108003-星决技-10800313",
      "multipliersLv12": 714.0,
      "hitCount": 4,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800313"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108003-x",
      "name": "星携技 · 唤雷箭",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "108003-星携技-10800322",
      "multipliersLv12": 115.5,
      "hitCount": 11,
      "triggerInput": "x（离场自动插入 exitX 自动 x）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800322"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108003-limit-counter",
      "name": "极限反击 158%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 158.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108003-precise-defense",
      "name": "精准防御 275%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 275.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108003-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108003-dodge-attack",
      "name": "闪击 50%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 50.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800324"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "108003-jump-attack",
      "name": "跃击 84%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800311"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "108003-lightning-ball",
      "name": "闪电球（二段 6×16.8% / 三段 12×16.8%）",
      "category": "summon",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 16.8,
      "hitCount": null,
      "triggerInput": "重击蓄力二段 / 三段命中 → 生成闪电球（2 秒内放电）",
      "precondition": "重击蓄力 ≥2 段命中",
      "derivedFrom": "108003-heavy",
      "controlCandidates": [
        "10800310"
      ],
      "controlConfidence": "medium",
      "gap": "重击蓄力二段/三段命中时额外 6×16.8% / 12×16.8% 雷伤（按基础重击 294% 逐级缩放近似，分别 hitCount 6/12）；2 秒放电时间线未建模（直接计入当次 z）。"
    },
    {
      "id": "108003-xudian-extra-arrows",
      "name": "「蓄电」满蓄额外 2 箭 + 追猎",
      "category": "buff_triggered_damage",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "拥有「蓄电」时重击第三段蓄满命中",
      "precondition": "「蓄电」24 秒（e / r 后获得）",
      "derivedFrom": "108003-heavy",
      "controlCandidates": [
        "10800310"
      ],
      "controlConfidence": "medium",
      "gap": "蓄电状态下 z3 额外 2 箭各生成闪电球，按 2×12×16.8%=403.2%（24 hit，按基础重击 294% 逐级缩放近似）额外计入当次 z3；箭矢本身伤害与「追猎」增伤（雷伤 +6%×3，24s）未建模。"
    }
  ],
  "108005": [
    {
      "id": "108005-normal",
      "name": "普攻 · 坚盾乱打（3段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "108005-normal",
      "multipliersLv12": 308.7,
      "hitCount": 13,
      "triggerInput": "a1..a3（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800501",
        "10800502",
        "10800503"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；3 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "108005-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled_approx",
      "comboId": "108005-heavy",
      "multipliersLv12": 197.4,
      "hitCount": 8,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800510"
      ],
      "controlConfidence": "high",
      "gap": "text 的「重击」实为「长按进入防御姿态（减伤95%）→ >3s 或受击1次后松手反击 197%」；roster z 直接取反击 control（10800510 P2 385f/16hit），防御姿态/触发条件未建模"
    },
    {
      "id": "108005-e",
      "name": "星鸣技 · 掩身冲锋",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "108005-星鸣技-10800512",
      "multipliersLv12": 682.5,
      "hitCount": 13,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800512"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108005-r",
      "name": "星决技 · 弯角的意志",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "108005-星决技-10800513",
      "multipliersLv12": 1155.0,
      "hitCount": 7,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800513"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108005-x",
      "name": "星携技 · 不屈者",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "108005-星携技-10800522",
      "multipliersLv12": 315.0,
      "hitCount": 3,
      "triggerInput": "x（离场自动插入 exitX 自动 x）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800522"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "108005-limit-counter",
      "name": "极限反击 181%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 181.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108005-precise-defense",
      "name": "精准防御 315%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 315.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108005-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "108005-dodge-attack",
      "name": "闪击 38%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 38.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800524"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "108005-jump-attack",
      "name": "跃击 84%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10800511"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "108005-guard-stance",
      "name": "重击·防御姿态（长按；减伤 95%）",
      "category": "guard_stance",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "长按 z 进入防御姿态；长按 >3 秒或受击 1 次后松手 → 反击",
      "precondition": "长按重击",
      "derivedFrom": "108005-heavy",
      "controlCandidates": [
        "10800510"
      ],
      "controlConfidence": "medium",
      "gap": "模型把 z 直接当反击 197.4%；防御姿态、长按 3s 或受击 1 次 的触发条件、减伤/韧性未建模"
    }
  ],
  "109001": [
    {
      "id": "109001-normal",
      "name": "普攻 · 哈库茵剑舞（5段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "109001-normal",
      "multipliersLv12": 1188.6,
      "hitCount": 32,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900101",
        "10900102",
        "10900103",
        "10900104",
        "10900105"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；5 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "109001-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "109001-heavy",
      "multipliersLv12": 396.9,
      "hitCount": 3,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900110"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "109001-e",
      "name": "星鸣技 · 涌雷动之跃",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "109001-星鸣技-10900112",
      "multipliersLv12": 302.4,
      "hitCount": 4,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900112"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "109001-r",
      "name": "星决技 · 绽华章之舞",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "109001-星决技-10900113",
      "multipliersLv12": 1436.4,
      "hitCount": 12,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900113"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "109001-x",
      "name": "星携技 · 凝飓风之旋",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "109001-星携技-10900121",
      "multipliersLv12": 378.0,
      "hitCount": 4,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900121"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "109001-limit-counter",
      "name": "极限反击 145%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 145.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "109001-perfect-parry",
      "name": "完美招架 147%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 147.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "109001-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "109001-dodge-attack",
      "name": "闪击 84%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900124"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "109001-jump-attack",
      "name": "跃击 143%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 143.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900111"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "109001-chase",
      "name": "派生追击 265%",
      "category": "derived_chase",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 265.0,
      "hitCount": null,
      "triggerInput": "e 施放中（f40 起 37f 窗口）再次按攻击键；x 后（f108 起 37f）按攻击键",
      "precondition": "e 中 / x 后窗口内",
      "derivedFrom": "109001-星鸣技-10900112 / 109001-星携技-10900121",
      "controlCandidates": [
        "10900143"
      ],
      "controlConfidence": "high",
      "gap": "x 后 a 使用 10900143（230/24/55，6 命中）；265% 文本对普攻 1188.6% 逐级等比缩放（近似）；追击后裸 a 强制到 a4；e 施放中按攻击的追击未建模（避免把普通 e→a 序列重解释）。"
    },
    {
      "id": "109001-chase-to-a4",
      "name": "追击后派生普攻第四段",
      "category": "followup",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "追击后按攻击键",
      "precondition": "追击命中后",
      "derivedFrom": "109001-chase",
      "controlCandidates": [
        "10900104"
      ],
      "controlConfidence": "low",
      "gap": "x→a 追击后裸 a 强制到 a4 已实现（nextNormalStage: 4）；e 施放中按攻击触发追击的来源未建模（避免把普通 e→a 重解释）。"
    }
  ],
  "109002": [
    {
      "id": "109002-normal",
      "name": "普攻 · 流水贯石（6段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "109002-normal",
      "multipliersLv12": 926.1,
      "hitCount": 23,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900201",
        "10900202#P0",
        "10900202#P1",
        "10900203",
        "10900204",
        "10900205"
      ],
      "controlConfidence": "high",
      "gap": "六段实际倍率：10900202 的 P0（2 击：24%×2，Lv11）与 P1（3 击：28%×3，Lv11）由 EventBridge 连续攻击串联成第 2、3 段；逐段倍率已录入 rotationActionData，非均分近似"
    },
    {
      "id": "109002-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "109002-heavy",
      "multipliersLv12": 210.0,
      "hitCount": 10,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900210"
      ],
      "controlConfidence": "high",
      "gap": "勇毅/第二型见 109002-heavy-second 形态；x / 重击第二型后的裸 a 按 nextNormalStage 5 进入第五段（10900204）"
    },
    {
      "id": "109002-e",
      "name": "星鸣技 · 旋光",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "109002-星鸣技-10900212",
      "multipliersLv12": 966.0,
      "hitCount": 11,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900212"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "109002-r",
      "name": "星决技 · 恒世之枪",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "109002-星决技-10900213",
      "multipliersLv12": 3234.0,
      "hitCount": 11,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900213"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "109002-x",
      "name": "星携技 · 踏波",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "109002-星携技-10900221",
      "multipliersLv12": 546.0,
      "hitCount": 6,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900221"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "109002-limit-counter",
      "name": "极限反击 183%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 183.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "109002-precise-defense",
      "name": "精准防御 231%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 231.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "109002-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "109002-dodge-attack",
      "name": "闪击 107.1%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 107.1,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900224"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "109002-jump-attack",
      "name": "跃击 126%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "10900211"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "109002-heavy-second",
      "name": "重击·第二型（投枪）735%",
      "category": "heavy_type2",
      "status": "modeled",
      "comboId": "109002-heavy-second",
      "multipliersLv12": 735.0,
      "hitCount": 6,
      "triggerInput": "拥有「勇毅」时满蓄力 z → 重击第二型（投枪）",
      "precondition": "「勇毅」8 秒（a6 / e / r 后获得，投枪后移除）",
      "derivedFrom": "109002-normal / 109002-星鸣技-10900212 / 109002-星决技-10900213",
      "controlCandidates": [
        "10900210",
        "10900241"
      ],
      "controlConfidence": "low",
      "gap": "自动派生：e/r 后 8s 勇毅内满蓄 z 使用 10900241 P1；投枪后裸 a 接 a5。"
    }
  ],
  "111001": [
    {
      "id": "111001-normal",
      "name": "普攻 · 疾风投羽（4段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "111001-normal",
      "multipliersLv12": 552.3,
      "hitCount": 18,
      "triggerInput": "a1..a4（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11100101",
        "11100102",
        "11100103",
        "11100104"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；4 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "111001-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "111001-heavy",
      "multipliersLv12": 210.0,
      "hitCount": 6,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11100110"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "111001-e",
      "name": "星鸣技 · 斩彻裂空",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "111001-星鸣技-11100112",
      "multipliersLv12": 472.5,
      "hitCount": 6,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11100112"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "111001-r",
      "name": "星决技 · 风暴再临",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "111001-星决技-11100113",
      "multipliersLv12": 2331.0,
      "hitCount": 8,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11100113"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "111001-x",
      "name": "星携技 · 追猎之翼",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "111001-星携技-11100121",
      "multipliersLv12": 388.5,
      "hitCount": 7,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11100121"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "111001-limit-counter",
      "name": "极限反击 229%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 229.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "111001-perfect-parry",
      "name": "完美招架 193%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 193.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "111001-star-joint",
      "name": "星结合击 1890%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 1890.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "111001-dodge-attack",
      "name": "闪击 107%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 107.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11100124"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "111001-jump-attack",
      "name": "跃击 126%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11100111"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "111001-chase-1",
      "name": "追击·第一段（e/x 后）",
      "category": "derived_chase",
      "status": "modeled_approx",
      "comboId": "111001-chase-1",
      "multipliersLv12": 221.0,
      "hitCount": 12,
      "triggerInput": "e 后 2 秒内 / x 后按攻击键",
      "precondition": "追击窗口",
      "derivedFrom": "111001-星鸣技 / 111001-星携技",
      "controlCandidates": [
        "11100105"
      ],
      "controlConfidence": "high",
      "gap": "e/x 后 a 使用 11100105#P0（171/36/69，12 命中）；221% 对基础重击逐级等比缩放（近似）；普攻/重击目押与完美招架来源未建模。"
    },
    {
      "id": "111001-chase-2",
      "name": "追击·第二段（连续追击）",
      "category": "derived_chase",
      "status": "modeled_approx",
      "comboId": "111001-chase-2",
      "multipliersLv12": 315.0,
      "hitCount": 22,
      "triggerInput": "第一段追击后继续按攻击键",
      "precondition": "连续追击",
      "derivedFrom": "111001-chase-1",
      "controlCandidates": [
        "11100105"
      ],
      "controlConfidence": "high",
      "gap": "使用 11100105#P1（200/96/144，22 命中）；315% 对基础重击逐级等比缩放（近似）。"
    },
    {
      "id": "111001-chase-3",
      "name": "追击·第三段（连续追击）",
      "category": "derived_chase",
      "status": "modeled_approx",
      "comboId": "111001-chase-3",
      "multipliersLv12": 378.0,
      "hitCount": 14,
      "triggerInput": "第二段追击后继续按攻击键",
      "precondition": "连续追击",
      "derivedFrom": "111001-chase-2",
      "controlCandidates": [
        "11100105"
      ],
      "controlConfidence": "high",
      "gap": "使用 11100105#P2（137/46/63，14 命中）；378% 对基础重击逐级等比缩放（近似）；仅第三段 switchSafe。"
    }
  ],
  "112001": [
    {
      "id": "112001-normal",
      "name": "普攻 · 女仆的清扫（5段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "112001-normal",
      "multipliersLv12": 800.1,
      "hitCount": 17,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200101",
        "11200102",
        "11200103",
        "11200104",
        "11200105"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；5 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "112001-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "112001-heavy",
      "multipliersLv12": 128.1,
      "hitCount": 5,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200110"
      ],
      "controlConfidence": "high",
      "gap": "文本「正常施放时无法蓄力」，基础重击已建模；普攻第 2/3 段派生第二型、第 4/5 段派生第三型（a2..a5 时施放重击=派生特殊重击），e/x/极限反击后长按→第二型、r/完美招架后→第三型；均见 variants（未建模）；极限反击后按攻击键可派生普攻第二段 未建模"
    },
    {
      "id": "112001-e",
      "name": "星鸣技 · 女仆的问候礼",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "112001-星鸣技-11200112",
      "multipliersLv12": 651.0,
      "hitCount": 6,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200112"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "112001-r",
      "name": "星决技 · 女仆的逐客令",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "112001-星决技-11200113",
      "multipliersLv12": 2226.0,
      "hitCount": 8,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200113"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "112001-x",
      "name": "星携技 · 女仆的心得",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "112001-星携技-11200121",
      "multipliersLv12": 541.8,
      "hitCount": 10,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200121"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "112001-limit-counter",
      "name": "极限反击 134%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 134.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "112001-perfect-parry",
      "name": "完美招架 428%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 428.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "112001-star-joint",
      "name": "星结合击 1890%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 1890.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "112001-dodge-attack",
      "name": "闪击 113%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 113.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200124"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "112001-jump-attack",
      "name": "跃击 143%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 143.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200111"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "112001-heavy-type2",
      "name": "重击·第二型（满蓄 410% / 提前释放 101%）",
      "category": "heavy_type2",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 410.0,
      "hitCount": null,
      "triggerInput": "a2 / a3 后 z；e 后 z；x 后长按 z；极限反击后长按 z；a2..a5 时重击 = 派生特殊重击",
      "precondition": "a2 / a3 / e / x / 极限反击 后窗口",
      "derivedFrom": "112001-normal / 112001-星鸣技-11200112 / 112001-星携技-11200121",
      "controlCandidates": [
        "11200110",
        "11200141"
      ],
      "controlConfidence": "high",
      "gap": "自动派生：a2/a3/e/x 后 z 使用 11200141 P1（265/58/76，10 命中）；410% 文本对基础重击 128.1% 逐级等比缩放（近似）；提前释放 101% 未建模。"
    },
    {
      "id": "112001-heavy-type3",
      "name": "重击·第三型（满蓄 609% / 提前释放 126%）",
      "category": "heavy_type3",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 609.0,
      "hitCount": null,
      "triggerInput": "a4 / a5 后 z；r 后 z；完美招架后 z",
      "precondition": "a4 / a5 / r / 完美招架 后窗口",
      "derivedFrom": "112001-normal / 112001-星决技-11200113 / 112001-完美招架",
      "controlCandidates": [
        "11200110",
        "11200141"
      ],
      "controlConfidence": "high",
      "gap": "自动派生：a4/a5/r 后 z 使用 11200141 P3（258/47/74，8 命中）；609% 文本对基础重击 128.1% 逐级等比缩放（近似）；提前释放 126% 未建模。"
    }
  ],
  "112002": [
    {
      "id": "112002-normal",
      "name": "普攻 · 慈爱的惩戒（3段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "112002-normal",
      "multipliersLv12": 291.9,
      "hitCount": 12,
      "triggerInput": "a1..a3（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200201",
        "11200202",
        "11200203"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；3 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "112002-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "112002-heavy",
      "multipliersLv12": 138.6,
      "hitCount": 3,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200210"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "112002-e",
      "name": "星鸣技 · 不许捣乱哦",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "112002-星鸣技-11200212",
      "multipliersLv12": 285.6,
      "hitCount": 5,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200212"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "112002-r",
      "name": "星决技 · 治疗时间到",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "112002-星决技-11200213",
      "multipliersLv12": 588.0,
      "hitCount": 8,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200213"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "112002-limit-counter",
      "name": "极限反击 95%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 95.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "112002-precise-defense",
      "name": "精准防御 134%",
      "category": "defense",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 134.0,
      "hitCount": null,
      "triggerInput": "精准防御反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "112002-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "112002-dodge-attack",
      "name": "闪击 38%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 38.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200224"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "112002-jump-attack",
      "name": "跃击 84%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "11200211"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "112002-heavy-type2",
      "name": "重击·第二型 470%",
      "category": "heavy_type2",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 470.0,
      "hitCount": null,
      "triggerInput": "a3 后长按攻击键并保持（z → 派生重击第二型）；精准防御后长按攻击键",
      "precondition": "a3 后 / 精准防御后",
      "derivedFrom": "112002-normal-a3 / 112002-精准防御",
      "controlCandidates": [
        "11200210",
        "11200249"
      ],
      "controlConfidence": "medium",
      "gap": "自动派生：a3 后 z 使用 11200249 P0（269/6/34，6 命中）；470% 文本对基础重击 138.6% 逐级等比缩放（近似）；治疗 0.3% HP、精准防御来源未建模。"
    }
  ],
  "199001": [
    {
      "id": "199001-normal",
      "name": "普攻 · 跃动之星（5段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "199001-normal",
      "multipliersLv12": 424.2,
      "hitCount": 20,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900101",
        "19900102",
        "19900103",
        "19900104",
        "19900105"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；5 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "199001-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "199001-heavy",
      "multipliersLv12": 84.0,
      "hitCount": 3,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900110"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199001-e",
      "name": "星鸣技 · 明耀之光",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "199001-星鸣技-19900112",
      "multipliersLv12": 283.5,
      "hitCount": 9,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900112"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199001-r",
      "name": "星决技 · 终将归于星海",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "199001-星决技-19900113",
      "multipliersLv12": 819.0,
      "hitCount": 6,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900113"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199001-limit-counter",
      "name": "极限反击 126%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199001-perfect-parry",
      "name": "完美招架 168%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 168.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199001-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199001-dodge-attack",
      "name": "闪击 32%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 32.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900124"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "199001-jump-attack",
      "name": "跃击 95%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 95.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900111"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "199001-heavy-derived",
      "name": "派生重击 265%",
      "category": "derived_heavy",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 265.0,
      "hitCount": null,
      "triggerInput": "a4 / a5 后长按攻击键（z → 派生重击）",
      "precondition": "普攻第四/五段后",
      "derivedFrom": "199001-normal",
      "controlCandidates": [
        "19900110"
      ],
      "controlConfidence": "medium",
      "gap": "自动派生：a4/a5 后 z 使用 19900141 P1（220/73/90，18 命中）；265% 文本对基础重击 84% 逐级等比缩放（近似）；突刺 32% 与辉映未建模。"
    },
    {
      "id": "199001-thrust",
      "name": "突刺 32%",
      "category": "derived_thrust",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 32.0,
      "hitCount": null,
      "triggerInput": "派生重击命中后按攻击键；或 e 命中后按攻击键",
      "precondition": "派生重击 / e 命中后的窗口",
      "derivedFrom": "199001-heavy-derived / 199001-星鸣技",
      "controlCandidates": [
        "19900121"
      ],
      "controlConfidence": "low",
      "gap": "派生重击后 a 使用 19900121（78/11/24，2 命中）；32% 文本对基础重击 84% 逐级等比缩放（近似）；e 后按攻击的突刺未建模；突刺后裸 a 强制到 a3。"
    },
    {
      "id": "199001-thrust-to-a3",
      "name": "突刺后 → 普攻第三段",
      "category": "followup",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "突刺后施放普攻",
      "precondition": "突刺命中后",
      "derivedFrom": "199001-thrust",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "连段跳转，非新增伤害"
    }
  ],
  "199002": [
    {
      "id": "199002-normal",
      "name": "普攻 · 跃动之星（5段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "199002-normal",
      "multipliersLv12": 424.2,
      "hitCount": 20,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900201",
        "19900202",
        "19900203",
        "19900204",
        "19900205"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；5 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "199002-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "199002-heavy",
      "multipliersLv12": 84.0,
      "hitCount": 3,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900210"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199002-e",
      "name": "星鸣技 · 明耀之光",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "199002-星鸣技-19900212",
      "multipliersLv12": 283.5,
      "hitCount": 9,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900212"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199002-r",
      "name": "星决技 · 终将归于星海",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "199002-星决技-19900213",
      "multipliersLv12": 819.0,
      "hitCount": 6,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900213"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199002-limit-counter",
      "name": "极限反击 126%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199002-perfect-parry",
      "name": "完美招架 168%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 168.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199002-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199002-dodge-attack",
      "name": "闪击 32%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 32.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900224"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "199002-jump-attack",
      "name": "跃击 95%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 95.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900211"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "199002-heavy-derived",
      "name": "派生重击 265%",
      "category": "derived_heavy",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 265.0,
      "hitCount": null,
      "triggerInput": "a4 / a5 后长按攻击键（z → 派生重击）",
      "precondition": "普攻第四/五段后",
      "derivedFrom": "199002-normal",
      "controlCandidates": [
        "19900210"
      ],
      "controlConfidence": "medium",
      "gap": "自动派生：a4/a5 后 z 使用 19900241 P1（213/72/90，18 命中）；265% 文本对基础重击 84% 逐级等比缩放（近似）；突刺 32% 与辉映未建模。"
    },
    {
      "id": "199002-thrust",
      "name": "突刺 32%",
      "category": "derived_thrust",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 32.0,
      "hitCount": null,
      "triggerInput": "派生重击命中后按攻击键；或 e 命中后按攻击键",
      "precondition": "派生重击 / e 命中后的窗口",
      "derivedFrom": "199002-heavy-derived / 199002-星鸣技",
      "controlCandidates": [
        "19900221"
      ],
      "controlConfidence": "low",
      "gap": "派生重击后 a 使用 19900221（78/11/24，2 命中）；32% 文本对基础重击 84% 逐级等比缩放（近似）；e 后按攻击的突刺未建模；突刺后裸 a 强制到 a3。"
    },
    {
      "id": "199002-thrust-to-a3",
      "name": "突刺后 → 普攻第三段",
      "category": "followup",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "突刺后施放普攻",
      "precondition": "突刺命中后",
      "derivedFrom": "199002-thrust",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "连段跳转，非新增伤害"
    }
  ],
  "199003": [
    {
      "id": "199003-normal",
      "name": "普攻 · 咻咻嘿咻（5段）",
      "category": "normal",
      "status": "modeled",
      "comboId": "199003-normal",
      "multipliersLv12": 705.6,
      "hitCount": 18,
      "triggerInput": "a1..a5（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900301",
        "19900302",
        "19900303",
        "19900304",
        "19900305"
      ],
      "controlConfidence": "high",
      "gap": "逐段倍率/hitCount 由 hitParts 重切（与合并 combo 数学一致）；无逐段独立命中帧/时长（共用 normal 控制链）"
    },
    {
      "id": "199003-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled_approx",
      "comboId": "199003-heavy",
      "multipliersLv12": 157.5,
      "hitCount": 4,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z3",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900341",
        "19900342",
        "19900343"
      ],
      "controlConfidence": "high",
      "gap": "z1/z2/z3 由文本 158/252/410 缩放（157.5/251.2/408.7）；hitCount/hitParts 沿用 base 199003-heavy（157.5%，4 hit）；e/r 后 a→z3（derivedZ）见 199003-derived-z；缩放后 z 段=157.5/251.2/408.7 vs 文本 158/252/410（heavyStageCombos 取最接近 base 的文本段作参照，产生偏差）"
    },
    {
      "id": "199003-e",
      "name": "星鸣技 · 轰隆隆锤",
      "category": "skill_e",
      "status": "modeled",
      "comboId": "199003-星鸣技-19900312",
      "multipliersLv12": 441.0,
      "hitCount": 5,
      "triggerInput": "e",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900312"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199003-r",
      "name": "星决技 · 呼拉拉猛锤",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "199003-星决技-19900313",
      "multipliersLv12": 1470.0,
      "hitCount": 8,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900313"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199003-x",
      "name": "星携技 · 嘭咚锤",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "199003-星携技-19900321",
      "multipliersLv12": 241.5,
      "hitCount": 5,
      "triggerInput": "x（入场自动插入 entryX）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900321"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199003-limit-counter",
      "name": "极限反击 126%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199003-perfect-parry",
      "name": "完美招架 149%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 149.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199003-star-joint",
      "name": "星结合击 1260%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 1260.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199003-dodge-attack",
      "name": "闪击 84%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900324"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "199003-jump-attack",
      "name": "跃击 116%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 116.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900311"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "199003-derived-z",
      "name": "星鸣/星决后按普攻 → 直接第三段蓄力重击（derivedZ）",
      "category": "derived_heavy",
      "status": "modeled",
      "comboId": "199003-heavy",
      "multipliersLv12": 408.7,
      "hitCount": 4,
      "triggerInput": "e 或 r 后按 a（普攻条目被机制转化为最大蓄力重击）",
      "precondition": "e 后 125f 窗口 / r 后 217f 窗口（allowAttack）",
      "derivedFrom": "199003-星鸣技-19900312 / 199003-星决技-19900313",
      "controlCandidates": [
        "19900343"
      ],
      "controlConfidence": "high",
      "gap": "模型把「e/r 后任意 a」一律转 z3（不要求攻击键而非派生普攻）；e 后宽度 119f / r 后 112f 窗口未校验（roster 只登记 z 的 cancels 125/217）"
    }
  ],
  "199008": [
    {
      "id": "199008-normal",
      "name": "普攻 · 星喵舞步（4段）",
      "category": "normal",
      "status": "modeled_approx",
      "comboId": "199008-normal",
      "multipliersLv12": 390.6,
      "hitCount": 25,
      "triggerInput": "a1..a4（连按普攻）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900801",
        "19900802",
        "19900803",
        "19900804"
      ],
      "controlConfidence": "high",
      "gap": "无逐段 combo；4 段等分（近似），逐段实测倍率/命中数为未知；hitCount/hitParts 置空"
    },
    {
      "id": "199008-heavy",
      "name": "重击 · 基础",
      "category": "heavy",
      "status": "modeled",
      "comboId": "199008-heavy",
      "multipliersLv12": 63.0,
      "hitCount": 5,
      "triggerInput": "z（不带数字=最大蓄力段）/ z1..z1",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900810"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199008-e",
      "name": "星鸣技第二段 · 闪亮旋风（唯一星鸣技 combo）",
      "category": "skill_e",
      "status": "modeled_approx",
      "comboId": "199008-星鸣技-19900812",
      "multipliersLv12": 514.5,
      "hitCount": 7,
      "triggerInput": "e（文本：需「喵喵连击」期间施放 e 后 10 秒内再施放第二段）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900812"
      ],
      "controlConfidence": "high",
      "gap": "文本第一段仅 buff（全队攻击力 +5% 24s、光印记，无伤害），第二段 515%；dataset 仅此 1 条 星鸣技 combo (514.5%)，prepareDamageCombos 把 e 无条件映射到它 → 第二段触发条件与第一段 0 伤未建模"
    },
    {
      "id": "199008-r",
      "name": "星决技 · 肉垫冲击",
      "category": "skill_r",
      "status": "modeled",
      "comboId": "199008-星决技-19900813",
      "multipliersLv12": 588.0,
      "hitCount": 7,
      "triggerInput": "r",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900813"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199008-x",
      "name": "星携技 · 元气鼓舞",
      "category": "skill_x",
      "status": "modeled",
      "comboId": "199008-星携技-19900822",
      "multipliersLv12": 105.0,
      "hitCount": 10,
      "triggerInput": "x（离场自动插入 exitX 自动 x）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900822"
      ],
      "controlConfidence": "high",
      "gap": null
    },
    {
      "id": "199008-limit-counter",
      "name": "极限反击 151%",
      "category": "counter",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 151.0,
      "hitCount": null,
      "triggerInput": "受击/时机触发的极限反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199008-perfect-parry",
      "name": "完美招架 189%",
      "category": "parry",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 189.0,
      "hitCount": null,
      "triggerInput": "完美招架反击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199008-star-joint",
      "name": "星结合击 84%",
      "category": "joint",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "星结合击",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表；control 映射 unknown"
    },
    {
      "id": "199008-dodge-attack",
      "name": "闪击 84%",
      "category": "dodge_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 84.0,
      "hitCount": null,
      "triggerInput": "闪避后攻击（闪击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900824"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "199008-jump-attack",
      "name": "跃击 126%",
      "category": "jump_attack",
      "status": "manual_only",
      "comboId": null,
      "multipliersLv12": 126.0,
      "hitCount": null,
      "triggerInput": "空中/跳跃攻击（跃击）",
      "precondition": null,
      "derivedFrom": null,
      "controlCandidates": [
        "19900811"
      ],
      "controlConfidence": "medium",
      "gap": "情境/受击/闪避/跳跃触发，循环表达式（a/z/e/r/x/s）无对应输入；文本倍率未收录进 dataset combo 表"
    },
    {
      "id": "199008-e-first",
      "name": "星鸣技第一段（仅增益，无伤害）",
      "category": "skill_buff",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": null,
      "hitCount": null,
      "triggerInput": "e 施放（无喵喵连击时）",
      "precondition": "—",
      "derivedFrom": "199008-星鸣技-19900812",
      "controlCandidates": [
        "19900812"
      ],
      "controlConfidence": "low",
      "gap": "第一段 buff 与「喵喵连击」状态未建模；模型直接把 e 当第二段 514.5% 伤害"
    },
    {
      "id": "199008-r-array",
      "name": "r 法阵（每秒 20%，10 秒）",
      "category": "summon",
      "status": "modeled_approx",
      "comboId": null,
      "multipliersLv12": 20.0,
      "hitCount": null,
      "triggerInput": "r 后生成法阵，持续 10 秒，每秒 1 次",
      "precondition": "r 施放",
      "derivedFrom": "199008-星决技-19900813",
      "controlCandidates": [
        "19900813"
      ],
      "controlConfidence": "low",
      "gap": "r 后的 10 秒法阵（每秒 20% 光伤）按总计 200% 计入当次 r（按星决技 588% 逐级缩放近似、10 hit）；逐秒时间线、法阵内主控超限强度 +6% 10 秒未建模。"
    },
    {
      "id": "199008-miaomiao-true",
      "name": "「喵喵连击」期间命中附带 2% 真实伤害",
      "category": "buff_triggered_damage",
      "status": "not_modeled",
      "comboId": null,
      "multipliersLv12": 2.0,
      "hitCount": null,
      "triggerInput": "「喵喵连击」期间每次命中",
      "precondition": "「喵喵连击」10 秒（z / r / x / 完美招架 获得）",
      "derivedFrom": "199008-heavy / 199008-星决技 / 199008-星携技",
      "controlCandidates": [],
      "controlConfidence": "unknown",
      "gap": "喵喵连击状态与每次命中的 2% 真伤未建模；它也是 e 第二段的解锁条件"
    }
  ]
}
