import type { Gist } from './types';

export function createGistsMock(): Gist[] {
  return [
    {
      id: 'gist_ws_envelope',
      gistId: 'gist_ws_envelope',
      gistName: 'Flat WS envelope example',
      description: 'Flat WS envelope example',
      isPublic: true,
      ownerLogin: 'octocat',
      files: [
        {
          filename: 'envelope.json',
          language: 'JSON',
          content: '{"type":"get_session_read_states","request_id":"7b1e5c2a-3f4d-4a6b-9c8d-0e1f2a3b4c5d"}',
        },
      ],
      fileCount: 1,
      htmlUrl: 'https://gist.github.com/octocat/gist_ws_envelope',
      createdAt: '2026-12-28T12:00:00.000Z',
      updatedAt: '2026-12-28T12:00:00.000Z',
    },
    {
      id: 'gist_reconnect_notes',
      gistId: 'gist_reconnect_notes',
      gistName: 'Reconnect backoff notes',
      description: 'Notes for the reconnect backoff test.',
      isPublic: false,
      ownerLogin: 'octocat',
      files: [
        {
          filename: 'reconnect.md',
          language: 'Markdown',
          content:
            '# Reconnect backoff\n\n- First retry after 0.5s\n- Double the delay up to 5s\n- Re-send queued commands after the socket opens\n',
        },
      ],
      fileCount: 1,
      htmlUrl: 'https://gist.github.com/octocat/gist_reconnect_notes',
      createdAt: '2026-12-29T07:55:00.000Z',
      updatedAt: '2026-12-29T07:58:00.000Z',
    },
    {
      id: 'gist_pr_checklist',
      gistId: 'gist_pr_checklist',
      gistName: 'PR review checklist',
      description: 'Checklist used when reviewing pull requests.',
      isPublic: true,
      ownerLogin: 'mona',
      files: [
        {
          filename: 'checklist.md',
          language: 'Markdown',
          content:
            '# Pull request checklist\n\n- [ ] Checks pass\n- [ ] Diff keeps the original layout\n- [ ] Screenshots updated\n- [ ] Release note added\n',
        },
        {
          filename: 'commands.sh',
          language: 'Shell',
          content: '#!/usr/bin/env bash\nnpm run typecheck\nnpm test\n',
        },
      ],
      fileCount: 2,
      htmlUrl: 'https://gist.github.com/mona/gist_pr_checklist',
      createdAt: '2026-12-21T16:00:00.000Z',
      updatedAt: '2026-12-27T10:30:00.000Z',
    },
  ];
}
