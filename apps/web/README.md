# Dock Data · Angular 22
在仓库根目录执行 npm ci，首次安装包含本目录独立锁文件。开发用 npm run dev（4200 → 3000），生产构建用 npm run build，静态文件在 apps/web/dist。

- src/main.ts 负责启动、导航和懒加载；报告、分析、链路、治理分别由 report、explore、pipeline、rules 控制。
- src/api.ts 管理身份和业务请求；analysis.service.ts 组合查询。src/utils 存放格式化和预警规则，src/styles 保存主题与 Tailwind 布局。
- 治理页对未登录或 reviewer 禁用输入与操作，服务端另行检查角色。只有 analyst 可以预览、保存、发布和重算。
- 根目录 npm run typecheck 做 Angular 模板与类型检查，npm run test:web 验证工具和样式。先构建，再用 npm run test:angular 运行 Chrome 联调，需 34258 空闲。测试使用内存库。
