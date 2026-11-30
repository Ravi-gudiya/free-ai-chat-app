(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useEffect } = React;
  const { html, Icons } = global.AppUI;

  function SettingsModal({
    open,
    settings,
    providerConfig,
    personaPrompts,
    onFetchOllamaModels,
    onSave,
    onClose
  }) {
    const [draft, setDraft] = useState(settings);
    const [showKey, setShowKey] = useState(false);
    const [ollamaModels, setOllamaModels] = useState(null);
    const [loadingOllama, setLoadingOllama] = useState(false);

    useEffect(() => {
      if (open) {
        setDraft(structuredClone(settings));
        setShowKey(false);
        setOllamaModels(null);
      }
    }, [open, settings]);

    if (!open) return null;

    const cfg = providerConfig[draft.provider] || providerConfig.webllm;
    const models = draft.provider === "ollama" && ollamaModels ? ollamaModels : cfg.models;
    const supportsCustomModel = ["openrouter", "ollama", "gemini", "groq"].includes(draft.provider);

    const handleProviderChange = (nextProvider) => {
      const nextCfg = providerConfig[nextProvider] || providerConfig.webllm;
      const matches = nextCfg.models.some((m) => m.id === draft.model);
      setDraft((prev) => ({
        ...prev,
        provider: nextProvider,
        model: matches ? prev.model : nextCfg.models[0]?.id || "",
        customModel: ""
      }));
    };

    const handlePersonaChange = (nextPersona) => {
      setDraft((prev) => ({
        ...prev,
        persona: nextPersona,
        systemPrompt: personaPrompts[nextPersona] || prev.systemPrompt
      }));
    };

    const handleRefreshOllama = async () => {
      setLoadingOllama(true);
      try {
        const list = await onFetchOllamaModels(draft.ollamaUrl);
        if (list.length) {
          setOllamaModels(list);
          setDraft((prev) => ({ ...prev, model: list[0].id }));
        }
      } catch (err) {
        alert(`Could not connect to Ollama: ${err.message}`);
      } finally {
        setLoadingOllama(false);
      }
    };

    return html`
      <div className="modal-backdrop" onClick=${onClose}>
        <div className="modal-panel" role="dialog" aria-modal="true" aria-label="Settings" onClick=${(e) => e.stopPropagation()}>
          <div className="modal-head">
            <h2>Workspace & AI Settings</h2>
            <button type="button" className="icon-pill-btn" onClick=${onClose} aria-label="Close">
              <${Icons.Close} size=${15} />
            </button>
          </div>

          <div className="modal-content">
            <div className="field">
              <label htmlFor="settings-provider">AI Provider</label>
              <select
                id="settings-provider"
                value=${draft.provider}
                onChange=${(e) => handleProviderChange(e.target.value)}
              >
                <option value="freecloud">My AI Cloud (Free • Zero API Key)</option>
                <option value="custom">My Own API (Cloudflare Worker / Custom Endpoint)</option>
                <option value="webllm">In-Browser AI (WebGPU — Zero API Key)</option>
                <option value="gemini">Google Gemini (Free API Key)</option>
                <option value="groq">Groq (Free Fast API Key)</option>
                <option value="openrouter">OpenRouter (Free Models Tier)</option>
                <option value="ollama">Ollama (Local Server)</option>
                <option value="demo">Offline Preview Mode</option>
              </select>
            </div>

            <div className="info-banner" dangerouslySetInnerHTML=${{ __html: cfg.infoHtml }} />

            ${draft.provider === "custom" &&
            html`
              <div className="field">
                <label htmlFor="settings-custom-url">Backend API URL</label>
                <input
                  id="settings-custom-url"
                  type="url"
                  placeholder="https://your-worker.your-name.workers.dev"
                  value=${draft.customApiUrl || ""}
                  onInput=${(e) => setDraft((prev) => ({ ...prev, customApiUrl: e.target.value }))}
                />
              </div>
            `}

            <div className="field">
              <label htmlFor="settings-model">Model</label>
              <select
                id="settings-model"
                value=${draft.model}
                onChange=${(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
              >
                ${models.map((m) => html`<option key=${m.id} value=${m.id}>${m.label}</option>`)}
              </select>
            </div>

            ${supportsCustomModel &&
            html`
              <div className="field">
                <label htmlFor="settings-custom-model">Custom Model ID (optional)</label>
                <input
                  id="settings-custom-model"
                  type="text"
                  placeholder="e.g. google/gemma-3-27b-it:free"
                  value=${draft.customModel || ""}
                  onInput=${(e) => setDraft((prev) => ({ ...prev, customModel: e.target.value }))}
                />
              </div>
            `}

            ${cfg.requiresKey &&
            html`
              <div className="field">
                <label htmlFor="settings-apikey">API Key (saved only in your browser)</label>
                <div className="input-inline">
                  <input
                    id="settings-apikey"
                    type=${showKey ? "text" : "password"}
                    placeholder="Paste your API key..."
                    autoComplete="off"
                    value=${(draft.apiKeys && draft.apiKeys[draft.provider]) || ""}
                    onInput=${(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        apiKeys: { ...prev.apiKeys, [draft.provider]: e.target.value }
                      }))}
                  />
                  <button type="button" className="btn-secondary" onClick=${() => setShowKey((s) => !s)}>
                    ${showKey ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
            `}

            ${draft.provider === "ollama" &&
            html`
              <div className="field">
                <label htmlFor="settings-ollama">Ollama Base URL</label>
                <div className="input-inline">
                  <input
                    id="settings-ollama"
                    type="url"
                    value=${draft.ollamaUrl || "http://localhost:11434"}
                    onInput=${(e) => setDraft((prev) => ({ ...prev, ollamaUrl: e.target.value }))}
                  />
                  <button type="button" className="btn-secondary" onClick=${handleRefreshOllama} disabled=${loadingOllama}>
                    ${loadingOllama ? "Loading..." : "Refresh"}
                  </button>
                </div>
              </div>
            `}

            <div className="field">
              <label htmlFor="settings-persona">Assistant Persona</label>
              <select
                id="settings-persona"
                value=${draft.persona || "general"}
                onChange=${(e) => handlePersonaChange(e.target.value)}
              >
                <option value="general">General Assistant</option>
                <option value="coder">Coding Helper</option>
                <option value="tutor">Telugu & English Tutor</option>
                <option value="writer">Creative Writer</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="settings-sysprompt">System Prompt</label>
              <textarea
                id="settings-sysprompt"
                rows="3"
                value=${draft.systemPrompt || ""}
                onInput=${(e) => setDraft((prev) => ({ ...prev, systemPrompt: e.target.value }))}
              />
            </div>

            <div className="field">
              <div className="field-row">
                <label htmlFor="settings-temp">Creativity (Temperature)</label>
                <span style=${{ fontSize: "12.5px", color: "var(--text-secondary)" }}>${draft.temperature}</span>
              </div>
              <input
                id="settings-temp"
                type="range"
                min="0"
                max="1.5"
                step="0.1"
                value=${String(draft.temperature ?? 0.7)}
                onInput=${(e) => setDraft((prev) => ({ ...prev, temperature: Number(e.target.value) }))}
              />
            </div>
          </div>

          <div className="modal-foot">
            <button type="button" className="btn-secondary" onClick=${onClose}>Cancel</button>
            <button
              type="button"
              className="btn-primary"
              onClick=${() =>
                onSave({
                  ...draft,
                  customModel: (draft.customModel || "").trim(),
                  customApiUrl: (draft.customApiUrl || "").trim(),
                  ollamaUrl: (draft.ollamaUrl || "").trim() || "http://localhost:11434",
                  systemPrompt: (draft.systemPrompt || "").trim() || personaPrompts.general
                })}
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    `;
  }

  global.AppComponents = global.AppComponents || {};
  global.AppComponents.SettingsModal = SettingsModal;
})(window);
