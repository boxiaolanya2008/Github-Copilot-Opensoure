import type {
  DocxDocumentState,
  PptxCanvasState,
  SpreadsheetCanvasState,
  WordDocumentState,
} from './types';

let demoSequence = 0;

export function createDemoId(prefix: string): string {
  demoSequence += 1;
  return `${prefix}-${demoSequence}`;
}

export function createDemoSpreadsheetState(): SpreadsheetCanvasState {
  return {
    activeSheetId: 'sheet-budget',
    sheets: [
      {
        id: 'sheet-budget',
        name: 'Budget',
        rowCount: 14,
        columnCount: 6,
        cells: {
          A1: 'Item',
          B1: 'Category',
          C1: 'Qty',
          D1: 'Unit price',
          E1: 'Total',
          F1: 'Notes',
          A2: 'Design system audit',
          B2: 'Services',
          C2: '2',
          D2: '1200',
          E2: '=C2*D2',
          F2: 'Q3',
          A3: 'Developer seats',
          B3: 'Software',
          C3: '12',
          D3: '19',
          E3: '=C3*D3',
          A4: 'Cloud hosting',
          B4: 'Infrastructure',
          C4: '1',
          D4: '480',
          E4: '=C4*D4',
          A5: 'Support retainer',
          B5: 'Services',
          C5: '3',
          D5: '350',
          E5: '=C5*D5',
          A6: 'Subtotal',
          E6: '=SUM(E2:E5)',
          A7: 'Average line item',
          E7: '=AVERAGE(E2:E5)',
          A8: 'Largest line item',
          E8: '=MAX(E2:E5)',
          A9: 'Smallest line item',
          E9: '=MIN(E2:E5)',
          A10: 'Tax (8%)',
          E10: '=ROUND(E6*0.08,2)',
          A11: 'Grand total',
          E11: '=E6+E10',
          A13: 'Formula tips',
          A14: 'Try =SUM(E2:E5), =AVERAGE(E2:E5), or =IF(E11>5000,"Over budget","On track")',
        },
      },
      {
        id: 'sheet-notes',
        name: 'Notes',
        rowCount: 14,
        columnCount: 6,
        cells: {
          A1: 'Canvas notes',
          A3: 'Double-click a cell to edit in place.',
          A4: 'Start typing on a selected cell to replace its contents.',
          A5: 'Drag a range with Shift+click to see Sum, Average, and Count.',
          A7: 'Supported functions',
          A8: 'SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, PRODUCT, ABS, ROUND, IF, CONCAT',
        },
      },
    ],
  };
}

export function createDemoPptxState(): PptxCanvasState {
  return {
    activeSlideId: 'slide-title',
    slides: [
      {
        id: 'slide-title',
        title: 'Title slide',
        layout: 'title',
        shapes: [
          {
            id: 'shape-title',
            kind: 'title',
            x: 8,
            y: 18,
            width: 84,
            height: 24,
            fontSize: 52,
            bold: true,
            color: '#1f2328',
            text: 'GitHub Copilot Desktop',
            align: 'left',
          },
          {
            id: 'shape-subtitle',
            kind: 'body',
            x: 8,
            y: 46,
            width: 84,
            height: 14,
            fontSize: 24,
            color: '#59636e',
            text: 'Office canvases reconstruction',
            align: 'left',
          },
          {
            id: 'shape-accent',
            kind: 'text',
            x: 8,
            y: 66,
            width: 18,
            height: 2,
            fontSize: 12,
            fill: '#0969da',
            color: 'transparent',
            text: '',
          },
        ],
        notes: 'Welcome slide for the reconstructed deck canvas.',
      },
      {
        id: 'slide-agenda',
        title: 'Agenda',
        layout: 'title-content',
        shapes: [
          {
            id: 'shape-agenda-title',
            kind: 'title',
            x: 8,
            y: 8,
            width: 84,
            height: 14,
            fontSize: 40,
            bold: true,
            color: '#1f2328',
            text: 'Agenda',
            align: 'left',
          },
          {
            id: 'shape-agenda-body',
            kind: 'body',
            x: 8,
            y: 28,
            width: 84,
            height: 56,
            fontSize: 28,
            color: '#1f2328',
            text: 'Spreadsheet canvas\nSlide deck canvas\nDocument editors\nGists and mascot canvas',
            align: 'left',
          },
        ],
        notes: 'Walk through each canvas surface in order.',
      },
      {
        id: 'slide-qa',
        title: 'Q&A',
        layout: 'blank',
        shapes: [
          {
            id: 'shape-qa',
            kind: 'text',
            x: 20,
            y: 38,
            width: 60,
            height: 22,
            fontSize: 48,
            bold: true,
            color: '#0969da',
            text: 'Questions?',
            align: 'center',
          },
        ],
      },
    ],
  };
}

export function createDemoDocxState(): DocxDocumentState {
  return {
    title: 'Project brief',
    blocks: [
      {
        id: 'block-heading',
        kind: 'heading',
        level: 1,
        text: 'Office document canvas',
      },
      {
        id: 'block-intro',
        kind: 'paragraph',
        italic: true,
        text: 'A lightweight reconstruction of the document editor content blocks, built with plain HTML and React.',
      },
      {
        id: 'block-highlights-heading',
        kind: 'heading',
        level: 2,
        text: 'Highlights',
      },
      {
        id: 'block-highlight-1',
        kind: 'bullet',
        text: 'Headings, paragraphs, bulleted lists, and numbered lists',
      },
      {
        id: 'block-highlight-2',
        kind: 'bullet',
        text: 'Per-block bold and italic formatting from the toolbar',
      },
      {
        id: 'block-highlight-3',
        kind: 'bullet',
        text: 'Keyboard-friendly block editing with Enter and Backspace',
      },
      {
        id: 'block-steps-heading',
        kind: 'heading',
        level: 2,
        text: 'Next steps',
      },
      {
        id: 'block-step-1',
        kind: 'numbered',
        text: 'Review the block model with the shared document schema',
      },
      {
        id: 'block-step-2',
        kind: 'numbered',
        text: 'Connect save dispatch to the office word write RPC',
      },
      {
        id: 'block-signoff',
        kind: 'paragraph',
        bold: true,
        text: 'Ship the canvas host across all document kinds.',
      },
    ],
  };
}

export function createDemoWordState(): WordDocumentState {
  return {
    title: 'Release notes',
    author: 'Copilot Desktop',
    paragraphs: [
      {
        id: 'word-heading-1',
        style: 'heading1',
        text: 'Release 0.1',
      },
      {
        id: 'word-intro',
        style: 'normal',
        text: 'This release restores the desktop office surfaces with read and write contracts for spreadsheets, presentations, and documents.',
      },
      {
        id: 'word-heading-2',
        style: 'heading2',
        text: 'What is new',
      },
      {
        id: 'word-body-1',
        style: 'normal',
        text: 'The spreadsheet canvas supports cell editing, range selection, and live formulas such as SUM and AVERAGE.',
      },
      {
        id: 'word-body-2',
        style: 'normal',
        text: 'The presentation canvas renders slide thumbnails, editable text placeholders, and shape arrangement controls.',
      },
      {
        id: 'word-quote',
        style: 'quote',
        text: 'Edits are saved to the working copy while your original file stays untouched.',
      },
      {
        id: 'word-heading-3',
        style: 'heading2',
        text: 'Known gaps',
      },
      {
        id: 'word-body-3',
        style: 'normal',
        text: 'Charts, embedded images, and track changes are not part of the lightweight reconstruction.',
      },
    ],
  };
}
