# 求解器设计

本文说明装备枚举、候选保留、队伍评分与方案枚举的实现。求解器是**启发式候选搜索**：它枚举元素匹配的五星装备组合，按给定评分键保留候选并做有限轮队伍协调，不保证、也不应宣称找到数学上的全局最优解。评分键与伤害公式的定义见[循环、评分与排序](../model/scoring.md)和[伤害模型](../model/damage.md)；本文只说明搜索如何组织这些规则。

## 入口与结果

```ts
optimize(dataset, request, onProgress?, scoreStats?, scoreCharacter?)
solveTeam(dataset, requests, onProgress?, customRotation?)
```

`optimize` 是单角色全量枚举，运行在调用方线程内；`solveTeam` 在其上实现队伍协调与组合枚举，并接收可选的 `customRotation`（见[自定义循环评分](#自定义循环评分)）。两者都由 `optimizer.worker.ts` 调用，不直接访问 DOM。

第 5 个参数 `scoreCharacter` 是 `optimize` 的可选评分角色：默认使用 `request.characterId` 对应的原始角色；传入时只替换 `scoreFast` 与 `damageOf` 所用的角色，不改变请求有效化、元素预筛、枚举顺序、缓存、`collectBuffs` 或 `comboDamage` 技能明细。

`optimize` 首先对请求做有效化：`level` 夹到 1–100 并取整，`targetLevel` 缺省为 `level` 且不小于 1，`grade` 夹到 0–6；`rankLimit` 缺省为 12；`soulId` 只在职业兼容的灵子中查找，找不到时按未携带处理；`mode`、`breakBurst`、`forceFourPiece` 与条件 buff 策略在进入枚举前确定。技能等级由 `skillLevelsAtRank(character, level, rankLimit)` 按每个临阶段的累计 `skillLevels` 求出。

默认评分是 `scoreFast`（与 `damageOf` 必须保持同一公式）。队伍求解会传入自定义评分器，它同时提供 `display`：此时 `Candidate.score` 保存排序用的编码键，`Candidate.teamScore` 保存实际队伍总伤害，界面展示后者。

`OptimizeResponse` 包含：

| 字段 | 内容 |
| --- | --- |
| `candidates` | 经过套装签名去重后的至多 5 条候选，按评分从高到低。 |
| `top` | 未去重的 Top-100 中的前 20 条，按评分顺序；供诊断与测试使用。 |
| `diverse` | 每个至少凑出 4 件的套装 id 的该套装最佳候选，每个 id 至多一条。 |
| `combos` | 过滤后两大组合池的笛卡尔积数量，包含被“强制四件套”跳过的组合。 |
| `elapsedMs` | 该次调用耗时。 |

## 元素预筛与枚举空间

允许元素集合是角色的 `mainElement` 与 `subElement`（忽略空值）。`itemHasAllowedElements` 对每个部件检查三处来源：

- `main[]` 中 `stat` 对应元素且 `value !== 0` 的主属性；
- `entries[].attrs` 中对应元素且非零的数值；
- `entries[].effects` 中 `kind === 'stat'`、`stat` 对应元素且 `value !== 0` 的效果。

只要出现一个不在允许集合中的元素就排除该部件；“无”也是元素，不额外放行。三处都没有任何元素增伤的部件必须保留。预筛对所有职业一致，不看职业差异。过滤后某部位为空时，`optimize` 抛出“角色「…」没有元素匹配的…部位”。

`equipmentBySlot` 把装备按 1–5 号位分组并按 `id` 排序，因此枚举顺序与并列时的取舍在相同数据下是确定的。部位名由求解器固定为 1 武器、2 上装、3 下装、4 头饰、5 手饰，候选中的 `slotName` 取这组名称。

未经过滤时，两大组合池的上限由当前数据的部位数量决定：

| 组合池 | 部位 | 当前数据上限 |
| --- | --- | --- |
| 前段（护甲组） | 武器 × 上装 × 下装 | 16 × 10 × 10 = 1,600 |
| 后段（饰品位） | 头饰 × 手饰 | 30 × 30 = 900 |

因此最多枚举 1,600 × 900 = 1,440,000 个完整组合；元素预筛会减少实际数量。求解只枚举“每个部位一件”的五星完整配装。

## 预聚合与缓存

### 双段预聚合

进入主循环前，求解器把前三个与后两个部位分别聚合：

- 前段候选记录三件装备、主属性向量、词条等级向量与各套装计数；
- 后段候选记录两件装备、主属性向量、词条等级向量与套装计数。

词条等级向量长度等于 `entryTables` 数量；每件装备先在本地缓存“每个词条表的最终等级”——同一件装备上相同 `entry.id` 的多条记录只取最高等级，因为升星记录的是同一条词条的等级。组合时把两段向量逐项相加并夹到该表的 `maxLevel`，再交给词条缓存。

### 词条等级缓存

`entryLevelStats` 预先按模式、角色与条件策略算出每个词条表每一级的属性，`sumEntryStats` 只负责把当前总等级对应的行相加。主循环通过两级嵌套 `Map` 缓存“合计等级向量 → 词条属性向量”：

- 等级向量被拆成前后两半，各按 4 bit 一档打包成两个整数 key（`low`、`high`）；
- 缓存按 `low → Map<high, Float64Array>` 组织。

当前数据有 23 张词条表、最高等级为 15，两个 key 均小于 2^48。这给出实现的隐含前提：**词条表数量不超过 24，且每表 `maxLevel` 不超过 15**。运行时校验器并不检查这两条（见[数据接口](data-interface.md#求解器侧的数据前提)）；扩展词条表或等级上限时必须同步调整打包方式，或先收紧校验并在测试中锁定。

### 套装与主属性缓存

- 每件装备的主属性向量按 `item.id` 缓存；同一组合内只做定长数组加法。
- `setStatsFor(counts)` 把每个套装计数夹到 4 后编码为 key，缓存已激活的套装属性；同一组套装计数只结算一次。套装属性中的静态局外攻防生百分比（`1001/1003/1005`、`self` 且非触发）走 `addOutOfCombatMap` 进入局外池，其余效果走 `addEffects` 并接收当前模式、`breakBurst` 与条件策略。
- 固定部分（角色、灵子、等级、定弦、模式等）只在循环开始前算一次。

主循环复用同一个 `combined` `Float64Array`：固定部分 + 前段主属性 + 后段主属性 + 词条属性 + 套装属性。组合过程中不创建对象；只有进入 Top-100 或成为四件套最佳 seed 时才 `Float64Array.from` 一份快照。

## 主循环与候选保留

主循环按“前段索引 → 后段索引”遍历全部组合：

1. 合并两段的套装计数。若开启 `forceFourPiece` 且没有任何套装计数达到 4，立即跳过该组合（仍推进进度计数）。`candidates` 与 `top` 因此只含四件套方案；`diverse` 也只会来自四件套组合。
2. 合并词条等级并夹到各表 `maxLevel`，取词条属性；取套装属性。
3. 合并 raw 向量，计算评分：默认 `scoreFast(combined, character, level, targetLevel, breakBurst, grade)`；传入 `scoreCharacter` 时改用它，队伍求解传入的评分器会额外读取套装计数与队伍状态。
4. 对每个计数不少于 4 的套装，若分数高于当前最佳则记录 `{score, stats 快照, armorIndex, accessoryIndex}`。同分时保留先遍历到的 seed。
5. 维护 Top-100：用四个平行数组保存分数、统计快照与前/后段索引。列表未满或新分数严格大于末位时，按“分数更高在前”插入；同分排在同一分数已有条目之后，超出一百则丢弃末位。因此同分时先遍历到的组合优先。
6. 每处理 20,000 次调用一次 `onProgress(done, total)`，循环结束再回调一次完整值。进度计数包含被强制四件套跳过的组合。

`solveTeam` 中每次 `optimize` 只保留该成员自己的 Top-100 与四件套最佳 seed；后续队伍评分只是在同样的枚举循环里替换评分函数，不改变保留规则。

## 候选组装与去重

扫描结束后，仅对 Top-100 与每个套装的四件套 seed 组装完整候选，避免为百万级组合创建对象和计算明细。`toCandidate` 填入：

- 五件 `items`（按 1–5 号位）、合计词条 `entries`、`equippedSets`（≥1 件）与 `setBonuses`（≥2 件）；
- 伤害与面板：`stats` 由 `damageOf(stats, scoringCharacter, ...)` 返回（`scoringCharacter = scoreCharacter ?? character`）；初始 `baseStats` 与 `stats` 相同（队伍阶段再补队友差值）；`rawStats` 与 `baseRawStats` 初始为 raw 向量；
- `buffs` 由 `collectBuffs(...)` 生成；开启 `breakBurst` 时另存 `comboRawStats` 与 `comboBuffs`，并把失衡 buff 的覆盖率提升到 100% 供技能明细使用；
- `components`、`combos`（`comboDamage`，传入每个连招对应的技能等级、目标等级、`breakBurst` 与 `grade`）、`skillLevels`；
- `signature`：只由已激活的套装（≥2 件）组成，格式为排序后的 `setId x pieces` 以 `|` 连接。只带 1 件的套装不计入签名。

`ranked` 是按分数降序的 Top-100 候选。`candidates` 的选择规则是：

1. 依次遍历 `ranked`，跳过签名已出现的候选，取至多 5 条不同签名；
2. 若不同签名不足 5 条，再从 `ranked` 中按顺序补入尚未选中的候选直到 5 条（此时允许重复签名）。

因此“输出五条不同路线”以 Top-100 中存在至少五组签名为前提，并不保证在所有数据、角色与评分器下都成立。`top` 为 `ranked.slice(0, 20)`，不做签名去重。

`diverse` 来自扫描中每个套装 id 的四件套最佳 seed，独立于 Top-100 门槛；它可能分数低于 Top-100 的末位，也可能与 `candidates` 重复。队伍组合池会按签名再次去重。

## 队伍求解

### 成员角色与主控

`team.ts` 把职业为“增幅”或“赋予”的成员视为辅助（`isSupport`），其余视为输出；破坏型角色当前仍按纯输出参与，未单独建立破韧贡献模型。`mainCharacterId` 取队伍中第一名非辅助成员；没有非辅助成员时取第一名成员。`mainOnly` 的增益只作用于该主控成员。

### 坐标下降顺序

`solveTeam` 的流程是：

1. 统一 `targetLevel = max(requests[].level)`，为每个请求写入该 `targetLevel`。之后每名成员按自己的等级计算防御基数与等级压制，但共享同一目标等级。
2. 对每名成员独立调用一次 `optimize`（默认评分），记录首选候选作为初始 `builds`。
3. 稳定排序成员，使辅助排在前面，其余保持原顺序。按该顺序逐名重新优化：把其余成员的当前首选候选固定为 `fixed`，用 `makeScorer` 构造的团队评分器重新 `optimize` 该成员，并把新的首选候选写回 `builds`。
4. 只进行这一轮。已固定的成员不会因为后面成员的变化再次重算；当前模型下不迭代收敛。

这是“辅助先定、输出再吃拐力”的一轮坐标下降，不是联合搜索，也不保证在候选空间上收敛到最优。

### 团队评分器

`makeScorer` 计算一个候选对全队的估计贡献。对固定成员先取 `opsFor`（数据与手写团队增益、套装/灵子团队效果），经条件策略过滤并用 `dedupeSetOps` 保证同名套装的团队效果只由一名成员提供。候选的团队增益来自 `supportOps(...)`，同样经过条件策略：

- 若某个 `setId` 已被固定成员的非排除团队增益占用，候选不会重复贡献同名套装的团队效果；
- `selfOnly` 只作用于来源本人，不加入对其他成员的贡献；
- `selfApplied` 表示该效果已经存在于来源本人 raw 中，只向队友传播，不给本人叠加。

评分器同时计算三个量：

- `total`：固定成员的伤害（各自 raw 加上其来源团队增益与候选的团队贡献）再加候选本人伤害；
- `personal`：候选本人的伤害（其 raw 加上固定成员与自身的团队增益）；
- `recharge = raw[105]`（能量回复相关原始值）与 `capRatio`（显式属性阈值拐力的完成度，`supportCapRatio`）。

编码键按“阈值上限 → 团队贡献 → 充能 → 个人输出”的优先序加权：

```text
非辅助： total + recharge × 1e-3
辅助：   capRatio × 1e15
       + max(0, total − personal) × 1e4
       + recharge × 1e3
       + personal × 1e-3
       + (ownElementFit − offElementWaste) × 1e-2
```

辅助的末端项是自身元素契合度的平局裁决：`ownElementFit` 与 `offElementWaste` 只统计候选面板中与自身主/副元素一致或不一致的元素增伤。这是因为饰品位元素主属性只影响自身、不进入团队传播，不能按主输出元素来偏好辅助装备。未实现显式阈值拐力的角色 `capRatio` 为 1。阈值定义见[属性与面板](../model/attributes.md#属性阈值与动态成长)，各角色的阈值见其角色页（入口：[角色目录](../model/character-mechanics.md#角色目录)）。

这些权重用数量级编码了优先序，但不是对任意取值都成立的严格字典序；改动上限、贡献或充能量级时要重新评估权重。无论评分键是什么，`scorer.display` 返回 `total`，候选的 `teamScore` 始终是实际队伍总伤害，界面不会把编码键当作展示值。

### 团队组合池与前 5 套

坐标下降结束后，对每个成员构造候选池：

- 多人队伍：`candidates + diverse`，按 `signature` 去重（先到者保留）；
- 单人队伍：只使用 `candidates`，不加入 `diverse`。

对各成员候选池做完整笛卡尔积，每套组合用 `teamDamage` 重算全队总伤害，按伤害降序排序（同分时保持遍历顺序），取前 5 套。`enumerateSolutions` 只把进入前 5 的组合交给 `materializeSolution`，不会为全部组合创建完整结果。

`materializeSolution` 对每套方案执行：

- 用该方案自己的成员候选重新计算 `opsByMember`，再次做套装去重；
- 对每名成员以该候选自己的 `rawStats` 为起点，应用该方案的队友增益，重算 `stats`、`components`、`rawStats`、`baseRawStats`、`comboRawStats`、`comboBuffs`、`teamBuffs` 与 `combos`；
- 用该方案自己的数据计算 `buffedDamage` 与 `teamScore`。

`baseStats` 保留局外面板；`baseRawStats` 是“自身来源且对自身生效、排除其他成员”的 raw（用该成员 `opsByMember[index].filter(op => !op.selfApplied)` 重新生成），`rawStats` 才是应用全队增益后的 raw。不能把最优候选或预队伍 raw 复用到其他方案。`solutions` 是排序与展示的唯一来源；`TeamSolveResponse.members` 只是每名成员自己的 `OptimizeResponse`、已应用增益的 `buffedDamage`、`teamBuffs` 与 `providedBuffs` 的摘要，供兼容与进度/错误信息使用。`teamDamage` 等于 `solutions[0]?.damage`。

`solveTeam` 还会对每名成员 `result.candidates` 里的所有候选（不限于最终方案中的成员）用协调后的队伍增益原地补写 `stats`、`rawStats`、`teamBuffs`、`combos` 等字段；每个候选仍从自己的 raw 出发。界面在显示队伍方案时只读取 `solutions`，这些补写不会改变 `solutions` 的顺序。

没有满足当前设置（例如开启强制四件套但没有可行四件套）的候选时，`solveTeam` 抛出“角色「…」没有满足当前设置的四件套搭配方案”；直接调用 `optimize` 则返回空的 `candidates`。

## 自定义循环评分

`TeamSolveRequest.customRotation` 去空白后非空时，`solveTeam` 调用 `buildCustomRotationCharacters(dataset, requests, trimmed)`，为每名成员生成评分克隆。克隆只替换 `rotation` 并设置 `combos: []`，其余角色字段不变；该克隆用于：

- 初始求解与坐标下降中的 `optimize(..., scoreCharacter)`；单成员队伍的快速路径同样传入克隆；
- `makeScorer` 中固定成员与候选的 `scoreFast`、`teamDamage` 与 `enumerateSolutions` 的队伍总伤害排序；
- `materializeSolution` 中每名成员的 `scoreFast` / `damageOf`、`components` 与 `teamScore`；`solveTeam` 对结果候选的补写也使用同一克隆。

因此 `candidate.score`（队伍排序编码）、`buffedDamage`、`teamScore` 与 `components` 反映自定义循环的静态份额；`comboDamage` 生成的 `candidate.combos`、技能明细和面板仍然按原始角色与数据集连招计算。没有自定义循环（字段缺省、空串或纯空白）时完全沿用数据集自带的 `Rotation` 份额表。

### 份额如何推导

1. 用 `normalizeRotation(party, notation)` 解析并规范化循环，只取规范化后的动作序列；语法错误、角色不支持、重复角色、切换/闪避冷却错误都会在搜索开始前抛出，不会静默回退。`^`、口径、停时窗和动态 buff 覆盖不参与份额计算。
2. 用 `rotationDamageCombos(character)` 把动作映射到连招，并用 `rotationActionResources(actions, characters, grades)` 模拟全部角色的印记、业火、鬼手与超限资源。
3. 每个动作的权重由三部分组成：当前技能等级下的连招基础倍率、该连招在当前定弦下已生效的 `gradeBonuses` 加成（加法档加到基础倍率上，`factorPercent` 档按乘算处理）、以及当前动作前持有印记已满足的 `kind: 'multiplier'` 条件倍率（优先取 upgraded 分支）。资源模拟产生鬼手协同或超限时，按结果追加对应权重（例如源千代普攻第 3/4/5 段的鬼手复制体，按 `ghostCount / 该段复制体数` 缩放）和超限组件。
4. 常规权重按 `category + basis` 聚合，按固定类别顺序（普攻、重击、星鸣技、星决技、星携技）和 `basis` 排序。`nominal` 等于所有常规权重的合计（循环内该成员的实际倍率合计，已含技能等级与定弦加成），常规 `share = 权重 / nominal`，合计为 1；元素占比按命中连招的实际元素权重混合归一。超限组件单独追加：`share = 0`、`basis = 'ATK'`、`overloadMarks = 超限次数`，评分时按 `40 × overloadMarks` 计入，和默认份额表的超限口径一致；`rotation.marks` 也写入该次数。
5. 克隆的 `combos: []` 关闭了类别级 `gradeMultiplierFactor` 的重复施加：逐动作倍率已经包含定弦加成。`nominal` 是该成员在当前循环中的实际倍率合计，不等于默认份额表的 3000；界面“伤害构成”的说明也按循环内倍率合计展示。循环中未出场的成员没有常规权重，`nominal = 0` 且 `components` 为空，因而没有个人伤害份额（团队拐力仍按请求计算）。

自定义循环是排序时的**静态**假设：装备不改变循环倍率分布，动态 buff 覆盖、`^` 破坏窗口与停时也不进入权重。请求中的 `mode`、`breakBurst` 与条件 buff 策略仍照常作用于面板和 buff 计入；它们与份额推导是两件事。真正按动作序列重放覆盖、停时和破坏窗口的是[循环战斗](architecture.md#结果与循环试算)的 `computeRotationCombat`，其输出不参与五套方案排序。

## 性能与不变量

修改求解器时保持以下约束：

- 主循环只做定长数组加法与标量评分；不得为每个组合创建对象、数组或闭包。需要保留的只有 Top-100 与四件套 seed 的快照。
- 元素预筛必须同时检查主属性、`entries[].attrs` 与 `entries[].effects`，且保留没有任何元素增伤的部件。
- 每个可行的四件套都要在 `diverse` 中保留最佳 seed；队伍组合池必须包含 `candidates` 与 `diverse` 的并集并按签名去重。单人结果只用 `candidates`。
- Top-100 与 `bestFourPiece` 的同分规则保持“先遍历者优先”，使相同数据下的结果可复现。
- 任何改变评分公式的修改，必须同时检查 `scoreFast`、`damageOf` 与队伍评分器中的 `total` / `personal` 口径，并补充或更新回归测试（见[测试策略](testing.md)）。
- 文章开头的“启发式”限定必须保留：`Top-100`、签名去重、坐标下降与至多 5 套输出都是近似与截断，不得在文档或注释里写成全局最优。
- 词条等级打包依赖 ≤24 张词条表与 ≤15 的等级上限；`forceFourPiece`、套装计数缓存与 Top-100 的并列规则都是算法约束，不是可随意替换的实现细节。
- 进度回调按 20,000 次组合一次；`combos` 报告过滤后的组合总数，含被跳过的组合。
- 自定义循环只替换评分权重，不绕过 Top-100、签名去重、四件套 `diverse`、一轮坐标下降或每套方案从自身 raw 物化的约束；它仍是启发式搜索，不得宣称全局最优。
- 评分克隆必须保持 `combos: []`、`nominal = regularTotal`（常规权重合计），且不得把动态 buff 覆盖率、`^` 破坏窗口或停时混入排序份额；空白表达式沿用默认份额，非法表达式必须报错。份额中的定弦加成来自当前定弦、逐动作的连招数据与技能等级，改动这些输入时要同步 `rotationScoring.test.ts`、`rotationTimeline.test.ts` 与 `rotationCombat.test.ts`。

相关文档：[架构与数据流](architecture.md)、[应用数据接口](data-interface.md)、[循环、评分与排序](../model/scoring.md)、[装备与套装](../model/equipment.md)、[已知限制](../reference/limitations.md)。
