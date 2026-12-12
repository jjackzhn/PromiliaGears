# PromiliaGears 维护说明

本文面向仓库维护者，记录实现、数据与部署细节。面向最终用户的说明在 [README.md](README.md)。

## 环境与命令

Node.js 22+、pnpm 10+。

```bash
pnpm install
pnpm dev        # 本地开发，默认 http://localhost:5173
pnpm build      # 生产构建到 dist/
pnpm preview    # 预览生产构建
pnpm test       # 数值/数据管线/优化器测试
pnpm typecheck  # TypeScript 类型检查
```

## 数据管线

原始数据目录 `_research/` 不提交到仓库；`public/data/dataset.json` 与 `public/avatars`、`public/equipment`、`public/souls` 是构建产物，随仓库提供。刷新数据：

```bash
python tools/fetch_data.py      # 下载 promilia.wiki 的 catalog / detail / hero-loadout
python tools/build_dataset.py   # 生成 public/data/dataset.json 与解析报告
python tools/fetch_images.py    # 下载角色头像、五星装备与四/五星灵子图标
```

`tools/build_dataset.py` 会：

1. 读取 `_research/hero-loadout.gz`、`_research/catalogs-*.gz` 与 `_research/raw/`。
2. 过滤出 23 名角色、96 件五星装备、54 个四/五星灵子、10 套五星套装。
3. 把中文描述按分句解析成结构化 `effects`；已有 `attributes` 的纯属性句不会重复计入。
4. 按词条 id 把升星记录收敛为最终等级，并生成 23 张 `entryTables`（含 Lv1–Lv15 的数值与 Lv10+ 被动）。
5. 从 `skills[].levels[]` 的技能文本生成 `combos`：普攻完整连段、强化/派生形态、多形态重击与星鸣/星决/星携技，各含 12 级倍率、元素占比、印记消耗/生成上限（`markPlans` 保留实际元素、数量及「与/或」分支），以及「持有 N 枚印记」条件增伤/倍率。
6. 写出 `_research/build_report.txt`，列出未能解析出数值的文本。

## 每日数据版本检查

`.github/workflows/data-version.yml` 每天 06:00 UTC 读取
`https://promilia.wiki/content/v2/manifest.json` 的 `source.packageVersion`，与
`public/data/dataset.json` 的 `meta.sourceVersion` 尾号比较。wiki 数据包更大时，创建或更新一个标题以
`[data-update]` 开头的 issue（已有同名 open issue 时只编辑，不重复创建）。

本地检查：

```bash
python tools/check_wiki_version.py
python tools/check_wiki_version.py --manifest path/to/manifest.json
gh workflow run data-version.yml
```

收到 issue 后按 issue 里的步骤刷新数据；注意 `tools/fetch_data.py` 默认复用非空的
`_research/` 缓存，更新前要先删除 `_research/`，并同步修改
`tools/build_dataset.py` 中的 `meta.sourceVersion`。

Windows 本地 Python 3.12 若误报证书过期，通常是系统证书库里的旧 ISRG Root X2
交叉证书导致，不是 promilia.wiki 证书过期；把 `SSL_CERT_FILE` 指向当前的 CA bundle
（例如 Git 自带的 `usr/ssl/certs/ca-bundle.crt`）再运行，不要关闭证书校验。

## 项目结构

```text
src/
  model/
    types.ts       数据集与求解结果类型
    stats.ts       属性数组、面板结算、伤害公式
    buffTags.ts    buff 标签分类（可永续/常驻/条件/短时/覆盖率/入场/目标减益）
    loadout.ts     角色/灵子/装备主属性/词条等级聚合
    optimize.ts    元素预筛后的组合枚举、词条等级缓存、Top-K、四件套候选、套装签名去重
    dataset.ts     运行时加载 dataset.json
    model.test.ts  面板、灵子、数据范围、技能明细与优化器测试
  worker/
    optimizer.worker.ts  Web Worker 入口
  App.tsx          界面
  styles.css       深蓝/金色主题
tools/
  fetch_data.py    下载原始数据
  build_dataset.py 生成紧凑数据集
  fetch_images.py  下载图标
  check_wiki_version.py 对比 wiki 数据包与仓内数据集
public/
  data/dataset.json
  avatars/ equipment/ souls/
```

## 优化器实现

- 预聚合「武器 + 上装 + 下装」1600 组和「戒指 + 耳环」900 组；分别累加主属性与词条等级。
- 词条等级向量打包成两个 48 位以内的整数 key，用嵌套 `Map` 缓存合计后的词条属性，避免反复查表。
- 属性用定长 `Float64Array` 存放，主循环只做数组加法与标量伤害计算，避免逐组合对象分配。
- 维护 Top-100 候选；结算后按套装组合签名去重，输出五条不同路线。
- 全职业装备预筛：部位的主属性或词条里只要含有一个非角色主/副元素的元素增伤，就排除该部位；完全没有元素增伤的部件必须保留。`itemHasAllowedElements` 同时检查 main、entry.attrs 和 entry.effects，不能只看主属性。
- 每个可行的四件套至少保留一条候选：`optimize` 在枚举时记录每个 setId 的 4 件套最优 seed，返回 `OptimizeResponse.diverse`；队伍组合池由 `candidates + diverse` 按签名去重，单角色结果仍只用 `candidates`。
- 求解运行在 Web Worker 中，每 2 万次组合回报一次进度。
- 辅助队伍评分使用编码字典序：阈值上限 → 团队贡献 → 充能 → 个人输出；展示值仍是实际队伍总伤害。

## 实现约定

- 初始三格队伍为空，不自动选择角色；未选角色时灵子下拉固定「请选择角色」，不再提供「不携带灵子」。解算期间左侧控制区用 `fieldset disabled` 整体禁用，完成后选中第一个已编入成员。
- 所有角色的装备元素筛选统一按角色主/副元素：主属性、词条 `attrs` 或 `effects` 中的元素增伤只要出现错误元素就排除该部位；`无` 也按元素处理，不额外放行。完全没有任何元素增伤的部件保留。现阶段优先保证配装合理；等有可靠的循环充能模型后，再评估是否允许用无效元素装备换取额外充能。
- 装备元素主词条只影响携带者自身，不进入队友拐力。
- 左侧拐力预览不展示依赖未解算装备的当前值；属性阈值类 buff 只显示静态上限「至多xx」，固定技能/灵子练度类 buff 按当前输入显示实际值。
- 队伍模式结果按全队总伤害取前 5 套完整方案，不再按每个角色单独排序；角色切换只改变当前方案中展示的配装，不改变方案顺序。`TeamSolveResponse.solutions` 是唯一排序来源，`members` 仅为兼容/摘要保留。
- 每套方案的队员面板必须从该方案自己的 `rawStats` 应用该方案的队友拐力，不能共用最优方案的 `buffedRaw`；候选克隆时保留 `baseStats`（局外面板），写入该方案的 `stats`、`rawStats`、`teamBuffs`、`combos` 与 `teamScore`。
- 结果卡「自身装备 / 队友拐力 / 提供拐力」上下排列，不并排。技能明细在队伍模式下用应用队友拐力后的面板重算；tooltip 的队友拐力卡同时显示角色名与来源，有效 buff 不列装备主属性卡。
- 属性表标题为「满buff面板」，5 列×2 行：第一行攻击/生命/防御/暴击率/暴击伤害，第二行超限强度/超限会心/通用增伤/能量回复增幅/冷却缩减。白字显示含队友增益的总值，金色「(+数值)」显示队友提供部分；全属性增伤与单属性增伤分列。元素标签在扣除自身与队友的全属性增伤后，单属性部分为 0 时隐藏；单属性仍有装备/队友来源时照常显示。`Candidate.baseStats` 保存局外面板用于计算差值，`Candidate.stats` 是应用队友拐力后的面板。
- 三阶面板必须分层：`11001/11003/11005` 是局外攻防生百分比，`1001/1003/1005` 只表示战斗内百分比；`2001/2003/2005` 是第二阶固定值。公式为 `(一阶×(1+局外%)+局外固定)×(1+战斗内%)`。装备主属性/纯数据词条、灵子副词条和套装的静态攻防生百分比进入局外池；技能/定弦/套装触发/队伍增益进入战斗内池。不要把两者相加进同一个分母，否则会高估角色自带战斗内攻击%。
- 愈伤的慈悲 4 件套文案「受治疗角色」必须进入队伍传播，不能只匹配「全队/主控/队友」；璐璐卡星携技 CD24、持续治疗 12 秒覆盖愈伤 30 秒 buff，标签应为可永续。
- 「自身装备」buff 栏只取 `candidate.buffs`（角色/装备/灵子/天赋自身来源），不能混入 `teamBuffs`。
- 结果卡默认只展开最优方案；其余方案折叠为标题栏，标题栏显示五件装备图标和展开提示。点击折叠卡任意处展开，展开后点击标题栏任意处收起；展开内容不改变原有布局。
- 队伍内同名套装的团队效果只取一份：2 件套不参与团队传播，4 件套效果由队伍中第一名携带该套装的成员提供，不叠加。
- 面板「通用增伤」只对应通用伤害增幅（stat 21），不含属性增伤、技能类别增伤、超限增伤、易伤、穿透、超限强度与暴击；显示 0 是正常结果。
- 提供拐力只展示当前定弦已解锁的团队效果；璐璐卡 1 弦暴伤、6 弦减防等条件效果按「条件」处理。
- buff 标签由 `src/model/buffTags.ts` 的 `classifyEffectTags` 统一分类：技能 CD < 持续、持续至战斗结束、叠层且持续 ≥10 秒 → 绿色「可永续」；无触发无持续 → 绿色「常驻」；触发条件/无持续时间 → 橙色「条件」；持续 < CD 且覆盖率 ≤50% → 红色「短时触发（Ns）」；覆盖率 >50% → 橙色「xx%覆盖」；无法判断持续/触发关系 → 不显示标签；目标减益另加蓝色「目标减益」并可与其他标签共存。团队手写 `perm()` 按「可永续」，其余手写非 perm 按「条件」。
- 「入场」类单独显示绿色「入场 (Ns)」，优先于短时/CD 判断。召唤物触发用 `summonCooldown` 关联到角色技能文本中对应召唤物的技能 CD（如木棺/智慧之灵→星鸣技）。「造成某属性伤害 / 造成超限伤害 / 获得或消耗印记」类，若角色自身有对应元素、超限耗印或印记获取能力，则按「可永续」处理；架势破坏/命中失衡目标类显示紫色「失衡」，不做持续时间/CD 判断，等架势机制落地后再接。
- 元素易伤暂用对应元素增伤索引承载，超限/直伤都会走同一个元素系数；卡面 label 显示「X易伤」，不要改成通用易伤。
- 窄屏（≤1000px）结算完成后滚动到结果面板顶部；宽屏回到页面顶部。

## 构建与部署

`pnpm build` 会在 `dist/` 生成完整静态站点，可部署到任意静态托管（Nginx、Cloudflare Pages、Vercel、对象存储等）。

本地构建默认使用根路径 `/`。部署到子路径（例如 `https://example.com/PromiliaGears/`）时：

```bash
GITHUB_PAGES=true pnpm build   # Vite base 变为 /PromiliaGears/
```

`.github/workflows/pages.yml` 在每次推送 `main` 后以 `GITHUB_PAGES=true` 构建并部署到 GitHub Pages：

- 线上地址：<https://jjackzhn.github.io/PromiliaGears/>
- Pages 的 Source 为 **GitHub Actions**。

