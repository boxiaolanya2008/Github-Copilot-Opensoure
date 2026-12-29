export type ManagedSettingsStatus = 'loading' | 'ready' | 'empty' | 'unsupported' | 'error';

export interface ManagedSettingRow {
  key: string;
  label: string;
  value: string;
  note?: string;
}

export interface ManagedSettingsSource {
  label: string;
  description?: string;
  url?: string;
}

export interface ManagedSettingsSnapshot {
  status: ManagedSettingsStatus;
  rows: ManagedSettingRow[];
  sources?: ManagedSettingsSource[];
  notice?: string;
  diagnostic?: unknown;
}

export const EMPTY_MANAGED_SETTINGS: ManagedSettingsSnapshot = {
  status: 'empty',
  rows: [],
  sources: [],
};

export const MANAGED_SETTING_KEYS = [
  'default_model',
  'reasoning_effort',
  'context_window',
  'auto_routing',
  'tool_approval',
  'always_ask_rules',
  'remote_control',
  'mcp_allowlist',
  'plugin_marketplaces',
  'approved_organizations',
  'sandbox_fail_closed',
  'enterprise_cloud_domains',
] as const;

export type ManagedSettingKey = (typeof MANAGED_SETTING_KEYS)[number];
