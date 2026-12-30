# Dock Data · 视频指标观测台（课程版）

默认前端使用 **Angular 22 + TypeScript**，通过 Angular Router、Signals 和 HttpClient 实现指标报告、指标分析、链路实验室与口径治理。后端使用 NestJS、Fastify 和 SQLite。前端统一位于 apps/web，使用共享指标契约。

## 在线演示

- [打开视频指标观测台](http://8.148.238.219:3000/report) · [部署与验证记录](docs/deployment-status.md)
- 服务器账号：reviewer（只读）、analyst（分析员）。线上使用独立密码，登录框预填值只适用于默认本地演示库。

> **版本说明**：下文单前端结构与测试数字对应 T07 本地交付及部署产物。本次只提交文档。若检出仍包含 pilots/angular 的源码，Angular 入口为 pilots/angular，apps/web 为 Vue 备用端；根目录使用 npm ci、npm run build、npm start。该快照未包含 T07 新测试与 npm run typecheck 脚本，不能按其直接复现 31 项结果。

## 抖音真实数据

Angular 新会话默认打开真实数据。顶部可切换模拟演示，当前标签页刷新保留选择。Vue 备用版继续使用模拟模式。真实数据仅供本机直连，部署到远端前需要独立的访问控制。新安装没有私人数据，请在本机使用自己的导出表或切换模拟模式。

1. 在抖音创作者中心的内容管理导出作品列表，在数据中心的作品数据导出需要的日期区间。不要用粉丝数据表替代作品日报。
2. 在数据管理用分析账号导入原始 XLSX。每批最多 10 份，每份不超过 600 KB，合计不超过 740 KB。一个数据库仅对应一个抖音账号。上传原表仅用于本机后端解析，不写原文件。不要将原始表格或 SQLite 数据库加入版本控制。
3. 日报按日期更新，作品按精确发布时间的摘要识别，标题和可见权限不入库。多份表中相同键的数据不一致会回滚整批。分批导入以最后一次为准，先导旧表再导新表。同秒发布不同作品时需先核对冲突。未出现在新文件中的旧行会保留。
4. 报告按最新日报日期回看 7、30 或 90 天。点击趋势点查看当日明细。作品分析对比最多 4 条累计记录。预警中心按连续 7 日基线检测账号波动，按同体裁中位数检测作品表现，详见指标口径。没有逐作品每日明细，不推算单作品的每日趋势。

真实数据在 SQLite 的 creator_stats 表中，与模拟事件隔离。模拟数据重置不会清除这张表。导入需要分析员权限，读取和导入均仅接受本机直接请求。展示时不要公开个人数据库。

## 模拟模式的对比、联动与预警

- 在“指标分析”中点击“多视频对比”，从明细勾选 2～4 条视频。切换指标可比较七项数据，点击汇总卡突出对应曲线。点踩量、点踩率取最低值为优，其余取最高值。对比 CSV 包含区间汇总和各时间点，比例按小数导出，缺失值留空。
- 在报告页点分类条形图筛选数据。按天查看时可点击趋势图，或聚焦后按左右键再回车查看当天明细。分析页的汇总和曲线始终覆盖整个区间，当前表导出跟随日期。点击日期标签取消单日筛选，点击“清除联动”重置分类、日期和已选视频。
- 顶栏铃铛按所选周期检查全站趋势与各视频表现，默认近 30 天，不受当前分类限制。全站观看量环比下降超过 30%、点赞率相对下降超过 20%，以及单视频完播率低于 30% 或点踩率高于 3% 时提示。比例判断要求相关各期至少 100 次观看。上期基准为零时跳过相对变化。
- 对账差异与未处理失败记录按全库检查。页面导航、刷新、打开铃铛和相关写操作成功后会重新检测。未启用后台监控、消息历史或逐日预警。

## 1. 快速开始

推荐使用 Node.js 24.15 或更高的 24.x 版本，也可使用 Node.js 22.22.3+（22.x）或 26.x。以下命令均在仓库根目录执行。

```bash
npm ci
npm run build
npm start
```

打开 [Angular 首页](http://127.0.0.1:3000/report)。根目录安装脚本会按独立锁文件安装 Angular 依赖。构建先生成共享契约和后端，再把 Angular 静态文件写入 `apps/web/dist`，由同一进程提供页面和 API。若安装时禁用脚本，需要在构建前手动执行 `npm --prefix apps/web ci`。

本地演示库第一次进入 `/report` 即可看到报告；默认只读。点右上角“登录”：

| 账号 | 密码 | 角色 |
|---|---|---|
| reviewer | reviewer123 | 只读 |
| analyst | analyst123 | 可写：提交事件、重放、对账、规则发布 |

### 前端开发

- 热更新开发时，停止占用 3000 的服务，再运行 `npm run dev`，访问 [Angular 开发页](http://127.0.0.1:4200/report)。若已有后端运行，只需另开终端执行 `npm run dev:web`。
- [Angular 前端说明与测试](apps/web/README.md)。治理列表、详情和历史公开；草稿、预览、发布及重算仅 analyst 可执行。

### 数据库与重置

- SQLite 文件：`data/app.sqlite`（首次启动自动建表 + 固定种子，约 2 万条事件/990 个日聚合）。
- 重置演示数据：用 analyst 登录后 `POST /api/ops/reset-demo`，或删除 `data/app.sqlite` 重新启动。
- 数据库路径可用 `DATABASE_PATH` 覆盖；端口用 `PORT` 覆盖。

## 2. 当前展示数据从哪里来

原项目不是“前端写死数据”。它的链路是：

1. `sql/d_record.sql` 提供 9 个分类 + 11 个视频的种子；
2. `record-service` 的 `VideoReactInit` 启动时/每天 1:00 调 `VideoReactService.createVideoReactData()`，**随机生成**昨天的观看行为写 `d_video_react`（90% 无反应、10% 点赞；30% 完播）；
3. `collect-data-service` 的 `MetricDataInit` 启动时/每天 2:00 跑 `DataJob`，经 `DimensionHandler` → `RuleHandler` → 责任链（采集/计算/保存/升级维度）写 `d_report_*` 报表表，周/月/年和分类维度还依赖 Kafka 升级；
4. Vben 前端 `/collectDataQuery` 调 `POST /api/collect/data/query`，`CollectService` → `QueryDataHandler` → 查 `d_report_*` 表，返回动态列 + 行数据。

所以原项目是**随机演示数据 + 定时聚合**，且当前生成器不产生 `react_type=2`（点踩），每次 `new Random()` 结果不同，启动时还有 record/collect 两个服务异步竞态。

课程版保留“原始事件 → 聚合 → 查询”的结构，改为：

- 固定种子（42）的 90 天数据，包含点踩、重复、失败、延迟；
- 启动即 seed，进程内同步链路，不依赖 MySQL/Redis/Kafka；
- 指标 key 与原项目一致：`watch_count`、`watch_like_count`、`watch_dislike_count`、`watch_complete_count`、`watch_like_rate`、`watch_dislike_rate`、`watch_complete_rate`。

更详细的数据流见 [docs/architecture.md](docs/architecture.md) 和 [docs/migration-map.md](docs/migration-map.md)。

## 3. 目录

```text
apps/api                       NestJS + Fastify + node:sqlite
  src/modules/auth             登录、会话、角色
  src/modules/catalog          categories / videos
  src/modules/governance       rule versions / metric definitions
  src/modules/pipeline         events / dedupe / aggregates / traces / replay
  src/modules/analytics        series / breakdown
  src/modules/reconciliation   reconciliation summary / runs
  src/modules/reporting        report overview / diagnosis
  src/modules/ops              health / reset
apps/web                       Angular 22 唯一前端
  src                          页面、路由、样式、工具与服务
  test/full.cjs                浏览器业务流程回归
packages/contracts             shared types + default seed constants
docs/                          research / design / architecture / deployment / demo
data/                          SQLite runtime file
```

## 4. 分层与边界

- **后端按业务域分模块**：控制器是类，公开方法通过 Nest 装饰器映射 URL；控制器不写 SQL、不写业务计算。
- 跨模块通过 service/port；`analytics` 读 `pipeline` 聚合，不直接改聚合；`governance` 管规则版本，`pipeline` 读当前规则。
- Angular 通过 `src/api.ts` 和 `src/analysis.service.ts` 调用真实 API，组件通过依赖注入获取服务。
- `packages/contracts` 定义请求/响应类型、默认分类/视频、7 个指标定义和默认规则配置。

## 5. 常用脚本

```bash
npm run dev            # 后端 + Angular 开发服务器
npm run dev:api        # 仅后端
npm run dev:web        # Angular 开发服务器
npm run build          # contracts -> api -> Angular
npm start              # 启动构建后的 API + 静态前端
npm test               # 后端 Jest + 工具与样式 Vitest
npm run typecheck      # Angular 模板与类型
npm run test:angular   # 需已构建且本机有 Chrome，见 Angular 说明
npm run seed -w @dock/api   # 显式 seed（首次启动会自动 seed）
```

## 6. 课程相关文档

- 通用调研：[docs/research/2026-web-design-trends.md](docs/research/2026-web-design-trends.md)
- 领域调研：[docs/research/video-analytics-ui.md](docs/research/video-analytics-ui.md)
- 设计系统：[docs/design/design-system.md](docs/design/design-system.md)
- 可用性审计：[docs/design/usability-audit.md](docs/design/usability-audit.md)
- 架构与数据流：[docs/architecture.md](docs/architecture.md)
- 旧→新映射：[docs/migration-map.md](docs/migration-map.md)
- API 说明：[docs/api.md](docs/api.md)
- 性能记录：[docs/performance.md](docs/performance.md)
- 阿里云部署方案（运行参考）：[docs/deployment-aliyun.md](docs/deployment-aliyun.md)
- 演示脚本：[docs/demo-script.md](docs/demo-script.md)
- 提交模板：[docs/submission.md](docs/submission.md)

## 7. 部署

- 本地可运行：`npm run build` + `npm start`（默认 3000 端口）。
- 阿里云 ECS 的部署步骤写在 [docs/deployment-aliyun.md](docs/deployment-aliyun.md)；当前部署情况见 [部署记录](docs/deployment-status.md)。
- Docker：

```bash
docker build -t dock-data-center-web:latest .
docker run -d --name dock-data-center-web -p 3000:3000 \
  -v /opt/dock-data:/app/data --env-file .env dock-data-center-web:latest
```

## 8. 安全说明

- 不把原项目 `application-pro.yml` 的生产数据库地址/口令带入。
- 密码使用 Node `scrypt` 哈希，登录后使用 `HttpOnly` + `SameSite=Lax` 的 session cookie；写接口仅 `analyst` 角色可用。
- 生产使用 HTTPS 时设置 `COOKIE_SECURE=true`。

## 9. 现代 CSS 框架

已接入 Tailwind CSS 4 和 @tailwindcss/postcss。main.css 按需导入带 tw 前缀的 theme/utilities，不启用 Preflight；98 处布局声明通过 @apply 生成，保持原选择器、主题、断点与功能。新增迁移回归测试覆盖样式源文件逆变换一致性；编译布局对照结果见 docs/course-report。
课程 Word 报告及修订记录见 docs/course-report，只交付 Word，不生成 PDF。


## AI 工程与课程材料

[工作区](.ai/README.md) · [项目规范](AGENTS.md) · [案例目录](docs/submission.md) · [对话材料（实际节选与复盘分列）](.ai/dialogues/README.md)
