# Research 19 — Workflows, Automations, Software Factories, Takeoff & Dreaming

Source material: `github-app-no-soure/files/github-exe-extracted/assets/` (read-only minified bundle). This slice
covers the automation gallery, workflow editor, workflow run timeline, templates and skills, automation groups,
cloud workflows, software factories, project identity/instructions/memory, Takeoff autonomy settings, and dreaming
memory runs.

## Source assets inspected

| Area | Assets |
|---|---|
| Automation gallery & routing | `WorkflowsView-BLZNlPnx.js`, `WorkflowGalleryRoute-ChdWe_7F.js`, `workflowNavigation` references |
| Editor & triggers | `WorkflowDialog-07MPUlPM.js`, `WorkflowTriggerBadge-BrrUlWg2.js`, `WorkflowTitlePopover-B7sgI1-0.js`, `WorkflowSearchResultsAnnouncer-C0YmQ9zm.js` |
| Runs & timeline | `WorkflowRunRoute-Ci4fyoxX.js`, `WorkflowRunsList-CkRb1d7w.js` |
| Templates & skills | `WorkflowTemplatesRoute-DHt8ictz.js`, `WorkflowTemplatesContent-2nSB-Tno.js` |
| Groups & overview | `automationGroups-U4ddk6UG.js`, `automationOverview-Bd6kY-_o.js`, `AutomationGroupManagerPanel-BsY8AgQX.js`, `AutomationGroupRoute-CYkduAcE.js`, `automationGroupToolNavigation-D0NfPGKo.js`, `AutomationDetailRoute-CYYx-UcM.js` |
| Cloud workflows | `CloudWorkflowRoute-otSrU9y2.js`, `CloudWorkflowRoute-wQkD5k0s.js` |
| Dreaming | `DreamRunRoute-Bms-nIL9.js` |
| Software factories | `FactoryPromptComparison-BWlmTJBO.js`, `FactoryProposalPanelProvider-DVWmCxpL.js` |
| Takeoff & projects | `TakeoffProjectView-mtJILCIT.js`, `TakeoffProjectAutonomySettings-DYK0w7-L.js`, `TakeoffFactoryAutonomyPicker-Cl8fTvze.js`, `TakeoffNeedsYouNotificationWatcher-RqczrPn4.js`, `TakeoffSessionDrillInPreviewControls-BgyN0YLd.js`, `takeoffApi-BJc1wmaZ.js`, `takeoffAttachedSessionStore-CTv9JFCV.js`, `takeoffCatalogEvents-B_YFlRBn.js`, `takeoffSessionLink-*.js` |
| Project shell & profile | `ProjectShell-Cz4Ek_qP.js`, `ProjectShell-CHzD90SN.js`, `ProjectSettingsView-BmYKU-eN.js`, `ProjectIdentityCustomizationDialog-Bi4aQ9Qt.js`, `ProjectProfileTextArea-CR8TAKbH.js`, `ProjectTemplatePicker-DoM1ekLc.js` |

## Extracted domain model

- **Workflow / automation**: name, description, trigger, ordered steps, enabled flag, last run timestamp, latest run
  summary. Source triggers observed: manual, hourly, daily, weekly schedules (hour, minute, day of week), and
  repository events (`pull_request`, `issues`, `issue_comment`, `push`, etc.). Step kinds observed in the bundle and
  seed contracts: agent prompt, tool call (tool name), verification check, and notification.
- **Workflow run**: status values `queued`, `running`, `in_progress`, `waiting_for_user`, `idle`, `completed`,
  `failed`, `cancelled`, `timed_out`, `blocked`, `needs-input`. Run routes print trigger source (Manual, Scheduled,
  Catch-up), elapsed time ("Ran for …"), a timeline of log entries, and actions to restore session, enable/disable,
  delete, and stop automation.
- **Templates & skills**: template gallery with categories, triggers, steps, usage counts, plus "Your skills" from
  `.agents` / `.claude` / `SKILL.md` paths and repository filters. Empty states: `No skills match "<query>"`.
- **Automation overview & groups**: personal vs shared automations, known/unknown membership, group creation from
  goal, add existing automation, group status labels (`Ready`, `Needs input`, `Group access changed`), counts, and
  improvements ("View improvements", pending improvement counters). Cloud automations surface run errors
  ("Couldn't load cloud automation", "Cloud automation not found").
- **Cloud workflows**: run on GitHub, ownership Personal (user-owned) / Shared (repository-owned), run timeline, run
  events waiting, refresh runs, copy link, cloud run not found fallback to available runs.
- **Software factories / Takeoff**: factory creator panel, autonomy levels with "On their own" vs inherited levels
  ("Use account default", "Project level", "Repository override"), code shipping setting ("Code shipping saved: …"),
  "Needs you" notifications, project selector for CLI operators, save/loading/read-only states, 2,000-byte profile
  text area limit, identity customization dialog (project name), memory toggle and instructions editor, factory
  prompt comparison (full instructions vs diff).
- **Dreaming**: personal vs repository scope; run statuses (`Changes proposed`, `No changes made`, `Run complete`,
  `Run failed`), memory mutations with Added / Updated / Removed segments and before/after text, pull request link,
  "Manage memories" external link, paginated memory details with retained-incomplete warnings.

## Reconstruction mapping

- Shared contract: `shared/src/domain/workflows.ts` (RPC names, event names, triggers, steps, runs, templates,
  automations/groups, factories, project profiles, autonomy levels, code shipping, dreaming runs and memory changes).
- Backend commands: `backend/src/commands/workflows.ts` (`registerCommands`), SQLite tables `workflows`,
  `workflow_runs` plus module-owned `software_factories` and `project_profiles`; demo seed gated by
  `settings['workflows.demoSeeded']` so rows seeded by `backend/src/seed.ts` (`wf-1`, `wf-2`, `run-1..`) coexist.
- Frontend pages: `WorkflowsPage`, `WorkflowRunPage`, `CloudWorkflowPage`, `TemplatesPage`,
  `SoftwareFactoriesPage`, `ProjectPage`, `TakeoffPage`, `DreamingPage`; shared feature code under
  `frontend/src/features/workflows/` and `frontend/src/features/softwareFactories/`.

See [docs/subsystems/19-workflows.md](../subsystems/19-workflows.md) for the implemented contract and verification.
