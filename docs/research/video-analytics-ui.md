# 视频指标/观测台领域专项调研

## 1. 领域与用户

这个项目服务的不是“视频观众”，而是**看指标的人**：

- 数据分析/运营：看观看、喜欢、不喜欢、完播及比率；
- 数据工程：看事件是否入账、幂等是否命中、对账差异；
- 课程评审：快速打开、能看懂、能操作、能看出“真实业务”。

任务链路：**看总体 → 筛选范围/分类 → 看趋势 → 下钻视频 → 查原始事件/链路 → 对账 → 改口径 → 重算**。

## 2. 同类产品观察

| 产品 | 值得借鉴 | 不适合照搬 |
|---|---|---|
| Grafana | 时间范围选择器、面板网格、图表与数据表切换、变量筛选 | 面板配置复杂，课程用户不需要完整编辑器 |
| Datadog | 指标口径说明、异常标红、链路/日志可追溯 | 信息量过大，需要简化 |
| PostHog | 事件名/属性可下钻、漏斗/趋势 | 产品分析概念过多，不适合完全照搬 |
| YouTube Studio 分析 | 指标卡 + 趋势 + 热门内容、简单易懂 | 面向创作者，缺少数据质量/对账视角 |
| Bilibili 创作中心 | 观看/互动/完播的运营视角 | 视觉更偏消费产品，不适配工程观测台 |

结论：本项目采用 **“报告 + 分析工作台 + 链路实验室 + 对账中心 + 口径治理”** 的五段式信息架构，而不是单一表格后台。

## 3. 设计原则（领域）

1. **数字要能解释**：每个指标旁有“口径说明”，公式可展开；`watch_complete_rate = watch_complete_count / watch_count`。
2. **时间与维度是主操作**：时间范围/粒度/分类是全局筛选，筛选条件进 URL，可复制链接。
3. **从概览到下钻**：KPI 卡可点、Top 视频可点、分类可切换、视频可看趋势抽屉。
4. **异常不能只靠颜色**：用状态文字（通过/提醒/失败）+ 数值 + 差异列。
5. **数据链路要可见**：对账不是后台任务，而是用户能点“运行对账”、看差异、点“重放”的交互。
6. **工程风格，不是消费风格**：浅色纸面 + 深青强调 + 琥珀/红异常；无插画、无大圆角、无粉泡渐变。

## 4. 信息架构

```text
/report       交互式指标报告：KPI、趋势、分类构成、Top 视频、数据质量、口径
/explore      指标分析：指标/维度/时间/分类筛选，趋势图 + 明细表 + 详情抽屉
/pipeline     数据链路实验室：5 类场景、步骤时间线、失败重放；tab 对账中心
/rules        口径治理：规则版本、阈值、影响预览、发布、重算
```

移动端：同一套页面，底部 4 个导航项；表格在窄屏横向滚动；筛选项换行；图表自适应。

## 5. 指标与口径设计

- 基础指标：`watch_count`、`watch_like_count`、`watch_dislike_count`、`watch_complete_count`；
- 派生指标：`watch_like_rate`、`watch_dislike_rate`、`watch_complete_rate`；
- 完播判定：`watch_ms >= video.duration_sec * 1000 * (completionThresholdPct/100)`，默认 95%，规则版本化；
- 观看去重：默认 30 分钟窗口；点赞/点踩去重：24 小时；单用户每日上限 20；最小有效观看 1000ms；
- 除零显示“—”，不用 0 或 NaN 假装数据。

## 6. 对账与链路可视化

- 事件侧：尝试数（attempts）、有效事件（accepted）、拒绝（rejected）、幂等跳过（duplicate）、失败（failed）；
- 聚合侧：`daily_aggregates` 的四类计数；
- 差异：逐指标 `eventTotal - aggregateTotal`；
- 交互：运行对账、看指标差异、看 trace 步骤、失败重放。

## 7. 参考来源

- Grafana Dashboards: https://grafana.com/docs/grafana/latest/dashboards/
- Datadog Dashboards: https://docs.datadoghq.com/dashboards/
- PostHog Product Analytics: https://posthog.com/docs/product-analytics
- YouTube Studio Analytics: https://support.google.com/youtube/answer/9002587
- Nielsen Norman Group Dashboard Design: https://www.nngroup.com/articles/dashboard-design/
- Material Design data visualization guidance: https://m3.material.io/foundations/data-visualization
