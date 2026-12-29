# frontend/src/features/modelProviders

Settings UI for LLM providers and API keys. All data comes from backend commands (`MODEL_PROVIDER_COMMANDS` in `@shared/domain/llm`); there is no local mock data.

- `ModelProvidersSettings`: full settings view rendered as two `SettingsSection`s (`model-providers-providers` and `model-providers-models`). Use it inside the settings `Model providers` tab.
- `ModelProvidersSettingsPanel`: same functional UI without section headers, for embedding elsewhere.
- Capabilities: list providers, add/edit (name, kind openai/anthropic, baseUrl, password API key, models textarea), Fetch models, Save, Test connection, enable/disable, delete, and choose the active model (Auto or a specific `providerId::model`). API keys are never shown in full; leaving the edit field blank keeps the saved key.
- Refreshes automatically on `model_provider_upserted`, `model_provider_deleted`, `active_model_changed` server events.
