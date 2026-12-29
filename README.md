# Dock Data · 视频指标观测台（课程版）

默认前端使用 **Angular 22 + TypeScript**，通过 Angular Router、Signals 和 HttpClient 实现指标报告、指标分析、链路实验室与口径治理。后端使用 NestJS、Fastify 和 SQLite。仓库同时保留 Vue 3 备用版，两版共享接口、指标定义与样式。

## 在线演示

- 地址：**http://8.148.238.219:3000/report**
- 服务器：阿里云 ECS `i-7xv4h5p7wvjx4i6qlewy`（`cn-hangzhou`），公网 IP `8.148.238.219`
- 部署：独立目录 `/opt/dockdata`、独立数据卷 `dockdata_data`、端口 `3000`；不影响现有 80 端口 Nginx 和 SealDice/NapCat
- 账号：`reviewer`（只读）/ `analyst`（可写）；服务器密码由 `.env` 设置，不写入仓库
- 状态与验证记录见 [docs/deployment-status.md](docs/deployment-status.md)

## 对比、联动与预警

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

打开 [Angular 首页](http://127.0.0.1:3000/report)。根目录安装脚本会按独立锁文件安装 Angular 依赖。构建先生成共享契约和后端，再把 Angular 静态文件写入 `apps/web/dist`，由同一进程提供页面和 API。若安装时禁用脚本，需要在构建前手动执行 `npm --prefix pilots/angular ci`。

第一次进入 `/report` 即可看到报告；默认只读。点右上角“登录”：

| 账号 | 密码 | 角色 |
|---|---|---|
| reviewer | reviewer123 | 只读 |
| analyst | analyst123 | 可写：提交事件、重放、对账、规则发布 |

### 开发与 Vue 备用入口

- 热更新开发时，停止占用 3000 的服务，再运行 `npm run dev`，访问 [Angular 开发页](http://127.0.0.1:4200/report)。若已有后端运行，只需另开终端执行 `npm run dev:web`。
- 如需对照，保留 3000 端口的后端，在另一个终端执行 `npm run dev:vue`，打开 [Vue 备用页](http://127.0.0.1:5173/report)。两版开发服务器都将 /api 转发到 3000。自定义 VITE_API_MODE 时请使用 real。
- 只看模拟数据时运行 `npm run dev:mock`，与 Vue 真实模式共用 5173 端口，二选一。此时不要设置 VITE_API_MODE=real。
- 详细说明见 [Angular 前端说明与测试](pilots/angular/README.md)。较早的课程文档和截图记录 Vue 版，当前启动方式以本页为准。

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
pilots/angular                 Angular 22 默认前端
  src                          四页组件、图表、预警、路由与服务
  test                         跨版本对照和业务流程测试
apps/web                       Vue 3 + Vite 备用前端，共享样式与工具
  src/api                      request client + typed api
  src/mocks                    mock adapter (only dev mock mode)
  src/pages                    report / explore / pipeline / rules
  src/components               LineChart / KpiCard / StatusPill / LoginModal
  src/composables              useAuth
packages/contracts             shared types + default seed constants
docs/                          research / design / architecture / deployment / demo
data/                          SQLite runtime file
```

## 4. 分层与边界

- **后端按业务域分模块**：控制器是类，公开方法通过 Nest 装饰器映射 URL；控制器不写 SQL、不写业务计算。
- 跨模块通过 service/port；`analytics` 读 `pipeline` 聚合，不直接改聚合；`governance` 管规则版本，`pipeline` 读当前规则。
- Angular 通过 `src/api.ts` 和 `src/analysis.service.ts` 调用真实 API，组件通过依赖注入获取服务。Vue 备用版通过 `apps/web/src/api/client.ts` 切换真实接口与模拟数据。
- `packages/contracts` 定义请求/响应类型、默认分类/视频、7 个指标定义和默认规则配置。

## 5. 常用脚本

```bash
npm run dev            # 后端 + Angular 开发服务器
npm run dev:api        # 仅后端
npm run dev:web        # Angular 开发服务器
npm run dev:vue        # Vue 备用入口，连接真实接口
npm run dev:mock       # Vue 模拟模式
npm run build          # contracts -> api -> Angular
npm run build:vue      # Vue 独立输出到 apps/web/dist-vue
npm start              # 启动构建后的 API + 静态前端
npm test               # 后端 Jest + Vue Vitest
npm run test:angular   # 需已构建并安装可选测试依赖，见 Angular 说明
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
- 阿里云部署方案（当前只留方案，不执行）：[docs/deployment-aliyun.md](docs/deployment-aliyun.md)
- 演示脚本：[docs/demo-script.md](docs/demo-script.md)
- 提交模板：[docs/submission.md](docs/submission.md)

## 7. 部署

- 本地可运行：`npm run build` + `npm start`（默认 3000 端口）。
- 阿里云 ECS 的部署步骤写在 [docs/deployment-aliyun.md](docs/deployment-aliyun.md)；**当前未执行部署**，仅交付 Dockerfile 与文档。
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

已接入 Tailwind CSS 4 和 @tailwindcss/vite。main.css 按需导入带 tw 前缀的 theme/utilities，不启用 Preflight；98 处布局声明通过 @apply 生成，保持原选择器、主题、断点与功能。新增迁移回归测试覆盖样式源文件逆变换一致性；编译布局对照结果见 docs/course-report。
课程 Word 报告及修订记录见 docs/course-report，只交付 Word，不生成 PDF。
