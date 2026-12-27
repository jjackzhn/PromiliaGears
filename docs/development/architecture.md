# 架构与数据流

本文面向维护者和编码代理，说明 PromiliaGears 的模块边界、运行时数据流、状态归属与构建部署方式。具体计算规则不在本文重复：数值口径见[数值模型](../model/assumptions.md)，数据字段见[数据结构](../reference/data-schema.md)，搜索策略见[求解器](optimizer.md)，界面约束见[界面约定](ui-conventions.md)。

## 系统概览

PromiliaGears 是纯前端的单页应用。React 负责输入与结果视图，TypeScript 数值模型在浏览器内完成装备枚举、队伍结算和循环试算。运行时只读取随站点发布的 `public/data/dataset.json` 与本地图片，没有后端、账号、持久化存储或运行期外部请求。

```text
App.tsx
  ├─ 预览：fixedStats() → finalStats() → providedBuffViews()
  ├─ 求解：postMessage { members, seq, customRotation } → optimizer.worker.ts
  │                         ├─ loadDataset()
  │                         └─ solveTeam() / optimize()
  │                               ├─ buildCustomRotationCharacters()（customRotation 非空时）
  │                               └─ 团队评分、方案枚举与物化
  ├─ 结果：TeamSolveResponse → ResultCard
  └─ RotationTimelinePanel → computeRotationCombat()（主线程，按需）
```

求解与循环试算是两条独立路径：前者在 Web Worker 中搜索配装，后者在主线程对某个已求解方案的装备逐动作重放。二者共用 `stats.ts` 的伤害公式与 `types.ts` 的数据类型，但互不写对方的状态。全局设置 `customRotation` 同时接入两条路径：求解请求中的表达式决定 Worker 排序所用的静态份额；弹窗接收同一表达式的去空白值作为 `initialNotation`，只预填输入框，提交后才按当前方案的配装重放逐动作伤害。

## 模块地图

| 路径 | 职责 |
| --- | --- |
| [src/main.tsx](../../src/main.tsx) | React 根节点挂载。 |
| [src/elementPalette.ts](../../src/elementPalette.ts) | 元素颜色表与 `elementStyle` 圆标样式；角色选框与循环排轴印记列共用。 |
| [src/model/types.ts](../../src/model/types.ts) | 数据集、请求、响应、候选、增益与循环结果的共享类型；不包含逻辑。 |
| [src/model/dataset.ts](../../src/model/dataset.ts) | 按 `BASE_URL` 获取 `data/dataset.json`，限制大小与超时，UTF-8 解码，调用校验并缓存 Promise。 |
| [src/model/datasetValidation.ts](../../src/model/datasetValidation.ts) | 无第三方依赖的数据集运行时校验；带 JSON 路径报错，允许未知扩展字段。 |
| [src/model/requestValidation.ts](../../src/model/requestValidation.ts) | Worker 请求校验；单角色 `OptimizeRequest` 与 1–3 人 `TeamSolveRequest` 的形状、范围、字段白名单，包括可选的 `customRotation`。 |
| [src/model/loadout.ts](../../src/model/loadout.ts) | 把角色等级、临阶、星赐、定弦、灵子与装备主属性/词条等级聚合成 raw 属性；提供技能等级、灵子兼容与固定档位工具。 |
| [src/model/stats.ts](../../src/model/stats.ts) | 定长 raw 属性向量与索引、三阶面板、效果写入与条件策略、伤害公式、乘区一览、伤害构成占比与目标防御。 |
| [src/model/buffTags.ts](../../src/model/buffTags.ts) | 由效果文本统一推断 buff 标签、覆盖率与失衡窗口覆盖；`DEFAULT_NON_FULL_COVERAGE_KINDS` 定义黄色标签集合。 |
| [src/model/conditionalBuffs.ts](../../src/model/conditionalBuffs.ts) | 每角色“计入条件buff”策略：从请求生成策略并按请求对象缓存；效果 key 与全覆盖判定。 |
| [src/model/optimize.ts](../../src/model/optimize.ts) | 元素预筛、组合预聚合、枚举、Top-100、套装签名去重、四件套多样候选、候选组装与自身 buff 收集；可选第 5 个参数 `scoreCharacter` 只替换评分与 `damageOf` 使用的角色。 |
| [src/model/team.ts](../../src/model/team.ts) | 手写/数据驱动的团队增益、阈值与展示视图、队伍评分器、坐标下降求解、队伍组合枚举与方案物化；`solveTeam` 接收并应用可选的 `customRotation`。 |
| [public/data/actiondata.json](../../public/data/actiondata.json) | 循环排轴数据的唯一来源：动作时间轴与取消/停时/形态状态、逐段/逐档与形态倍率、命中帧、印记元素与审计账本、资源分类、形态核查账本及时间轴常量；字段契约见 [actiondata 数据结构](../reference/actiondata-schema.md)。 |
| [src/model/rotationTimeline.ts](../../src/model/rotationTimeline.ts) | 循环表达式解析与规范化、三口径逐帧时间轴、切换/闪避冷却校验、停时、`^` 破坏窗口；通过 `rotationRoster` 读取全部 24 名角色的动作表，未知角色与重复角色会报错。纯函数。 |
| [src/model/rotationRoster.ts](../../src/model/rotationRoster.ts) | 定义 `RotationRoster*` 接口并从 `actiondata.json` 的 `roster` 段导出 `ROTATION_ROSTER_DATA`；具体动作与形态见各自角色页的「动作时间轴」「形态与倍率」。 |
| [src/model/rotationActionData.ts](../../src/model/rotationActionData.ts) | 定义逐段/逐档倍率类型，并从 `actiondata.json` 的 `actualNormal`、`actualHeavyStages`、`approximateForms` 导出类型视图；`{ datasetCombo }` 引用由 `rotationCombat` 解析回 dataset。 |
| [src/model/rotationExactFormData.ts](../../src/model/rotationExactFormData.ts) | 从 `actiondata.json` 的 `exactFormCombos` 导出精确形态倍率的类型视图。 |
| [src/model/rotationHitFrames.ts](../../src/model/rotationHitFrames.ts) | 从 `actiondata.json` 的 `hitFrames` 导出按 control 键索引的逐段命中起始帧（60fps 相对帧）；缺帧为空数组，由 `rotationCombat` 按 `lastHit` 等距插值。 |
| [src/model/rotationMarkRules.ts](../../src/model/rotationMarkRules.ts) | 可执行的印记/资源规则（`ROTATION_MARK_RULES`、`applyRotationMarkRules`）；`ROTATION_MARK_ELEMENTS`、105 条审计账本 `ROTATION_MARK_AUDIT_EVENTS` 与上限 `ROTATION_MARK_CAP` 从 `actiondata.json` 读取。 |
| [src/model/rotationResourceData.ts](../../src/model/rotationResourceData.ts) | 从 `actiondata.json` 的 `resourceClasses`、`pursuitDebuff` 导出 24 名角色 78 项专属资源分类（A/B/C/D、cap、threshold、durationSeconds、description）；描述性数据，不代表全部已实现为状态机。 |
| [src/model/rotationFormData.ts](../../src/model/rotationFormData.ts) | 从 `actiondata.json` 的 `formAudit`、`formAuditSummary` 导出 24 名角色 296 条技能形态/派生/强化核查记录及建模状态、证据缺口；描述性数据，不改变可执行时间轴。 |
| [src/model/rotationCombat.ts](../../src/model/rotationCombat.ts) | 按方案配装重放动态 buff、印记/业火资源与逐动作伤害，汇总循环总伤；`rotationDamageCombos` 为全部角色按 `rotationActionData` 的实际逐段/逐档倍率准备连招（含 `hitParts`；103002 没有重击连招）；资源模拟按各角色的印记、业火、状态与超限规则结算，每种印记上限 5（`RotationMarkHeld.overflow` 记录当行溢出量），`RotationActionResources.overloads` 记录多元素/多段超限并保留旧字段兼容；破韧覆盖按逐段命中帧与倍率加权，`damageSegments` 保存每段帧/倍率/覆盖状态。纯函数。 |
| [src/model/rotationScoring.ts](../../src/model/rotationScoring.ts) | 把规范化循环推导为每名成员的静态 `Rotation` 份额，返回 `rotation` 被替换且 `combos: []` 的评分克隆；仅供自定义循环的排序与静态伤害构成，不用于弹窗的逐动作伤害。 |
| [src/model/comboFormat.ts](../../src/model/comboFormat.ts) | 把连招倍率与满印记倍率格式化为可渲染 token 和纯文本。 |
| [src/worker/optimizer.worker.ts](../../src/worker/optimizer.worker.ts) | Worker 入口：校验消息、等待数据集、分发单角色或队伍求解（把 `customRotation` 传给 `solveTeam`）、回报进度与结果、捕获错误。 |
| [src/App.tsx](../../src/App.tsx) | 页面根状态与编排：加载数据、预览、Worker 生命周期、全局设置（含自定义循环输入）、结果卡、悬浮提示、条件 buff 选项与循环弹窗入口。 |
| [src/RotationTimelinePanel.tsx](../../src/RotationTimelinePanel.tsx) | “循环排轴”弹窗；由 `initialNotation` 预填的局部输入状态、表达式提交、口径切换、结果表与错误展示。 |
| [src/MarqueeText.tsx](../../src/MarqueeText.tsx) | 单行文本溢出检测；溢出时复制内容并连续向左滚动。 |
| [src/styles.css](../../src/styles.css) | 深蓝/金色主题令牌、布局、结果卡、tooltip、条件 buff 面板、循环弹窗、跑马灯与响应式规则。 |
| [vite.config.ts](../../vite.config.ts) | Vite 插件、生产 CSP 注入、`GITHUB_PAGES` 子路径 base 与构建目标。 |
| [.github/workflows/pages.yml](../../.github/workflows/pages.yml) | 测试、构建并部署 GitHub Pages。 |

测试文件集中在 `src/model/`，分工见[测试策略](testing.md)。

## 数据流

### 数据集加载

`loadDataset()` 在模块内缓存一个 Promise。首次调用时：

1. 请求 `${import.meta.env.BASE_URL}data/dataset.json`，30 秒超时；HTTP 非 2xx 直接失败。
2. 校验 `Content-Length`（若声明）并边读边计数，超过 4 MiB 立即取消。
3. 以 `TextDecoder('utf-8', { fatal: true })` 解码并 `JSON.parse`，再交给 `validateDataset`。
4. 成功后返回校验过的同一个对象；失败时清除缓存并抛出带“数据加载失败/数据校验失败”前缀的错误。

页面（`App`）与 Worker 各有独立的模块实例，因此各加载并校验一次。加载失败时，`App` 在尚无数据的情况下显示“数据未能加载”的致命错误页；已有数据后的求解错误只显示在控制区下方的错误提示中。

### 循环排轴数据

`public/data/actiondata.json` 通过静态 JSON import 进入 `rotationRoster.ts`、`rotationActionData.ts`、`rotationExactFormData.ts`、`rotationHitFrames.ts`、`rotationMarkRules.ts`、`rotationResourceData.ts`、`rotationFormData.ts` 与 `rotationTimeline.ts` 的类型化视图，不经过网络加载。`src/model/actionData.test.ts` 校验 `schema`、与 dataset 的 `meta` 一致、24 名角色覆盖、`actualNormal` 对 104001 的去重、`actualHeavyStages` 的 `datasetCombo` 引用、精确/近似形态不交叠及常数范围；外部数据工具仓的 `tools/validate_actiondata.py` 是同一契约的数据侧校验。数据来源、导出流程与文档同步清单见[循环排轴数据生成与校验](actiondata-generation.md)。

### 输入与预览

输入区只保存用户选择。每次渲染时由当前槽位推导：

- 等级映射到固定的 `LEVEL_STOPS` 档位，得到 `level` 与 `rankLimit`；
- `fixedStats(...)` 合计角色、灵子、定弦与等级段，再经 `finalStats(...)` 生成“无装备”预览面板；
- `providedBuffViews(...)` 用该预览面板生成团队增益预览；未解算时属性阈值类增益只展示上限或静态值，依赖装备的数值不展示；
- “计入条件buff”的可选项只从 `characterIntrinsicBuffs(...)` 与不含装备/套装的预览团队增益中提取，不读取求解结果；
- 页头靶标等级取所有已选角色的最高等级；队伍为空时回退到当前编辑槽位的等级。

这一步不创建 Worker，也不修改任何求解结果。

### 求解

点击“解算队伍最优装备”时，`App` 为每个已选槽位构造 `OptimizeRequest`（包含每角色设置与全局设置），调用 `runSolve(requests, slots, customRotation)`；发往 Worker 的消息是 `{ members: requests, seq, customRotation }`，其中 `customRotation` 在表达式去空白后非空时提供，否则为 `undefined`。

1. Worker 用 `validateSolveMessage` 校验消息；通过后等待数据集。
2. `solveTeam` 在 `customRotation` 非空时先调用 `buildCustomRotationCharacters`，为每名成员生成用于评分的角色克隆；随后对每名成员独立求一次基础候选，再按“辅助优先”的顺序做一轮坐标下降，重新优化每名成员；最后把各成员的 `candidates + diverse` 去重后做笛卡尔积，按队伍总伤害取前 5 套并逐套物化。自定义循环只改变评分所用的份额表，不改变候选保留与组合池规则。
3. 进度通过 `team-progress { slot, done, total, seq }` 回报；完成后发送 `team-result { result, seq }`。
4. 单角色消息（对象中没有 `members` 字段）走 `optimize`，回报 `progress` 与 `result`。当前界面始终发队伍消息，即只选一人时也是 1 人队伍求解。

`App` 用递增的 `seq` 只接受最新一次求解的消息。再次求解、修改输入、选择角色或卸载页面时，会终止正在运行的 Worker；空闲 Worker 会被后续求解复用，不累积实例。输入变化（包括修改自定义循环）还会清空 `teamResult`、关闭循环弹窗并把 `dirty` 置为真；若仍有上一条各槽位 `result`，页面显示“参数已变更”横幅。

### 结果与循环试算

`solutions` 是结果区唯一的排序与展示来源：每张方案卡取当前 `resultSlot` 队员在该方案中的 `candidate`；切换 `resultSlot` 只换展示的队员，不重排方案。卡片内的伤害构成、乘区、buff、技能明细和 tooltip 都读取该候选自己的字段，不读取最优候选的缓冲面板。

结果卡标题栏的“试算自定义循环”把 `rotationSolution` 设为该卡片序号。`RotationTimelinePanel` 接收该方案的 `solution.members` 与来自全局设置的 `initialNotation={customRotation.trim()}`，在弹窗内调用 `computeRotationCombat(dataset, solution.members, notation)`，同步得到三口径结果。`initialNotation` 只作为输入框的初始值，不会自动开始计算。弹窗的状态（输入、错误、口径、计算结果）是组件局部状态，关闭即丢弃；它不读取左侧输入槽位，也不要求三个槽位都已选择。排序用的静态循环份额由 `rotationScoring.ts` 推导，不包含动态 buff 覆盖率、`^` 破坏窗口或停时；弹窗则按动作序列重放这些因素，计算本身不改动五套方案的排序。

## 状态边界

| 归属 | 内容 | 说明 |
| --- | --- | --- |
| `App` 根级全局设置 | `mode`、`breakBurst`、`customRotation` | 所有成员共用；切换编辑角色不改变。改动会清空 `teamResult`、标脏并取消在途求解；`customRotation` 改动还会把 `activeSolution` 归零。 |
| 每个槽位 `TeamSlotState` | `characterId`、`levelIndex`、`grade`、`soulId`、`soulStar`、`forceFourPiece`、`includeConditionalBuffs`、`fullCoverageBuffKeys`、`result` | 按槽位保存。换角色或清空时重置条件 buff 选择并清空 `result`；`forceFourPiece` 保留。 |
| 页面交互 | `activeSlot`、`resultSlot`、`pickerSlot`、`expanded`、`activeSolution`、`rotationSolution`、`settingsOpen`、`dirty`、`solving`、`progress`、`progressSlot`、`error`、tooltip 状态 | 仅界面状态；不参与模型计算。 |
| 队伍结果 | `teamResult`、`teamResult.solutions`、各成员 `result` | 当前求解的完整响应。输入变化会丢弃 `teamResult`，保证结果不会静默过期。 |
| Worker | 数据集 Promise、正在进行的 `optimize`/`solveTeam`、本 Worker 的 `seq` | 与 React 不共享内存；只通过消息传递。被终止的 Worker 状态随之销毁。 |
| 求解内部 | `scoringCharacters`（自定义循环的评分克隆）、`opsByMember`、`builds`、候选池 | 只在 `solveTeam` / `optimize` 调用期间存在，不进入 React 状态，也不写回 `Dataset`。 |
| 循环弹窗 | `notation`（初值 `initialNotation`）、`error`、`mode`、`computed` | 组件局部；以 `rotationSolution` 为 `key`，换卡片即重置。 |
| 派生值 | `targetLevel`、`character`、`resultCharacter`、条件 buff 选项、各预览面板 | 每次渲染从数据集和槽位状态计算，不单独存储。 |

页面没有 `localStorage`、`sessionStorage`、Cookie、URL 参数或路由级状态，刷新即回到初始状态。

模型层保持只读与可复用：传入的 `Dataset` 不被修改；`buildCustomRotationCharacters` 返回新的角色克隆；`optimize` 只创建自己的缓存与结果对象；`solveTeam` 会原地补写或重写自己返回的 `Candidate` 字段（如 `stats`、`rawStats`、`teamBuffs`、`combos`、`teamScore`），因此调用方不应把结果对象当作不可变值缓存。

## 构建与部署

### 本地命令

要求 Node.js 22.12+ 与 pnpm 10+（仓库锁定 pnpm 11.28.5）；Vite 8 与 Vitest 5 依赖该 Node 下限。

```bash
pnpm install
pnpm dev         # 本地开发服务器，默认 http://localhost:5173
pnpm build       # tsc -b && vite build，产物在 dist/
pnpm preview     # 预览生产构建
pnpm test        # Vitest
pnpm typecheck   # tsc -b --noEmit
pnpm docs:check  # 文档检查
```

### 构建产物

- Vite 使用 React 插件；构建目标为 `es2022`。Worker 通过 `new Worker(new URL('./worker/optimizer.worker.ts', import.meta.url), { type: 'module' })` 由 Vite 单独打包。
- 资源路径一律基于 `import.meta.env.BASE_URL`：数据文件为 `${BASE_URL}data/dataset.json`，头像/装备/灵子图片为 `${BASE_URL}avatars/...` 等。`public/` 下的文件原样进入 `dist/`。
- `base` 默认 `/`；设置环境变量 `GITHUB_PAGES=true` 时变为 `/PromiliaGears/`。部署在任意子路径时，用对应的 base 构建即可。
- 生产构建由 `productionCspPlugin` 向 `index.html` 的 `<head>` 注入 CSP `<meta>`；开发服务器不注入。策略为：`default-src 'none'`、`script-src 'self'`、`style-src 'self' 'unsafe-inline'`、`img-src 'self'`、`font-src 'self'`、`connect-src 'self'`、`worker-src 'self'`、`object-src 'none'`、`base-uri 'none'`、`form-action 'none'`。内联样式仅因 React 的 `style` 属性而放行；脚本、Worker、图片与数据请求都限制为同源，因为 GitHub Pages 不能设置响应头。
- `dist/` 可在任意静态托管上直接提供，不依赖服务端路由或重写规则。

### GitHub Pages 工作流

`.github/workflows/pages.yml` 在推送到 `main` 或手动 `workflow_dispatch` 时运行，使用 `pages` 并发组，并取消正在进行的上一次运行。

- `build` 任务：只读检出（`persist-credentials: false`），安装 pnpm 11.28.5 与 Node 22，`pnpm install --frozen-lockfile`，依次执行 `pnpm docs:check`、`pnpm test` 与 `GITHUB_PAGES=true pnpm build`，再读取 Pages 配置并把 `dist/` 上传为 Pages 构件。权限为 `contents: read` 与 `pages: read`。
- `deploy` 任务：依赖 `build`，在 `github-pages` 环境中用 `actions/deploy-pages` 发布，所需权限仅为 `pages: write` 与 `id-token: write`。
- 工作流顶层 `permissions: {}`；所有 action 固定到具体提交 SHA。线上地址为 <https://jjackzhn.github.io/PromiliaGears/>。

## 相关文档

- [求解器设计](optimizer.md)：枚举顺序、缓存、评分键与队伍求解。
- [应用数据接口](data-interface.md)：`dataset.json`、请求/响应与校验行为。
- [测试策略](testing.md)：测试文件、回归值与数值变更流程。
- [界面约定](ui-conventions.md)：状态边界在界面上的具体表现。
- [文档写作规范](documentation-style.md)：文档分类、证据要求与维护流程。
