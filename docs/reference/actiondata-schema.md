# 循环排轴数据结构：`public/data/actiondata.json`

本页说明循环排轴读取的 `public/data/actiondata.json` 的顶层字段、各段的类型与约束。它是循环时间轴、逐段实际倍率、命中帧、形态倍率与资源审计数据的唯一数据来源；`src/model/rotation*.ts` 里的 `ROTATION_*` 导出只是带类型的数据视图，不要在 TypeScript 中再维护一份相同数字。通用角色/技能/连招数据仍以 [`public/data/dataset.json`](data-schema.md) 为准。

字段的 TypeScript 形状以 [rotationRoster.ts](../../src/model/rotationRoster.ts)、[rotationActionData.ts](../../src/model/rotationActionData.ts)、[rotationExactFormData.ts](../../src/model/rotationExactFormData.ts)、[rotationMarkRules.ts](../../src/model/rotationMarkRules.ts)、[rotationResourceData.ts](../../src/model/rotationResourceData.ts)、[rotationFormData.ts](../../src/model/rotationFormData.ts) 中的接口为准；运行时约束由 [actionData.test.ts](../../src/model/actionData.test.ts) 锁定。

> **数据更新提示**：改动 `public/data/actiondata.json` 后，必须同步更新 `docs/model/characters/<id>.md` 中受影响角色的「动作时间轴」「形态与倍率」「资源与状态」「团队拐力」「限制与证据」表、[character-mechanics.md](../model/character-mechanics.md) 的角色目录/共享机制以及 [limitations.md](limitations.md) 的近似与未建模清单；涉及评分或自定义循环时还需同步[循环、评分与排序](../model/scoring.md)。数据字段变更同时更新本页与[生成与校验流程](../development/actiondata-generation.md)。

## 顶层结构

```ts
interface ActionDataFile {
  schema: 'promilia-gears/actiondata/1'
  meta: { source: string; sourceVersion: string; fetchedAt?: string }
  constants: ActionDataConstants
  roster: Record<string, RotationRosterCharacterData>
  hitFrames: Record<string, number[]>
  actualNormal: Record<string, RotationActualStage[]>
  actualHeavyStages: Record<string, Array<RotationActualStage | { datasetCombo: string }>>
  exactFormCombos: Record<string, RotationExactFormCombo>
  approximateForms: Record<string, RotationApproximateForm>
  markElements: Record<string, string[]>
  markAuditEvents: Record<string, RotationMarkAuditEvent[]>
  resourceClasses: Record<string, RotationResourceClass[]>
  pursuitDebuff: { name: string; description: string }
  formAudit: Record<string, RotationFormRecord[]>
  formAuditSummary: RotationFormAuditSummary
}
```

`meta.source` / `meta.sourceVersion` 必须与 `dataset.json` 的 `meta` 相同；`meta.fetchedAt` 为说明字段。`characters` 覆盖 `dataset.characters` 的 24 个角色，每个角色在 `roster` 中恰好一条。

## 常量

| 字段 | 当前值 | 含义 |
| --- | ---: | --- |
| `breakWindowSeconds` | 11 | `^` 架势破坏窗口的秒数（60 fps） |
| `switchCooldownFrames` | 24 | 两次角色切换之间的最小间隔 |
| `dodgeMaxCharges` | 3 | 闪避连续可用次数 |
| `dodgeCooldownFrames` | 60 | 三次闪避用尽后的冷却 |
| `dodgeChainFrames` | 72 | 超过该间隔后闪避充能重新从 3 开始 |
| `markCap` | 5 | 每种印记的持有上限 |
| `pursuitStackCap` | 6 | 「趁胜追击」的层数上限 |
| `pursuitDamagePerStack` | 0.1 | 每层「趁胜追击」对破坏期非超限伤害的增幅 |

## roster：动作时间轴

`roster[characterId]` 的字段与 `RotationRosterCharacterData` 一致：

- `normal[]`（逐段普攻）、`z[]`（重击各档）、`fastZ?`（加速重击）、`derivedZ?`（派生重击）、`e`、`r`、`x`、`s`：每个动作是 `RotationRosterActionDef`，含 `control`、`duration`、`lastHit`、`ready`；可选 `switchSafe`、`dodgeCancelFrom`（`dodge` 口径下允许提前闪避的起点帧，源千代重击与星鸣技）、`timeStops?: { start: number; frames: number }[]`。
- `entryX` / `exitX`：星携技自动插入的位置；`dodgeKeepsCombo`：闪避是否保连段；`xCooldownSeconds`：星携技冷却秒数；`heavyFastAfterKinds` / `heavyFastAfterAStages`：进入快速重击的前置动作；`heavyChain?`：重击连段的段号序列（如 `[1, 2]` 表示裸 `z` 只出 z1、`zz` 才依次 z1→z2；未设置时裸 `z` 取最高档）。
- `eCooldown`：`{ seconds: number; maxCharges: number; initialCharges: number; secondCast?: { state: string; grantKinds: string[]; durationSeconds: number; grade1DurationSeconds?: number; windowSeconds: number } }`。星鸣技冷却秒数、充能次数；`secondCast` 仅 199008 使用：`z` / `r` 授予 `state` 后 `windowSeconds` 内可额外施放一次 `e`（`grade1DurationSeconds` 为定弦 ≥1 时的状态时长），该次不补充能。
- `cancels`：`Record<actionToken, Partial<Record<'a'|'z'|'e'|'r'|'x'|'s', number>>>`，表示该动作允许被何种后续动作在第几帧取消（同一角色内）；没有列出的窗按不可取消处理。
- `forms?[]`：`RotationRosterFormDef`（`id`、`name`、`kind`、`comboId`（无 dataset 连招时为 `null`）、`stages[]`、`when: { state?: string; after?: string[] }`、`consumes?`、`nextNormalStage?`、`keepsChain?`、`cancels?`、`evidence?`、`minGrade?`）。`when.state` 引用 `states[].id`；`when.after` 是上一动作 token（如 `a4`、`e`、`z:<formId>`）；`minGrade` 为触发该形态所需的最低定弦。`nextNormalStage` 指定派生形态之后下一个裸 `a` 的段号。
- `states?[]`：`RotationRosterStateDef`（`id`、`grants[]`、`frames`、`anchor?`、`consumedBy?[]`）；`frames` 来自技能文本秒数×60，`anchor` 缺省 `ready`。

同一角色所有动作的 `control` 必须存在于客户端技能控制数据表中；带多玩家后缀的键写作 `<control>#P<n>`（如 `10800210#P1`）。`duration` 为完整动画帧数，`lastHit` 为末次伤害帧，`ready` 为最早可自由接续的动作帧。

## 逐段倍率与命中帧

### `actualNormal`

`Record<characterId, RotationActualStage[]>`，每个元素是该角色一段普攻在 Lv1..Lv12 的实际倍率：

```ts
interface RotationActualStage {
  multipliers: number[] // 长度 12；各技能等级的总倍率
  hitCount: number
  hitParts: { count: number; multipliers: number[] }[] // 各分段每击倍率（均为 12 级数组）
}
```

`hitCount` 必须等于各 `hitParts[].count` 之和，且每级 `sum(count × multipliers[i]) === multipliers[i]`。

**去重约定**：源千代（`104001`）的五段普攻已经以 `104001-normal-1..5` 存在于 `dataset.characters[].combos`，因此 `actualNormal` 不包含 `104001` 条目；运行时会直接使用 dataset 的五个连招。其他角色若在 dataset 中只有合并的 `-normal` 连招，则必须在此列出所有实际段（目前 23 名角色共 97 段）。

### `actualHeavyStages`

`Record<characterId, Array<RotationActualStage | { datasetCombo: string }>>`：多蓄力角色的逐档重击倍率；单档角色和不需要逐档数据的角色省略此键。某档若与 dataset 的 `-heavy` 连招完全一致，必须写成 `{ "datasetCombo": "104001-heavy" }` 之类引用，**不要**重复抄写倍率数组。当前引用为 `104001` 第 2 段、`108002` 第 1 段、`108003` 第 3 段、`199003` 第 1 段。

### `exactFormCombos` / `approximateForms`

- `exactFormCombos[formId]`：`{ baseId: string; multipliers: number[]; hitCount: number; hitParts: RotationActualStageHitPart[] }`，为没有 dataset 连招的强化/派生/状态伤害形态保存客户端逐级伤害元素的精确求和结果。`baseId` 引用一个 dataset 连招，仅用于继承类别、定弦加成与展示元数据；`formId` 以角色 ID 开头时即使不在 `roster.forms` 中也可作为状态附加伤害使用。
- `approximateForms[formId]`：`{ baseId: string; lv12: number; hitCount: number; name: string; note?: string }`，用于**没有精确逐级数据**的形态：按 `baseId` 连招的 Lv12 值等比缩放到 `lv12`，并在运行时去掉 `hitParts`。当前只有 3 条（`101010-heavy-special`、`199002-thrust`、`108003-xudian-arrows`），属于公开限制中列出的近似。
- 两个集合不得有交集；`exactFormCombos` 的 `multipliers`、`hitParts` 都必须是 12 级数组。

### `hitFrames`

`Record<actionControlKey, number[]>`：按 roster 的 `control`（含 `#P<n>` 后缀）索引的命中起始帧（相对动作起点的 60 fps 帧）。空数组表示没有客户端命中关键帧，调用方按 `lastHit` 在首末帧之间插值/均分（见 `rotationCombat.ts`）。`10100843#P0-P3` 是唯一没有单一可解析控制键的联系动作，走插值回退。

## 资源、审计与分类

| 字段 | 内容 |
| --- | --- |
| `markElements` | 21 名通用角色可能追踪的印记元素（稳定顺序）；源千代、诺诺、璐璐卡的元素由 bespoke 模拟固定，不在此表 |
| `markAuditEvents` | 105 条印记审计事件（`modelled` / `partial` / `unmodelled` / `bespoke`）；用于覆盖账本与测试，不直接驱动模拟 |
| `resourceClasses` | 24 名角色 78 项专属资源分类（A/B/C/D、cap、threshold、durationSeconds、description），描述性数据 |
| `pursuitDebuff` | 共享「趁胜追击」的名称与完整规则文本 |
| `formAudit` | 296 条形态审计记录（每个形态的 id、名称、状态、触发输入、前置、控制候选、置信度、缺口） |
| `formAuditSummary` | 24 角色、296 条形态的计数与未引用连招列表 |

`markAuditEvents`、`resourceClasses`、`formAudit` 的记录不驱动单独的形态选择或资源模拟；可执行规则仍在 `rotationMarkRules.ts` / `rotationCombat.ts`。它们与 `markElements` 属于公开的数据审计面，改动后需要同步角色页的「资源与状态」「限制与证据」。

## 与 `dataset.json` 的分工

`dataset.json` 仍是角色、技能、连招、技能等级倍率、定弦与文本的唯一来源。`actiondata.json` 只补充 `dataset` 不承载的循环专用事实：

- 逐动作的时序、取消窗、停时、切换不打断与形态选择；
- 逐段普攻/重击、派生形态与状态伤害的倍率（仅当 dataset 无对应连招时才保存数字；有对应连招时引用 `datasetCombo`）；
- 命中帧、资源/形态审计与显示用规则常量。

`actualNormal` 省略 `104001`、`actualHeavyStages` 使用 `datasetCombo` 引用，是这种去重的两个硬约束。`src/model/actionData.test.ts` 会检查这些引用、覆盖人数与常量。

## 数据生成与校验

公开仓库的消费者只读 `public/data/actiondata.json`；贡献者如何从客户端重新解包、校验、导出以及需要同步的文档清单见[循环排轴数据生成与校验](../development/actiondata-generation.md)。
