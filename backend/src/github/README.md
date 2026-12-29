# backend/src/github

GitHub 数据访问层：从 SQLite `records` 表读取仓库/Issue/PR/提交/用户数据，空集合时回退确定性演示数据，并提供 60 秒 TTL 缓存。

- `index.ts`：`createGithubClient({ db, cacheTtlMs? })`
- `normalize.ts`：记录字段归一化（兼容 camelCase / snake_case）
- `demo-data.ts`：确定性演示数据

本模块不注册 RPC 命令，仅供 `backend/src/commands/*` 调用。
