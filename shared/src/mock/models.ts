import type { MockModel } from './types';

interface ModelSeed {
  id: string;
  name: string;
  providerId: string;
  providerName: string;
  vendor: string;
  iconBase: string;
  contextWindow: number;
  maxOutputTokens: number;
  input: number;
  output: number;
  cacheRead: number;
  capabilities: MockModel['capabilities'];
  available?: boolean;
}

const OPENAI = { providerId: 'openai', providerName: 'OpenAI', vendor: 'OpenAI', iconBase: 'openai' };
const ANTHROPIC = { providerId: 'anthropic', providerName: 'Anthropic', vendor: 'Anthropic', iconBase: 'anthropic' };
const GOOGLE = { providerId: 'google', providerName: 'Google', vendor: 'Google', iconBase: 'google' };
const XAI = { providerId: 'xai', providerName: 'xAI', vendor: 'xAI', iconBase: 'xai' };
const DEEPSEEK = { providerId: 'deepseek', providerName: 'DeepSeek', vendor: 'DeepSeek', iconBase: 'deepseek' };
const MOONSHOT = { providerId: 'moonshot', providerName: 'Moonshot AI', vendor: 'Moonshot', iconBase: 'moonshot' };
const AZURE = { providerId: 'azure', providerName: 'Azure OpenAI', vendor: 'Microsoft', iconBase: 'azure' };
const GITHUB = { providerId: 'github', providerName: 'GitHub Models', vendor: 'GitHub', iconBase: 'github' };
const OLLAMA = { providerId: 'ollama', providerName: 'Ollama', vendor: 'Local', iconBase: 'ollama' };
const FOUNDRY_LOCAL = { providerId: 'foundry-local', providerName: 'Foundry Local', vendor: 'Microsoft', iconBase: 'foundry-local' };
const MS_FOUNDRY = { providerId: 'microsoft-foundry', providerName: 'Microsoft Foundry', vendor: 'Microsoft', iconBase: 'microsoft-foundry' };
const WINDOWS = { providerId: 'windows', providerName: 'Windows AI', vendor: 'Microsoft', iconBase: 'windows' };

const MODEL_SEEDS: ModelSeed[] = [
  { id: 'gpt-5.5', name: 'GPT-5.5', ...OPENAI, contextWindow: 400000, maxOutputTokens: 64000, input: 1.25, output: 10, cacheRead: 0.125, capabilities: ['tools', 'vision', 'reasoning', 'streaming'] },
  { id: 'gpt-5.4', name: 'GPT-5.4', ...OPENAI, contextWindow: 400000, maxOutputTokens: 32000, input: 1, output: 8, cacheRead: 0.1, capabilities: ['tools', 'vision', 'reasoning', 'streaming'] },
  { id: 'gpt-5.3-codex', name: 'GPT-5.3 Codex', ...OPENAI, contextWindow: 272000, maxOutputTokens: 64000, input: 1.25, output: 10, cacheRead: 0.125, capabilities: ['tools', 'reasoning', 'streaming'] },
  { id: 'o4-mini', name: 'o4-mini', ...OPENAI, contextWindow: 200000, maxOutputTokens: 100000, input: 1.1, output: 4.4, cacheRead: 0.275, capabilities: ['tools', 'vision', 'reasoning', 'streaming'] },
  { id: 'claude-opus-4.6', name: 'Claude Opus 4.6', ...ANTHROPIC, contextWindow: 200000, maxOutputTokens: 64000, input: 15, output: 75, cacheRead: 1.5, capabilities: ['tools', 'vision', 'reasoning', 'streaming'] },
  { id: 'claude-sonnet-4.6', name: 'Claude Sonnet 4.6', ...ANTHROPIC, contextWindow: 200000, maxOutputTokens: 64000, input: 3, output: 15, cacheRead: 0.3, capabilities: ['tools', 'vision', 'reasoning', 'streaming'] },
  { id: 'claude-haiku-4.5', name: 'Claude Haiku 4.5', ...ANTHROPIC, contextWindow: 200000, maxOutputTokens: 32000, input: 1, output: 5, cacheRead: 0.1, capabilities: ['tools', 'vision', 'streaming'] },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', ...GOOGLE, contextWindow: 1048576, maxOutputTokens: 65536, input: 1.25, output: 10, cacheRead: 0.31, capabilities: ['tools', 'vision', 'reasoning', 'streaming'] },
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', ...GOOGLE, contextWindow: 1048576, maxOutputTokens: 65536, input: 0.3, output: 2.5, cacheRead: 0.075, capabilities: ['tools', 'vision', 'streaming'] },
  { id: 'grok-4', name: 'Grok 4', ...XAI, contextWindow: 256000, maxOutputTokens: 32000, input: 3, output: 15, cacheRead: 0.75, capabilities: ['tools', 'vision', 'reasoning', 'streaming'] },
  { id: 'deepseek-v3.2', name: 'DeepSeek V3.2', ...DEEPSEEK, contextWindow: 128000, maxOutputTokens: 16384, input: 0.27, output: 1.1, cacheRead: 0.07, capabilities: ['tools', 'reasoning', 'streaming'] },
  { id: 'deepseek-r1', name: 'DeepSeek R1', ...DEEPSEEK, contextWindow: 128000, maxOutputTokens: 32768, input: 0.55, output: 2.19, cacheRead: 0.14, capabilities: ['reasoning', 'streaming'] },
  { id: 'kimi-k2', name: 'Kimi K2', ...MOONSHOT, contextWindow: 131072, maxOutputTokens: 16384, input: 0.6, output: 2.5, cacheRead: 0.15, capabilities: ['tools', 'streaming'] },
  { id: 'gpt-5.5-azure', name: 'GPT-5.5 (Azure)', ...AZURE, contextWindow: 400000, maxOutputTokens: 64000, input: 1.25, output: 10, cacheRead: 0.125, capabilities: ['tools', 'vision', 'reasoning', 'streaming'] },
  { id: 'gpt-5.3-codex-azure', name: 'GPT-5.3 Codex (Azure)', ...AZURE, contextWindow: 272000, maxOutputTokens: 64000, input: 1.25, output: 10, cacheRead: 0.125, capabilities: ['tools', 'reasoning', 'streaming'] },
  { id: 'gpt-4.1', name: 'GPT-4.1', ...GITHUB, contextWindow: 128000, maxOutputTokens: 16384, input: 0, output: 0, cacheRead: 0, capabilities: ['tools', 'vision', 'streaming'] },
  { id: 'llama-4-maverick', name: 'Llama 4 Maverick', ...OLLAMA, contextWindow: 131072, maxOutputTokens: 8192, input: 0, output: 0, cacheRead: 0, capabilities: ['tools', 'streaming'] },
  { id: 'qwen3-coder', name: 'Qwen3 Coder', ...OLLAMA, contextWindow: 131072, maxOutputTokens: 16384, input: 0, output: 0, cacheRead: 0, capabilities: ['tools', 'streaming'] },
  { id: 'phi-4-mini', name: 'Phi-4 mini', ...FOUNDRY_LOCAL, contextWindow: 128000, maxOutputTokens: 8192, input: 0, output: 0, cacheRead: 0, capabilities: ['tools', 'streaming'] },
  { id: 'mistral-7b-local', name: 'Mistral 7B (Local)', ...FOUNDRY_LOCAL, contextWindow: 32768, maxOutputTokens: 4096, input: 0, output: 0, cacheRead: 0, capabilities: ['streaming'] },
  { id: 'foundry-agent-pro', name: 'Foundry Agent Pro', ...MS_FOUNDRY, contextWindow: 200000, maxOutputTokens: 32000, input: 2, output: 8, cacheRead: 0.5, capabilities: ['tools', 'reasoning', 'streaming'] },
  { id: 'windows-phi-3', name: 'Phi-3 (Windows AI)', ...WINDOWS, contextWindow: 128000, maxOutputTokens: 4096, input: 0, output: 0, cacheRead: 0, capabilities: ['streaming'] },
];

export function createModelsMock(): MockModel[] {
  return MODEL_SEEDS.map((seed) => ({
    id: seed.id,
    name: seed.name,
    providerId: seed.providerId,
    providerName: seed.providerName,
    vendor: seed.vendor,
    family: seed.id.replace(/-\d.*$/, ''),
    icon: `/model-icons/${seed.iconBase}-dark.svg`,
    contextWindow: seed.contextWindow,
    maxOutputTokens: seed.maxOutputTokens,
    pricing: {
      inputPerMillion: seed.input,
      outputPerMillion: seed.output,
      cacheReadPerMillion: seed.cacheRead,
    },
    capabilities: seed.capabilities,
    available: seed.available ?? true,
    default: seed.id === 'gpt-5.5',
  }));
}
