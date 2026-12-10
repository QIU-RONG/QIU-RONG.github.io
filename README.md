# 拾光手记 — 现代极简 Astro 个人博客

基于 **Astro 5** 构建的现代极简个人博客，专注于清晰的中文/英文排版体验与零冗余性能。

## 核心特性

- **Markdown 文章管理与代码高亮**：使用 Astro Content Collections 管理文章，内置 Shiki 双主题（浅色/深色自动切换）与一键复制代码按钮。
- **分类 / 标签筛选与站内搜索**：文章页支持分类与标签组合筛选并同步 URL 参数；全站支持 `Ctrl/⌘ + K` 快捷键即时搜索。
- **深色 / 浅色模式切换**：自动跟随系统偏好并记住用户选择，内置防闪烁（Anti-FOUC）初始化脚本。
- **阅读体验优化**：文章页配备顶部阅读进度条、桌面端粘性目录（TOC）与上下篇切换。
- **“关于我”与作品集页面**：包含个人简介、技术栈、经历时间线与可按状态筛选的项目卡片。
- **RSS 订阅与 Giscus 评论**：自动生成 `/rss.xml` 与站点地图，内置主题联动的 Giscus 评论组件。

## 常用命令

```bash
# 本地开发预览
npm run dev

# 生产构建
npm run build

# 预览生产构建产物
npm run preview
```

## 快速自定义

1. **修改站点信息与作者简介**：编辑 `src/config.ts`。
2. **新增文章**：在 `src/content/blog/` 目录下创建新的 `.md` 文件。
3. **编辑作品集**：修改 `src/data/projects.ts`。
4. **开启 Giscus 评论**：前往 [giscus.app/zh-CN](https://giscus.app/zh-CN) 获取配置参数，填入 `src/config.ts` 中的 `GISCUS` 并将 `enabled` 设为 `true`。
5. **配置正式域名**：部署前将 `astro.config.mjs` 与 `src/config.ts` 中的 `https://example.com` 改为你的实际域名。
