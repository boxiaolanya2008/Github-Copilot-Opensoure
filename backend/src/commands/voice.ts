import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_VOICE_MODEL_ALIAS,
  RpcError,
  VOICE_MODELS,
  createSimulatedTranscript,
  type VoiceHistoryEntry,
  type VoiceHistoryParams,
  type VoiceHistoryResult,
  type VoiceListModelsResult,
  type VoiceRecordingMode,
  type VoiceSession,
  type VoiceStateEvent,
  type VoiceStartSessionParams,
  type VoiceStartSessionResult,
  type VoiceStopSessionParams,
  type VoiceStopSessionResult,
  type VoiceTranscribeParams,
  type VoiceTranscribeResult,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';

export interface VoiceCommandDeps {
  db?: DatabaseSync;
}

const MAX_HISTORY_LIMIT = 100;
const DEFAULT_HISTORY_LIMIT = 25;

function isRecordingMode(value: unknown): value is VoiceRecordingMode {
  return value === 'push_to_talk' || value === 'toggle';
}

function requireSessionId(params: unknown, method: string): string {
  const sessionId = (params as { sessionId?: unknown } | null | undefined)?.sessionId;
  if (typeof sessionId !== 'string' || sessionId.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', `${method} requires a non-empty sessionId`);
  }
  return sessionId;
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const db = (deps as VoiceCommandDeps | undefined)?.db;
  const sessions = new Map<string, VoiceSession>();
  const memoryHistory: VoiceHistoryEntry[] = [];
  let transcriptSequence = 0;

  if (db) {
    db.exec(
      `CREATE TABLE IF NOT EXISTS voice_history (
        id TEXT PRIMARY KEY,
        session_id TEXT,
        text TEXT NOT NULL,
        confidence REAL NOT NULL,
        model_alias TEXT NOT NULL,
        mode TEXT NOT NULL,
        source TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
    );
  }

  const saveHistory = (entry: VoiceHistoryEntry, sessionId: string): void => {
    if (!db) {
      memoryHistory.unshift(entry);
      if (memoryHistory.length > MAX_HISTORY_LIMIT) memoryHistory.length = MAX_HISTORY_LIMIT;
      return;
    }
    db.prepare(
      'INSERT INTO voice_history (id, session_id, text, confidence, model_alias, mode, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(entry.id, sessionId, entry.text, entry.confidence, entry.modelAlias, entry.mode, entry.source, entry.createdAt);
  };

  const readHistory = (limit: number): VoiceHistoryEntry[] => {
    if (!db) return memoryHistory.slice(0, limit);
    const rows = db
      .prepare(
        'SELECT id, text, confidence, model_alias, mode, source, created_at FROM voice_history ORDER BY created_at DESC, rowid DESC LIMIT ?',
      )
      .all(limit) as {
      id: string;
      text: string;
      confidence: number;
      model_alias: string;
      mode: string;
      source: string;
      created_at: string;
    }[];
    return rows.map((row) => ({
      id: row.id,
      text: row.text,
      confidence: row.confidence,
      modelAlias: row.model_alias,
      mode: isRecordingMode(row.mode) ? row.mode : 'push_to_talk',
      source: row.source === 'browser' ? 'browser' : 'simulated',
      createdAt: row.created_at,
    }));
  };

  const emitState = (registryContext: { broadcast: (method: string, params?: unknown) => void }, event: VoiceStateEvent): void => {
    registryContext.broadcast('voice.state', event);
  };

  registry.register<VoiceStartSessionParams | undefined, VoiceStartSessionResult>('voice.startSession', (params, ctx) => {
    const mode = params?.mode;
    if (mode !== undefined && !isRecordingMode(mode)) {
      throw new RpcError('BAD_REQUEST', `Unsupported voice recording mode: ${String(mode)}`);
    }
    const sessionId = `voice-${randomUUID().slice(0, 8)}`;
    const session: VoiceSession = {
      sessionId,
      status: 'listening',
      mode: mode ?? 'push_to_talk',
      modelAlias: DEFAULT_VOICE_MODEL_ALIAS,
      startedAt: new Date().toISOString(),
      endedAt: null,
    };
    sessions.set(sessionId, session);
    emitState(ctx, { status: 'listening', sessionId });
    return { sessionId, status: 'listening' };
  });

  registry.register<VoiceStopSessionParams, VoiceStopSessionResult>('voice.stopSession', (params, ctx) => {
    const sessionId = requireSessionId(params, 'voice.stopSession');
    const session = sessions.get(sessionId);
    if (session) {
      session.endedAt = new Date().toISOString();
      if (session.status !== 'idle') {
        session.status = 'idle';
        emitState(ctx, { status: 'idle', sessionId });
      }
    } else {
      emitState(ctx, { status: 'idle', sessionId });
    }
    return { sessionId, status: 'idle' };
  });

  registry.register<VoiceTranscribeParams, VoiceTranscribeResult>('voice.transcribe', (params, ctx) => {
    const sessionId = requireSessionId(params, 'voice.transcribe');
    const session = sessions.get(sessionId);
    if (!session) {
      throw new RpcError('NOT_FOUND', `Voice session not found: ${sessionId}`);
    }
    if (session.status !== 'listening') {
      throw new RpcError('CONFLICT', `Voice session ${sessionId} is ${session.status}, not listening`);
    }
    session.status = 'transcribing';
    emitState(ctx, { status: 'transcribing', sessionId });

    const audioHint = typeof params.audioHint === 'string' ? params.audioHint : undefined;
    const { text, confidence } = createSimulatedTranscript(audioHint, transcriptSequence++);
    session.status = 'result';
    session.endedAt = session.endedAt ?? new Date().toISOString();

    const entry: VoiceHistoryEntry = {
      id: `voice-dictation-${randomUUID().slice(0, 8)}`,
      text,
      confidence,
      modelAlias: session.modelAlias,
      mode: session.mode,
      source: 'simulated',
      createdAt: new Date().toISOString(),
    };
    saveHistory(entry, sessionId);

    emitState(ctx, { status: 'result', sessionId, text });
    return { text, confidence };
  });

  registry.register<Record<string, never> | undefined, VoiceListModelsResult>('voice.listModels', () => ({
    models: VOICE_MODELS.map((model) => ({ ...model })),
    selectedModel: DEFAULT_VOICE_MODEL_ALIAS,
  }));

  registry.register<VoiceHistoryParams | undefined, VoiceHistoryResult>('voice.history', (params) => {
    const requested = typeof params?.limit === 'number' && Number.isFinite(params.limit) ? Math.trunc(params.limit) : DEFAULT_HISTORY_LIMIT;
    const limit = Math.min(MAX_HISTORY_LIMIT, Math.max(1, requested));
    return { entries: readHistory(limit) };
  });
}
