# 测试策略

测试用 Vitest 5 运行，位于 `src/model/`，覆盖数值模型、求解器、循环排轴、自定义循环评分、运行时数据校验与 Worker 请求校验。测试是回归保护与实现契约的锁，不是对游戏内结果的实测证明；它也不追求穷尽所有输入组合。

## 运行方式

要求 Node.js 22.12+ 与 pnpm 10+（仓库锁定 pnpm 11.28.5）。

```bash
pnpm test                                              # 全部测试（vitest run）
pnpm exec vitest run src/model/rotationTimeline.test.ts # 只跑一个文件
pnpm typecheck                                         # TypeScript 检查
pnpm build                                             # 类型检查 + 生产构建
pnpm docs:check                                        # 文档检查
```

当前基线是 8 个测试文件、205 个用例全部通过，整套在本机约十余秒。`rotationCombat.test.ts`、`rotationTimeline.test.ts` 的全角色基础伤害用例与 `rotationScoring.test.ts` 的求解用例会调用真实 `solveTeam`，在 `pnpm test` 中占大部分时间，并显式设置了 120 秒超时；减少用例时间不应以跳过这些求解为代价。用例数会随回归补充变化，以 `pnpm test` 输出为准。

GitHub Pages 工作流在构建任务中依次运行 `pnpm docs:check`、`pnpm test`，再用 `GITHUB_PAGES=true pnpm build` 构建（`tsc -b` 会包含类型检查）；任何失败都会阻止部署。`pnpm typecheck` 与 `pnpm docs:check` 同样是提交前的门禁。

## 测试文件与职责

| 文件 | 用例数 | 覆盖重点 |
| --- | --- | --- |
| [src/model/model.test.ts](../../src/model/model.test.ts) | 101 | 面板属性、技能等级、技能附带效果、目标防御、数据范围、装备属性、技能倍率与印记、乘区、优化器与队伍求解、buff 标签、条件 buff 策略、架势破坏、三阶面板、治疗套装。 |
| [src/model/security.test.ts](../../src/model/security.test.ts) | 12 | 数据集运行时校验与 Worker 请求校验的接受/拒绝边界。 |
| [src/model/rotationTimeline.test.ts](../../src/model/rotationTimeline.test.ts) | 17 | 循环表达式解析、规范化、三口径时间轴、冷却校验、切换不打断、闪避残留、`^` 破坏窗口与停时，以及全部 24 名角色的基础动作布局与正伤害通路。 |
| [src/model/rotationScoring.test.ts](../../src/model/rotationScoring.test.ts) | 7 | 自定义循环评分：动作倍率推导、组件份额、印记折算超限、按自定义循环求解、混合编队与非法表达式。 |
| [src/model/rotationCombat.test.ts](../../src/model/rotationCombat.test.ts) | 11 | 按方案配装的逐动作伤害、动态 buff 覆盖、逐伤害段破韧覆盖、破坏窗口、共享印记、趁胜追击、印记/业火资源与循环回归值。 |
| [src/model/rotationMarks.test.ts](../../src/model/rotationMarks.test.ts) | 55 | 全角色印记规则、共享/隔离印记池、五种印记的上限与溢出、状态、超限与资源断言。 |
| [src/model/rotationResourceData.test.ts](../../src/model/rotationResourceData.test.ts) | 1 | 24 名角色的资源分类数量与结构。 |
| [src/model/rotationFormData.test.ts](../../src/model/rotationFormData.test.ts) | 1 | 全角色形态账本的数量与账本字段。 |

八个测试文件都直接导入 `public/data/dataset.json` 作为夹具，因此它们同时验证“当前发布数据”与模型代码；数据更新会直接影响回归值，需要按下方流程处理。

## 各组测试锁定什么

### 数值面板与装备

- **角色面板**：复现固定样本（如寒悠悠 Lv100、12 阶星赐、定弦 0 的攻/生/超限强度），灵子固定属性与星级、元素触发条件的开关、星赐累计技能等级、`rankLimit` 9 与 12 的区别、定弦属性不重复计入。
- **技能等级**：每个主动技能使用自己的等级（普攻/重击/跃击共用普攻等级，其余各自独立），并覆盖缺少 `skillLevels` 数据时的回退路径。
- **目标防御**：`targetDefense(60/90/100)` 分别为 800/950/1000；低等级攻击高等级目标按 `0.96^差值` 压制，反向为 1。
- **数据范围**：只包含四/五星灵子与五星装备；部位名为头饰/手饰；每件装备只保留词条最终等级；同名跨装备等级累加并只在 Lv10 起触发额外被动；全部技能倍率与文本总量一致。
- **三阶面板与通用增伤**：局外百分比先于战斗内百分比；装备主属性攻击百分比进入局外池；通用增伤不能在属性层重复乘算（除以 100 的尺度回归）。

### 技能连招与伤害

- 源千代普攻五段、鬼手协同独立行、定弦 6 仅加成第三/四/五段；阿比重击拆成基础/第二型/第三型；混色与满印记条件伤害按各印记元素结算；印记每枚按 40% 攻击力与对应属性。
- 定弦倍率只作用于指定形态；`gradeBonuses` 的加法/乘算/flat 展示与 `comboDamage` 的分段格式、满印记格式一致；`hitParts` 存在与缺失（回退显示总倍率）两种路径。
- 印记生成类型、超限会心期望、条件文案按技能等级替换；`combo.note` 中的“定弦 N”分句按所选 `grade` 过滤。
- 乘区一览把通用增伤合并为一项、属性增伤合并为一项，总和为零的行被过滤；单人时自身来源的团队增益留在“自身”列；敌方易伤不会重复生成自身属性。

### 优化器与队伍

`describe('optimizer')` 覆盖：强制四件套只作用于标记成员、五条不同套装签名、定弦传入单人与队伍技能明细、错误元素装备被排除而中性部件保留、每个可行四件套都进入队伍候选池、辅助增益同时作用于输出与辅助、共享最高目标等级、同名队伍套装只计一次、全属性增益进入全属性/无属性通道、阈值与 Lv11 手写拐力、减防按实际防御、定弦减防不重复计入本人、`selfApplied` 只传播一次、佩佩与璐璐卡的条件减防、按当前技能等级显示的定弦 buff 卡片、伤害构成占比按自身组件归一化、每个方案候选从自身 raw 重算等。

### Buff 标签与条件策略

- 标签：可永续、常驻、条件、覆盖率、短时触发、入场、失衡短/长、目标减益；星决技只在唯一触发时得到 `星决（Ns）`；重击/精准防御/完美招架优先为条件；治疗与召唤物按对应技能 CD 推断；依赖型触发用授予/引爆它的技能 CD；无法判断时不显示标签。
- 条件策略：默认不计黄色 buff；`includeConditionalBuffs` 显式开启后仅勾选的 key 按全覆盖计入；`stable` 强制排除；面板、优化器、队伍路径与技能明细口径一致；手写团队增益同样被门控；`break-short` 被选中后按 100% 覆盖。
- 静态选项列表只来自角色、灵子与定弦的静态 buff 与预览团队增益，不读取求解结果；数值随面板变化的 key 在预览与解算间保持稳定；同一 profile 的多个元素行有不同 key；共享套装中先到者被排除时，另一名成员的已选副本仍能生效。
- 架势破坏：基础破韧易伤 ×1.5；11 秒窗口覆盖率；技能明细与团队技能明细按 100% 覆盖而装备结算保留窗口覆盖；关闭时仍列出失衡 buff 但不计入。
- 治疗套装：愈伤的慈悲传播到受治疗角色；无治疗能力的角色/灵子不保留治疗触发 buff。

### 数据与请求校验

`security.test.ts` 覆盖：生产数据原样通过；未知扩展字段被允许；缺字段/错类型报错带路径；重复 id、未知 stat、非有限数被拒绝；引用完整性（灵子、词条表、套装）被检查；集合与字符串上限；畸形效果/连招；合法单人与队伍请求通过且未知字段被剥离；`includeConditionalBuffs`/`fullCoverageBuffKeys` 的校验；队伍请求的 `customRotation` 只接受 1–512 字符的字符串，空串、超长与非字符串被拒绝并带 `customRotation` 路径；非法请求在进入求解前被拒绝；队伍人数上限与空队伍拒绝。

### 循环排轴、自定义评分与循环战斗

`rotationTimeline.test.ts` 锁定：

- 示例 `e|3ez|2eara|1raaaeszaaa`（编队 1=源千代、2=诺诺、3=璐璐卡）规范化为 `e |3 e z x |2 x e z r z |1 x r a1 a2 a3 e s z a1 a2 a3`，共 20 个动作、3 个自动 `x`、2 个 `a→z`。
- 三口径总帧数：`full=1880`、`interrupt=1809`、`dodge=1746`；`full` 的停时窗与 `pausedFrames=319`、`gameFrames=1561`。
- `interrupt` 下各动作的实际起点、取消点与节省帧数；`dodge` 在 `|2z3s` 中比 `interrupt` 早 11 帧；示例中 `s` 在 `full` 从 1575 帧开始、`interrupt` 为 1504，`dodge` 因源千代 `e` 的 `dodgeCancelFrom=23` 提前到 1441 并提前 63 帧结束上一动作。
- 源千代闪避后保留普攻连段、诺诺/璐璐卡重置；6 弦下源千代的 `e`/满蓄 `z2`/`r` 后紧接普攻从 `a3` 起（0 弦仍从 `a1`，并覆盖 1/2/6 弦门槛与 `e a1` 报错）；诺诺 `e`/`r` 后紧接的 `a` 转为派生 `z`；显式段号与非法输入（越界段、原地切换、`q`）报错。
- 切换不打断的 `switchSafe` 重叠、切换冷却（24 帧）与闪避充能（3 次、60 帧冷却、72 帧链间隔）；闪避残留：`zs` 的 `dodge` 为 216 帧而 `full/interrupt` 为 246 帧，`ezs` 为 256 对 286 帧；源千代 `es` 的 `dodge` 为 86 帧而 `full/interrupt` 为 116 帧，`e` 的 `dodgeCancelFrom=23` 使 `s` 从 23 帧开始并提前 63 帧。加入该窗口后 `ssses` 在 `dodge` 口径下会因第 5 个动作 `s` 的闪避冷却报错（`full` 仍合法）。
- 带 `^` 的示例：`breaks=[3]`，`full` 的破坏窗口 `[195,1022]`，`interrupt`/`dodge` 为 `[195,1117]`；无 `^` 时窗口为空。
- 停时窗：源千代 `r` 两段共 152 帧、`x` 60 帧；诺诺 `r` 75 帧、`x` 32 帧；璐璐卡 `r` 162 帧；无停时动作的 `pausedFrames=0`。
- 对 `dataset.characters` 的全部 24 名角色检查：`ROTATION_SUPPORTED_IDS` 与数据集角色集合一致；`aerxzs` 可规范化并生成三口径动作；普攻与重击伤害连招可准备（没有重击连招的 103002 以空 `heavy` 表示；全部角色使用 `rotationActionData` 的逐段实际普攻倍率，Σstage Lv12=合并值；109002 有六段（`10900202#P0` 与 `#P1` 分别为第 2、3 段）、合计 926.1%）；对每人以基础表达式 `aerxzs`（规范化为 `a1 e r x z s`）重放时 `full` 口径的循环总伤为有限正数。

`rotationScoring.test.ts` 锁定自定义循环评分的构造与求解接通：

- 所有角色的普攻伤害行都有正的 Lv12 倍率。
- 源千代 `e z` 生成 `重击` 与 `星鸣技` 两个常规组件，份额合计为 1、元素为暗、没有超限组件；评分用 `Character` 克隆的 `combos` 为空，因此不会再叠加类别级定弦因子。
- 诺诺 `e e r` 的资源模拟得到 1 次超限（消耗 2 枚地印记），`超限` 组件的 `overloadMarks` 为 1、元素为地。
- 以 `e` 自定义循环求解 `107001` 时，解的总伤害与成员的 `buffedDamage` 一致，伤害构成只含 `星鸣技`，`teamDamage` 与解一致。
- 混合编队 `[104001, 101007]` 配合 `e|2e` 时，派生时序的角色也进入求解，所有成员都有非空且类别为 `星鸣技` 的组件。
- 非法循环 `q` 让 `solveTeam` 抛出错误，而不是静默回落到默认份额。

这些用例验证选择与求解链路和结构约束，不锁定“自定义循环下某套装备必为最优”的全量金值；动态 buff 覆盖、`^` 与停时按设计不进入排序权重（见[求解器设计](optimizer.md#自定义循环评分)）。

`rotationCombat.test.ts` 锁定：三角色定弦 6、无灵子、`mode: 'max'`、`includeConditionalBuffs: false` 的同一份 `solutions[0]` 配装下，示例的 `Math.round(totalDamage)` 为 `full=1828169`、`interrupt=1904389`、`dodge=1976914`；带 `^` 的示例为 `full=1962799`、`interrupt=2051359`（含共享印记与趁胜追击），并检查逐段加权破坏覆盖（动作 4/8 为 1，动作 9 为 0.4，动作 10 为 0）。动作 9 的 9 段为 `[40%, 20%×8]`，覆盖前 3 段（`covered = [true,true,true,false,...]`），加权 80/200 = 0.4；这与动作级窗口重叠的 0.5849 不同。另一项测试用 `e |2 e z ^ e` 验证共享 1 层「趁胜追击」只让破坏窗内的非超限伤害 +10%，以及破坏窗口结束（架势槽恢复）后层数清零。6 弦示例的 `full` 总帧数为 2062、`interrupt` 为 1991、`dodge` 为 1928（319 帧停时、`full` 1743 游戏帧），规范化后为 `e |3 e z x |2 x e z r z |1 x r a3 a4 a5 e s z a3 a4 a5`。还检查源千代 `eaaaa`（规范化为 `e a3 a4 a5 a1`）的业火与鬼手部分次数、璐璐卡 `|3z2 r` 水→超限与 `|3r r` 冰→超限、`zs` 与 `ezs` 的 `full/dodge` 伤害相等（53962、94879）。这些数值同时依赖数据集、优化器选出的最优候选与伤害公式，任一层变动都可能使它们变化。

## 数值回归测试

数值测试有两类断言，应分别对待：

1. **规则断言**：例如三阶段公式、1000 防御、0.96^差值、40% 每枚印记、1.5 倍破韧易伤、Lv11 上限。这类断言直接对应[数值模型](../model/assumptions.md)中的规则，规则改变时必须按新规则改写，不能只改数字。
2. **金值断言**：例如整队求解后的循环总伤、四件套候选数、标签文本。这类值用于发现非预期漂移，不是独立真理；重算前应先定位是哪一层变化导致。

修改数值模型、数据或优化策略时：

- 先从公式或数据推导期望变化，写下一眼能核对的中间量（乘区因子、覆盖率、基线伤害），再决定是新增断言还是更新现有金值。
- 至少覆盖受影响的最小函数与一条端到端路径。常见成对路径：`scoreFast` 与 `damageOf`、`optimize` 与 `team`、单角色与三人队伍、装备面板与技能明细、`breakBurst` 开与关、`max` 与 `stable`、条件 buff 选与不选、`solutions[0]` 与非首位方案、默认份额与自定义循环评分。
- 先运行受影响测试文件定位，再跑全量 `pnpm test`、`pnpm typecheck`、`pnpm build`；文档改动另跑 `pnpm docs:check`。
- 无法解释为何变化的金值不能直接接受；在 PR/提交说明里写清变化原因、影响范围与验证方式，并按[文档写作规范](documentation-style.md)同步文档与 `CHANGELOG.md`。
- 只更新金值而不补充规则覆盖，会把回归保护变成“实现现在是什么就是什么”；规则断言缺失时优先补上。

## 循环排轴改动的验证

循环排轴的动作帧数、允许窗、停时与冷却数据集中存放在 `public/data/actiondata.json` 的 `roster` 段（`src/model/rotationRoster.ts` 的 `ROTATION_ROSTER_DATA` 是类型化视图）；`rotationTimeline.ts` 只负责规范化、三口径布局与冷却校验，不得维护第二份动作表。`actiondata.json` 中经审核的既有帧值与动作配置不得改动；修改时必须同时：

- 更新或新增 `rotationTimeline.test.ts` 的规范化、起始帧、总帧数、冷却/取消/停时或新机制断言；新增角色或改动回退逻辑时，保证 24 名角色的基础用例仍通过；
- 评估 `rotationCombat.test.ts` 的总伤、破坏覆盖与资源断言，并解释变化；
- 若改动影响自定义循环的倍率或资源推导，同步 `rotationScoring.test.ts` 的组件、份额、标记与非法表达式断言；
- 更新[循环、评分与排序](../model/scoring.md)、[角色机制](../model/character-mechanics.md)（含相关角色页）、[求解器设计](optimizer.md#自定义循环评分)与[已知限制](../reference/limitations.md)中的对应说明；
- 保持“未建模的能力不隐含计入”的边界（见[已知限制](../reference/limitations.md)）。

时间轴断言按帧比较（整数），伤害断言通常比较 `Math.round` 后的整值或用 `toBeCloseTo`；不要在不必要时降低精度来“通过”。

## 界面与手工回归

仓库没有自动化的浏览器/组件测试。界面改动需手工验证一组最小路径：

- 初始三格为空；无角色时灵子下拉为“请选择角色”；空槽首次点击、已占用其他槽首次点击、当前槽再次点击分别符合[界面约定](ui-conventions.md)。
- 选择角色后默认灵子、升星与等级/定弦控件可用；求解期间左侧整体禁用，进度与按钮文案变化。
- 目标页头随最高已选等级变化；求解完成后输入与结果头像分别只改 `activeSlot` 与 `resultSlot`。
- 结果区方案排序、默认仅首套展开、折叠/展开交互、五项详情、属性差值、自身装备/队友拐力/提供拐力分栏与跑马灯。
- 条件 buff 开关与静态列表、强制四件套只影响对应槽位；评分模式、架势破坏与自定义循环为全局设置，切换角色不改变它们。
- 自定义循环初始为空；修改会清空队伍结果、标脏并关闭循环弹窗，但不清空槽位设置与各槽位已保存的单角色结果；求解使用去空白后的表达式，非法表达式在求解按钮下显示错误且不静默回退。
- 循环弹窗默认隐藏；全局未填写自定义循环时输入为空，填写后预填同一表达式；三个口径可切换、错误提示与关闭方式（关闭按钮、Esc、点击遮罩）正常；全部 24 名角色可选，重复角色与越界段号等报错；窄屏下表格可横向滚动。
- 窗口宽度跨过 1000 像素时求解完成的滚动目标不同；启用“减少动态效果”时无动画。

这些检查目前只能靠人工执行，因此涉及界面的改动应在 PR 描述中列出已手工验证的条目。

## 当前测试的边界

- 没有覆盖率门槛、快照测试或属性模糊测试；测试用例是按规则与边界案例挑选的样本。
- 没有真实浏览器、可访问性树、拖拽、键盘焦点的自动化断言；界面仅人工验证。
- 数据范围、部位名称、Lv11 手写数值等由数据测试锁定。数据更新后若某个测试失败，先判断是数据预期变化还是代码/测试过时，不要直接覆盖期望值。
- 循环排轴的数据覆盖全部 24 名角色：动作、命中帧、形态与资源分别由 `public/data/actiondata.json` 的 `roster`、`hitFrames`、`actualNormal`、`actualHeavyStages`、`exactFormCombos`、`approximateForms`、`markElements`、`markAuditEvents`、`resourceClasses`、`formAudit` 等段提供（`rotationRoster.ts`、`rotationActionData.ts`、`rotationFormData.ts`、`rotationExactFormData.ts`、`rotationMarkRules.ts` 等为类型化视图），各角色仍存在的近似见其角色页与[已知限制](../reference/limitations.md#循环排轴的近似)。`actionData.test.ts` 校验 JSON 契约与去重引用；`rotationMarks.test.ts` / `rotationTimeline.test.ts` / `rotationCombat.test.ts` 锁定 105 条印记事件审计账本、取消窗、形态切换、共享/隔离印记池、每种印记上限 5 与当行动溢出量等样本。数据推断值不代表已获游戏内实测验证。生成与导出流程见[循环排轴数据生成与校验](actiondata-generation.md)。
- 自定义循环评分用例覆盖全部角色普攻倍率、循环权重推导、资源驱动超限、派生形态评分、混合编队求解与非法输入拒绝；没有对全部 24 名角色逐一做自定义循环求解或金值回归。
- 文本推断型 buff 标签与手写团队增益以样本覆盖为主，特殊机制仍可能遗漏；遗漏应写入[已知限制](../reference/limitations.md)或补充用例。

相关文档：[数值模型](../model/assumptions.md)、[求解器设计](optimizer.md)、[应用数据接口](data-interface.md)、[界面约定](ui-conventions.md)、[文档写作规范](documentation-style.md)。
