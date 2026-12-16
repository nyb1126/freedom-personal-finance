# AGENTS.md — Freedom 开发约束

## 目标与优先级
- 开始工作先阅读 DESIGN.md、ACCEPTANCE.md、finance-fixtures.json；DESIGN.md 定义业务规则，ACCEPTANCE.md 定义交付门槛。冲突时先记录并解决，不能自行默默变更财务口径。
- 按 M0–M7 顺序实施。M0–M4 为 V1.0，M5–M7 为后续增强目标。用户未要求的后端、云同步、AI、行情接口不做。
- 实际查看现有文件、git 状态和依赖；不覆盖用户未提交修改，不删除原始资料，不把真实财务数据放入测试、日志、提交或部署。
- 每次工作更新 PROGRESS.md：已完成、实际执行的命令及结果、未完成事项、已知限制、下一步。不要声称未执行的测试已通过。

## 工程
- Vue 3 + TypeScript strict + Vite + Pinia + Vue Router hash + Dexie + ECharts + vite-plugin-pwa + Zod + decimal.js；使用兼容的稳定版本并提交 lockfile。UI 中文，人民币，移动优先。
- 使用 Node 当前受支持的 LTS（记录精确版本），npm；不使用 CDN、远程字体、统计 SDK。将图标与字体等资源本地打包或使用系统字体。
- `src/domain` 为纯函数和类型，不依赖 Vue、DOM、数据库或当前系统时间。通过明确参数注入时间。货币持久化整数分，校验 safe integer；中间计算 Decimal，按规格舍入。
- 所有业务写入经过 service/repository 层，关键操作使用 Dexie 事务。组件不得直接操作 IndexedDB；Pinia 不承担持久化职责。
- 数据迁移必须有版本和回归测试，不允许通过清库处理旧数据。历史快照不得因当前余额改变而变化。
- 表单验证、空状态、错误状态、无数据状态、重复提交、撤销或确认流程均需实现。所有显示指标由真实输入和公式产生。
- 模块分离，不写巨型单文件组件；避免 any 和无理由禁用类型检查。禁止将敏感值输出到控制台或错误报告。

## 安全与隐私
- 无后端，无账号，无外部业务数据请求，离线核心功能。软件更新仅获取自身静态资源。
- 使用 Web Crypto 实现加密备份；不自行发明加密算法。金额隐藏不是加密；明确本地 IndexedDB 在 V1.0 未做应用级静态加密。
- 导入文件只在本地解析，不执行公式、宏、脚本或 HTML；完整验证后再一次性提交。恢复失败不得破坏原有数据。
- 不在公开部署中包含用户真实数据；不自动推送远程仓库或公开发布，除非用户明确授权。可提供部署 workflow 和本地操作说明。

## 质量门槛
- 提供 `npm run dev`、`npm run typecheck`、`npm run lint`、`npm run test`（非 watch）、`npm run test:e2e`、`npm run build`、`npm run preview`。
- Vitest + fake-indexeddb 覆盖算法、持久化、迁移、备份、导入。Playwright 至少 Chromium，条件允许增加 WebKit；真实 iPhone Safari 主屏幕安装/离线/恢复需人工核验。
- 使用 finance-fixtures.json 作为固定测试向量，不能为了通过测试更改预期数值。每阶段运行对应命令，最终全量通过或如实记录阻塞。
- 不交付假页面、假成功提示或不可用按钮。未完成模块不要出现在正式导航中。
