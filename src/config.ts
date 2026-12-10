export const SITE = {
  title: '拾光手记',
  subtitle: '记录技术、设计与日常思考的个人空间',
  description: '一个现代极简风格的个人博客，分享前端工程、设计系统、效率工具与个人随笔。',
  author: '林深',
  role: '独立开发者 & 界面设计师',
  location: '上海',
  email: 'hello@example.com',
  avatarInitials: '林',
  siteUrl: 'https://qiu-rong.github.io',
  lang: 'zh-CN',
  socials: [
    { name: 'GitHub', href: 'https://github.com/QIU-RONG', icon: 'github' },
    { name: 'X / Twitter', href: 'https://x.com/yourname', icon: 'twitter' },
    { name: 'Email', href: 'mailto:hello@example.com', icon: 'mail' },
    { name: 'RSS', href: '/rss.xml', icon: 'rss' },
  ],
  nav: [
    { label: '首页', href: '/' },
    { label: '文章', href: '/blog' },
    { label: '分类', href: '/categories' },
    { label: '作品', href: '/projects' },
    { label: '关于', href: '/about' },
  ],
} as const;

/**
 * Giscus 评论配置
 * 前往 https://giscus.app/zh-CN 获取你的仓库配置并填入下方即可启用评论区。
 */
export const GISCUS = {
  enabled: true,
  repo: 'QIU-RONG/Comment',
  repoId: 'R_kgDOWN3Fcg',
  category: 'Announcements',
  categoryId: 'DIC_kwDOWN3Fcs4DNHSH',
  mapping: 'pathname',
  strict: '0',
  reactionsEnabled: '1',
  emitMetadata: '0',
  inputPosition: 'top',
  lang: 'zh-CN',
} as const;
