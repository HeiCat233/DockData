# 性能记录

> 下列Lighthouse和体积数据为Tailwind迁移前历史记录；当前体积以docs/course-report/构建日志.txt为准。本次未重新测量Lighthouse。

## 1. 构建体积（`npm run build` 最新记录）

| 资源 | 原始 | gzip |
|---|---:|---:|
| `dist/index.html` | 1.23 KB | 0.74 KB |
| `assets/index-*.css` | 18.92 KB | 4.48 KB |
| `assets/vue-*.js`（Vue + Router 公共 chunk） | 101.04 KB | 39.29 KB |
| `assets/index-*.js`（入口） | 10.48 KB | 4.66 KB |
| `assets/ReportPage-*.js`（首屏页面） | 11.98 KB | 4.46 KB |
| 共享小组件（LineChart/StatusPill/format 等） | 约 10 KB | 约 4 KB |

**首屏估算**：入口 + Vue chunk + 报告页 + 首屏共享组件约 **55 KB gzip**（含 CSS 约 60 KB），低于 150 KB 预算。其他页面（Explore/Pipeline/Rules）按路由动态加载，不进入首屏。
**外部资源**：无外部字体、无 CDN、无首屏图片；图标使用内联 SVG / 文字；报告图表为自研 SVG。

## 2. 运行性能（本地 Chrome DevTools 记录）

`performance_start_trace`（`http://127.0.0.1:3000/report`，无网络节流，1x CPU）：

| 指标 | 观测值 |
|---|---:|
| LCP | 177 ms |
| CLS | 0.00 |
| LCP breakdown | TTFB 6ms + render delay 171ms |

> 这是 localhost 观测，不代表公网；公网部署后需在真实网络再测。

Lighthouse（mobile，`/report`）：
- Accessibility **100**
- Best Practices **100**
- SEO **100**（补 `apps/web/public/robots.txt` 后重测）
- Agentic Browsing 50（llms.txt/ARD 建议，不属于课程目标）

## 3. 优化措施

1. 不用 Vben/Element Plus/VxeTable/ECharts/axios/外部字体；依赖只有 Vue + vue-router。
2. 路由级动态 `import()`：`/report` 首屏只加载报告页；Explore/Pipeline/Rules 缓存。
3. `index.html` 内联极小的启动/背景 CSS；Vite 构建输出 CSS 4.48KB gzip。
4. `/report` 首屏用一个 `/api/report/overview` 聚合接口，避免 KPI/趋势/构成/质量多次串行请求。
5. 图表固定容器高度，SVG `viewBox` 响应式，避免 CLS；图表数据表在 `<details>` 中。
6. `@media (prefers-reduced-motion: reduce)` 关闭动画/过渡。
7. 没有首屏大图、视频、轮播、背景动画。
8. SQLite 侧：`daily_aggregates` 按日预聚合；查询只读 990 行日聚合，不扫 2 万原始事件。

## 4. 待办

- 公网部署后做一次真实 4G/慢网 Lighthouse，并记录。
- 如引入真实用户数据，按日期分区/更细索引（当前课程数据量足够）。
