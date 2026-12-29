import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WS_PORT,
  DEFAULT_WS_TOKEN,
  MISSING_WS_PARAMS_MESSAGE,
  RECONNECT_BASE_DELAY_MS,
  RECONNECT_MAX_DELAY_MS,
  RESPONSE_FRAME_TYPE,
  RPC_TIMEOUT_MS,
  SERVER_HELLO_EVENT,
  WS_CLOSE_CODE_UNAUTHORIZED,
  WS_ERROR_CODES,
  WS_QUERY_PARAMS,
  WS_STORAGE_KEYS,
  WsCommandError,
  WsTimeoutError,
  WsTransportUnavailableError,
  isFailure,
} from '../shared/src/protocol';

describe('protocol constants', () => {
  it('exposes the documented default endpoint values', () => {
    expect(DEFAULT_WS_PORT).toBe(7801);
    expect(DEFAULT_WS_TOKEN).toBe('dev-token');
    expect(RPC_TIMEOUT_MS).toBe(30000);
    expect(WS_CLOSE_CODE_UNAUTHORIZED).toBe(4401);
  });

  it('uses snake_case wire error codes', () => {
    for (const value of Object.values(WS_ERROR_CODES)) {
      expect(value).toMatch(/^[a-z][a-z0-9_]*$/);
    }
    expect(WS_ERROR_CODES.unauthorized).toBe('unauthorized');
    expect(WS_ERROR_CODES.unknownCommand).toBe('unknown_command');
    expect(WS_ERROR_CODES.badRequest).toBe('bad_request');
  });

  it('keeps browser-mode query and storage keys compatible', () => {
    expect(WS_QUERY_PARAMS).toEqual({
      port: 'ws_port',
      token: 'ws_token',
      url: 'ws_url',
      requesterId: 'requester_id',
      sessionChannels: 'session_channels',
    });
    expect(WS_STORAGE_KEYS.port).toBe('copilot:browser-websocket-port');
    expect(WS_STORAGE_KEYS.token).toBe('copilot:browser-websocket-token');
    expect(MISSING_WS_PARAMS_MESSAGE).toContain('?ws_port=PORT&ws_token=TOKEN');
  });

  it('matches the original backoff and frame-type constants', () => {
    expect(RECONNECT_BASE_DELAY_MS).toBe(3000);
    expect(RECONNECT_MAX_DELAY_MS).toBe(15000);
    expect(RESPONSE_FRAME_TYPE).toBe('command_result');
    expect(SERVER_HELLO_EVENT).toBe('server_hello');
    expect(WS_QUERY_PARAMS.requesterId).toBe('requester_id');
    expect(WS_QUERY_PARAMS.sessionChannels).toBe('session_channels');
    expect(WS_STORAGE_KEYS.requesterId).toBe('copilot:websocket-requester-id');
  });
});

describe('isFailure', () => {
  it('recognises failure envelopes', () => {
    expect(
      isFailure({ type: RESPONSE_FRAME_TYPE, request_id: '1', error: 'boom', error_code: 'unknown_command', data: null }),
    ).toBe(true);
  });

  it('rejects success envelopes and empty errors', () => {
    expect(isFailure({ request_id: '1', data: { ok: true } })).toBe(false);
    expect(isFailure({ request_id: '1', error: '' })).toBe(false);
  });
});

describe('error classes', () => {
  it('WsCommandError carries code, publicError and data', () => {
    const err = new WsCommandError('bad', { code: 'bad_request', publicError: { field: 'x' }, data: { a: 1 } });
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('WsCommandError');
    expect(err.message).toBe('bad');
    expect(err.code).toBe('bad_request');
    expect(err.publicError).toEqual({ field: 'x' });
    expect(err.data).toEqual({ a: 1 });
  });

  it('WsCommandError defaults publicError to null', () => {
    const err = new WsCommandError('nope');
    expect(err.code).toBeUndefined();
    expect(err.publicError).toBeNull();
  });

  it('WsTimeoutError includes command and timeout', () => {
    const err = new WsTimeoutError('list_sessions', 1234);
    expect(err.name).toBe('WsTimeoutError');
    expect(err.command).toBe('list_sessions');
    expect(err.timeoutMs).toBe(1234);
    expect(err.message).toContain('list_sessions');
    expect(err.message).toContain('1234');
  });

  it('WsTransportUnavailableError has a default message', () => {
    const err = new WsTransportUnavailableError();
    expect(err.name).toBe('WsTransportUnavailableError');
    expect(err.message.length).toBeGreaterThan(0);
    expect(new WsTransportUnavailableError('custom').message).toBe('custom');
  });
});
