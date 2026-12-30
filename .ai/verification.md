# 验证记录｜T07
2026-12-30 本机 Node 24.20.0，基线 0f7eaa0 加本地改动。日志已替换工作区绝对路径。未连接线上数据库或服务器。

|命令|退出码|结果|
|---|---|---|
|npm run build|0|[契约、API、Angular](../docs/course-report/构建日志.txt)|
|npm run typecheck|0|[Angular ngc 模板和类型检查](../docs/course-report/类型检查日志.txt)|
|npm test|0|[Jest 4 套件 21 项、Vitest 3 文件 10 项](../docs/course-report/测试日志.txt)|
|npm run test:angular|0|[Chrome 联调全部通过](../docs/course-report/Angular联调日志.txt)|

## 权限矩阵
[应用级角色测试](../apps/api/test/governance-access.spec.ts)在内存 SQLite 上运行。3 个按身份划分的公开读取用例、8 个拒绝用例和 1 个分析员全流程，共 12 项，已计入 Jest。

|操作|匿名|reviewer|analyst|
|---|---|---|---|
|列表、详情、版本历史|200|200|200|
|保存草稿、预览影响、发布、重算|401|403|201|

拒绝请求同时比对错误代码、版本、任务和日聚合快照。合法预览不改变快照。发布后核对活动版本，重算结果核对目标版本。Fastify 注入测试未加载可选 middie 插件；浏览器脚本另行使用实际构建入口。

## 复现与范围
首次运行 npm ci，根安装脚本会按独立锁文件安装 apps/web 依赖。按表格顺序执行，浏览器测试依赖本机 Chrome、空闲的 34258 端口及根开发依赖 Playwright，写入一次性内存库。
浏览器另验访客与评审的只读控件、分析员编辑后预览失效、发布刷新、失败重放及对账；覆盖主题、详情 Esc、日期、2 至 4 项对比、第五项禁选、CSV 结构及三页四档宽度。未逐值核对 CSV；未复测历史 Lighthouse 和公网。此前 24 项属于双前端快照，不与当前 31 项相加。
