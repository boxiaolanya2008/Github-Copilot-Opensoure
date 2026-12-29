import { useCallback, useEffect, useRef, useState } from 'react';
import { detectFileLanguage, type FileLanguageId } from '@shared/domain/files';
import { errorMessage, readWorkspaceFile, writeWorkspaceFile } from './workspaceFiles';

export type FileSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface LoadedWorkspaceFile {
  content: string;
  size: number;
  binary: boolean;
  truncated: boolean;
  language: FileLanguageId;
}

export interface UseWorkspaceFileOptions {
  workspaceId?: string | null;
  path: string;
  enabled: boolean;
}

export interface UseWorkspaceFileResult {
  file: LoadedWorkspaceFile | null;
  loading: boolean;
  loadError: string | null;
  reload: () => void;
  saving: boolean;
  saveStatus: FileSaveStatus;
  saveError: string | null;
  save: (content: string) => Promise<boolean>;
  resetSaveStatus: () => void;
}

const SAVED_FEEDBACK_MS = 2500;

export function useWorkspaceFile({ workspaceId, path, enabled }: UseWorkspaceFileOptions): UseWorkspaceFileResult {
  const [file, setFile] = useState<LoadedWorkspaceFile | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<FileSaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    },
    [],
  );

  useEffect(() => {
    setSaveStatus('idle');
    setSaveError(null);
    if (!enabled || !workspaceId || !path) {
      setFile(null);
      setLoading(false);
      setLoadError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setFile(null);
    readWorkspaceFile(workspaceId, path)
      .then((result) => {
        if (cancelled) return;
        setFile({
          content: result.content,
          size: result.size,
          binary: result.binary,
          truncated: result.truncated,
          language: result.language,
        });
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(errorMessage(error));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, workspaceId, path, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const resetSaveStatus = useCallback(() => {
    if (savedTimer.current) {
      clearTimeout(savedTimer.current);
      savedTimer.current = null;
    }
    setSaveStatus('idle');
    setSaveError(null);
  }, []);

  const save = useCallback(
    async (content: string): Promise<boolean> => {
      if (!workspaceId) {
        setSaveStatus('error');
        setSaveError('Select a workspace before saving.');
        return false;
      }
      if (savedTimer.current) {
        clearTimeout(savedTimer.current);
        savedTimer.current = null;
      }
      setSaving(true);
      setSaveStatus('saving');
      setSaveError(null);
      try {
        const result = await writeWorkspaceFile(workspaceId, path, content);
        setFile((previous) => ({
          content,
          size: result.size,
          binary: false,
          truncated: previous?.truncated ?? false,
          language: previous?.language ?? detectFileLanguage(path),
        }));
        setSaving(false);
        setSaveStatus('saved');
        savedTimer.current = setTimeout(() => {
          savedTimer.current = null;
          setSaveStatus('idle');
        }, SAVED_FEEDBACK_MS);
        return true;
      } catch (error) {
        setSaving(false);
        setSaveStatus('error');
        setSaveError(errorMessage(error));
        return false;
      }
    },
    [workspaceId, path],
  );

  return { file, loading, loadError, reload, saving, saveStatus, saveError, save, resetSaveStatus };
}
