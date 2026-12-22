# 设计系统

## 1. 设计语言

**“工程观测台”**：数据密集、可扫读、可解释；不使用卡通、粉泡、奢侈品、营销落地页风格。

- 关键词：深青主色、纸面浅色背景、清晰的表头与数值、状态徽章、细边框、极轻阴影；
- 不使用：大面积渐变、毛玻璃、圆角胶囊堆叠、超大插画、外部字体、连续动画；
- 视觉层级：页面标题 > 面板标题 > 指标数字 > 正文 > 辅助说明（11–12px）。

## 2. 颜色 Token（`apps/web/src/styles/main.css`）

| Token | 亮色 | 暗色 | 用途 |
|---|---|---|---|
| `--bg` | `#f4f6f8` | `#0b1220` | 页面背景 |
| `--surface` | `#ffffff` | `#111a2b` | 面板/卡片 |
| `--surface-2` | `#f8fafc` | `#162235` | 次级块/表头 |
| `--text` | `#0f172a` | `#f1f5f9` | 正文 |
| `--muted` | `#475569` | `#94a3b8` | 辅助文字 |
| `--accent` | `#0f766e` | `#2dd4bf` | 主色/链接/强调 |
| `--danger` | `#b91c1c` | `#f87171` | 失败/危险 |
| `--warning` | `#b45309` | `#fbbf24` | 提醒 |
| `--success` | `#15803d` | `#4ade80` | 通过 |

- 对比度目标：正文 ≥ 4.5:1，大文本/控件 ≥ 3:1；亮/暗分别检查。
- 状态不只靠颜色：`StatusPill` 同时有中文标签；差异列有数字；图表有图例和数据表。

## 3. 字体与排版

- 字体：系统字体栈 `ui-sans-serif, system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif`；**不下载 Web Font**。
- 正文 16px，行高 1.6；表格 13px；辅助信息 11–12px；页面标题 `clamp(24px, 3vw, 34px)`。
- 数字：`font-variant-numeric: tabular-nums`，KPI 大号字重 750，代码/ID 用等宽字体。
- 最大行宽约 64ch，面板不铺满超宽屏；内容最大宽度 1540px。

## 4. 布局

- 桌面：左侧 224px 导航 + 顶栏 54px + 内容区。
- 断点：`≤1100px` 两列降级；`≤900px` 侧栏隐藏、底部导航；`≤560px` 单列/两列 KPI。
- 页面：`page-shell` → `page-header`（标题 + 操作）→ `filter-bar` → `panel`。
- 面板：16px 内边距，1px 边框，6px 小圆角，极轻阴影；没有大圆角。

## 5. 组件

- `LineChart`：自研 SVG，最多 4 条序列，网格线、数据点、图例、`role="img"`，附带 `<details>` 数据表。
- `KpiCard`：标签 + 大数字 + 环比 + 提示；支持 accent/ warning 边线。
- `StatusPill`：ok/pass/accepted、warning/draft、failed/fail/rejected、duplicate/skipped 四组语义。
- `LoadingBlock` / `ErrorState`：加载和错误都有文本与重试。
- `LoginModal`：焦点可见、Esc 关闭（浏览器默认）、角色说明、演示账号一键填入。
- `Drawer`：右侧面板，遮罩点击关闭，`role="dialog" aria-modal`。
- 表格：`table-scroll` 容器横向滚动；`clickable-row` 行点击下钻。

## 6. 动效

- 只使用 CSS 过渡（颜色/边框/背景），没有轮播、视差、视频背景、持续脉冲（loading 仅一点 pulse）。
- `@media (prefers-reduced-motion: reduce)` 关闭动画与过渡。
- 选择 CSS/SVG 而不是 Lottie/图片序列/视频：见 `docs/research/2026-web-design-trends.md` 第 5 节。

## 7. 主题

- 主题存 `localStorage['dock-theme']`，顶栏 ◐/◑ 切换；`html[data-theme]` 控制 token。
- 首次打开是 light；暗色主题单独对比检查（`docs/design/usability-audit.md`）。
