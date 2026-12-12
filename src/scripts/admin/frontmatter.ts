export interface PostFrontmatter {
  title: string;
  description: string;
  pubDate: string;
  updatedDate?: string;
  category: string;
  tags: string[];
  featured: boolean;
  draft: boolean;
}

export interface ParsedPost {
  frontmatter: PostFrontmatter;
  body: string;
}

function unquote(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  return trimmed;
}

function quoteYaml(val: string): string {
  const escaped = val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
  return `"${escaped}"`;
}

export function todayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseMarkdownPost(raw: string): ParsedPost {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);

  const defaults: PostFrontmatter = {
    title: '未命名文章',
    description: '',
    pubDate: todayString(),
    category: '随笔',
    tags: [],
    featured: false,
    draft: false,
  };

  if (!match) {
    return { frontmatter: defaults, body: normalized.trimStart() };
  }

  const [, yamlBlock, body] = match;
  const fm: PostFrontmatter = { ...defaults, tags: [] };

  const lines = yamlBlock.split('\n');
  let inTagsList = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (inTagsList && trimmed.startsWith('- ')) {
      const item = unquote(trimmed.slice(2));
      if (item) fm.tags.push(item);
      continue;
    }

    inTagsList = false;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;

    const key = trimmed.slice(0, colonIdx).trim();
    const rawVal = trimmed.slice(colonIdx + 1).trim();

    switch (key) {
      case 'title':
        fm.title = unquote(rawVal);
        break;
      case 'description':
        fm.description = unquote(rawVal);
        break;
      case 'pubDate':
        fm.pubDate = unquote(rawVal).slice(0, 10) || todayString();
        break;
      case 'updatedDate':
        fm.updatedDate = unquote(rawVal).slice(0, 10) || undefined;
        break;
      case 'category':
        fm.category = unquote(rawVal) || '随笔';
        break;
      case 'featured':
        fm.featured = rawVal === 'true';
        break;
      case 'draft':
        fm.draft = rawVal === 'true';
        break;
      case 'tags': {
        if (!rawVal) {
          inTagsList = true;
        } else if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
          const inner = rawVal.slice(1, -1).trim();
          fm.tags = inner
            ? inner
                .split(',')
                .map((s) => unquote(s))
                .filter(Boolean)
            : [];
        } else {
          fm.tags = rawVal
            .split(/[,，]/)
            .map((s) => unquote(s))
            .filter(Boolean);
        }
        break;
      }
    }
  }

  return {
    frontmatter: fm,
    body: body.replace(/^\n+/, ''),
  };
}

export function serializeMarkdownPost(fm: PostFrontmatter, body: string): string {
  const tagsYaml = fm.tags.map((t) => quoteYaml(t.trim())).filter((t) => t !== '""').join(', ');
  const lines = [
    '---',
    `title: ${quoteYaml(fm.title.trim() || '未命名文章')}`,
    `description: ${quoteYaml(fm.description.trim())}`,
    `pubDate: ${fm.pubDate || todayString()}`,
  ];

  if (fm.updatedDate) {
    lines.push(`updatedDate: ${fm.updatedDate}`);
  }

  lines.push(`category: ${quoteYaml(fm.category.trim() || '随笔')}`);
  lines.push(`tags: [${tagsYaml}]`);
  lines.push(`featured: ${fm.featured ? 'true' : 'false'}`);
  lines.push(`draft: ${fm.draft ? 'true' : 'false'}`);
  lines.push('---', '');

  const cleanBody = body.replace(/\r\n/g, '\n').trimEnd();
  return `${lines.join('\n')}${cleanBody}\n`;
}

export function sanitizePreviewHtml(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  doc.querySelectorAll('script, iframe, object, embed, style, form').forEach((el) => el.remove());

  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'src') && val.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
      }
    }
  });

  return doc.body.innerHTML;
}

export function slugifyFilename(input: string): string {
  const clean = input
    .trim()
    .toLowerCase()
    .replace(/\.(md|mdx|markdown|txt)$/i, '')
    .replace(/[^a-z0-9\u4e00-\u9fff-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return clean || `post-${Date.now()}`;
}

export function parseImportedArticleFile(
  filename: string,
  rawText: string
): { slug: string; frontmatter: PostFrontmatter; body: string } {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const baseName = filename.replace(/\.(md|mdx|markdown|txt)$/i, '').trim();
  const slug = slugifyFilename(baseName);

  // If file already has YAML frontmatter, parse it directly
  if (/^---\n[\s\S]*?\n---\n?/.test(normalized)) {
    const parsed = parseMarkdownPost(normalized);
    if (!parsed.frontmatter.title || parsed.frontmatter.title === '未命名文章') {
      parsed.frontmatter.title = baseName || '未命名文章';
    }
    return {
      slug,
      frontmatter: parsed.frontmatter,
      body: parsed.body,
    };
  }

  // Otherwise auto-extract first H1 heading as title and first paragraph as description
  let title = baseName || '未命名文章';
  let body = normalized.trimStart();

  const h1Match = body.match(/^#\s+(.+?)\s*(?:\n+|$)/);
  if (h1Match) {
    title = h1Match[1].trim();
    body = body.slice(h1Match[0].length).trimStart();
  }

  const plainExcerpt = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+.*$/gm, '')
    .replace(/[>*_`~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const description = plainExcerpt.slice(0, 110) + (plainExcerpt.length > 110 ? '…' : '');

  return {
    slug,
    frontmatter: {
      title,
      description,
      pubDate: todayString(),
      category: '随笔',
      tags: [],
      featured: false,
      draft: false,
    },
    body,
  };
}
