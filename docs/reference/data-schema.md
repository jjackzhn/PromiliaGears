# 公开数据结构：`public/data/dataset.json`

本页说明应用运行时读取的 `public/data/dataset.json`：顶层字段、各对象的字段与类型、单位约定，以及数据编写者需要保持的约束。字段定义以 [src/model/types.ts](../../src/model/types.ts) 和 [datasetValidation.ts](../../src/model/datasetValidation.ts) 为准；加载、请求校验与接口行为见[应用数据接口](../development/data-interface.md)。

循环排轴另读取 `public/data/actiondata.json`（逐动作时间轴、命中帧、形态倍率与资源审计）；该文件的字段、去重约定与更新流程见[循环排轴数据结构](actiondata-schema.md)。两文件共用同一 `meta.source` / `meta.sourceVersion`。

表中的「可选」通常表示可以省略；`?` 写在类型后。**必填状态按运行时验证器标注**：TypeScript 类型中标成可选的少数字段，验证器仍要求出现，下文会单独注明。

## 顶层结构

```ts
interface Dataset {
  meta: DatasetMeta
  stats: Record<string, string>
  characters: Character[]
  souls: Soul[]
  equipment: Equipment[]
  entryTables: EntryTable[]
  sets: EquipmentSet[]
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `meta` | `object` | 数据版本、来源与说明；字段见下表 |
| `stats` | `Record<string, string>` | 属性 ID → 中文显示名；同时是属性白名单的基础。1–200 个条目，键为 1–5 位数字，标签 1–64 字符 |
| `characters` | `Character[]` | 可选角色与全部角色数据，1–200 项，`id` 唯一 |
| `souls` | `Soul[]` | 四、五星灵子，1–500 项，`id` 唯一 |
| `equipment` | `Equipment[]` | 五个部位的五星装备，1–1000 项，`id` 唯一 |
| `entryTables` | `EntryTable[]` | 装备词条的等级表，1–200 项，`id` 唯一 |
| `sets` | `EquipmentSet[]` | 套装与按件数生效的档位，1–200 项，`id` 唯一 |

当前快照包含 24 名角色、57 个灵子、96 件装备、23 张词条表与 10 套套装；这些数字是快照规模，不是接口上限。未知的多余字段会被验证器允许并原样保留，用于向前兼容。

## 属性映射与数值单位

### 属性映射 AttrMap

`AttrMap` 是 `Record<string, number>`：键是属性 ID，值是数值。属性 ID 必须是 `stats` 的键之一，或是四个不显示在 `stats` 中的结算专用键：

| 键 | 用途 |
| --- | --- |
| `11001`、`11003`、`11005` | 局外攻击%、防御%、生命% 池 |
| `22291` | 战斗内固定超限强度；在战斗内超限强度百分比之后相加 |

每个属性映射至多 200 个条目。应用实际结算的属性和它们的完整公式见[属性与面板](../model/attributes.md)；`stats` 里有标签不代表求解器会使用每一个键。常见的键包括攻击 `1`、防御 `3`、生命 `5`、暴击率 `7`、暴击伤害 `8`、伤害增幅 `21`、穿透 `29`、各元素增伤 `51`–`60`、能量回复增幅 `105`、固定穿透 `107`、冷却缩减 `118`、技能类别增伤 `125`/`127`/`129`/`131`/`133`、超限强度 `229`、破韧值 `230`、超限会心率 `231`，以及下表的百分比与固定值键。

| 键 | 标签 | 所属池 |
| --- | --- | --- |
| `1001`、`1003`、`1005` | 攻击%、防御%、生命% | 战斗内百分比 |
| `11001`、`11003`、`11005` | 局外攻击%、局外防御%、局外生命% | 局外百分比 |
| `2001`、`2003`、`2005` | 攻击、防御、生命 | 局外固定值 |
| `1229` | 超限强度% | 战斗内超限强度百分比 |
| `2229` | 超限强度（面板固定） | 局外固定值 |
| `22291` | 战斗内固定超限强度 | 战斗内固定值 |

### 单位约定

数据里同时存在“属性值”和“效果值”两套单位，不能混用：

- **属性映射中的比值类键**（`RATIO_STATS`，如暴击率、暴击伤害、增伤、穿透、超限会心率、攻防生百分比、超限强度百分比）以**基点**存储：`100` 表示 1%，`1500` 表示 15%，`15000` 表示 150%。这条规则适用于角色 `base`、`ranks[].attrs`、`runes[].attrs`、`grades[].attrs`、灵子属性、装备主属性与词条属性。
- **属性映射中的固定值类键**（攻击、防御、生命、固定穿透、超限强度等）直接存点数，例如 `3150` 表示 3150 生命，`120` 表示 120 超限强度。
- **`Effect.value` 与 `Effect.valueByLevel`** 直接使用显示单位：百分比效果写百分点（`15` 表示 +15%，`20` 表示减 20%），固定属性写点数；不要再乘或除以 100。
- **连招数值**：`multipliers`、`hitParts[].multipliers`、`multiplierValues`、`threshold` 等技能倍率与条件倍率写百分点（`591` 表示 591%）；`factorPercent: 15` 表示该倍率乘 `1.15`。
- **比例**：`elements`、`rotation.components[].share` 使用 0–1 的小数（`0.3` 表示 30%），不是基点。

### 格式校验

数据集加载后由 `datasetValidation.ts` 的 `validateDataset` 校验：必需形状、枚举、有限数值与上下限、数组长度、集合内 ID 唯一性、引用完整性，以及词条等级是否连续。错误会带 JSON 路径。验证器不检查数值一致性（例如分段倍率之和、元素权重之和、列表是否升序）；这些由测试与数据维护流程保证。未单独标注范围的数值默认有限且绝对值不超过 1,000,000,000；数组默认上限 5000 项，字符串默认上限 20000 字符，效果数组每处至多 200 条。

模型求解使用 Worker 请求消息，进入求解前由 `requestValidation.ts` 校验：单角色或 1–3 人队伍、等级 1–100、定弦 0–6、星级 0–4、评分模式 `max`/`stable`、可选目标等级 1–1000、临阶上限 1–12 等。完整校验与请求响应字段见[应用数据接口](../development/data-interface.md)。

## 元信息 meta

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `schema` | `string` 或 `null` | 否 | 可选的格式标识，最长 96 字符；验证器不按它的值分支 |
| `version` | `string` | 是 | 数据版本，1–64 字符；页头的资源版本后备值 |
| `source` | `string` | 是 | 数据来源说明，1–500 字符 |
| `sourceVersion` | `string` 或 `null` | 否 | 游戏/资源版本标识，最长 96 字符；存在时页头优先显示它 |
| `fetchedAt` | `string` 或 `null` | 否 | 数据快照日期字符串，最长 96 字符 |
| `notes` | `string[]` | 否 | 至多 100 条说明，每条至多 2000 字符 |

`schema`、`sourceVersion`、`fetchedAt` 缺省或为 `null` 都可通过校验；`meta.version` 与 `meta.source` 必须是非空字符串。`notes` 只作说明，不参与计算。

## 效果对象 Effect

Effect 出现在角色的定弦、被动、主动技能、灵子星级、装备词条、词条等级与套装档位中。它的类型是：

```ts
type EffectKind =
  | 'stat' | 'mult' | 'allElement' | 'enemyDef'
  | 'vuln' | 'elementVuln' | 'overloadDmg'

type Condition = 'self' | 'break' | 'onHit' | 'onDodge' | 'onHeal' | 'utility'

interface Effect {
  kind: EffectKind
  stat?: string
  skill?: string
  element?: string
  value: number
  valueByLevel?: number[]   // Lv1–Lv12，恰 12 项
  condition: Condition
  stacks: number
  triggered: boolean
  requiredElements?: string[]
  source?: string
  text?: string
}
```

| 字段 | 类型/范围 | 必填 | 说明 |
| --- | --- | --- | --- |
| `kind` | `EffectKind` | 是 | 效果类型，见下表 |
| `stat` | 属性 ID | `kind: 'stat'` 时必填 | 要修改的属性；其他 kind 下如果出现也必须是合法属性 ID |
| `skill` | `string` | `kind: 'mult'` 时必填 | 技能类别，如 `普攻`、`星鸣技`、`星决技`、`星携技`；`kind: 'mult'` 时 1–64 字符，其他 kind 出现时 0–64 字符 |
| `element` | 元素 | `kind: 'elementVuln'` 时必填 | 目标元素易伤的元素；其他 kind 下出现时须为合法元素 |
| `value` | `number` | 是 | 效果值，按前述显示单位；未单独标注时默认有限数且绝对值不超过 1,000,000,000 |
| `valueByLevel` | `number[]` | 否 | 恰好 12 项（Lv1–Lv12），每项 0–1,000,000；主动技能效果按当前技能等级取值，`value` 为回退 |
| `condition` | `Condition` | 是 | 触发/归属分类：`self` 自身、`break` 架势破坏、`onHit` 命中、`onDodge` 闪避、`onHeal` 治疗、`utility` 功能类 |
| `stacks` | 整数 1–100 | 是 | 最大层数；计入时按层数放大 |
| `triggered` | `boolean` | 是 | 是否为触发型效果；`仅常驻` 据此排除触发项 |
| `requiredElements` | 元素数组 | 否 | 0–10 项；非空时，角色可造成的元素中需至少有一个命中，效果才可能生效 |
| `source` | `string` | 否 | 0–20000 字符的来源标识文本；用于分组、稳定 key 与展示，不影响数值 |
| `text` | `string` | 否 | 0–20000 字符的效果说明文本；buff 标签、覆盖率和若干团队规则由它推断，应保留完整分句 |

`kind` 的语义：

| kind | 作用 |
| --- | --- |
| `stat` | 按 `stat` 修改属性；固定属性直接加点，比值属性按显示百分点加入（效果值不走 `RATIO_STATS` 的基点缩放） |
| `mult` | 给 `skill` 对应类别的技能倍率加百分点；进入技能倍率区，不是技能类别增伤，也不进入通用增伤区 |
| `allElement` | 全属性伤害增幅：作用于无属性与九大元素全部通道；面板会把全属性与单属性拆分展示 |
| `enemyDef` | 敌方防御降低，百分点；进入防御公式的实际防御计算，不是易伤 |
| `vuln` | 敌方受到的通用伤害提高，百分点；进入通用增伤区 |
| `elementVuln` | 敌方受到的指定元素伤害提高，百分点；进入该属性的属性增伤区，界面可显示为「X易伤」 |
| `overloadDmg` | 超限伤害增幅，百分点；只作用于超限伤害，进入通用增伤区 |

`condition` 的纳入规则不是本页的重点：`self` 是常规自身效果；`break` 只在架势破坏开关开启时进入；`onHit`、`onDodge`、`onHeal`、`utility` 不会仅凭“满层期望”自动全部计入。求解器会过滤以及按标签排除黄色项；规则见[增益与触发](../model/buffs.md)。

## 角色 Character

```ts
interface Character {
  id: string
  name: string
  rarity: number
  profession: string
  professionId: string
  mainElement: string
  subElement: string | null
  subtitle: string
  signatureSoulId?: string | null
  fourStarSignatureSoulId?: string | null
  base: AttrMap[]
  ranks: Rank[]
  grades: Grade[]
  skills: Skill[]
  cooldowns?: Record<string, number>
  combos?: CharacterCombo[]
  passives: Passive[]
  rotation: Rotation
}
```

| 字段 | 类型/范围 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | `string` 1–32 | 是 | 角色唯一标识 |
| `name` | `string` 1–200 | 是 | 角色显示名 |
| `rarity` | 整数 1–6 | 是 | 当前快照为 4 或 5；界面显示四/五星 |
| `profession` | `string` 1–200 | 是 | 职业显示名，如增幅、赋予、猛攻、爆发、破坏 |
| `professionId` | `string` 1–200 | 是 | 职业匹配键；决定可选灵子与辅助/输出分组 |
| `mainElement` | 元素 | 是 | 主元素，同时参与装备元素筛选与属性展示 |
| `subElement` | 元素或 `null` | 是 | 副元素；没有时写 `null` |
| `subtitle` | `string` 1–200 | 是 | 展示用副标题 |
| `signatureSoulId` | 灵子 ID 或 `null` | 否 | 五星专武；非空时必须引用 `souls[].id` |
| `fourStarSignatureSoulId` | 灵子 ID 或 `null` | 否 | 四星专武；非空时必须引用 `souls[].id` |
| `base` | `AttrMap[]`，100–200 项 | 是 | 等级底值表；应用取 `base[level - 1]`，因此必须覆盖 1–100 级 |
| `ranks` | `Rank[]`，0–50 项 | 是 | 临阶与星赐；按 `rank` 升序读取 |
| `grades` | `Grade[]`，1–20 项 | 是 | 定弦档位；按 `grade` 升序读取，当前数据提供 0–6 |
| `skills` | `Skill[]`，1–30 项 | 是 | 主动技能（前四项）与其余技能/被动文本 |
| `cooldowns` | `Record<string, number>` | 否 | 各技能类别满级冷却秒数，用于覆盖率/触发标签推断 |
| `combos` | `CharacterCombo[]`，0–100 项 | 否 | 技能明细使用的连招数据；当前角色均有 |
| `passives` | `Passive[]`，0–30 项 | 是 | 被动文本与效果 |
| `rotation` | `Rotation` | 是 | 归一化循环份额与伤害来源 |

元素枚举为 `无`、`火`、`风`、`地`、`木`、`冰`、`水`、`雷`、`光`、`暗`。

### ranks 与 runes

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `ranks[].rank` | 整数 0–100 | 临阶段序号 |
| `ranks[].levelLimit` | 整数 0–200 | 该阶生效所需的最低等级；应用读到此类阈值不再满足时提前停止 |
| `ranks[].attrs` | `AttrMap` | 该阶提供的属性 |
| `ranks[].runes` | `Rune[]`，0–50 项 | 该阶的星赐条目 |
| `ranks[].skillLevels` | `Record<string, number>`，可选 | 该阶累计解锁的技能等级；若存在，必须给出 `普攻`、`星鸣技`、`星决技`、`星携技` 四项整数（1–12） |
| `runes[].slot` | 整数 0–100 | 星赐槽位编号（展示/身份用） |
| `runes[].itemId` | `string` 0–64 | 星赐条目的数据标识文本 |
| `runes[].name` | `string` 0–200 | 星赐显示名 |
| `runes[].attrs` | `AttrMap` | 该星赐的属性 |

`skillLevels` 存的是截至该阶的累计值，不是每阶增量；应用按已解锁临阶依次读取并取最后值。当前快照的累计最高值为 Lv11。`ranks` 应按 `rank` 递增排列，否则读取会提前停止。

### grades（定弦）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `grade` | 整数 0–20 | 定弦档位；界面提供 0–6，`0` 表示未定弦 |
| `name` | `string` 0–200 | 档位名 |
| `desc` | `string` | 档位说明 |
| `attrs` | `AttrMap` | 该档的属性；选择 N 时累计 1–N 档 |
| `effects` | `Effect[]`，0–200 项 | 该档的效果 |

当前数据每个角色提供 `grade` 0–6；选择较高的 N 会按升序累计所有不高于 N 的档位。`grades` 应按 `grade` 升序排列。

### skills 与 passives

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `skills[].title` | `string` 0–200 | 是 | 技能标题 |
| `skills[].text` | `string` | 是 | 技能说明文本；含 Lv12 数据档的数值表述，不能直接当作 Lv11 展示值 |
| `skills[].type` | `'active'` 或 `'passive'` | 是 | 技能类型 |
| `skills[].effects` | `Effect[]` | 否 | 主动技能中单独抽取的失衡类等效果，最多 200 条；取值可按 `valueByLevel` 随技能等级变化 |
| `passives[].title` | `string` 0–200 | 是 | 被动标题 |
| `passives[].text` | `string` | 是 | 被动说明文本 |
| `passives[].effects` | `Effect[]` | 是 | 被动效果数组，可为空 |

`skills` 的前四项约定依次为普攻、星鸣技、星决技、星携技对应的主动技能；主动技能效果的 `valueByLevel` 按该顺序映射到技能等级。星赐（`ranks[].skillLevels`）可达到的最高等级为 Lv11，而倍率数组与 `skills[].text` 保留 Lv12 数据档，第 12 项通常只作数据参考。不要用 `.at(-1)` 的一律 Lv12 值代替当前技能等级。

### combos（技能明细数据）

`CharacterCombo` 描述一个可展示的连招行。所有字段如下：

| 字段 | 类型/范围 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | `string` 1–200 | 是 | 连招唯一标识，也用于按招式的定弦倍率匹配 |
| `name` | `string` 1–200 | 是 | 展示名，如 `普攻 · 鸢回影（5段）` |
| `category` | `string` 1–200 | 是 | 类别；当前数据为普攻、重击、星鸣技、星决技、星携技，星赐映射中跃击也读普攻等级 |
| `basis` | `'ATK'`、`'DEF'` 或 `'HP'` | 是 | 使用攻击、防御还是生命作为基础属性 |
| `multipliers` | `number[]`，1–24 项 | 是 | 每个技能等级的基础倍率（百分点），每项 0–1,000,000；当前快照均为 12 项。索引 0 为 Lv1；当前可用上限 Lv11，第 12 项为 Lv12 参考档 |
| `hitCount` | 整数 0–1000 | 否 | 每次施放的总命中次数；未提供时可由 `hitParts` 推导，仍无则为 0 |
| `hitParts` | `{ count, multipliers }[]`，1–100 段 | 否 | 命中分段（出现时至少 1 段）；每段 `count` 1–1000 整数，`multipliers` 恰 12 项、每项 0–1,000,000。应满足每一等级下 `sum(count × multipliers[i]) === multipliers[i]` |
| `elements` | `[元素, 权重][]`，1–10 项 | 是 | 该招式的实际元素构成；权重 0–1，应归一化为 1；权重全为 0 时应用回退到循环份额或主元素 |
| `markCost` | 整数 0–100 | 是 | 该招式消耗的印记数量；0 表示不消耗。`markPlans` 为空时用于回退消耗数量（优先取 `markMax`） |
| `markMax` | 整数 0–100 | 是 | 满印记情景区使用的最大印记数；也用于 `markPlans` 为空时的回退消耗数量 |
| `markGain` | 整数 0–100 | 是 | 一次施放生成的印记数（粗粒度）；用于判断角色是否具有获取印记能力 |
| `markDealsDamage` | `boolean` | 是（验证器） | 消耗的印记是否造成超限追加伤害；`false` 时不生成超限追加 |
| `note` | `string` 0–2000 | 是（验证器） | 连段说明；其中「定弦 N …」分句仅在所选定的定弦达到 N 时展示 |
| `markGainParts` | `{ element, count }[]`，至多 20 项 | 是（验证器） | 生成印记的逐元素列表；`element` 可为十种元素或 `上次`，`count` 0–100 整数 |
| `markPlans` | `{ element, count }[][]`，至多 20 组，每组 0–20 项 | 是（验证器） | 消耗方案；每组列出一次施放消耗的印记，非空时应用选择总伤害最高的方案。为空时由 `markMax` 或 `markCost` 生成单一元素的回退方案；两者都为 0 才没有可消耗方案 |
| `conditionals` | `ComboConditional[]`，至多 20 项 | 是（验证器） | 持有印记时的条件增伤/倍率；也可为空数组 |
| `gradeBonuses` | `ComboGradeBonus[]`，至多 20 项 | 否 | 达到指定定弦后追加到该招式的倍率 |

`note`、`markDealsDamage`、`markGainParts`、`markPlans`、`conditionals` 在 TypeScript 类型中是可选字段，但当前验证器按必填检查（可为空数组、空字符串或布尔值）。编写数据时请以验证器为准。

`hitParts` 只在命中分解可由数据唯一核实且总和与总倍率一致时填写；当前 125 条连招中有 122 条提供，佩佩星决技、兰香子星决技、璐璐卡星鸣技没有提供，界面仍只显示总倍率。没有 `hitParts` 时不要凭空拆分命中数。

### ComboConditional

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `marks` | 整数 0–1000 | 是 | 需要持有的印记数量门槛 |
| `elements` | 元素数组，0–10 项 | 是 | 参与门槛统计的印记元素；可含 `上次`。统计 `elements` 列出的印记合计，达到 `marks` 时条件成立 |
| `kind` | `'elementBonus'` 或 `'multiplier'` | 是 | 条件成立时追加的是属性增伤还是技能倍率 |
| `element` | 元素 | 否 | `multiplier` 可只对指定元素追加；`elementBonus` 需要该字段才有实际作用 |
| `value` | `number` | 是 | 追加值（百分点 / 增伤百分点）；也是 `label` 中默认展示的数值来源 |
| `multiplierValues` | `number[]` | 否 | 恰 12 项，按 Lv1–Lv12 覆盖 `value`（倍率追加） |
| `upgradedValue` | `number` | 否 | 条件触发更强分支时的替换值（如“改为 +600%”），不是与 `value` 相加 |
| `upgradedMultiplierValues` | `number[]` | 否 | 恰 12 项，按等级覆盖 `upgradedValue` |
| `label` | `string` 0–300 | 是 | 条件文案；在满情景区显示。两档数值按当前等级替换时，依赖此文本中的 `+{value}%` / `+{upgradedValue}%` 形式 |

### ComboGradeBonus

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `grade` | 整数 0–20 | 是 | 生效所需的最低定弦 |
| `value` | `number` | 是 | 加法档的倍率百分点；`factorPercent` 存在时不再作为加法值 |
| `multiplierValues` | `number[]` | 否 | 恰 12 项，按等级覆盖 `value` |
| `factorPercent` | `number` | 否 | 乘法档：`15` 表示该连招整体倍率乘 `1.15`；作用于基础、定弦加法与条件倍率 |
| `display` | `'percent'` 或 `'flat'` | 否 | 展示风格：默认 `percent` 把加成写成 `×(1+x%)`，`flat` 在分段表达式后追加 `+x%` |
| `label` | `string` 0–300 | 是 | 可读说明 |

### rotation 与 cooldowns

`rotation` 把角色伤害归一化到逐来源的权重表，供优化器评分与伤害构成使用。

| 字段 | 类型/范围 | 必填 | 说明 |
| --- | --- | --- | --- |
| `rotation.nominal` | `number` 0–100,000 | 是 | 归一化名义倍率；当前快照均为 3000 |
| `rotation.marks` | 整数 0–1000 | 是 | 轮转周期内的印记数（元数据） |
| `rotation.components` | `RotationComponent[]`，1–50 项 | 是 | 逐来源的伤害份额；当前快照的 `share` 之和为 1 |
| `components[].category` | `string` 1–64 | 是 | 来源类别，如普攻、重击、星鸣技、星决技、星携技、超限 |
| `components[].share` | `number` 0–1 | 是 | 该来源在名义倍率中的权重；常规来源使用 `nominal × share` |
| `components[].basis` | `'ATK'`、`'DEF'` 或 `'HP'` | 是 | 该来源使用的基础属性 |
| `components[].elements` | `[元素, 权重][]`，1–10 项 | 是 | 该来源的元素构成，权重 0–1 |
| `components[].overloadMarks` | 整数 0–1000 | 否 | 仅 `超限` 来源使用：周期内消耗印记次数；超限伤害按每枚 40% 攻击力单独计入 |

`cooldowns` 是可选对象，键为技能类别、值为对应满级冷却秒数；它用于 buff 标签的覆盖率/可永续推断，也用于部分依赖触发的冷却查找。它不是实时冷却模拟。

## 灵子 Soul

```ts
interface Soul {
  id: string
  name: string
  rarity: number
  profession: string
  professionId: string
  maxLevel: number
  attrs: Record<string, number[]>
  ranks: SoulRank[]
  grades: SoulGrade[]
  text: string
}
```

| 字段 | 类型/范围 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | `string` 1–32 | 是 | 灵子唯一标识 |
| `name` | `string` 0–20000 | 是 | 灵子名称 |
| `rarity` | 整数 1–5 | 是 | 当前快照为 4 或 5；四星默认满星、五星默认 0 星 |
| `profession` | `string` 0–20000 | 是 | 职业显示名 |
| `professionId` | `string` 0–20000 | 是 | 与角色 `professionId` 匹配；`0` 表示全职业通用 |
| `maxLevel` | 整数 1–100 | 是 | 等级上限；当前均为 100 |
| `attrs` | `Record<属性ID, number[]>` | 是 | 至多 100 条曲线；每条按等级取值，索引 `level - 1`（应用夹取到曲线范围），每条 1–200 项，当前均为 100 项 |
| `ranks` | `SoulRank[]`，0–50 项 | 是 | 等级段奖励；按 `levelLimit` 生效 |
| `grades` | `SoulGrade[]`，1–20 项 | 是 | 升星阶段；界面选 0–4，取 `grade === soulStar` 的单条，不累计 |
| `text` | `string` 0–20000 | 是 | 灵子展示/说明文本 |

### SoulRank

| 字段 | 类型/范围 | 说明 |
| --- | --- | --- |
| `rank` | 整数 0–100 | 等级段序号 |
| `levelLimit` | 整数 0–200 | 达到该等级后生效；`ranks` 应按 `levelLimit` 升序 |
| `bonus` | `AttrMap` | 该等级段的属性加成 |

### SoulGrade

| 字段 | 类型/范围 | 必填 | 说明 |
| --- | --- | --- | --- |
| `grade` | 整数 0–20 | 是 | 星级档位；界面滑条 0–4 对应 `grade` 0–4 |
| `level` | 整数 0–200 | 是 | 阶段条目自带的等级字段 |
| `name` | `string` 0–200 | 是 | 阶段名称 |
| `desc` | `string` | 是 | 阶段说明 |
| `attrs` | `AttrMap` | 是 | 该星级提供的属性 |
| `effects` | `Effect[]` | 是 | 该星级提供的效果，可为空 |
| `conditional` | `boolean` | 否 | 条件效果标记；当前快照均为 `true`。实际纳入仍由 `effects` 的 `condition` 与标签策略决定 |

灵子属性曲线中的比值类属性同样按基点存储；属性在加载时按灵子来源汇入局外或战斗内池，具体规则见[属性与面板](../model/attributes.md)。

## 装备 Equipment

| 字段 | 类型/范围 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | `string` 1–32 | 是 | 装备唯一标识，也用于图片资源名 |
| `name` | `string` 0–20000 | 是 | 装备名称 |
| `slot` | 整数 1–5 | 是 | 部位：1 武器、2 上装、3 下装、4 头饰、5 手饰 |
| `slotName` | `string` 0–20000 | 是 | 部位显示名；当前数据与上述名称一致 |
| `rarity` | 整数 1–6 | 是 | 品质星级；当前全部为 5 |
| `main` | `EquipmentMain[]`，1–10 项 | 是 | 主属性列表；主属性取满值 |
| `entries` | `EquipmentEntry[]`，0–20 项 | 是 | 装备词条；`id` 引用 `entryTables[].id` |
| `setId` | 套装 ID 或 `null` | 否 | 所属套装；非空时必须引用 `sets[].id` |
| `setName` | `string` 或 `null` | 否 | 所属套装显示名 |
| `desc` | `string` 0–20000 | 是 | 装备说明/背景文本 |

### EquipmentMain

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `stat` | 属性 ID | 主属性键，必须在允许的属性集合内 |
| `value` | `number` | 主属性数值；比值类按基点，固定类按点数 |
| `name` | `string` 0–200 | 主属性显示名 |

### EquipmentEntry

| 字段 | 类型/范围 | 说明 |
| --- | --- | --- |
| `id` | `string` 1–32 | 词条表 ID；必须存在于 `entryTables` |
| `star` | 整数 0–6 | 该词条记录的装备星级字段 |
| `level` | 整数 1–100 | 该词条的最终等级；不得超过对应词条表的 `maxLevel` |
| `name` | `string` 0–200 | 词条名（展示副本） |
| `desc` | `string` | 词条效果说明（展示副本） |
| `attrs` | `AttrMap` | 该词条的单件属性；用于单件展示与元素资格预筛，伤害结算按合计等级查表 |
| `effects` | `Effect[]` | 该词条的单件效果；用于单件展示与元素资格预筛，伤害结算按合计等级查表 |

装备升星记录的是同一条词条的等级提升，而不是七条并行副词条。求解时，同一件装备上相同 `entry.id` 只取最高 `level`；五件装备上同名 `entry.id` 的等级相加，封顶到该表 `maxLevel`，再查该合计等级在 `entryTables` 中的属性与效果。因此不要重复录入同名词条来“多算一次”。

## 词条表 EntryTable

```ts
interface EntryTable {
  id: string
  name: string
  maxLevel: number
  hasLv10Passive: boolean
  levels: EntryLevel[]
}
```

| 字段 | 类型/范围 | 说明 |
| --- | --- | --- |
| `id` | `string` 1–32 | 词条表唯一标识；被装备词条引用 |
| `name` | `string` 0–200 | 词条名称 |
| `maxLevel` | 整数 1–100 | 合计等级上限；当前快照最高为 15 |
| `hasLv10Passive` | `boolean` | 是否在合计等级达到 Lv10 时解锁额外被动；界面据此高亮与提示 |
| `levels` | `EntryLevel[]` | 长度必须恰为 `maxLevel`，`levels[i].level` 必须等于 `i + 1` |

`EntryLevel` 的字段为 `level`（整数 1–`maxLevel`）、`name`、`desc`、`attrs`（`AttrMap`）与 `effects`（`Effect[]`）。应用按合计等级取 `levels[level - 1]`，并把其中属性与效果计入该角色。求解器还对词条表数量和层级有隐含打包前提（当前 23 张、最高 15 级）；扩展数据时见[应用数据接口](../development/data-interface.md#求解器侧的数据前提)。

## 套装 EquipmentSet

```ts
interface EquipmentSet {
  id: string
  name: string
  effects: SetEffect[]
}

interface SetEffect {
  pieces: number
  desc: string
  effects: Effect[]
}
```

| 字段 | 类型/范围 | 说明 |
| --- | --- | --- |
| `id` | `string` 1–32 | 套装唯一标识 |
| `name` | `string` 0–200 | 套装名称 |
| `effects` | `SetEffect[]`，1–10 项 | 各件数档位；当前快照均含 2 件与 4 件档 |
| `effects[].pieces` | 整数 1–10 | 激活所需件数；应用按装备中同 `setId` 件数判断 `pieces <= 件数` |
| `effects[].desc` | `string` | 该档位的展示文案 |
| `effects[].effects` | `Effect[]` | 该档位实际生效的效果数组 |

队伍求解中，2 件套效果不传播给队友；同名套装的 4 件套团队效果只由队伍中首位携带该套装的成员提供一次。单角色装备详情仍按该配装自己的全部已激活档位展示。

## 数据维护检查清单

- 所有 ID 在各自集合内唯一；`signatureSoulId`、`fourStarSignatureSoulId`、`equipment.entries[].id` 与 `equipment.setId` 引用有效。
- `ranks` 按 `rank`、`grades` 按 `grade`、灵子的 `ranks` 按 `levelLimit` 升序排列；`entryTables[].levels` 从 1 连续到 `maxLevel`。
- 组合倍率数组按 Lv1–Lv12 提供；当前可玩上限为 Lv11，第 12 项只是数据参考。`skills[].text` 含 Lv12 数值，不要拿来替代当前等级计算结果。
- `hitParts` 每一等级满足 `sum(count × multipliers[i]) === multipliers[i]`；`elements` 与 `rotation.components[].share` 在需要归一化时相加为 1。
- buff 标签、覆盖率与部分团队效果来自 `Effect.text`；新增或修改效果时保留完整、可解析的技能文本分句，并补齐对应测试。

相关文档：[数值模型](../model/assumptions.md)、[属性与面板](../model/attributes.md)、[增益与触发](../model/buffs.md)、[应用数据接口](../development/data-interface.md)、[测试策略](../development/testing.md)。
