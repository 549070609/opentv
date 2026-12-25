# OpenTV 本地部署与定制说明（fork: 549070609/opentv）

## 分支说明
- `main`：与上游 `nexu-io/opentv` 同步的原版代码。
- `local-custom`：在 122 上正在运行的定制版本（纯本地模式 + MyLorecrate 模型网关 + 远程 H3 适配）。

## 远程源
- `origin`：你的 GitHub fork（`https://github.com/549070609/opentv`）
- `upstream`：官方原版（`https://github.com/nexu-io/opentv`）

## 当前线上运行实例
- 运行目录：`/config/opentv`（`/custom-cont-init.d/91-opentv.sh` 管理 s6 守护与开机自启）
- 本机服务：`127.0.0.1:41731`；局域网入口：`http://192.168.1.122:41730`（`scripts/lan-proxy.py` 转发）
- 远程 H3 隧道：`127.0.0.1:18188` → `connect.westd.seetacloud.com:40620` 的 ComfyUI `6006`（s6 服务 `opentv-h3-tunnel`）
- 项目数据：`/config/OpenTVProjects`；配置：`/config/.opentv/config.json`

## 如何更新运行实例
在本仓库 `local-custom` 分支改好后提交，然后在 `/config/opentv` 拉取或打补丁：
```sh
cd /config/project/opentv
# 修改代码、npm run typecheck:web、OPENTV_LOCAL_ONLY=1 npm run build 后：
git push
# 将变更同步到运行目录（注意不要在运行目录直接覆盖含密钥的 config.json / .env.local）：
cp 变更文件 /config/opentv/对应路径
sudo /command/s6-svc -r /run/service/opentv
```
