# 课程项目提交信息（模板）

## 项目

- 项目名称：Dock Data · 视频指标观测台（课程版）
- 一句话：视频指标数据中台的课程版——固定种子事件、7 个指标、交互报告、链路实验与对账。
- 技术栈：Node.js 24 + TypeScript + NestJS + Fastify + SQLite（内置 `node:sqlite`） + Angular 22（Vue 3 备用版）
- 仓库：https://github.com/HeiCat233/DockData
- 在线地址：http://8.148.238.219:3000/report
- 演示账号：`reviewer`（只读）/ `analyst`（可写）；服务器密码由 `.env` 设置，提交时私发老师，不在仓库公开

## 成员

| 姓名 | 角色 | 负责 |
|---|---|---|
| <待填> | <待填> | <待填> |
| <待填> | <待填> | <待填> |

## 课程要求对应

| 要求 | 本项目 |
|---|---|
| 完整前后端 | `apps/api` + `apps/web` |
| 数据库 | SQLite，迁移/种子/索引/事务 |
| 轻量后端 | 单 NestJS 进程，无 MySQL/Redis/Kafka |
| 模块化/控制器 | identity/catalog/governance/pipeline/analytics/reconciliation/reporting/ops；Nest 控制器类 |
| 交互报告 | `/report` 筛选/对比/下钻/诊断/分享链接/CSV |
| 首屏性能 | 首屏约 55KB gzip、LCP 177ms（本地）、无外部字体/图片/大库 |
| 移动端 | 响应式 Web（不是 APP）；底部导航/卡片；360px 无横向滚动 |
| 无障碍 | Lighthouse Accessibility 100；键盘、对比度、reduced-motion |
| 调研 | `docs/research/2026-web-design-trends.md`、`docs/research/video-analytics-ui.md` |
| 可用性 | `docs/design/usability-audit.md` |
| AI 交互趋势 | `/report` 诊断任务步骤/证据（规则实现，不依赖外部 Key） |
| 迁移验收 | `docs/migration-map.md`；7 个指标公式/幂等/对账测试 |
| 访问 | `docs/deployment-aliyun.md`（当前未执行） |

## 提交清单

- [ ] 老师可访问仓库 / 协作者
- [ ] 在线地址（如已部署）
- [ ] 评审账号可用
- [ ] README 能 5 分钟跑起来
- [ ] 演示脚本 `docs/demo-script.md`
- [ ] 调研报告、设计系统、可用性、架构、迁移、性能、部署文档
- [ ] 没有 `.env`、SQLite 文件、原项目生产口令

## 2026-12-28 更新

已接入Tailwind CSS 4.3.5（不启用Preflight），保留既有主题和断点。正式Word报告、14项测试结果及提交前待填项见course-report目录；不生成PDF。
