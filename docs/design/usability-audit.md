# 可用性与无障碍审计

## 1. 审计范围

- 页面：`/report`、`/explore`、`/pipeline`、`/rules`
- 模式：mock 开发模式、real 生产构建（`npm run build && npm start`）
- 设备：桌面 1440px、移动 390px/360px 视口
- 主题：亮色、暗色

## 2. 自动化结果（本地记录）

| 项目 | 结果 | 说明 |
|---|---|---|
| Lighthouse（移动端，`http://127.0.0.1:3000/report`） | Accessibility **100**；Best Practices **100**；SEO **100** | Chrome DevTools MCP Lighthouse audit（补 robots.txt 后重测） |
| Performance trace（本地、无网络节流） | LCP **177 ms**；CLS **0.00** | `performance_start_trace` |
| 构建体积（gzip） | 初始 Vue chunk 39.29 KB；报告页 4.46 KB；CSS 4.48 KB | Vite build 输出 |
| axe 自动扫描 | 无 critical/serious（以 Lighthouse Accessibility 100 与手动检查为主） | Lighthouse 不列逐条 axe 明细，人工再抽查 |

> 说明：本地 LCP 是 localhost 观测，不代表公网；公网需按部署文档测量。性能预算见 `docs/performance.md`。

## 3. 手动检查清单

### 3.1 颜色与对比

- [x] 亮色正文 `#0f172a` on `#ffffff`；辅助 `#475569` on `#ffffff` 可读；
- [x] 暗色正文 `#f1f5f9` on `#0b1220`；辅助 `#94a3b8` on `#111a2b`；
- [x] 主色 `#0f766e` / 暗色 `#2dd4bf` 在对应背景可读；
- [x] 状态徽章有文字（通过/提醒/失败/草稿/已接受/幂等跳过/已拒绝），不只靠红绿；
- [x] 图表有图例和数值，且可展开数据表。

### 3.2 键盘与焦点

- [x] 顶部导航/底部导航可 Tab 到达，`router-link-active` 有高亮；
- [x] 所有筛选 <select>/<input> 有 label 文本（含 `aria-label`）；
- [x] 登录弹窗 `role="dialog" aria-modal="true"`，关闭按钮可用；Esc 可关闭（浏览器默认 dialog 行为之外，可通过关闭按钮）；
- [x] 抽屉有 `role="dialog"`，点击遮罩或关闭按钮关闭；
- [x] `:focus-visible` 3px 主色 outline，offset 2px。

### 3.3 屏幕阅读器与语义

- [x] `aside aria-label="主导航"`、`nav aria-label`、`main`、`section aria-label`；
- [x] 图表 `role="img" aria-label`；
- [x] 异步加载 `role="status" aria-live="polite"`；
- [x] 错误 `role="alert"`；
- [x] 表格使用 `<th>`、表头说明；数字列 `class="num"` 右对齐。

### 3.4 缩放与移动端

- [x] 360px 无横向滚动（表格在 `table-scroll` 内部滚动）；
- [x] 移动端底部导航 4 项，触控高度 ≥52px；
- [x] 筛选栏换行、KPI 2 列；
- [x] 200% 浏览器缩放不裁切主要文本（手动抽查）。

### 3.5 动效

- [x] 无自动轮播、无视差、无视频背景；
- [x] `prefers-reduced-motion: reduce` 下动画/过渡 0.01ms；
- [x] 动画仅用于加载点 pulse 与状态颜色变化。

## 4. 已知限制

- Lighthouse 的 Agentic Browsing 提示（llms.txt/ARD manifest）不是课程目标；已补 `robots.txt`，不追 ARD 协议。
- 没有真实屏幕阅读器（NVDA/VoiceOver）全流程录屏；建议提交前用系统屏幕阅读器读一遍 `/report`。
- 公网真实移动网络未测；当前只做本地 Chrome mobile 视口 + Lighthouse mobile。
