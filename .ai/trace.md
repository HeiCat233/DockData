# 需求到验证的追踪矩阵
编号为本轮建立。测试列是相关证据，不等于该行所有条件均已覆盖。I 为[待办](issues.md)，路径可点击。

|需求|决策|任务|代表实现|验证|
|---|---|---|---|---|
|F01 报告筛选|D02|T02|[report.ts](../apps/web/src/report.ts)|E|
|F02 指标分析|D02|T01|[metrics.ts](../apps/api/src/shared/metrics.ts)|M,E|
|F03 事件链路|D03|T01|[pipeline.service.ts](../apps/api/src/modules/pipeline/pipeline.service.ts)|P,E|
|F04 数据对账|D03|T01|[reconciliation.ts](../apps/api/src/shared/reconciliation.ts)|P,E|
|F05 规则治理|D04|T01|[governance.module.ts](../apps/api/src/modules/governance/governance.module.ts)|P,G,E|
|F06 会话和角色|D05|T07|[auth.guard.ts](../apps/api/src/shared/auth.guard.ts)|G,E|
|F07 日期下钻|D06|T04|[analytics.module.ts](../apps/api/src/modules/analytics/analytics.module.ts)|D,E|
|F08 视频比较|D06|T04|[explore.ts](../apps/web/src/explore.ts)|V,E,I04|
|F09 站内预警|D07|T04|[alerts.ts](../apps/web/src/alerts.ts)|V,E|
|F10 界面兼容|D08|T03|[main.css](../apps/web/src/styles/main.css)|C,E|
|F11 默认启动|D09、D01|T05|[main.ts](../apps/web/src/main.ts)|B,E|
|F12 运行隔离|D10|T06|[full.cjs](../apps/web/test/full.cjs)|E,I05|

|代号|可复查文件|范围|
|---|---|---|
|M|[指标](../apps/api/test/metrics.spec.ts)|比例与指标映射|
|P|[链路](../apps/api/test/pipeline.spec.ts)|入账、重放、对账和预览|
|D|[日期](../apps/api/test/analysis-day.spec.ts)|逐日求和与非法日期|
|V|[工具](../apps/web/src/utils/insights.spec.ts)|日期对齐与预警规则|
|C|[样式](../apps/web/src/styles/tailwind.spec.ts)|布局源文件和逆变换|
|G|[治理权限](../apps/api/test/governance-access.spec.ts)|三类角色与状态快照|
|E|[主端联调](../apps/web/test/full.cjs)|真实 HTTP 和浏览器断言|
|B|[构建入口](../package.json) · [验证](verification.md)|构建和类型检查|
