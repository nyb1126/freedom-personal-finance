# Freedom｜自由人生

本地优先的中文家庭财务管理器。使用 Vue、IndexedDB 和 PWA，无账户服务器或外部行情请求。

## 本地运行

建议使用 Node.js 24 LTS（本项目实测 24.24.0）和 npm。根据终端选择对应入口。

**Windows 命令提示符（cmd）**：在项目目录提示符（例如 `D:\owner\freedom-spec>`）运行：

```bat
call scripts\enter.cmd
npm ci
call scripts\enter.cmd
npm run dev
```

**PowerShell**：在项目目录运行：

```powershell
. .\scripts\enter.ps1
npm ci
. .\scripts\enter.ps1
npm run dev
```

安装完成后重新载入项目环境，以便使用项目内 Node.js 24。打开终端显示的本地地址。首次创建家庭后可添加账户、记录收支、核对月末余额和建立退休方案。演示账本可从“我的”单独打开。项目脚本把 npm 缓存、临时文件与 Playwright 浏览器放在项目内。

### 手机通过同一 Wi-Fi 访问

1. 电脑和手机连接同一个可信任的 Wi-Fi。
2. 在电脑的 cmd 运行 `ipconfig`，找到当前 Wi-Fi 网卡的 IPv4 地址，例如 `192.168.1.23`。
3. 在项目目录执行 `call scripts\enter.cmd`，然后运行 `npm run dev:lan`。
4. 如果 Windows 防火墙询问，允许 Node.js 在**专用网络**通信。不要开放到公用网络。
5. 在手机浏览器打开 `http://192.168.1.23:5173`，把示例 IP 换成电脑查到的地址。

此方式适合局域网内预览和录入演示账本。HTTP 局域网地址不具备 PWA 所需的安全上下文，因此手机端的安装和离线 Service Worker 能力需要通过 HTTPS 站点访问；手机浏览器中的 IndexedDB 账本与电脑分开保存。

## 检查与构建

```powershell
npm run typecheck
npm run lint
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:performance
npm run preview
```

浏览器测试使用独立随机数据库。性能测试仅使用合成数据。生产构建输出到 `dist/`；浏览器测试另建 `dist-e2e/`。

## 数据与隐私

- 数据保存在当前浏览器和站点的 IndexedDB。不同浏览器、域名和设备的数据独立。V1 未对本地数据库做应用级静态加密；金额隐藏不是身份验证。
- 在“我的 → 加密备份与恢复”导出密码保护的完整备份。密码不可找回。恢复前先备份当前账本；恢复会完整替换，不合并。可再次选择备份校验。
- 清除站点数据、卸载或设备损坏可能丢失账本。Excel 导出供查看，不能代替完整备份。
- 收支记录不会自动改变账户余额。请独立核对余额并确认月末快照。
- 规划基于用户输入的确定性假设。默认从可用资产扣除全部负债开始；受限资产可能无法按账面值变现。月初冲击、月度收益、月底现金流的计算不能保证月内流动性。模拟结果不构成投资建议。

## 离线安装

生产构建通过 HTTPS 或 localhost 提供。首次在线打开后，等待 Service Worker 完成缓存。Edge/Chrome 可用浏览器安装入口；iPhone Safari 使用分享 → 添加到主屏幕。安装后断网重开并检查账户、收支、规划及备份。真实 iPhone 安装与恢复仍需真机验证。

## GitHub Pages 部署和 iPhone 安装

项目已包含 `.github/workflows/pages.yml`。推送 `main` 或 `master` 分支后，它会运行类型检查、Lint、单元测试、Chromium E2E 和正式构建，然后部署 `dist/` 到 GitHub Pages。构建会按仓库名自动设置 PWA 子路径。

当前目录没有 Git 仓库或远程地址。首次发布需要一个 GitHub 仓库：

1. 在 GitHub 新建空仓库，例如 `freedom-personal-finance`。免费方案下要用 GitHub Pages，请选公开仓库。应用是纯静态代码，绝不要把个人财务数据或备份提交到仓库。GitHub Pages 发布的网站对公众可访问，即使仓库本身是私有的。
2. 在本项目目录的 PowerShell 中初始化并推送源码（把用户名替换成自己的 GitHub 登录名）：

   ```powershell
   git init -b main
   git add .
   git commit -m "Release Freedom PWA"
   git remote add origin https://github.com/<用户名>/freedom-personal-finance.git
   git push -u origin main
   ```

3. 打开 GitHub 仓库的 **Settings → Pages**，将 **Build and deployment → Source** 设为 **GitHub Actions**。
4. 打开 **Actions** 查看 `Deploy Freedom to GitHub Pages`。工作流通过后，在部署摘要查看 URL。普通项目仓库的网址格式为 `https://<用户名>.github.io/freedom-personal-finance/`；用户主页仓库 `<用户名>.github.io` 使用根路径。GitHub Pages 的 `github.io` 站点支持 HTTPS。
5. 在 iPhone 用 Safari 打开这个 HTTPS 地址，等页面显示“可以离线使用”。点分享 → **添加到主屏幕**；若看到 **作为 Web App 打开**，将其打开后添加。苹果的菜单说明见[官方指南](https://support.apple.com/en-in/guide/iphone/iph42ab2f3a7/27/ios/27)。
6. 首次缓存完成后，打开飞行模式，彻底退出 Safari，再点主屏幕图标检查首页、账户、收支、规划和备份功能。该电脑关机不影响已部署站点或手机本地数据。

后续修改代码后提交并推送到 `main`，Actions 会自动重新部署。手机联网打开 PWA，等应用出现更新提示，先保存表单再点 **更新应用**。保持站点地址稳定；变更站点前先导出加密备份。应用业务数据保存在手机该站点的 IndexedDB，更新静态文件不会清除这些数据；数据不会同步到电脑。

GitHub Pages 可在 GitHub Free 的公开仓库使用，无需另购服务器或域名；免费提供的 `github.io` 域名和 HTTPS 已足够。若购买自定义域名则会产生域名费用。Pages 对公开互联网开放，适合发布不含用户数据的静态应用代码。官方说明：[自定义 Actions 部署](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)、[Pages 来源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)、[HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)。

首次部署前需由仓库管理员创建 GitHub 仓库并推送本地源码；当前工作目录没有 Git remote，所以此处尚无实际线上 URL。真实 iPhone 的安装和飞行模式验收仍需在发布后进行。

## 原始规格说明

以下保留项目初始交付包说明：

# Freedom｜个人财务自由管理器

面向 Codex 的开发交付包 · 规格版本 1.0 · 2026-12-15

## 如何使用

1. 将本目录中的全部文件放到新项目根目录（已有项目不要直接覆盖已有 AGENTS.md）。建议本地目录 `D:\owner\Freedom`，也可以自选。
2. 在该目录启动 Codex，发送下面的指令。
3. 先完成 M0–M4，形成可安装、可离线使用的 V1.0，再按规格推进 M5–M7。每阶段都要求实际运行测试，而不是只生成界面。

```text
请阅读 AGENTS.md、DESIGN.md、ACCEPTANCE.md 和 finance-fixtures.json。
以 DESIGN.md 为唯一产品规格，按第 16 章里程碑顺序开发 Freedom。先检查现有目录；空目录直接初始化项目。
不要把演示数据当成我的真实数据，不要接入后端、AI、外部行情、统计或账户同步。
按 ACCEPTANCE.md 和 finance-fixtures.json 编写测试，先实现财务纯函数和数据库，再完成页面。
每完成一个阶段运行检查、测试和构建，更新 PROGRESS.md，继续执行后续阶段直至本次任务能力范围内的可验收版本。
不允许用假按钮或静态假数据冒充已完成的功能；缺失功能明确记录为未完成。
遇到非阻塞性的细节自行采用规格默认值；如必须改变数据口径或安全边界，记录原因并说明。
```

## 文件说明

- `DESIGN.md`：完整产品、技术与数据规格，含页面、算法、数据模型、备份协议、开发顺序。
- `AGENTS.md`：Codex 仓库级开发约束。
- `ACCEPTANCE.md`：可执行的验收清单与测试向量。
- `finance-fixtures.json`：财务算法的独立核算测试向量。

本包是设计和验收规格，不包含已经实现的应用代码，也不代表已通过真机测试。没有读取或写入你的本地工资台账；导入功能按通用映射设计。
