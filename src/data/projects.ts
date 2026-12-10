export interface Project {
  title: string;
  tagline: string;
  description: string;
  year: string;
  status: '已上线' | '开源' | '进行中';
  featured?: boolean;
  stack: string[];
  demoUrl?: string;
  repoUrl?: string;
}

export const PROJECTS: Project[] = [
  {
    title: 'InkFlow 笔记',
    tagline: '面向开发者的本地优先 Markdown 知识库',
    description: '支持双向链接、即时全文检索与离线同步，主打零延迟的纯净写作体验，所有文件均以纯文本保存。',
    year: '2026',
    status: '已上线',
    featured: true,
    stack: ['TypeScript', 'Astro', 'SQLite', 'Tailwind'],
    demoUrl: 'https://example.com/inkflow',
    repoUrl: 'https://github.com/yourname/inkflow',
  },
  {
    title: 'Minimal UI Kit',
    tagline: '轻量无依赖的现代极简 Web 组件样式集',
    description: '围绕中性色阶、可读性排版与无障碍焦点状态设计的一套 CSS Token 与组件规范，天然支持深浅色模式。',
    year: '2026',
    status: '开源',
    featured: true,
    stack: ['CSS Variables', 'HTML5', 'Storybook'],
    repoUrl: 'https://github.com/yourname/minimal-ui',
  },
  {
    title: 'FocusPulse 番茄钟',
    tagline: '极简浏览器专注计时与每日复盘工具',
    description: '去除冗余统计图表，只保留专注计时、环境白噪音与每日三行回顾，帮助维持稳定的心流节奏。',
    year: '2025',
    status: '已上线',
    featured: false,
    stack: ['Vue 3', 'Web Audio API', 'PWA'],
    demoUrl: 'https://example.com/focuspulse',
    repoUrl: 'https://github.com/yourname/focuspulse',
  },
  {
    title: 'FeedCraft RSS',
    tagline: '个人订阅聚合与阅读摘要生成器',
    description: '自动拉取常看的技术博客与独立站 RSS 源，按主题去重归类，并支持导出每日 Markdown 简报。',
    year: '2026',
    status: '进行中',
    featured: false,
    stack: ['Node.js', 'RSS', 'Cloudflare Workers'],
    repoUrl: 'https://github.com/yourname/feedcraft',
  },
];
