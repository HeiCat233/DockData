# Dock Data · Angular 四页版

四个页面使用 Angular Router 按需加载。开发模式下页尾的“Vue 原版”会带上当前地址和筛选参数。勾选、表格排序和主题属于各自页面的本地状态。两个端口使用同一个主机和后端，登录会话及业务数据可共享。若在另一个标签页登录或退出，刷新当前标签页即可同步身份。

| Angular 入口 | 业务 | 源码 |
|---|---|---|
| [指标报告](http://127.0.0.1:4200/report) | 概览、分类、排行榜、分享、导出与诊断 | src/report.ts |
| [指标分析](http://127.0.0.1:4200/explore) | 趋势、日期联动、对比和视频详情 | src/explore.ts |
| [链路实验室](http://127.0.0.1:4200/pipeline) | 模拟、上报、轨迹、重放与对账 | src/pipeline.ts |
| [口径治理](http://127.0.0.1:4200/rules) | 预览、草稿、发布、重算及版本历史 | src/rules.ts |

src/main.ts 和 shell.html 提供全站导航、主题与登录弹窗。src/alerts.ts 根据概览及视频明细计算预警，写入后重新检测。src/api.ts 和 analysis.service.ts 通过 Angular HttpClient 调用已有接口。写入需要 analyst 权限，预览和实际发布要区分，发布会影响两版看到的统计。

## 本地启动

根目录 npm ci 会同时安装两套依赖。使用 Node.js 24.15 或更新的 24.x，或本次验证的 26.14。

在根目录运行 NestJS、SQLite 与 Angular。已安装并构建过时只需最后一行。

~~~powershell
npm ci
npm run build
npm start
~~~

默认打开 [Angular 首页](http://127.0.0.1:3000/report)。根目录构建把 Angular 输出到 apps/web/dist，直接使用原有的 NestJS 静态托管和路由回退。

如需两版对照，保持后端运行，在仓库根目录另开两个终端，分别运行 `npm run dev:web` 和 `npm run dev:vue`。开发页使用代理访问真实接口。

- [Angular 开发页](http://127.0.0.1:4200/report)
- [Vue 备用页](http://127.0.0.1:5173/report)

## 从点击日期读代码

1. src/chart.ts 和 chart.html 使用 input 接收坐标标签、曲线与选中日。move 将位置转成索引，choose 通过 picked 输出日期。
2. src/explore.html 将日期交给 chooseDay。src/explore.ts 更新 filters 信号，同步查询参数，调用 load。每次切换会取消上一组未完成的 HTTP 请求。
3. src/analysis.service.ts 通过依赖注入获取 HttpClient，分别读取趋势、整段明细及指定日明细。forkJoin 等待该组响应，未选日期时复用整段明细。
4. pool 提供全周期对比候选，rows 供明细表使用。computed 推导曲线和排序后的行。选中两条以上时按 videoId 查询、缓存并对齐曲线。
5. 共享类型直接来自 packages/contracts/src。样式与纯 TypeScript 工具取自 apps/web/src，运行 Angular 时无需挂载 Vue 实例。

## 对照检查

需本机装有 Chrome，两个服务均已启动，使用默认演示种子库。测试预期至少 5 条视频、存在正常视频、近 30 天有可选日期。Playwright 是可选测试工具。在 pilots/angular 目录执行以下命令，已有 Playwright 时跳过安装。

~~~powershell
npm install --no-save --package-lock=false playwright@1.62.1
node test/compare.cjs
npm run build
node test/full.cjs
~~~

compare.cjs 检查两版视频计数和比例、选择日、回到全期、异常筛选、四条上限、曲线突出、详情抽屉、导出、主题、小屏横向溢出和无效日期恢复。测试会主动请求一个超出范围的日期以验证 HTTP 400。

full.cjs 需要已经构建的 apps/api/dist/main.js 和 Angular 生产产物。脚本临时启动 34258 端口的内存数据库实例，通过后端静态路由加载 Angular 构建结果，验证跨页跳转、权限、失败重放、对账、规则发布与重算，结束后停止临时实例。它不会向 3000 端口写入数据。
