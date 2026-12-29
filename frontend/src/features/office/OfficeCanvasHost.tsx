import { useId, useMemo } from 'react';
import { createBlankArtifact } from './blankArtifact';
import { OfficeButton } from './OfficeButtons';
import { PptxSlideCanvas } from './PptxSlideCanvas';
import { SpreadsheetCanvas } from './SpreadsheetCanvas';
import { WordEditor } from './WordEditor';
import type { OfficeArtifact, OfficeCanvasHostProps, OfficeKind } from './types';

export const OFFICE_KIND_META: Record<OfficeKind, { label: string; extension: string; icon: string }> = {
  word: { label: 'Word', extension: 'DOCX', icon: '/canvas-icons/word.svg' },
  excel: { label: 'Excel', extension: 'XLSX', icon: '/canvas-icons/excel.svg' },
  powerpoint: { label: 'PowerPoint', extension: 'PPTX', icon: '/canvas-icons/powerpoint.svg' },
};

function workingCopyNote(scope: OfficeArtifact['scope'], absolutePath: string | undefined): string | null {
  if (scope !== 'workspace' || !absolutePath) return null;
  return `Working copy stored at ${absolutePath}. Edits are saved to this copy in the app's session storage; your original file (for example in OneDrive) is not modified.`;
}

export function OfficeCanvasHost({
  type,
  title,
  artifact,
  readOnly = false,
  onOpenInDefaultApp,
  className = '',
}: OfficeCanvasHostProps) {
  const headingId = useId();
  const meta = OFFICE_KIND_META[type];
  const resolvedArtifact = useMemo(() => artifact ?? createBlankArtifact(type), [artifact, type]);
  const absolutePath = resolvedArtifact.metadata.absolutePath;
  const copyNote = workingCopyNote(resolvedArtifact.scope, absolutePath);
  const heading = title ?? resolvedArtifact.title ?? meta.label;
  const isPreview = readOnly;
  const isPowerPoint = type === 'powerpoint';
  const RootTag = isPowerPoint ? 'div' : 'section';
  const BodyTag = isPowerPoint ? 'div' : 'main';

  return (
    <div className={`relative h-full w-full overflow-hidden bg-default ${className}`}>
      <RootTag
        className="flex h-full min-h-0 flex-col bg-default"
        aria-labelledby={isPowerPoint ? undefined : headingId}
      >
        <header className="flex min-h-12 items-center justify-between gap-3 border-b border-muted px-4">
          <div className="flex min-w-0 items-center gap-2">
            <img src={meta.icon} alt="" width={20} height={20} draggable={false} className="size-5 shrink-0 object-contain" />
            <div className="min-w-0">
              <h2 id={headingId} className="truncate text-title-small font-semibold text-default">
                {heading}
                {isPowerPoint ? (
                  <span className="sr-only">
                    , {meta.label} {isPreview ? 'preview' : 'editor'}
                  </span>
                ) : null}
              </h2>
              {isPreview ? (
                <p className="text-body-small text-muted">Read-only preview. Ask the agent to edit or refresh.</p>
              ) : copyNote ? (
                <p className="truncate text-body-small text-muted" title={copyNote} data-selectable="true">
                  {meta.label} • working copy · {absolutePath}
                </p>
              ) : (
                <p className="truncate text-body-small text-muted">{meta.label} • native editor</p>
              )}
            </div>
          </div>
          {!isPreview ? (
            <OfficeButton
              size="small"
              variant="default"
              disabled={!resolvedArtifact}
              onClick={() => onOpenInDefaultApp?.(resolvedArtifact)}
            >
              Open in default app
            </OfficeButton>
          ) : null}
        </header>
        <BodyTag className="min-h-0 flex-1" data-selectable="true">
          {resolvedArtifact.kind === 'excel' ? (
            <SpreadsheetCanvas artifact={resolvedArtifact} readOnly={isPreview} />
          ) : resolvedArtifact.kind === 'word' ? (
            <WordEditor artifact={resolvedArtifact} readOnly={isPreview} />
          ) : (
            <PptxSlideCanvas
              artifact={resolvedArtifact}
              contentBase64={resolvedArtifact.contentBase64}
              readOnly={isPreview}
            />
          )}
        </BodyTag>
      </RootTag>
    </div>
  );
}

export const OfficeCanvas = OfficeCanvasHost;
