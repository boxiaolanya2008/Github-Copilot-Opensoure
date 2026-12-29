import { createParagraph } from './documentModel';
import type { ExcelArtifact, OfficeArtifact, OfficeKind, PowerPointArtifact, WordArtifact } from './types';

const BLANK_ROW_COUNT = 60;
const BLANK_COLUMN_COUNT = 16;
const BLANK_SLIDE_WIDTH = 960;
const BLANK_SLIDE_HEIGHT = 540;

export function createBlankArtifact(type: 'excel'): ExcelArtifact;
export function createBlankArtifact(type: 'word'): WordArtifact;
export function createBlankArtifact(type: 'powerpoint'): PowerPointArtifact;
export function createBlankArtifact(type: OfficeKind): OfficeArtifact;
export function createBlankArtifact(type: OfficeKind): OfficeArtifact {
  const id = `blank-${type}`;
  if (type === 'excel') {
    return {
      id,
      kind: 'excel',
      title: 'Untitled workbook',
      metadata: {},
      workbook: {
        id,
        name: 'Untitled workbook',
        sheets: [
          {
            id: `${id}-sheet-1`,
            name: 'Sheet1',
            rowCount: BLANK_ROW_COUNT,
            columnCount: BLANK_COLUMN_COUNT,
            cells: {},
          },
        ],
      },
    };
  }
  if (type === 'word') {
    return {
      id,
      kind: 'word',
      title: 'Untitled document',
      metadata: {},
      document: {
        id,
        blocks: [createParagraph('')],
      },
    };
  }
  return {
    id,
    kind: 'powerpoint',
    title: 'Untitled presentation',
    metadata: {},
    deck: {
      id,
      title: 'Untitled presentation',
      widthPx: BLANK_SLIDE_WIDTH,
      heightPx: BLANK_SLIDE_HEIGHT,
      slides: [
        {
          id: `${id}-slide-1`,
          index: 0,
          background: '#FFFFFF',
          shapes: [],
        },
      ],
    },
  };
}
