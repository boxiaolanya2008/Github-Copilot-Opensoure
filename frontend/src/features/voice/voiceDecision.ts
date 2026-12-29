import { VOICE_DECISION_VALUES, type VoiceDecisionKind } from '@shared/domain/voice';

const VOICE_DECISION_ATTRIBUTE = 'data-voice-decision';
const VOICE_REQUEST_ATTRIBUTE = 'data-voice-request';

export function voiceDecisionAttributes(kind: VoiceDecisionKind): Record<string, string> {
  return { [VOICE_DECISION_ATTRIBUTE]: kind };
}

export function readVoiceDecision(element: Element): VoiceDecisionKind | null {
  const value = element.getAttribute(VOICE_DECISION_ATTRIBUTE);
  return VOICE_DECISION_VALUES.find((candidate) => candidate === value) ?? null;
}

export function readVoiceRequestId(element: Element): string | null {
  return element.getAttribute(VOICE_REQUEST_ATTRIBUTE) || null;
}

export const VOICE_DECISION_ATTR = VOICE_DECISION_ATTRIBUTE;
export const VOICE_REQUEST_ATTR = VOICE_REQUEST_ATTRIBUTE;
