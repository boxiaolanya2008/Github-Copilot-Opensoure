import type { Account } from './types';

export function createAccountsMock(): Account[] {
  return [
    {
      id: 'acc_octocat',
      kind: 'github',
      login: 'octocat',
      name: 'The Octocat',
      host: 'github.com',
      avatarUrl: 'https://github.com/octocat.png?size=80',
      secondaryLabel: 'octocat@github.com',
      isDefault: true,
      createdAt: '2026-01-12T09:00:00.000Z',
      copilotAccess: true,
      copilotCapable: true,
      isCurrentAppToken: true,
      noodlesAuthorized: true,
    },
    {
      id: 'acc_mona',
      kind: 'github',
      login: 'mona',
      name: 'Mona Lisa',
      host: 'github.com',
      avatarUrl: 'https://github.com/mona.png?size=80',
      secondaryLabel: 'mona@github.com',
      isDefault: false,
      createdAt: '2026-02-03T10:30:00.000Z',
      copilotAccess: true,
      copilotCapable: true,
      isCurrentAppToken: false,
      noodlesAuthorized: true,
    },
  ];
}
