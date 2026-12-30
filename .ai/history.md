# 版本复盘｜提交事实与工程解释
以下日期来自 Git 作者日期，非对话时间、实际工期或平台提交时间。每节第一行、变更统计与代表文件来自本地 Git；“解释”和“复核”是 2026-12-30 的回顾，不断言当时谁先提出方案。

## T01 · 建立可复现的业务基线
2026-12-22 · feat: dock data center course edition (NestJS + SQLite + Vue 3)
版本：`f55cd718f8787ed945b3aad158457a6e89066044` · 91 files changed, 15792 insertions(+)
代表文件：[pipeline.service.ts](../apps/api/src/modules/pipeline/pipeline.service.ts)。工作树链接指向当前版；历史版可运行 `git show f55cd71:apps/api/src/modules/pipeline/pipeline.service.ts`。

**解释**：先约定视频、日期、事件标识和规则版本，再用同一份演示数据贯通报告、分析、链路和治理。若仅有前端模拟，重复事件为何没有入账就无法说明。

**复核**：从重复事件追到聚合，再看对账；首次快照已同时包含多个模块，无法还原其内部开发次序。

## T02 · 缩短从报告到详情的路径
2026-12-28 · feat(web): redesign Dock Data dashboard, navigation and interactive charts
版本：`c8d4f856df6be2f0c327cdeba1d4a5c5d58f09a9` · 17 files changed, 3163 insertions(+), 741 deletions(-)
代表文件：[当前对应组件 report.ts](../apps/web/src/report.ts)。工作树链接指向当前版；历史版可运行 `git show c8d4f85:apps/web/src/pages/ReportPage.vue`。

**解释**：把总览、趋势、排名按读数顺序组织。筛选是上下文，不应在下钻时被悄悄丢弃。图表还需给出键盘读数和空值语义。

**复核**：从近七天进入视频详情再返回，检查筛选与主题；当前 Angular 的行为另由 E 验证。

## T03 · 接入现代 CSS 框架
2026-12-28 · feat(web): integrate Tailwind without redesign and update course report
版本：`6bab5a108cc1a8aef8fd2a331d6996d20d6ef1f6` · 19 files changed, 1291 insertions(+), 99 deletions(-)
代表文件：[tailwind.spec.ts](../apps/web/src/styles/tailwind.spec.ts)。工作树链接指向当前版；历史版可运行 `git show 6bab5a1:apps/web/src/styles/tailwind.spec.ts`。

**解释**：界面已经存在，整体引入重置会影响表单和断点。将布局声明按原选择器换成带前缀的工具类组合，保留自定义视觉变量。

**复核**：查源文件逆变换和历史编译对照。源码一致性、布局规则等价、视觉一致是三个不同命题。

## T04 · 补足横向比较和异常定位
2026-12-29 · feat: add multi-video comparison, linked chart drill-down and in-app alerts
版本：`bb6a3f9d5e775b29022c0287327adc91132e7eba` · 19 files changed, 970 insertions(+), 75 deletions(-)
代表文件：[analysis-day.spec.ts](../apps/api/test/analysis-day.spec.ts)。工作树链接指向当前版；历史版可运行 `git show bb6a3f9:apps/api/test/analysis-day.spec.ts`。

**解释**：单视频趋势不能回答下降是否集中于少数内容。按日期对齐所选视频，用单日细分核对总量，再把异常提示指向可复查的详情。

**复核**：先验单日总量，再验缺测、严格阈值和返回区间；小样本不因一个点踩就报警。

## T05 · 默认入口切换到 Angular
2026-12-29 · feat: migrate frontend to Angular 22 and retain Vue fallback
版本：`0f7eaa06b0060d51e196309cf6eea3dd24522c5e` · 38 files changed, 10440 insertions(+), 43 deletions(-)
代表文件：[main.ts](../apps/web/src/main.ts)。工作树链接指向当前版；历史版可运行 `git show 0f7eaa0:pilots/angular/src/main.ts`。

**解释**：将页面状态放到 Signals，把服务调用放到可注入服务，复用已有格式化工具及主题。保留 Vue 对照入口，避免切换时失去原有回归参照。

**复核**：根构建后以真实 Nest 服务托管页面，走一次读写链路。npm test 本身不执行 Angular 浏览器用例。

## 快照之外
用户确认已部署，未按此信息反推上线时间或生产配置。此次仅在本地整理材料、运行测试并同步报告；没有历史对话可核实模型版本、提示词、返工次数或个人工时。

## 本地 T07 更新（非历史提交）
当前唯一前端在 apps/web。治理接口已补齐角色限制和应用级测试。上文涉及备用版及旧目录的描述仅对应历史快照。
