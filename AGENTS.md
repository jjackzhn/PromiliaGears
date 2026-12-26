# PromiliaGears 维护说明

本文面向仓库维护者，记录实现、数据与部署细节。面向最终用户的说明在 [README.md](README.md)。

## 环境与命令

Node.js 22.12+、pnpm 10+（当前锁定 pnpm 11.28.5；Vite 8 / Vitest 5 需要 Node 22.12+）。

```bash
pnpm install
pnpm dev        # 本地开发，默认 http://localhost:5173
pnpm build      # 生产构建到 dist/
pnpm preview    # 预览生产构建
pnpm test       # 数值/数据/优化器测试
pnpm typecheck  # TypeScript 类型检查
```

## 项目结构

```text
src/
  model/
    types.ts       数据集与求解结果类型
    stats.ts       属性数组、面板结算、伤害公式
    buffTags.ts    buff 标签分类（可永续/常驻/条件/短时/覆盖率/入场/失衡/目标减益）
    rotationTimeline.ts 循环排轴：表达式解析、规范化与三口径逐帧时间轴（源千代/诺诺/璐璐卡）
    rotationTimeline.test.ts 循环排轴解析、规范化、三种口径与错误分支测试
    loadout.ts     角色/灵子/装备主属性/词条等级聚合
    optimize.ts    元素预筛后的组合枚举、词条等级缓存、Top-K、四件套候选、套装签名去重
    dataset.ts     运行时加载 dataset.json
    model.test.ts  面板、灵子、数据范围、技能明细与优化器测试
  worker/
    optimizer.worker.ts  Web Worker 入口
  App.tsx          界面
  RotationTimelinePanel.tsx 结果区底部的「循环排轴」面板
  styles.css       深蓝/金色主题
public/
  data/dataset.json
  avatars/ equipment/ souls/
```

## 优化器实现

- 预聚合「武器 + 上装 + 下装」1600 组和「头饰 + 手饰」900 组；分别累加主属性与词条等级。部位名称必须按游戏文本：4 号位「头饰」（wiki 称耳环）、5 号位「手饰」（wiki 称戒指）；`build_dataset.py` 的 wiki 管线也要把它们映射成头饰/手饰。
- 词条等级向量打包成两个 48 位以内的整数 key，用嵌套 `Map` 缓存合计后的词条属性，避免反复查表。
- 属性用定长 `Float64Array` 存放，主循环只做数组加法与标量伤害计算，避免逐组合对象分配。
- 维护 Top-100 候选；结算后按套装组合签名去重，输出五条不同路线。
- 全职业装备预筛：部位的主属性或词条里只要含有一个非角色主/副元素的元素增伤，就排除该部位；完全没有元素增伤的部件必须保留。`itemHasAllowedElements` 同时检查 main、entry.attrs 和 entry.effects，不能只看主属性。
- 每个可行的四件套至少保留一条候选：`optimize` 在枚举时记录每个 setId 的 4 件套最优 seed，返回 `OptimizeResponse.diverse`；队伍组合池由 `candidates + diverse` 按签名去重，单角色结果仍只用 `candidates`。
- 求解运行在 Web Worker 中，每 2 万次组合回报一次进度。
- 辅助队伍评分使用编码字典序：阈值上限 → 团队贡献 → 充能 → 个人输出；展示值仍是实际队伍总伤害。

## 实现约定

- 初始三格队伍为空，不自动选择角色；未选角色时灵子下拉固定「请选择角色」，不再提供「不携带灵子」。解算期间左侧控制区用 `fieldset disabled` 整体禁用，完成后选中第一个已编入成员。
- 输入区头像和结果区头像解绑：输入区点击只改 `activeSlot`（左侧编辑对象）；结果区点击只改 `resultSlot`（结果展示角色），不得联动左侧编辑。解算完成时两者都设为首个已编入成员。
- 输入区槽位点击规则：空槽位第一次点击立即打开选择框；已有角色但不是 `activeSlot` 时，第一次点击只切换到该槽位并关闭已打开的选择框，不打开角色选择框；已是 `activeSlot` 时再次点击才打开选择框（已打开时再次点击关闭）。角色选择框第一项固定为「清空当前位置」；选择角色或清空后关闭；选择框标题栏不再提供「关闭」按钮。
- 页面顶部显示「{队伍中已编入角色的最高等级}级无抗靶标」及 `{500 + 5 × 该等级}防御`（例如全队最高 Lv100 时为 `1000防御`）；三人伤害计算共用这一目标等级。攻击方仍按自身等级计算防御基数 `S` 与等级压制（目标每高 1 级 ×0.96），角色面板也按各自等级结算；`OptimizeRequest.targetLevel` 单独承载目标等级。
- 所有角色的装备元素筛选统一按角色主/副元素：主属性、词条 `attrs` 或 `effects` 中的元素增伤只要出现错误元素就排除该部位；`无` 也按元素处理，不额外放行。完全没有任何元素增伤的部件保留。现阶段优先保证配装合理；等有可靠的循环充能模型后，再评估是否允许用无效元素装备换取额外充能。
- 装备元素主词条只影响携带者自身，不进入队友拐力。
- 左侧拐力预览不展示依赖未解算装备的当前值；属性阈值类 buff 只显示静态上限「至多xx」，固定技能/灵子练度类 buff 按当前输入显示实际值。
- 队伍模式结果按全队总伤害取前 5 套完整方案，不再按每个角色单独排序；角色切换只改变当前方案中展示的配装，不改变方案顺序。`TeamSolveResponse.solutions` 是唯一排序来源，`members` 仅为兼容/摘要保留。
- 每套方案的队员面板必须从该方案自己的 `rawStats` 应用该方案的队友拐力，不能共用最优方案的 `buffedRaw`；候选克隆时保留 `baseStats`（局外面板），写入该方案的 `stats`、`rawStats`、`teamBuffs`、`combos` 与 `teamScore`。
- 详细设置的「强制四件套」开关写入 `OptimizeRequest.forceFourPiece`；`optimize` 在枚举时跳过没有任一套装 `counts[s] >= 4` 的组合，`candidates` / `top` 只从四件套方案产生，`diverse` 仍为每个四件套的最佳 seed。开关按角色槽位保存；队伍模式中只限制开启该开关的成员。
- 详细设置的「评分模式」和「计算架势破坏期间爆发」都是**全局设置**：保存在 App 根级 state，不属于 `TeamSlotState`；所有成员的 solve 请求、预览和其它 `mode` / `breakBurst` 读取都用同一个值，切换角色不改变它。只有「强制四件套」仍是每角色设置。设置面板用 `.settings-group-label` 标题和 `.settings-divider` 分划线分成「全局设置」（评分模式 + 架势破坏开关）与「当前角色设置」（强制四件套）两组。
- 结果卡「自身装备 / 队友拐力 / 提供拐力」上下排列，不并排。技能明细在队伍模式下用应用队友拐力后的面板重算；tooltip 的队友拐力卡同时显示角色名与来源，有效 buff 不列装备主属性卡。「持有 N 枚印记」类 combo 条件只保留在 `combo.conditionals` 与「满印记 / 条件触发」区，不要加入 `combo.buffs`（有效 buff 栏）。
- 源千代（104001）普攻拆为五段行 `104001-normal-1..5`：每段 `multipliers` 是客户端伤害元素倍率 × 命中次数之和（Lv1 合计 591%、Lv12 合计 1241.1%），`104001-normal-3/4/5` 带 `gradeBonuses`（`grade: 6`，`multiplierValues` 为 12 级原倍率），由 `comboDamage(..., grade)` 在所选定的定弦 ≥6 时加上（+100%）。`optimize`/`team` 的三处 `comboDamage` 调用必须传 `grade`；不能用 `kind: 'mult'` 的 `skill: '普攻'` 一刀切，那样会误加鬼手/1/2 段。第三/四/五段「鬼手」协同是独立普攻行 `104001-normal-ghost3/4/5`（不消耗暗印记，标注消耗「业火」4/1/1 层）；其 `conditionals[0]` 使用 `multiplierValues`（Lv1–Lv12 共 12 项）表示「≥2 枚暗印时 +50% 鬼手倍率」。该被动不留在 `passives` 的通用 stat 21 增伤里，否则会错误加成全部技能。客户端 `skillsub_ele_value` 的 `21#` 只作用于普通 3/4/5 段，鬼手元素没有 `21#`，所以定弦6 不翻倍鬼手。
- 只作用于指定形态的定弦倍率（101008 定弦6 强化重击 +35%、103002 定弦6 强化普攻 +15%、109002 定弦2 重击第二型 +15%）使用对应 combo 的 `gradeBonuses`；不要留成 `kind: 'mult'` 的类别倍率，否则会误加同类的普通形态。101008/103002 的条目是加法档（`value`/`multiplierValues`）；109002 定弦2 是乘算档 `factorPercent: 15`，按游戏 formula 2 的 R=`18#1500` 作用于该 combo 的基础、定弦1 追加与条件引爆倍率。夏儿定弦1 追加 4 段额外 hit + 引爆 hit（`109002420 ×4` + `109002421`，Lv1 200→Lv12 420）是 `display: 'flat'` 的加法档，不能显示成「倍率提高 57%」。`comboDamage` 返回 `gradeBonus`、`gradeBonusFlat`、`gradeBonusFactor` 与 `gradeBonusLabels`；`comboFormat` 对 flat 用 `+x%`、对 factor 用 `×(1+x%)` 并包住条件倍率。`scoreFast` 与 `damageOf` 通过 `gradeMultiplierFactor(character, grade, category)` 按 `(base + additive) × factor` 加权计入评分与队伍总伤害；`optimize`/`team` 的所有 `scoreFast`/`damageOf` 调用都要传对应成员的 `grade`。`optimize.collectBuffs` 生成定弦倍率 buff 卡时也必须按 `comboSkillLevel(skillLevels, combo.category)` 取 `combo.multipliers[level - 1]` 与 `bonus.multiplierValues[level - 1]`（缺失时回退 `bonus.value`），不能用 `.at(-1)` 的 Lv12 值：夏儿定弦1 在 Lv11 显示 400%、Lv1 显示 200%（Lv12 数据档才是 420%）；百分比型定弦倍率各等级比值相同。
- `ComboConditional` 可选 `upgradedValue` / `upgradedMultiplierValues` 表示同一条件的更强分支（「该效果改为…」）；`comboDamage` 的满印记/条件列使用 upgraded 值，而不是把两个分支相加。夏儿重击第二型的 `value: 210`、`upgradedValue: 630`、`label` 同时写「+210%（星鸣技/星决技后8秒内改为 +630%）」；两档必须带 12 级数组：`multiplierValues = 109002394 − 109002377`（Lv1 100→Lv12 210），`upgradedMultiplierValues = 109002439 − 109002377`（Lv1 300→Lv12 630）；`upgradedValue` 是 Lv12 的替换档位，不要另加一个 +420 的条件。`comboDamage` 的 `conditionals`（技能明细「满印记 / 条件触发」条件行）不能直接返回静态 `label` 中的 Lv12 数字，而要按当前技能等级 index 把 label 中的 `+{value}%` / `+{upgradedValue}%` 替换为 `multiplierValues[index]` / `upgradedMultiplierValues[index]`：夏儿 Lv11 → `+200%` / `改为 +600%`，Lv1 → `+100%` / `改为 +300%`，仅 Lv12 才是 `+210%` / `+630%`。
- 技能倍率分段数据：`CharacterCombo` 可选 `hitCount` 与 `hitParts`（`{count, multipliers: number[12]}[]`，每击百分比），满足 `sum(count × multipliers[i]) === multipliers[i]`；`comboDamage` 返回当前等级的 `hitCount` 和 `hitParts`（`{count, value}[]`），没有 `hitParts` 时 `hitCount=0`。`src/model/comboFormat.ts` 的 `formatComboMultiplier` 用 `factors.ratio` 作右端，`comboMultiplierLabel` 输出「技能倍率（N hit）」（`hitCount=0` 时退回「技能倍率」）；没有分段时保留 `multiplier% → ratio%`。技能明细不再有「定弦加成」行；按段生效的定弦倍率（如 104001 定弦6）在 `collectBuffs` 中生成 `kind:'mult'`、`comboIds:[comboId]` 的 buff 卡，`buffApplies` 对带 `comboIds` 的倍率卡按 combo id 精确匹配，否则再按 `skill === combo.category` 匹配。125 条连招中 122 条有 `hitParts`，3 条 partial（101008 星决技、101014 星决技、108002 星鸣技）无 hit 标记；分段来源是工具仓的 `tools/hit_breakdowns.json`。
- 「满印记倍率」行用 `formatFullComboMultiplier(combo)`：有 `hitParts` 时复用 base 分段表达式（含定弦倍率 `(expr) × (1 + x%)` 包装），当 `fullMultiplier > multiplier` 时再追加 ` + (差值)%` 的 flat 条件倍率（Lv12 数据档示例：源千代鬼手 `(…) + 378%`、夏儿投枪 `(…) + 630%`；满星赐 Lv11 为 `+360%` / `+600%`；乘算档则先并入条件再整体 `×(1 + x%)`）；`elementBonus` 类条件不改变 fullMultiplier，沿用 base 表达式。界面用结构化的 `comboMultiplierDisplay` / `fullComboMultiplierDisplay`（`tokens: {text, muted?}[]` + `total`）渲染：分段之间用 ` + `，重复命中 token（如 `×4`）`muted: true` 渲染为暗色小字（`.hit-count`，参照暴击期望双爆明细的 `small`），表达式普通字重，只有右侧 `total` 用 `<b class="combo-multiplier-total">` 加粗；`formatComboMultiplier` / `formatFullComboMultiplier` 拼接同一 tokens 供测试/文本使用。buff 卡片的标题与来源字段统一用 `src/MarqueeText.tsx`（`.marquee-text`）：测量到内容宽于卡片时复制一份并用 `buff-marquee-left` 连续向左滚动，短文本静止；不要给 `buff-card-name` / `buff-card-source` / `skill-buff-card-name` / `skill-buff-card-source` / `provided-buff-name` / `provided-buff-source` 加 `text-overflow: ellipsis`、换行或 `overflow-wrap`；`prefers-reduced-motion` 时停用动画。
- 连招备注 `combo.note` 中的「定弦N …」分句（`；` 分隔）由 `stats.ts` 的 `visibleComboNote(note, grade)` 过滤后写入 `ComboDamageResult.note`：所选 `grade < N` 时该分句不返回（整行无内容则 UI 不渲染 `combo-note` 小字），`grade >= N` 时保留原文。数据集里的静态 `note` 不删除；不要在 App 里绕过 `combo.note` 直接显示原始数据 note。
- 技能等级不是 `rankLimit`：星赐每阶 5 个 `talent_rune` 的 `runeSkill` 会累加到对应技能（`0#n`=普攻、`1#n`=星鸣技、`2#n`=星决技、`3#n`=星携技，初始 Lv1，最高 Lv11；`rankLimit 12` 只表示 12 阶星赐，满阶每技能为 Lv11）。每个 `Rank.skillLevels` 保存该阶累计值（local builder 从客户端 `talent_rank`/`talent_rune` 计算，wiki builder 从未解锁星赐的 `runes[].skill` 计算）；`skillLevelsAtRank(character, level, rankLimit)` 取已解锁阶的累计 map，`Candidate.skillLevels` 保存它，`comboSkillLevel(skillLevels, combo.category)` 把 `普攻`/`重击`/`跃击` 映射到普攻等级、`星鸣技`/`星决技`/`星携技` 各用自身等级。`optimize` 的每行 combo 与 team 的 `comboDamage` 重算必须使用每技能等级，技能明细表头按技能分列显示当前等级。
- `skills[].text` 与倍率数组的最后一项是 Lv12 数据档（`build_dataset.py` 取 `levels[-1]`），不是满星赐实际可用的技能等级（上限 Lv11）。手写 `SUPPORT_PROFILES` 拐力必须按 Lv11 取值：兰香子星决增伤 30%（非 32%）、星临者星携攻击 10%（非 10.5%）、璐璐卡星决暴击率 20% 且上限 40%（非 21% / 41%）、米砂荆棘 20%（定弦1起可叠 2 层共 40%，非 21%）。新增手写 profile 时先对照客户端技能文本的 Lv11 文案。
- 属性表标题为「满buff面板」，5 列×2 行：第一行攻击/生命/防御/暴击率/暴击伤害，第二行超限强度/超限会心/通用增伤/能量回复增幅/冷却缩减。白字显示含队友增益的总值，金色「(+数值)」显示队友提供部分；全属性增伤与单属性增伤分列。元素标签在扣除自身与队友的全属性增伤后，单属性部分为 0 时隐藏；单属性仍有装备/队友来源时照常显示。`Candidate.baseStats` 保存局外面板用于计算差值，`Candidate.stats` 是应用队友拐力后的面板。
- 「乘区一览」位于「伤害构成」之后、「套装效果」之前，列固定为 乘区 / 自身 / 队友 / 总计，复用 `.details-panel` 的表格样式，`details-grid` 为两列布局。`multiplierZoneRows` 在返回前过滤掉 `Math.abs(total) <= 1e-9` 的乘区行（总和为 0 的乘区不显示）。数据来自 `multiplierZoneRows(character, baseRawStats, rawStats)`：`Candidate.baseRawStats` 保存该成员「自身」贡献的 raw vector（含自身来源且对自身生效的团队效果，但不含其他成员），`rawStats` 是含其他队友的 raw vector；team 的 `materializeSolution` 与 `solveTeam` 原地重算都必须用 `opsByMember[index].filter(op => !op.selfApplied)` 生成 `baseRawStats`，不能用 optimize 的 pre-team raw，否则单人也会把自身团队 buff 算进「队友」。行顺序：**局外攻击（`11001` 第二阶攻击百分比）在最前**，其后是局内攻击（以及该角色有 DEF/HP 倍率时对应的局内防御/生命）、暴击率、爆伤、减防、穿透、固定穿透、通用增伤、属性增伤、超限强度、超限会心。`通用增伤` = stat 21 + `CATEGORY_STAT`（含跃击）+ `EXTRA.overloadDmg` + `EXTRA.vuln`（与 `generalFactor` 同区加算），不再单列技能类别增伤/超限增伤/易伤；`属性增伤` = `ALL_ELEMENT_INDEX` + Σ(raw[51..60] − ALL_ELEMENT_INDEX)，不再单列全属性增伤/各单属性增伤。
- 「伤害构成」的占比列必须用 `componentShares(candidate.components)`（每个 `component.damage` ÷ 该角色自身 `components` 的合计），合计 100%。队伍模式卡面 `.score-value` / `displayScore` 是 `candidate.teamScore`（全队总伤害），不能作为占比分母；`candidate.components` 永远只含当前展示角色自己的伤害组件。
- 三阶面板必须分层：`11001/11003/11005` 是局外攻防生百分比，`1001/1003/1005` 只表示战斗内百分比；`2001/2003/2005` 是第二阶固定值。公式为 `(一阶×(1+局外%)+局外固定)×(1+战斗内%)`。装备主属性/纯数据词条、灵子副词条和套装的静态攻防生百分比进入局外池；技能/定弦/套装触发/队伍增益进入战斗内池。不要把两者相加进同一个分母，否则会高估角色自带战斗内攻击%。
- 愈伤的慈悲 4 件套文案「受治疗角色」必须进入队伍传播，不能只匹配「全队/主控/队友」；璐璐卡星携技 CD24、持续治疗 12 秒覆盖愈伤 30 秒 buff，标签应为可永续。
- 治疗触发 buff（`effect.condition === 'onHeal'`）必须由 `supportOps` 按 `canProvideHealing(character, soulId)` 判定：角色本体能治疗（107002 米砂、108001 忒拉拉、108002 璐璐卡、112002 艾妮丝）或灵子能提供治疗（10032 唤灵、10107 药草大丰收）时才保留，否则 `requiresHeal` 的 op 全部过滤（愈伤四件套、暗中观察、一点都不痛等）。`BuffOp.requiresHeal` 在 `effectOps` 设置；只加治疗加成/护盾的不算治疗来源。
- 「自身装备」buff 栏只取 `candidate.buffs`（角色/装备/灵子/天赋自身来源），不能混入 `teamBuffs`。
- 结果卡默认只展开最优方案；其余方案折叠为标题栏，标题栏显示五件装备图标和展开提示。点击折叠卡任意处展开，展开后点击标题栏任意处收起；展开内容不改变原有布局。
- 队伍内同名套装的团队效果只取一份：2 件套不参与团队传播，4 件套效果由队伍中第一名携带该套装的成员提供，不叠加。
- 面板「通用增伤」只对应通用伤害增幅（stat 21），不含属性增伤、技能类别增伤、超限增伤、易伤、穿透、超限强度与暴击；显示 0 是正常结果。
- 提供拐力只展示当前定弦已解锁的团队效果；璐璐卡 1 弦暴伤、6 弦减防等条件效果按「条件」处理。
- buff 标签由 `src/model/buffTags.ts` 的 `classifyEffectTags` 统一分类：技能 CD < 持续、持续至战斗结束、叠层且持续 ≥10 秒 → 绿色「可永续」；无触发无持续 → 绿色「常驻」；触发条件/无持续时间 → 橙色「条件」；持续 < CD 且覆盖率 ≤50% → 红色「短时触发（Ns）」；覆盖率 >50% → 橙色「xx%覆盖」；无法判断持续/触发关系 → 不显示标签；目标减益另加蓝色「目标减益」并可与其他标签共存。团队手写 `perm()` 按「可永续」，其余手写非 perm 按「条件」。
- buff 标签补充（2026-12-25）：星决技触发型效果使用黄色持续时间 tag `kind: 'star-skill'`、label `星决（Ns）`（全角括号）。`STAR_SKILL_TRIGGER` 匹配「施放/释放…星决技」或「星决技…命中/时/后/消耗/产生/造成伤害」，且必须有 duration；星决技标签是**优先级最低的兜底触发**：`starSkillIsSoleTrigger(text)` 只检查 `STAR_SKILL_TRIGGER` 匹配到的触发短语（去掉「星决技」后）是否含 `OTHER_TRIGGER_SKILL`（普攻/重击/星鸣技/星携技/精准防御/完美招架）；只有星决技为唯一触发方式时才进入 `star-skill` 分支，该分支放在 `guardOrHeavyTrigger` 之后，并早于旧的 `canTrigger`/叠层可永续等启发式（因此唯一的星决 buff 仍优先于旧的覆盖率/可永续判断，与绿色「可永续/常驻」互斥）。多触发 buff 不再标星决：含重击/完美招架/精准防御的按「条件」优先（阿比定弦6「重击或星决技」、涂山小玉·玉未央、折纸寄情、斩尽妖影 → 条件）；其余恢复旧判定（米砂定弦6「星决技与星携技」→ 可永续、枫糖·喵呜斗志「星鸣技或星决技」→ 可永续）。当前仍标星决的仅限唯一星决触发：寒悠悠G6、芃芃G6、红宝石G2、法兰塔G4、姬瑟贝露G6、星临者G6、灵子一点都不痛/夜栖鸮语/今日风平浪静/彻底清理、陷阵勇志4件套。精准防御 / 完美招架 / 重击触发型效果一律给橙色「条件」（`PRECISE_GUARD_TRIGGER` / `HEAVY_ATTACK_TRIGGER`，优先于旧的可永续启发式）。依赖触发型文本（「获得/引爆/被引爆「X」」）在文本没有直述技能 CD 时用 `dependencyCooldown(text, character)`：在 `character.skills`（`type: 'active'`）文本里找包含 `「X」` 的技能，取有冷却技能的最短 CD 做 timedTag（例：夏儿「勇毅」→ 星鸣技 16s → 15s = 94%覆盖；西芙莉雅「风息」→ 63%覆盖；忒拉拉「炽腾」→ 94%覆盖；寒悠悠「焰火」→ 24s 可永续）。
- 黄色 tag 即默认非全覆盖：`DEFAULT_NON_FULL_COVERAGE_KINDS = conditional | coverage | star-skill | break-short`，`hasDefaultNonFullCoverageTag` 判断。每角色「计入条件buff」策略用 `OptimizeRequest.includeConditionalBuffs?: boolean` + `fullCoverageBuffKeys?: string[]` 表示：字段缺省（`undefined`）保留旧行为（黄色 buff 也按原口径全额计入，兼容旧 API）；显式 `false` 时黄色 buff 全部不计入；显式 `true` 时仅 `effectBuffKey(effect)` 在 `fullCoverageBuffKeys` 里的黄色 buff 计入，且视为 100% 覆盖（stacks 全算；break-short 的 coverage 按 1；`addBreakCoverageDelta` 不再补差）。标签显示永远不变。`stats.addEffect/addEffects/addBreakCoverageDelta`、`loadout.characterStats/soulStats/entryLevelStats/fixedStats`、`optimize` 的 entry/set/combo 明细都必须接 `ConditionalBuffPolicy`（`src/model/conditionalBuffs.ts`；`conditionalPolicyFromRequest` 按 request 对象 WeakMap 缓存，且 `mode === 'stable'` 时强制 `include: false`——即使 UI 请求带 `includeConditionalBuffs: true` 和已选 key，黄色数据 buff 与手写 profile 条件项都不计入；`includeConditionalBuffs` 缺省的旧 API 行为不变）。team 手写 `SUPPORT_PROFILES` ops 也纳入：`effectBuffKey` 用于数据效果；profile op 的 `conditionalKey` 由 `profileConditionalKeys` 生成：`profile:${character.id}|${source}|${label}|${index}|${max??''}|${permanent?1:0}|${mainOnly?1:0}`（`index` 为 raw stat index）；若同一 signature（source|label|delta|max|permanent）下 10 个单元素 index 全部出现，视为 `allElements` 组，整组（含 ALL_ELEMENT_INDEX 折叠 op）使用 `...|all|` 共享 key，`formatOps` 仍折叠为「全属性伤害增幅」。key 不包含 stats-dependent 的 delta，预览/解算/重解算保持稳定；米砂 G4/G6 的木、风两行 key 不同，可单独勾选。`applyPolicyToOps` 把黄色且未选中的 op 标 `excluded`，选中时 `requiresBreak` op 的 delta 改为 `fullDelta`（团队传播与自身 stats 路径同样 100% 覆盖）；`applyOps` 跳过 excluded，`formatOps` 照常展示并带 `key`；`opsFor` 与 `makeScorer` 都要套 policy。同名套装 dedupe（`dedupeSetOps`）优先非 excluded 的 owner，无则回退原首个 owner；`fixedSetIds` 只看非 excluded op。`ActiveBuff` / `TeamBuffView` 带 `key`。
- 详细设置「当前角色设置」的每角色「计入条件buff」：`TeamSlotState.includeConditionalBuffs`（默认 false）与 `fullCoverageBuffKeys`（默认 `[]`），换角色/清空时重置并随每个 solve 请求显式发送。关闭时仅显示开关本身；开启后列出**静态**选项：`characterIntrinsicBuffs(...)`（角色定弦/天赋/技能/灵子静态 buff，`mode` 固定 'max'）+ 用输入面板预览面板 `finalStats(previewSupportRaw)`（`fixedStats` 只含角色/灵子/定弦，不含装备）调用 `providedBuffViews(..., { grade, soulId, soulStar, skillLevels })`（不传 `sets`、不读 `bestSupportCandidate`）得到的 `previewProvidedViews`（覆盖角色/灵子的团队型/提供拐力条件 buff，如米砂 G2/G4/G6、寒悠悠 G1）里带 `key` 且 `hasDefaultNonFullCoverageTag` 的 buff，按 `key` 去重，用 checkbox 逐项设置「视为全覆盖」。**列表不从解算结果取数**：不得并入 `activeResult.candidates[0].buffs`、已解算的 `providedViews` 或任何词条/套装枚举（原 `equipmentConditionalBuffs` 已删除）。这是明确取舍——目前只允许勾选从输入面板能确定的角色/灵子/定弦范围，装备词条与套装的黄色 buff 留在列表外、默认不计入。选项列表写 `fullCoverageBuffKeys`，更新即 `setActive`（清空 teamResult/dirty）；tag 不改。该开关只在「满层期望」评分模式下有实际效果。静态候选为空（`conditionalBuffOptions.length === 0`）时按钮 `disabled`、不显示 active/panel，并在标题右侧 `.conditional-buff-empty-note` 显示「该角色暂无黄色标签条件 buff」；`conditionalBuffsActive = hasConditionalBuffOptions && includeConditionalBuffs` 控制 class/`aria-pressed`/panel。
- 「入场」类单独显示绿色「入场 (Ns)」，优先于短时/CD 判断。召唤物触发用 `summonCooldown` 关联到角色技能文本中对应召唤物的技能 CD（如木棺/智慧之灵→星鸣技）。「造成某属性伤害 / 造成超限伤害 / 获得或消耗印记」类，若角色自身有对应元素、超限耗印或印记获取能力，则按「可永续」处理；架势破坏/命中失衡目标类的时长标签直接显示「xx秒」，小于 11 秒为黄色、大于等于 11 秒为绿色，并另加紫色「失衡」独立标签，可与其它标签及「目标减益」共存。失衡类效果的装备计算使用 `breakWindowCoverage` 折算，技能明细（`comboRawStats` / `comboBuffs`、team `BuffOp.fullDelta`）一律按 100% 覆盖计算；关闭爆发开关时仍列出但不计入。
- 主动技能文本里的失衡类效果单独抽取到 `skills[].effects`（当前只有：法兰塔 `111001` 星鸣技「斩彻裂空」→ `vuln` 15、`condition: 'break'`、15 秒的「烙印」；姬瑟贝露 `112001` 星决技「女仆的逐客令」→ `stat 1001` 全队攻击、`condition: 'break'`、15 秒）。`Effect.valueByLevel` 是 Lv1–Lv12 的技能等级数组（姬瑟贝露 Lv1 15% … Lv11 30%，Lv12 数据档 32%，`value` 保留 Lv12 回退）；`skillEffectsAtLevel(skill, skillIndex, skillLevels)` 用 `ACTIVE_SKILL_KINDS[skillIndex]` 查当前技能等级。`characterStats`、`collectBuffs` / `effectBuffs`、`comboRawStats` 的 `addBreakCoverageDelta`、`supportOps`（`effectOps` 对 `vuln` 的 `EXTRA.vuln` 以 `selfApplied: true` 传播给队友；`skillLevels` 来自 `SupportSources.skillLevels`）和 `providedBuffViews` 的调用点都必须传 `skillLevels`。`effectOps` 的入参文本匹配同时识别「敌方受到 / 敌人受到」这类全队目标减益。两类效果只在 `breakBurst` 开启时计入，并沿用 `breakWindowCoverage`、`15秒` / `失衡` / `目标减益` 标签与 team `fullDelta` 的 100% 技能明细口径。
- 目标易伤分两类：无属性「使敌方受到的伤害提高」是 `vuln` → `EXTRA.vuln`，与伤害增幅(21)/技能类别增伤/超限增伤同属通用增伤区（`generalFactor` 内加算，不是独立乘区）；「使敌方受到的X属性伤害提高」是 `elementVuln` → 用正值加入对应元素增伤索引（`stats[IDX[id]] += value`），属于属性增伤区，超限/直伤都会走同一个元素系数；卡面 label 显示「X易伤」，不要改成通用易伤。`_parse_clause` 必须先解析并剥离敌方受击易伤短语，再做自身伤害/属性伤害的模式匹配；否则同一段文本还会额外产出 `stat` 21 / 元素 stat，导致通用易伤双计、属性易伤正负抵消。
- 减防效果必须按靶标实际防御数值结算，不能用通用易伤近似：`EXTRA.enemyDef` 在 `defenseFactor` 中按 `有效防御 = max(0, 目标防御 × (1 - 敌方防御降低) - 固定穿透) × (1 - 穿透)` 参与，再由 `防御系数 = S / (S + 有效防御)`（`S = targetDefense(攻击方等级)`，目标防御取 `targetDefense(targetLevel)`）同时作用于 `scoreFast` 与 `damageOf`。米砂「荆棘」（普攻第四段/重击）的 `SUPPORT_PROFILES` 项必须写成 `{ index: EXTRA.enemyDef, delta: grade >= 1 ? 40 : 20 }`（Lv11 基础 20%，定弦1起可叠 2 层共 40%），不能是 `vulnerability(20)`；它仍是黄色「条件」+「目标减益」，经「计入条件buff」勾选才生效。
- 定弦 6 自带的减防数据在「满层期望」下已进入本人 raw（兰香子 G6 `魂安身宁` `enemyDef` 12 = 4×3；璐璐卡 G6 `勇气之灵` `enemyDef` 20；关闭「计入条件buff」不会从 raw 扣除）；「仅常驻」下它们作为触发型效果仍按规则排除，raw 为 0。对应 `SUPPORT_PROFILES` 减防 op 必须标 `selfApplied: true`（兰香子 G6 `{ index: EXTRA.enemyDef, delta: 12, selfApplied: true }`、璐璐卡 G6 `{ index: EXTRA.enemyDef, delta: 20, selfApplied: true }`），只用于把减防传播给队友，不能再给本人叠一次；满层期望只选中该项时本人 `rawStats[enemyDef]` 保持 12 / 20，队友获得一次。璐璐卡另有独立的流水之灵 20% op（所有定弦可选）；同时选中 G6 项和流水之灵时本人/队友累计 40%。
- 佩佩定弦 1「抱竹吐纳」（星鸣技命中，10 秒）：数据中自身攻击 +20% 与敌方防御降低 20% 都是 `condition: 'onHit'`，`addEffect` / `characterIntrinsicBuffs` 不收录。`SUPPORT_PROFILES['101008']`（`grade >= 1`）现在同时给出两条黄色条件项：`from({ index: EXTRA.enemyDef, delta: 20 }, '佩佩·定弦1·抱竹吐纳')`，以及 `from({ ...attackPercent(20), selfOnly: true }, '佩佩·定弦1·抱竹吐纳')`。`BuffOp.selfOnly` 表示仅来源角色本人可用的自身 buff：`opsForTarget` 对非来源成员过滤 `selfOnly`；`makeScorer` 里固定成员互相评分、候选给固定成员的 `candidateTeamContributions`、候选个人的 `fixedTeamOps` 以及 `formatOps` 的 teamBuffs 都排除 `selfOnly`，自己的 raw 仍包含。`profileConditionalKeys` 保持原 key 格式（flags 暂不含 selfOnly；同角色两条 op 因 index 不同而 key 不同）。
- 璐璐卡「流水之灵」：客户端 `buff_info` 108002239（涟漪之舞，防御力降低）由重击蓄力水柱（skill 10800210，bullet 108002257）子弹命中触发，持续 24 秒；它是 `ConfigTBuffElementParams`，`injectElementDataList` 注入子元素 `108002235`（`ConfigTChangePropertyElementParams`：DEF、Percentage、funcParams[0] -2000、combineType Cover、mutuallyExclusiveId 0、elementConfigId 108002235、time -1 继承 24000）。定弦 6 的 `gradeSkill 108002288`（轨道组选择定弦6）对应 `ConfigSummonBehaviorData.summonUnitId=310963`（普通为 310283）；310963 的减防元素为 `310963008`（同类 ChangeProperty：DEF、Percentage、-2000、combineType Cover、mutuallyExclusiveId 0、time 6000）。两者 elementConfigId 不同（108002235 vs 310963008）：`AliveElementSystem.IsSameElement` 对 `ConfigObject` 比较 config 指针，`IsMutuallyExclusiveElement` 在 `self.mutuallyExclusiveId == 0` 时直接返回 false，故 Cover 分支找不到可覆盖的元素，两个元素共存；`AliveProperty.ChangeProperty` 的 Percentage 分支对 `dynamicChangePercentValue` 做 `value + changeValue`，所以 20% + 20% 线性叠加。`SUPPORT_PROFILES['108002']` 在所有定弦都加入 `from({ index: EXTRA.enemyDef, delta: 20 }, '璐璐卡·流水之灵（重击蓄力）')`（黄色条件+目标）；G6 数据本身另已入 raw 20，`SUPPORT_PROFILES` 的 G6 `{ index: EXTRA.enemyDef, delta: 20, selfApplied: true }` 只向队友传播，同选两项合计 40%。
- 窄屏（≤1000px）结算完成后滚动到结果面板顶部；宽屏回到页面顶部。

## 循环排轴（rotationTimeline.ts）

- `src/model/rotationTimeline.ts` 是独立于伤害模型的纯函数模块：`normalizeRotation(party, notation)` 做解析 + 规范化，`computeRotationTimelines(party, notation)` 返回 `modes.full / modes.interrupt / modes.dodge` 三套 `actions`（含 `startFrame/endFrame/lastHitFrame/cancelled/savedFrames`）和 `totalFrames/totalSeconds`。`RotationTimelinePanel.tsx` 用当前编队 1–3 号位（要求 3 格全选）调用；这三人须同时编入，顺序任意，默认示例按 `['104001','199003','108002']`（源千代/诺诺/璐璐卡）书写。读取 API 返回的 `normalized`、`notes`、`modes`。
- 符号：`a{1..max}` 单段普攻（unnumbered 自动取下一段；超过段数或跳段报错）、`z{1..max}` 最大蓄力重击（指定段号可打低档）、`e/r/x/s`、`|数字` 切换（必须一位数字、在编队内且不能原地切换）、`q` 三人均无此技应报错。大小写与空白不敏感。
- 规范化自动插入 x：`entryX`（源千代 10400121 317f/末击159、诺诺 19900321 243f/104）在切换后、`exitX`（璐璐卡 10800222 79f）在切换前；`xCooldownSeconds=24`，按**完整动画时间轴**判断就绪并插入（CD 从本次 x 开始计；只对自动插入做 CD 判断）。输入已显式写了紧邻的 x 时不重复插入。规范化字符串按动作的 `slotIndex` 变化补 `|N`。
- 诺诺（199003）在 `e`/`r` 后紧接一个 `a`（或 `a3`）时按机制改写为派生重击 `z`（`derived: true`，控制 19900343，231f/96）；中间插入 `s` 或其他动作、或切换后都不再触发；`ea1`/`ea2` 报错，只能转 `z`/`z3`。规范化显示仍用 `z`，说明写入 `notes`。
- 普攻连段：`a` 推进 `chain`；`s` 对源千代保留连段（guide 17902「闪避不打断普攻连段，从闪避前一段起接续」），对诺诺/璐璐卡重置；e/r/x/z/切换重置。未编号 `a` 在打满后从头（a1）开始。
- 快速重击：源千代在 `e`/`r` 或 `a5` 之后（`s` 不打断该状态）用 `fastZ`（P3 104001103 376f/154 而非 P0 10400110 376f/216）；璐璐卡在 `e` 或 `a3` 之后用 `fastZ`（P4 10800210#4 271f 而非 P0 340f）。最大档位：源千代 z1=104001101 197/24、z2=P0 10400110 376/216（fastZ z2=P3 376/154）；诺诺 z1=19900341 216/42、z2=19900342 162/74、z3=19900343 231/96；璐璐卡 z1=P1 151、z2=P2 162、z3=P3 271、fastZ z3=P4 271（全部无 keyframe，末击兜底=时长）。**本次选择把 z 当作该档位/满蓄力的控制动作本身，不再把「松键蓄力过渡」的等待帧累加；Lulu 没有从 P0/P1/P2 到 P3 的 CHARGE 跳转，P3/P4 只由 a3/e 的 allowSkill1 直接进入，三段归属是沿用文本与命中数推断的近似。** 这一点写进了 README 已知限制。
- 三口径：`full` 每个动作完整播放（后一动作起点=上一动作终点，切换 0 时长）；`interrupt` 忽略 s，仅对**同一角色**（`previous.slotIndex === action.slotIndex`）且 `next.kind !== 'a'`、`prev.cancels[next.kind]` 存在的边，取 `prev.startFrame + min(prev.duration, max(prev.lastHit, allowed))`，并要求小于顺序起点（提前量=节省帧）；`dodge` 在 `interrupt` 基础上还允许 `next.kind === 's'` 的 allowDodge 边。取消表只写已核过的 EventBridge 允许窗（不是全量所有动作）：源千代 a3→e/z/r/s @36、e→z/r/s @86、x→z/e/r @159、s→z/e/r @30；诺诺 x→e @118、x→r @104、x→z @118、e→z @125、e→r @123、r→z @217、z→e/r/s @96；璐璐卡 e→z @232、a3→z @87。没有列出的窗一律按不能取消（保守）。切换后的第一个动作不允许被上一角色取消。
- 验证值（`rotationTimeline.test.ts` 锁定）：示例规范化 `e |3 e z x |2 x e z r z |1 x r a1 a2 a3 e s z a1 a2 a3`（20 个动作，3 个自动 x，2 个 a→z）；总帧数 `full=5325`（88.75s）、`interrupt=4268`（71.1333s）、`dodge=4159`（69.3167s）。示例中 `interrupt` 依次验证 x→e 895、e→z 1020、z→r 1116、r→z 1333、Yuan x→r 1564、r 1723、a3→e 2759；`dodge` 的 s 在 2845（`e` 末击）而不是 interrupt 的 2954。
- 数据源与限制：`_research/*_timeline_events.json`（104001 旧格式 32 控制/199003 31/108002 26）与 `_research/sample_actions.py`/`sample-actions.out` 为研究快照；数据硬编码在 `rotationTimeline.ts` 的 YUAN/NONO/LULU 表里。所有未列 keyframe 命中帧的 bullet/召唤物动作（璐璐卡大部分、源千代/诺诺少数）末击=动作时长兜底。不模拟走位/漏伤/资源/奇波/硬直/延迟。若改数字必须同步测试与 README；若需要扩展其他角色，补数据、取消表与测试后再改 `ROTATION_SUPPORTED_IDS`/`ROTATION_DATA`。

## 构建与部署

`pnpm build` 会在 `dist/` 生成完整静态站点，可部署到任意静态托管（Nginx、Cloudflare Pages、Vercel、对象存储等）。

本地构建默认使用根路径 `/`。部署到子路径（例如 `https://example.com/PromiliaGears/`）时：

```bash
GITHUB_PAGES=true pnpm build   # Vite base 变为 /PromiliaGears/
```

`.github/workflows/pages.yml` 在每次推送 `main` 后以 `GITHUB_PAGES=true` 构建并部署到 GitHub Pages：

- 线上地址：<https://jjackzhn.github.io/PromiliaGears/>
- Pages 的 Source 为 **GitHub Actions**。
