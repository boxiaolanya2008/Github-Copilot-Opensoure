import { openDatabase } from './src/db.ts';
import { CommandRegistry } from './src/registry.ts';
import { registerCommands } from './src/commands/voice.ts';

const db = openDatabase(':memory:');
const registry = new CommandRegistry();
const events: unknown[] = [];
registerCommands(registry, { db, broadcast: (payload) => events.push(payload) });

const ctx = { clientId: 'smoke', send: () => undefined, broadcast: () => undefined };
let failures = 0;
function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) console.log(`ok - ${name}`);
  else {
    failures += 1;
    console.log(`not ok - ${name}`, detail ?? '');
  }
}
async function call(type: string, params: Record<string, unknown> = {}): Promise<unknown> {
  return registry.dispatch(type, params, ctx);
}
async function expectError(type: string, params: Record<string, unknown>, code: string): Promise<void> {
  try {
    await call(type, params);
    check(`${type} rejects (${code})`, false, 'resolved unexpectedly');
  } catch (err) {
    const record = err as { code?: string; message?: string };
    check(`${type} rejects (${code})`, record.code === code, record);
  }
}

check('is_voice_supported is false (no server STT engine)', (await call('is_voice_supported')) === false);
check('list_voice_transcription_models is empty', JSON.stringify(await call('list_voice_transcription_models')) === '[]');
check('voice_list_models is empty', JSON.stringify(await call('voice_list_models')) === '[]');
check('voice_history is empty on fresh db', JSON.stringify(await call('voice_history')) === '[]');
check('list_voice_input_devices is empty (devices are browser-side)', JSON.stringify(await call('list_voice_input_devices')) === '[]');

await expectError('download_voice_transcription_model', { modelId: 'any' }, 'voice_model_not_found');
await expectError('delete_voice_transcription_model', { modelId: 'any' }, 'voice_model_not_found');
await expectError('test_voice_input_device', { inputDeviceId: 'default' }, 'voice_device_test_browser_only');
await expectError('voice_microphone_status', {}, 'voice_microphone_browser_only');
await expectError('request_voice_microphone_access', {}, 'voice_microphone_browser_only');
await expectError('open_voice_microphone_preferences', {}, 'voice_microphone_browser_only');
await expectError('voice_control_decide', { request: { transcript: 'open settings' } }, 'voice_control_unavailable');
await expectError('dispatch_send_to_coordinator', { coordinatorId: 'x', text: 'hi' }, 'dispatch_coordinator_unavailable');

const session = (await call('start_voice_transcription_session', { owner: 'control', language: 'en-US' })) as {
  sessionId: string;
  modelAlias: string | null;
  language: string;
};
check('start session works without a model catalog', typeof session.sessionId === 'string' && session.modelAlias === null);
check('voice_state broadcast reports recording', events.some((event) => (event as { type?: string; recording?: boolean }).type === 'voice_state' && (event as { recording?: boolean }).recording === true));

const emptyTranscribe = (await call('voice_transcribe', { sessionId: session.sessionId, text: '   ' })) as { text: string };
check('empty transcript is not stored', emptyTranscribe.text === '' && ((await call('voice_history')) as unknown[]).length === 0);

const transcribed = (await call('voice_transcribe', { sessionId: session.sessionId, text: 'open  settings', durationMs: 1200 })) as { text: string; isFinal: boolean };
check('real transcript is returned normalized', transcribed.text === 'open settings' && transcribed.isFinal === true);
const history = (await call('voice_history')) as Array<{ text: string; sessionId: string | null; durationMs: number }>;
check('history stores the recognized text', history.length === 1 && history[0].text === 'open settings' && history[0].sessionId === session.sessionId && history[0].durationMs === 1200);

check('stop session works', ((await call('stop_voice_transcription_session', { sessionId: session.sessionId })) as { stopped?: boolean }).stopped === true);
await expectError('stop_voice_transcription_session', { sessionId: session.sessionId }, 'voice_session_not_found');

const navCases: Array<[string, string]> = [
  ['open settings', '/settings'],
  ['Open Settings.', '/settings'],
  ['new session', '/new'],
  ['start a new session', '/new'],
  ['go to pulls', '/pulls'],
  ['please open the pull requests page', '/pulls'],
  ['go to issues', '/issues'],
  ['open my work', '/mywork'],
  ['go home', '/'],
  ['open dashboards', '/spaces'],
  ['open extensions', '/extensions'],
  ['show automations', '/workflows'],
  ['navigate to security alerts', '/security'],
  ['open inbox', '/inbox'],
];
for (const [text, path] of navCases) {
  const action = (await call('dispatch_decide', { coordinatorId: '', text, context: { sessions: [], answerable: [], coordinators: [] } })) as {
    tool?: string;
    path?: string;
  };
  check(`dispatch navigate: "${text}" -> ${path}`, action.tool === 'navigate' && action.path === path, action);
}

const unknown = (await call('dispatch_decide', { coordinatorId: '', text: 'write a song', context: { sessions: [], answerable: [], coordinators: [] } })) as {
  tool?: string;
  text?: string;
};
check('unmatched dispatch text is not fabricated', unknown.tool === 'not_matched' && unknown.text === 'write a song', unknown);

const digest = (await call('dispatch_decide', { coordinatorId: '', text: "what's running", context: { sessions: [], answerable: [], coordinators: [] } })) as { tool?: string };
check('digest command parses', digest.tool === 'get_digest', digest);

const ctxWithData = {
  sessions: [{ id: 's-1', label: 'My Session', status: 'running' }],
  answerable: [{ id: 'a-1', choice: 'Yes', sessionId: 's-1' }],
  coordinators: [{ id: 'c-1', label: 'Alpha' }],
};
const retarget = (await call('dispatch_decide', { coordinatorId: 'c-1', text: 'switch to Alpha', context: ctxWithData })) as { tool?: string; coordinator?: string };
check('retarget parses against provided coordinators', retarget.tool === 'retarget' && retarget.coordinator === 'c-1', retarget);
const openSession = (await call('dispatch_decide', { coordinatorId: 'c-1', text: 'open My Session', context: ctxWithData })) as { tool?: string; id?: string };
check('open session parses against provided sessions', openSession.tool === 'open' && openSession.id === 's-1', openSession);
const answer = (await call('dispatch_decide', { coordinatorId: 'c-1', text: 'choose Yes', context: ctxWithData })) as { tool?: string; sessionId?: string };
check('answer pending parses', answer.tool === 'answer_pending' && answer.sessionId === 's-1', answer);
await expectError('dispatch_decide', { coordinatorId: '', text: '   ', context: ctxWithData }, 'invalid_request');

const settings = (await call('get_voice_settings')) as { settings: { model: string | null }; models: unknown[] };
check('default voice settings have no fake model', settings.settings.model === null && settings.models.length === 0);
await expectError('set_voice_settings', { model: 'fake-model' }, 'voice_model_not_found');
const cleared = (await call('set_voice_settings', { model: null, dictationLanguage: 'en-US' })) as { settings: { model: string | null; dictationLanguage: string } };
check('settings persist real choices', cleared.settings.model === null && cleared.settings.dictationLanguage === 'en-US');

const claim = (await call('dispatch_voice_claim_microphone')) as { leaseId: string | null; active: boolean; granted?: boolean };
check('dispatch voice lease is granted', claim.active === true && !!claim.leaseId && claim.granted === true);
const leaseStatus = (await call('dispatch_voice_lease_status')) as { leaseId: string | null };
check('lease status reflects claim', leaseStatus.leaseId === claim.leaseId);
await call('dispatch_voice_release_microphone', { leaseId: claim.leaseId });
const released = (await call('dispatch_voice_lease_status')) as { active: boolean };
check('lease release clears lease', released.active === false);

check('trace append persists', ((await call('voice_control_append_trace', { line: '{"id":"t1"}' })) as { ok?: boolean }).ok === true);
check('main transcript is empty (no fake transcript)', JSON.stringify(await call('get_main_session_transcript')) === '[]');

console.log(failures === 0 ? 'VOICE SMOKE PASSED' : `VOICE SMOKE FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
