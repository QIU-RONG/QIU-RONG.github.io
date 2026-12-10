---
title: "为什么我选择用 Astro 重建个人博客"
description: "在体验过多个静态与全栈框架之后，聊聊为什么零客户端 JS 负担的 Astro 更适合长期维护的个人内容站点。"
pubDate: 2026-12-08
category: "工程实践"
tags: ["Astro", "前端架构", "博客"]
featured: true
---

写个人博客最容易陷入的陷阱，是把大量精力花在折腾复杂的构建配置和前端状态管理上，最后反而忘了写作本身。

当我决定重新整理自己的博客时，给自己定下了三条非常克制的原则：

1. **内容优先**：文章全部以纯 Markdown 存放在本地仓库，不依赖第三方数据库。
2. **极致轻快**：阅读文章本质上是在消费静态文本，不应该让读者下载几百 KB 的运行时脚本。
3. **易于演进**：目录结构清晰，未来想加交互模块时也能平滑扩展。

## Astro 的内容集合体验

Astro 的 Content Collections 让我能够用 Zod 为每一篇文章定义清晰的 Frontmatter 类型约束。只要少写了标题或写错了日期格式，构建阶段就会第一时间提醒：

```ts
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    category: z.string().default('随笔'),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { blog };
```

## 静态优先，按需交互

在这个博客中，几乎所有页面都在构建时直接生成纯 HTML 与 CSS，只在少数真正需要交互的地方保留轻量脚本：

| 功能模块 | 实现方式 | 运行时开销 |
| --- | --- | --- |
| 文章正文与代码高亮 | 构建期 Shiki 预渲染 | 0 KB JS |
| 深浅色主题切换 | CSS Variables + 极简内联脚本 | < 1 KB |
| 站内全文搜索 | 静态 JSON 索引 + 快捷键弹窗 | 按需加载 |
| 评论系统 | Giscus 异步挂载 | 仅文章页加载 |

> 好的个人网站应该像一本装帧考究的纸质书：翻开就能读，安静、克制、不被多余的动效打扰。

## 开始写下第一篇

现在，只要在 `src/content/blog/` 目录下新建一个 `.md` 文件，填好基础信息就能发布。希望这个空间能陪我记录下接下来几年的思考与成长。
