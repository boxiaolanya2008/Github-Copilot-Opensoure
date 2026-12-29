function encodePath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function repoBaseHref(owner: string, name: string): string {
  return `/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
}

export function repoCodeHref(
  owner: string,
  name: string,
  path?: string,
  ref?: string,
  defaultBranch?: string,
): string {
  const cleaned = (path ?? '').replace(/^\/+|\/+$/g, '');
  const base = cleaned ? `${repoBaseHref(owner, name)}/code/${encodePath(cleaned)}` : repoBaseHref(owner, name);
  if (ref && defaultBranch && ref !== defaultBranch) {
    return `${base}?ref=${encodeURIComponent(ref)}`;
  }
  return base;
}

export function repoCommitsHref(owner: string, name: string, ref?: string, defaultBranch?: string): string {
  const base = `${repoBaseHref(owner, name)}/commits`;
  if (ref && defaultBranch && ref !== defaultBranch) return `${base}?ref=${encodeURIComponent(ref)}`;
  return base;
}

export function repoCommitHref(owner: string, name: string, sha: string): string {
  return `${repoBaseHref(owner, name)}/commits/${encodeURIComponent(sha)}`;
}

export function repoTabHref(owner: string, name: string, tab: string): string {
  return `${repoBaseHref(owner, name)}/${tab}`;
}

export function repoSearchHref(owner: string, name: string, path: string, line?: number): string {
  const base = `${repoBaseHref(owner, name)}/code/${encodePath(path)}`;
  return line && line > 1 ? `${base}#L${line}` : base;
}
