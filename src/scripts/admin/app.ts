import { marked } from 'marked';
import { GitHubClient, type DeployRunInfo } from './github';
import {
  parseMarkdownPost,
  parseImportedArticleFile,
  serializeMarkdownPost,
  sanitizePreviewHtml,
  slugifyFilename,
  todayString,
  type PostFrontmatter,
} from './frontmatter';

marked.setOptions({
  gfm: true,
  breaks: true,
});

interface AdminPostItem {
  id: string; // filename without .md
  path: string;
  sha: string;
  isNew: boolean;
  frontmatter: PostFrontmatter;
  body: string;
}

interface ProjectItem {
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

interface SiteJson {
  site: {
    title: string;
    subtitle: string;
    description: string;
    author: string;
    role: string;
    location: string;
    email: string;
    avatarInitials: string;
    siteUrl: string;
    lang: string;
    socials: Array<{ name: string; href: string; icon: string }>;
    nav: Array<{ label: string; href: string }>;
  };
  giscus: {
    enabled: boolean;
    repo: string;
    repoId: string;
    category: string;
    categoryId: string;
    mapping: string;
    strict: string;
    reactionsEnabled: string;
    emitMetadata: string;
    inputPosition: string;
    lang: string;
  };
  feedback?: {
    githubRepo: string;
    web3formsKey: string;
    formspreeEndpoint: string;
  };
}

const STORAGE_KEY = 'shiguang_admin_auth_v1';

interface StoredAuth {
  token: string;
  owner: string;
  repo: string;
  branch: string;
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function countWords(text: string): number {
  const cjk = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const latin = (text.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}

export function initAdminApp() {
  const authView = document.getElementById('admin-auth-view') as HTMLElement | null;
  const studioView = document.getElementById('admin-studio-view') as HTMLElement | null;
  if (!authView || !studioView) return;

  // Auth elements
  const authForm = document.getElementById('auth-form') as HTMLFormElement;
  const tokenInput = document.getElementById('auth-token') as HTMLInputElement;
  const ownerInput = document.getElementById('auth-owner') as HTMLInputElement;
  const repoInput = document.getElementById('auth-repo') as HTMLInputElement;
  const branchInput = document.getElementById('auth-branch') as HTMLInputElement;
  const rememberInput = document.getElementById('auth-remember') as HTMLInputElement;
  const authSubmitBtn = document.getElementById('auth-submit-btn') as HTMLButtonElement;
  const authErrorEl = document.getElementById('auth-error') as HTMLElement;

  // Studio bar elements
  const navTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-admin-tab]'));
  const tabPanels = Array.from(document.querySelectorAll<HTMLElement>('[data-tab-panel]'));
  const deployBadge = document.getElementById('deploy-status-badge') as HTMLAnchorElement;
  const deployText = document.getElementById('deploy-status-text') as HTMLElement;
  const refreshDeployBtn = document.getElementById('refresh-deploy-btn') as HTMLButtonElement;
  const userLabelEl = document.getElementById('admin-user-label') as HTMLElement;
  const logoutBtn = document.getElementById('admin-logout-btn') as HTMLButtonElement;
  const toastContainer = document.getElementById('admin-toasts') as HTMLElement;

  // Posts elements
  const postsSidebarEl = document.getElementById('posts-sidebar') as HTMLElement;
  const postSearchInput = document.getElementById('post-search-input') as HTMLInputElement;
  const postFilterBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-post-filter]'));
  const importPostBtn = document.getElementById('import-post-btn') as HTMLButtonElement;
  const importPostInput = document.getElementById('import-post-input') as HTMLInputElement;
  const newPostBtn = document.getElementById('new-post-btn') as HTMLButtonElement;
  const postsListEl = document.getElementById('admin-posts-list') as HTMLElement;
  const postCountEl = document.getElementById('admin-posts-count') as HTMLElement;

  const editorEmptyEl = document.getElementById('editor-empty') as HTMLElement;
  const editorWorkspaceEl = document.getElementById('editor-workspace') as HTMLElement;
  const fmTitle = document.getElementById('fm-title') as HTMLInputElement;
  const fmSlug = document.getElementById('fm-slug') as HTMLInputElement;
  const fmDate = document.getElementById('fm-date') as HTMLInputElement;
  const fmCategory = document.getElementById('fm-category') as HTMLInputElement;
  const fmTags = document.getElementById('fm-tags') as HTMLInputElement;
  const fmDesc = document.getElementById('fm-desc') as HTMLInputElement;
  const fmFeatured = document.getElementById('fm-featured') as HTMLInputElement;
  const fmDraft = document.getElementById('fm-draft') as HTMLInputElement;
  const mdTextarea = document.getElementById('md-editor-textarea') as HTMLTextAreaElement;
  const mdPreview = document.getElementById('md-preview-pane') as HTMLElement;
  const editorSplit = document.getElementById('editor-split') as HTMLElement;
  const wordCountEl = document.getElementById('editor-word-count') as HTMLElement;
  const viewModeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-editor-mode]'));
  const toolbarBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-md-action]'));
  const imageUploadInput = document.getElementById('image-upload-input') as HTMLInputElement;
  const saveDraftBtn = document.getElementById('save-draft-btn') as HTMLButtonElement;
  const publishPostBtn = document.getElementById('publish-post-btn') as HTMLButtonElement;
  const deletePostBtn = document.getElementById('delete-post-btn') as HTMLButtonElement;

  // Projects elements
  const projectsListEl = document.getElementById('admin-projects-list') as HTMLElement;
  const addProjectBtn = document.getElementById('add-project-btn') as HTMLButtonElement;
  const saveProjectsBtn = document.getElementById('save-projects-btn') as HTMLButtonElement;

  // Site settings elements
  const siteForm = document.getElementById('site-settings-form') as HTMLFormElement;
  const socialsListEl = document.getElementById('admin-socials-list') as HTMLElement;
  const addSocialBtn = document.getElementById('add-social-btn') as HTMLButtonElement;
  const saveSiteBtn = document.getElementById('save-site-btn') as HTMLButtonElement;

  // State
  let client: GitHubClient | null = null;
  let posts: AdminPostItem[] = [];
  let activePost: AdminPostItem | null = null;
  let postFilter: 'all' | 'published' | 'draft' = 'all';
  let postSearch = '';

  let projects: ProjectItem[] = [];
  let projectsSha = '';

  let siteJson: SiteJson | null = null;
  let siteSha = '';

  let deployPollTimer: number | null = null;
  const localImagePreviewMap = new Map<string, string>();

  function showToast(message: string, type: 'info' | 'success' | 'error' = 'info') {
    const toast = document.createElement('div');
    toast.className = `admin-toast toast-${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  function loadStoredAuth(): StoredAuth | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as StoredAuth;
    } catch {
      return null;
    }
  }

  function saveStoredAuth(auth: StoredAuth, persist: boolean) {
    const raw = JSON.stringify(auth);
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (persist) localStorage.setItem(STORAGE_KEY, raw);
    else sessionStorage.setItem(STORAGE_KEY, raw);
  }

  function clearStoredAuth() {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  // ---------------- Deploy Status ----------------
  function renderDeployStatus(run: DeployRunInfo | null) {
    if (!run) {
      deployBadge.dataset.state = 'idle';
      deployText.textContent = '部署状态未知';
      deployBadge.removeAttribute('href');
      return;
    }

    deployBadge.href = run.htmlUrl;
    if (run.status === 'completed') {
      if (run.conclusion === 'success') {
        deployBadge.dataset.state = 'success';
        deployText.textContent = '线上已同步';
      } else {
        deployBadge.dataset.state = 'error';
        deployText.textContent = `部署失败 (${run.conclusion || 'error'})`;
      }
      if (deployPollTimer) {
        clearInterval(deployPollTimer);
        deployPollTimer = null;
      }
    } else {
      deployBadge.dataset.state = 'building';
      deployText.textContent = run.status === 'queued' ? '排队构建中...' : 'GitHub Pages 构建中...';
    }
  }

  async function refreshDeployStatus() {
    if (!client) return;
    const run = await client.getLatestDeployRun();
    renderDeployStatus(run);
  }

  function startDeployPolling() {
    if (deployPollTimer) clearInterval(deployPollTimer);
    deployBadge.dataset.state = 'building';
    deployText.textContent = '已触发部署，构建中...';
    let ticks = 0;
    deployPollTimer = window.setInterval(async () => {
      ticks += 1;
      await refreshDeployStatus();
      if (ticks > 36 && deployPollTimer) {
        clearInterval(deployPollTimer);
        deployPollTimer = null;
      }
    }, 5000);
    setTimeout(() => refreshDeployStatus(), 2500);
  }

  // ---------------- Posts Management ----------------
  async function loadPosts() {
    if (!client) return;
    postsListEl.innerHTML = '<div class="list-loading">正在从 GitHub 同步文章...</div>';
    try {
      const files = await client.listDirectory('src/content/blog');
      const mdFiles = files.filter((f) => f.type === 'file' && /\.(md|mdx)$/i.test(f.name));
      const fetched = await Promise.all(
        mdFiles.map(async (f) => {
          const file = await client!.getTextFile(f.path);
          const parsed = parseMarkdownPost(file.content);
          return {
            id: f.name.replace(/\.(md|mdx)$/i, ''),
            path: file.path,
            sha: file.sha,
            isNew: false,
            frontmatter: parsed.frontmatter,
            body: parsed.body,
          } satisfies AdminPostItem;
        })
      );

      posts = fetched.sort((a, b) =>
        (b.frontmatter.pubDate || '').localeCompare(a.frontmatter.pubDate || '')
      );
      renderPostsList();

      if (posts.length > 0 && !activePost) {
        selectPost(posts[0]);
      }
    } catch (err) {
      postsListEl.innerHTML = `<div class="list-loading">加载失败：${escapeHtml((err as Error).message)}</div>`;
      showToast(`加载文章失败：${(err as Error).message}`, 'error');
    }
  }

  function renderPostsList() {
    const q = postSearch.trim().toLowerCase();
    const filtered = posts.filter((p) => {
      if (postFilter === 'published' && p.frontmatter.draft) return false;
      if (postFilter === 'draft' && !p.frontmatter.draft) return false;
      if (!q) return true;
      const hay = [
        p.frontmatter.title,
        p.frontmatter.category,
        p.id,
        ...p.frontmatter.tags,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    postCountEl.textContent = `${filtered.length} / ${posts.length}`;

    if (filtered.length === 0) {
      postsListEl.innerHTML = '<div class="list-loading">暂无匹配文章</div>';
      return;
    }

    postsListEl.innerHTML = filtered
      .map((p) => {
        const isActive = activePost?.path === p.path && activePost?.id === p.id;
        return `
          <button type="button" class="admin-post-item ${isActive ? 'active' : ''}" data-select-id="${escapeHtml(p.id)}">
            <div class="api-top">
              <span class="api-cat">${escapeHtml(p.frontmatter.category || '随笔')}</span>
              <span class="api-date">${escapeHtml(p.frontmatter.pubDate)}</span>
            </div>
            <div class="api-title">${escapeHtml(p.frontmatter.title || '未命名文章')}</div>
            <div class="api-badges">
              ${p.frontmatter.draft ? '<span class="mini-badge draft">草稿</span>' : '<span class="mini-badge pub">已发布</span>'}
              ${p.frontmatter.featured ? '<span class="mini-badge feat">精选</span>' : ''}
              ${p.isNew ? '<span class="mini-badge new">未保存</span>' : ''}
            </div>
          </button>
        `;
      })
      .join('');

    postsListEl.querySelectorAll<HTMLButtonElement>('[data-select-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = posts.find((p) => p.id === btn.dataset.selectId);
        if (target) selectPost(target);
      });
    });
  }

  function updateLivePreview() {
    const rawMd = mdTextarea.value;
    wordCountEl.textContent = `约 ${countWords(rawMd)} 字`;

    let mdForPreview = rawMd;
    localImagePreviewMap.forEach((blobUrl, sitePath) => {
      mdForPreview = mdForPreview.split(sitePath).join(blobUrl);
    });

    const rendered = marked.parse(mdForPreview, { async: false }) as string;
    const titleHtml = fmTitle.value.trim()
      ? `<h1 class="preview-doc-title">${escapeHtml(fmTitle.value.trim())}</h1>`
      : '';
    mdPreview.innerHTML = `${titleHtml}${sanitizePreviewHtml(rendered)}`;
  }

  function selectPost(post: AdminPostItem) {
    activePost = post;
    editorEmptyEl.hidden = true;
    editorWorkspaceEl.hidden = false;

    fmTitle.value = post.frontmatter.title;
    fmSlug.value = post.id;
    fmSlug.disabled = !post.isNew;
    delete fmSlug.dataset.manual;
    fmDate.value = post.frontmatter.pubDate || todayString();
    fmCategory.value = post.frontmatter.category || '随笔';
    fmTags.value = post.frontmatter.tags.join(', ');
    fmDesc.value = post.frontmatter.description || '';
    fmFeatured.checked = Boolean(post.frontmatter.featured);
    fmDraft.checked = Boolean(post.frontmatter.draft);
    mdTextarea.value = post.body;
    deletePostBtn.hidden = post.isNew;

    updateLivePreview();
    renderPostsList();
  }

  function createNewPost() {
    const draftId = `new-post-${Date.now().toString().slice(-5)}`;
    const newItem: AdminPostItem = {
      id: draftId,
      path: `src/content/blog/${draftId}.md`,
      sha: '',
      isNew: true,
      frontmatter: {
        title: '',
        description: '',
        pubDate: todayString(),
        category: '随笔',
        tags: [],
        featured: false,
        draft: false,
      },
      body: '## 开始写作\n\n在这里记录你的思考与实践。\n',
    };
    posts = [newItem, ...posts];
    selectPost(newItem);
    fmTitle.focus();
  }

  function syncFormToActivePost() {
    if (!activePost) return;
    activePost.frontmatter.title = fmTitle.value.trim();
    activePost.frontmatter.description = fmDesc.value.trim();
    activePost.frontmatter.pubDate = fmDate.value || todayString();
    activePost.frontmatter.category = fmCategory.value.trim() || '随笔';
    activePost.frontmatter.tags = fmTags.value
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean);
    activePost.frontmatter.featured = fmFeatured.checked;
    activePost.frontmatter.draft = fmDraft.checked;
    activePost.body = mdTextarea.value;

    if (activePost.isNew) {
      const slug = slugifyFilename(fmSlug.value || fmTitle.value);
      activePost.id = slug;
      activePost.path = `src/content/blog/${slug}.md`;
    }
  }

  async function saveActivePost(asDraft: boolean) {
    if (!client || !activePost) return;
    fmDraft.checked = asDraft;
    syncFormToActivePost();

    if (!activePost.frontmatter.title) {
      showToast('请先填写文章标题', 'error');
      fmTitle.focus();
      return;
    }

    const slug = activePost.isNew ? slugifyFilename(fmSlug.value || activePost.frontmatter.title) : activePost.id;
    activePost.id = slug;
    activePost.path = `src/content/blog/${slug}.md`;
    fmSlug.value = slug;

    const markdown = serializeMarkdownPost(activePost.frontmatter, activePost.body);
    const commitMsg = activePost.isNew
      ? `post: create ${activePost.frontmatter.title}`
      : `post: update ${activePost.frontmatter.title}`;

    saveDraftBtn.disabled = true;
    publishPostBtn.disabled = true;

    try {
      const res = await client.saveTextFile(
        activePost.path,
        markdown,
        commitMsg,
        activePost.isNew ? undefined : activePost.sha
      );
      activePost.sha = res.sha;
      activePost.isNew = false;
      fmSlug.disabled = true;
      deletePostBtn.hidden = false;

      showToast(asDraft ? '已保存为草稿并提交到 GitHub' : '文章已发布！约 30 秒后线上生效', 'success');
      renderPostsList();
      startDeployPolling();
    } catch (err) {
      showToast(`保存失败：${(err as Error).message}`, 'error');
    } finally {
      saveDraftBtn.disabled = false;
      publishPostBtn.disabled = false;
    }
  }

  async function deleteActivePost() {
    if (!client || !activePost || activePost.isNew) return;
    const confirmed = window.confirm(`确定要永久删除文章「${activePost.frontmatter.title}」吗？此操作会提交一次 Git 删除记录。`);
    if (!confirmed) return;

    deletePostBtn.disabled = true;
    try {
      await client.deleteFile(
        activePost.path,
        activePost.sha,
        `post: delete ${activePost.frontmatter.title}`
      );
      posts = posts.filter((p) => p.path !== activePost!.path);
      activePost = null;
      editorWorkspaceEl.hidden = true;
      editorEmptyEl.hidden = false;
      renderPostsList();
      showToast('文章已删除，正在同步线上页面', 'success');
      startDeployPolling();
    } catch (err) {
      showToast(`删除失败：${(err as Error).message}`, 'error');
    } finally {
      deletePostBtn.disabled = false;
    }
  }

  // ---------------- Markdown Helpers & Image Upload ----------------
  function insertAtCursor(before: string, after = '', placeholder = '') {
    const start = mdTextarea.selectionStart;
    const end = mdTextarea.selectionEnd;
    const selected = mdTextarea.value.slice(start, end) || placeholder;
    const nextText =
      mdTextarea.value.slice(0, start) + before + selected + after + mdTextarea.value.slice(end);
    mdTextarea.value = nextText;
    mdTextarea.focus();
    const cursorStart = start + before.length;
    mdTextarea.setSelectionRange(cursorStart, cursorStart + selected.length);
    updateLivePreview();
  }

  async function handleImageFileUpload(file: File) {
    if (!client) return;
    if (!file.type.startsWith('image/')) {
      showToast('请选择图片文件（PNG / JPG / WebP / GIF / SVG）', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('单张图片请控制在 5MB 以内', 'error');
      return;
    }

    showToast(`正在上传图片 ${file.name}...`, 'info');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('读取图片失败'));
        reader.readAsDataURL(file);
      });

      const base64 = dataUrl.split(',')[1];
      const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
      const baseName = file.name
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '') || 'img';
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const filename = `${stamp}-${baseName}-${Date.now().toString().slice(-4)}.${ext}`;
      const repoPath = `public/images/${filename}`;
      const publicUrl = `/images/${filename}`;

      await client.uploadBinaryFile(repoPath, base64, `assets: upload ${filename}`);
      localImagePreviewMap.set(publicUrl, dataUrl);
      insertAtCursor(`![${baseName}](${publicUrl})`, '\n');
      showToast('图片上传成功并已插入正文', 'success');
    } catch (err) {
      showToast(`图片上传失败：${(err as Error).message}`, 'error');
    }
  }

  // ---------------- Projects Management ----------------
  async function loadProjects() {
    if (!client) return;
    projectsListEl.innerHTML = '<div class="list-loading">正在加载作品集配置...</div>';
    try {
      const file = await client.getTextFile('src/data/projects.json');
      projectsSha = file.sha;
      projects = JSON.parse(file.content) as ProjectItem[];
      renderProjectsEditor();
    } catch (err) {
      projectsListEl.innerHTML = `<div class="list-loading">加载作品集失败：${escapeHtml((err as Error).message)}</div>`;
    }
  }

  function renderProjectsEditor() {
    if (!projects.length) {
      projectsListEl.innerHTML = '<div class="list-loading">暂无作品，点击右上角「新增作品」添加。</div>';
      return;
    }

    projectsListEl.innerHTML = projects
      .map(
        (p, idx) => `
      <div class="card project-edit-card" data-proj-idx="${idx}">
        <div class="pec-header">
          <span class="pec-num">项目 #${String(idx + 1).padStart(2, '0')}</span>
          <div class="pec-actions">
            <button type="button" class="mini-btn" data-proj-move="-1" ${idx === 0 ? 'disabled' : ''}>↑ 上移</button>
            <button type="button" class="mini-btn" data-proj-move="1" ${idx === projects.length - 1 ? 'disabled' : ''}>↓ 下移</button>
            <button type="button" class="mini-btn danger" data-proj-del>删除</button>
          </div>
        </div>
        <div class="form-grid-2">
          <label class="field">
            <span>项目名称</span>
            <input type="text" data-pf="title" value="${escapeHtml(p.title)}" />
          </label>
          <label class="field">
            <span>一句话简介</span>
            <input type="text" data-pf="tagline" value="${escapeHtml(p.tagline)}" />
          </label>
          <label class="field">
            <span>年份</span>
            <input type="text" data-pf="year" value="${escapeHtml(p.year)}" />
          </label>
          <label class="field">
            <span>状态</span>
            <select data-pf="status">
              <option value="已上线" ${p.status === '已上线' ? 'selected' : ''}>已上线</option>
              <option value="开源" ${p.status === '开源' ? 'selected' : ''}>开源</option>
              <option value="进行中" ${p.status === '进行中' ? 'selected' : ''}>进行中</option>
            </select>
          </label>
          <label class="field">
            <span>技术栈（英文逗号分隔）</span>
            <input type="text" data-pf="stack" value="${escapeHtml(p.stack.join(', '))}" />
          </label>
          <label class="field checkbox-inline">
            <input type="checkbox" data-pf="featured" ${p.featured ? 'checked' : ''} />
            <span>在首页「精选作品」展示</span>
          </label>
          <label class="field">
            <span>在线预览链接（可选）</span>
            <input type="url" data-pf="demoUrl" value="${escapeHtml(p.demoUrl || '')}" placeholder="https://..." />
          </label>
          <label class="field">
            <span>源码仓库链接（可选）</span>
            <input type="url" data-pf="repoUrl" value="${escapeHtml(p.repoUrl || '')}" placeholder="https://github.com/..." />
          </label>
        </div>
        <label class="field" style="margin-top:0.75rem;">
          <span>详细描述</span>
          <textarea rows="2" data-pf="description">${escapeHtml(p.description)}</textarea>
        </label>
      </div>
    `
      )
      .join('');

    projectsListEl.querySelectorAll<HTMLElement>('.project-edit-card').forEach((card) => {
      const idx = Number(card.dataset.projIdx);
      card.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-pf]').forEach((el) => {
        el.addEventListener('input', () => {
          const field = el.dataset.pf!;
          const target = projects[idx];
          if (!target) return;
          if (field === 'featured') {
            target.featured = (el as HTMLInputElement).checked;
          } else if (field === 'stack') {
            target.stack = el.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
          } else if (field === 'status') {
            target.status = el.value as ProjectItem['status'];
          } else if (field === 'demoUrl' || field === 'repoUrl') {
            const v = el.value.trim();
            if (v) target[field] = v;
            else delete target[field];
          } else {
            (target as Record<string, unknown>)[field] = el.value;
          }
        });
      });

      card.querySelectorAll<HTMLButtonElement>('[data-proj-move]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dir = Number(btn.dataset.projMove);
          const next = idx + dir;
          if (next < 0 || next >= projects.length) return;
          [projects[idx], projects[next]] = [projects[next], projects[idx]];
          renderProjectsEditor();
        });
      });

      card.querySelector<HTMLButtonElement>('[data-proj-del]')?.addEventListener('click', () => {
        projects.splice(idx, 1);
        renderProjectsEditor();
      });
    });
  }

  async function saveProjects() {
    if (!client) return;
    saveProjectsBtn.disabled = true;
    try {
      const content = `${JSON.stringify(projects, null, 2)}\n`;
      const res = await client.saveTextFile(
        'src/data/projects.json',
        content,
        'chore: update projects showcase via admin',
        projectsSha
      );
      projectsSha = res.sha;
      showToast('作品集已保存并提交，约 30 秒后线上生效', 'success');
      startDeployPolling();
    } catch (err) {
      showToast(`保存作品集失败：${(err as Error).message}`, 'error');
    } finally {
      saveProjectsBtn.disabled = false;
    }
  }

  // ---------------- Site Settings Management ----------------
  async function loadSiteSettings() {
    if (!client) return;
    try {
      const file = await client.getTextFile('src/data/site.json');
      siteSha = file.sha;
      siteJson = JSON.parse(file.content) as SiteJson;
      fillSiteSettingsForm();
    } catch (err) {
      showToast(`加载站点设置失败：${(err as Error).message}`, 'error');
    }
  }

  function renderSocialsEditor() {
    if (!siteJson) return;
    socialsListEl.innerHTML = siteJson.site.socials
      .map(
        (s, idx) => `
      <div class="social-row" data-social-idx="${idx}">
        <input type="text" data-sf="name" value="${escapeHtml(s.name)}" placeholder="名称 (如 GitHub)" />
        <input type="text" data-sf="href" value="${escapeHtml(s.href)}" placeholder="链接 (https://... 或 mailto:...)" />
        <button type="button" class="mini-btn danger" data-social-del>删除</button>
      </div>
    `
      )
      .join('');

    socialsListEl.querySelectorAll<HTMLElement>('.social-row').forEach((row) => {
      const idx = Number(row.dataset.socialIdx);
      row.querySelectorAll<HTMLInputElement>('[data-sf]').forEach((input) => {
        input.addEventListener('input', () => {
          if (!siteJson) return;
          const field = input.dataset.sf as 'name' | 'href';
          siteJson.site.socials[idx][field] = input.value;
        });
      });
      row.querySelector<HTMLButtonElement>('[data-social-del]')?.addEventListener('click', () => {
        if (!siteJson) return;
        siteJson.site.socials.splice(idx, 1);
        renderSocialsEditor();
      });
    });
  }

  function fillSiteSettingsForm() {
    if (!siteJson) return;
    const setVal = (id: string, val: string) => {
      const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
      if (el) el.value = val;
    };
    const setChecked = (id: string, val: boolean) => {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el) el.checked = val;
    };

    setVal('set-title', siteJson.site.title);
    setVal('set-subtitle', siteJson.site.subtitle);
    setVal('set-description', siteJson.site.description);
    setVal('set-author', siteJson.site.author);
    setVal('set-role', siteJson.site.role);
    setVal('set-location', siteJson.site.location);
    setVal('set-email', siteJson.site.email);
    setVal('set-siteUrl', siteJson.site.siteUrl);

    setChecked('set-giscus-enabled', siteJson.giscus.enabled);
    setVal('set-giscus-repo', siteJson.giscus.repo);
    setVal('set-giscus-repoId', siteJson.giscus.repoId);
    setVal('set-giscus-category', siteJson.giscus.category);
    setVal('set-giscus-categoryId', siteJson.giscus.categoryId);

    const fb = siteJson.feedback || { githubRepo: 'QIU-RONG/Comment', web3formsKey: '', formspreeEndpoint: '' };
    setVal('set-fb-repo', fb.githubRepo || 'QIU-RONG/Comment');
    setVal('set-fb-web3forms', fb.web3formsKey || '');
    setVal('set-fb-formspree', fb.formspreeEndpoint || '');

    renderSocialsEditor();
  }

  async function saveSiteSettings() {
    if (!client || !siteJson) return;
    const getVal = (id: string) =>
      ((document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null)?.value || '').trim();
    const getChecked = (id: string) =>
      Boolean((document.getElementById(id) as HTMLInputElement | null)?.checked);

    siteJson.site.title = getVal('set-title') || siteJson.site.title;
    siteJson.site.subtitle = getVal('set-subtitle');
    siteJson.site.description = getVal('set-description');
    siteJson.site.author = getVal('set-author') || siteJson.site.author;
    siteJson.site.avatarInitials = siteJson.site.author.slice(0, 1) || '拾';
    siteJson.site.role = getVal('set-role');
    siteJson.site.location = getVal('set-location');
    siteJson.site.email = getVal('set-email');
    siteJson.site.siteUrl = getVal('set-siteUrl') || siteJson.site.siteUrl;

    siteJson.giscus.enabled = getChecked('set-giscus-enabled');
    siteJson.giscus.repo = getVal('set-giscus-repo');
    siteJson.giscus.repoId = getVal('set-giscus-repoId');
    siteJson.giscus.category = getVal('set-giscus-category');
    siteJson.giscus.categoryId = getVal('set-giscus-categoryId');

    siteJson.feedback = {
      githubRepo: getVal('set-fb-repo') || 'QIU-RONG/Comment',
      web3formsKey: getVal('set-fb-web3forms'),
      formspreeEndpoint: getVal('set-fb-formspree'),
    };

    saveSiteBtn.disabled = true;
    try {
      const content = `${JSON.stringify(siteJson, null, 2)}\n`;
      const res = await client.saveTextFile(
        'src/data/site.json',
        content,
        'chore: update site settings via admin',
        siteSha
      );
      siteSha = res.sha;
      showToast('站点设置已保存并提交，约 30 秒后线上生效', 'success');
      startDeployPolling();
    } catch (err) {
      showToast(`保存设置失败：${(err as Error).message}`, 'error');
    } finally {
      saveSiteBtn.disabled = false;
    }
  }

  // ---------------- Boot Studio ----------------
  async function connectAndEnter(auth: StoredAuth, persist: boolean) {
    const gh = new GitHubClient(auth);
    const info = await gh.verify();
    auth.branch = auth.branch || info.defaultBranch;
    client = new GitHubClient(auth);
    saveStoredAuth(auth, persist);

    userLabelEl.textContent = `@${info.login}`;
    authView.hidden = true;
    studioView.hidden = false;

    await Promise.all([loadPosts(), loadProjects(), loadSiteSettings(), refreshDeployStatus()]);
  }

  // ---------------- Event Bindings ----------------
  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authErrorEl.hidden = true;
    const token = tokenInput.value.trim();
    const owner = ownerInput.value.trim() || 'QIU-RONG';
    const repo = repoInput.value.trim() || 'QIU-RONG.github.io';
    const branch = branchInput.value.trim() || 'main';

    if (!token) {
      authErrorEl.textContent = '请输入 GitHub Personal Access Token';
      authErrorEl.hidden = false;
      return;
    }

    authSubmitBtn.disabled = true;
    authSubmitBtn.textContent = '正在验证权限...';
    try {
      await connectAndEnter({ token, owner, repo, branch }, rememberInput.checked);
      showToast('登录成功，欢迎回到写作台', 'success');
    } catch (err) {
      authErrorEl.textContent = `连接失败：${(err as Error).message}`;
      authErrorEl.hidden = false;
    } finally {
      authSubmitBtn.disabled = false;
      authSubmitBtn.textContent = '连接仓库并进入写作台';
    }
  });

  logoutBtn.addEventListener('click', () => {
    clearStoredAuth();
    client = null;
    posts = [];
    activePost = null;
    if (deployPollTimer) clearInterval(deployPollTimer);
    studioView.hidden = true;
    authView.hidden = false;
    tokenInput.value = '';
    showToast('已退出登录并清除本地 Token', 'info');
  });

  refreshDeployBtn.addEventListener('click', () => {
    refreshDeployStatus();
    showToast('已刷新部署状态', 'info');
  });

  navTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.adminTab;
      navTabs.forEach((t) => t.classList.toggle('active', t === tab));
      tabPanels.forEach((p) => {
        p.hidden = p.dataset.tabPanel !== target;
      });
    });
  });

  postSearchInput.addEventListener('input', () => {
    postSearch = postSearchInput.value;
    renderPostsList();
  });

  postFilterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      postFilter = (btn.dataset.postFilter as 'all' | 'published' | 'draft') || 'all';
      postFilterBtns.forEach((b) => b.classList.toggle('active', b === btn));
      renderPostsList();
    });
  });

  function ensureUniqueSlug(baseSlug: string): string {
    const existing = new Set(posts.map((p) => p.id));
    if (!existing.has(baseSlug)) return baseSlug;
    let suffix = 2;
    while (existing.has(`${baseSlug}-${suffix}`)) suffix += 1;
    return `${baseSlug}-${suffix}`;
  }

  async function handleImportPostFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter((f) =>
      /\.(md|mdx|markdown|txt)$/i.test(f.name) || f.type.startsWith('text/')
    );

    if (files.length === 0) {
      showToast('请选择 .md、.mdx、.markdown 或 .txt 文章文件', 'error');
      return;
    }

    // Single file: load straight into the split editor for preview & one-click publish
    if (files.length === 1) {
      try {
        const file = files[0];
        const text = await file.text();
        const parsed = parseImportedArticleFile(file.name, text);
        const slug = ensureUniqueSlug(parsed.slug);

        const importedItem: AdminPostItem = {
          id: slug,
          path: `src/content/blog/${slug}.md`,
          sha: '',
          isNew: true,
          frontmatter: parsed.frontmatter,
          body: parsed.body,
        };

        posts = [importedItem, ...posts];
        selectPost(importedItem);
        fmSlug.dataset.manual = '1';
        showToast(`已导入「${parsed.frontmatter.title}」，确认无误后点击右上角「保存并发布」`, 'success');
      } catch (err) {
        showToast(`读取文件失败：${(err as Error).message}`, 'error');
      }
      return;
    }

    // Multiple files: batch import directly to GitHub
    if (!client) return;
    const publishDirectly = window.confirm(
      `已选择 ${files.length} 篇文章准备批量导入。\n\n点击「确定」：直接发布上线\n点击「取消」：全部先导入为草稿（之后可逐篇编辑发布）`
    );

    let successCount = 0;
    let firstImported: AdminPostItem | null = null;
    importPostBtn.disabled = true;
    showToast(`正在批量导入 ${files.length} 篇文章...`, 'info');

    try {
      for (const file of files) {
        const text = await file.text();
        const parsed = parseImportedArticleFile(file.name, text);
        if (!publishDirectly) parsed.frontmatter.draft = true;

        const slug = ensureUniqueSlug(parsed.slug);
        const path = `src/content/blog/${slug}.md`;
        const markdown = serializeMarkdownPost(parsed.frontmatter, parsed.body);

        const res = await client.saveTextFile(
          path,
          markdown,
          `post: import ${parsed.frontmatter.title}`
        );

        const item: AdminPostItem = {
          id: slug,
          path,
          sha: res.sha,
          isNew: false,
          frontmatter: parsed.frontmatter,
          body: parsed.body,
        };
        posts = [item, ...posts];
        if (!firstImported) firstImported = item;
        successCount += 1;
      }

      if (firstImported) selectPost(firstImported);
      renderPostsList();
      showToast(
        `批量导入完成：成功导入 ${successCount} 篇文章${publishDirectly ? '并触发上线' : '（已存为草稿）'}`,
        'success'
      );
      startDeployPolling();
    } catch (err) {
      showToast(`批量导入中断（已完成 ${successCount}/${files.length}）：${(err as Error).message}`, 'error');
    } finally {
      importPostBtn.disabled = false;
    }
  }

  newPostBtn.addEventListener('click', createNewPost);
  importPostBtn.addEventListener('click', () => importPostInput.click());
  importPostInput.addEventListener('change', () => {
    if (importPostInput.files?.length) {
      handleImportPostFiles(importPostInput.files);
    }
    importPostInput.value = '';
  });

  postsSidebarEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    postsSidebarEl.classList.add('drag-over');
  });

  postsSidebarEl.addEventListener('dragleave', () => {
    postsSidebarEl.classList.remove('drag-over');
  });

  postsSidebarEl.addEventListener('drop', (e) => {
    e.preventDefault();
    postsSidebarEl.classList.remove('drag-over');
    if (e.dataTransfer?.files?.length) {
      handleImportPostFiles(e.dataTransfer.files);
    }
  });
  saveDraftBtn.addEventListener('click', () => saveActivePost(true));
  publishPostBtn.addEventListener('click', () => saveActivePost(false));
  deletePostBtn.addEventListener('click', deleteActivePost);

  fmTitle.addEventListener('input', () => {
    if (activePost?.isNew && !fmSlug.dataset.manual) {
      const slug = slugifyFilename(fmTitle.value);
      fmSlug.value = slug;
    }
    updateLivePreview();
  });

  fmSlug.addEventListener('input', () => {
    fmSlug.dataset.manual = '1';
  });

  mdTextarea.addEventListener('input', updateLivePreview);

  mdTextarea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor('  ');
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveActivePost(fmDraft.checked);
    }
  });

  // Drag-and-drop & paste image upload
  mdTextarea.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          handleImageFileUpload(file);
          return;
        }
      }
    }
  });

  mdTextarea.addEventListener('dragover', (e) => {
    e.preventDefault();
    mdTextarea.classList.add('drag-over');
  });

  mdTextarea.addEventListener('dragleave', () => {
    mdTextarea.classList.remove('drag-over');
  });

  mdTextarea.addEventListener('drop', (e) => {
    e.preventDefault();
    mdTextarea.classList.remove('drag-over');
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      handleImageFileUpload(file);
    }
  });

  toolbarBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.mdAction;
      if (action === 'h2') insertAtCursor('\n## ', '', '二级标题');
      else if (action === 'h3') insertAtCursor('\n### ', '', '三级标题');
      else if (action === 'bold') insertAtCursor('**', '**', '加粗文字');
      else if (action === 'italic') insertAtCursor('*', '*', '斜体文字');
      else if (action === 'quote') insertAtCursor('\n> ', '', '引用内容');
      else if (action === 'code') insertAtCursor('\n```ts\n', '\n```\n', '// 代码片段');
      else if (action === 'link') insertAtCursor('[', '](https://)', '链接文字');
      else if (action === 'image') imageUploadInput.click();
    });
  });

  imageUploadInput.addEventListener('change', () => {
    const file = imageUploadInput.files?.[0];
    if (file) handleImageFileUpload(file);
    imageUploadInput.value = '';
  });

  viewModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.editorMode || 'split';
      editorSplit.dataset.mode = mode;
      viewModeBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  addProjectBtn.addEventListener('click', () => {
    projects.unshift({
      title: '新作品',
      tagline: '一句话介绍你的项目亮点',
      description: '详细描述项目的背景、核心能力与实现亮点。',
      year: String(new Date().getFullYear()),
      status: '进行中',
      featured: false,
      stack: ['TypeScript'],
    });
    renderProjectsEditor();
  });

  saveProjectsBtn.addEventListener('click', saveProjects);

  addSocialBtn.addEventListener('click', () => {
    if (!siteJson) return;
    siteJson.site.socials.push({ name: '新链接', href: 'https://', icon: 'link' });
    renderSocialsEditor();
  });

  siteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    saveSiteSettings();
  });

  // Auto-login if token exists in storage
  const stored = loadStoredAuth();
  if (stored?.token) {
    const wasLocal = Boolean(localStorage.getItem(STORAGE_KEY));
    tokenInput.value = stored.token;
    ownerInput.value = stored.owner;
    repoInput.value = stored.repo;
    branchInput.value = stored.branch;
    rememberInput.checked = wasLocal;

    connectAndEnter(stored, wasLocal).catch(() => {
      clearStoredAuth();
      authView.hidden = false;
      studioView.hidden = true;
    });
  }
}
