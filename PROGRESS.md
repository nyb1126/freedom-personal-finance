# Freedom 开发记录

## 2026-12-15 · 1.0.0

### 已完成

- M0：Vue 3、TypeScript strict、Vite、Pinia、Hash 路由、Dexie、ECharts、Zod、decimal.js、PWA、检查脚本与 CI。项目内 Node 24.24.0，npm lockfile。
- M1：家庭和成员初始化、账户与负债、余额校验、资产汇总、事务和版本冲突保护。金额以整数分保存。
- M2：收支、工资台账、月份确认、快照预览和正式版本、历史修订查看、首页。收支不自动改账户余额。
- M3：确定性月度退休模拟、方案保存和复制、重新基准、图表、购买力与资金不足信息。固定财务向量保持原样。
- M4：Web Crypto 加密备份、完整校验和原子恢复、独立演示库、隐私遮罩、安装与离线缓存、更新提示及未保存表单保护。
- M5：详细收入流、事件、冲击、压力情景和方案对比。
- M6：本地 Excel 映射导入和导出、重复检查、年度报告、归因、目标分配和本地提醒。
- M7：响应式检查、离线及更新端到端测试、合成数据性能测试、部署与安装说明。规格中可选概率模拟未启用。

### 实际执行与结果

以下为集成后的最终检查；测试使用合成数据或规格固定向量，浏览器使用随机独立数据库。

| 命令 | 结果 |
|---|---|
| git status --short --branch | 当前目录不是 Git 仓库 |
| npm ci | 成功；离线安装尝试因缓存缺包失败，随后联网安装成功 |
| npm run typecheck | 通过 |
| npm run lint | 通过 |
| npm run test | 5 个文件，30 项通过，含固定财务向量、事务、备份和导入 |
| npm run build | 通过，生成 dist 和 Service Worker；图表及 Excel 分包超过 Vite 默认大小提示阈值 |
| npm run test:e2e | Chromium 10 项通过，含离线、备份恢复、Excel、布局、存储拒绝、数据库打开失败和跨标签页更新保护 |
| npm run test:e2e:webkit | WebKit 手机尺寸录入与持久化 1 项通过；使用模拟环境及强制点击绕过其按钮稳定性等待 |
| npm run test:performance | 1 项通过；120,000 条快照明细、50,000 条收支、840 月模拟；写入约 9,849 ms，计数约 1 ms，堆约 282 MiB，模拟约 376 ms。Windows / Node 24.24.0 / fake-indexeddb，非手机实测 |
| APP_BASE=/freedom/ 的 Vite build；node scripts/check-base.mjs .tmp/base-build /freedom/ | 通过 |
| node scripts/check-base.mjs dist / | 通过 |
| npm run dev；npm run preview | 分别启动并请求本地首页，均返回 HTTP 200，已停止 |

项目依赖、浏览器、缓存和临时目录放在项目目录。首次安装曾因项目外 npm 缓存权限失败，随后将缓存和临时目录指向项目内。

### 验收限制与待处理

- 上述自动测试覆盖核心路径，但尚未逐项完成 ACCEPTANCE.md 的 A01–A43、B01–B17 独立验收签核。需要继续核对缺失的边界用例，包括旧版迁移和完整高级备份关系。
- 当前数据库为首个版本，没有真实旧版数据库迁移样本；未来升级须添加版本迁移与回归测试，禁止清库迁移。
- WebKit 模拟不等同于 iPhone Safari 真机；尚未验证真机主屏幕安装、飞行模式重启和跨设备恢复。Windows 浏览器安装入口及真实 HTTPS 托管也待人工核验。
- 手工核验：通过 HTTPS 打开生产站点，在 iPhone Safari 分享菜单添加到主屏幕；等待离线资源就绪，创建测试账本，飞行模式下彻底退出并重开，检查收支、规划、导出和恢复。Windows Edge/Chrome 安装后断网重开并检查更新。另一设备导入加密备份，核对账户、快照、工资和方案。
- 暂未部署或推送。真实设备验收完成前，不声明全部 P0 验收通过。

### 下一步

按 ACCEPTANCE.md 逐项补齐边界验收和真实设备核验；发布前先在可信 HTTPS 测试站验证版本更新与备份恢复。

## 2026-12-16 · cmd 启动入口

- 用户在 `D:\owner\freedom-spec>`（Windows 命令提示符）执行 PowerShell 点源语法，cmd 报“`.` 不是内部或外部命令”。
- 增加 `scripts\enter.cmd`，并在 README 区分 cmd 与 PowerShell 的环境初始化命令；保留 README 中原始规格包说明。
- 实测命令：`cmd /d /v:on /c "call scripts\enter.cmd && where node && node --version && echo TEMP=!TEMP! && echo NPM_CACHE=!npm_config_cache! && echo BROWSERS=!PLAYWRIGHT_BROWSERS_PATH!"`。
- 结果：入口成功；Node v24.24.0 优先来自项目的 `node_modules\node\bin`；TEMP、npm 缓存和 Playwright 浏览器目录分别指向项目内 `.tmp`、`.npm-cache`、`.browsers`。此修正未重新执行应用测试。
- 增加可选 `npm run dev:lan` 监听局域网接口，并补充手机同 Wi-Fi 访问步骤。常规 `npm run dev` 仍只监听本机；局域网 HTTP 用于预览，不提供 PWA 安装/离线能力。此文档和启动命令调整未重新执行应用测试。

## 2026-12-16 · GitHub Pages 发布准备

- 检查 PWA 源码：Vite PWA manifest 使用 `display: standalone`，含 192、512、maskable 图标；iOS `apple-touch-icon` 已配置；生产代码注册 Service Worker。Workbox 预缓存构建 JS/CSS/HTML/PNG/SVG/WOFF2，路由使用 hash。
- 检查 Git：当前项目没有 `.git` 仓库或 remote；GitHub 连接器也未找到 `freedom-spec` 仓库，因此还没有线上 URL。
- 新增 `.github/workflows/pages.yml`：推送 main/master 时运行类型检查、Lint、单元测试、Chromium E2E，按 GitHub 仓库名生成 Vite `APP_BASE`，校验 Pages 路径后上传部署。新增 `public/.nojekyll`。
- README 加入建仓库、启用 Pages Actions、首次发布、iPhone 添加到主屏幕、离线试用及更新步骤；注明 Pages 是公开网站且不能提交个人账本数据。
- 实测 `APP_BASE=/freedom-personal-finance/ npm run build` 等价 PowerShell 构建：成功；`node scripts/check-base.mjs dist /freedom-personal-finance/` 通过。未运行 GitHub Actions（尚无 remote），未执行 iPhone 真机测试。
- 当前阻塞：需要用户的 GitHub 仓库 owner/name（或创建并授权目标仓库）后，才能推送源码和生成实际 HTTPS 地址。GitHub Free 可用公开仓库及 github.io 域名；实际费用/免费计划说明见 README 官方链接。
