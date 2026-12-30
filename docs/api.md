# API 说明

- 基础路径：`/api`
- 响应：成功 `{ "data": ... }`；错误 `{ "error": { "code": "...", "message": "..." } }`
- 认证：`POST /api/auth/login` 后服务端设置 `sid` HttpOnly cookie；写接口需要 `analyst` 角色。
- 交互式文档：`/api/docs`（Nest Swagger，开发用；生产可关）。

## 1. Auth

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/auth/login` | `{ username, password }` → `{ user }`，设置 cookie |
| POST | `/api/auth/logout` | 清 session + cookie |
| GET | `/api/auth/me` | `{ user: AuthUser \| null }` |

## 2. Catalog

| 方法 | 路径 | 参数 |
|---|---|---|
| GET | `/api/catalog/categories` | 分类树（一级含 children） |
| GET | `/api/catalog/videos` | `categoryId`, `q`, `sort=id\|duration\|title`, `page`, `pageSize` |
| GET | `/api/catalog/videos/:id` | 视频详情 |

## 3. Report / Analysis

| 方法 | 路径 | 参数 |
|---|---|---|
| GET | `/api/report/overview` | `range=7d\|30d\|90d`, `granularity=day\|week\|month`, `categoryId`, `compare=0\|1` |
| GET | `/api/analysis/series` | `metric`, `range`, `granularity`, `categoryId`, `videoId`, `compare` |
| GET | `/api/analysis/breakdown` | `metric`, `dimension=category\|video`, `range`, `categoryId`, `day`（可选，YYYY-MM-DD，须位于所选周期内，越界或格式错误返回 400） |
| POST | `/api/report/diagnosis` | 同 overview 查询参数，返回步骤/结论/建议 |

`ReportOverview` 关键字段：`range`、`kpis`、`previousKpis`、`trend`、`composition`、`topVideos`、`quality`、`rule`、`metricDefinitions`。

`metric` 可用值：`watch_count`、`watch_like_count`、`watch_dislike_count`、`watch_complete_count`、`watch_like_rate`、`watch_dislike_rate`、`watch_complete_rate`。

## 4. Pipeline

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/pipeline/events` | analyst | `{ eventId?, userId, videoId, type: view\|like\|dislike, watchMs?, occurredAt? }` → Trace |
| POST | `/api/pipeline/simulate` | analyst | `{ scenario: normal\|duplicate\|invalid\|failure\|late }` → Trace |
| GET | `/api/pipeline/traces` | 公开 | `status`, `page`, `pageSize` |
| GET | `/api/pipeline/traces/:traceId` | 公开 | Trace 详情（steps/payload） |
| POST | `/api/pipeline/traces/:traceId/replay` | analyst | 失败 trace 重放；只生效一次 |
| POST | `/api/pipeline/recalculate` | analyst | `{ ruleVersionId? }` 重算日聚合 |
| GET | `/api/jobs/:id` | 公开 | 任务记录 |

Trace：`{ traceId, eventId, status: accepted|duplicate|rejected|failed, steps[], error, attempt, createdAt, updatedAt, payload }`。

## 5. Reconciliation

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/reconciliation/summary` | 公开 | 实时摘要（attempts/accepted/rejected/duplicate/failed/aggregateTotal/diff/metrics/lastRunAt） |
| POST | `/api/reconciliation/runs` | analyst | 运行对账并保存 `reconciliation_runs` |
| GET | `/api/reconciliation/runs/:id` | 公开 | 历史对账结果 |

## 6. Rules / Governance

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/rules` | 公开 | `{ active, versions, metrics }` |
| GET | `/api/rules/:id` | 公开 | 版本详情 |
| GET | `/api/rules/:id/versions` | 公开 | 版本历史 |
| POST | `/api/rules/draft` | analyst | body = RuleConfig，创建草稿版本 |
| POST | `/api/rules/:id/impact` | analyst | body = 候选 RuleConfig，返回 `{ thresholdBefore, thresholdAfter, beforeCompleteCount, afterCompleteCount, affectedViews }` |
| POST | `/api/rules/:id/publish` | analyst | 发布版本并重建该版本日聚合 |

`RuleConfig`：`{ completionThresholdPct, viewDedupeMinutes, likeDedupeHours, maxViewsPerUserPerDay, minWatchMs }`。

## 7. Ops

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/health` | 公开 | `{ status:'ok', db:'sqlite', time }` |
| POST | `/api/ops/reset-demo` | analyst | 重置并重新 seed（仅演示环境） |

## 8. 错误示例

```json
{ "error": { "code": 401, "message": "请先登录" } }
```

```json
{ "error": { "code": "INVALID_RULE_CONFIG", "message": "完播阈值需在 50–100 之间" } }
```

## 治理接口权限验收
GET 规则列表、详情和历史公开，正常返回 200。POST 草稿、影响预览、发布和链路重算统一要求 analyst。没有登录返回 401 / UNAUTHORIZED，已登录但角色不符返回 403 / FORBIDDEN。合法分析员请求成功返回 201。预览只提供估算，不发布版本。
见[治理权限回归](../apps/api/test/governance-access.spec.ts)，使用真实应用模块、全局守卫、隔离的 SQLite 与 Fastify 请求注入。
