# Freedom｜验收测试与 Definition of Done

本文件是设计规格的配套测试计划；不是已执行的测试报告。实现方必须把下列用例转化为自动测试或明确标注人工核验，并在 PROGRESS.md 记录真实结果。

## 1. 执行方式

```bash
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
```

如可安装 WebKit，增加相应浏览器项目。生产 PWA E2E 应使用 `npm run preview` 启动构建产物，不能仅依赖 dev server。测试数据库使用随机独立名称，不能访问用户真实 DB。真实 iPhone 验证另见第5节。

## 2. P0（V1.0 必须通过）

| ID | 功能/输入 | 预期 | 测试 |
|---|---|---|---|
| A01 | 首次打开空 DB | 初始化向导；无假资产数据；只建一个家庭 | E2E |
| A02 | 仅本人/增加配偶/家庭共有 | 归属统计正确，共有金额只计一次 | unit/E2E |
| A03 | 新建账户、编辑、刷新、重开 | 数据与金额保留；类别默认属性正确 | integration/E2E |
| A04 | 负余额、NaN、三位小数、未来余额日期 | 拒绝写入；错误提示；保留输入 | unit/E2E |
| A05 | assets 基准 fixture | 总资产、负债、净资产、可用净额、即时资金分别精确相等 | unit |
| A06 | 负净资产 | 可显示负净资产；基础规划初始0，明确负债风险 | unit/E2E |
| A07 | 删除存在快照的账户/停用非0账户 | 拒绝硬删；非0拒绝停用 | integration |
| A08 | 月末快照缺少应存在账户 | 不允许 FINAL；提示缺失项 | integration/E2E |
| A09 | 快照保存后修改账户余额及归属 | 原快照金额及归属不变 | integration |
| A10 | 本月未到月末保存 | 只能 PREVIEW；不进入正式趋势 | integration |
| A11 | 历史补录 | 不回写当前余额；不把跨月变化称为环比 | integration/E2E |
| A12 | 修订 FINAL 并填写原因 | 新 revision 生效，原版完整保存 | integration |
| A13 | 修订事务中故意抛错 | head 和旧明细不变，无半成品记录 | integration |
| A14 | 两窗口基于同一 revision 修改 | 第二次冲突，不能覆盖先提交版本 | integration |
| A15 | 月度收支 fixture，含转账/本金偿还 | 净储蓄、现金结余、储蓄率各自准确；不修改账户余额 | unit/E2E |
| A16 | 无收入/负储蓄/空白 | 储蓄率 N/A 或正确负值；空白不等于0 | unit |
| A17 | 确认月份后新增/修改/跨月/删除收支 | 涉及月份自动重置 DRAFT | integration |
| A18 | 工资台账两人及其他收入 | 按成员月度与年度总收入准确，缺月标识 | unit/E2E |
| A19 | 工资单元格含多条工资 | 点击进入明细，不自动覆盖 | E2E |
| A20 | SIMPLE 0收益、立即退休、负储蓄、通胀 | 全部对应 fixture 精确通过 | unit |
| A21 | 刚好用完与不足 | 首次零余额月份和首次不足月份明确不同 | unit |
| A22 | 年化12.6825%附近换算 | 有效年率折算，不能直接 /12；以 fixture 为准 | unit |
| A23 | 起止/出生年月跨年、闰年、年龄边界 | 月序列、退休月、年龄计算正确；非法跨度拒绝 | unit |
| A24 | 保存、复制、切换默认方案 | 原方案冻结；复制独立；删除规则正确 | integration/E2E |
| A25 | 更新现实资产 | 保存方案不变；显式重新基准才更新 | integration/E2E |
| A26 | 模拟期未耗尽 | 不显示“永不耗尽”或成功率 | E2E |
| A27 | 加密导出/恢复 | 同一份真实测试账本所有业务记录与关系一致；新设备可恢复 | integration/E2E |
| A28 | 相同密码/相同数据导出两次 | salt 与 IV 不同，密文不同，均可解密 | integration |
| A29 | 密码错/密文修改/未来 schema | 拒绝；现有库逐项保持不变 | integration |
| A30 | 备份孤儿引用、重复 ID、非法金额、非法 revision | 完整校验失败；不写入 | integration |
| A31 | 恢复事务故意失败/预览后其他窗口更新 | 回滚或提示重新预览；原库完整 | integration |
| A32 | 旧版备份迁移与 DB 迁移（存在版本变更时） | 原数据保留；迁移可回归，不可清库 | integration |
| A33 | 金额隐藏 | 卡片、列表、图表、tooltip 遮罩；导出明确提醒 | E2E |
| A34 | 数据清空 | 二次文字确认、先导出入口；演示库不受影响 | E2E |
| A35 | 生产 HTTPS 或 localhost 安装资源 | manifest、图标、scope/base 路径正确，SW 激活 | E2E/manual |
| A36 | 首次在线完成缓存后，网络断开再重启/刷新 | 资产、收支、规划、备份均可操作并保留数据 | E2E/manual |
| A37 | 版本更新时有未保存表单 | 不自动刷新丢输入；确认后更新保留 DB | E2E/manual |
| A38 | 拒绝持久化/不支持 Storage API | 应用可用，说明风险和备份建议 | unit/E2E |
| A39 | 模拟 QuotaExceeded 或 DB 打开失败 | 原数据保留；错误态不伪装为新账本 | integration |
| A40 | 320/375/430/768/1440 px | 无页面横向溢出，主要功能可触控可键盘操作 | E2E/manual |
| A41 | 网络请求审计 | 无财务数据、第三方资源或遥测外发；只有本应用资源 | E2E/manual |
| A42 | 演示与真实库切换 | 隔离，不混数据，恢复目标明确 | integration/E2E |
| A43 | 大额/极端收益率造成超范围 | 明确报错，不产生 NaN、Infinity 或破坏数据 | unit |

## 3. P1（V1.1/1.2）

| ID | 用例 | 预期 | 测试 |
|---|---|---|---|
| B01 | DETAILED 多成员工资、养老金 | 参考成员退休后其他收入继续；无净储蓄重复 | unit |
| B02 | 事件 ONCE/MONTHLY/ANNUAL | 仅正确月份生效，禁用不生效 | unit |
| B03 | 事件/收入价格基准 AT_START 与 BASELINE | 增长因子符合规格；不重复通胀 | unit |
| B04 | 资产风险冲击及收益 | 先冲击再收益，最多损失现有资产 | unit |
| B05 | 退休初期不足后养老金到账 | 余额可恢复，历史缺口保留 | unit |
| B06 | 多方案对比 | 原方案不变；不同基准期购买力明确提示 | unit/E2E |
| B07 | 横表两人+其他收入+合计 | 不导入合计行；其他收入合计正确 | integration |
| B08 | 重复导入同文件 | 跳过已导入的 importKey，不增加收入 | integration |
| B09 | 文件被编辑后再次导入 | 疑似重复预览，禁止静默覆盖 | integration |
| B10 | 缺公式缓存/负金额/坏日期/未来月 | 错误行预览，默认不写；不执行公式 | integration |
| B11 | 导入事务失败 | 数据与月状态回滚 | integration |
| B12 | CSV/Excel 文本含危险公式前缀 | 作为文本导出；数值仍为数值 | unit |
| B13 | 年度报告期初缺失/当年不完整 | 提示缺失，不伪造年度增长率 | unit |
| B14 | 投资归因未知差额 | 单独显示未知；不自动充当投资收益 | unit |
| B15 | 储蓄目标分配 | 不增加总资产；同一账户超额分配提示 | integration |
| B16 | 到期提醒及备份提醒 | 日期准确；不承诺后台通知 | unit/E2E |
| B17 | 高级模块备份恢复 | 所有子表、导入批次、修订保留 | integration |

## 4. 财务向量使用规则

`finance-fixtures.json` 是独立 Python Decimal 核算的固定预期。`assets` 和 `cashflow` 对象字段为最小业务输入；`projection` 使用第6章参数（简写 `referenceBirthMonth` 即参考成员出生月）。测试适配器补齐非计算字段及默认值，不改预期。投影每月行按 fixture 给出的字段逐个比对，所有金额精确到分；比例允许 1e-10 浮点误差。`phase`、`month`、`ageYears`、日期及 null 必须完全相等。对未给出的输入，使用 fixture 文件 `projectionDefaults`，不得采用实际用户数据或 UI 默认值。

额外性质测试：
- 每月 opening=前月 closing；`opening - shockLoss + investmentReturn + baseIn + eventIn - paid = closing`；`baseOut + eventOut - paid = shortfall`。
- closing、paid、shortfall 非负，shockLoss≤opening，零余额收益为0。
- 在完全相同假设下，提高初始资产不应令确定性首次资金不足提前（允许分级舍入相等）。
- 同样输入结果可重复，不依赖系统当前日期、语言或数据库状态。
- 生成模拟时间序列中每个月仅一次，endMonth 包含；月末购买力折现用 t+1。

## 5. 人工设备验收（不能由自动测试冒充）

| 平台 | 核验步骤 |
|---|---|
| iPhone Safari | HTTPS 打开→分享→添加主屏幕→启动→建立测试账本→确认离线就绪→飞行模式→彻底退出后重开→更新收支/模拟→导出文件→恢复 |
| Windows Edge/Chrome | 浏览器安装→任务栏启动→断网重开→存储保留→更新提示→恢复备份 |
| 跨设备 | 从一台导出加密备份→另一台导入→核对快照、工资、计划→确认两边不自动同步 |
| 更新 | 部署测试版本A→录入数据→部署B→未保存时提示→确认更新→核对数据→运行离线 |
| 性能 | 合成 120,000 快照明细/50,000收支/840月模拟；记录设备、耗时、内存或失败原因 |

若无法访问实际 iPhone、实际 HTTPS 托管或目标网络，记录未测项、原因和用户复验步骤；不得将其标为通过。

## 6. 完成判定

每阶段在 PROGRESS.md 记录日期、版本、功能 ID、执行命令、通过/失败数量、已知限制、未完成内容。完整 V1.0 的条件：M0–M4 已实现、P0 自动用例全部通过、人工阻塞透明记录、生产 build 可启动。V1.1 另需 B01–B06；V1.2 另需 B07–B17 及 M7 回归。没有真实设备验证时只能称“代码与自动测试完成，真机待验收”。
