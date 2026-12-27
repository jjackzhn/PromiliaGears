# 循环排轴数据生成与校验

本文面向需要更新 `public/data/actiondata.json` 的贡献者，说明它和外部私有数据工具仓的分工、从本地客户端重新取得各项数据的来源、复核顺序以及文档同步清单。字段定义见[循环排轴数据结构](../reference/actiondata-schema.md)；运行时如何消费这些数据见[架构](architecture.md)与[测试策略](testing.md)。

## 责任边界

- `PromiliaGears` 公开仓库只消费已生成的 `public/data/actiondata.json`，不包含客户端解包密钥或私有研究快照。
- 外部数据工具仓的 `tools/build_local_actiondata.py` 负责读取本地客户端的 `AzurConfig.bytes`（`raw_base_package` 中的 MMap 容器），解码技能控制配置表并核验 `actiondata.json` 的每个 roster 控制与 hitFrames 键；它同时复用已经审核的 `public/data/actiondata.json` 作为数值/审计模板，刷新 `meta.sourceVersion` 后重新写出。
- 纯数值审计内容（逐段/逐档倍率、精确形态倍率、印记与形态审计台账）需要按下面的来源重新推导和复核。没有这些复核时，导出器只能证明“控制 ID 仍存在于该客户端”，不能证明倍率与时序与旧模板一致。
- 只修改 **一个** 来源：`public/data/actiondata.json`。`src/model/rotationRoster.ts`、`rotationActionData.ts`、`rotationExactFormData.ts`、`rotationHitFrames.ts`、`rotationMarkRules.ts`（仅元素表/审计账本/上限常量）、`rotationResourceData.ts`、`rotationFormData.ts` 的数据导出都是该 JSON 的类型化视图。

## 从客户端数据推导的数据

以下客户端表可从本地客户端解包研究得到；字段语义与当前快照见[数据结构](../reference/actiondata-schema.md)。

| `actiondata.json` 字段 | 客户端依据 | 复核要点 |
| --- | --- | --- |
| `roster[].normal/z/fastZ/derivedZ/e/r/x/s.control` | 技能控制数据表、战斗技能槽表与技能文本 | 控制可带 `#P<n>`；`104001101` 等是技能控制条目 `10400110` 的 player skillId |
| `duration` / `lastHit` / `ready` | 技能控制配置表的帧计数、伤害元素与关键帧配置的伤害起点、事件桥接配置的 allow 位 | `ready` 是最早可自由接续帧；没有伤害证据时按文档所述回退到 `ready` |
| `cancels` / `switchSafe` / `timeStops` | 事件桥接配置、动作时停配置、技能文本 | 取消表只列同一角色内已核过的相邻动作；`switchSafe` 来自文本；停时按控制 start/end 与游戏/墙钟语义换算 |
| `forms` / `states` | 技能文本、技能控制数据表的派生/蓄力控制、事件桥接 allow 位 | `when.after`、`when.state`、`consumes`、`nextNormalStage` 等为模型配置，见各角色页的「形态与倍率」与「限制与证据」 |
| `roster[].eCooldown` | 技能表的星鸣技冷却、充能次数与初始充能；`z`/`r` 授予的「喵喵连击」文本（枫糖） | 24 名角色的基础冷却；璐璐卡、末音充能 2 次；199008 记录 `secondCast` 状态、授予动作、持续/窗口秒数；`x` 不授予该状态 |
| `actualNormal` | 逐段伤害元素表 × 等级倍率、`hitParts` | Lv1..Lv12 数组需满足 `Σ count×每击 = 总倍率`；**`104001` 五段已由 dataset 提供，必须省略** |
| `actualHeavyStages` | 蓄力各档的伤害元素与 `hitCount` | 与 dataset `-heavy` 连招完全一致的一项必须写 `{ "datasetCombo": "<id>-heavy" }`，不要重复数字 |
| `hitFrames` | 关键帧/伤害元素起始帧（伤害元素与关键帧配置） | 每个 roster control 必须有键；没有命中关键帧时为 `[]`，由插值回退 |
| `exactFormCombos` | 形态对应的伤害元素（逐级 12 档）与命中次数 | `baseId` 必须引用 dataset 组合；`multipliers`/`hitParts` 均为 12 级数组，且与 `approximateForms` 不相交 |
| `approximateForms` | 只有文本总倍率、没有逐级伤害元素的形态 | `lv12` + `baseId` 只用于逐级等比缩放；必须在角色页与 limitations 标明近似 |
| `constants` | 战斗配置的切换状态时长、闪避技能表（`skillsub_logic`）的充能参数、破韧窗口与印记上限等 | 与 `rotationTimeline.ts` / `rotationCombat.ts` 的消费值一致 |

`markAuditEvents`、`resourceClasses`、`pursuitDebuff`、`formAudit` 与 `formAuditSummary` 是从上述客户端资料整理的分类/审计结果，不由导出器自动重建；修改时同步角色页的「资源与状态」「限制与证据」，并运行 `actionData.test.ts` 与 `validate_actiondata.py`。

## 外部数据工具仓中的导出与校验

在工具仓根目录（密钥只从环境变量或本机未提交文件读取，不进入仓库）：

```bash
python tools/build_local_actiondata.py --client "<本地客户端目录>" --keys client-keys.json
python tools/validate_actiondata.py public/data/actiondata.json
python -m unittest discover -s tools/tests
```

导出器做的事：

1. 读取 `raw_base_package` 的 YooAsset manifest，切片读取 `AzurConfig.bytes`，解 MMap 容器，解析技能控制配置表；
2. 把所有 top-level 技能控制表名称和每个控制的 player `skillId` 收集为合法控制集合；
3. 检查 `actiondata.roster` 的全部控制及 `hitFrames` 键是否都能解析到该集合；
4. 要求 `actiondata.meta.sourceVersion` 与客户端 `packageVersion` 一致（不一致时需先重新审核数据，或显式传 `--allow-version-drift`）；
5. 用 `validate_actiondata.py` 的规则复核（人数、dataset 去重引用、12 级数组、hitParts 求和、形态集合、审计计数等）并写出 `public/data/actiondata.json`。

导出的结果应同步到 `PromiliaGears` 的 `public/data/actiondata.json`；若只更新版本号而不需要改动内容，也请先运行 `git diff` 确认没有未审核的数据漂移。**不要**把从客户端重新推导、尚未复核的倍率直接写入公开仓库。

## 只读公开仓库的第三方贡献者

第三方贡献者不需要外部数据工具仓的私有研究目录，也能按以下流程提交：

1. 以公开仓库当前的 `public/data/actiondata.json` 和 `dataset.json` 为基线；用默认 `pnpm test` 确认基线通过。
2. 按本页「从客户端数据推导的数据」表定位客户端中的技能控制数据表、技能控制配置表、伤害元素与事件桥接 allow 位；按 [字段定义](../reference/actiondata-schema.md) 的约束修改 JSON。
3. 可以使用外部数据工具仓的导出器，也可以自行实现最小校验（三个硬约束：控制覆盖、`datasetCombo` 引用去重、逐级倍率与 `hitParts` 求和）；两者都不改变公开契约。
4. 运行 `pnpm test`（含 `src/model/actionData.test.ts`、`rotationCombat.test.ts`、`rotationTimeline.test.ts`）、`pnpm typecheck`、`pnpm build`、`pnpm docs:check`。
5. 按下面清单同步人类可读文档，并在 PR 描述中注明客户端 `sourceVersion` 与复核范围。

## 改动 `actiondata.json` 后必须同步的文档

- `docs/model/characters/<id>.md`：受影响角色的「动作时间轴」「形态与倍率」「资源与状态」「团队拐力」「限制与证据」表。
- `docs/model/character-mechanics.md`：角色目录及共享团队机制（若改动影响通用规则/角色目录）。
- `docs/reference/limitations.md`：近似形态、未建模机制与数据证据限制（若改动影响）。
- `docs/model/scoring.md`：循环评分口径或权重来源（若改动影响）。
- `docs/reference/actiondata-schema.md` / 本页：字段、常量、导出流程或去重规则（若接口变化）。
- `CHANGELOG.md` 的 `[Unreleased]`：用户可见变化；纯内部数据维护可只写数据版本/范围。
- 更新 `docs/model/characters/` 时同时检查[角色目录](../model/character-mechanics.md#角色目录)与各页相对链接；运行 `pnpm docs:check`。
