# Freedom（自由人生）个人财务自由管理器

> 产品需求 + 技术架构 + 详细设计 + 开发实施规格
>
> 规格版本 1.0 ｜ 中文（简体）｜ PWA 本地优先 ｜ 2026-12-15

## 0. 阅读约定与决策

本文为开发规格，不是投资建议，也不是已经开发好的软件。文中 MUST/必须为验收要求，后续/可选不属于当前版本完成条件。默认数值仅用于演示和测试，不代表使用者真实资产、收入或投资预期。个人与家庭信息由用户首次使用时录入。

| 决策项 | 本规格选定方案 |
|---|---|
| 产品名 | Freedom / 自由人生 |
| 使用人群 | 个人、夫妻共同维护的一个家庭账本；V1 不做不同登录身份 |
| 平台 | Windows Edge/Chrome、iPhone Safari 添加至主屏幕；兼容普通浏览器 |
| 运行方式 | Vue 3 PWA，无服务端，首次 HTTPS 加载后可离线 |
| 存储 | Dexie 封装 IndexedDB；每个浏览器/安装上下文数据独立 |
| 金额 | CNY，存储单位分；V1 不支持汇率及多币种 |
| 记账粒度 | 月度收支汇总为主，可录入多条收入/支出明细；不要求每日逐笔记账 |
| 时间范围 | 从用户选择的起始月份开始，未来模拟至自定义终止年龄（默认100岁） |
| 数据安全 | 不上传；备份默认加密；本地数据库 V1 未做应用级静态加密 |
| 目标 | 可用资产与生活成本、退休现金流、个人及家庭收入、历史资产快照 |
| 不做 | 自动绑定银行卡、自动交易、荐股、行情爬取、AI API、账户同步、税务申报 |
| 发布 | 静态构建，支持独立 HTTPS 域名及 GitHub Pages 子路径；不擅自公开发布 |

选择上述方案是基于此前讨论的 PWA 和低维护目标。对数据模型、默认目标年龄、事件粒度、备份协议等未逐项征求意见的实现细节，本文给出可修改的合理默认值。正式使用前，真实数据、支出预算、未来收入和养老金均需由用户确认。

## 1. 产品需求

### 1.1 解决的问题

1. 汇总夫妻双方的工资、存款、投资、房车、负债，而不需要把多份 Excel 来回整理。
2. 每月末更新各账户余额、月度收入和支出，自动形成不可被当前余额覆盖的历史记录。
3. 识别净资产、可用于退休生活的资产、即时流动资金三者区别。
4. 比较不同辞职年龄、降薪、半退休、买车、子女教育、退休后迁居等情景的资金轨迹。
5. 让用户知道如果现在停止获得工资，或若干年后停止获得工资，资产能维持多久。
6. 保持数据自主可迁移，避免丢失十年以上的财务记录。

### 1.2 典型用户操作

- 首次：创建家庭，添加本人、配偶（可选），设置出生年月、初始账户、月生活预算和规划年龄。
- 日常：收入到账后录入工资；支出可以月底一次录入；存款到期时维护账户信息。
- 月末：核对每个资产/负债账户余额；保存月末快照；查看收入、支出、储蓄和资产变化。
- 季度：打开退休模拟，更新收入、消费、收益率和重大事件假设，比较方案。
- 年末：查看年度报告，导出 Excel 和完整加密备份。
- 换设备：安装同一 PWA，导入完整备份并校验。设备间不会自动合并。

### 1.3 版本范围

| 模块 | V1.0（M0–M4） | V1.1（M5） | V1.2（M6–M7） |
|---|---|---|---|
| 家庭与成员 | 创建/编辑、本人/配偶/共有 | — | — |
| 首页/资产 | 全部分类、余额、负债、汇总 | — | 到期提醒与目标储蓄 |
| 月度快照 | 完整历史、补录、修订、趋势 | — | 年度深度统计 |
| 收入/支出 | CRUD、夫妻工资表、月汇总、分类 | — | Excel 映射导入/导出 |
| 退休规划 | 基础月度确定性模拟、保存方案 | 多成员收入、事件、对比、压力测试 | 年度报告、概率模拟（可选） |
| 数据安全 | 完整备份/恢复、存储检测、隐私显示 | — | 导出增强 |
| PWA | 安装、离线、更新提示 | — | 真机回归与发布加固 |

V1.0 要能独立使用；不把未实现的后续模块显示为可用功能。概率模拟仅为 M7 可选项，缺乏合理收益分布时不发布所谓成功概率。

### 1.4 功能需求编号

| ID | 需求 | 优先级 |
|---|---|---|
| FR-01 | 首次设置、家庭/成员信息维护 | P0 |
| FR-02 | 账户创建、编辑、停用、余额与负债录入 | P0 |
| FR-03 | 净资产、可用资产、流动性分层及归属统计 | P0 |
| FR-04 | 月度快照录入、历史补录、修订、趋势 | P0 |
| FR-05 | 收入、支出、分类、工资表与年度汇总 | P0 |
| FR-06 | 首页、金额隐藏、数据缺失状态 | P0 |
| FR-07 | 基础退休模拟、资金耗尽、购买力、保存方案 | P0 |
| FR-08 | 加密备份、完整验证、原子恢复 | P0 |
| FR-09 | PWA 安装、离线、更新提示、迁移保护 | P0 |
| FR-10 | 多成员收入/养老金、人生事件 | P1 |
| FR-11 | 多方案对比、风险压力测试 | P1 |
| FR-12 | Excel 工资导入、数据导出 | P1 |
| FR-13 | 年度报告、资产变化归因 | P1 |
| FR-14 | 到期提醒、目标储蓄、备份提醒 | P1 |
| FR-15 | 概率模拟 | P2（独立评审） |

## 2. 术语与财务口径（强约束）

### 2.1 账户与资产

每条账户对应一种实际资产或负债余额。账户不等同于银行卡号；不采集完整卡号、密码、身份证号。余额记录为非负整数分，负债通过 kind=LIABILITY 表达，不输入负数。货币余额输入支持两位小数，超出小数位直接提示，不默默截断。

| 指标 | 计算 | 注意 |
|---|---|---|
| 总资产 | Σ kind=ASSET 的余额 | 含房产、车辆、公积金等 |
| 总负债 | Σ kind=LIABILITY 的余额 | 不用负数二次抵扣 |
| 净资产 | 总资产−总负债 | 允许负数 |
| 可用金融资产（毛额） | Σ retirementEligible=true 的资产余额 | 自住房/自用车默认不计入 |
| 财务自由可用净额 | 可用金融资产−全部未清偿负债 | 保守口径，允许负数 |
| 即时可用资金 | Σ 流动性 IMMEDIATE 且可用的资产 | 不自动扣除负债；另展示30天到期债务（仅有数据时） |
| 定期/受限可用资产 | retirementEligible=true 但非 IMMEDIATE 的余额 | 可能无法立即变现，不等于应急资金 |
| 月度现金结余 | 外部现金收入−实际消费及非消费外部现金流出（见2.3） | 不等于账户余额变化 |
| 储蓄率 | (外部收入−消费支出)/外部收入 | 收入≤0 时 N/A；可为负 |
| 静态可生活月数 | max(可用净额,0)/月生活费 | 生活费为0或未知则 N/A；不考虑收益或通胀 |

V1 模拟默认初始资金=max(可用净额,0)，即假设所有负债已从可用资金中一次性清偿；若可用净额为负则提示净额不足，不显示“可以立即退休”。不得在此模式下又自动扣同一负债本金或未来还款。用户如果希望按贷款现金流还款，可在自定义初始资金模式中使用毛额并手动添加全部未来债务支付，UI 必须提示不可重复计入。若含受限资产，提示默认假设可按账面值变现；可切换仅即时可用资金减全部负债作为更保守起点。

历史快照按当时余额、当时类别、归属、流动性和是否可用计算；编辑当前账户属性不改变历史。当前已停用账户应先核对为0才可停用，若有余额必须先更新为0或纠正。历史保留。

### 2.2 账户类别默认映射

| code | 中文 | kind | retirementEligible 默认 | liquidity 默认 |
|---|---|---|---|---|
| CASH | 现金 | ASSET | true | IMMEDIATE |
| BANK_DEMAND | 活期存款 | ASSET | true | IMMEDIATE |
| BANK_TERM | 定期存款 | ASSET | true | TERM |
| E_WALLET | 微信/支付宝 | ASSET | true | IMMEDIATE |
| MONEY_FUND | 货币基金 | ASSET | true | MARKET |
| FUND | 基金 | ASSET | true | MARKET |
| STOCK | 股票 | ASSET | true | MARKET |
| WEALTH | 银行理财 | ASSET | true | TERM |
| GOLD | 黄金 | ASSET | true | MARKET |
| HOUSING_FUND | 公积金 | ASSET | false | RESTRICTED |
| PENSION_ACCOUNT | 养老个人账户 | ASSET | false | RESTRICTED |
| HOME | 房产 | ASSET | false | RESTRICTED |
| CAR | 车辆 | ASSET | false | RESTRICTED |
| RECEIVABLE | 应收款 | ASSET | false | RESTRICTED |
| OTHER_ASSET | 其他资产 | ASSET | false | RESTRICTED |
| MORTGAGE | 房贷 | LIABILITY | false | RESTRICTED |
| CAR_LOAN | 车贷 | LIABILITY | false | RESTRICTED |
| CREDIT | 信用卡未还余额 | LIABILITY | false | RESTRICTED |
| OTHER_DEBT | 其他负债 | LIABILITY | false | RESTRICTED |

MARKET 指需交易或赎回才能到账，不保证当天可用。允许用户修改资产默认属性，但对 HOME/CAR/RESTRICTED 设置为可用时明确提示变现假设。养老金月收入与养老个人账户不能默认同时计入可用资产。

### 2.3 收支与非消费现金流

采用月度统计账本，不是银行流水总账。账户余额由用户核对并更新；录入收支不会自动改变账户余额，不要求平衡分录。此规则必须在收支页面可见。禁止将转账双方当作收入/支出。

`FlowKind`：

- INCOME：税后实发工资、奖金、补贴、副业、赠与、其他外部收入；不含账户间划转和投资赎回本金。投资利息/分红如作为现金收入录入，不能再将同一金额计入投资收益归因。
- EXPENSE：住房租金、餐饮、交通、医疗、旅行、保险、教育、消费、利息和其他已消费金额。购置列入资产的汽车/房产本金不作为消费支出，另记 CAPITAL_OUT；不资本化的小额物品正常消费。
- CAPITAL_OUT：购置已计入资产的大额物品、投资体系外资产购置、贷款本金偿还等非消费外部现金支出；投资账户间划转不属于此类。
- CAPITAL_IN：贷款收到的款项、已记录的非金融资产出售取得的现金等非消费外部现金流入。
- TRANSFER：账户之间划转，V1 只作备注记录（可选记录来源/去向）；不影响任何收入、支出、结余指标。

月度现金结余 = INCOME − EXPENSE + CAPITAL_IN − CAPITAL_OUT。
净储蓄（收支口径）= INCOME − EXPENSE。
工资统计 = INCOME 且 category=SALARY；年终奖、其他收入单独列示，合计必须包含其他收入。
信用卡消费按实际消费月份归类；还信用卡不得重复记录消费。贷款本金和利息分开。

示例：工资20,000元，消费8,000元，偿还本金3,000元，银行卡转支付宝5,000元；净储蓄12,000元，现金结余9,000元，储蓄率60%。转账不参与计算。

### 2.4 资产变化及收益归因

两个连续完整月末净资产差 = 期末净资产 − 期初净资产。资产增长率仅当期初净资产>0时计算。不能将净资产增长率显示为投资收益率。

V1 不自动推算投资收益。V1.2 提供用户确认的归因项目：现金利息/分红（已计入收入则不重复）、未计入收入的净投资价值变化、非金融资产估值变化、其他已知净资产调整。归因公式：

`未解释差额 = 净资产变化 − 净储蓄 − 未计入收入的投资净收益 − 非金融资产估值变动 − 其他净资产调整`。

贷款本金偿还、按公允账面金额购入资产或出售资产原则上改变资产/负债构成但不直接增加净资产；实际买卖价与账面价值的差异作为估值/其他调整。禁止把未知差额自动标为投资收益。缺少完整快照或月度收支未确认时，不输出完整归因结论。V1.2 投资收益只支持手工确认金额，不承诺自动计算 XIRR（后续另立需求）。

## 3. 页面与交互详细设计

### 3.1 导航及响应式布局

手机底部五个入口：首页、资产、收支、规划、我的。桌面左侧固定侧栏，右侧主内容，最大内容宽度约 1440px。移动端宽度 320px 起不出现页面级横向滚动；宽表允许自身横向滚动。桌面 1024px 以上双栏布局，768px 以下单栏。支持系统浅色/深色及手动切换。采用绿色/青色作为品牌色，但涨跌以正负号和文字共同表达，禁止仅靠颜色。

| route（hash） | 页面 | 最小版本 |
|---|---|---|
| /onboarding | 初始化向导 | 1.0 |
| /dashboard | 首页 | 1.0 |
| /assets | 资产列表及汇总 | 1.0 |
| /assets/new | 新建账户 | 1.0 |
| /assets/:id | 账户详情/编辑 | 1.0 |
| /snapshots | 月度快照历史 | 1.0 |
| /snapshots/:month | 月末结账/快照详情 | 1.0 |
| /cashflow | 月度收支 | 1.0 |
| /cashflow/salary | 工资年度台账 | 1.0 |
| /planning | 方案列表、退休规划 | 1.0 |
| /planning/:id | 方案编辑与结果 | 1.0 |
| /planning/compare | 方案对比 | 1.1 |
| /planning/:id/events | 重大事件 | 1.1 |
| /reports | 年度财务报告 | 1.2 |
| /goals | 储蓄目标 | 1.2 |
| /settings | 设置及存储 | 1.0 |
| /settings/backup | 备份与恢复 | 1.0 |
| /settings/import | Excel 导入 | 1.2 |

应用启动时先完成数据库打开和迁移；未初始化跳到 onboarding。无效 ID 显示“记录不存在”并返回。编辑表单有未保存变更时，离开路由、应用更新前提醒；不使用浏览器刷新模拟保存。

### 3.2 首次初始化（FR-01）

分三步：①家庭名称、本人昵称与出生年月（YYYY-MM）、可选添加配偶；②新增账户（可跳过）及当前余额、余额日期；③退休模拟预算（可跳过），选择当前月生活费、每月净储蓄、计划退休年龄。人民币默认，不自动填入聊天中提到的真实数据。

允许只用一个人；配偶加入后不改变既有归属。出生年月用于年龄推算，不需要日或证件号码。本人为参考成员，不能删除；其他成员若被引用只能停用，不得静默迁移记录。家庭共有归属使用 ownerType=HOUSEHOLD、ownerMemberId=null，不能把共有金额重复计入两人名下。

初始化完成后进入空账本首页；可开启独立演示模式（使用不同 DB 名），演示和真实数据不可互相混入。无账户时页面显示“添加第一个账户”，不能把缺失数据解释为实际资产0或已完成财务目标。

### 3.3 首页（FR-06）

顶部：家庭名称、当前余额汇总日期（混合日期需标识）、金额隐藏开关、最近备份日期。

核心：净资产、可用净额、即时可用资金、负债、当月收入/支出/净储蓄、上次完整月末净资产、本年变化、静态可生活月数、默认规划方案退休时资产及首次耗尽月份。

图表：历史快照净资产/可用净额双线图；当月收入/消费支出柱图（有记录且标记完成才显示可比较结果）；资产分类分布（仅资产毛额、正数）。没有连续月末快照时不显示同比/环比结论；没有完成收支时展示“本月录入中”。

快捷操作：添加账户、录入工资、更新余额、月末结账、退休规划。隐藏金额时所有卡片、图表 tooltip、列表、输入以外的敏感展示统一遮罩，图表可整体隐藏；导出时再次提醒。它不是身份验证。

### 3.4 资产账户（FR-02/03）

列表按资产/负债切换；支持按所有者、类别、状态筛选，名称搜索；金额/日期排序。默认只显示活跃账户，已关闭可单独查看。按归属显示本人、配偶、家庭共有小计，并给家庭总计。

账户字段：名称（1–60字符）、类别、归属、余额、余额日期、机构名称（选填）、备注（≤500）、是否纳入退休可用资产、流动性、购买/到期日期（选填）、年利率（选填）、本金（选填，仅展示）。负债可填预计到期日；不自动生成还款计划。余额可以为0，不能为负；日期不能晚于当前本地日；到期日可以在未来。

详情：当前余额、最新更新时间、所有快照中的该账户余额（包含归属快照）、到期信息、编辑和停用。编辑余额与属性保存后不修改历史。账户类别不可跨 ASSET/LIABILITY 编辑；录错类型需在无引用时删除重建，有引用时关闭并新增正确账户，修订历史快照需显式操作。

删除规则：无历史快照、无收支引用、无目标引用时可二次确认硬删除；有引用只允许停用。关闭账户必须余额为0。历史补录可选择当月存在的已停用账户。

### 3.5 月度快照（FR-04）

关键设计：保存真实历史的完整集合，而不是每月覆盖账户表。一个家庭一个月份最多一份当前有效快照；快照修订采用 revision 增加并记录修订原因，旧版本存档。月份选择 YYYY-MM，结账不能超过当前月；本月如尚未到月末，标为 PREVIEW，不作为正式月末数据。仅在本月最后一日或之后允许 FINAL。

录入流程：选月份 → 读取该月应存在账户（openedOn≤月末，未在月初之前关闭；同月关闭的账户仍可填0）→ 初始化建议值（历史月优先复制之前的快照，当前最新月可复制当前余额）→ 每条用户确认或“确认全部” → 显示缺失/额外账户 → 保存。建议值不能自动成为已确认历史。用户可为遗漏历史账户先补建账户，填写准确开立日期。没有任何账户时也可记录明确的全零历史，但需二次确认。

正式保存条件：所有应存在的账户都有一条已确认余额（包括0），月份合法，无重复账号，无未知引用。存入 `SnapshotItem` 中的类别、归属等属性采用当时真实值（默认当前属性或上一快照，允许调整历史属性，不回写当前账户）。快照不是余额事件流水；不会因保存历史快照覆盖当前账户。

另提供“以本次结账更新当前余额”选项：仅当最新月份结账且快照日期≥账户现有 balanceDate 时可更新相应当前余额，默认关闭；在同一事务内完成，明确预览被更新账户。补录旧月禁止更新当前余额。

快照状态：PREVIEW / FINAL；PREVIEW 可覆盖修改，不计入正式趋势。FINAL 修订时必填原因，先写新修订和明细再原子切换当前有效 revision，保留旧版。删除 FINAL 需二次确认、记录原因，采用逻辑删除。重新创建保持 revision 递增。删除不回滚账户当前余额。

列表：月份、总资产、负债、净资产、可用净额、与上一连续月份变化。月份有空缺显示缺口，禁止使用跨月差称为“本月增长”。趋势图按时间排序，不自动插值。

### 3.6 收支与工资表（FR-05）

收支页：月选择器，收入、消费支出、净储蓄、现金结余、储蓄率；明细按日/录入顺序，支持新增/编辑/删除、成员/分类过滤。默认可直接输入月汇总，日期自动填当月最后一个有效日期（本月使用今天），可手工修改。未来实际收支不可录入，未来只在规划中建模。

类别建议：
- 收入 SALARY、BONUS、SUBSIDY、SIDE_JOB、INTEREST_DIVIDEND、GIFT_IN、OTHER_INCOME。
- 消费 HOUSING、FOOD、TRANSPORT、SHOPPING、TRAVEL、MEDICAL、EDUCATION、INSURANCE、INTEREST_COST、ENTERTAINMENT、PARENT_SUPPORT、OTHER_EXPENSE。
- CAPITAL_OUT / CAPITAL_IN / TRANSFER 独立类别及说明。

金额必须>0；日期为有效 ISO 本地日期；成员归属必选；备注可空；收支来源 MANUAL / IMPORT。收入、支出均支持单条汇总或多条明细；同一类别同月份已经存在汇总条目时再录明细，提示检查是否重复，但不自动删除。月度状态 DRAFT / CONFIRMED；确认时用户声明本月收入及支出已完整录入，无收入/支出可明确确认为0。已确认月发生增删改时自动变回 DRAFT。导入同样处理。

工资年度表：成员行+月份列，显示每人每月 SALARY 合计、个人其他收入、家庭共有其他收入、家庭年度总收入；奖金/其他收入纳入合计。移动端可切换按月份纵向显示。支持年度选择，不限制至2040年。点击工资单元格跳到筛选后的真实记录；快速编辑在没有工资时创建一笔工资，有且仅有一笔时编辑，有多笔时必须进入明细，不自动覆盖。年度合计有未确认月份时显示“已记录合计”并列出缺失月份。

### 3.7 退休规划（FR-07/10/11）

规划首页：保存的方案列表（默认方案、复制、重命名、删除、设为默认），新建基础方案。默认方案不能直接删除，需切换其他方案或清除默认设置。方案使用冻结的初始资产与参考月份，避免历史方案因当前资产变化无声改变。新建从当前资产及日期建议初值；手工填初值需标识；用户点击“按当前资产重新基准”才重设参考日期和初值，并预览日期变化及事件合法性。

基础参数：参考成员、起始月份（第一模拟月）、初始可用资金、计划退休年龄（转为月份，可直接编辑退休年月）、预测终止年龄（默认100）、工作期每月净储蓄、退休期每月生活费（基准月物价）、工作/退休年化名义净收益率、年通胀率、工作期净储蓄年增长率（默认0）、预留资金（默认0）。

高级参数：多成员收入及退休年龄、阶段性收入、养老金、子女/买车/买房/医疗事件、工作期生活费、实际现金流、事件通胀设置、风险冲击等见第6章。

结果：计划退休月开始时资产、折合基准月购买力、退休首月支出、首次资金不足月份/年龄、终止月余额、首次低于预留资金月份、累计收入/支出/投资变化、风险提示。折线图支持名义/实际购买力切换；工作与退休阶段区分；耗尽点、重大事件标记；支持月度明细表和年度聚合。

无耗尽只能显示“模拟期内未耗尽（截至×年×月）”，不能写“永不耗尽”或“已保证财务自由”。未填支出不得将其默认为0；明确输入0时提示需要核对。起始资产或现金流缺失不能运行。所有收益率为用户假设，不推荐具体理财产品。

### 3.8 设置、备份与数据（FR-08/09）

个人/家庭资料、成员、主题、金额隐藏、默认规划、应用版本、存储状态、上次备份时间、导出/导入、PWA 安装说明、数据清空。清空必须输入指定确认文字并提供先导出备份入口。清空真实账本不得影响演示库；恢复失败不得触发清空。

### 3.9 年度报告、目标、提醒（V1.2）

年度报告：年度收入及成员占比、消费、净储蓄、储蓄率、年初（上年12月 FINAL）/年末（本年12月 FINAL）净资产、增长额/率、可用资产变化、已确认月份数、归因（如有）。非完整年度用“截至最近完整月份”，不可伪造期初。支持打印样式和本地 Excel 导出，不依赖 PDF 后端。

目标：名称、目标金额、截止月份、分配来源（账户或手工目标金额）、优先级、备注；默认仅虚拟划拨，不能增加资产总额。多个目标绑定同账户时合计分配不得超过账户余额；余额减少导致超额时提示重新分配，不静默改账。财务自由进度使用用户选择目标金额；可选按年度生活费/自定义提取比例作静态参考，标注不保证长期退休。

提醒：定期存款/理财到期（未来30/7天、已过期）、备份超过30天、当月结账缺失，应用打开时计算；不承诺 iOS 离线后台定时通知。重复提醒可按事项和日期消除，更新后重新计算。

## 4. 数据库详细设计

### 4.1 基础约束

数据库名 `freedom-prod`（演示库 `freedom-demo`）。V1 一个家庭账本，但所有业务表保留 householdId 便于导出校验和未来扩展。ID 使用 `crypto.randomUUID()`；时间戳统一 ISO UTC，业务日 `YYYY-MM-DD`、月份 `YYYY-MM` 按用户本地日历处理，不使用 `new Date('YYYY-MM-DD')` 推导本地日期。所有对象由 Zod 验证；字段缺省值仅按 migration 规则填充。单笔金额上限 1e12 分（人民币100亿元，即10000000000元），汇总和预测中间值使用 Decimal；持久化和转为 JS number 前校验 Number.isSafeInteger。利率用整数基点（bps，100 bps=1%），允许负值但年化收益率必须大于 -100%。

记录共通字段 `id:string, householdId:string, createdAt:string, updatedAt:string`，除特别声明外所有业务表均包含。`?` 表示可空/缺省，序列化统一使用 null 表示明确空值（备份 schema 中固定）。业务删除默认软删除仅在明确规定的表使用，其他 CRUD 可硬删除但必须检查引用。不存在的引用不得落库。唯一约束在 Dexie index 与 service 中双重检查。

### 4.2 表结构

| 表名 | 关键字段（除共通字段外） | 业务约束 |
|---|---|---|
| households | name, currency='CNY', referenceMemberId, initializedAt | 单账本；初始化原子提交 |
| members | name, birthMonth, role=SELF/PARTNER/OTHER, active | SELF 唯一，不可删除 |
| accounts | name, kind, category, ownerType, ownerMemberId?, institution?, balanceCents, balanceDate, retirementEligible, liquidity, openedOn, closedOn?, active, principalCents?, annualRateBps?, maturityDate?, note? | LIABILITY 不可 eligible；active=false 余额为0 |
| snapshotHeads | month, activeRevision, deleted, deletionReason? | householdId+month 唯一 |
| snapshots | headId, month, revision, state=PREVIEW/FINAL, asOfDate, reason?, expectedAccountIds:string[] | headId+revision 唯一；历史版本只读 |
| snapshotItems | snapshotId, accountId, nameAtSnapshot, kind, category, ownerType, ownerMemberId?, balanceCents, retirementEligible, liquidity, confirmed | snapshotId+accountId 唯一；属性复制，不动态 join 覆盖 |
| cashflows | date, month, kind, categoryCode, ownerType, ownerMemberId?, amountCents, note?, source, importKey?, fromAccountId?, toAccountId? | month=date前7位；仅 TRANSFER 可填来源/去向；importKey 如有则全库唯一（拼入 householdId） |
| categories | code, name, kind, active, builtin | householdId+kind+code 唯一；被引用不可改 code/kind |
| monthClosings | month, status=DRAFT/CONFIRMED, confirmedAt? | householdId+month 唯一；修改收支同事务置 DRAFT |
| plans | name, modelVersion=1, referenceMemberId, baselineMonth, initialAssetCents, initialMode, initialSourceDate?, retirementMonth, endMonth, mode, workSavingCents?, retirementExpenseCents, workReturnBps, retiredReturnBps, inflationBps, savingGrowthBps, reserveCents, workExpenseCents?, workExpenseGrowthBps?, notes? | 基准月与退休/月终止规则见6；计划独立冻结 |
| planIncomeStreams | planId, memberId?, name, type=SALARY/PENSION/OTHER, amountCents, startMonth, endMonth?, growthBps, priceBasis=BASELINE/AT_START | M5；仅详细模式 |
| planEvents | planId, name, type=OUTFLOW/INFLOW, startMonth, endMonth, frequency=ONCE/MONTHLY/ANNUAL, amountCents, growthBps, priceBasis, enabled, note? | M5；每期确定金额，非现实记账 |
| planShocks | planId, name, month, lossBps, enabled | M5；一次性资产冲击，0–10000bps |
| attributions | month, investmentNetCents, nonFinancialRevalueCents, otherAdjustCents, note?, confirmed | M6；signed cents；householdId+month 唯一 |
| goals | name, targetCents, dueMonth?, note?, active | M6；目标金额>0 |
| goalAllocations | goalId, accountId?, amountCents | M6；null 手工虚拟分配，禁止计入净资产 |
| importBatches | filename, sourceHash, importedAt, rowCount, format, note? | M6；不保存原始文件内容 |
| settings | householdId, key, value | householdId+key 唯一；按 key 的独立 schema |

`ownerType` = MEMBER / HOUSEHOLD。MEMBER 必须引用同账本成员，HOUSEHOLD 必须 null。`initialMode` = NET_AVAILABLE / IMMEDIATE_NET / CUSTOM。`mode` = SIMPLE / DETAILED（V1.0 只允许 SIMPLE）。所有方案、收入流、事件、冲击通过同一服务处理；复制方案须重新生成自身与子记录ID。删除方案同时删除子记录；默认方案引用在同事务维护。

`settings` key：`theme` SYSTEM/LIGHT/DARK、`hideAmounts` boolean、`defaultPlanId` uuid/null、`lastExportAt` ISO/null、`lastVerifiedRestoreAt` ISO/null、`dataRevision` uuid（每次业务写事务原子更新；恢复后重新生成，不沿用备份中的值）、`backupReminderDays` 默认30、`currency` CNY、`locale` zh-CN。设备级主题等可保留本地偏好；完整备份中包含上述业务设置，恢复时清空不适用的临时 UI 状态。`lastExportAt` 仅指备份文件已成功生成并交由浏览器保存，不表示已验证可恢复。

### 4.3 Dexie 索引（逻辑 schema，编码时加具体类型）

```ts
const stores = {
  households: 'id',
  members: 'id, householdId, [householdId+role]',
  accounts: 'id, householdId, [householdId+kind], [householdId+category], ownerMemberId, maturityDate',
  snapshotHeads: 'id, &[householdId+month]',
  snapshots: 'id, householdId, &[headId+revision], [householdId+month], headId',
  snapshotItems: 'id, snapshotId, accountId, &[snapshotId+accountId]',
  cashflows: 'id, householdId, [householdId+month], [householdId+month+kind], ownerMemberId, &importKey',
  categories: 'id, &[householdId+kind+code]',
  monthClosings: 'id, &[householdId+month]',
  plans: 'id, householdId',
  planIncomeStreams: 'id, planId',
  planEvents: 'id, planId',
  planShocks: 'id, planId',
  attributions: 'id, &[householdId+month]',
  goals: 'id, householdId',
  goalAllocations: 'id, goalId, accountId',
  importBatches: 'id, householdId, sourceHash',
  settings: 'id, &[householdId+key]'
};
```

建议在初始 schema 创建后续表但尚未开放功能；如选择增量增加表，必须升级 DB schema version 并编写迁移测试。`importKey` 未使用时字段缺省而非 null，避免误解唯一索引。布尔值不做 IndexedDB key。历史快照与项目级配置表均禁止使用跨账本数据。

### 4.4 事务与并发

- 初始创建：households+members+categories+settings 同一事务；失败全回滚。
- 结账：head+snapshot+items+可选 accounts 同一事务；写入前校验 head 最新 revision，冲突时要求重新加载，不覆盖另一个窗口的结账。
- 收支 CRUD：cashflows+monthClosings 同一事务；跨月编辑将旧月与新月同时标为 DRAFT。
- 导入：解析、hash、冲突预览在事务外完成；写入前事务内重新校验最新数据；批次、明细、月份状态一起提交。
- 恢复：解密/解析/验证/迁移在事务外完成；全部表在同一读写事务内替换；任何异常 abort。禁止先删除数据库再导入。事务内避免等待网络、Web Crypto 或非 IndexedDB 异步操作。
- 编辑：service 比较 expectedUpdatedAt 或 revision（推荐再加 integer version 防同毫秒碰撞），冲突显示“数据已被其他窗口修改”。表单保存按钮防重复触发。可用 BroadcastChannel 提示其他同源标签重新读取，但不能代替事务。

### 4.5 数据容量

目标支持 50 年×12 月×200 账户≈120,000 快照明细、50,000 收支记录、100 方案；列表分页（默认50条），图表查询只载入需要的月份，年度聚合在 domain 层或专用 worker。金额汇总避免 JS 浮点累计。备份明文上限100 MiB，导入 Excel 上限20 MiB/50,000 非空行；超限提示分批处理。基于测试机器实测性能，不能未测试就声称满足。

## 5. 应用架构与代码组织

### 5.1 技术选型

Vue 3、TypeScript strict、Vite、Pinia、Vue Router（hash）、Tailwind CSS（或少量 CSS variables 与自建控件）、ECharts（按需）、Dexie、Zod、decimal.js、vite-plugin-pwa、Excel 解析库（优先本地打包的 SheetJS 合规发行版本，核对许可证与供应链；不从 CDN 动态执行）。测试 Vitest、fake-indexeddb、Playwright；ESLint+Prettier。

选兼容稳定版本并锁定，不硬编码本文件撰写时未经验证的版本号。使用 Node 受支持的 LTS，README 记录实测版本。前端运行不需要 Node、Java 或后端进程。图表及 Excel 可按模块懒加载，但所有核心离线 chunk 必须预缓存。

### 5.2 推荐目录

```text
Freedom/
  AGENTS.md
  DESIGN.md
  ACCEPTANCE.md
  finance-fixtures.json
  README.md
  PROGRESS.md
  package.json
  package-lock.json
  vite.config.ts
  public/icons/              # 192/512 PNG、maskable、apple-touch-icon
  src/
    main.ts
    App.vue
    router/index.ts
    styles/                 # tokens、responsive、print、theme
    domain/
      types.ts
      money.ts              # cents parser、Decimal rounding、formatter helpers
      calendar.ts           # month arithmetic、age、calendar validation
      assets.ts
      cashflow.ts
      snapshots.ts
      projection.ts         # 纯函数，无 IO
      scenarios.ts
      reports.ts
      validators.ts
    db/
      database.ts
      schema.ts
      migrations.ts
      repositories/
    services/
      onboarding.service.ts
      account.service.ts
      snapshot.service.ts
      cashflow.service.ts
      plan.service.ts
      backup.service.ts
      excel.service.ts
    stores/                 # UI state, reactive read models
    composables/            # usePrivacy, usePwaUpdate, useUnsavedChanges
    components/             # MoneyInput, MonthPicker, StatCard, Chart, ConfirmDialog
    views/                  # routes
    workers/                # 可选 projection、import worker
    pwa/                    # update and storage lifecycle
  tests/unit/
  tests/integration/
  tests/e2e/
  .github/workflows/ci.yml
  .github/workflows/deploy.yml  # 可选，默认手动触发/明确授权后部署
```

依赖方向：views → composables/stores → services → repositories/db；services → domain；domain 不依赖其他层。应用内部 TypeScript service 接口替代 REST API。禁止组件绕过 service 修改数据。结果缓存可重算，不作为备份权威数据。

### 5.3 核心内部接口（实现契约）

```ts
type Cents = number; // safe integer；所有入口需运行时校验
type Month = string; // YYYY-MM
interface AssetTotals {
  assetsCents: Cents; liabilitiesCents: Cents; netWorthCents: Cents;
  eligibleGrossCents: Cents; eligibleNetCents: Cents; immediateCents: Cents;
}
interface CashflowTotals {
  incomeCents: Cents; expenseCents: Cents; capitalInCents: Cents;
  capitalOutCents: Cents; savingCents: Cents; cashSurplusCents: Cents;
  savingRate: number | null; // ratio, not percent
}
// ProjectionInputs/MonthlyRow/ProjectionResult 见第6章。
// 纯函数；所有输入由 service 校验后传入。
function summarizeAssets(rows: AssetValuation[]): AssetTotals;
function summarizeCashflows(rows: Cashflow[]): CashflowTotals;
function project(inputs: ProjectionInputs): ProjectionResult;
function comparePlans(inputs: ProjectionInputs[]): ComparisonResult;
// service 采用 Result<T,DomainError> 或统一 typed exception，禁止静默吞错。
accountService.save(input, expectedVersion?): Promise<Account>;
snapshotService.save(input, expectedRevision?): Promise<Snapshot>;
cashflowService.confirmMonth(month): Promise<void>;
planService.run(planId): Promise<ProjectionResult>;
backupService.exportEncrypted(password): Promise<Blob>;
backupService.inspect(file, password): Promise<RestorePreview>;
backupService.restore(validatedCandidate, expectedDataVersion): Promise<void>;
```

上述代码为接口伪代码，不可直接作为一个 TS 文件编译；Codex 需补充具体类型及声明。所有错误应提供面向用户的中文提示，内部区分 VALIDATION、CONFLICT、NOT_FOUND、STORAGE_QUOTA、UNSUPPORTED_SCHEMA、BACKUP_AUTH_FAILED、IMPORT_DUPLICATE、COMPUTATION_RANGE 等，禁止输出真实财务字段内容到日志。

## 6. 财务计算引擎（核心）

### 6.1 时间口径

- 模拟时间使用整月，`baselineMonth` 为第一个月，初始资产为该月开始时的资金；当前余额日期作为来源元数据。默认以当前月作为基准并提示“以当前余额近似月初”，推荐使用上一个完整月末余额对应的次月作为基准。已发生的本月收入或消费不自动重新加入模型，用户可将基准改为次月并确认起始金额。
- `retirementMonth` 为第一个无工作期净储蓄的月份（SIMPLE）；等于 baseline 代表立即退休。工作阶段月份 m < retirementMonth。详细模式其他成员可以继续有工资，不受参考成员退休月份自动截断。
- `endMonth` 为最后模拟月份（含），默认参考成员100周岁所在月份；最大跨度120年=1440个月。若退休月份>终止月份，不允许保存；若从当前月开始且已经超过100岁，要求重新填写终止年龄。
- 年龄计算：`monthsBetween(birthMonth, month)`，整岁=floor(月差/12)。生日只精确到月；退休年龄转换为 birthMonth + 12×age。
- 月利率由有效年利率折算 `monthlyRate=(1+annualRate)^(1/12)-1`，绝非简单 annualRate/12。年化收益率是扣除税费后的名义假设，不代表未来收益。
- 月度通胀因子 `inflationFactor(t)=(1+inflationAnnual)^(t/12)`，t 从0起。退休支出为基准月物价，退休首月也考虑通胀。工作期净储蓄按单独增长率增长，不重复叠加通胀。

### 6.2 输入、校验与默认

| 参数 | 规则 |
|---|---|
| initialAssetCents | ≥0；超过上限拒绝；使用自定义毛额须注明负债处理 |
| baselineMonth / retirementMonth / endMonth | 合法，baseline≤retirement≤end；总月数≤1440 |
| workSavingCents | signed cents；允许净支出导致负储蓄，默认不预填真实数字 |
| retirementExpenseCents | ≥0；必须显式输入；0需确认 |
| workReturnBps / retiredReturnBps | -9900 至 10000（-99%至100%）；默认300bps仅为演示假设，新建需确认 |
| inflationBps | -500 至 3000；默认200bps，允许通缩 |
| savingGrowthBps | -9900 至 10000；默认0 |
| reserveCents | ≥0；仅预警阈值，不从初始金额再扣除；如用户已排除预留资金，阈值设0避免双计 |
| detailed workExpenseCents | ≥0，详细模式必填；价格基准为 baseline |
| streams/events/shocks | 起止月份合法且不超方案边界，金额非负，增长率同上，lossBps 0–10000 |

使用 decimal.js（精度至少40位，ROUND_HALF_UP）。所有真实金额存整数分；预测采用 Decimal，月度规则如下。运算超出安全展示范围（任一余额/流量绝对值>Number.MAX_SAFE_INTEGER分）停止计算并提示参数超范围，不输出 Infinity/NaN 或误导图表。

### 6.3 逐月计算顺序（唯一权威口径）

采用“月初余额先承受风险冲击，再获得月度投资收益，月底统一收付现金”的确定性简化模型。真实消费在月内发生，此模型不保证月内流动性；报告说明假设。

1. `opening = previous closing`，首月为 initial。
2. 当月有效冲击按 `shock.id` 字典序依次作用于当前正余额，每次损失 `round(openingAdjusted × lossBps / 10000)`；总损失记为 `shockLoss`，不可把余额扣成负数。
3. `investmentReturn = round((opening - shockLoss) × monthlyRate)`；只对正的可投资余额计算收益，0余额无收益。
4. 根据阶段和模式计算收入与支出。基础 SIMPLE：工作期 `workNetSaving = round(workSavingCents × (1+savingGrowth)^(t/12))`，正数记为 `baseIn`，负数绝对值记为 `baseOut`；退休期 `baseOut = round(retirementExpenseCents × inflationFactor(t))`，`baseIn=0`。两种阶段不重叠。
5. 详细 DETAILED（M5）：`baseIn` 为所有当月生效的收入流之和；`baseOut` 为当月阶段生活费（工作期使用 workExpenseCents×独立增长因子，退休期使用 retirementExpenseCents×通胀因子）；不再使用 workSavingCents。养老金作为收入流计入，不自动假设法定领取年龄或金额。
6. 汇总重大事件的额外流入 `eventIn` 与流出 `eventOut`。不重复计入 baseIn/baseOut；UI 提醒已包含在生活费中的子女/旅行等项目不要再次添加。
7. `available = opening - shockLoss + investmentReturn + baseIn + eventIn`；`requested = baseOut + eventOut`；`paid = min(available, requested)`；`shortfall = requested - paid`；`closing = available - paid`。所有金额为分，不能出现负的 closing。不足部分不会凭空生成贷款；单独累计 unmetCashflow，后续资金可恢复，但不能抹掉历史缺口或自动偿还缺口。
8. `realClosing = round(closing / (1+inflationAnnual)^((t+1)/12))`，因为 closing 位于下个月开始。退休开始资产取退休月 opening（冲击发生前），实际购买力以退休月 t 折现。预留资金风险以 closing < reserveCents（名义固定阈值）判定；不扣除阈值。
9. 首次资金不足定义为首个 shortfall>0 的月份。首次余额为0另记 `firstZeroBalanceMonth`（初始为0则标记基准月），不得将刚好花完且没有缺口称作当月支出未满足。结果提供两者并明确区别。首次不足发生在工作期也需显示。期末余额0但没有缺口时明确提示“余额已用完，模拟期内尚无未满足支出”。
10. 每月记录字段完整存于临时结果；预测结果按需重算。每个金额在形成单项现金流/收益时四舍五入到分。不要对月利率本身提前舍入，不得用浮点运算替代 Decimal。

### 6.4 收入流、重大事件与压力测试（M5）

收入流：工资、养老金、副业等；各成员分别设 startMonth、endMonth（含，可为空代表至方案末）、金额、年增长率；可用多个不重叠或显式叠加的收入流模拟降薪、失业、换工作。参考成员退休后工资是否停止由具体流的截止月控制，默认自动建议截止为 retirementMonth前一月；编辑退休月份时提示同步调整而非静默改写。

事件：一次性（ONCE：仅 startMonth，endMonth=startMonth）；每月（MONTHLY：起止含）；每年（ANNUAL：从 startMonth 起每12个月，包含最后符合日期的月份）。`priceBasis=BASELINE` 则金额按相对于基准月的 t 乘增长率；`AT_START` 则从事件/收入流起始月开始计算增长率。事件增长率用户可设等于通胀率或0，不自动再乘通胀。禁用的事件不参与模拟。

例如：2028-01 买车一次性支出15万元，2028-01至2035-12每月用车支出1250元，2029-01至2046-12每月子女支出2500元。上述金额仅演示；每条事件独立标注是否已经包含在基本生活费。购置车辆导致的资产价值不增加退休模拟资金；若以后出售则另添加预期净出售收入。

压力测试：一次性可投资资产损失、连续若干月收入减少、通胀上升、退休收益率下降、大额医疗。损失只作用于模型可用资产池（不是房产等总资产）；模型不自动假设资产相关性。UI 预设 5%/10%/20% 损失，可修改；从基准方案复制派生，不更改原始方案。详细模式失业通过编辑/分割收入流模拟；SIMPLE 可通过额外净流出事件表示净储蓄减少（不得称为完整工资损失，除非明确工资及支出假设）。比较各方案退休资产、首次不足、终止余额、累计缺口；不同基准日期的实际购买力不能直接比较，提示并要求统一基准后再比较实际金额。

### 6.5 结果数据契约

```ts
interface MonthlyRow {
  month: string;
  ageYears: number;
  phase: 'WORK' | 'RETIRED';
  openingCents: number;
  shockLossCents: number;
  investmentReturnCents: number; // signed
  baseInCents: number;
  baseOutCents: number;
  eventInCents: number;
  eventOutCents: number;
  paidCents: number;
  shortfallCents: number;
  closingCents: number;
  realClosingCents: number;
}
interface ProjectionResult {
  modelVersion: 1;
  rows: MonthlyRow[];
  retirementOpeningCents: number;
  retirementOpeningRealCents: number;
  firstRetirementBaseExpenseCents: number;
  firstShortfallMonth: string | null;
  firstZeroBalanceMonth: string | null;
  firstBelowReserveMonth: string | null;
  finalBalanceCents: number;
  totalShortfallCents: number;
  totalReturnCents: number; // signed, excluding shock
  totalShockLossCents: number;
}
```

年度聚合按自然年分组：年初首行 opening、年末末行 closing、流入/支出/收益/缺口求和；不足一年标注起止月。退休资产展示应直接读取退休月 opening，而不是退休当年12月余额。

### 6.6 静态目标与概率模型

静态自由月数不含通胀或收益。可自定义目标金额；若用户选择初始提取率 p，则目标 = 年生活支出/p（p>0），显示为“静态参考目标”，不是成功概率。不默认宣称4%适用于40岁退休。

M7 概率模拟可选：独立 spec 评审后才启用，需明确资产收益分布、波动率、相关性、费用、通胀、随机种子和成功定义，并测试可重复性。默认 V1.2 不展示虚构的概率或风险评级。

## 7. 数据导入导出（FR-12）

### 7.1 Excel 工资台账兼容

目标兼容一年一个工作簿、每月两人收入、其他收入行、年度汇总文件等常见格式；未读取真实原始 Excel，不能写死用户当前单元格位置。支持两个模板：长表（日期/月份、成员、收入类型、金额、备注）；横表（行=成员或其他收入，列=1–12月；年份由表名或手动输入）。跨年度文件可多选工作表逐一映射。

流程：选择本地 xlsx/csv → 解析 sheet 清单 → 选年份、标题行、列/行映射、成员及分类 → 预览前20条和完整统计 → 标出错误及可能重复 → 用户选择跳过重复/取消/逐条确认替换 → 事务写入 → 导入摘要。

- 空单元格不导入；明确0可作为无收入说明但不创建0元现金流。负金额报错，不默默取绝对值。金额必须合法且≤2位小数。Excel 日期系统1900/1904正确解析；无法识别的文本日期要求映射；未来月份拒绝。
- 年度合计行/列只作校验，不能导入为收入；其他收入行映射到成员或家庭共有，由用户明确选择。
- 公式只读取已缓存的可信数值并提示来源，缺少缓存结果要求用户先转换为值；不执行公式/宏，不读取外部链接。合并单元格标题允许识别但不可推测未知年份。
- `importKey=SHA-256(householdId + canonical sourceHash + sheet + row/col coordinate + normalized owner/category/month)`，用无歧义 JSON tuple 编码；重复导入同文件同单元格默认跳过。文件修改导致 hash 改变时，用月份+成员+类型+金额作为疑似重复匹配，必须人工处理而不是自动覆盖。替换仅在明确对应一条既有记录时执行，并维护其月份 DRAFT 状态。年度合计不代表完整性，不自动 CONFIRMED。
- 导入完成展示新增、跳过、错误、替换数量及来源；不保存原始文件或敏感日志。导出包含长表、工资横表、账户、快照、年度汇总（每表明确单位元）。CSV/Excel 文本字段防公式注入（危险前缀作为文本），数值字段按数值写入，保持中文编码。

### 7.2 备份与导出差异

Excel 用于阅读、分析和部分导入，不是完整备份；不能保证恢复快照版本、规划事件等所有实体。完整备份包括数据库权威记录、配置和版本，不包括缓存、导出文件、临时 UI、计算结果和安装资源。

## 8. 完整备份、安全与恢复协议（FR-08）

### 8.1 威胁模型

保护目标：财务数据不主动上传；备份文件被他人获得时默认仍需密码。V1 本地 IndexedDB 明文存储，无法抵抗已解锁设备、浏览器开发者工具、恶意扩展、同源恶意脚本、被攻陷的部署账号或系统管理员。金额隐藏不是密码锁；不宣传“绝对安全”。可在未来单独设计本地加密数据库和解锁流程。

### 8.2 备份格式

文件扩展名 `.freedom-backup.json`，UTF-8。默认加密，支持用户主动选择未加密 JSON（双重警告，不默认）。加密信封：

```json
{
  "format": "freedom-backup",
  "envelopeVersion": 1,
  "encrypted": true,
  "kdf": {"name":"PBKDF2", "hash":"SHA-256", "iterations":600000, "saltB64":"..."},
  "cipher": {"name":"AES-GCM", "ivB64":"...", "tagLength":128},
  "ciphertextB64":"..."
}
```

规范：使用 Web Crypto `crypto.subtle`，PBKDF2 600,000 iterations（本版本固定，后续更改需新版本）；16字节随机 salt、12字节随机 IV，每次导出均重新生成；派生 AES-256-GCM 非导出密钥。密码按 UTF-8 原文，不 trim、不静默截断，最少12字符（界面建议更长）；设置确认输入。AAD 固定 UTF-8 字符串 `freedom-backup:v1:PBKDF2-SHA256:600000:AES-256-GCM:128`；解密前严格校验算法、迭代次数、salt/IV长度和字段大小。GCM tag 包含在 Web Crypto 返回 ciphertext 尾部。Base64 标准编码，不执行任何备份内容。加密密码不存盘、不存日志、不自动找回。

明文载荷：

```json
{
  "format":"freedom-data",
  "schemaVersion":1,
  "appVersion":"1.0.0",
  "exportedAt":"2026-12-15T00:00:00.000Z",
  "householdId":"uuid",
  "tables":{"households":[],"members":[],"accounts":[],"snapshotHeads":[],"snapshots":[],"snapshotItems":[],"cashflows":[],"categories":[],"monthClosings":[],"plans":[],"planIncomeStreams":[],"planEvents":[],"planShocks":[],"attributions":[],"goals":[],"goalAllocations":[],"importBatches":[],"settings":[]}
}
```

未加密备份信封使用相同 format/envelopeVersion、`encrypted:false`、`payload` 为上述对象、`sha256B64` 对 canonical JSON payload 的 SHA-256（递归对象键排序、数组顺序保留、UTF-8、无缩进）用于检测意外损坏，不提供防恶意篡改认证。加密备份不需要额外明文 checksum。业务 DB schema、备份 payload schema、envelopeVersion 分别管理；不混用版本号。恢复旧 schema 通过纯数据迁移，未来不支持版本明确拒绝。

导出先通过同一只读事务读取所有表，复制为一致性快照，然后在事务外加密。文件名 `Freedom-YYYYMMDD-HHmmss.freedom-backup.json`。严禁自动保存真实文件到 Git 项目。浏览器下载/文件分享成功发起后提示保存位置，并允许“验证此备份”。

### 8.3 恢复流程

选择文件（信封上限约140 MiB，对应明文100 MiB） → 识别格式/版本 → 输入密码 → 解密并校验 → 验证全部记录 schema、枚举、金额、ID 唯一性、复合唯一键、引用、跨账本约束及快照 revision → 迁移旧版本 → 展示来源账本、导出日期、记录数、当前净资产（遵循金额隐藏）、当前数据将被替换提示 → 提供当前账本备份 → 用户明确确认 → 单一事务替换 → 重新加载应用状态并核验数量。恢复只支持整库替换，禁止自动合并两个设备的数据。恢复时检查预览后数据库版本标记是否变化，变化则重新确认。

校验错误、密码错误、认证失败、磁盘不足、事务失败全部保留现有数据。禁止在导入时执行字符串脚本、渲染 HTML、调用外部 URL。备份密码错误与加密文件损坏统一提示“密码错误或文件损坏”。

### 8.4 隐私、浏览器存储与应用更新

- 所有静态资源同源，本地打包，避免第三方脚本、字体、遥测；能配置 CSP 的托管环境使用限制性 CSP（script-src 'self'、connect-src 'self'、object-src 'none'、base-uri 'self' 等，按实际图表/worker需求最小放开）；GitHub Pages 无法自定义全部响应头时使用受支持 meta CSP 并说明限制，不能声称等价。
- 不用 v-html 渲染用户数据，不使用 eval；依赖锁定、审查依赖更新，不安装来历不明包。GitHub Pages 同源下不同项目可共享浏览器存储权限；真实数据优先独立 origin，避免与不可信项目共用同一域名。部署代码可随更新读取本地数据，需信任部署源。
- 使用 `navigator.storage.estimate()` 显示占用（若支持）；在用户操作下申请 `navigator.storage.persist()` 并读取结果。拒绝/不支持不影响使用，但提示定期备份。浏览器清理站点数据、卸载、设备损坏、切换域名均可能使数据丢失或无法访问。绝不保证永久存储。
- 首次启动 IndexedDB 失败时禁止进入假空账本；显示原因和备份恢复/重试建议。QuotaExceeded 时写入失败保留原数据。

## 9. PWA 与发布部署（FR-09）

### 9.1 PWA manifest 与缓存

`name=Freedom 自由人生`，`short_name=Freedom`，`lang=zh-CN`，`display=standalone`，`theme_color` / `background_color` 与主题一致，192×192 / 512×512 PNG，额外 maskable 与 apple-touch-icon。`id`、`scope`、`start_url` 与 Vite base 路径一致且长期保持稳定（迁移 origin 前先备份）。

vite-plugin-pwa `registerType: 'prompt'`，构建时预缓存 app shell、核心路由 chunk、CSS、字体和图标；不将账本数据放入 Cache Storage；不缓存任意外部 URL。导航 fallback 只在应用 scope 内。首次确认 service worker 已激活、缓存完毕再显示“可以离线使用”。安装后的首次离线打开必须能访问核心页面，包括规划、备份和已开放的 Excel 功能；大型 chunk 纳入缓存或提前明确下载，不假装离线可用。普通 HTTP（非 localhost）不承诺 SW 安装。

更新流程：发现新版本 → 提示用户 → 未保存表单先保存或取消 → 建议备份（涉及 schema 变更强提醒） → 用户确认更新 → reload → DB migration → 验证。旧标签与新 DB 版本冲突时提示关闭旧窗口；不要因 SW 更新清除 IndexedDB。应用启动使用版本标识，失败提供恢复/重试路径。

### 9.2 部署

本地开发：`npm ci`、`npm run dev`；生产测试：`npm run build`、`npm run preview`。默认 `base='/'`，GitHub Pages 项目站点用 `/<repo>/`（由环境变量或构建配置提供，验证 manifest 和 sw 路径），hash 路由避免静态托管刷新404。CI 执行 typecheck、lint、test、build；deploy workflow 单独配置 Pages artifact 和权限，未经用户明确授权不得推送或实际公开发布。

GitHub Pages 仅作为一个静态托管候选；免费计划、仓库可见性、网络可达性和访问政策需使用时核对。不承诺中国大陆网络稳定可访问。可换独立 HTTPS 托管；迁移前导出加密备份并在新站点恢复。Windows Edge/Chrome 安装入口由浏览器提供；iPhone Safari 分享→添加到主屏幕，系统版本差异以真机为准。两个设备各自数据独立，导出/恢复是人工替换，不是自动同步。

## 10. 页面视觉与组件要求

- 品牌：Freedom，中文副标题“自由人生”。设计克制，金融信息优先。浅色底 #F5F7F6，主文字 #172521，强调 #23775D，暗色采用可读对比配色。禁止整屏大面积渐变或复杂动画。图表有单位、图例、时间范围、空状态。
- `MoneyInput`：支持粘贴逗号分隔数字（严格校验分组或移除后验证），内部字符串编辑，失焦格式化为两位小数；空≠0；金额保存通过字符串→Decimal→整数分。显示统一 `Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'})`，万元缩略显示可切换完整元值。负数格式含负号。
- `MonthPicker`：YYYY-MM，提供上月/下月，实际历史限制未来；规划不限未来到终止月。
- `StatCard`：标题、数值、口径说明、数据日期、缺失提示；不使用假增长数字。
- `ConfirmDialog`：明确对象、影响、不可逆操作及取消；移动端焦点管理，键盘 Esc。
- `DataTable`：排序、筛选、分页、空状态；财务敏感 tooltip 也受金额隐藏控制。
- `Chart`：色盲可区分、正负文字提示、resize/dispose 正确，图表旁提供文字或明细替代。长时间序列可按年度聚合；计算不降采样。
- 所有按钮有操作反馈，表单保存成功才关闭，失败保留用户输入；触控目标约44px，安全区 `env(safe-area-inset-bottom)`；键盘导航、aria-label、focus visible。

## 11. 数据验证和异常处理矩阵

| 场景 | 行为 |
|---|---|
| 缺少当前账户/工资/生活费 | 显示未设置、未确认，不当成真实0 |
| 输入负资产余额、非法日期、非数字 | 字段报错，不写库 |
| 负净资产 | 允许显示，规划默认初始0并警告 |
| 收入0 | 储蓄率 N/A，不除以0 |
| 只有 PREVIEW 快照 | 不进入正式历史趋势 |
| 快照跨月缺失 | 显示缺失月份，不伪造环比 |
| 编辑历史快照 | 新 revision，原版保留 |
| 修改过去已确认收支 | 自动重置月份为 DRAFT |
| 计划初始余额已过期 | 显示基准日期，可手动重新基准 |
| 模拟耗尽后未来养老金到账 | 允许余额恢复，首次缺口和累计缺口保留 |
| 退休期工作收入 | SIMPLE 不允许；DETAILED 由独立收入流决定 |
| 文件损坏/密码错/未知 schema | 不破坏现有数据 |
| 两个窗口同时更新 | 冲突提示、重新读取，不静默覆盖 |
| 浏览器存储不足 | 事务回滚、提醒导出备份 |
| 离线更新/安装未就绪 | 显示状态，不声称成功 |

## 12. 性能与可维护性

目标而非未经测试的承诺：普通手机/电脑运行 840 月单方案模拟应在交互可接受时间（参考≤500ms，必要时 Web Worker）；批量导入及备份显示进度、禁止重复提交。以 200账户×600月和50,000收支合成数据进行回归；必要时分页、索引、按月查询。记录实测设备和耗时。所有金额计算和业务边界必须有单元测试。导出恢复、迁移、事务冲突必须有集成测试。依赖升级先检查构建、离线和旧备份兼容性。

## 13. 交付内容

可构建的完整源码、锁定依赖、测试代码、可部署 dist 生成方式、README 使用说明、PROGRESS.md、CI 配置、PWA manifest 及本地图标。README 要写清：安装、使用、数据位置、离线准备、备份恢复、迁移、隐私限制、模拟假设、实际部署步骤。不得默认放入真实财务数据。可独立演示的 seed 数据只进入演示库。

## 14. 关键验收规则

详见 ACCEPTANCE.md 和 finance-fixtures.json。核心财务公式需逐项与独立测试向量核对。只有当前版本的所有 P0 验收通过才可称 V1.0 完成。未经真机安装验证需在 PROGRESS.md 中明确标注；桌面模拟 WebKit 不代替 iPhone 真机。尚未实现的 P1/P2 功能不列为已完成。

## 15. 可选未来扩展（不纳入当前交付）

家庭多设备加密同步、账户流水导入及自动归类、全量本地数据库加密、投资现金流与 XIRR、真实分资产回报模型、多币种、养老金政策更新、更多统计、原生通知。所有涉及联网或真实账户的扩展需独立威胁模型、用户授权及数据迁移方案。

## 16. Codex 实施里程碑（按顺序）

| 阶段 | 任务 | 完成条件 |
|---|---|---|
| M0 工程骨架 | 初始化 Vue/Vite/TS、路由、主题、测试、CI、目录、PROGRESS | dev/build/typecheck/lint 可执行；基本导航；无假业务数据 |
| M1 领域与存储 | money/calendar、schema/repo、初始化、账户、资产汇总 | 资产测试向量通过；事务、数据验证、刷新持久化 |
| M2 月度账本 | 收支、工资台账、快照及版本、首页 | 收支与快照测试通过；历史不受当前修改影响 |
| M3 基础规划 | 月度计算引擎、方案保存、图表、目标参考 | SIMPLE fixtures 通过；金额/时间/耗尽口径准确 |
| M4 安全及 PWA | 加密备份、恢复、存储提示、安装缓存、更新、E2E | V1.0 全部 P0 达标；生产构建离线运行；恢复原子性 |
| M5 高级规划 | 多成员收入、养老金、事件、压力测试、对比 | DETAILED/event/shock fixtures 通过，方案互不修改 |
| M6 财务分析 | Excel导入导出、年度报告、归因、目标/提醒 | 文件映射、重复检测、年度口径、备份兼容测试 |
| M7 最终回归 | 性能、移动端、真实设备安装指导、部署文档 | 全量检查、构建、E2E；已知限制及人工核验清单 |

每阶段开始先检查实际代码和上阶段状态；结束运行相关测试、记录结果。若时间/环境限制无法全部完成，优先完整交付 M0–M4，明确剩余功能，不以空实现凑数量。M7 概率模拟可选，不影响 V1.2 完成。

## 17. 实现参考（官方技术文档）

- Vite 静态部署与 base 配置：https://vite.dev/guide/static-deploy
- MDN Service Worker 安全上下文：https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers
- MDN Storage API 与持久化申请：https://developer.mozilla.org/en-US/docs/Web/API/Storage_API
- PWA 更新提示：https://vite-pwa-org.netlify.app/guide/prompt-for-update.html
- Dexie API：https://dexie.org/docs/API-Reference
- Web Crypto API：https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API

以上技术文档用于实现核对；具体依赖版本及设备支持须在开发和测试时确认。
