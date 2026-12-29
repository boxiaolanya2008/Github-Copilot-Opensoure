# frontend/src/features/modelProviders

Settings UI for LLM providers and API keys. All data comes from backend commands (`MODEL_PROVIDER_COMMANDS` in `@shared/domain/llm`); there is no local mock data.

- `ModelProvidersSettings`: full settings view rendered as two `SettingsSection`s (`model-providers-providers` and `model-providers-models`). Use it inside the settings `Model providers` tab.
- `ModelProvidersSettingsPanel`: same functional UI without section headers, for embedding elsewhere.
- Capabilities: list providers, add/edit (display name, kind `openai`/`anthropic`, base URL, password API key, models textarea), Refresh catalog (`list_provider_models`), Add provider / Save changes, Test connection (`Connected` / `Failed`), enable/disable, Delete with an inline Cancel / Remove confirmation, and choose the active model (Auto or a specific `providerId::model`). API keys are never shown in full; leaving the edit field blank keeps the saved key.
- The `Active model` control uses the shared GitHub-style `Select` (`@/components/ui/Select`) instead of a native `<select>`, keeping the `Active model` label, `Auto` option and description copy.
- Copy is taken verbatim from the bundle `ModelProvidersSettingsView` chunk where the simplified provider model allows (kind labels/descriptions, field labels, setup hints, test states); SQLite storage hints remain explicit about local storage instead of claiming an OS keychain.
- Refreshes automatically on `model_provider_upserted`, `model_provider_deleted`, `active_model_changed` server events.
