import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx } from '@/lib/utils';
import {
  GHOST_ICON_BUTTON_CLASS,
  SECTION_DISCLOSURE_BUTTON_CLASS,
  SECTION_DISCLOSURE_CHEVRON_CLASS,
  SECTION_DISCLOSURE_TITLE_CLASS,
  SECTION_HEADER_CLASS,
  SIDEBAR_ROW_CONTENT_CLASS,
  TREE_EMPTY_ROW_CLASS,
} from './classes';
import { ChevronDownIcon, PlusIcon } from './icons';
import type { SidebarProjectRow } from './useSidebarData';

export interface SidebarProjectsProps {
  projects: SidebarProjectRow[];
}

export function SidebarProjects({ projects }: SidebarProjectsProps) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);

  return (
    <div data-sidebar-projects-list="">
      <section className="mt-4 px-2" aria-labelledby="sidebar-agents-heading">
        <div data-sidebar-section-header="" className={cx(SECTION_HEADER_CLASS, 'pr-1 pl-2 pr-1')}>
          <h3 id="sidebar-agents-heading" className={SECTION_DISCLOSURE_TITLE_CLASS}>
            <button
              type="button"
              aria-expanded={expanded}
              className={SECTION_DISCLOSURE_BUTTON_CLASS}
              onClick={() => setExpanded((value) => !value)}
            >
              <span className="truncate">Projects</span>
              <ChevronDownIcon size={12} className={SECTION_DISCLOSURE_CHEVRON_CLASS} />
            </button>
          </h3>
          <button
            type="button"
            tabIndex={0}
            aria-label="New project, Ctrl + Alt + Shift + N"
            data-variant="invisible"
            data-size="small"
            className={GHOST_ICON_BUTTON_CLASS}
            onClick={() => navigate('/projects')}
          >
            <span className="flex items-center justify-center" aria-hidden="true">
              <PlusIcon size={16} />
            </span>
          </button>
        </div>
        {expanded ? (
          <ul
            className="m-0 flex list-none flex-col p-0"
            role="tree"
            tabIndex={-1}
            id="sidebar-agents-list"
            aria-labelledby="sidebar-agents-heading"
          >
            {projects.length === 0 ? (
              <li
                className={TREE_EMPTY_ROW_CLASS}
                role="treeitem"
                aria-level={1}
                aria-disabled="true"
                aria-posinset={1}
                aria-setsize={1}
                tabIndex={0}
                data-roving-item="true"
                data-roving-key="__sidebar-tree-empty:agents__"
              >
                No projects yet
              </li>
            ) : (
              projects.map((project, index) => {
                const selected = activeId === project.id;
                return (
                  <li
                    key={project.id}
                    role="treeitem"
                    aria-level={1}
                    aria-posinset={index + 1}
                    aria-setsize={projects.length}
                    className="flex min-w-0 items-center rounded-medium outline-none data-[roving-focused=true]:outline-solid data-[roving-focused=true]:outline-2 data-[roving-focused=true]:-outline-offset-1 data-[roving-focused=true]:outline-focus-default focus:z-raised"
                    data-roving-item="true"
                    data-roving-key={project.id}
                  >
                    <button
                      type="button"
                      data-selected={selected}
                      aria-current={selected ? 'page' : undefined}
                      className={cx(SIDEBAR_ROW_CONTENT_CLASS, '!rounded-[6px]')}
                      onClick={() => {
                        setActiveId(project.id);
                        navigate(`/projects/${encodeURIComponent(project.id)}`);
                      }}
                    >
                      <div
                        data-leading-visual="true"
                        className="flex size-5 shrink-0 items-center justify-center text-muted"
                      >
                        <span className="inline-flex size-4 items-center justify-center rounded-small bg-default text-caption">
                          {project.name.slice(0, 1).toUpperCase()}
                        </span>
                      </div>
                      <span className="truncate">{project.name}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
