# features/softwareFactories

Frontend controls for software factories, project autonomy, and Takeoff settings.

- `AutonomyPicker.tsx` — radio-group picker for `manual`, `suggest`, and `on-their-own` autonomy levels with optional
  inheritance ("Use project level" / "Use account default").
- `FactoryBadges.tsx` — status badges for factories (`draft`, `active`, `paused`) and factory stages.
- `DraftEditor.tsx` — edit title, prompt, and autonomy for a factory draft; save as draft or start the factory.
- `softwareFactories.css` — `sf-*` styles for factory cards, stage lists, autonomy pickers, override rows, project
  lists, and counters.

Consumed by `SoftwareFactoriesPage`, `ProjectPage`, and `TakeoffPage`.
