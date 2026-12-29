import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  buildRepositoryTreeNodes,
  detectRepositoryLanguage,
  isBinaryRepositoryPath,
  type RepositoryFile,
} from '@shared/domain/repositories';
import { timeAgo } from '@/lib/utils';
import { createRepository } from '@/stores/repositoryStore';
import { CodeViewer } from '@/features/repositories/CodeViewer';
import { FileTree } from '@/features/repositories/FileTree';
import { MarkdownBlock } from '@/features/repositories/markdown';
import { RepositoryEmpty } from '@/features/repositories/StateViews';
import { buildRepositoryPreview } from '@/features/repositories/preview';
import { languageTone, shortSha } from '@/features/repositories/format';
import '@/features/repositories/repositories.css';

type PreviewViewMode = 'preview' | 'source';

function prefersPreview(path: string): PreviewViewMode {
  return path.toLowerCase().endsWith('.md') ? 'preview' : 'source';
}

export default function PreviewRepositoriesPage() {
  const params = useParams();
  const navigate = useNavigate();
  const rawName = params.name ?? '';
  const preview = useMemo(() => (rawName.trim() ? buildRepositoryPreview(rawName) : null), [rawName]);
  const treeNodes = useMemo(() => (preview ? buildRepositoryTreeNodes(preview.files) : []), [preview]);

  const [selectedPath, setSelectedPath] = useState('');
  const [viewMode, setViewMode] = useState<PreviewViewMode>('source');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (!preview) return;
    const firstPath = preview.files['README.md'] ? 'README.md' : Object.keys(preview.files)[0] ?? '';
    setSelectedPath(firstPath);
    setViewMode(prefersPreview(firstPath));
    setCreateError(null);
  }, [preview]);

  if (!preview) {
    return (
      <div className="page stack">
        <RepositoryEmpty
          title="No repository name provided"
          description="Open a preview with a repository name to generate sample files."
          action={
            <Link className="ui-btn ui-btn--sm" to="/code">
              Browse repositories
            </Link>
          }
        />
      </div>
    );
  }

  const selectedContent = preview.files[selectedPath] ?? '';
  const file: RepositoryFile = {
    owner: preview.owner,
    name: preview.name,
    ref: preview.defaultBranch,
    path: selectedPath,
    language: detectRepositoryLanguage(selectedPath),
    size: new TextEncoder().encode(selectedContent).length,
    isBinary: isBinaryRepositoryPath(selectedPath),
    content: selectedContent,
  };
  const isMarkdown = selectedPath.toLowerCase().endsWith('.md');
  const crumbs = selectedPath.split('/').filter(Boolean);

  const handleCreate = async () => {
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createRepository({
        name: preview.name,
        description: preview.description,
        private: preview.visibility === 'private',
      });
      navigate(`/${created.owner}/${created.name}`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : String(error));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="page stack repo-preview-page">
      <div className="ui-banner ui-banner--info repo-preview-banner">
        <strong>Preview repository</strong>
        <span>
          This is a generated preview for <span className="mono">{preview.fullName}</span>. Create it to browse the
          repository in the workspace.
        </span>
      </div>

      {createError ? <div className="ui-banner ui-banner--danger">{createError}</div> : null}

      <header className="repo-preview-header">
        <div className="repo-preview-title-row">
          <h1>
            {preview.owner}
            <span className="repo-title-slash" aria-hidden="true">
              /
            </span>
            {preview.name}
          </h1>
          <span className="ui-badge">{preview.visibility === 'private' ? 'Private' : 'Public'}</span>
          <span className="grow" />
          <button type="button" className="ui-btn ui-btn--primary" disabled={creating} onClick={() => void handleCreate()}>
            {creating ? 'Creating...' : 'Create repository'}
          </button>
        </div>
        <p className="page-subtitle">{preview.description}</p>
        <div className="repo-meta-row">
          <span className="repo-meta-item">
            <span className="repo-meta-dot" aria-hidden="true" />
            {preview.language}
          </span>
          <span className="repo-meta-item">{preview.stars} stars</span>
          <span className="repo-meta-item">Branches: {preview.branches.join(', ')}</span>
          <span className="repo-meta-item">{Object.keys(preview.files).length} files</span>
        </div>
        {preview.topics.length > 0 ? (
          <div className="repo-topic-row">
            {preview.topics.map((topic) => (
              <span className="repo-topic" key={topic}>
                {topic}
              </span>
            ))}
          </div>
        ) : null}
      </header>

      <div className="repo-explorer repo-preview-explorer">
        <aside className="repo-explorer-sidebar" aria-label="Preview files">
          <div className="repo-explorer-sidebar-head">
            <span className="repo-explorer-sidebar-title">Files</span>
            <span className="ui-badge">{preview.defaultBranch}</span>
          </div>
          <FileTree
            nodes={treeNodes}
            selectedPath={selectedPath}
            onSelect={(path) => {
              setSelectedPath(path);
              setViewMode(prefersPreview(path));
            }}
          />
        </aside>

        <section className="repo-explorer-main" aria-label="Preview file contents">
          <nav className="repo-crumbs" aria-label="Breadcrumb">
            <span>{preview.fullName}</span>
            {crumbs.map((segment) => (
              <span className="repo-crumb-part" key={segment}>
                <span className="repo-crumb-sep" aria-hidden="true">
                  /
                </span>
                <span>{segment}</span>
              </span>
            ))}
          </nav>

          {selectedPath ? (
            <>
              <div className="repo-preview-file-toolbar">
                <span className={`repo-lang repo-lang--${languageTone(file.language)}`}>{file.language}</span>
                {isMarkdown ? (
                  <div className="repo-preview-mode" role="tablist" aria-label="Markdown view mode">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewMode === 'preview'}
                      className={`ui-btn ui-btn--sm${viewMode === 'preview' ? ' is-active' : ''}`}
                      onClick={() => setViewMode('preview')}
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewMode === 'source'}
                      className={`ui-btn ui-btn--sm${viewMode === 'source' ? ' is-active' : ''}`}
                      onClick={() => setViewMode('source')}
                    >
                      Source
                    </button>
                  </div>
                ) : null}
              </div>
              {isMarkdown && viewMode === 'preview' ? (
                <article className="repo-readme">
                  <MarkdownBlock content={selectedContent} />
                </article>
              ) : (
                <CodeViewer file={file} />
              )}
            </>
          ) : (
            <RepositoryEmpty title="No file selected" description="Choose a file from the sidebar to preview its contents." />
          )}
        </section>
      </div>

      <section className="stack">
        <header className="repo-section-head">
          <div>
            <h2 className="repo-section-title">Sample commits</h2>
            <p className="page-subtitle">Generated commit history for this preview</p>
          </div>
          <span className="subtle">{preview.commits.length} commits on {preview.defaultBranch}</span>
        </header>
        <ul className="repo-commit-list">
          {preview.commits.map((commit) => (
            <li className="repo-commit-row" key={commit.sha}>
              <span className="repo-commit-avatar" aria-hidden="true">
                {commit.author.charAt(0).toUpperCase()}
              </span>
              <div className="repo-commit-main">
                <span className="repo-commit-subject">{commit.message}</span>
                <div className="repo-commit-meta">
                  <span>{commit.author}</span>
                  <span className="subtle">committed {timeAgo(commit.committedAt)}</span>
                </div>
              </div>
              <div className="repo-commit-side">
                <span className="repo-diff-add">+{commit.additions}</span>
                <span className="repo-diff-del">-{commit.deletions}</span>
                <span className="repo-commit-sha mono" title={commit.sha}>
                  {shortSha(commit.sha)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
