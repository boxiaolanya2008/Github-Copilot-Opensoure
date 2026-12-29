export type ModelProvider =
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'xai'
  | 'moonshot'
  | 'microsoft'
  | 'github';

export interface EngineModelOption {
  id: string;
  name: string;
  provider: ModelProvider;
  description: string;
}

export const DEFAULT_ENGINE_MODEL_ID = 'gpt-5.6-sol';

export const MODEL_CATALOG: readonly EngineModelOption[] = [
  {
    id: 'auto',
    name: 'Auto',
    provider: 'github',
    description: 'Automatically picks the best available model for the task',
  },
  {
    id: 'gpt-5.6-sol',
    name: 'GPT-5.6 Sol',
    provider: 'openai',
    description: 'Flagship reasoning model for complex refactors and multi-file changes',
  },
  {
    id: 'gpt-5.6-sol-fast',
    name: 'GPT-5.6 Sol Fast',
    provider: 'openai',
    description: 'Faster responses for iterative edits and quick follow-ups',
  },
  {
    id: 'gpt-5.6-terra',
    name: 'GPT-5.6 Terra',
    provider: 'openai',
    description: 'Balanced model for everyday coding tasks',
  },
  {
    id: 'gpt-5.6-luna',
    name: 'GPT-5.6 Luna',
    provider: 'openai',
    description: 'Lightweight model for quick questions and short snippets',
  },
  {
    id: 'gpt-5.5',
    name: 'GPT-5.5',
    provider: 'openai',
    description: 'Deep reasoning for planning and refactors',
  },
  {
    id: 'gpt-5.4',
    name: 'GPT-5.4',
    provider: 'openai',
    description: 'General purpose coding assistant',
  },
  {
    id: 'gpt-5.3-codex',
    name: 'GPT-5.3 Codex',
    provider: 'openai',
    description: 'Code-specialized model for repository-wide changes',
  },
  {
    id: 'gpt-5-mini',
    name: 'GPT-5 mini',
    provider: 'openai',
    description: 'Fast answers for small edits',
  },
  {
    id: 'o6-s',
    name: 'o6-s',
    provider: 'openai',
    description: 'Quick reasoning on focused tasks',
  },
  {
    id: 'claude-opus-5',
    name: 'Claude Opus 5',
    provider: 'anthropic',
    description: 'Most capable Claude model for hard engineering problems',
  },
  {
    id: 'claude-opus-4.8',
    name: 'Claude Opus 4.8',
    provider: 'anthropic',
    description: 'Strong reasoning and long-context code review',
  },
  {
    id: 'claude-opus-4.7',
    name: 'Claude Opus 4.7',
    provider: 'anthropic',
    description: 'Careful analysis for large and risky changes',
  },
  {
    id: 'claude-sonnet-4.6',
    name: 'Claude Sonnet 4.6',
    provider: 'anthropic',
    description: 'Balanced coding and review',
  },
  {
    id: 'claude-haiku-4-5',
    name: 'Claude Haiku 4.5',
    provider: 'anthropic',
    description: 'Low-latency assistant for small tasks',
  },
  {
    id: 'gemini-3.6-flash',
    name: 'Gemini 3.6 Flash',
    provider: 'google',
    description: 'Fast multimodal model for broad code questions',
  },
  {
    id: 'gemini-3.5-flash',
    name: 'Gemini 3.5 Flash',
    provider: 'google',
    description: 'Fast responses with a large context window',
  },
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    provider: 'google',
    description: 'Frontier preview model for experimentation',
  },
  {
    id: 'grok-4',
    name: 'Grok 4',
    provider: 'xai',
    description: 'Reasoning model with broad general knowledge',
  },
  {
    id: 'kimi-k3',
    name: 'Kimi K3',
    provider: 'moonshot',
    description: 'Long-context model for reading large codebases',
  },
];

export function providerForModel(modelId: string): ModelProvider {
  if (modelId === 'auto') return 'github';
  if (modelId.startsWith('claude-')) return 'anthropic';
  if (modelId.startsWith('gpt-') || /^o\d+(-|$)/.test(modelId)) return 'openai';
  if (modelId.startsWith('gemini-')) return 'google';
  if (modelId.startsWith('grok-')) return 'xai';
  if (modelId.startsWith('kimi-') || modelId.startsWith('moonshot-')) return 'moonshot';
  if (modelId.startsWith('mai-')) return 'microsoft';
  return 'github';
}

export function listEngineModels(): EngineModelOption[] {
  return MODEL_CATALOG.map((model) => ({ ...model }));
}
