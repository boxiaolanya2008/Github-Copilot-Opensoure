# router

路由表与路径/nav 配置。

- `routes.tsx`：`AppRoutes`（`<Routes>`），挂载 SPEC v2 第 3 节全部页面，`*` 落到 `features/navigation/NotFoundPage`。
- `paths.ts`：`PATHS` 路径构造函数与原版路径模式常量。
- `navConfig.ts`：原版侧栏导航项与命令映射。

页面组件由各领域成员在 `frontend/src/pages/` 默认导出，本目录只负责路由装配。子系统文档见 `docs/subsystems/02-routing.md`。
