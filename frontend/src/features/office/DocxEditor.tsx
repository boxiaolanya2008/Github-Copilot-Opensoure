import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EditableTextBlock } from './EditableTextBlock';
import { createDemoDocxState, createDemoId } from './officeDemoData';
import type {
  DocxBlock,
  DocxBlockKind,
  DocxDocumentState,
  DocxEditorProps,
} from './types';

type BlockStyleChoice = 'paragraph' | 'heading-1' | 'heading-2' | 'heading-3' | 'bullet' | 'numbered';

function styleChoiceForBlock(block: DocxBlock | null): BlockStyleChoice {
  if (!block) {
    return 'paragraph';
  }
  if (block.kind === 'heading') {
    return `heading-${block.level ?? 1}` as BlockStyleChoice;
  }
  return block.kind;
}

function patchForStyleChoice(choice: BlockStyleChoice): Partial<DocxBlock> {
  switch (choice) {
    case 'heading-1':
      return { kind: 'heading', level: 1 };
    case 'heading-2':
      return { kind: 'heading', level: 2 };
    case 'heading-3':
      return { kind: 'heading', level: 3 };
    case 'bullet':
      return { kind: 'bullet', level: undefined };
    case 'numbered':
      return { kind: 'numbered', level: undefined };
    default:
      return { kind: 'paragraph', level: undefined };
  }
}

function placeholderForBlock(block: DocxBlock): string {
  if (block.kind === 'heading') {
    return `Heading ${block.level ?? 1}`;
  }
  if (block.kind === 'bullet' || block.kind === 'numbered') {
    return 'List item';
  }
  return 'Write something';
}

function blockEditableClasses(block: DocxBlock): string {
  const classes = ['docx-block-text', `docx-block-text--${block.kind}`];
  if (block.kind === 'heading') {
    classes.push(`docx-block-text--h${block.level ?? 1}`);
  }
  if (block.bold) {
    classes.push('is-bold');
  }
  if (block.italic) {
    classes.push('is-italic');
  }
  return classes.join(' ');
}

export function DocxEditor({
  title,
  state,
  defaultState,
  onStateChange,
  readOnly = false,
}: DocxEditorProps) {
  const [innerState, setInnerState] = useState<DocxDocumentState>(
    () => state ?? defaultState ?? createDemoDocxState(),
  );
  const stateRef = useRef(innerState);
  stateRef.current = innerState;

  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);

  useEffect(() => {
    if (state) {
      stateRef.current = state;
      setInnerState(state);
    }
  }, [state]);

  const commitState = (next: DocxDocumentState) => {
    stateRef.current = next;
    setInnerState(next);
    onStateChange?.(next);
  };

  const updateBlocks = (mutate: (blocks: DocxBlock[]) => DocxBlock[]) => {
    const current = stateRef.current;
    commitState({ ...current, blocks: mutate(current.blocks) });
  };

  const updateBlock = (blockId: string, patch: Partial<DocxBlock>) => {
    updateBlocks((blocks) =>
      blocks.map((block) => (block.id === blockId ? { ...block, ...patch } : block)),
    );
  };

  const addBlockAfter = (afterId: string | null, kind: DocxBlockKind = 'paragraph') => {
    if (readOnly) {
      return;
    }
    const current = stateRef.current;
    const newBlock: DocxBlock = { id: createDemoId('block'), kind, text: '' };
    const anchorIndex = afterId
      ? current.blocks.findIndex((block) => block.id === afterId)
      : current.blocks.length - 1;
    const insertIndex = anchorIndex >= 0 ? anchorIndex + 1 : current.blocks.length;
    const blocks = [...current.blocks];
    blocks.splice(insertIndex, 0, newBlock);
    commitState({ ...current, blocks });
    setFocusedBlockId(newBlock.id);
    setPendingFocusId(newBlock.id);
  };

  const deleteBlock = (blockId: string) => {
    if (readOnly) {
      return;
    }
    const current = stateRef.current;
    const index = current.blocks.findIndex((block) => block.id === blockId);
    const remaining = current.blocks.filter((block) => block.id !== blockId);
    if (remaining.length === 0) {
      const replacement: DocxBlock = { id: createDemoId('block'), kind: 'paragraph', text: '' };
      commitState({ ...current, blocks: [replacement] });
      setFocusedBlockId(replacement.id);
      setPendingFocusId(replacement.id);
      return;
    }
    const nextFocus = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
    commitState({ ...current, blocks: remaining });
    setFocusedBlockId(nextFocus.id);
    setPendingFocusId(nextFocus.id);
  };

  const moveBlock = (blockId: string, direction: -1 | 1) => {
    if (readOnly) {
      return;
    }
    const current = stateRef.current;
    const index = current.blocks.findIndex((block) => block.id === blockId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= current.blocks.length) {
      return;
    }
    const blocks = [...current.blocks];
    const [moved] = blocks.splice(index, 1);
    blocks.splice(targetIndex, 0, moved);
    commitState({ ...current, blocks });
    setFocusedBlockId(blockId);
    setPendingFocusId(blockId);
  };

  const handleBlockKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    block: DocxBlock,
    blockIndex: number,
  ) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const nextKind: DocxBlockKind = block.kind === 'heading' ? 'paragraph' : block.kind;
      addBlockAfter(block.id, nextKind);
      return;
    }
    if (event.key === 'Backspace' && block.text === '' && !readOnly) {
      const hasPreviousOrNext = innerState.blocks.length > 1 || block.kind !== 'paragraph';
      if (!hasPreviousOrNext) {
        return;
      }
      event.preventDefault();
      if (block.kind !== 'paragraph') {
        updateBlock(block.id, { kind: 'paragraph', level: undefined });
        return;
      }
      if (innerState.blocks.length > 1 && blockIndex >= 0) {
        deleteBlock(block.id);
      }
    }
  };

  const blocks = innerState.blocks;
  const focusedBlock = blocks.find((block) => block.id === focusedBlockId) ?? null;

  const numbering: number[] = [];
  let numberedRun = 0;
  for (const block of blocks) {
    if (block.kind === 'numbered') {
      numberedRun += 1;
      numbering.push(numberedRun);
    } else {
      numberedRun = 0;
      numbering.push(0);
    }
  }

  const updateTitle = (nextTitle: string) => {
    if (readOnly) {
      return;
    }
    commitState({ ...stateRef.current, title: nextTitle });
  };

  return (
    <section className="office-canvas docx-canvas" aria-label={title ?? 'Document'}>
      <header className="office-canvas-header">
        <span className="office-canvas-title">{title ?? 'Document'}</span>
        <input
          className="office-title-input"
          aria-label="Document title"
          value={innerState.title}
          placeholder="Untitled document"
          readOnly={readOnly}
          onChange={(event) => updateTitle(event.target.value)}
        />
      </header>

      <div className="docx-toolbar" role="toolbar" aria-label="Document formatting">
        <select
          className="office-select"
          aria-label="Paragraph style"
          disabled={readOnly || !focusedBlock}
          value={styleChoiceForBlock(focusedBlock)}
          onChange={(event) => {
            if (focusedBlock) {
              updateBlock(focusedBlock.id, patchForStyleChoice(event.target.value as BlockStyleChoice));
            }
          }}
        >
          {!focusedBlock ? <option value="paragraph">Style</option> : null}
          <option value="paragraph">Normal</option>
          <option value="heading-1">Heading 1</option>
          <option value="heading-2">Heading 2</option>
          <option value="heading-3">Heading 3</option>
          <option value="bullet">Bulleted list</option>
          <option value="numbered">Numbered list</option>
        </select>
        <button
          type="button"
          className={
            focusedBlock?.bold
              ? 'office-button office-button--toggle is-active'
              : 'office-button office-button--toggle'
          }
          aria-label="Bold"
          aria-pressed={Boolean(focusedBlock?.bold)}
          disabled={readOnly || !focusedBlock}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => focusedBlock && updateBlock(focusedBlock.id, { bold: !focusedBlock.bold })}
        >
          B
        </button>
        <button
          type="button"
          className={
            focusedBlock?.italic
              ? 'office-button office-button--toggle is-active'
              : 'office-button office-button--toggle'
          }
          aria-label="Italic"
          aria-pressed={Boolean(focusedBlock?.italic)}
          disabled={readOnly || !focusedBlock}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            focusedBlock && updateBlock(focusedBlock.id, { italic: !focusedBlock.italic })
          }
        >
          I
        </button>
        <button
          type="button"
          className="office-button"
          disabled={readOnly || !focusedBlock}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (focusedBlock) {
              updateBlock(focusedBlock.id, {
                kind: 'paragraph',
                level: undefined,
                bold: false,
                italic: false,
              });
            }
          }}
        >
          Clear formatting
        </button>
        <button
          type="button"
          className="office-button"
          disabled={readOnly}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => addBlockAfter(focusedBlock ? focusedBlock.id : null, 'paragraph')}
        >
          Add block
        </button>
      </div>

      <div className="docx-page">
        <div className="docx-blocks">
          {blocks.map((block, index) => {
            const isHeading = block.kind === 'heading';
            const isList = block.kind === 'bullet' || block.kind === 'numbered';
            const rowClasses = [
              'docx-block-row',
              `docx-block-row--${block.kind}`,
              isHeading ? `docx-block-row--h${block.level ?? 1}` : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div key={block.id} className={rowClasses}>
                {isList ? (
                  <span className="docx-list-marker" aria-hidden="true">
                    {block.kind === 'bullet' ? '•' : `${numbering[index]}.`}
                  </span>
                ) : null}
                <EditableTextBlock
                  text={block.text}
                  placeholder={placeholderForBlock(block)}
                  className={blockEditableClasses(block)}
                  ariaLabel={`${block.kind} block ${index + 1}`}
                  readOnly={readOnly}
                  autoFocus={pendingFocusId === block.id}
                  onChange={(text) => updateBlock(block.id, { text })}
                  onFocus={() => {
                    setFocusedBlockId(block.id);
                    setPendingFocusId((current) => (current === block.id ? null : current));
                  }}
                  onKeyDown={(event) => handleBlockKeyDown(event, block, index)}
                />
                <div className="docx-block-actions">
                  <button
                    type="button"
                    className="docx-block-action"
                    aria-label="Move block up"
                    disabled={readOnly || index === 0}
                    onClick={() => moveBlock(block.id, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="docx-block-action"
                    aria-label="Move block down"
                    disabled={readOnly || index === blocks.length - 1}
                    onClick={() => moveBlock(block.id, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="docx-block-action"
                    aria-label="Delete block"
                    disabled={readOnly}
                    onClick={() => deleteBlock(block.id)}
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
