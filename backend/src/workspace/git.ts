import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type {
  WorkspaceBranchInfo,
  WorkspaceChangedFile,
  WorkspaceChangedFileStatus,
} from '../../../shared/src/domain/workspaces';

const execFileAsync = promisify(execFile);
const GIT_MAX_BUFFER = 32 * 1024 * 1024;
const DIFF_MAX_CHARS = 400 * 1024;
const BRANCH_NAME_PATTERN = /^[A-Za-z0-9._/-]+$/;

export interface GitErrorLike extends Error {
  code: string;
  stderr?: string;
}

function gitError(message: string, code = 'git_error', stderr?: string): GitErrorLike {
  const error = new Error(message) as GitErrorLike;
  error.code = code;
  if (stderr) error.stderr = stderr;
  return error;
}

interface GitExecOptions {
  env?: NodeJS.ProcessEnv;
  allowFailure?: boolean;
  timeoutMs?: number;
}

interface GitExecResult {
  stdout: string;
  stderr: string;
  ok: boolean;
  code: number;
}

export async function runGit(cwd: string, args: string[], options: GitExecOptions = {}): Promise<GitExecResult> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    LC_ALL: 'C',
    ...options.env,
  };
  try {
    const { stdout, stderr } = await execFileAsync('git', ['-c', 'core.quotepath=false', ...args], {
      cwd,
      env,
      windowsHide: true,
      maxBuffer: GIT_MAX_BUFFER,
      timeout: options.timeoutMs ?? 120_000,
    });
    return { stdout: String(stdout), stderr: String(stderr), ok: true, code: 0 };
  } catch (error) {
    const record = error as { stdout?: unknown; stderr?: unknown; code?: unknown; killed?: boolean; signal?: string };
    const stdout = record.stdout !== undefined ? String(record.stdout) : '';
    const stderr = record.stderr !== undefined ? String(record.stderr) : error instanceof Error ? error.message : '';
    const code = typeof record.code === 'number' ? record.code : 1;
    if (options.allowFailure) return { stdout, stderr, ok: false, code };
    const detail = (stderr || stdout).trim();
    throw gitError(detail.length > 0 ? detail : `git ${args[0] ?? ''} failed.`, 'git_error', detail);
  }
}

export async function isGitRepository(dir: string): Promise<boolean> {
  if (!existsSync(dir)) return false;
  const result = await runGit(dir, ['rev-parse', '--is-inside-work-tree'], { allowFailure: true, timeoutMs: 10_000 });
  return result.ok && result.stdout.trim() === 'true';
}

export async function getCurrentBranch(dir: string): Promise<string | null> {
  const symbolic = await runGit(dir, ['symbolic-ref', '--short', '-q', 'HEAD'], { allowFailure: true, timeoutMs: 10_000 });
  if (symbolic.ok && symbolic.stdout.trim().length > 0) return symbolic.stdout.trim();
  const abbrev = await runGit(dir, ['rev-parse', '--abbrev-ref', 'HEAD'], { allowFailure: true, timeoutMs: 10_000 });
  const name = abbrev.stdout.trim();
  if (abbrev.ok && name.length > 0 && name !== 'HEAD') return name;
  const short = await runGit(dir, ['rev-parse', '--short', 'HEAD'], { allowFailure: true, timeoutMs: 10_000 });
  return short.ok && short.stdout.trim().length > 0 ? short.stdout.trim() : null;
}

export async function getRemoteUrl(dir: string): Promise<string | null> {
  const result = await runGit(dir, ['remote', 'get-url', 'origin'], { allowFailure: true, timeoutMs: 10_000 });
  const url = result.stdout.trim();
  return result.ok && url.length > 0 ? url : null;
}

export async function listBranches(dir: string): Promise<{ branches: WorkspaceBranchInfo[]; current: string | null }> {
  if (!(await isGitRepository(dir))) return { branches: [], current: null };
  const result = await runGit(dir, ['branch', '--format=%(refname:short)%09%(HEAD)'], { allowFailure: true, timeoutMs: 10_000 });
  const branches: WorkspaceBranchInfo[] = [];
  if (result.ok) {
    for (const line of result.stdout.split(/\r?\n/)) {
      if (line.trim().length === 0) continue;
      const [name, head] = line.split('\t');
      if (!name) continue;
      branches.push({ name, current: head === '*' });
    }
  }
  const current = branches.find((branch) => branch.current)?.name ?? (await getCurrentBranch(dir));
  branches.sort((left, right) => {
    if (left.current !== right.current) return left.current ? -1 : 1;
    return left.name.localeCompare(right.name);
  });
  return { branches, current };
}

export async function detectBaseBranch(dir: string, current: string | null): Promise<string> {
  const head = await runGit(dir, ['symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD'], { allowFailure: true, timeoutMs: 10_000 });
  const originHead = head.stdout.trim();
  if (head.ok && originHead.length > 0) return originHead.replace(/^origin\//, '');
  const names = (await listBranches(dir)).branches.map((branch) => branch.name);
  if (names.includes('main')) return 'main';
  if (names.includes('master')) return 'master';
  return current ?? 'main';
}

function mapPorcelainStatus(xy: string): WorkspaceChangedFileStatus {
  if (xy === '??') return 'untracked';
  if (xy.includes('R')) return 'renamed';
  if (xy.includes('C')) return 'copied';
  if (xy[0] === 'A') return 'added';
  if (xy[0] === 'D' || xy[1] === 'D') return 'deleted';
  return 'modified';
}

interface NumstatEntry {
  insertions: number;
  deletions: number;
  binary: boolean;
}

async function readNumstat(dir: string, args: string[]): Promise<Map<string, NumstatEntry>> {
  const map = new Map<string, NumstatEntry>();
  const result = await runGit(dir, ['diff', '--numstat', '-z', ...args], { allowFailure: true, timeoutMs: 20_000 });
  if (!result.ok) return map;
  const tokens = result.stdout.split('\0');
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token) continue;
    const parts = token.split('\t');
    if (parts.length < 3) continue;
    let path = parts[2];
    if (path.length === 0) {
      const oldPath = tokens[index + 1] ?? '';
      const newPath = tokens[index + 2] ?? '';
      index += 2;
      path = newPath || oldPath;
    }
    const binary = parts[0] === '-' || parts[1] === '-';
    map.set(path, {
      insertions: binary ? 0 : Number.parseInt(parts[0], 10) || 0,
      deletions: binary ? 0 : Number.parseInt(parts[1], 10) || 0,
      binary,
    });
  }
  return map;
}

function countUntrackedFile(absPath: string): NumstatEntry {
  try {
    const buffer = readFileSync(absPath);
    const sniff = buffer.subarray(0, Math.min(buffer.length, 8192));
    if (sniff.includes(0)) return { insertions: 0, deletions: 0, binary: true };
    if (buffer.length === 0) return { insertions: 0, deletions: 0, binary: false };
    let lines = 0;
    for (const byte of buffer) if (byte === 10) lines += 1;
    if (buffer[buffer.length - 1] !== 10) lines += 1;
    return { insertions: lines, deletions: 0, binary: false };
  } catch {
    return { insertions: 0, deletions: 0, binary: false };
  }
}

export interface GitStatusSummary {
  files: WorkspaceChangedFile[];
  insertions: number;
  deletions: number;
}

export async function getStatus(dir: string): Promise<GitStatusSummary> {
  const statusResult = await runGit(dir, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], { timeoutMs: 20_000 });
  const tokens = statusResult.stdout.split('\0');
  const files: WorkspaceChangedFile[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.length < 4) continue;
    const xy = token.slice(0, 2);
    if (xy === '!!') continue;
    const filePath = token.slice(3);
    const status = mapPorcelainStatus(xy);
    let oldPath: string | null = null;
    if (status === 'renamed' || status === 'copied') {
      oldPath = tokens[index + 1] ?? null;
      index += 1;
    }
    files.push({ path: filePath, oldPath, status, insertions: 0, deletions: 0 });
  }

  let numstat = await readNumstat(dir, ['HEAD']);
  if (numstat.size === 0) {
    const uncached = await readNumstat(dir, []);
    const cached = await readNumstat(dir, ['--cached']);
    numstat = new Map([...uncached, ...cached]);
  }

  for (const file of files) {
    const stats = file.status === 'untracked' ? countUntrackedFile(join(dir, file.path)) : numstat.get(file.path);
    if (stats) {
      file.insertions = stats.insertions;
      file.deletions = stats.deletions;
      if (stats.binary) file.binary = true;
    }
  }

  let insertions = 0;
  let deletions = 0;
  for (const file of files) {
    insertions += file.insertions;
    deletions += file.deletions;
  }
  files.sort((left, right) => left.path.localeCompare(right.path));
  return { files, insertions, deletions };
}

function synthUntrackedDiff(dir: string, relPath: string): string {
  let buffer: Buffer;
  try {
    buffer = readFileSync(join(dir, relPath));
  } catch {
    return '';
  }
  const sniff = buffer.subarray(0, Math.min(buffer.length, 8192));
  if (sniff.includes(0)) {
    return `diff --git a/${relPath} b/${relPath}\nnew file\nBinary file\n`;
  }
  const lines = buffer.toString('utf8').replace(/\r\n/g, '\n').split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  const body = lines.map((line) => `+${line}`).join('\n');
  return `diff --git a/${relPath} b/${relPath}\nnew file\n--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1,${lines.length} @@\n${body}\n`;
}

export async function getFileDiff(dir: string, relPath: string, status?: WorkspaceChangedFileStatus): Promise<string> {
  let effectiveStatus = status;
  if (!effectiveStatus) {
    const summary = await getStatus(dir);
    effectiveStatus = summary.files.find((file) => file.path === relPath)?.status;
  }
  if (effectiveStatus === 'untracked') return synthUntrackedDiff(dir, relPath);
  let result = await runGit(dir, ['diff', 'HEAD', '--', relPath], { allowFailure: true, timeoutMs: 20_000 });
  if (result.ok && result.stdout.length === 0) {
    result = await runGit(dir, ['diff', '--cached', '--', relPath], { allowFailure: true, timeoutMs: 20_000 });
  }
  if (result.ok && result.stdout.length === 0) {
    result = await runGit(dir, ['diff', '--', relPath], { allowFailure: true, timeoutMs: 20_000 });
  }
  const diff = result.ok ? result.stdout : '';
  if (diff.length > DIFF_MAX_CHARS) {
    return `${diff.slice(0, DIFF_MAX_CHARS)}\n... diff truncated (${diff.length} characters)\n`;
  }
  return diff;
}

export function validateBranchName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw gitError('Enter a branch name.', 'invalid_params');
  if (trimmed.length > 200 || !BRANCH_NAME_PATTERN.test(trimmed) || trimmed.includes('..') || trimmed.startsWith('-') || trimmed.endsWith('/') || trimmed.endsWith('.')) {
    throw gitError('Use a valid branch name (letters, numbers, dots, hyphens, underscores, or slashes).', 'invalid_params');
  }
  return trimmed;
}

export async function checkoutBranch(dir: string, branch: string): Promise<string> {
  const name = validateBranchName(branch);
  const result = await runGit(dir, ['checkout', name], { allowFailure: true, timeoutMs: 30_000 });
  if (!result.ok) {
    const detail = (result.stderr || result.stdout).trim();
    throw gitError(detail.length > 0 ? detail : `Could not check out ${name}.`, 'git_checkout_failed');
  }
  return (await getCurrentBranch(dir)) ?? name;
}

export async function createBranch(dir: string, name: string): Promise<string> {
  const branch = validateBranchName(name);
  const existing = await listBranches(dir);
  if (existing.branches.some((entry) => entry.name === branch)) {
    throw gitError(`A branch named ${branch} already exists.`, 'branch_exists');
  }
  const result = await runGit(dir, ['checkout', '-b', branch], { allowFailure: true, timeoutMs: 30_000 });
  if (!result.ok) {
    const detail = (result.stderr || result.stdout).trim();
    throw gitError(detail.length > 0 ? detail : `Could not create ${branch}.`, 'git_branch_failed');
  }
  return branch;
}

export async function renameBranch(dir: string, newName: string): Promise<string> {
  const branch = validateBranchName(newName);
  const result = await runGit(dir, ['branch', '-m', branch], { allowFailure: true, timeoutMs: 10_000 });
  if (!result.ok) {
    const detail = (result.stderr || result.stdout).trim();
    throw gitError(detail.length > 0 ? detail : `Could not rename the branch to ${branch}.`, 'git_branch_failed');
  }
  return (await getCurrentBranch(dir)) ?? branch;
}

export interface CommitOutcome {
  hash: string;
  message: string;
  output: string;
}

export async function commitChanges(dir: string, message: string, paths?: string[]): Promise<CommitOutcome> {
  const trimmed = message.trim();
  if (trimmed.length === 0) throw gitError('Enter a commit message.', 'invalid_params');
  if (paths && paths.length > 0) {
    const add = await runGit(dir, ['add', '--', ...paths], { allowFailure: true, timeoutMs: 20_000 });
    if (!add.ok) throw gitError((add.stderr || add.stdout).trim() || 'Could not stage the selected files.', 'git_add_failed');
  } else {
    const add = await runGit(dir, ['add', '-A'], { allowFailure: true, timeoutMs: 20_000 });
    if (!add.ok) throw gitError((add.stderr || add.stdout).trim() || 'Could not stage changes.', 'git_add_failed');
  }
  const commit = await runGit(dir, ['commit', '-m', trimmed], { allowFailure: true, timeoutMs: 30_000 });
  if (!commit.ok) {
    const detail = `${commit.stdout}\n${commit.stderr}`.trim();
    if (/nothing to commit|no changes added/i.test(detail)) throw gitError('Nothing to commit.', 'nothing_to_commit');
    throw gitError(detail.length > 0 ? detail : 'git commit failed.', 'git_commit_failed');
  }
  const hashResult = await runGit(dir, ['rev-parse', 'HEAD'], { allowFailure: true });
  return { hash: hashResult.stdout.trim(), message: trimmed, output: `${commit.stdout}${commit.stderr}`.trim() };
}

export async function discardFile(dir: string, relPath: string): Promise<void> {
  const status = await runGit(dir, ['status', '--porcelain=v1', '-z', '--', relPath], { allowFailure: true });
  const untracked = status.stdout.startsWith('??');
  const abs = join(dir, relPath);
  if (untracked) {
    if (existsSync(abs)) rmSync(abs, { recursive: true, force: true });
    return;
  }
  const restore = await runGit(dir, ['checkout', 'HEAD', '--', relPath], { allowFailure: true });
  if (restore.ok) return;
  await runGit(dir, ['rm', '--cached', '-f', '--', relPath], { allowFailure: true });
  if (existsSync(abs)) rmSync(abs, { recursive: true, force: true });
}

export interface CloneOptions {
  owner: string;
  repo: string;
  targetDir: string;
  branch?: string;
  token?: string | null;
}

export async function cloneRepository(options: CloneOptions): Promise<{ path: string; cloned: boolean }> {
  const { owner, repo, targetDir, branch, token } = options;
  if (existsSync(targetDir)) {
    if (await isGitRepository(targetDir)) return { path: targetDir, cloned: false };
    const existing = readdirSync(targetDir);
    if (existing.length > 0) throw gitError(`Destination ${targetDir} exists and is not a Git repository.`, 'clone_destination_exists');
  } else {
    mkdirSync(dirname(targetDir), { recursive: true });
  }
  const url = `https://github.com/${owner}/${repo}.git`;
  const args = ['clone', ...(branch ? ['--branch', branch] : []), url, targetDir];
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
  if (token) {
    const header = `Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
    env.GIT_CONFIG_COUNT = '1';
    env.GIT_CONFIG_KEY_0 = `http.https://github.com/.extraheader`;
    env.GIT_CONFIG_VALUE_0 = header;
  }
  try {
    await execFileAsync('git', ['-c', 'core.quotepath=false', ...args], {
      cwd: dirname(targetDir),
      env,
      windowsHide: true,
      maxBuffer: GIT_MAX_BUFFER,
      timeout: 15 * 60_000,
    });
  } catch (error) {
    const record = error as { stderr?: unknown; message?: unknown };
    const raw = record.stderr !== undefined ? String(record.stderr) : error instanceof Error ? error.message : String(error);
    const sanitized = token ? raw.split(token).join('***') : raw;
    const detail = sanitized.trim();
    throw gitError(detail.length > 0 ? detail : `git clone ${owner}/${repo} failed.`, 'clone_failed');
  }
  return { path: targetDir, cloned: true };
}

export function parseRepoFullName(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  let value = trimmed;
  const ssh = /^git@[^:]+:(.+)$/.exec(value);
  if (ssh) value = ssh[1];
  else {
    value = value.replace(/^https?:\/\/[^/]+\//, '');
  }
  value = value.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const parts = value.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const [owner, repo] = parts;
  const valid = /^[A-Za-z0-9_.-]+$/;
  if (!valid.test(owner) || !valid.test(repo)) return null;
  return { owner, repo };
}

export function repoFullNameFromRemoteUrl(remoteUrl: string | null | undefined): string | null {
  if (!remoteUrl) return null;
  const parsed = parseRepoFullName(remoteUrl);
  return parsed ? `${parsed.owner}/${parsed.repo}` : null;
}
