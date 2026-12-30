> 初版决策摘要，Vue 和部署状态仅代表当时方案。当前默认 Angular，详见[当前决策](../.ai/adr.md)。

# 关键决策记录（ADR 摘要）

| 决策 | 选择 | 原因 | 备选 |
|---|---|---|---|
| 课程版技术栈 | Node.js/TypeScript + NestJS + Fastify + SQLite + Vue 3/Vite | 选择与课程 Web 评分项匹配的 TypeScript；NestJS 模块/控制器类符合要求；单进程易部署 | 保留 Spring Boot（未选用）；Fastify 裸写（模块/控制器需自己搭） |
| 数据库 | `node:sqlite` 内置 SQLite | Node 24 直接可用，无原生模块安装；有事务/索引/迁移 | `better-sqlite3`、Prisma、MySQL |
| 前端 | 不沿用 Vben，重写轻量 Vue | Vben monorepo + Element Plus + VxeTable 首屏重、移动端差；需自建设计语言 | 继续 Vben（时间省但性能和风格不达标） |
| Mock 方式 | 请求层 `apiClient` 切换，不用 MSW | 无 service worker/缓存问题；切换点单一；生产构建 tree-shake 掉 mock | MSW、前端硬编码数据 |
| Mock 内容 | 仅展示夹具/预设场景，不复制业务规则 | 避免两套计算逻辑漂移；真实规则只在后端 | 在前端复制全部指标计算 |
| 事件/聚合模型 | `events` + `daily_aggregates` + `pipeline_traces` | 保留原始事件可重放；日聚合快；trace 可解释 | 直接只存聚合（无法重放） |
| 规则模型 | `rule_versions` 结构化 config | 避免动态 SQL/表达式注入；可版本化/预览/重算 | 沿用 `d_metric.collect_detail` SQL 文本（危险） |
| 认证 | scrypt + session cookie + 角色 | 简单、可撤销、不把 token 放 localStorage | JWT、Sa-Token |
| 部署 | Docker + 阿里云文档，当前不执行 | 用户明确“先不部署只留方案” | 立即部署、云 PaaS |
| 移动端 | 响应式 Web，不做 APP/PWA | 用户明确课程是 Web 开发 | 原生 App、小程序 |
| 诊断任务 | 规则诊断（确定性步骤） | 不依赖外部 LLM Key；可解释/可测试 | 接 LLM（可后续替换 provider） |
| 种子 | 固定 seed 42、90 天、2 万事件 | 可复现；报告有趋势/异常；测试稳定 | 每次 `new Random()`（原项目问题） |

## 关于“原项目代码复用”

- 用户说明仅个人本地学习、不公开发布；本课程版复用**业务概念/7 个指标口径/分类视频种子/责任链思想**，后端 Java 逻辑按 TypeScript 重写（便于共享契约）。
- 原项目 `application-pro.yml` 的生产地址和口令**没有复用**，`.env` 不入库。
- 若后续公开仓库，请按原项目 README 的版权声明先确认授权。
