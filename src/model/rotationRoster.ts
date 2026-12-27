/**
 * Rotation timeline roster for all 24 characters in public/data/dataset.json.
 *
 * Generated from the roster base and damage-start / element-filtered keyframe
 * evidence.  All entries use the same schema; values are model configuration
 * derived from public action and skill data, not in-game frame measurements.
 */

export type RotationRosterActionKind = 'a' | 'z' | 'e' | 'r' | 'x' | 's'

export interface RotationRosterTimeStop {
  start: number
  frames: number
}

export interface RotationRosterActionDef {
  control: string
  duration: number
  lastHit: number
  ready: number
  switchSafe?: boolean
  dodgeCancelFrom?: number
  timeStops?: RotationRosterTimeStop[]
}

/** Auto-selection rule for a derived form, evaluated at the action's start. */
export interface RotationRosterFormCondition {
  /** Timed state id that must be active (see `RotationRosterStateDef`). */
  state?: string
  /** Previous same-slot action token: `a2` | `e` | `x` | `z:<formId>` ... */
  after?: string[]
}

/**
 * An action that changes into a different form while a state is active
 * (e.g. the enhanced heavy under 阴阳聚气).  `form` is exposed on the
 * normalized action and mapped to `comboId` by `prepareDamageCombos`.
 */
export interface RotationRosterFormDef {
  /** Form id, exposed as `RotationNormalizedAction.form`. */
  id: string
  /** Human-readable label used for normalized-action notes. */
  name: string
  /** Action kind this form replaces (the three forms in the current roster are `z`). */
  kind: 'a' | 'z'
  /** Dataset combo id mapped to this form (`null` when no combo exists). */
  comboId: string | null
  /** Per-stage timing; a bare `z` uses the last stage like the base heavy. */
  stages: RotationRosterActionDef[]
  /** Automatic selection rule. */
  when: RotationRosterFormCondition
  /** Timed state consumed when this form is used. */
  consumes?: string
  /** Next bare same-slot `a` plays this normal stage (109002 heavy-second -> 5). */
  nextNormalStage?: number
  /** The form does not reset the normal-attack chain (101008 enhanced heavy). */
  keepsChain?: boolean
  /** Form-specific cancel frames; falls back to the base action's cancels. */
  cancels?: Partial<Record<RotationRosterActionKind, number>>
  /** Provenance note (control ids / hit evidence). */
  evidence?: string
}

/**
 * Timed state used by form triggers.  Durations come from the skill text
 * (seconds x 60), not from control events; anchors are model assumptions.
 */
export interface RotationRosterStateDef {
  id: string
  /** Action tokens that grant or refresh the state: `e` | `r` | `a5` | `z:<formId>`. */
  grants: string[]
  /** Duration in game frames (60 fps). */
  frames: number
  /** Grant anchor inside the granting action: `ready` (default), `lastHit`, `start`. */
  anchor?: 'ready' | 'lastHit' | 'start'
  /** Form ids that consume the state when used. */
  consumedBy?: string[]
}

export interface RotationRosterCharacterData {
  id: string
  name: string
  normal: RotationRosterActionDef[]
  e: RotationRosterActionDef
  r: RotationRosterActionDef
  x: RotationRosterActionDef
  s: RotationRosterActionDef
  z: RotationRosterActionDef[]
  fastZ?: RotationRosterActionDef[]
  derivedZ?: RotationRosterActionDef
  entryX: boolean
  exitX: boolean
  dodgeKeepsCombo: boolean
  xCooldownSeconds: number
  heavyFastAfterKinds: RotationRosterActionKind[]
  heavyFastAfterAStages: number[]
  cancels: Record<string, Partial<Record<RotationRosterActionKind, number>>>
  /** State-transformed actions; when empty/undefined every action keeps its base form. */
  forms?: RotationRosterFormDef[]
  /** Timed states referenced by `forms[].when.state`. */
  states?: RotationRosterStateDef[]
}

export const ROTATION_ROSTER_DATA: Record<string, RotationRosterCharacterData> = {
  101003: {
    id: "101003",
    name: "寒悠悠",
    normal: [
      {
        control: "10100301",
        duration: 159,
        lastHit: 18,
        ready: 18,
      },
      {
        control: "10100302",
        duration: 162,
        lastHit: 55,
        ready: 55,
      },
      {
        control: "10100303",
        duration: 212,
        lastHit: 50,
        ready: 50,
      },
      {
        control: "10100304",
        duration: 196,
        lastHit: 51,
        ready: 51,
      },
      {
        control: "10100305",
        duration: 180,
        lastHit: 85,
        ready: 85,
      },
    ],
    e: {
      control: "10100312",
      duration: 180,
      lastHit: 109,
      ready: 109,
      switchSafe: true,
    },
    r: {
      control: "10100313",
      duration: 290,
      lastHit: 227,
      ready: 241,
      timeStops: [
        {
          start: 0,
          frames: 151,
        },
      ],
    },
    x: {
      control: "10100322",
      duration: 140,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "10100314",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10100310",
        duration: 248,
        lastHit: 65,
        ready: 65,
      },
      // Both charge stages share the single 10100310 control timing; the
      // Lv12 totals 126% (4 hits) / 189% (6 hits) come from the actual
      // multiplier audit, whose hit count matches the client hit events.
      {
        control: "10100310",
        duration: 248,
        lastHit: 65,
        ready: 65,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      r: {
        z: 227,
        e: 228,
        r: 228,
        s: 228,
      },
    },
  },
  101007: {
    id: "101007",
    name: "芃芃",
    normal: [
      {
        control: "10100701",
        duration: 199,
        lastHit: 46,
        ready: 46,
      },
      {
        control: "10100702",
        duration: 137,
        lastHit: 28,
        ready: 52,
      },
      {
        control: "10100703",
        duration: 288,
        lastHit: 15,
        ready: 67,
      },
      {
        control: "10100704",
        duration: 189,
        lastHit: 11,
        ready: 65,
      },
    ],
    e: {
      control: "10100712",
      duration: 430,
      lastHit: 143,
      ready: 204,
      switchSafe: true,
    },
    r: {
      control: "10100713",
      duration: 450,
      lastHit: 262,
      ready: 322,
      timeStops: [
        {
          start: 0,
          frames: 155,
        },
      ],
    },
    x: {
      control: "10100722",
      duration: 129,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "10100714",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10100710",
        duration: 137,
        lastHit: 38,
        ready: 43,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    forms: [
      {
        id: "101007-heavy-derived",
        name: "重击·派生（a4 后）",
        kind: "z",
        comboId: "101007-heavy-derived",
        stages: [
          {
            control: "10100705",
            duration: 346,
            lastHit: 54,
            ready: 86,
          },
        ],
        when: { after: ["a4"] },
        evidence:
          "10100705 P0: a4 allowSkill1 bridge -> derived heavy; 346 frames / 5 hit events; dataset has no combo, so damage is scaled proportionally from 101007-heavy at Lv12 357% (approx)",
      },
    ],
    cancels: {
      a2: {
        z: 28,
        e: 28,
        r: 28,
        s: 28,
      },
      a3: {
        z: 15,
        e: 15,
        r: 15,
        s: 15,
      },
      a4: {
        z: 11,
        e: 11,
        r: 11,
        s: 11,
      },
      e: {
        z: 195,
        r: 143,
        s: 143,
      },
      z: {
        e: 38,
        r: 38,
      },
    },
  },
  101008: {
    id: "101008",
    name: "佩佩",
    normal: [
      {
        control: "10100801",
        duration: 165,
        lastHit: 12,
        ready: 40,
      },
      {
        control: "10100802",
        duration: 150,
        lastHit: 31,
        ready: 75,
      },
      {
        control: "10100803",
        duration: 230,
        lastHit: 27,
        ready: 80,
      },
      {
        control: "10100804",
        duration: 313,
        lastHit: 88,
        ready: 93,
      },
    ],
    e: {
      control: "10100812",
      duration: 350,
      lastHit: 88,
      ready: 100,
      switchSafe: true,
    },
    r: {
      control: "10100813",
      duration: 330,
      lastHit: 227,
      ready: 235,
      timeStops: [
        {
          start: 0,
          frames: 167,
        },
      ],
    },
    x: {
      control: "10100821",
      duration: 271,
      lastHit: 70,
      ready: 120,
      timeStops: [
        {
          start: 0,
          frames: 50,
        },
      ],
    },
    s: {
      control: "10100814",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10100810",
        duration: 203,
        lastHit: 47,
        ready: 60,
        switchSafe: true,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 15,
        e: 12,
        r: 12,
        s: 12,
      },
      a2: {
        z: 35,
        e: 31,
        r: 31,
        s: 31,
      },
      a3: {
        z: 36,
        e: 27,
        r: 27,
        s: 27,
      },
      a4: {
        e: 88,
        r: 88,
        s: 88,
      },
      e: {
        r: 88,
        s: 88,
      },
      x: {
        z: 105,
        e: 105,
        r: 70,
        s: 105,
      },
      z: {
        a: 55,
        e: 47,
        r: 47,
        s: 47,
      },
    },
    forms: [
      {
        id: "101008-heavy-enhanced",
        name: "强化重击（阴阳聚气，4 段聚合）",
        kind: "z",
        comboId: "101008-heavy-enhanced",
        stages: [
          {
            control: "10100843#P0-P3",
            duration: 556,
            lastHit: 317,
            ready: 321,
            switchSafe: true,
          },
        ],
        when: { state: "101008-yinyang" },
        keepsChain: true,
        evidence:
          "10100842 charge 30f -> 10100843 P0..P3; aggregate 556/317/321 = 4 stages (P0..P3 ready 25/25/61/90 + 4x30 charge); 18 hits = combo.hitCount",
      },
    ],
    states: [
      {
        id: "101008-yinyang",
        grants: ["e", "r"],
        frames: 900,
        anchor: "ready",
      },
    ],
  },
  101010: {
    id: "101010",
    name: "涂山小玉",
    normal: [
      {
        control: "10101001",
        duration: 215,
        lastHit: 16,
        ready: 64,
      },
      {
        control: "10101002",
        duration: 285,
        lastHit: 34,
        ready: 60,
      },
      {
        control: "10101003",
        duration: 305,
        lastHit: 100,
        ready: 100,
      },
      {
        control: "10101004",
        duration: 225,
        lastHit: 68,
        ready: 68,
      },
      {
        control: "10101005",
        duration: 240,
        lastHit: 73,
        ready: 80,
      },
    ],
    e: {
      control: "10101012",
      duration: 260,
      lastHit: 71,
      ready: 86,
      switchSafe: true,
    },
    r: {
      control: "10101013",
      duration: 455,
      lastHit: 285,
      ready: 295,
      timeStops: [
        {
          start: 0,
          frames: 134,
        },
      ],
    },
    x: {
      control: "10101021",
      duration: 295,
      lastHit: 95,
      ready: 95,
      timeStops: [
        {
          start: 0,
          frames: 60,
        },
      ],
    },
    s: {
      control: "10101014",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10101010",
        duration: 310,
        lastHit: 63,
        ready: 75,
        switchSafe: true,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 16,
        e: 16,
        r: 16,
        s: 16,
      },
      a2: {
        z: 34,
        e: 34,
        r: 34,
        s: 34,
      },
      e: {
        r: 71,
      },
      a5: {
        z: 73,
        e: 73,
        r: 73,
        s: 73,
      },
      z: {
        e: 63,
        r: 63,
        s: 63,
      },
    },
    forms: [
      {
        id: "101010-heavy-special-enhanced",
        name: "强化特殊重击（与君结缘，近似）",
        kind: "z",
        comboId: "101010-heavy-special-enhanced",
        stages: [
          {
            control: "10101042#P1",
            duration: 205,
            lastHit: 61,
            ready: 61,
          },
        ],
        when: { state: "101010-yuanjie", after: ["a5", "e", "r"] },
        nextNormalStage: 3,
        evidence:
          "10101005/10101012/10101013 bridge to 10101042; P0 280f, no hit events so lastHit falls back to ready 120 (all-5 @120); 454% text scaled from base heavy 304.5% (synthetic, approx); next a forced to a3",
      },
      {
        id: "101010-heavy-special",
        name: "特殊重击（a5 / e 后，近似）",
        kind: "z",
        comboId: "101010-heavy-special",
        stages: [
          {
            control: "10101042#P0",
            duration: 280,
            lastHit: 120,
            ready: 120,
          },
        ],
        when: { after: ["a5", "e"] },
        nextNormalStage: 3,
        evidence:
          "10101005/10101012 allowSkill1 -> 10101042 P0; 280f, no hits so lastHit = ready 120; 336% text scaled from base heavy 304.5% (synthetic, approx); next a forced to a3",
      },
      {
        id: "101010-heavy-enhanced",
        name: "强化重击（与君结缘，近似）",
        kind: "z",
        comboId: "101010-heavy-enhanced",
        stages: [
          {
            control: "10101010#P2",
            duration: 250,
            lastHit: 46,
            ready: 250,
          },
        ],
        when: { state: "101010-yuanjie" },
        evidence:
          "10101010 P0 timing reused for the enhanced heavy (284% text; no separate control evidence); synthetic combo scaled from base heavy 304.5% (approx)",
      },
    ],
    states: [
      {
        id: "101010-yuanjie",
        grants: ["r"],
        frames: 600,
        anchor: "ready",
      },
    ],
  },
  101014: {
    id: "101014",
    name: "兰香子",
    normal: [
      {
        control: "10101401",
        duration: 178,
        lastHit: 17,
        ready: 17,
      },
      {
        control: "10101402",
        duration: 267,
        lastHit: 36,
        ready: 38,
      },
      {
        control: "10101403",
        duration: 256,
        lastHit: 61,
        ready: 61,
      },
      {
        control: "10101404",
        duration: 222,
        lastHit: 64,
        ready: 64,
      },
    ],
    e: {
      control: "10101412",
      duration: 305,
      lastHit: 60,
      ready: 60,
      switchSafe: true,
    },
    r: {
      control: "10101413",
      duration: 461,
      lastHit: 257,
      ready: 278,
      timeStops: [
        {
          start: 0,
          frames: 187,
        },
      ],
    },
    x: {
      control: "10101422",
      duration: 119,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "10101414",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10101410",
        duration: 200,
        lastHit: 60,
        ready: 60,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a2: {
        z: 36,
        e: 36,
        r: 36,
        s: 36,
      },
      r: {
        e: 273,
        r: 273,
        s: 273,
      },
    },
  },
  102001: {
    id: "102001",
    name: "莉莉",
    normal: [
      {
        control: "10200101",
        duration: 155,
        lastHit: 17,
        ready: 23,
      },
      {
        control: "10200102",
        duration: 221,
        lastHit: 25,
        ready: 38,
      },
      {
        control: "10200103",
        duration: 282,
        lastHit: 31,
        ready: 50,
      },
      {
        control: "10200104",
        duration: 192,
        lastHit: 35,
        ready: 49,
      },
      {
        control: "10200105",
        duration: 293,
        lastHit: 37,
        ready: 56,
      },
    ],
    e: {
      control: "10200112",
      duration: 297,
      lastHit: 55,
      ready: 93,
      switchSafe: true,
    },
    r: {
      control: "10200113",
      duration: 450,
      lastHit: 242,
      ready: 276,
      timeStops: [
        {
          start: 0,
          frames: 140,
        },
      ],
    },
    x: {
      control: "10200122",
      duration: 81,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "10200114",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10200110",
        duration: 225,
        lastHit: 35,
        ready: 55,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 17,
        e: 17,
        r: 17,
        s: 17,
      },
      a2: {
        z: 25,
        e: 25,
        r: 25,
        s: 25,
      },
      a3: {
        z: 31,
        e: 31,
        r: 31,
        s: 31,
      },
      a4: {
        z: 35,
        e: 35,
        r: 35,
        s: 35,
      },
      a5: {
        z: 37,
        e: 37,
        r: 37,
        s: 37,
      },
      e: {
        r: 55,
        s: 55,
      },
      r: {
        z: 243,
        e: 243,
        s: 243,
      },
      z: {
        e: 35,
        r: 35,
        s: 35,
      },
    },
  },
  103002: {
    id: "103002",
    name: "红宝石",
    normal: [
      {
        control: "10300201",
        duration: 220,
        lastHit: 15,
        ready: 15,
      },
      {
        control: "10300202",
        duration: 254,
        lastHit: 42,
        ready: 42,
      },
      {
        control: "10300203",
        duration: 260,
        lastHit: 34,
        ready: 34,
      },
    ],
    e: {
      control: "10300212",
      duration: 204,
      lastHit: 70,
      ready: 70,
      switchSafe: true,
    },
    r: {
      control: "10300213",
      duration: 484,
      lastHit: 326,
      ready: 335,
      timeStops: [
        {
          start: 0,
          frames: 114,
        },
      ],
    },
    x: {
      control: "10300221",
      duration: 225,
      lastHit: 82,
      ready: 93,
      timeStops: [
        {
          start: 0,
          frames: 52,
        },
      ],
    },
    s: {
      control: "10300214",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10300210",
        duration: 202,
        lastHit: 18,
        ready: 39,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 16,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      r: {
        z: 326,
      },
      x: {
        a: 82,
        r: 82,
      },
      z: {
        z: 38,
        e: 18,
        r: 18,
        s: 18,
      },
    },
  },
  104001: {
    name: "源千代",
    normal: [
      {
        control: "10400101",
        duration: 330,
        lastHit: 9,
        ready: 28,
      },
      {
        control: "10400102",
        duration: 308,
        lastHit: 34,
        ready: 41,
      },
      {
        control: "10400103",
        duration: 270,
        lastHit: 36,
        ready: 36,
      },
      {
        control: "10400104",
        duration: 300,
        lastHit: 50,
        ready: 58,
      },
      {
        control: "10400105",
        duration: 330,
        lastHit: 102,
        ready: 102,
        switchSafe: true,
      },
    ],
    e: {
      control: "10400112",
      duration: 195,
      lastHit: 86,
      ready: 86,
      switchSafe: true,
    },
    r: {
      control: "10400113",
      duration: 362,
      lastHit: 281,
      ready: 296,
      timeStops: [
        {
          start: 0,
          frames: 95,
        },
        {
          start: 146,
          frames: 57,
        },
      ],
    },
    x: {
      control: "10400121",
      duration: 317,
      lastHit: 159,
      ready: 159,
      timeStops: [
        {
          start: 0,
          frames: 60,
        },
      ],
    },
    s: {
      control: "10400114",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "104001101",
        duration: 197,
        lastHit: 24,
        ready: 60,
        switchSafe: true,
      },
      {
        control: "10400110",
        duration: 376,
        lastHit: 216,
        ready: 216,
        switchSafe: true,
        dodgeCancelFrom: 135,
      },
    ],
    fastZ: [
      {
        control: "104001101",
        duration: 197,
        lastHit: 24,
        ready: 60,
        switchSafe: true,
      },
      {
        control: "104001103",
        duration: 376,
        lastHit: 154,
        ready: 170,
        switchSafe: true,
        dodgeCancelFrom: 78,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: true,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [
      "e",
      "r",
    ],
    heavyFastAfterAStages: [
      5,
    ],
    cancels: {
      a3: {
        e: 36,
        z: 36,
        r: 36,
        s: 36,
      },
      e: {
        z: 86,
        r: 86,
        s: 86,
      },
      x: {
        z: 159,
        e: 159,
        r: 159,
      },
      s: {
        z: 30,
        e: 30,
        r: 30,
      },
    },
    id: "104001",
  },
  107001: {
    id: "107001",
    name: "西芙莉雅",
    normal: [
      {
        control: "10700101",
        duration: 210,
        lastHit: 20,
        ready: 20,
      },
      {
        control: "10700102",
        duration: 270,
        lastHit: 36,
        ready: 36,
      },
      {
        control: "10700103",
        duration: 270,
        lastHit: 36,
        ready: 36,
      },
    ],
    e: {
      control: "10700112",
      duration: 185,
      lastHit: 3,
      ready: 23,
      switchSafe: true,
    },
    r: {
      control: "10700113",
      duration: 280,
      lastHit: 166,
      ready: 170,
      timeStops: [
        {
          start: 0,
          frames: 132,
        },
      ],
    },
    x: {
      control: "10700121",
      duration: 250,
      lastHit: 106,
      ready: 106,
      timeStops: [
        {
          start: 0,
          frames: 60,
        },
      ],
    },
    s: {
      control: "10700114",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10700110",
        duration: 165,
        lastHit: 38,
        ready: 38,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      e: {
        r: 3,
      },
    },
  },
  107002: {
    id: "107002",
    name: "米砂",
    normal: [
      {
        control: "10700201",
        duration: 204,
        lastHit: 35,
        ready: 35,
      },
      {
        control: "10700202",
        duration: 310,
        lastHit: 113,
        ready: 113,
      },
      {
        control: "10700203",
        duration: 430,
        lastHit: 101,
        ready: 104,
      },
      {
        control: "10700204",
        duration: 289,
        lastHit: 103,
        ready: 103,
      },
    ],
    e: {
      control: "10700212",
      duration: 336,
      lastHit: 115,
      ready: 115,
      switchSafe: true,
    },
    r: {
      control: "10700213",
      duration: 298,
      lastHit: 194,
      ready: 216,
      timeStops: [
        {
          start: 0,
          frames: 101,
        },
      ],
    },
    x: {
      control: "10700222",
      duration: 150,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "10700214",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10700210",
        duration: 330,
        lastHit: 91,
        ready: 96,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a3: {
        z: 101,
        e: 101,
        r: 101,
        s: 101,
      },
      z: {
        e: 91,
        r: 91,
        s: 91,
      },
    },
  },
  107003: {
    id: "107003",
    name: "阿比",
    normal: [
      {
        control: "10700301",
        duration: 250,
        lastHit: 23,
        ready: 35,
      },
      {
        control: "10700302",
        duration: 237,
        lastHit: 34,
        ready: 63,
      },
      {
        control: "10700303",
        duration: 270,
        lastHit: 25,
        ready: 89,
      },
      {
        control: "10700304",
        duration: 192,
        lastHit: 27,
        ready: 53,
      },
    ],
    e: {
      control: "10700312",
      duration: 308,
      lastHit: 109,
      ready: 140,
      switchSafe: true,
    },
    r: {
      control: "10700313",
      duration: 438,
      lastHit: 228,
      ready: 270,
      timeStops: [
        {
          start: 0,
          frames: 151,
        },
      ],
    },
    x: {
      control: "10700321",
      duration: 266,
      lastHit: 74,
      ready: 87,
      timeStops: [
        {
          start: 0,
          frames: 55,
        },
      ],
    },
    s: {
      control: "10700314",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10700310",
        duration: 160,
        lastHit: 42,
        ready: 73,
        switchSafe: true,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 23,
        e: 23,
        r: 23,
        s: 23,
      },
      a2: {
        z: 34,
        e: 34,
        r: 34,
        s: 34,
      },
      a3: {
        z: 25,
        e: 25,
        r: 25,
        s: 25,
      },
      a4: {
        z: 37,
        e: 27,
        r: 27,
        s: 27,
      },
      e: {
        z: 111,
        r: 109,
        s: 109,
      },
      x: {
        z: 76,
        r: 74,
      },
      z: {
        e: 42,
        r: 42,
        s: 42,
      },
    },
    forms: [
      {
        id: "107003-heavy-第二型",
        name: "重击·第二型（a2 / e 后派生）",
        kind: "z",
        comboId: "107003-heavy-第二型",
        stages: [
          {
            control: "10700310#P1",
            duration: 237,
            lastHit: 44,
            ready: 67,
            switchSafe: true,
          },
        ],
        when: { after: ["a2", "e"] },
        evidence:
          "10700310 P1 (skillId 107003101); a2 bridge @25+49 and e bridge @111+106 target skillIndex 1; 4 damage events = combo.hitCount",
      },
      {
        id: "107003-heavy-第三型",
        name: "重击·第三型（a3 / a4 后派生）",
        kind: "z",
        comboId: "107003-heavy-第三型",
        stages: [
          {
            control: "10700310#P2",
            duration: 416,
            lastHit: 255,
            ready: 255,
            switchSafe: true,
          },
        ],
        when: { after: ["a3", "a4"] },
        evidence:
          "10700310 P2 (sid 107003102) a3/a4 bridge target; duration 416 / all-5 ready 255 from control windows; combo 1302% / 20 hit exists but no damage events, so lastHit falls back to ready (approx)",
      },
      {
        id: "107003-heavy-special-type3",
        name: "特殊重击·第三型（x 后派生）",
        kind: "z",
        comboId: "107003-heavy-第三型",
        stages: [
          {
            control: "10700310#P4",
            duration: 313,
            lastHit: 141,
            ready: 141,
            switchSafe: true,
          },
        ],
        when: { after: ["x"] },
        evidence:
          "10700321 x @76+109 allowSkill1 -> 10700310 si=4 (10700310#P4, 313f); control has no hit events, all-5 first at 141, so lastHit is approximated by ready; reuses the existing third-type 1302% / 20 hit combo (text gives no separate multiplier); perfect-guard source not modelled",
      },
    ],
  },
  108001: {
    id: "108001",
    name: "忒拉拉",
    normal: [
      {
        control: "10800101",
        duration: 142,
        lastHit: 16,
        ready: 37,
      },
      {
        control: "10800102",
        duration: 250,
        lastHit: 31,
        ready: 50,
      },
      {
        control: "10800103",
        duration: 291,
        lastHit: 47,
        ready: 56,
      },
      {
        control: "10800104",
        duration: 260,
        lastHit: 56,
        ready: 74,
      },
      {
        control: "10800105",
        duration: 272,
        lastHit: 57,
        ready: 74,
      },
    ],
    e: {
      control: "10800112",
      duration: 308,
      lastHit: 73,
      ready: 83,
      switchSafe: true,
    },
    r: {
      control: "10800113",
      duration: 320,
      lastHit: 198,
      ready: 198,
      timeStops: [
        {
          start: 0,
          frames: 90,
        },
      ],
    },
    x: {
      control: "10800121",
      duration: 323,
      lastHit: 90,
      ready: 102,
      timeStops: [
        {
          start: 0,
          frames: 24,
        },
      ],
    },
    s: {
      control: "10800114",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10800110",
        duration: 190,
        lastHit: 52,
        ready: 65,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 16,
        e: 16,
        r: 16,
        s: 16,
      },
      a2: {
        z: 31,
        e: 31,
        r: 31,
        s: 31,
      },
      a3: {
        z: 47,
        e: 47,
        r: 47,
        s: 47,
      },
      a4: {
        z: 56,
        e: 56,
        r: 56,
        s: 56,
      },
      a5: {
        z: 63,
        e: 57,
        r: 57,
        s: 57,
      },
      e: {
        z: 75,
        r: 73,
        s: 73,
      },
      x: {
        z: 94,
        r: 90,
        s: 94,
      },
      z: {
        e: 52,
        r: 52,
        s: 52,
      },
    },
    forms: [
      {
        id: "108001-heavy-derived",
        name: "重击·派生（炽腾，P1 近似）",
        kind: "z",
        comboId: "108001-heavy-derived",
        stages: [
          {
            control: "10800110#P1",
            duration: 317,
            lastHit: 168,
            ready: 187,
          },
        ],
        when: { state: "108001-chiteng" },
        consumes: "108001-chiteng",
        evidence:
          "10800110 P1: 32 damage events, max hit frame 168; all-5 window starts 187; 15s 炽腾 timer (e/r/x/a5; a5 flagged conditionally in mark rules but approximated as always granting for form selection). 756% text scales the 294% base heavy per level (synthetic combo, approx); P4 280/149 has a similar profile but P1 is selected.",
      },
    ],
    states: [
      {
        id: "108001-chiteng",
        grants: ["e", "r", "x", "a5"],
        frames: 900,
        anchor: "ready",
        consumedBy: ["108001-heavy-derived"],
      },
    ],
  },
  108002: {
    name: "璐璐卡",
    normal: [
      {
        control: "10800201",
        duration: 207,
        lastHit: 33,
        ready: 33,
      },
      {
        control: "10800202",
        duration: 222,
        lastHit: 86,
        ready: 86,
      },
      {
        control: "10800203",
        duration: 151,
        lastHit: 87,
        ready: 87,
      },
    ],
    e: {
      control: "10800212",
      duration: 232,
      lastHit: 55,
      ready: 55,
      switchSafe: true,
    },
    r: {
      control: "10800213",
      duration: 390,
      lastHit: 198,
      ready: 233,
      timeStops: [
        {
          start: 0,
          frames: 162,
        },
      ],
    },
    x: {
      control: "10800222",
      duration: 79,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "10800214",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10800210#1",
        duration: 151,
        lastHit: 40,
        ready: 40,
      },
      {
        control: "10800210#2",
        duration: 162,
        lastHit: 76,
        ready: 76,
      },
      {
        control: "10800210#0",
        duration: 340,
        lastHit: 205,
        ready: 205,
      },
    ],
    fastZ: [
      {
        control: "10800210#1",
        duration: 151,
        lastHit: 40,
        ready: 40,
      },
      {
        control: "10800210#2",
        duration: 162,
        lastHit: 76,
        ready: 76,
      },
      {
        control: "10800210#4",
        duration: 271,
        lastHit: 140,
        ready: 140,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [
      "e",
    ],
    heavyFastAfterAStages: [
      3,
    ],
    cancels: {
      e: {
        z: 232,
      },
      a3: {
        z: 87,
      },
    },
    id: "108002",
  },
  108003: {
    id: "108003",
    name: "米蒂",
    normal: [
      {
        control: "10800301",
        duration: 181,
        lastHit: 68,
        ready: 68,
      },
      {
        control: "10800302",
        duration: 228,
        lastHit: 89,
        ready: 89,
      },
      {
        control: "10800303",
        duration: 202,
        lastHit: 59,
        ready: 70,
      },
    ],
    e: {
      control: "10800312",
      duration: 147,
      lastHit: 119,
      ready: 119,
      switchSafe: true,
    },
    r: {
      control: "10800313",
      duration: 275,
      lastHit: 200,
      ready: 200,
      timeStops: [
        {
          start: 0,
          frames: 115,
        },
      ],
    },
    x: {
      control: "10800322",
      duration: 95,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "10800314",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10800310",
        duration: 86,
        lastHit: 25,
        ready: 25,
      },
      {
        control: "10800310",
        duration: 86,
        lastHit: 25,
        ready: 25,
      },
      {
        control: "10800310",
        duration: 86,
        lastHit: 25,
        ready: 25,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a3: {
        z: 59,
        e: 59,
        r: 59,
        s: 59,
      },
    },
  },
  108005: {
    id: "108005",
    name: "卡塔露",
    normal: [
      {
        control: "10800501",
        duration: 240,
        lastHit: 22,
        ready: 50,
      },
      {
        control: "10800502",
        duration: 265,
        lastHit: 44,
        ready: 71,
      },
      {
        control: "10800503",
        duration: 185,
        lastHit: 61,
        ready: 62,
      },
    ],
    e: {
      control: "10800512",
      duration: 263,
      lastHit: 148,
      ready: 148,
      switchSafe: true,
    },
    r: {
      control: "10800513",
      duration: 446,
      lastHit: 249,
      ready: 252,
      timeStops: [
        {
          start: 0,
          frames: 189,
        },
      ],
    },
    x: {
      control: "10800522",
      duration: 110,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "10800514",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10800510",
        duration: 385,
        lastHit: 110,
        ready: 150,
        switchSafe: true,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 22,
        e: 22,
        r: 22,
        s: 22,
      },
      a2: {
        z: 44,
        e: 44,
        r: 44,
        s: 44,
      },
      a3: {
        z: 61,
        e: 61,
        r: 61,
        s: 61,
      },
      z: {
        a: 120,
        e: 110,
        r: 110,
        s: 110,
      },
    },
  },
  109001: {
    id: "109001",
    name: "末音",
    normal: [
      {
        control: "10900101",
        duration: 270,
        lastHit: 14,
        ready: 29,
      },
      {
        control: "10900102",
        duration: 260,
        lastHit: 27,
        ready: 46,
      },
      {
        control: "10900103",
        duration: 320,
        lastHit: 61,
        ready: 116,
      },
      {
        control: "10900104",
        duration: 250,
        lastHit: 54,
        ready: 125,
      },
      {
        control: "10900105",
        duration: 320,
        lastHit: 72,
        ready: 78,
      },
    ],
    e: {
      control: "10900112",
      duration: 249,
      lastHit: 38,
      ready: 60,
      switchSafe: true,
    },
    r: {
      control: "10900113",
      duration: 340,
      lastHit: 232,
      ready: 235,
      timeStops: [
        {
          start: 0,
          frames: 125,
        },
      ],
    },
    x: {
      control: "10900121",
      duration: 310,
      lastHit: 101,
      ready: 133,
      timeStops: [
        {
          start: 0,
          frames: 65,
        },
      ],
    },
    s: {
      control: "10900114",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10900110",
        duration: 309,
        lastHit: 61,
        ready: 83,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 14,
        e: 14,
        r: 14,
        s: 14,
      },
      a2: {
        z: 27,
        e: 27,
        r: 27,
        s: 27,
      },
      a3: {
        z: 61,
        e: 61,
        r: 61,
        s: 61,
      },
      a4: {
        z: 64,
        e: 54,
        r: 54,
        s: 54,
      },
      a5: {
        z: 72,
        e: 72,
        r: 72,
        s: 72,
      },
      e: {
        z: 40,
        e: 40,
        r: 38,
        s: 40,
      },
      x: {
        e: 108,
        r: 101,
      },
      z: {
        e: 61,
        r: 61,
        s: 61,
      },
    },
    forms: [
      {
        id: "109001-chase",
        name: "派生追击（x 后 a，近似）",
        kind: "a",
        comboId: "109001-chase",
        stages: [
          {
            control: "10900143",
            duration: 230,
            lastHit: 24,
            ready: 55,
          },
        ],
        when: { after: ["x"] },
        nextNormalStage: 4,
        evidence:
          "10900121 P0 f108+37 bridge -> 10900143; 230f / 6 hit events max 24 / all-5 at 55; 265% text scaled from normal combo 1188.6% (synthetic, approx); next bare a forces a4; the e/window trigger (f40+37) is not modelled because it would reinterpret normal a after e",
      },
    ],
  },

  109002: {
    id: "109002",
    name: "夏儿",
    normal: [
      {
        control: "10900201",
        duration: 333,
        lastHit: 11,
        ready: 29,
      },
      {
        control: "10900202#P0",
        duration: 183,
        lastHit: 19,
        ready: 27,
      },
      {
        control: "10900202#P1",
        duration: 237,
        lastHit: 35,
        ready: 50,
      },
      {
        control: "10900203",
        duration: 230,
        lastHit: 36,
        ready: 56,
      },
      {
        control: "10900204",
        duration: 416,
        lastHit: 37,
        ready: 60,
      },
      {
        control: "10900205",
        duration: 259,
        lastHit: 52,
        ready: 58,
      },
    ],
    e: {
      control: "10900212",
      duration: 300,
      lastHit: 91,
      ready: 91,
      switchSafe: true,
    },
    r: {
      control: "10900213",
      duration: 340,
      lastHit: 249,
      ready: 249,
      timeStops: [
        {
          start: 0,
          frames: 126,
        },
      ],
    },
    x: {
      control: "10900221",
      duration: 361,
      lastHit: 121,
      ready: 154,
      timeStops: [
        {
          start: 0,
          frames: 51,
        },
      ],
    },
    s: {
      control: "10900214",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "10900210",
        duration: 156,
        lastHit: 90,
        ready: 156,
        switchSafe: true,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 11,
        e: 11,
        r: 11,
        s: 11,
      },
      a2: {
        e: 19,
        r: 19,
        s: 19,
      },
      a3: {
        e: 35,
        r: 35,
        s: 35,
      },
      a4: {
        z: 41,
        e: 36,
        r: 36,
        s: 36,
      },
      a5: {
        z: 37,
        e: 37,
        r: 37,
        s: 37,
      },
      a6: {
        z: 52,
        e: 52,
        r: 52,
        s: 52,
      },
      x: {
        e: 121,
        r: 121,
      },
      z: {
        e: 90,
        r: 90,
        s: 90,
      },
    },
    forms: [
      {
        id: "109002-heavy-second",
        name: "重击·第二型（勇毅，投枪）",
        kind: "z",
        comboId: "109002-heavy-second",
        stages: [
          {
            control: "10900241#P1",
            duration: 251,
            lastHit: 70,
            ready: 103,
            switchSafe: true,
          },
        ],
        when: { state: "109002-yongyi" },
        consumes: "109002-yongyi",
        nextNormalStage: 5,
        evidence:
          "10900241 P1: 6 damage events = combo.hitCount; bridge @103 -> 10900204 (a5); ready = earliest allowAttack/dodge/skill2/3 (allowSkill1 absent)",
      },
    ],
    states: [
      {
        id: "109002-yongyi",
        grants: ["e", "r"],
        frames: 480,
        anchor: "ready",
        consumedBy: ["109002-heavy-second"],
      },
    ],
  },
  111001: {
    id: "111001",
    name: "法兰塔",
    normal: [
      {
        control: "11100101",
        duration: 171,
        lastHit: 13,
        ready: 21,
      },
      {
        control: "11100102",
        duration: 171,
        lastHit: 42,
        ready: 42,
      },
      {
        control: "11100103",
        duration: 136,
        lastHit: 49,
        ready: 49,
      },
      {
        control: "11100104",
        duration: 222,
        lastHit: 37,
        ready: 44,
      },
    ],
    e: {
      control: "11100112",
      duration: 234,
      lastHit: 74,
      ready: 100,
      switchSafe: true,
    },
    r: {
      control: "11100113",
      duration: 310,
      lastHit: 236,
      ready: 240,
      timeStops: [
        {
          start: 0,
          frames: 146,
        },
      ],
    },
    x: {
      control: "11100121",
      duration: 334,
      lastHit: 129,
      ready: 133,
      timeStops: [
        {
          start: 0,
          frames: 59,
        },
      ],
    },
    s: {
      control: "11100114",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "11100110",
        duration: 265,
        lastHit: 61,
        ready: 80,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    forms: [
      {
        id: "111001-chase-1",
        name: "追击·第一段（e/x 后）",
        kind: "a",
        comboId: "111001-chase-1",
        stages: [
          {
            control: "11100105#P0",
            duration: 171,
            lastHit: 36,
            ready: 69,
          },
        ],
        when: { after: ["e", "x"] },
        evidence:
          "11100105 P0 (171f / 12 hits / max hit 36 / first all-5 at or after lastHit = 69); 221% text scaled from 111001-heavy 210% (approx); normal/heavy timing and perfect-guard sources not modelled",
      },
      {
        id: "111001-chase-2",
        name: "追击·第二段（连续追击）",
        kind: "a",
        comboId: "111001-chase-2",
        stages: [
          {
            control: "11100105#P1",
            duration: 200,
            lastHit: 96,
            ready: 144,
          },
        ],
        when: { after: ["a:111001-chase-1"] },
        evidence:
          "11100105 P1 (200f / 22 hits / max hit 96 / first all-5 after = 144); P0 allowAttack -> skillIndex 1 links chase-2; 315% scaled from 111001-heavy (approx)",
      },
      {
        id: "111001-chase-3",
        name: "追击·第三段（连续追击）",
        kind: "a",
        comboId: "111001-chase-3",
        stages: [
          {
            control: "11100105#P2",
            duration: 137,
            lastHit: 46,
            ready: 63,
            switchSafe: true,
          },
        ],
        when: { after: ["a:111001-chase-2"] },
        evidence:
          "11100105 P2 (137f / 14 hits / max hit 46 / all-5 at 63); P1 allowAttack -> skillIndex 2 links chase-3; 378% scaled from 111001-heavy (approx); skill text marks only chase-3 as switch-safe",
      },
    ],
    cancels: {
      a1: {
        z: 13,
        e: 13,
        r: 13,
        s: 13,
      },
      a4: {
        z: 37,
        e: 37,
        r: 37,
        s: 37,
      },
      e: {
        r: 74,
        s: 74,
      },
      r: {
        e: 236,
        r: 236,
        s: 236,
      },
      x: {
        r: 129,
      },
      z: {
        e: 61,
        r: 61,
        s: 61,
      },
    },
  },
  112001: {
    id: "112001",
    name: "姬瑟贝露",
    normal: [
      {
        control: "11200101",
        duration: 230,
        lastHit: 9,
        ready: 23,
      },
      {
        control: "11200102",
        duration: 320,
        lastHit: 51,
        ready: 70,
      },
      {
        control: "11200103",
        duration: 240,
        lastHit: 48,
        ready: 70,
      },
      {
        control: "11200104",
        duration: 265,
        lastHit: 36,
        ready: 50,
      },
      {
        control: "11200105",
        duration: 180,
        lastHit: 52,
        ready: 65,
      },
    ],
    e: {
      control: "11200112",
      duration: 271,
      lastHit: 63,
      ready: 86,
      switchSafe: true,
    },
    r: {
      control: "11200113",
      duration: 452,
      lastHit: 259,
      ready: 262,
      timeStops: [
        {
          start: 0,
          frames: 173,
        },
      ],
    },
    x: {
      control: "11200121",
      duration: 312,
      lastHit: 101,
      ready: 119,
      timeStops: [
        {
          start: 0,
          frames: 9,
        },
      ],
    },
    s: {
      control: "11200114",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "11200110",
        duration: 309,
        lastHit: 85,
        ready: 96,
        switchSafe: true,
      },
    ],
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 9,
        e: 9,
        r: 9,
        s: 9,
      },
      a2: {
        z: 53,
        e: 51,
        r: 51,
        s: 51,
      },
      a3: {
        z: 63,
        e: 48,
        r: 48,
        s: 48,
      },
      a4: {
        z: 36,
        e: 36,
        r: 36,
        s: 36,
      },
      a5: {
        z: 59,
        e: 52,
        r: 52,
        s: 52,
      },
      e: {
        z: 67,
        r: 63,
        s: 63,
      },
      r: {
        z: 259,
      },
      x: {
        z: 112,
        r: 101,
      },
      z: {
        e: 85,
        r: 85,
        s: 85,
      },
    },
    forms: [
      {
        id: "112001-heavy-type2",
        name: "重击·第二型（a2/a3/e/x 后，P1 近似）",
        kind: "z",
        comboId: "112001-heavy-type2",
        stages: [
          {
            control: "11200141#P1",
            duration: 265,
            lastHit: 58,
            ready: 76,
            switchSafe: true,
          },
        ],
        when: { after: ["a2", "a3", "e", "x"] },
        evidence:
          "11200110 P1/P2 bridge -> 11200141 P0/P1; P1 265f / 10 hit events max 58 / all-5 at 76; 410% max-charge text scaled from base heavy 128.1% (synthetic, approx; early release 101% not modelled)",
      },
      {
        id: "112001-heavy-type3",
        name: "重击·第三型（a4/a5/r 后，P3 近似）",
        kind: "z",
        comboId: "112001-heavy-type3",
        stages: [
          {
            control: "11200141#P3",
            duration: 258,
            lastHit: 47,
            ready: 74,
            switchSafe: true,
          },
        ],
        when: { after: ["a4", "a5", "r"] },
        evidence:
          "11200110 P3/P4 bridge -> 11200141 P2/P3; P3 258f / 8 hit events max 47 / all-5 at 74; 609% max-charge text scaled from base heavy 128.1% (synthetic, approx; early release 126% not modelled)",
      },
    ],
  },
  112002: {
    id: "112002",
    name: "艾妮丝",
    normal: [
      {
        control: "11200201",
        duration: 246,
        lastHit: 20,
        ready: 20,
      },
      {
        control: "11200202",
        duration: 237,
        lastHit: 30,
        ready: 30,
      },
      {
        control: "11200203",
        duration: 254,
        lastHit: 254,
        ready: 254,
      },
    ],
    e: {
      control: "11200212",
      duration: 294,
      lastHit: 58,
      ready: 58,
      switchSafe: true,
    },
    r: {
      control: "11200213",
      duration: 247,
      lastHit: 212,
      ready: 212,
      timeStops: [
        {
          start: 0,
          frames: 125,
        },
      ],
    },
    x: {
      control: "11200222",
      duration: 64,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "11200214",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "11200210",
        duration: 290,
        lastHit: 65,
        ready: 65,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {},
    forms: [
      {
        id: "112002-heavy-type2",
        name: "重击·第二型（a3 后，P0 近似）",
        kind: "z",
        comboId: "112002-heavy-type2",
        stages: [
          {
            control: "11200210#P1",
            duration: 242,
            lastHit: 158,
            ready: 158,
          },
        ],
        when: { after: ["a3"] },
        evidence:
          "11200203 a3 @89+12 allowSkill1 -> 11200210 P1/P3 then 11200249 P0: 269f / 6 hit events max 6 / all-5 at 34; 470% text scaled from base heavy 138.6% (synthetic, approx); heal 0.3% HP and perfect-guard source not modelled",
      },
    ],
  },

  199001: {
    id: "199001",
    name: "星临者（女）",
    normal: [
      {
        control: "19900101",
        duration: 215,
        lastHit: 10,
        ready: 35,
      },
      {
        control: "19900102",
        duration: 220,
        lastHit: 34,
        ready: 47,
      },
      {
        control: "19900103",
        duration: 243,
        lastHit: 41,
        ready: 54,
      },
      {
        control: "19900104",
        duration: 245,
        lastHit: 32,
        ready: 74,
      },
      {
        control: "19900105",
        duration: 215,
        lastHit: 29,
        ready: 38,
      },
    ],
    e: {
      control: "19900112",
      duration: 190,
      lastHit: 65,
      ready: 65,
      switchSafe: true,
    },
    r: {
      control: "19900113",
      duration: 322,
      lastHit: 141,
      ready: 180,
      timeStops: [
        {
          start: 0,
          frames: 102,
        },
      ],
    },
    x: {
      control: "19900122",
      duration: 137,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "19900114",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "19900110",
        duration: 170,
        lastHit: 40,
        ready: 60,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 10,
        e: 10,
        r: 10,
        s: 10,
      },
      a2: {
        z: 34,
        e: 34,
        r: 34,
        s: 34,
      },
      a3: {
        z: 41,
        e: 41,
        r: 41,
        s: 41,
      },
      a4: {
        z: 38,
        e: 32,
        r: 32,
        s: 32,
      },
      a5: {
        z: 32,
        e: 29,
        r: 29,
        s: 29,
      },
      r: {
        e: 150,
        r: 150,
        s: 150,
      },
      z: {
        a: 55,
        e: 40,
        r: 40,
        s: 40,
      },
    },
    forms: [
      {
        id: "199001-heavy-derived",
        name: "重击·派生（a4/a5 后，P1 近似）",
        kind: "z",
        comboId: "199001-heavy-derived",
        stages: [
          {
            control: "19900110#P1",
            duration: 220,
            lastHit: 73,
            ready: 73,
          },
        ],
        when: { after: ["a4", "a5"] },
        evidence:
          "19900110 P1 (sid 19900141): 220f, 18 hit events max 73 / all-5 at 90; 265% text scaled from base heavy 84% (synthetic, approx); thrust 32% not modelled",
      },
      {
        id: "199001-thrust",
        name: "突刺（派生重击后 a，近似）",
        kind: "a",
        comboId: "199001-thrust",
        stages: [
          {
            control: "19900121",
            duration: 78,
            lastHit: 11,
            ready: 24,
          },
        ],
        when: { after: ["z:199001-heavy-derived"] },
        nextNormalStage: 3,
        evidence:
          "19900121 P0: 78f, 2 hit events max 11, all-5 at 24; reachable after the derived heavy per text (e -> thrust not modelled); next bare a is forced to a3",
      },

    ],
  },
  199002: {
    id: "199002",
    name: "星临者（男）",
    normal: [
      {
        control: "19900201",
        duration: 190,
        lastHit: 11,
        ready: 35,
      },
      {
        control: "19900202",
        duration: 265,
        lastHit: 38,
        ready: 47,
      },
      {
        control: "19900203",
        duration: 270,
        lastHit: 40,
        ready: 54,
      },
      {
        control: "19900204",
        duration: 245,
        lastHit: 35,
        ready: 74,
      },
      {
        control: "19900205",
        duration: 220,
        lastHit: 29,
        ready: 38,
      },
    ],
    e: {
      control: "19900212",
      duration: 270,
      lastHit: 65,
      ready: 83,
      switchSafe: true,
    },
    r: {
      control: "19900213",
      duration: 268,
      lastHit: 141,
      ready: 180,
      timeStops: [
        {
          start: 0,
          frames: 101,
        },
      ],
    },
    x: {
      control: "19900222",
      duration: 148,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "19900214",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "19900210",
        duration: 240,
        lastHit: 40,
        ready: 60,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 11,
        e: 11,
        r: 11,
        s: 11,
      },
      a2: {
        z: 38,
        e: 38,
        r: 38,
        s: 38,
      },
      a3: {
        z: 40,
        e: 40,
        r: 40,
        s: 40,
      },
      a4: {
        z: 38,
        e: 35,
        r: 35,
        s: 35,
      },
      a5: {
        z: 32,
        e: 29,
        r: 29,
        s: 29,
      },
      e: {
        a: 65,
        z: 65,
        r: 65,
        s: 65,
      },
      r: {
        e: 150,
        r: 150,
        s: 150,
      },
      z: {
        a: 55,
        e: 40,
        r: 40,
        s: 40,
      },
    },
    forms: [
      {
        id: "199002-heavy-derived",
        name: "重击·派生（a4/a5 后，P1 近似）",
        kind: "z",
        comboId: "199002-heavy-derived",
        stages: [
          {
            control: "19900210#P1",
            duration: 213,
            lastHit: 72,
            ready: 72,
          },
        ],
        when: { after: ["a4", "a5"] },
        evidence:
          "19900210 P1 (sid 19900241): 213f, 18 hit events max 72 / all-5 at 90; 265% text scaled from base heavy 84% (synthetic, approx); thrust 32% not modelled",
      },
      {
        id: "199002-thrust",
        name: "突刺（派生重击后 a，近似）",
        kind: "a",
        comboId: "199002-thrust",
        stages: [
          {
            control: "19900221",
            duration: 78,
            lastHit: 11,
            ready: 24,
          },
        ],
        when: { after: ["z:199002-heavy-derived"] },
        nextNormalStage: 3,
        evidence:
          "19900221 P0: 78f, 2 hit events max 11, all-5 at 24; reachable after the derived heavy per text (e -> thrust not modelled); next bare a is forced to a3",
      },

    ],
  },

  199003: {
    name: "诺诺",
    normal: [
      {
        control: "19900301",
        duration: 185,
        lastHit: 16,
        ready: 30,
      },
      {
        control: "19900302",
        duration: 115,
        lastHit: 26,
        ready: 36,
      },
      {
        control: "19900303",
        duration: 190,
        lastHit: 50,
        ready: 59,
      },
      {
        control: "19900304",
        duration: 256,
        lastHit: 24,
        ready: 48,
      },
      {
        control: "19900305",
        duration: 207,
        lastHit: 59,
        ready: 67,
      },
    ],
    e: {
      control: "19900312",
      duration: 244,
      lastHit: 123,
      ready: 148,
      switchSafe: true,
    },
    r: {
      control: "19900313",
      duration: 503,
      lastHit: 217,
      ready: 254,
      timeStops: [
        {
          start: 0,
          frames: 75,
        },
      ],
    },
    x: {
      control: "19900321",
      duration: 243,
      lastHit: 104,
      ready: 118,
      timeStops: [
        {
          start: 0,
          frames: 32,
        },
      ],
    },
    s: {
      control: "19900314",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "19900341",
        duration: 216,
        lastHit: 42,
        ready: 216,
      },
      {
        control: "19900342",
        duration: 162,
        lastHit: 74,
        ready: 74,
      },
      {
        control: "19900343",
        duration: 231,
        lastHit: 96,
        ready: 107,
      },
    ],
    derivedZ: {
      control: "19900343",
      duration: 231,
      lastHit: 96,
      ready: 107,
    },
    entryX: true,
    exitX: false,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      x: {
        e: 118,
        r: 104,
        z: 118,
      },
      e: {
        z: 125,
        r: 123,
      },
      r: {
        z: 217,
      },
      z: {
        e: 96,
        r: 96,
        s: 96,
      },
    },
    id: "199003",
  },

  199008: {
    id: "199008",
    name: "枫糖",
    normal: [
      {
        control: "19900801",
        duration: 176,
        lastHit: 28,
        ready: 55,
      },
      {
        control: "19900802",
        duration: 214,
        lastHit: 43,
        ready: 68,
      },
      {
        control: "19900803",
        duration: 232,
        lastHit: 28,
        ready: 49,
      },
      {
        control: "19900804",
        duration: 159,
        lastHit: 48,
        ready: 66,
      },
    ],
    e: {
      control: "19900812",
      duration: 245,
      lastHit: 60,
      ready: 60,
      switchSafe: true,
    },
    r: {
      control: "19900813",
      duration: 304,
      lastHit: 138,
      ready: 179,
      timeStops: [
        {
          start: 0,
          frames: 116,
        },
      ],
    },
    x: {
      control: "19900822",
      duration: 200,
      lastHit: 0,
      ready: 0,
    },
    s: {
      control: "19900814",
      duration: 30,
      lastHit: 30,
      ready: 30,
    },
    z: [
      {
        control: "19900810",
        duration: 232,
        lastHit: 65,
        ready: 65,
      },
    ],
    entryX: false,
    exitX: true,
    dodgeKeepsCombo: false,
    xCooldownSeconds: 24,
    heavyFastAfterKinds: [],
    heavyFastAfterAStages: [],
    cancels: {
      a1: {
        z: 28,
        e: 28,
        r: 28,
        s: 28,
      },
      a2: {
        z: 43,
        e: 43,
        r: 43,
        s: 43,
      },
      a3: {
        z: 28,
        e: 28,
        r: 28,
        s: 28,
      },
      a4: {
        z: 48,
        e: 48,
        r: 48,
        s: 48,
      },
    },
  },
}
