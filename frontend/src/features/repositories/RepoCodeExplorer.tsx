import { useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { RepositoryTreeNode } from '@shared/domain/repositories';
import {
  collectRepositoryTreeFiles,
  isReadmePath,
} from '@shared/domain/repositories';
import {
  ensureFile,
  ensureTree,
  fileKey,
  loadBranches,
  loadRepository,
  repoKey,
  selectRef,
  treeKey,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { BranchPicker } from './BranchPicker';
import { CodeViewer } from './CodeViewer';
import { FileTree } from './FileTree';
import { MarkdownBlock } from './markdown';
import { RepositoryEmpty, RepositoryError, RepositoryLoading } from './StateViews';
import { repoBaseHref, repoCodeHref } from './paths';
import { fileIconForDirectory, findDirectoryNode } from './treeUtils';

export interface RepoCodeExplorerProps {
  owner: string;
  name: string;
  path: string;
}

export function RepoCodeExplorer({ owner, name, path }: RepoCodeExplorerProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const appliedQueryRef = useRef<string | undefined>(undefined);
  const key = repoKey(owner, name);
  const queryRef = searchParams.get('ref')?.trim() || undefined;
  const cleanPath = path.replace(/^\/+|\/+$/g, '');

  const detail = useRepositoryStore((state) => state.details[key]);
  const detailLoading = useRepositoryStore((state) => state.detailLoading[key] ?? false);
  const detailError = useRepositoryStore((state) => state.detailErrors[key] ?? null);
  const selectedRef = useRepositoryStore((state) => state.selectedRefs[key]);
  const branches = useRepositoryStore((state) => state.branches[key]) ?? [];
  const branchesLoading = useRepositoryStore((state) => state.branchesLoading[key] ?? false);
  const branchesError = useRepositoryStore((state) => state.branchesErrors[key] ?? null);

  const effectiveRef = queryRef || selectedRef || detail?.defaultBranch || '';
  const defaultBranch = detail?.defaultBranch || 'main';

  const currentTreeKey = effectiveRef ? treeKey(owner, name, effectiveRef) : '';
  const tree = useRepositoryStore((state) => (currentTreeKey ? state.trees[currentTreeKey] : undefined));
  const treeLoading = useRepositoryStore((state) => (currentTreeKey ? state.treeLoading[currentTreeKey] ?? false : false));
  const treeError = useRepositoryStore((state) => (currentTreeKey ? state.treeErrors[currentTreeKey] ?? null : null));

  useEffect(() => {
    if (!owner || !name) return;
    void loadRepository(owner, name);
    void loadBranches(owner, name);
  }, [owner, name]);

  useEffect(() => {
    if (!queryRef) {
      appliedQueryRef.current = undefined;
      return;
    }
    if (!owner || !name || appliedQueryRef.current === queryRef) return;
    appliedQueryRef.current = queryRef;
    selectRef(owner, name, queryRef);
  }, [owner, name, queryRef]);

  useEffect(() => {
    if (!owner || !name || !effectiveRef) return;
    void ensureTree(owner, name, effectiveRef);
  }, [owner, name, effectiveRef]);

  const files = useMemo(() => (tree ? collectRepositoryTreeFiles(tree.entries) : []), [tree]);
  const fileNode = cleanPath ? files.find((node) => node.path === cleanPath) : undefined;
  const directoryNode = cleanPath && tree ? findDirectoryNode(tree.entries, cleanPath) : undefined;
  const rootReadme = !cleanPath ? files.find((node) => isReadmePath(node.path) && !node.path.includes('/')) : undefined;
  const targetFilePath = fileNode ? fileNode.path : rootReadme?.path ?? '';

  useEffect(() => {
    if (!owner || !name || !effectiveRef || !targetFilePath) return;
    void ensureFile(owner, name, effectiveRef, targetFilePath);
  }, [owner, name, effectiveRef, targetFilePath]);

  const targetFileKey = targetFilePath && effectiveRef ? fileKey(owner, name, effectiveRef, targetFilePath) : '';
  const file = useRepositoryStore((state) => (targetFileKey ? state.files[targetFileKey] : undefined));
  const fileLoading = useRepositoryStore((state) => (targetFileKey ? state.fileLoading[targetFileKey] ?? false : false));
  const fileError = useRepositoryStore((state) => (targetFileKey ? state.fileErrors[targetFileKey] ?? null : null));

  const handleSelectRef = (ref: string) => {
    selectRef(owner, name, ref);
    if (searchParams.has('ref')) {
      const next = new URLSearchParams(searchParams);
      next.delete('ref');
      setSearchParams(next, { replace: true });
    }
  };

  if (detailError && !detail) {
    return (
      <div className="repo-explorer">
        <RepositoryError
          title="Repository files could not be loaded"
          description={detailError}
          onRetry={() => {
            void loadRepository(owner, name, true);
            void loadBranches(owner, name, true);
          }}
        />
      </div>
    );
  }

  if ((detailLoading && !detail) || (branchesLoading && branches.length === 0 && !detail) || (!effectiveRef && !detailError)) {
    return (
      <div className="repo-explorer">
        <RepositoryLoading label="Loading repository files..." />
      </div>
    );
  }

  return (
    <div className="repo-explorer">
      <aside className="repo-explorer-sidebar" aria-label="Repository files">
        <div className="repo-explorer-sidebar-head">
          <span className="repo-explorer-sidebar-title">Files</span>
          <BranchPicker
            branches={branches}
            selectedRef={effectiveRef || defaultBranch}
            defaultBranch={defaultBranch}
            loading={branchesLoading}
            error={branchesError}
            onSelect={handleSelectRef}
            onRetry={() => void loadBranches(owner, name, true)}
          />
        </div>
        {treeError && !tree ? (
          <RepositoryError
            title="File tree unavailable"
            description={treeError}
            onRetry={() => void ensureTree(owner, name, effectiveRef, true)}
          />
        ) : !tree && treeLoading ? (
          <RepositoryLoading label="Loading file tree..." />
        ) : tree ? (
          <FileTree
            nodes={tree.entries}
            owner={owner}
            name={name}
            ref={effectiveRef}
            defaultBranch={defaultBranch}
            selectedPath={cleanPath}
          />
        ) : null}
      </aside>

      <section className="repo-explorer-main" aria-label="File contents">
        <nav className="repo-crumbs" aria-label="Breadcrumb">
          <Link to={repoBaseHref(owner, name)}>{owner}</Link>
          <span className="repo-crumb-sep" aria-hidden="true">
            /
          </span>
          <Link to={repoBaseHref(owner, name)}>{name}</Link>
          {cleanPath
            ? cleanPath.split('/').map((segment, index, segments) => {
                const partial = segments.slice(0, index + 1).join('/');
                return (
                  <span className="repo-crumb-part" key={partial}>
                    <span className="repo-crumb-sep" aria-hidden="true">
                      /
                    </span>
                    <Link to={repoCodeHref(owner, name, partial, effectiveRef, defaultBranch)}>{segment}</Link>
                  </span>
                );
              })
            : null}
        </nav>

        {!tree && treeLoading ? (
          <RepositoryLoading label="Loading repository files..." />
        ) : tree && tree.entries.length === 0 ? (
          <RepositoryEmpty title="This repository is empty" description={`No files have been committed to ${effectiveRef} yet.`} />
        ) : cleanPath && fileNode ? (
          fileLoading && !file ? (
            <RepositoryLoading label="Loading file..." />
          ) : fileError && !file ? (
            <RepositoryError
              title="File could not be loaded"
              description={fileError}
              onRetry={() => void ensureFile(owner, name, effectiveRef, targetFilePath, true)}
            />
          ) : file ? (
            <CodeViewer file={file} />
          ) : (
            <RepositoryLoading label="Loading file..." />
          )
        ) : cleanPath && directoryNode ? (
          <div className="repo-directory">
            <header className="repo-directory-head">
              <h2>{directoryNode.name}</h2>
              <span className="subtle">{directoryNode.children?.length ?? 0} items</span>
            </header>
            <ul className="repo-directory-list">
              {(directoryNode.children ?? []).map((child) => (
                <DirectoryRow
                  key={child.path}
                  node={child}
                  owner={owner}
                  name={name}
                  ref={effectiveRef}
                  defaultBranch={defaultBranch}
                />
              ))}
            </ul>
          </div>
        ) : cleanPath ? (
          <RepositoryError
            title="Path not found"
            description={`The path "${cleanPath}" does not exist on ${effectiveRef}.`}
            action={
              <Link className="ui-btn ui-btn--sm" to={repoCodeHref(owner, name, undefined, effectiveRef, defaultBranch)}>
                Back to repository root
              </Link>
            }
          />
        ) : targetFilePath ? (
          fileLoading && !file ? (
            <RepositoryLoading label="Loading README..." />
          ) : fileError && !file ? (
            <RepositoryError
              title="README could not be loaded"
              description={fileError}
              onRetry={() => void ensureFile(owner, name, effectiveRef, targetFilePath, true)}
            />
          ) : file ? (
            <article className="repo-readme">
              <header className="repo-readme-head">
                <span className="repo-tree-glyph" aria-hidden="true">
                  ▤
                </span>
                <span>{targetFilePath}</span>
              </header>
              <MarkdownBlock content={file.content} />
            </article>
          ) : (
            <RepositoryLoading label="Loading README..." />
          )
        ) : (
          <RepositoryEmpty
            title="No README in this repository"
            description="Select a file from the sidebar to view its contents."
          />
        )}
      </section>
    </div>
  );
}

function DirectoryRow({
  node,
  owner,
  name,
  ref,
  defaultBranch,
}: {
  node: RepositoryTreeNode;
  owner: string;
  name: string;
  ref: string;
  defaultBranch: string;
}) {
  return (
    <li className="repo-directory-row">
      <Link to={repoCodeHref(owner, name, node.path, ref, defaultBranch)}>
        <span className="repo-tree-glyph" aria-hidden="true">
          {fileIconForDirectory(node.kind)}
        </span>
        <span className="grow">{node.name}</span>
        <span className="subtle">{node.kind === 'directory' ? 'Directory' : `${node.size ?? 0} B`}</span>
      </Link>
    </li>
  );
}
