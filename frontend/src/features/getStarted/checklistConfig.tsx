import type { ReactElement } from 'react';
import {
  BranchIcon,
  ChatIcon,
  ComputerIcon,
  PullRequestIcon,
  RepoIcon,
  SlidersIcon,
  TerminalIcon,
} from '@/features/home/icons';

export interface GetStartedItemMeta {
  path: string;
  icon: ReactElement;
}

const ICON_SIZE = 16;

export const GET_STARTED_ITEM_META: Record<string, GetStartedItemMeta> = {
  'add-project': { path: '/new', icon: <RepoIcon size={ICON_SIZE} /> },
  'start-session': { path: '/new', icon: <ChatIcon size={ICON_SIZE} /> },
  'open-canvas': { path: '/workspaces', icon: <TerminalIcon size={ICON_SIZE} /> },
  'create-pr': { path: '/pulls', icon: <PullRequestIcon size={ICON_SIZE} /> },
  'agent-merge': { path: '/pulls', icon: <BranchIcon size={ICON_SIZE} /> },
  'create-canvas': { path: '/spaces', icon: <ComputerIcon size={ICON_SIZE} /> },
  customize: { path: '/extensions', icon: <SlidersIcon size={ICON_SIZE} /> },
};
