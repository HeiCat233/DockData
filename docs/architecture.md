# 架构与数据流

## 1. 总体

```text
Vue 3 (apps/web)
   │  api/client.ts: VITE_API_MODE=mock -> src/mocks；real -> fetch('/api')
   ▼
NestJS + Fastify (apps/api)
   ├─ auth            登录/session/角色
   ├─ catalog         分类、视频
   ├─ governance      规则版本、指标定义、发布、重算
   ├─ pipeline        事件校验、幂等/去重、写 events、更新 daily_aggregates、trace、replay
   ├─ analytics       指标公式、趋势、分组、对比、下钻
   ├─ reconciliation  事件侧 vs 聚合侧对账
   ├─ reporting       报告首屏聚合、诊断任务
   └─ ops             health、reset
   ▼
SQLite data/app.sqlite
```

## 2. 当前项目数据来源（改造成课程版的依据）

原项目展示数据不是真实采集，也不是前端 mock，而是：

1. `sql/d_record.sql` 写入 9 个 `d_video_type`、11 个 `d_video`；
2. `record-service` 的 `VideoReactInit`（启动 @PostConstruct + 每天 1:00）调用 `VideoReactService.createVideoReactData()`：删除昨天 `d_video_react`，每个视频随机生成 60–150 条（90% react_type=0、10% react_type=1；30% 完播）；
3. `collect-data-service` 的 `MetricDataInit`（启动 + 每天 2:00）执行 `DataJob.job(ruleId)`：`DimensionHandler` 读 `d_dimension_gather` 的 SQL → `RuleHandler` → 责任链 `Gather(1) → Compute(2) → Save(3) → UpgradeDimension(4)`；`SaveDataHandler` 写 `d_report_*`，`UpgradeDimensionDataChainHandler` 发 Kafka 消息做周/月/年与分类维度升级；
4. 前端 Vben `/collectDataQuery` → `POST /api/collect/data/query` → `CollectService` → `QueryDataHandler` → `AbstractReportDataFetchExecutor` 查 `d_report_*`，返回动态列 + 行数据。

原实现的问题：随机无固定种子、`react_type=2`（点踩）生成不出来、启动竞态、依赖 MySQL/Redis/Kafka、规则是 SQL 文本、无测试。详见 [migration-map.md](migration-map.md)。

## 3. 课程版数据流

```text
seed（固定种子 42，90 天）
  categories / videos / metric_definitions / rule_versions / events / traces / daily_aggregates
      │
      ▼
pipeline.processEvent(input)
  1 校验（字段、视频存在、时间）
  2 幂等（event_id 已存在 -> duplicate）
  3 去重/防刷（观看 30 分钟；点赞/点踩 24 小时；日上限；最小观看 1000ms）
  4 写入 events
  5 更新 daily_aggregates（view 计 watch_count；达到阈值计 complete_count）
  6 写 pipeline_traces（每一步 status/detail）
      │
      ▼
analytics 读 daily_aggregates + governance 规则
  report/overview、analysis/series、analysis/breakdown
      │
reconciliation 比较 events 与 daily_aggregates；run 存 reconciliation_runs
```

**事件模型**：

- `view`：`watchMs` 为观看时长；`watch_complete_count` 由 `watchMs >= duration_sec*1000*threshold%` 推导；
- `like` / `dislike`：单独事件；
- 一个 `event_id` 只入账一次；业务去重命中记 duplicate；非法记 rejected；模拟失败记 failed，可 `/pipeline/traces/:id/replay` 重放（只生效一次）。

**7 个指标（沿用原 key）**：

| key | 名称 | 公式 |
|---|---|---|
| `watch_count` | 观看数量 | 有效 view 事件计数 |
| `watch_like_count` | 观看喜欢数量 | like 事件计数 |
| `watch_dislike_count` | 观看不喜欢数量 | dislike 事件计数 |
| `watch_complete_count` | 观看完播数量 | `watchMs >= duration * threshold%` 的 view 计数 |
| `watch_like_rate` | 观看喜欢率 | like / watch |
| `watch_dislike_rate` | 观看不喜欢率 | dislike / watch |
| `watch_complete_rate` | 观看完播率 | complete / watch |

除零返回 null，前端显示 `—`；时区 `Asia/Shanghai`；规则版本可改完播阈值等配置，发布后重建聚合。

## 4. 模块边界

| 模块 | 职责 | 依赖 | 说明 |
|---|---|---|---|
| `auth` | `users/sessions`、bcrypt/scrypt、cookie | Database | 写接口 `@Roles('analyst')` |
| `catalog` | 分类树、视频列表/详情 | Database | 无业务依赖 |
| `governance` | `rule_versions`、`metric_definitions`、草稿/影响/发布/重算 | Database | 导出 activeRule |
| `pipeline` | `events`、`pipeline_traces`、`daily_aggregates`、处理/重放/重算 | governance、catalog | 核心写路径 |
| `analytics` | series/breakdown 读聚合 | governance、pipeline 读模型（通过 DatabaseService 读表） | 只读 |
| `reconciliation` | 对账 summary/runs | governance、Database | 不修改 events |
| `reporting` | overview + diagnosis | analytics、reconciliation、governance、catalog | 组合读 |
| `ops` | health、reset | Database | 管理 |

> 说明：这是一个课程版“模块化单体”，不是微服务；模块边界用 Nest Module + service 导出表达。`analytics` 的读模型直接读 `daily_aggregates` 是只读投影；写路径只有 `pipeline`。

## 5. 数据库表（SQLite）

- `users(username, password_hash, role, display_name)`
- `sessions(token_hash, username, expires_at)`
- `categories(id, parent_id, name, level)`、`videos(id, title, category_id, parent_category_id, duration_sec)`
- `events(event_id PK, user_id, video_id, type, watch_ms, occurred_at, occurred_date, received_at, rule_version)`
- `pipeline_traces(trace_id PK, event_id, status, steps_json, error, attempt, payload_json, created_at, updated_at)`
- `daily_aggregates(date, video_id, rule_version, watch_count, watch_like_count, watch_dislike_count, watch_complete_count, PK(date,video_id,rule_version))`
- `rule_versions(id, version, status, config_json, created_at, published_at)`
- `metric_definitions(key, name, description, kind, formula_key, unit, visible, sort)`
- `reconciliation_runs(id, status, summary_json, created_at)`
- `jobs(id, type, status, progress, steps_json, result_json, error, ...)`

## 6. Mock / Real 双模式

`apps/web/src/api/client.ts`：

```ts
const mode = import.meta.env.VITE_API_MODE || 'mock';
if (mode === 'mock') return (await import('../mocks')).mockRequest(...);
return fetch(`${import.meta.env.VITE_API_BASE_URL || '/api'}${path}`, { credentials: 'include', ... });
```

- `.env.development`: `VITE_API_MODE=mock`；`.env.production`: `VITE_API_MODE=real`。
- mock 只有展示夹具和预设场景，**不复制后端业务规则**；真实计算只在 `pipeline/analytics`。
- 生产构建后 `apps/web/dist` 由 API 同源托管（`@fastify/static` + `/*` SPA fallback）。
- 真实模式只需 `npm run build && npm start`，页面代码不需要改；切换清单见 README 与计划。

## 7. 认证与安全

- 密码：Node `scryptSync` + salt；不返回密码；登录设置 `sid` HttpOnly cookie，7 天；退出删除 session。
- 角色：`reviewer` 只读、`analyst` 可写；全局 `AuthGuard` + `@Roles('analyst')`。
- API 统一响应 `{ data }`；错误 `{ error: { code, message } }`；HTTP 状态码语义。
- 不引入外部数据库密码；`.env` 不入库。
- 无任意 SQL/表达式：指标是白名单 key，规则是结构化 config。

## 8. 设计取舍

- **NestJS + Fastify**：控制器是类、模块化、依赖注入；Fastify 启动轻。
- **node:sqlite**：Node 22.5+ 内置；无需原生模块安装（`better-sqlite3` 的替代）。Node 24 当前环境验证。
- **不用 Vben**：Vben monorepo + Element Plus + VxeTable 首屏重、移动端差；课程需要自建设计语言。
- **不用 Java/Python**：按课程要求采用 Node/TypeScript 全栈。
- **不做服务器部署**：当前只交付 Dockerfile 和阿里云文档，不执行。
- **移动端是响应式 Web**：不做 APP/小程序/PWA 安装包。

## 9. Tailwind CSS 渐进接入

Vite 加载 @tailwindcss/vite；main.css 只导入 theme.css 和 utilities.css，并设置 tw 前缀。禁用 Preflight，原设计变量、断点和选择器保持不变。98 处布局属性使用 @apply，在原位置编译为等价声明。浏览器功能未改写。来源：https://tailwindcss.com/docs/installation/using-vite 与 https://tailwindcss.com/docs/preflight 。
