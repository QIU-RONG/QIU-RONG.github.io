export interface GitHubConfig {
  token: string;
  owner: string;
  repo: string;
  branch: string;
}

export interface GitHubFile {
  name: string;
  path: string;
  sha: string;
  content: string;
}

export interface DeployRunInfo {
  id: number;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  createdAt: string;
  updatedAt: string;
  title: string;
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeBase64Utf8(base64: string): string {
  const cleaned = base64.replace(/\s/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export class GitHubClient {
  config: GitHubConfig;

  constructor(config: GitHubConfig) {
    this.config = config;
  }

  private async request<T>(endpoint: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`https://api.github.com${endpoint}`, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.config.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    });

    if (!res.ok) {
      let message = `GitHub API 错误 (${res.status})`;
      try {
        const err = await res.json();
        if (err?.message) message = `${err.message} (${res.status})`;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(message);
    }

    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  async verify(): Promise<{ login: string; avatarUrl: string; defaultBranch: string }> {
    const { owner, repo } = this.config;
    const repoInfo = await this.request<{
      default_branch: string;
      permissions?: { push?: boolean };
      owner?: { login: string; avatar_url: string };
    }>(`/repos/${owner}/${repo}`);

    let login = repoInfo.owner?.login || owner;
    let avatarUrl = repoInfo.owner?.avatar_url || '';

    try {
      const user = await this.request<{ login: string; avatar_url: string }>('/user');
      login = user.login;
      avatarUrl = user.avatar_url;
    } catch {
      // Fine-grained PAT without account read permission still works on repo
    }

    if (repoInfo.permissions && repoInfo.permissions.push === false) {
      throw new Error('该 Token 对此仓库没有写入权限，请勾选 Contents: Read and write');
    }

    return {
      login,
      avatarUrl,
      defaultBranch: repoInfo.default_branch || 'main',
    };
  }

  async getTextFile(path: string): Promise<GitHubFile> {
    const { owner, repo, branch } = this.config;
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const data = await this.request<{
      name: string;
      path: string;
      sha: string;
      content?: string;
    }>(`/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}&_t=${Date.now()}`);

    return {
      name: data.name,
      path: data.path,
      sha: data.sha,
      content: data.content ? decodeBase64Utf8(data.content) : '',
    };
  }

  async listDirectory(path: string): Promise<Array<{ name: string; path: string; sha: string; type: string }>> {
    const { owner, repo, branch } = this.config;
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const items = await this.request<
      Array<{ name: string; path: string; sha: string; type: string }>
    >(`/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}&_t=${Date.now()}`);
    return Array.isArray(items) ? items : [];
  }

  async saveTextFile(
    path: string,
    content: string,
    message: string,
    sha?: string
  ): Promise<{ sha: string; path: string }> {
    const { owner, repo, branch } = this.config;
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const body: Record<string, string> = {
      message,
      content: encodeBase64Utf8(content),
      branch,
    };
    if (sha) body.sha = sha;

    const res = await this.request<{ content: { sha: string; path: string } }>(
      `/repos/${owner}/${repo}/contents/${encodedPath}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );

    return { sha: res.content.sha, path: res.content.path };
  }

  async uploadBinaryFile(
    path: string,
    base64Content: string,
    message: string
  ): Promise<{ sha: string; path: string }> {
    const { owner, repo, branch } = this.config;
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');

    let existingSha: string | undefined;
    try {
      const existing = await this.getTextFile(path);
      existingSha = existing.sha;
    } catch {
      // File doesn't exist yet
    }

    const body: Record<string, string> = {
      message,
      content: base64Content,
      branch,
    };
    if (existingSha) body.sha = existingSha;

    const res = await this.request<{ content: { sha: string; path: string } }>(
      `/repos/${owner}/${repo}/contents/${encodedPath}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );

    return { sha: res.content.sha, path: res.content.path };
  }

  async deleteFile(path: string, sha: string, message: string): Promise<void> {
    const { owner, repo, branch } = this.config;
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    await this.request(`/repos/${owner}/${repo}/contents/${encodedPath}`, {
      method: 'DELETE',
      body: JSON.stringify({
        message,
        sha,
        branch,
      }),
    });
  }

  async getLatestDeployRun(): Promise<DeployRunInfo | null> {
    const { owner, repo } = this.config;
    try {
      const data = await this.request<{
        workflow_runs: Array<{
          id: number;
          status: string;
          conclusion: string | null;
          html_url: string;
          created_at: string;
          updated_at: string;
          display_title?: string;
        }>;
      }>(`/repos/${owner}/${repo}/actions/runs?per_page=5&_t=${Date.now()}`);

      const run = data.workflow_runs?.[0];
      if (!run) return null;

      return {
        id: run.id,
        status: run.status,
        conclusion: run.conclusion,
        htmlUrl: run.html_url,
        createdAt: run.created_at,
        updatedAt: run.updated_at,
        title: run.display_title || 'Deploy',
      };
    } catch {
      return null;
    }
  }
}
