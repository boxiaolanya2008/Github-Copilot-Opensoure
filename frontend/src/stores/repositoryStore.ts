import type {
  AddRepositoryInput,
  CreateRepositoryInput,
  RepositoryBranch,
  RepositoryCommit,
  RepositoryCommitsResult,
  RepositoryDetail,
  RepositoryFile,
  RepositorySearchHit,
  RepositorySummary,
  RepositoryTree,
} from '@shared/domain/repositories';
import { REPOSITORY_RPC } from '@shared/domain/repositories';
import { createStore, useStore } from '../lib/store';
import { invoke, rpcErrorMessage } from '../lib/transport';

export interface RepositoryStoreState {
  list: RepositorySummary[];
  listLoading: boolean;
  listError: string | null;
  details: Record<string, RepositoryDetail>;
  detailLoading: Record<string, boolean>;
  detailErrors: Record<string, string | null>;
  branches: Record<string, RepositoryBranch[]>;
  branchesLoading: Record<string, boolean>;
  branchesErrors: Record<string, string | null>;
  selectedRefs: Record<string, string>;
  trees: Record<string, RepositoryTree>;
  treeLoading: Record<string, boolean>;
  treeErrors: Record<string, string | null>;
  files: Record<string, RepositoryFile>;
  fileLoading: Record<string, boolean>;
  fileErrors: Record<string, string | null>;
  commits: Record<string, RepositoryCommitsResult>;
  commitsLoading: Record<string, boolean>;
  commitsErrors: Record<string, string | null>;
  commitDetails: Record<string, RepositoryCommit>;
  commitDetailLoading: Record<string, boolean>;
  commitDetailErrors: Record<string, string | null>;
  searchResults: RepositorySearchHit[];
  searchLoading: boolean;
  searchError: string | null;
  searchQuery: string;
  mutating: boolean;
  mutationError: string | null;
  lastMutation: string | null;
}

const initialState: RepositoryStoreState = {
  list: [],
  listLoading: false,
  listError: null,
  details: {},
  detailLoading: {},
  detailErrors: {},
  branches: {},
  branchesLoading: {},
  branchesErrors: {},
  selectedRefs: {},
  trees: {},
  treeLoading: {},
  treeErrors: {},
  files: {},
  fileLoading: {},
  fileErrors: {},
  commits: {},
  commitsLoading: {},
  commitsErrors: {},
  commitDetails: {},
  commitDetailLoading: {},
  commitDetailErrors: {},
  searchResults: [],
  searchLoading: false,
  searchError: null,
  searchQuery: '',
  mutating: false,
  mutationError: null,
  lastMutation: null,
};

const store = createStore<RepositoryStoreState>(initialState);

export const repositoryStore = store;

export function useRepositoryStore<U>(selector: (state: RepositoryStoreState) => U): U {
  return useStore(store, selector);
}

export function repoKey(owner: string, name: string): string {
  return `${owner}/${name}`.toLowerCase();
}

export function resolveRef(owner: string, name: string): string {
  const state = store.getState();
  const key = repoKey(owner, name);
  return state.selectedRefs[key] || state.details[key]?.defaultBranch || 'main';
}

export function treeKey(owner: string, name: string, ref: string): string {
  return `${repoKey(owner, name)}@${ref}`;
}

export function fileKey(owner: string, name: string, ref: string, path: string): string {
  return `${treeKey(owner, name, ref)}:${path}`;
}

export function commitsKey(owner: string, name: string, ref: string, limit: number): string {
  return `${treeKey(owner, name, ref)}#${limit}`;
}

export function commitKey(owner: string, name: string, sha: string): string {
  return `${repoKey(owner, name)}@${sha}`;
}

function errorMessage(error: unknown): string {
  return rpcErrorMessage(error);
}

export async function loadRepositories(force = false): Promise<void> {
  const current = store.getState();
  if (current.listLoading) return;
  if (!force && current.list.length > 0 && !current.listError) return;
  store.setState({ listLoading: true, listError: null });
  try {
    const list = await invoke<RepositorySummary[]>(REPOSITORY_RPC.list);
    store.setState({ list, listLoading: false });
  } catch (error) {
    store.setState({ listLoading: false, listError: errorMessage(error) });
  }
}

export async function loadRepository(owner: string, name: string, force = false): Promise<RepositoryDetail | null> {
  const key = repoKey(owner, name);
  const current = store.getState();
  if (current.detailLoading[key]) return current.details[key] ?? null;
  if (!force && current.details[key] && !current.detailErrors[key]) return current.details[key];
  store.setState((state) => ({
    detailLoading: { ...state.detailLoading, [key]: true },
    detailErrors: { ...state.detailErrors, [key]: null },
  }));
  try {
    const detail = await invoke<RepositoryDetail>(REPOSITORY_RPC.get, { owner, name });
    store.setState((state) => ({
      details: { ...state.details, [key]: detail },
      detailLoading: { ...state.detailLoading, [key]: false },
      selectedRefs: state.selectedRefs[key] ? state.selectedRefs : { ...state.selectedRefs, [key]: detail.defaultBranch },
      list: state.list.some((item) => repoKey(item.owner, item.name) === key)
        ? state.list.map((item) => (repoKey(item.owner, item.name) === key ? { ...item, ...detail } : item))
        : [detail, ...state.list],
    }));
    return detail;
  } catch (error) {
    store.setState((state) => ({
      detailLoading: { ...state.detailLoading, [key]: false },
      detailErrors: { ...state.detailErrors, [key]: errorMessage(error) },
    }));
    return null;
  }
}

export async function loadBranches(owner: string, name: string, force = false): Promise<RepositoryBranch[]> {
  const key = repoKey(owner, name);
  const current = store.getState();
  if (current.branchesLoading[key]) return current.branches[key] ?? [];
  if (!force && current.branches[key] && !current.branchesErrors[key]) return current.branches[key];
  store.setState((state) => ({
    branchesLoading: { ...state.branchesLoading, [key]: true },
    branchesErrors: { ...state.branchesErrors, [key]: null },
  }));
  try {
    const branches = await invoke<RepositoryBranch[]>(REPOSITORY_RPC.branches, { owner, name });
    store.setState((state) => ({
      branches: { ...state.branches, [key]: branches },
      branchesLoading: { ...state.branchesLoading, [key]: false },
    }));
    return branches;
  } catch (error) {
    store.setState((state) => ({
      branchesLoading: { ...state.branchesLoading, [key]: false },
      branchesErrors: { ...state.branchesErrors, [key]: errorMessage(error) },
    }));
    return [];
  }
}

export function selectRef(owner: string, name: string, ref: string): void {
  const key = repoKey(owner, name);
  store.setState((state) => ({ selectedRefs: { ...state.selectedRefs, [key]: ref } }));
}

export async function ensureTree(owner: string, name: string, ref: string, force = false): Promise<RepositoryTree | null> {
  const key = treeKey(owner, name, ref);
  const current = store.getState();
  if (current.treeLoading[key]) return current.trees[key] ?? null;
  if (!force && current.trees[key] && !current.treeErrors[key]) return current.trees[key];
  store.setState((state) => ({
    treeLoading: { ...state.treeLoading, [key]: true },
    treeErrors: { ...state.treeErrors, [key]: null },
  }));
  try {
    const tree = await invoke<RepositoryTree>(REPOSITORY_RPC.tree, { owner, name, ref });
    store.setState((state) => ({
      trees: { ...state.trees, [key]: tree },
      treeLoading: { ...state.treeLoading, [key]: false },
    }));
    return tree;
  } catch (error) {
    store.setState((state) => ({
      treeLoading: { ...state.treeLoading, [key]: false },
      treeErrors: { ...state.treeErrors, [key]: errorMessage(error) },
    }));
    return null;
  }
}

export async function ensureFile(owner: string, name: string, ref: string, path: string, force = false): Promise<RepositoryFile | null> {
  const key = fileKey(owner, name, ref, path);
  const current = store.getState();
  if (current.fileLoading[key]) return current.files[key] ?? null;
  if (!force && current.files[key] && !current.fileErrors[key]) return current.files[key];
  store.setState((state) => ({
    fileLoading: { ...state.fileLoading, [key]: true },
    fileErrors: { ...state.fileErrors, [key]: null },
  }));
  try {
    const file = await invoke<RepositoryFile>(REPOSITORY_RPC.file, { owner, name, path, ref });
    store.setState((state) => ({
      files: { ...state.files, [key]: file },
      fileLoading: { ...state.fileLoading, [key]: false },
    }));
    return file;
  } catch (error) {
    store.setState((state) => ({
      fileLoading: { ...state.fileLoading, [key]: false },
      fileErrors: { ...state.fileErrors, [key]: errorMessage(error) },
    }));
    return null;
  }
}

export async function ensureCommits(
  owner: string,
  name: string,
  ref: string,
  limit = 20,
  force = false,
): Promise<RepositoryCommitsResult | null> {
  const key = commitsKey(owner, name, ref, limit);
  const current = store.getState();
  if (current.commitsLoading[key]) return current.commits[key] ?? null;
  if (!force && current.commits[key] && !current.commitsErrors[key]) return current.commits[key];
  store.setState((state) => ({
    commitsLoading: { ...state.commitsLoading, [key]: true },
    commitsErrors: { ...state.commitsErrors, [key]: null },
  }));
  try {
    const result = await invoke<RepositoryCommitsResult>(REPOSITORY_RPC.commits, { owner, name, ref, limit });
    store.setState((state) => ({
      commits: { ...state.commits, [key]: result },
      commitsLoading: { ...state.commitsLoading, [key]: false },
    }));
    return result;
  } catch (error) {
    store.setState((state) => ({
      commitsLoading: { ...state.commitsLoading, [key]: false },
      commitsErrors: { ...state.commitsErrors, [key]: errorMessage(error) },
    }));
    return null;
  }
}

export async function ensureCommitDetail(
  owner: string,
  name: string,
  sha: string,
  ref?: string,
  force = false,
): Promise<RepositoryCommit | null> {
  const key = commitKey(owner, name, sha);
  const current = store.getState();
  if (current.commitDetailLoading[key]) return current.commitDetails[key] ?? null;
  if (!force && current.commitDetails[key] && !current.commitDetailErrors[key]) return current.commitDetails[key];
  store.setState((state) => ({
    commitDetailLoading: { ...state.commitDetailLoading, [key]: true },
    commitDetailErrors: { ...state.commitDetailErrors, [key]: null },
  }));
  try {
    const params: Record<string, unknown> = { owner, name, sha };
    if (ref) params.ref = ref;
    const commit = await invoke<RepositoryCommit>(REPOSITORY_RPC.commit, params);
    store.setState((state) => ({
      commitDetails: { ...state.commitDetails, [key]: commit, [`${repoKey(owner, name)}@${commit.sha}`]: commit },
      commitDetailLoading: { ...state.commitDetailLoading, [key]: false },
    }));
    return commit;
  } catch (error) {
    store.setState((state) => ({
      commitDetailLoading: { ...state.commitDetailLoading, [key]: false },
      commitDetailErrors: { ...state.commitDetailErrors, [key]: errorMessage(error) },
    }));
    return null;
  }
}

export async function createRepository(input: CreateRepositoryInput): Promise<RepositoryDetail> {
  store.setState({ mutating: true, mutationError: null });
  try {
    const detail = await invoke<RepositoryDetail>(REPOSITORY_RPC.create, input);
    const key = repoKey(detail.owner, detail.name);
    store.setState((state) => ({
      mutating: false,
      lastMutation: `Created repository ${detail.fullName}`,
      list: [detail, ...state.list.filter((item) => repoKey(item.owner, item.name) !== key)],
      details: { ...state.details, [key]: detail },
      detailErrors: { ...state.detailErrors, [key]: null },
      selectedRefs: { ...state.selectedRefs, [key]: detail.defaultBranch },
    }));
    return detail;
  } catch (error) {
    const message = errorMessage(error);
    store.setState({ mutating: false, mutationError: message });
    throw new Error(message);
  }
}

export async function addRepository(input: AddRepositoryInput): Promise<RepositoryDetail> {
  store.setState({ mutating: true, mutationError: null });
  try {
    const detail = await invoke<RepositoryDetail>(REPOSITORY_RPC.add, input);
    const key = repoKey(detail.owner, detail.name);
    store.setState((state) => ({
      mutating: false,
      lastMutation: `Added repository ${detail.fullName}`,
      list: [detail, ...state.list.filter((item) => repoKey(item.owner, item.name) !== key)],
      details: { ...state.details, [key]: detail },
      detailErrors: { ...state.detailErrors, [key]: null },
      selectedRefs: state.selectedRefs[key] ? state.selectedRefs : { ...state.selectedRefs, [key]: detail.defaultBranch },
    }));
    return detail;
  } catch (error) {
    const message = errorMessage(error);
    store.setState({ mutating: false, mutationError: message });
    throw new Error(message);
  }
}

export async function searchRepositoryCode(query: string, scopeOwner?: string, scopeName?: string): Promise<RepositorySearchHit[]> {
  store.setState({ searchLoading: true, searchError: null, searchQuery: query });
  try {
    const params: Record<string, unknown> = { query };
    if (scopeOwner) params.owner = scopeOwner;
    if (scopeName) params.name = scopeName;
    const hits = await invoke<RepositorySearchHit[]>(REPOSITORY_RPC.search, params);
    store.setState({ searchResults: hits, searchLoading: false });
    return hits;
  } catch (error) {
    store.setState({ searchResults: [], searchLoading: false, searchError: errorMessage(error) });
    return [];
  }
}

export function clearRepositorySearch(): void {
  store.setState({ searchResults: [], searchLoading: false, searchError: null, searchQuery: '' });
}

export function clearMutationError(): void {
  store.setState({ mutationError: null });
}

export type { RepositoryStoreState as RepositoryState };
export type { RepositoryBranch, RepositoryCommit, RepositoryDetail, RepositoryFile, RepositorySummary, RepositoryTree };
