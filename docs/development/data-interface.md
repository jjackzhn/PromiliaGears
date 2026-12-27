# 应用数据接口与运行时校验

本文说明应用实际消费的数据契约：`public/data/dataset.json` 的顶层职责、加载与校验行为、Worker 的请求/响应类型以及条件 buff 选择字段的语义。循环排轴另静态导入 `public/data/actiondata.json`（字段见[循环排轴数据结构](../reference/actiondata-schema.md)，生成流程见[循环排轴数据生成与校验](actiondata-generation.md)）。逐字段的数据结构与业务含义以[数据结构](../reference/data-schema.md)为准；数值如何参与计算见[数值模型](../model/assumptions.md)。

## 运行时加载

`loadDataset()`（[src/model/dataset.ts](../../src/model/dataset.ts)）按 `${import.meta.env.BASE_URL}data/dataset.json` 发起同源 GET，`Accept: application/json`，并施加以下限制：

- 30 秒超时（`AbortController`）；
- 响应声明了 `Content-Length` 时先检查，读取流时再累计字节数，超过 4 MiB 立即取消并报“数据文件超过大小限制”；
- 以 `TextDecoder('utf-8', { fatal: true })` 解码，`JSON.parse` 后交给 `validateDataset`；
- HTTP 非 2xx 报“数据加载失败：HTTP …”，校验失败报“数据校验失败：<带路径的信息>”；
- 成功结果按 Promise 在模块内缓存；失败会清除缓存，下一次调用重新请求；失败结果不被缓存。

页面与 Worker 各运行一份模块实例，因此一次页面会话最多会各自加载一次数据集。`validateDataset` 接受并返回原始对象本身，不克隆、不补默认值；未知的多余字段被保留，以兼容后续版本的新增字段。

## 顶层结构

`Dataset` 的顶层字段如下，全部必填：

| 字段 | 应用用途 |
| --- | --- |
| `meta` | `version` 与 `source` 必填；`sourceVersion ?? version` 用于页头“资源版本”；`schema`、`fetchedAt`、`notes` 为说明信息。应用不按 `meta.schema` 的值分支，只要求它是可选字符串或 `null`。 |
| `stats` | stat id → 中文标签的字典；作为所有 `attrs`/效果 `stat` 的白名单基础。键必须是 1–5 位数字。 |
| `characters` | 可选择角色；提供基础等级面板、临阶/星赐、定弦、技能、连击、被动与循环份额。 |
| `souls` | 可携带灵子；按 `professionId` 与角色职业匹配（`0` 视为全职业通用），另按元素条件筛选默认推荐与效果。 |
| `equipment` | 五个部位的五星装备及其主属性、词条、套装归属。求解器信任数据范围，不按星级/品阶过滤。 |
| `entryTables` | 词条等级表；装备词条的 `id` 引用它，`levels[level - 1]` 给出该总等级下的属性与效果。求解器要求等级连续、`maxLevel` 决定可累计上限。 |
| `sets` | 套装及按件数激活的效果；求解器按五件装备中的同 `setId` 件数判断 2 件/4 件等档位。 |

当前快照的规模、版本与取值以文件内容为准；需要字段级说明时查看[数据结构](../reference/data-schema.md)。

数据范围本身也属于契约的一部分：快照只包含四/五星灵子与五星装备，角色、词条与组合数值按对应等级档给出。求解器不额外检查星级或品阶，这些范围由数据校验测试锁定（见[测试策略](testing.md)）。

## 运行时校验

`validateDataset` 是无第三方依赖、无副作用的显式校验：检查必填形状、类型、枚举、上下限、唯一性与引用完整性，并为错误附上 JSON 路径（例如 `characters[3].ranks[1].attrs.1001`）。校验失败抛出 `DatasetValidationError`。它不做数值一致性推断（例如不验证分段倍率之和），这些由数据测试与生成侧负责。

主要约束如下；没有特别说明的数值默认为有限数且绝对值不超过 `1_000_000_000`：

| 对象 | 关键约束 |
| --- | --- |
| 根集合 | `characters` 1–200、`souls` 1–500、`equipment` 1–1000、`entryTables` 1–200、`sets` 1–200；集合内 id 唯一。 |
| `meta` | `version` 1–64 字符、`source` 1–500 字符；`schema`、`sourceVersion`、`fetchedAt` 可选，为字符串或 `null`（最长 96）；`notes` 至多 100 条、每条至多 2000 字符。 |
| `stats` | 1–200 个条目；键为 1–5 位数字；标签 1–64 字符。 |
| 属性表 | `attrs` 的键必须在 `stats` 的键或四个内部 stat id `11001`、`11003`、`11005`、`22291` 中；每个映射至多 200 个条目。 |
| 通用数量 | `stacks` 为 1–100 的整数；数组默认上限 5000，`effects` 每处至多 200 条；字符串默认上限 20000。 |
| 角色 | `rarity` 1–6 整数；`base` 100–200 项；`ranks` 0–50、`grades` 1–20、`skills` 1–30、`passives` 0–30；`signatureSoulId`/`fourStarSignatureSoulId` 可为空，非空时必须引用已有灵子。 |
| 等级段 | `Rank.skillLevels` 若存在，必须同时给出 `普攻`、`星鸣技`、`星决技`、`星携技` 四项，均为 1–12 的整数；`levelLimit` 0–200；`rankLimit` 只限制取到哪一个临阶段。 |
| 灵子 | `rarity` 1–5、`maxLevel` 1–100；`attrs` 的每条等级曲线 1–200 项；`ranks` 0–50、`grades` 1–20。 |
| 装备 | `slot` 为 1–5 的整数；`main` 1–10；`entries` 0–20；`rarity` 1–6。词条 `entry.id` 必须引用已有词条表，`level` 必须在 1–`maxLevel`；`setId` 非空时必须引用已有套装。 |
| 词条表 | `maxLevel` 1–100；`levels` 长度恰为 `maxLevel`，`level` 必须从 1 起连续递增；`hasLv10Passive` 为布尔值。 |
| 套装 | `effects` 1–10；每项 `pieces` 为 1–10 的整数。 |
| 元素/枚举 | 元素取 `无/火/风/地/木/冰/水/雷/光/暗`；印记相关枚举额外允许 `上次`。效果 `kind` 取 `stat/mult/allElement/enemyDef/vuln/elementVuln/overloadDmg`；`condition` 取 `self/break/onHit/onDodge/onHeal/utility`；技能类型取 `active/passive`；`basis` 取 `ATK/DEF/HP`；条件倍率 `kind` 取 `elementBonus/multiplier`；`gradeBonuses[].display` 取 `percent/flat`。 |
| 效果数组 | `valueByLevel` 若存在，必须恰好 12 个且每个在 0–1,000,000；`mult` 必须有 1–64 字符的 `skill`；`elementVuln` 必须带合法 `element`；`requiredElements` 0–10 项且均为合法元素。 |
| 连招 | `multipliers` 1–24 项、0–1,000,000；`hitParts` 每段 `count` 1–1000 整数且 `multipliers` 恰 12 项；`markCost`/`markMax`/`markGain` 为 0–100 整数；`conditionals` 至多 20 项，其 `multiplierValues`/`upgradedMultiplierValues` 若存在必须恰 12 项。 |
| 循环份额 | `rotation.components` 1–50 项；`share` 在 0–1；`nominal` 0–100,000；`marks` 为 0–1000 整数；组件可选 `overloadMarks` 为 0–1000 整数。 |

TypeScript 类型里标为可选的字段不一定被校验器放行。例如 `CharacterCombo` 的 `markGainParts`、`markPlans`、`conditionals`、`markDealsDamage`、`note` 在当前校验器中都按必填检查（数组可为空、字符串可为空）；`combos` 与 `cooldowns` 则允许缺失。编写数据或扩展类型时应以 `datasetValidation.ts` 与[数据结构](../reference/data-schema.md)为准，并同步测试。

## 求解器侧的数据前提

运行时校验器覆盖的是通用安全边界；求解器还依赖以下未被校验器强制的前提，扩展数据时必须保持或同步改代码：

- **词条等级打包**：`optimize` 把合计词条等级向量按每档 4 bit 拆成前后两个整数 key，前提是 `entryTables.length <= 24` 且每个表的 `maxLevel <= 15`。校验器当前允许至多 200 张表和 `maxLevel` 至多 100；一旦超出打包前提，词条属性会错乱而不是报错。当前快照有 23 张表，最高等级 15。
- **技能等级与 Lv11 上限**：等级数组含 Lv12 数据档，但星赐可达到的技能等级上限为 11；`skillLevelsAtRank` 按各 `Rank.skillLevels` 逐阶累计，并在数据缺少 `skillLevels` 时回退为统一取 `rankLimit`。手写团队增益按 Lv11 取值。
- **星级与部位范围**：快照只提供四/五星灵子与五星装备；五件装备按 1–5 号位各取一件。求解器不按 `rarity` 过滤。
- **数值与文本**：buff 标签、覆盖率、团队增益中的许多效果由效果文本推断；数据文本应保持完整、可解析的分句与技能名（规则见[增益与触发](../model/buffs.md)）。
- **只读性**：求解过程不修改数据集对象；模型缓存只存在于该次求解的局部或 `WeakMap` 中。

这些前提未满足时不会由 `validateDataset` 自动拒绝；添加数据时需同时更新校验、求解器与测试。

## 请求契约

Worker 接收的请求在 `requestValidation.ts` 中校验，先构造新的对象，只复制已知字段：

```ts
interface OptimizeRequest {
  characterId: string
  grade: number
  soulId: string | null
  level: number
  mode: 'max' | 'stable'
  soulStar?: number
  targetLevel?: number
  rankLimit?: number
  breakBurst?: boolean
  forceFourPiece?: boolean
  includeConditionalBuffs?: boolean
  fullCoverageBuffKeys?: string[]
  seq?: number
}

interface TeamSolveRequest {
  members: OptimizeRequest[] // 1–3 人
  customRotation?: string // 可选的自定义循环表达式
  seq?: number
}
```

| 字段 | 校验与语义 |
| --- | --- |
| `characterId` | 1–64 字符；必须在数据集中存在，否则求解阶段报“未知角色：…”。 |
| `grade` | 0–6 的整数，必填。 |
| `soulId` | 1–64 字符或 `null`，必填；在兼容灵子中找不到时按未携带处理（不报错）。 |
| `level` | 1–100 的有限数，必填；界面只发送六个固定档位对应的整数。求解器对单角色路径的 `level` 取整并夹取；星级与灵子等级使用同一等级。 |
| `mode` | `max`（满层期望）或 `stable`（仅常驻），必填。 |
| `soulStar` | 可选，0–4 的整数；缺省按 5★ 0 星、4★ 4 星。 |
| `targetLevel` | 可选，1–1000；单角色 `optimize` 缺省为 `level`。`solveTeam` 总是把它覆盖为所有成员的 `max(level)`，传入值不会改变队伍靶标。当前界面不单独发送该字段。 |
| `rankLimit` | 可选，1–12 的整数；缺省 12。只决定计入哪些星赐阶，不是技能等级本身。 |
| `breakBurst` | 可选布尔值，缺省 `false`；开启架势破坏爆发。 |
| `forceFourPiece` | 可选布尔值，缺省 `false`；只影响该成员的候选与池。 |
| `includeConditionalBuffs` | 可选布尔值；字段是否出现会改变条件 buff 的语义，见下节。 |
| `fullCoverageBuffKeys` | 可选字符串数组，至多 256 个、每个 1–512 字符；仅在显式设置 `includeConditionalBuffs` 时生效。 |
| `seq` | 可选，安全整数且不小于 0；Worker 原样回传，供调用方丢弃过期响应。 |
| `customRotation`（仅 `TeamSolveRequest`） | 可选字符串，长度 1–512；只对队伍消息生效。缺省时沿用数据集默认 3000% 份额表；非空时用于求解排序（见[自定义循环评分](optimizer.md#自定义循环评分)）。 |

`validateSolveMessage` 根据消息是否包含 `members` 字段区分单角色与队伍消息；队伍消息的 `members` 必须是 1–3 个合法请求，空队伍与超过 3 人都被拒绝。`customRotation` 为 `undefined` 时不写入结果；出现时必须是 1–512 字符的字符串，空字符串、超长字符串和非字符串都会报 `message.customRotation` 错误。校验器不解析循环表达式也不去除空白，循环能否解析、冷却是否合法、角色是否受支持由求解阶段的 `normalizeRotation` 判定；单角色消息没有该字段，附带也会被字段白名单丢弃。`App` 只把去空白后非空的表达式放进队伍消息；`solveTeam` 本身也会 trim，因此纯空白字符串在求解阶段按“未提供”处理。

校验只覆盖形状与边界：装备可枚举性、是否存在满足强制四件套的方案、表达式是否合法等属于求解阶段错误。校验错误为 `RequestValidationError`，`path` 指出字段（如 `message.members[1].mode`、`message.customRotation`）；未知字段被静默丢弃。

## 条件 buff 策略

`includeConditionalBuffs` 的三种状态有不同契约：

| 请求状态 | 行为 |
| --- | --- |
| 字段缺省 | 不创建策略。黄色标签的条件 buff 与手写条件增益按全部计入处理，用于兼容既有调用方。 |
| 显式 `false` | 黄色标签（`conditional`、`coverage`、`star-skill`、`break-short`）的 buff 全部不计入。 |
| 显式 `true` | 仅 `effectBuffKey(effect)` 或手写增益 `conditionalKey` 出现在 `fullCoverageBuffKeys` 中的黄色 buff 计入，并按 100% 覆盖处理（层数全算；`break-short` 的覆盖率按 1，不做窗口折算）。 |

`mode === 'stable'` 时即使 `includeConditionalBuffs: true`，策略也会强制 `include = false`，黄色数据 buff 与手写条件增益均不计入。标签显示永不因该策略改变。界面总是显式发送 `includeConditionalBuffs` 与 `fullCoverageBuffKeys`，因此 UI 行为不落入“字段缺省”分支。

策略由 `conditionalPolicyFromRequest` 按请求对象身份用 `WeakMap` 缓存。一次求解内应把请求对象视为不可变；修改同一对象的字段后复用，可能拿到第一次生成的策略。

`key` 的稳定性约束：

- 数据效果 key 为 `source|kind|stat|element|skill|condition|stacks|text`，**不包含 value**，因此技能等级导致的数值变化不改变 key，预览、解算与重算保持一致；字段缺省以空串参与拼接。
- 手写团队增益的 key 由角色、来源、标签、raw stat 索引、上限、`permanent`、`mainOnly` 等身份信息组成，同样不包含依赖面板的数值；全元素组共享一个 `key`，不同元素的独立行可以分别勾选。
- 调用方应通过 `ActiveBuff.key`、`TeamBuffView.key` 或模型函数返回的 key 使用它，把它当作不透明字符串；不要依赖具体拼接格式实现外部逻辑。

## 响应契约

`OptimizeResponse` 已在[求解器设计](optimizer.md#入口与结果)说明。`Candidate` 的关键字段语义：

- `score` 是排序键；`teamScore` 仅在队伍求解的 `solutions` 成员上表示实际队伍总伤害，界面优先显示它。
- `stats` 是应用当前阶段增益后的面板；`baseStats` 是局外面板；`rawStats` 与 `baseRawStats` 分别为含队友与仅自身来源的 raw 向量；`comboRawStats`、`comboBuffs` 是技能明细使用的全破绽（`breakBurst`）口径。
- `items` 恒为五件（1–5 号位）；`entries` 是合计词条等级；`equippedSets` 含 1 件以上的套装，`setBonuses` 只含 2 件以上的套装；`signature` 只由 `setBonuses` 生成。
- `buffs` 是自身来源（角色/装备/灵子/天赋）的增益；`teamBuffs` 是其他成员提供的增益；`combos` 的 `teamBuffs` 是技能明细的队友增益卡片。
- `soulId` 是解析后的实际灵子 id，未携带时为 `null`；`soulStar` 记录请求传入的星级值（可能为 `undefined`，此时计算采用默认星级）。

`TeamSolveResponse` 的字段：

| 字段 | 含义 |
| --- | --- |
| `solutions` | 按全队总伤害降序的前 5 套完整方案，是排序与展示的唯一来源。每项含 `damage` 与 `members`（每人的 `request`、`characterId`、`candidate`、`buffedDamage`、`teamBuffs`、`providedBuffs`）。 |
| `members` | 每名成员自己的 `OptimizeResponse`、已应用队伍增益的 `buffedDamage`、`teamBuffs` 与 `providedBuffs` 的摘要；不用于给方案排序。 |
| `teamDamage` | `solutions[0]?.damage`；没有方案时为后备全队伤害。 |
| `elapsedMs` | 该次求解耗时。 |

请求携带 `customRotation` 时，`solutions` 与 `members` 中的 `score`、`buffedDamage`、`teamScore` 以及 `candidate.components` 来自自定义循环评分；`candidate.combos` 技能明细仍按原始角色的连招数据计算。没有该字段时沿用数据集自带的 `Rotation` 份额表。逐动作排轴结果由 `RotationTimelinePanel` 单独计算，不属于 `TeamSolveResponse`。

## Worker 消息

Worker 入口（[src/worker/optimizer.worker.ts](../../src/worker/optimizer.worker.ts)）是线程边界：

- 请求：单角色 `OptimizeRequest`，或带 `members` 的 `TeamSolveRequest`（可带 `customRotation`）。消息先经过 `validateSolveMessage`；校验失败不会进入求解。队伍消息的 `customRotation` 原样传给 `solveTeam`。
- 响应消息类型：
  - `{ type: 'progress', done, total, seq? }` 与 `{ type: 'result', result: OptimizeResponse, seq? }`；
  - `{ type: 'team-progress', slot, done, total, seq? }` 与 `{ type: 'team-result', result: TeamSolveResponse, seq? }`；
  - `{ type: 'error', message, seq? }`，`seq` 尽可能回传（原消息的合法安全整数）。
- `seq` 由调用方生成并在响应中原样回传；Worker 不校验其它字段时仍会尝试回传 `seq`，界面按最新 `seq` 过滤过期消息。
- 循环表达式非法时（例如不支持的字符、不存在的段号、重复角色、切换或闪避冷却不足），`solveTeam` 在搜索前抛出错误，Worker 以 `error` 消息返回带说明的文本；不会静默改用默认份额。响应由内部类型保证，调用方不做运行时再校验。Worker 在模块初始化时调用 `loadDataset()`；数据集加载失败也会以 `error` 消息返回。

相关文档：[架构与数据流](architecture.md)、[求解器设计](optimizer.md)、[数据结构](../reference/data-schema.md)、[增益与触发](../model/buffs.md)、[测试策略](testing.md)。
