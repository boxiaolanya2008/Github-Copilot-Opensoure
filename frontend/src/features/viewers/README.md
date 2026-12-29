# features/viewers

文件查看/编辑组件：代码查看/编辑器、Markdown 文件编辑器、文件树、目录选择器、文件视图横幅、路径截断，以及工作区真实文件命令适配层。

- 入口：`index.tsx`（导出组件、类型、`workspaceFiles` 助手与 `useWorkspaceFile`）
- 命令适配：`workspaceFiles.ts`（`wsInvoke` 调用 `workspaces.list_files` / `workspaces.read_file` / `workspaces.write_file` / `workspaces.pickDirectory` / `workspaces.open`，含旧命令名回退）
- 文件加载/保存 hook：`useWorkspaceFile.ts`
- 组件：`CodeFileViewer.tsx`、`MarkdownFileEditor.tsx`、`FileTree.tsx`、`DirectoryPicker.tsx`、`FileViewBanner.tsx`、`TruncatedPath.tsx`
- 辅助：`highlight.ts`、`renderMarkdown.ts`、`buttons.tsx`、`icons.tsx`、`viewers.css`

所有组件同时支持 props 可控模式与 `workspaceId` 真实后端模式；未选择工作区时显示真实空态，无演示数据。子系统文档见 `docs/subsystems/17-viewers.md`。
