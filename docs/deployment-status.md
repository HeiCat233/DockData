# DockData 部署状态

## 2026-12-30 · 当前运行版本
- 在线入口：http://8.148.238.219:3000/report 。服务器内部健康检查通过，外部直连可用性以演示网络为准。
- 当前版本：dockdata:gov-8593252945；上一版本：dockdata:3331e61。当前发布使用本地构建产物，不等同于本次仅更新文档的 Git 快照。
- 数据库只读核对：reviewer（评审）、analyst（分析员）均存在。服务器密码独立配置，界面自动填充的是本地默认值，不是线上凭据。不要将真实密码或环境文件放入仓库。
- 切换前后核验：11 张业务表内容一致，事件 21,984 条、日聚合 990 条、规则版本 1 条。已保存切换前快照。健康接口、页面与资源校验通过，其他四个容器启动时间未变。
- 回退目标为 3331e61；回退应用时保留原数据卷。下列旧记录仅用于历史对照，不应按旧版本的回滚指令操作。

---
## 2026-12-29 · 历史部署记录

> 记录时间：2026-12-29（北京时间）
> 服务器：阿里云 ECS `i-7xv4h5p7wvjx4i6qlewy`，公网 IP `8.148.238.219`，地域 `cn-hangzhou`
> 访问地址：**http://8.148.238.219:3000/report**

### 1. 当时部署

| 项 | 值 |
|---|---|
| 运行容器 | `dockdata-app` |
| 镜像 | `dockdata:3331e61` |
| Release | `/opt/dockdata/releases/3331e61`（`/opt/dockdata/current` 指向它） |
| 端口 | `3000`（容器 3000 → 宿主 0.0.0.0:3000） |
| 数据卷 | `dockdata_data` → `/app/data`（SQLite） |
| 资源限制 | 内存 384MB / 0.5 CPU / pids 128 |
| 当前内存 | 约 60MB（`docker stats` 记录） |
| 健康检查 | `healthy`；`/api/health` 返回 `status=ok` |
| 现有服务 | `sealdice`、`sealdice-2`、`napcat`、`napcat-2` 启动时间与部署前一致；Nginx 80 仍返回 200 |

## 2. 验证结果

- `GET /api/health`：200，`{"status":"ok","db":"sqlite"}`
- `GET /api/report/overview?range=30d`：200，返回 KPI/规则版本
- `GET /api/reconciliation/summary`：200，`status=pass`，`diff=0`，`accepted=21984`
- 登录：
  - `reviewer` 登录 201，`/api/auth/me` 200，role=`reviewer`
  - `reviewer` 调 `/api/rules/draft`、`/api/rules/1/impact`、`/api/rules/1/publish` 均 **403**
  - `analyst` 登录 201，`/api/auth/me` 200，role=`analyst`，`GET /api/rules` 200
  - 默认 `analyst/analyst123` 登录 **401**（服务器已禁用默认密码）
- 公网入口：
  - 服务器自测 `curl http://8.148.238.219:3000/api/health` → 200
  - 外部代理访问同一 URL → 200
  - 本机直连该 IP 的 HTTP 返回 502/空响应，属于本机出口网络问题；服务器内部与公网自测均正常
- 页面：`/report` 内部返回 200（HTML 1826 字节）

## 3. 已修复问题

部署检查发现 `/api/rules/draft|impact|publish` 未加 `@Roles('analyst')`，reviewer 用合法参数可能写入。已在 `apps/api/src/modules/governance/governance.module.ts` 补上 `@Roles('analyst')`，提交 `3331e61`，重新构建镜像并部署。修复后 reviewer 三个写接口均 403。

### 4. 当时的回滚记录（已过期）

- 上一版 release：`/opt/dockdata/releases/0f7eaa0`，镜像 `dockdata:0f7eaa0`
- 回滚：`cd /opt/dockdata/releases/0f7eaa0 && docker compose -p dockdata -f compose.deploy.yml up -d --no-build`，并把 `/opt/dockdata/current` 指回 `0f7eaa0`
- SQLite 数据卷 `dockdata_data` 不随镜像回滚；备份/恢复按 `docs/deployment-aliyun.md`

## 5. 账号与安全

- 服务器使用 `.env` 里的 `SEED_REVIEWER_PASSWORD` / `SEED_ANALYST_PASSWORD`；**不在仓库公开**。
- 课程提交时把评审账号/密码私发给老师；不要把 `.env` 上传 GitHub。
- 如后续配置域名/HTTPS，按 `docs/deployment-aliyun.md` 设置 `COOKIE_SECURE=true`。

## 6. 注意

- 当前只占用 3000 端口；80 端口仍由现有 Nginx 使用，未改动。
- 没有修改 `sealdice` / `napcat` 容器和 Nginx 配置。
- 本地源码最新提交：`3331e61`（GitHub `main`）。
