# features/media

媒体预览组件：图片/音频/视频文件预览、视频卸载清理封装、全屏图片灯箱、缩略图、媒体网格、代理图片 URL 规范化与媒体预览背景。

- 入口：`index.ts`
- `MediaFilePreview.tsx`：`file-content-image` / `file-content-audio` / `file-content-video` 与右上角 `Copy image`。
- `Video.tsx`：原版卸载清理（`pause` + `removeAttribute('src')` + `load`）与 `src` 同步。
- `VideoPlayer.tsx`：`video-preview-background`、`Couldn't play this video.`、`Open in default app`。
- `ImagePreview.tsx`：Portal 灯箱（`!bg-image-preview-backdrop`、`imagePreviewButtonsClassName`、缩放/切换/复制/下载/`Close preview`）。
- `Thumbnail.tsx`：图片/视频缩略图，`checkerboard rounded-small`。
- `MediaGrid.tsx`：媒体网格与灯箱联动。
- `useProxiedImageSrc.ts`：`private-user-images.githubusercontent.com` → `github.com/user-attachments/assets/<uuid>`。
- `mediaBackground.ts`、`imagePreviewButtonsClassName.ts`：原版背景类名映射与按钮样式字符串。
- `icons.tsx`：本地 SVG 图标。

样式全部复用 `frontend/src/styles/original/` 的原版 CSS 类与变量，不新增 CSS。子系统文档见 `docs/subsystems/25-browser-media.md`。
