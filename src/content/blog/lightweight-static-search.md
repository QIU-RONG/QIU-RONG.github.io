---
title: "用纯 TypeScript 写一个轻量的站内全文检索"
description: "对于几十到几百篇文章的个人博客，不一定需要重型搜索服务。构建期生成静态 JSON 索引，就能获得毫秒级响应。"
pubDate: 2026-11-10
category: "工程实践"
tags: ["TypeScript", "搜索", "性能优化"]
---

给静态博客加站内搜索时，常见的做法包括接入第三方搜索服务（如 Algolia）或者引入完整的全文索引引擎。但如果你的个人博客规模在几百篇文章以内，一个构建期生成的 JSON 索引往往更直接、也更稳定。

## 设计思路

整个搜索链路只需要两步：

1. 在 Astro 构建阶段，通过静态端点 `src/pages/search-index.json.ts` 提取所有公开文章的标题、摘要、分类、标签与纯文本摘录。
2. 在前端弹窗打开时按需 `fetch('/search-index.json')` 并缓存在内存中，支持多关键词空格分词匹配和方向键选择。

```ts
export function filterPosts<T extends { title: string; tags: string[]; category: string }>(
  items: T[],
  query: string
): T[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return items.slice(0, 6);

  return items.filter((item) => {
    const text = [item.title, item.category, ...item.tags].join(' ').toLowerCase();
    return tokens.every((token) => text.includes(token));
  });
}
```

## 交互细节同样重要

一个顺手的搜索框应该让人几乎不用离开键盘：

- 按 `Ctrl + K`（macOS 为 `⌘ + K`）随时唤起或关闭
- 按 `↑` / `↓` 在结果间移动高亮焦点
- 按 `Enter` 直接跳转至对应文章
- 按 `Esc` 或点击遮罩立刻关闭

你可以现在就在本页面按下快捷键试试这个搜索体验。
