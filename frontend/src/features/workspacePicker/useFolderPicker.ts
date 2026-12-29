import { useCallback, useRef, useState } from 'react';
import { errorMessage, pickLocalFolder } from './api';
import { WORKSPACE_PICKER_STRINGS as STRINGS } from './strings';

export interface UseFolderPickerOptions {
  onPicked: (path: string) => void | Promise<void>;
  onFallback: () => void | Promise<void>;
  title?: string;
  initialPath?: string | null;
}

export interface FolderPickerController {
  picking: boolean;
  opening: boolean;
  busy: boolean;
  error: string | null;
  pickFolder: () => Promise<void>;
  clearError: () => void;
}

export function useFolderPicker(options: UseFolderPickerOptions): FolderPickerController {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const busyRef = useRef(false);
  const [picking, setPicking] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const fallBackToDirectoryBrowser = useCallback(async () => {
    setError(STRINGS.folderPickerUnavailable);
    try {
      await optionsRef.current.onFallback();
    } catch (fallbackError) {
      setError(errorMessage(fallbackError));
    }
  }, []);

  const pickFolder = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError(null);
    setPicking(true);

    let result;
    try {
      result = await pickLocalFolder({
        title: optionsRef.current.title ?? STRINGS.selectFolderTitle,
        initialPath: optionsRef.current.initialPath ?? undefined,
      });
    } catch {
      setPicking(false);
      await fallBackToDirectoryBrowser();
      busyRef.current = false;
      return;
    }
    setPicking(false);

    if (result.error) {
      await fallBackToDirectoryBrowser();
      busyRef.current = false;
      return;
    }
    if (result.cancelled || !result.path) {
      busyRef.current = false;
      return;
    }

    setOpening(true);
    try {
      await optionsRef.current.onPicked(result.path);
    } catch (openError) {
      setError(errorMessage(openError));
    } finally {
      setOpening(false);
      busyRef.current = false;
    }
  }, [fallBackToDirectoryBrowser]);

  return {
    picking,
    opening,
    busy: picking || opening,
    error,
    pickFolder,
    clearError,
  };
}
