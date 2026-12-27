/**
 * Per-character exclusive resource classification (types A/B/C/D), recorded
 * from the 24-character rotation audit. This is descriptive data: the runtime
 * state machine only implements the subset documented in
 * `docs/reference/limitations.md`.
 */

export const PURSUIT_DEBUFF_NAME = '趁胜追击'
export const PURSUIT_DEBUFF_DESCRIPTION =
  '敌方减益（全队共用）：每消耗 1 枚印记赋予 1 层，使敌方架势被破坏期间受到的非超限伤害提高 10%，至多 6 层，持续至敌方架势槽恢复为止。'

export interface RotationResourceClass {
  name: string
  /** A integer gauge/counter, B accumulating gauge, C state/form gate, D other. */
  type: 'A' | 'B' | 'C' | 'D'
  kind: string
  cap: number | null
  threshold: number | null
  durationSeconds: number | null
  /** Human-readable rule text; the shared 趁胜追击 enemy debuff uses one canonical description. */
  description?: string
}

export const ROTATION_RESOURCE_CLASSES: Record<string, RotationResourceClass[]> = {
  "101003": [
    {
      "name": "焰火",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 10
    },
    {
      "name": "灼灼",
      "type": "D",
      "kind": "stack_buff",
      "cap": 2,
      "threshold": 2,
      "durationSeconds": 24
    }
  ],
  "101007": [
    {
      "name": "派生重击 → 强化星鸣技",
      "type": "C",
      "kind": "derived_form_state",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "连珠拳（被动层数）",
      "type": "D",
      "kind": "stack_buff",
      "cap": 3,
      "threshold": 3,
      "durationSeconds": 24
    }
  ],
  "101008": [
    {
      "name": "阴阳聚气",
      "type": "C",
      "kind": "form_enabler",
      "cap": null,
      "threshold": null,
      "durationSeconds": 15
    },
    {
      "name": "侠气纵横（层数）",
      "type": "D",
      "kind": "stack_buff",
      "cap": 3,
      "threshold": 3,
      "durationSeconds": 15
    }
  ],
  "101010": [
    {
      "name": "缘结值",
      "type": "B",
      "kind": "accumulating_gauge",
      "cap": 100,
      "threshold": 100,
      "durationSeconds": null
    },
    {
      "name": "与君结缘",
      "type": "C",
      "kind": "form_state",
      "cap": null,
      "threshold": null,
      "durationSeconds": 10
    },
    {
      "name": "玉未央（天赋层数）",
      "type": "D",
      "kind": "stack_buff",
      "cap": 4,
      "threshold": 4,
      "durationSeconds": 8
    }
  ],
  "101014": [
    {
      "name": "木棺（初始/第二/第三型）",
      "type": "D",
      "kind": "summon_level_state",
      "cap": 3,
      "threshold": null,
      "durationSeconds": 18
    },
    {
      "name": "鼓起勇气（天赋层数）",
      "type": "D",
      "kind": "team_stack_buff",
      "cap": 3,
      "threshold": 3,
      "durationSeconds": 24
    }
  ],
  "102001": [
    {
      "name": "意志",
      "type": "C",
      "kind": "trigger_state",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "守护",
      "type": "D",
      "kind": "team_damage_reduction",
      "cap": null,
      "threshold": null,
      "durationSeconds": 6
    }
  ],
  "103002": [
    {
      "name": "弹药",
      "type": "A",
      "kind": "integer_counter",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "红温",
      "type": "A",
      "kind": "capped_stack_buff",
      "cap": 6,
      "threshold": null,
      "durationSeconds": 22
    },
    {
      "name": "强化普攻连段",
      "type": "C",
      "kind": "gated_form",
      "cap": null,
      "threshold": null,
      "durationSeconds": 4
    },
    {
      "name": "无限弹药",
      "type": "C",
      "kind": "timed_state",
      "cap": null,
      "threshold": null,
      "durationSeconds": 10
    }
  ],
  "104001": [
    {
      "name": "业火",
      "type": "A",
      "kind": "integer_gauge",
      "cap": 6,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "鬼手协同",
      "type": "C",
      "kind": "resource_spend_proc",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    }
  ],
  "107001": [
    {
      "name": "风语",
      "type": "B",
      "kind": "accumulating_stack",
      "cap": 10,
      "threshold": 10,
      "durationSeconds": null
    },
    {
      "name": "风息",
      "type": "C",
      "kind": "timed_state",
      "cap": null,
      "threshold": null,
      "durationSeconds": 15
    },
    {
      "name": "绽放",
      "type": "B",
      "kind": "stack_trigger",
      "cap": 4,
      "threshold": 4,
      "durationSeconds": null
    },
    {
      "name": "露米",
      "type": "D",
      "kind": "companion_damage",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    }
  ],
  "107002": [
    {
      "name": "灵木之种",
      "type": "D",
      "kind": "pickup_summon",
      "cap": 6,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "蝶生之种",
      "type": "D",
      "kind": "pickup_summon",
      "cap": 6,
      "threshold": null,
      "durationSeconds": 15
    },
    {
      "name": "荆棘",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": 2,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "育树之风（天赋层数）",
      "type": "D",
      "kind": "team_stack_buff",
      "cap": 4,
      "threshold": 4,
      "durationSeconds": 24
    }
  ],
  "107003": [
    {
      "name": "趁胜追击",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": 6,
      "threshold": 6,
      "durationSeconds": null,
      "description": PURSUIT_DEBUFF_DESCRIPTION
    },
    {
      "name": "重击第二型 / 第三型（派生）",
      "type": "D",
      "kind": "derived_form",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    }
  ],
  "108001": [
    {
      "name": "炽腾",
      "type": "C",
      "kind": "form_state",
      "cap": null,
      "threshold": null,
      "durationSeconds": 15
    },
    {
      "name": "最强猎人",
      "type": "D",
      "kind": "timed_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 15
    }
  ],
  "108002": [
    {
      "name": "智慧之灵",
      "type": "D",
      "kind": "summon",
      "cap": 2,
      "threshold": null,
      "durationSeconds": 10
    },
    {
      "name": "勇气之灵",
      "type": "D",
      "kind": "summon",
      "cap": null,
      "threshold": null,
      "durationSeconds": 40
    },
    {
      "name": "活力之灵",
      "type": "D",
      "kind": "summon_heal",
      "cap": null,
      "threshold": null,
      "durationSeconds": 12
    },
    {
      "name": "流水之灵（敌方减益）",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "星鸣技充能 / G4 重击第三段直接施放",
      "type": "D",
      "kind": "cooldown_rule",
      "cap": 2,
      "threshold": null,
      "durationSeconds": null
    }
  ],
  "108003": [
    {
      "name": "蓄电",
      "type": "C",
      "kind": "timed_state",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "追猎（敌方减益）",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": 3,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "闪电球",
      "type": "D",
      "kind": "summon_dot",
      "cap": null,
      "threshold": null,
      "durationSeconds": 2
    },
    {
      "name": "回能 / 攻击 / 超限强度增益",
      "type": "D",
      "kind": "timed_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    }
  ],
  "108005": [
    {
      "name": "护盾（卡塔露）",
      "type": "D",
      "kind": "shield",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "护盾触发：全队星鸣技 CD -1s",
      "type": "D",
      "kind": "cooldown_proc",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "防御姿态（重击反击）",
      "type": "D",
      "kind": "defense_stance",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "星鸣技易伤",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "星携技：护盾时主控攻击力继承",
      "type": "D",
      "kind": "team_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    }
  ],
  "109001": [
    {
      "name": "璀璨",
      "type": "C",
      "kind": "timed_state_gate",
      "cap": null,
      "threshold": null,
      "durationSeconds": 8
    },
    {
      "name": "星鸣技充能 2 次",
      "type": "D",
      "kind": "cooldown_charges",
      "cap": 2,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "星决技刷新 e / x 冷却",
      "type": "D",
      "kind": "cooldown_reset",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "超限/消耗后的增益",
      "type": "D",
      "kind": "triggered_buff",
      "cap": 3,
      "threshold": null,
      "durationSeconds": 15
    }
  ],
  "109002": [
    {
      "name": "勇毅",
      "type": "C",
      "kind": "timed_state_gate",
      "cap": null,
      "threshold": null,
      "durationSeconds": 8
    },
    {
      "name": "重击第二型（满蓄力投枪）",
      "type": "D",
      "kind": "derived_form",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "其他攻击增益",
      "type": "D",
      "kind": "timed_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 16
    }
  ],
  "111001": [
    {
      "name": "追击（风）",
      "type": "C",
      "kind": "timing_action",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "趁胜追击",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": 6,
      "threshold": 6,
      "durationSeconds": null,
      "description": PURSUIT_DEBUFF_DESCRIPTION
    },
    {
      "name": "烙印（敌方减益）",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 15
    },
    {
      "name": "扬翼（暴伤叠层） / G2 护盾",
      "type": "D",
      "kind": "stack_buff",
      "cap": 6,
      "threshold": 6,
      "durationSeconds": 24
    },
    {
      "name": "G6 超限易伤 / G4 易伤",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": 5,
      "threshold": 5,
      "durationSeconds": 20
    }
  ],
  "112001": [
    {
      "name": "趁胜追击",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": 6,
      "threshold": 6,
      "durationSeconds": null,
      "description": PURSUIT_DEBUFF_DESCRIPTION
    },
    {
      "name": "重击第二型 / 第三型（派生）",
      "type": "D",
      "kind": "derived_form",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "怪力 / 韧性",
      "type": "D",
      "kind": "team_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 12
    },
    {
      "name": "星鸣技 CD / 雷伤 / 暴击增益",
      "type": "D",
      "kind": "triggered_buff",
      "cap": 3,
      "threshold": null,
      "durationSeconds": 24
    }
  ],
  "112002": [
    {
      "name": "治疗与回能",
      "type": "D",
      "kind": "heal_energy",
      "cap": null,
      "threshold": null,
      "durationSeconds": 20
    },
    {
      "name": "重击第二型",
      "type": "D",
      "kind": "derived_form",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "全队攻击 / 重击增益与 G6",
      "type": "D",
      "kind": "team_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    }
  ],
  "199001": [
    {
      "name": "辉映（全队防御穿透）",
      "type": "D",
      "kind": "team_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "星临时刻 / 星之鸣响（增伤）",
      "type": "D",
      "kind": "team_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "回能与突刺派生链",
      "type": "D",
      "kind": "energy_and_derived_actions",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "星携技加攻 / 星决技增伤",
      "type": "D",
      "kind": "timed_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    }
  ],
  "199002": [
    {
      "name": "辉映（全队防御穿透）",
      "type": "D",
      "kind": "team_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "星临时刻 / 星之鸣响（增伤）",
      "type": "D",
      "kind": "team_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    },
    {
      "name": "回能与突刺派生链",
      "type": "D",
      "kind": "energy_and_derived_actions",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "星携技加攻 / 星决技增伤",
      "type": "D",
      "kind": "timed_buff",
      "cap": null,
      "threshold": null,
      "durationSeconds": 24
    }
  ],
  "199003": [
    {
      "name": "趁胜追击",
      "type": "D",
      "kind": "enemy_debuff",
      "cap": 6,
      "threshold": 6,
      "durationSeconds": null,
      "description": PURSUIT_DEBUFF_DESCRIPTION
    },
    {
      "name": "派生重击第三段（e / r 后）",
      "type": "D",
      "kind": "derived_form",
      "cap": null,
      "threshold": null,
      "durationSeconds": null
    },
    {
      "name": "攻击 / 破韧 / 冷却增益",
      "type": "D",
      "kind": "triggered_buff",
      "cap": 3,
      "threshold": null,
      "durationSeconds": 24
    }
  ],
  "199008": [
    {
      "name": "喵喵连击",
      "type": "C",
      "kind": "timed_state_gate",
      "cap": null,
      "threshold": null,
      "durationSeconds": 10
    },
    {
      "name": "法阵",
      "type": "D",
      "kind": "field",
      "cap": null,
      "threshold": null,
      "durationSeconds": 10
    },
    {
      "name": "G4 / G6 增益",
      "type": "D",
      "kind": "triggered_buff",
      "cap": 2,
      "threshold": null,
      "durationSeconds": 24
    }
  ]
}
