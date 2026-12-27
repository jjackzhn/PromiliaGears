# PromiliaGears 开发与维护指南

本文件面向编码代理与维护者，规定操作边界、关键不变量和完成标准。具体规则以 `docs/` 中的权威文档为准；处理任务时按需阅读，不必一次加载全部文档。

## 权威文档索引

- 数值规则：`docs/model/assumptions.md`、`attributes.md`、`damage.md`、`buffs.md`、`equipment.md`、`scoring.md`、`character-mechanics.md`（角色目录与团队机制）与 `characters/<id>.md` 角色页
- 实现与接口：`docs/development/architecture.md`、`optimizer.md`、`data-interface.md`、`testing.md`、`ui-conventions.md`
- 文档维护：`docs/development/documentation-style.md`
- 数据结构、术语、限制：`docs/reference/data-schema.md`、`glossary.md`、`limitations.md`
- 用户文档：`docs/guide/`
- 文档总览：`docs/README.md`

## 环境与命令

Node.js 22.12+、pnpm 10+（当前锁定 pnpm 11.28.5；Vite 8 / Vitest 5 需要 Node 22.12+）。

```bash
pnpm install
pnpm dev         # 本地开发，默认 http://localhost:5173
pnpm test        # 数值、数据、优化器、循环排轴与安全测试
pnpm typecheck   # TypeScript 类型检查
pnpm build       # 生产构建到 dist/
pnpm docs:check  # 文档格式、链接锚点与公开信息边界检查
```

`pnpm docs:check` 应与测试、类型检查一同视为提交前的必跑项。CI 也会执行同一检查。

## 项目结构

```text
src/
  model/      纯数值模型与求解器（stats、loadout、optimize、team、rotation* 等）
  worker/     求解 Web Worker
  App.tsx     页面状态与结果视图
  RotationTimelinePanel.tsx 循环排轴弹窗
public/data/dataset.json     应用运行所用的公开数据快照
docs/         公开文档（guide / model / development / research / reference）
tools/        仓库辅助脚本（含文档检查）
.github/workflows/pages.yml  测试、构建并部署 GitHub Pages
```

模块职责与数据流见 `docs/development/architecture.md`。

## 硬性不变量

### 数值模型

- 伤害与面板公式的权威说明在 `docs/model/`。修改公式时必须同步该处、回归测试与相关说明。
- 三阶攻防生必须分层：`11001/11003/11005` 是局外百分比，`1001/1003/1005` 是战斗内百分比，`2001/2003/2005` 是第二阶固定值。不要把局外与战斗内百分比相加进同一个分母。
- 技能乘区、条件倍率、定弦倍率只能作用于对应形态；所有 `comboDamage`、`scoreFast`、`damageOf` 调用必须传对应成员的技能等级、`grade` 与目标等级。不得用 `.at(-1)` 的 Lv12 数据代替当前技能等级；手写 `SUPPORT_PROFILES` 也按 Lv11 取值。
- 属性/元素筛选必须同时检查装备的 main、entry.attrs 与 entry.effects；带有任何错误元素增伤的部件排除，完全不含元素增伤的部件保留。
- 减防效果必须按 `EXTRA.enemyDef` 进入实际防御公式，不能近似为易伤。
- 增益标签由 `src/model/buffTags.ts` 统一分类。黄色标签（条件 / 覆盖率 / 星决 / 失衡短时）在未选择时不得计入；`includeConditionalBuffs` 缺省保持旧 API 行为，`stable` 模式下强制不计。必须在 `stats`、`loadout`、`optimize`、`team` 所有相关入口一致执行。
- 每个 `BuffOp` 的作用域必须明确：`selfApplied` 只向队友传播，`selfOnly` 只作用于本人，`mainOnly` 只作用于主控。修改团队结算时同步检查 `makeScorer`、`materializeSolution`、`solveTeam` 三条路径。
- 求解器是启发式候选搜索，禁止宣称或暗示“数学全局最优”。Top-K、去重、四件套候选、性能约束见 `docs/development/optimizer.md`。
- 循环排轴的 60fps 帧数据、`ready`、三口径、切换不打断、冷却、停时、印记/业火规则以 `docs/model/character-mechanics.md`、`docs/model/scoring.md` 与各角色页 `docs/model/characters/<id>.md` 为准。修改时间轴数据必须同步 `rotationTimeline.test.ts`、`rotationCombat.test.ts` 与相关文档。
- 循环排轴的客户端数据统一存放在 `public/data/actiondata.json`，字段契约见 `docs/reference/actiondata-schema.md`，生成与校验流程见 `docs/development/actiondata-generation.md`。`rotationRoster.ts`、`rotationActionData.ts`、`rotationExactFormData.ts`、`rotationHitFrames.ts`、`rotationMarkRules.ts`（纯数据部分）、`rotationResourceData.ts`、`rotationFormData.ts` 与 `rotationTimeline.ts` 的常量只是该 JSON 的类型化视图，不得在 TypeScript 里再维护一份相同数字。`actualNormal` 不得重新加入与 dataset 重复的 104001 五段，`actualHeavyStages` 与 dataset `-heavy` 相同的档位必须写 `{ datasetCombo }` 引用。改动 JSON 后必须同步角色页、`limitations.md` 等人类可读文档，并运行 `actionData.test.ts`、`pnpm docs:check` 与外部数据工具仓的 `validate_actiondata.py`。
- 循环时间轴覆盖数据集全部角色：`public/data/actiondata.json` 的 `roster` 段是 24 人动作数据的唯一来源（`rotationRoster.ts` 为类型化视图），`rotationTimeline.ts` 只负责规范化与布局。其中既有的帧值与动作配置不得改动；各角色的近似帧值、普攻实际分段（含夏儿 `10900202#P0` / `#P1` 的第 2、3 段）与缺失探询的机制必须在 `docs/reference/limitations.md` 或角色页如实列为近似。
- 自定义循环评分（`src/model/rotationScoring.ts`）在请求带 `TeamSolveRequest.customRotation` 时按规范化后的 full 动作序列推导各成员静态份额：逐动作倍率已含技能等级与定弦加成，因此评分用克隆 `Character` 的 `combos: []` 关闭类别级 `gradeMultiplierFactor`；超限/鬼手出自现有资源模拟。不得把动态 buff 覆盖、`^` 破坏窗口或停时混入排序权重，也不得让空表达式绕过默认 3000% 份额。`optimize` 的评分克隆（第五参 `scoreCharacter`）只用于 `scoreFast`/`damageOf`，技能明细与面板仍用原始角色。
- 自定义循环是全局设置（App 根级 `customRotation`，不属于 `TeamSlotState`）；详细设置输入框 `#custom-rotation-input` 默认空，去空白后的表达式变化时清空 `teamResult`、逐槽 `result` 并标脏，求解时传输去空白后的表达式；`RotationTimelinePanel` 的 `initialNotation` 预填同一表达式。留空时沿用原份额表。
- 不得在文档、注释或变量名中把建模假设、基于客户端表的推断写成已经过游戏内实测验证的结论；证据等级见 `docs/model/assumptions.md`。

### UI 与交互

- 输入区 `activeSlot` 与结果区 `resultSlot` 解耦；点击输入头像只切换编辑对象，点击结果头像只切换展示队员。
- 初始队伍为空；槽位点击、角色选择框、禁用状态、默认展开规则、结果卡顺序、提示文案均以 `docs/development/ui-conventions.md` 为准。
- 评分模式、「计算架势破坏期间爆发」与「自定义循环」是全局设置；「强制四件套」与「计入条件buff」按角色槽位保存。不要把全局设置放进 `TeamSlotState`。
- 结果卡上的百分比占比按当前展示角色自己的 `components` 归一化；总伤害分数 `teamScore` 属于全队，不能作为占比分母。
- 循环排轴窗口默认隐藏、默认口径①，只能从结果卡标题栏的「试算自定义循环」打开；计算必须使用该卡片对应的方案。未填写「自定义循环」时输入框为空，填写后预填当前表达式。

### 数据与安全

- `public/data/dataset.json` 是应用消费的公开数据契约；字段与约束见 `docs/reference/data-schema.md`、`docs/development/data-interface.md`。不要凭猜测修改结构。
- 数据或请求格式变化必须同步更新 `types.ts`、`datasetValidation.ts` / `requestValidation.ts`、测试与文档。
- 公开仓库不包含数据挖掘方法、私有工具链、内部资源标识或私有研究证据。此类内容放在私有数据工具仓库，不在公开文档、提交信息或变更日志中复述。

## 文档与变更纪律

- 文档以当前系统为准，围绕当前行为组织；不要用“此前/本次新增/现在改为/不再”等开发历史口吻续写长期规格。历史属于 Git 与 `CHANGELOG.md`。
- 每项规则只保留一个权威位置；其他文档只给简短摘要和相对链接，避免复制完整规则造成冲突。
- 功能和数值变更必须经过文档审查：更新权威文档、删除失效描述、检查交叉引用与摘要；用户可见变化写入 `CHANGELOG.md` 的 `[Unreleased]` 对应类别。
- 写作与结构规范见 `docs/development/documentation-style.md`。修改公开文档后运行 `pnpm docs:check`；如有意放宽规则，需在规范中说明理由，不能默默关闭检查。
- 未解决的技术问题写入对应文档的限制/验证状态或 `docs/research/README.md`，不要以模糊措辞掩盖实现差异。

## 验证与完成标准

1. 运行 `pnpm test`、`pnpm typecheck`、`pnpm build`；文档或说明性修改至少运行 `pnpm docs:check`。
2. 数值/行为变更必须新增或更新回归测试；修复缺陷时验证旧行为不再出现。
3. 检查 `git diff`，确认没有无关改动、临时探针、调试输出或不应公开的内容。
4. 确认权威文档、摘要、交叉链接与 `CHANGELOG.md` 已根据变更同步；不要只改 README 或只在 PR 描述里解释。
5. 不得借文档或格式修改之名改变计算行为。发现实现缺陷时单独报告或另开任务，除非当前任务明确要求修复。
