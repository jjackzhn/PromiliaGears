# PromiliaGears 文档

本目录是 PromiliaGears 的公开文档。文档按读者需求分为四类：教程（Tutorial）、指南（How-to）、原理说明（Explanation）与技术参考（Reference）。分类与写作规则见[文档写作规范](development/documentation-style.md)。

## 从哪里开始

| 你的情况 | 推荐阅读 |
| --- | --- |
| 第一次使用，想尽快完成一次求解 | [快速入门](guide/quick-start.md) |
| 想知道各个设置有什么作用 | [设置说明](guide/settings.md) |
| 看不懂结果卡、技能明细或循环排轴 | [结果解读](guide/results.md) |
| 想理解伤害如何计算、为什么这样假设 | [计算假设](model/assumptions.md) 与[伤害模型](model/damage.md) |
| 想查某个角色的动作、形态或资源规则 | [角色目录](model/character-mechanics.md#角色目录) |
| 想确认某个数据字段或术语 | [数据结构](reference/data-schema.md)、[循环排轴数据结构](reference/actiondata-schema.md) 与[术语表](reference/glossary.md) |
| 想修改代码、求解器或界面 | [架构](development/architecture.md) 与 [AGENTS.md](../AGENTS.md) |
| 想了解当前模型还不能做什么 | [已知限制](reference/limitations.md) |

## 用户指南

- [快速入门](guide/quick-start.md)：从选择角色到完成首次配装求解。
- [设置说明](guide/settings.md)：等级、定弦、评分模式、架势破坏、四件套、条件增益与目标说明。
- [结果解读](guide/results.md)：方案卡、伤害构成、技能明细、乘区一览与循环排轴的读法。

## 原理说明与数值模型

- [计算假设](model/assumptions.md)：求解观察范围、关键策略与证据等级。
- [属性与面板](model/attributes.md)：三阶攻防生、最终面板与属性阈值。
- [伤害模型](model/damage.md)：伤害公式、乘区、暴击、防御、超限与条件倍率。
- [增益与触发](model/buffs.md)：增益标签、覆盖率、条件计入与团队传播。
- [装备与套装](model/equipment.md)：装备范围、词条等级、套装与元素预筛。
- [循环、评分与排序](model/scoring.md)：技能权重、队伍评分与循环排轴。
- [角色机制](model/character-mechanics.md)：角色目录、团队机制与排轴数据约定；各角色的动作时间轴、形态与倍率、资源与状态、团队拐力、限制与证据见对应角色页。

## 开发与维护

- [架构](development/architecture.md)：模块职责、数据流与构建部署。
- [求解器](development/optimizer.md)：搜索策略、候选保留与性能约束。
- [数据接口](development/data-interface.md)：应用消费的数据契约与校验。
- [循环排轴数据生成与校验](development/actiondata-generation.md)：`actiondata.json` 的客户端来源、导出工具、复核与文档同步清单。
- [测试](development/testing.md)：测试策略、数值回归与运行方式。
- [界面约定](development/ui-conventions.md)：组件、状态与交互规则。
- [文档写作规范](development/documentation-style.md)：文档结构、证据要求与长期维护流程。

## 参考资料

- [术语表](reference/glossary.md)：统一术语与缩写。
- [数据结构](reference/data-schema.md)：`public/data/dataset.json` 的公开字段说明。
- [循环排轴数据结构](reference/actiondata-schema.md)：`public/data/actiondata.json` 的字段、去重约定与更新提示。
- [已知限制](reference/limitations.md)：当前未支持、近似处理与适用范围。
- [公开研究](research/README.md)：可复现的机制观察与待验证问题。

## 文档之外

- [README](../README.md)：项目首页与在线入口。
- [AGENTS.md](../AGENTS.md)：编码代理的操作规范与关键不变量。
- [CHANGELOG](../CHANGELOG.md)：面向用户的版本变更记录。
