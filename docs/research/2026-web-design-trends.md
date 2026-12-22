# 2026 Web 前端设计趋势调研（通用）

> 调研方式：桌面调研 + 官方设计系统/性能/无障碍规范对照。重点不是“今年流行什么颜色”，而是 2026 年 Web 项目被默认要求的质量基线：性能、无障碍、可解释的交互、移动优先和设计系统一致性。
> 参考来源见文末。

## 1. 从“好看”转向“可用的系统”

2025–2026 年的设计系统（Material 3、Apple HIG、Fluent 2、Carbon、GOV.UK Design System）共同强调：

- **语义化设计令牌**：颜色、间距、字号、圆角、动效统一由 token 管理，亮/暗主题可切换；
- **组件可访问性**：焦点可见、键盘操作、ARIA 状态、错误提示不被颜色单独表达；
- **内容密度与层级**：仪表盘/管理台不是营销页，应高密度但可扫读，标题、正文、辅助信息层级清楚；
- **一致的状态表达**：loading / empty / error / success / partial 都要有文案和结构，而不是只放 spinner。

对本项目的启示：使用自建 token（`apps/web/src/styles/main.css` 的 `--bg/--surface/--text/--accent/...`），不用 Vben 默认后台皮肤；所有页面保留可读的文本层级和稳定布局。

## 2. 性能就是第一屏体验

Core Web Vitals 仍是前端质量的核心指标：LCP、INP、CLS。2026 年的共识是：

- **首屏预算化**：把首屏 JS/CSS、图片、字体作为可量化预算，而不是“感觉快”；
- **少用重依赖**：能自研 SVG 图表就不引入整套图表库；不用外部字体和大型 UI 框架；
- **路由级拆包**：只有当前页面的代码进入首屏；
- **避免布局抖动**：图表容器固定高度，图片明确尺寸，骨架与真实内容占位一致；
- **减少阻塞**：关键 CSS 内联，脚本为 module（defer），非首屏内容懒加载。

本项目的落地：首屏 `/report` 只有报告页 chunk；Vue + Router 核心约 39KB gzip，报告页约 4.5KB gzip；CSS 约 4.5KB gzip；LCP 177ms、CLS 0（本地观测，见 `docs/performance.md`）。

## 3. 无障碍（Accessibility）从中高端要求变成基础要求

WCAG 2.2 AA 是最低基线：

- 正文对比度 ≥ 4.5:1，大文本/UI 控件 ≥ 3:1；亮/暗主题分别检查；
- 全键盘可达，焦点可见，抽屉/弹窗有焦点陷阱与关闭后焦点恢复；
- 语义化 landmark、标题层级、跳转主内容、`aria-live` 异步状态；
- 图表提供文字摘要和“查看数据表”替代视图，颜色之外还要有线型/标签/数值；
- 支持 `prefers-reduced-motion`，不把动画作为唯一信息传递方式。

本项目：`Accessibility 100`（Lighthouse 移动端，见 `docs/design/usability-audit.md`）；图表带数据表；亮/暗主题用同一套语义 token；所有按钮有可见文本或 aria-label。

## 4. 移动端优先，但不是“做成 APP”

移动端适配的重点是**同一套响应式 Web 在手机上可用**，而不是做原生 App、小程序或 PWA 安装包：

- 断点从 360px 起；桌面侧栏变移动端底部导航；
- 表格在窄屏转为卡片或横向滚动；筛选栏可折叠；
- 触控目标 ≥ 44px；不依赖 hover；
- 控制动效数量，旧 Android WebView 上退化为静态样式，不使用大面积 backdrop-filter/连续动画。

本项目在 360px 与 1440px 下均无横向滚动；移动端使用底部导航；`prefers-reduced-motion` 生效。

## 5. 动效要理解实现原理，而不是只让 AI 复刻

常见动效方案的成本/适用场景：

| 方案 | 成本 | 适用 |
|---|---|---|
| CSS transition/animation | 最低，GPU 友好的 transform/opacity | 状态切换、按钮、抽屉、进度；本项目采用 |
| SVG 动画 | 低，可编程 | 图表路径、数据点；本项目采用 SVG 静态图 + 状态过渡 |
| Lottie/JSON 动画 | 中，需要额外 runtime | 复杂品牌插画、引导 |
| 图片序列 | 高（首屏下载大） | 短、非交互的演示；不推荐首屏 |
| 视频背景 | 最高（带宽/解码/功耗） | 营销页，不适合工程仪表盘 |

本项目明确选择：**CSS 过渡 + 自研 SVG 图表**，数量克制；不做视频背景、轮播、视差。

## 6. AI 交互界面：表达过程、队列和进度

课程要求提到的“AI 交互趋势”不是做一个聊天框，而是：

- 展示任务队列（queued/running/succeeded/failed）；
- 展示思考/执行步骤、每一步的原因与耗时；
- 给出来源证据和可继续操作（查看原始事件/重放/下钻）；
- 不把 AI 作为黑盒结果，允许用户取消/重试。

本项目把“诊断任务”做成**规则诊断**（不依赖外部 LLM Key）：`/report` 的“运行诊断”返回 4 步：数据完整性 → 趋势对比 → 维度贡献 → 口径版本，并给出建议；页面显示步骤状态与结论。后续可把 `DiagnosisProvider` 换成 LLM，但核心演示不依赖外部 API。

## 7. 趋势之外：可维护性和安全

2026 年的工程前端还包括：

- **类型化契约**：共享 `packages/contracts`，接口字段和 mock 夹具同源；
- **Mock/Real 双模式**：先做可交互 UI，但 mock 只做展示夹具，不复制业务规则；
- **可访问性自动化**：Lighthouse/axe 进入验收；
- **内容合规**：不搬 AI 模板、不复制未授权素材、不把生产密钥带进仓库；
- **性能预算**：构建产物 gzip 体积可检查。

## 8. 对本项目的结论

1. 先保证“信息密度 + 可读性 + 可操作”，再谈装饰；
2. 首屏预算、无障碍、移动端必须成为硬验收；
3. 数据产品的视觉语言是**工程观测台**，不是营销落地页/卡通后台；
4. AI 交互趋势落在“诊断步骤/任务状态/证据”，不是聊天框；
5. 用设计系统 token、共享契约和 mock/real 切换降低重复与漂移。

## 参考来源

- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Web Vitals: https://web.dev/articles/vitals
- Material Design 3: https://m3.material.io/
- Apple Human Interface Guidelines: https://developer.apple.com/design/human-interface-guidelines/
- Fluent 2: https://fluent2.microsoft.design/
- IBM Carbon Design System: https://carbondesignsystem.com/
- GOV.UK Design System: https://design-system.service.gov.uk/
- MDN prefers-reduced-motion: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- WAI ARIA Authoring Practices: https://www.w3.org/WAI/ARIA/apg/
