import { DocxEditor } from './DocxEditor';
import { PptxSlideCanvas } from './PptxSlideCanvas';
import { SpreadsheetCanvas } from './SpreadsheetCanvas';
import { WordEditor } from './WordEditor';
import type { OfficeCanvasHostProps } from './types';

export function OfficeCanvasHost(props: OfficeCanvasHostProps) {
  const { title, readOnly } = props;

  switch (props.kind) {
    case 'spreadsheet':
      return (
        <SpreadsheetCanvas
          title={title}
          state={props.state}
          onStateChange={props.onStateChange}
          readOnly={readOnly}
        />
      );
    case 'pptx':
      return (
        <PptxSlideCanvas
          title={title}
          state={props.state}
          onStateChange={props.onStateChange}
          readOnly={readOnly}
        />
      );
    case 'docx':
      return (
        <DocxEditor
          title={title}
          state={props.state}
          onStateChange={props.onStateChange}
          readOnly={readOnly}
        />
      );
    case 'word':
      return (
        <WordEditor
          title={title}
          state={props.state}
          onStateChange={props.onStateChange}
          readOnly={readOnly}
        />
      );
    default:
      return null;
  }
}
