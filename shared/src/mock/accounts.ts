import { avatarUrl, daysAgo } from './helpers';
import type { MockAccount } from './types';

export function createAccountsMock(): MockAccount[] {
  return [
    {
      id: 'acc-octocat',
      login: 'octocat',
      name: 'The Octocat',
      email: 'octocat@github.com',
      avatarUrl: avatarUrl('octocat'),
      host: 'github.com',
      isDefault: true,
      plan: 'pro-plus',
      createdAt: daysAgo(1460, 3),
    },
    {
      id: 'acc-mona',
      login: 'mona',
      name: 'Mona Lisa',
      email: 'mona@github.com',
      avatarUrl: avatarUrl('mona'),
      host: 'github.com',
      isDefault: false,
      plan: 'business',
      createdAt: daysAgo(420, 7),
    },
  ];
}
