# 阿里云 ECS 部署方案（当前只留方案，不执行）

> 状态：**未部署**。本文件是操作手册，等用户确认后再执行。不要在未检查前直接对外暴露端口。
> 目标：把 `dock-data-center-web` 以单容器跑在阿里云 ECS 上，老师可通过公网 URL 访问只读报告；`reviewer` 只读、`analyst` 可写。

## 1. 资源建议

- ECS：Ubuntu 22.04/24.04，1C2G 起步，系统盘 ≥40GB（SQLite 数据很小）。
- 公网 IP；安全组：
  - 22：只允许自己的 IP；
  - 80/443：如果使用域名/HTTPS；
  - 临时演示可开放 `3000`（**仅课程演示期**，演示结束关闭/换 HTTPS）。
- Docker：`curl -fsSL https://get.docker.com | sh`，`systemctl enable --now docker`。

## 2. 上传与构建

```bash
# 本地
npm run build
# 上传整个 dock-data-center-web（不要上传 node_modules / data / .env）
scp -r dock-data-center-web root@<ecs-ip>:/opt/
```

在 ECS：

```bash
cd /opt/dock-data-center-web
cp .env.example .env
# 修改：SEED_REVIEWER_PASSWORD / SEED_ANALYST_PASSWORD / COOKIE_SECURE
docker compose up -d --build
docker compose ps
curl http://127.0.0.1:3000/api/health
```

## 3. 访问方式

### 3.1 无域名（快速演示）

- 阿里云安全组临时放行 3000；
- 浏览器打开 `http://<公网IP>:3000/report`；
- 只读直接看；登录用 `reviewer` / `analyst` 账号；
- 演示结束关闭 3000 端口，或切换 HTTPS。

### 3.2 有域名（推荐最终形态）

- 域名解析 A → ECS 公网 IP；
- 中国大陆 ECS 绑定域名通常需要 **ICP 备案**（按阿里云控制台要求）；
- 安装 Caddy 或 Nginx，80/443 → 3000；
- Caddy 示例：

```caddyfile
your.domain.example {
  reverse_proxy 127.0.0.1:3000
}
```

- `.env` 设置 `COOKIE_SECURE=true` 后重启容器；
- 用 HTTPS 访问，手机/电脑分别验证。

## 4. 数据持久化与备份

- `docker-compose.yml` 使用 named volume `dock_data` → `/app/data`；SQLite 文件在 `/app/data/app.sqlite`。
- 备份：

```bash
docker run --rm -v dock-data-center-web_dock_data:/data -v /opt/backups:/backup alpine \
  cp /data/app.sqlite /backup/app-$(date +%F).sqlite
```

- 恢复：停容器 → 替换 `/app/data/app.sqlite` → 启容器。
- 也可以直接备份 volume 目录；确保备份文件权限正确。

## 5. 上线检查清单

- [ ] `curl http://127.0.0.1:3000/api/health` 返回 `{status:"ok"}`
- [ ] 外网电脑打开 `/report`，数据正常
- [ ] 手机关闭 Wi-Fi 用蜂窝网络打开，无横向滚动
- [ ] `reviewer` 登录只读，`analyst` 登录可提交事件/重放/对账（写操作）
- [ ] 重启容器后 SQLite 数据仍在（volume）
- [ ] 安全组只开放必要端口；`.env` 权限 600；不在仓库里
- [ ] `COOKIE_SECURE=true`（HTTPS 时）
- [ ] 记录公网 URL、账号、截图、部署时间到 `docs/submission.md`

## 6. 回滚

- 构建前 `docker tag dock-data-center-web:latest dock-data-center-web:previous`；
- 出问题：`docker compose down` → 用 previous 镜像起 → 恢复 SQLite 备份；
- 保留一份最近可用的 `.env` 与 volume 备份。

## 7. 不要做的事

- 不要把 `application-pro.yml` 之类原项目的生产数据库地址/口令带过来；
- 不要用 root 密码登录 SSH；用密钥；
- 不要在公网长期开放 `3000`；
- 当前阶段**不执行**上述任何操作，只作为方案。
