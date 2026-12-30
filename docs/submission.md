# 课程平台案例｜Dock Data 视频指标观测台
**本地待提交材料，未确认平台状态。** 拟提交人：王子涵（20241120023）。代码基线 0f7eaa0 加本地 T07 修订；仓库 HeiCat233/DockData。真实成员、贡献比例、账号对应和来源许可由本人核实。

[在线演示](http://8.148.238.219:3000/report) · [源码仓库](https://github.com/HeiCat233/DockData) · [部署记录](deployment-status.md)

## 项目描述
面向视频运营分析，把“发现完播率下降”拆成读报告、按天下钻、比较视频、核查事件和验证口径五步。Angular 22 提供主界面，Tailwind 负责部分布局，NestJS 与 Fastify 提供真实 HTTP 接口，SQLite 保存演示事件和版本聚合。唯一客户端在 apps/web。治理权限按角色回归。数据为固定种子生成，不含真实平台流量。

## 平台材料顺序
1. 需求及计划：[功能基线](../.ai/requirements.md)、[任务台账](../.ai/plan.md)。
2. 技术设计：[决策记录](../.ai/adr.md)、[架构](architecture.md)、[接口](api.md)、[来源](migration-map.md)。
3. AI 开发：[规范](../AGENTS.md)、[协作分析](../.ai/collaboration.md)、[版本复盘](../.ai/history.md)、[交流索引](../.ai/dialogues/README.md)。
4. 验证：[追踪矩阵](../.ai/trace.md)、[运行记录](../.ai/verification.md)、[遗留问题](../.ai/issues.md)。
5. 汇报：[演示脚本](demo-script.md)、[Word 归档](course-report/20241120023王子涵_Web技术及应用开发课程报告.docx)。

原始开发对话丢失。本次补写的问答是学习材料，不作为同期证据。可核实的是五次提交、测试代码、本轮运行结果和本轮实际交流节选。若平台要求同期原始记录，需向教师说明缺失并确认替代材料。纪要不等于完整实践细则。

提交前检查平台是否包含隐藏目录 .ai、附件路径与回读权限，确认不含环境文件、数据库、私人聊天和口令。报告用于归档，不替代平台案例。
