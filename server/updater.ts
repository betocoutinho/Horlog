import type { UpdateCheckResult } from '../shared/types.js';

export const DEFAULT_GITHUB_REPO = 'betocoutinho/Horlog';

function parseSemver(version: string): [number, number, number] {
  const clean = version.trim().replace(/^v/i, '').split('-')[0] ?? '0.0.0';
  const parts = clean.split('.').map((n) => {
    const parsed = Number.parseInt(n, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Returns > 0 if `a > b`, < 0 if `a < b`, and 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

function pickInstallerAsset(
  assets: GitHubReleaseAsset[],
  platform: NodeJS.Platform,
): GitHubReleaseAsset | null {
  if (assets.length === 0) return null;

  if (platform === 'win32') {
    const exe = assets.find((a) => a.name.toLowerCase().endsWith('.exe'));
    if (exe) return exe;
  } else if (platform === 'darwin') {
    const dmg = assets.find((a) => a.name.toLowerCase().endsWith('.dmg'));
    if (dmg) return dmg;
    const zip = assets.find((a) => a.name.toLowerCase().endsWith('.zip'));
    if (zip) return zip;
  }

  return (
    assets.find((a) => a.name.toLowerCase().endsWith('.exe')) ??
    assets.find((a) => a.name.toLowerCase().endsWith('.dmg')) ??
    assets[0] ??
    null
  );
}

export async function checkForGitHubUpdates(
  currentVersion: string,
  options?: {
    repo?: string;
    platform?: NodeJS.Platform;
    fetchImpl?: typeof fetch;
  },
): Promise<UpdateCheckResult> {
  const repo = options?.repo ?? DEFAULT_GITHUB_REPO;
  const platform = options?.platform ?? process.platform;
  const fetchFn = options?.fetchImpl ?? fetch;
  const checkedAt = new Date().toISOString();
  const fallbackReleaseUrl = `https://github.com/${repo}/releases`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetchFn(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Horlog/${currentVersion}`,
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      return {
        current_version: currentVersion,
        latest_version: null,
        has_update: false,
        release_url: fallbackReleaseUrl,
        download_url: null,
        asset_name: null,
        release_name: '',
        release_notes: '',
        published_at: null,
        checked_at: checkedAt,
      };
    }

    if (!res.ok) {
      return {
        current_version: currentVersion,
        latest_version: null,
        has_update: false,
        release_url: fallbackReleaseUrl,
        download_url: null,
        asset_name: null,
        release_name: '',
        release_notes: '',
        published_at: null,
        checked_at: checkedAt,
        error: `GitHub retornou HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as GitHubReleaseResponse;
    const latestTag = (data.tag_name ?? '').trim();
    const latestClean = latestTag.replace(/^v/i, '') || null;
    const hasUpdate = latestClean ? compareSemver(latestClean, currentVersion) > 0 : false;
    const asset = pickInstallerAsset(data.assets ?? [], platform);

    return {
      current_version: currentVersion,
      latest_version: latestClean,
      has_update: hasUpdate,
      release_url: data.html_url ?? fallbackReleaseUrl,
      download_url: asset?.browser_download_url ?? null,
      asset_name: asset?.name ?? null,
      release_name: data.name ?? latestTag,
      release_notes: data.body ?? '',
      published_at: data.published_at ?? null,
      checked_at: checkedAt,
    };
  } catch (err) {
    return {
      current_version: currentVersion,
      latest_version: null,
      has_update: false,
      release_url: fallbackReleaseUrl,
      download_url: null,
      asset_name: null,
      release_name: '',
      release_notes: '',
      published_at: null,
      checked_at: checkedAt,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Tempo esgotado ao consultar o GitHub'
          : 'Não foi possível conectar ao GitHub para verificar atualizações',
    };
  } finally {
    clearTimeout(timeout);
  }
}
