export interface NewSessionWorkspaceSources {
  selectedWorkspaceId?: string | null;
  requestedWorkspaceId?: string | null;
  activeWorkspaceId?: string | null;
}

export function resolveNewSessionWorkspaceId(sources: NewSessionWorkspaceSources): string | null {
  for (const candidate of [sources.selectedWorkspaceId, sources.requestedWorkspaceId, sources.activeWorkspaceId]) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) return candidate.trim();
  }
  return null;
}
