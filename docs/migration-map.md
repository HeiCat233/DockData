# 旧项目 → 课程版 映射

## 1. 技术栈映射

| 旧项目 | 课程版 |
|---|---|
| Java 17 / Spring Boot 3.5.4 / 10 个 Maven 模块 / 2 个服务（7083、7084） | Node.js 24 + TypeScript + NestJS + Fastify，单进程 |
| MySQL 双库 `d_record` / `d_collect_data` | SQLite `data/app.sqlite` |
| Redis / Redisson / 线程池 / 分布式 ID | 不使用；Node 进程内直接处理 |
| Kafka 生产/消费、维度升级 | `pipeline_traces` + 同步 `processEvent` + `replay` |
| MyBatis-Plus + 动态数据源 + SQL 文本 | `node:sqlite` 预编译 SQL + repository 风格查询 |
| Sa-Token + `admin/admin` + 响应返回密码 | `sessions` + scrypt 哈希 + `HttpOnly` cookie + 角色 |
| Vben Admin 5.5.6 + Element Plus + VxeTable | Vue 3 + Vite 自研轻量组件 + 自研 SVG 图表 |
| Vben 多语言、mock 开关（原项目 `VITE_NITRO_MOCK=false`） | `VITE_API_MODE=mock/real` 请求层切换 |

## 2. 模块映射

| 旧模块/包 | 课程版模块 | 说明 |
|---|---|---|
| `collect-data-service` 的 controller/service/handler/chain | `modules/pipeline` + `modules/governance` + `modules/analytics` | 保留责任链思想为 pipeline 步骤 |
| `record-service`（视频/分类/互动记录） | `modules/catalog` + `modules/pipeline` 的 events | 不再用随机生成，改为固定 seed |
| `d_metric`、`d_rule`、`d_dimension_gather`、`d_data_save` | `metric_definitions` + `rule_versions` | SQL 规则改为结构化 config，不走动态 SQL |
| `d_video`、`d_video_type` | `videos`、`categories` | 种子复用原 11 视频 / 9 分类 |
| `d_video_react` | `events` | `view/like/dislike` 三类事件；完播由 `watch_ms` 推导 |
| `d_report_*` 6 张宽表 | `daily_aggregates` | 日聚合 + 查询时按周/月/年汇总 |
| `d_message_producer_record` / `d_message_consumer_record` | `pipeline_traces` | 每次尝试的步骤/状态/错误 |
| 对账任务/异常处理 | `reconciliation_runs` + `/api/reconciliation/*` | 可运行、可看差异、可重放 |
| `UserController`/`UserService`/`UserHandler` | `modules/auth` | 修掉明文密码、密码回显、固定 admin |

## 3. API 映射

| 旧接口 | 新接口 | 说明 |
|---|---|---|
| `POST /api/auth/login` | `POST /api/auth/login` | 同路径；新 cookie session，响应不返回密码 |
| `GET /api/user/info` | `GET /api/auth/me` | 返回 `{ user }` 或 null |
| `POST /api/collect/data/query` | `GET /api/report/overview` / `GET /api/analysis/series` | 报告首屏聚合 / 趋势 |
| `POST /api/metric/query/list` | `GET /api/rules`（含 metric definitions） | 指标定义 + 规则 |
| `POST /api/metric/operate/show/status` | （P1 可加） | 课程版先不做隐藏开关 |
| `POST /api/rule/query` / `/api/rule/add` | `GET /api/rules`、`POST /api/rules/draft`、`POST /api/rules/:id/impact`、`POST /api/rules/:id/publish` | 旧 `addRule` 是空实现，新实现草稿/影响/发布/重算 |
| `POST /api/message/record/query/list` | `GET /api/pipeline/traces` | 链路轨迹 |
| `POST /api/message/record/query/exception/list` | `GET /api/pipeline/traces?status=failed` | 异常筛选 |
| `POST /api/message/record/execute/exception/message` | `POST /api/pipeline/traces/:traceId/replay` | 重放 |
| `POST /api/message/record/execute/Reconciliation/task` | `POST /api/reconciliation/runs` | 对账 |
| `/api/video/*`、`/api/video/type/*` | `GET /api/catalog/videos*`、`GET /api/catalog/categories` | 目录 |
| — | `GET /api/analysis/breakdown`、`POST /api/report/diagnosis` | 新增分析/诊断 |

旧前端页面（collectData/metric/rule/video/videoReact/messageRecord）对应的新页面：

| 旧页面 | 新页面 |
|---|---|
| collectData（报表） | `/report`（报告）+ `/explore`（分析） |
| messageRecord（消息记录） | `/pipeline` 的链路 / 对账 tab |
| metric / rule | `/rules`（口径治理） |
| video / videoReact | `/explore` 下钻抽屉 |

## 4. 保留与丢弃

**保留（业务概念）**：

- 9 分类 / 11 视频种子；7 个指标 key 与公式；
- 事件采集 → 聚合 → 查询 → 对账的链路；
- 责任链/处理步骤的思想；
- “规则/指标/维度/数据保存”作为配置和版本；
- 中文业务名（观看、喜欢、不喜欢、完播、喜欢率、完播率）。

**丢弃（课程版不需要）**：

- 动态多数据源、分布式事务、线程池、分布式 ID；
- Kafka/Redis/Redisson/MyBatis-Plus/Sa-Token/Vben；
- 原项目 10 个 Maven 模块的框架组件、Swagger/Knife4j（Nest 已有自己的 Swagger）；
- 原项目 `application-pro.yml` 的生产数据库地址/口令（必须不复用）。

## 5. 当前展示数据来源补充（答辩可讲）

- 原项目展示的数据是**后端随机生成**（`VideoReactService.createVideoReactData()`），不是采集来的真实数据，也不是前端 mock；
- 新课程版是**固定种子 42** 的 90 天合成数据；seed 在 `apps/api/src/shared/seed.ts`；
- 新课程版前端默认 mock 是 `apps/web/src/mocks` 的显示夹具，**只有 mock 模式**才用；`real` 模式走 API + SQLite；
- 两者字段由 `packages/contracts` 统一，避免 mock/real 漂移。
