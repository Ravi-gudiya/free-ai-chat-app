(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useEffect, useRef } = React;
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

  function VideoDownloaderModal({ open, initialUrl, onClose, onOpenFullDownloader }) {
    const Svc = global.ProductivityServices || {};
    const qualities = Svc.MEDIA_QUALITIES || [
      { id: "best", label: "Best Video" },
      { id: "1080p", label: "1080p HD" },
      { id: "720p", label: "720p HD" },
      { id: "480p", label: "480p" },
      { id: "360p", label: "360p" },
      { id: "audio", label: "Audio MP3" }
    ];

    const [url, setUrl] = React.useState(initialUrl || "");
    const [apiEndpoint, setApiEndpoint] = React.useState(
      () => (Svc.getMediaApiEndpoint ? Svc.getMediaApiEndpoint() : "http://127.0.0.1:3000")
    );
    const [health, setHealth] = React.useState(null);
    const [checkingHealth, setCheckingHealth] = React.useState(false);
    const [inspecting, setInspecting] = React.useState(false);
    const [preview, setPreview] = React.useState(null);
    const [quality, setQuality] = React.useState("720p");
    const [mode, setMode] = React.useState("stream");
    const [downloading, setDownloading] = React.useState(false);
    const [progressText, setProgressText] = React.useState("");
    const [statusMsg, setStatusMsg] = React.useState("");
    const [error, setError] = React.useState("");
    const inspectAbortRef = React.useRef(null);
    const downloadAbortRef = React.useRef(null);

    const runHealthCheck = async (endpointOverride) => {
      if (!Svc.checkMediaApiHealth) return;
      const targetEndpoint = (endpointOverride ?? apiEndpoint).trim();
      setCheckingHealth(true);
      try {
        const res = await Svc.checkMediaApiHealth(targetEndpoint);
        setHealth(res);
      } catch (err) {
        setHealth({ online: false, ok: false, label: err?.message || "Offline" });
      } finally {
        setCheckingHealth(false);
      }
    };

    const runInspect = async (targetUrl, endpointOverride) => {
      const cleanUrl = (targetUrl ?? url).trim();
      const targetEndpoint = (endpointOverride ?? apiEndpoint).trim();
      if (!cleanUrl) {
        setError("Paste a YouTube or Instagram URL first.");
        return;
      }
      if (inspectAbortRef.current) {
        inspectAbortRef.current.abort();
      }
      const controller = new AbortController();
      inspectAbortRef.current = controller;

      setError("");
      setStatusMsg("");
      setInspecting(true);
      setPreview(null);

      try {
        let gotQuick = false;
        if (Svc.previewMediaUrl) {
          Svc.previewMediaUrl(cleanUrl, targetEndpoint, controller.signal)
            .then((quick) => {
              if (!controller.signal.aborted && quick) {
                gotQuick = true;
                setPreview((prev) => prev || quick);
              }
            })
            .catch(() => {});
        }
        if (Svc.fetchMediaInfo) {
          const full = await Svc.fetchMediaInfo(cleanUrl, targetEndpoint, controller.signal);
          if (!controller.signal.aborted && full) {
            setPreview(full);
          }
        } else if (Svc.inspectMediaUrl) {
          const fallback = await Svc.inspectMediaUrl(cleanUrl, targetEndpoint);
          if (!controller.signal.aborted && fallback) {
            setPreview(fallback);
          }
        } else if (!gotQuick) {
          throw new Error("Media preview service is unavailable.");
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err?.message || "Failed to fetch video info.");
        }
      } finally {
        if (inspectAbortRef.current === controller) {
          inspectAbortRef.current = null;
          setInspecting(false);
        }
      }
    };

    React.useEffect(() => {
      if (!open) {
        if (inspectAbortRef.current) inspectAbortRef.current.abort();
        if (downloadAbortRef.current) downloadAbortRef.current.abort();
        return;
      }
      const nextUrl = (initialUrl || "").trim();
      setUrl(nextUrl);
      setPreview(null);
      setError("");
      setStatusMsg("");
      setProgressText("");
      runHealthCheck(apiEndpoint);
      if (nextUrl) {
        runInspect(nextUrl, apiEndpoint);
      }
    }, [open, initialUrl]);

    if (!open) return null;

    const platform = Svc.detectVideoPlatform ? Svc.detectVideoPlatform(url) : null;

    const handleDownload = async () => {
      const cleanUrl = url.trim();
      if (!cleanUrl) {
        setError("Enter a valid YouTube or Instagram URL.");
        return;
      }
      if (!Svc.downloadFromMediaApi) {
        setError("Download helper is unavailable.");
        return;
      }
      if (downloadAbortRef.current) downloadAbortRef.current.abort();
      const controller = new AbortController();
      downloadAbortRef.current = controller;

      setDownloading(true);
      setError("");
      setStatusMsg("");
      setProgressText(mode === "save" ? "Saving via local API..." : "Starting download...");

      try {
        const result = await Svc.downloadFromMediaApi(cleanUrl, {
          quality,
          mode,
          baseUrl: apiEndpoint,
          title: preview?.title,
          signal: controller.signal,
          onProgress: (info) => {
            if (info == null) return;
            if (typeof info === "number") {
              setProgressText(`Downloading ${Math.round(info)}%`);
            } else if (info.percent != null) {
              const mb = info.loadedBytes ? ` (${(info.loadedBytes / (1024 * 1024)).toFixed(1)} MB)` : "";
              setProgressText(`Downloading ${info.percent}%${mb}`);
            } else if (info.loadedBytes) {
              setProgressText(`Downloading ${(info.loadedBytes / (1024 * 1024)).toFixed(1)} MB...`);
            }
          }
        });
        setProgressText("");
        if (result?.mode === "save" || result?.path) {
          setStatusMsg(`Saved ${result.filename || "media"} (${result.path || "local downloads folder"}).`);
        } else {
          setStatusMsg(`Downloaded ${result?.filename || "media"} (${quality}).`);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setProgressText("");
          setError(err?.message || "Download failed.");
        }
      } finally {
        if (downloadAbortRef.current === controller) {
          downloadAbortRef.current = null;
          setDownloading(false);
        }
      }
    };

    return html`
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Video Downloader"
        onClick=${(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="modal-panel modal-panel-wide">
          <div className="modal-head">
            <div style=${{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <h2>YouTube & Instagram Downloader</h2>
              <span className=${`media-health-pill ${health?.online ? "ok" : "err"}`}>
                <span className="status-dot" />
                ${checkingHealth ? "Checking API..." : health?.label || "API: unknown"}
              </span>
            </div>
            <button type="button" className="icon-pill-btn" onClick=${onClose} aria-label="Close">
              <${Icons.Close} size=${15} />
            </button>
          </div>

          <div className="modal-content">
            <div className="media-health-bar">
              <div className="media-input-wrap" style=${{ flex: 1 }}>
                <input
                  type="url"
                  className="media-url-input"
                  value=${apiEndpoint}
                  onInput=${(e) => setApiEndpoint(e.target.value)}
                  placeholder="http://127.0.0.1:3000"
                  aria-label="Video Downloader API URL"
                />
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick=${() => runHealthCheck(apiEndpoint)}
                disabled=${checkingHealth}
              >
                ${checkingHealth ? "Checking..." : "Check API"}
              </button>
            </div>

            <div className="media-url-row">
              <div className="media-input-wrap">
                <input
                  type="url"
                  className="media-url-input"
                  value=${url}
                  onInput=${(e) => setUrl(e.target.value)}
                  onKeyDown=${(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      runInspect(url, apiEndpoint);
                    }
                  }}
                  placeholder="Paste YouTube or Instagram link..."
                  aria-label="Video URL"
                />
                ${platform &&
                html`<span className=${`platform-badge ${platform}`}>
                  ${platform === "youtube" ? "YouTube" : "Instagram"}
                </span>`}
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick=${() => runInspect(url, apiEndpoint)}
                disabled=${inspecting}
              >
                ${inspecting ? "Loading..." : "Preview"}
              </button>
            </div>

            ${preview &&
            html`
              <div className="media-preview-card">
                ${preview.thumbnail &&
                html`<img src=${preview.thumbnail} alt=${preview.title || "Video thumbnail"} className="media-thumb" />`}
                <div className="media-meta">
                  <div className="media-meta-top">
                    <h4>${preview.title || "Untitled video"}</h4>
                    ${preview.platform &&
                    html`<span className=${`platform-badge ${preview.platform}`}>
                      ${preview.platform === "youtube" ? "YouTube" : "Instagram"}
                    </span>`}
                  </div>
                  <div className="media-uploader">
                    ${preview.uploader || "Unknown creator"}
                    ${preview.duration ? ` • ${preview.duration}` : ""}
                  </div>
                  ${preview.formatsSummary &&
                  html`<p style=${{ margin: "6px 0 0", fontSize: "12px", opacity: 0.78 }}>
                    ${preview.formatsSummary}
                  </p>`}
                </div>
              </div>
            `}

            <div className="media-options-grid">
              <div className="field">
                <label>Quality</label>
                <div className="media-tabs">
                  ${qualities.map(
                    (q) => html`
                      <button
                        key=${q.id}
                        type="button"
                        className=${`submodel-chip ${quality === q.id ? "active" : ""}`}
                        onClick=${() => setQuality(q.id)}
                      >
                        ${q.label}
                      </button>
                    `
                  )}
                </div>
              </div>

              <div className="field">
                <label>Delivery Mode</label>
                <div className="media-tabs">
                  <button
                    type="button"
                    className=${`submodel-chip ${mode === "stream" ? "active" : ""}`}
                    onClick=${() => setMode("stream")}
                  >
                    Browser Download (stream)
                  </button>
                  <button
                    type="button"
                    className=${`submodel-chip ${mode === "save" ? "active" : ""}`}
                    onClick=${() => setMode("save")}
                  >
                    Save on Server (save)
                  </button>
                </div>
              </div>
            </div>

            ${(progressText || statusMsg) &&
            html`<div className="tool-alert success">${progressText || statusMsg}</div>`}
            ${error && html`<div className="tool-alert error">${error}</div>`}
          </div>

          <div className="modal-foot" style=${{ justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
            <button
              type="button"
              className="btn-secondary"
              onClick=${() => onOpenFullDownloader && onOpenFullDownloader(url.trim())}
            >
              Open Full Downloader
            </button>
            <div style=${{ display: "flex", gap: "8px" }}>
              <button type="button" className="btn-secondary" onClick=${onClose}>Close</button>
              <button
                type="button"
                className="btn-primary"
                onClick=${handleDownload}
                disabled=${downloading || !url.trim()}
              >
                ${downloading ? progressText || "Downloading..." : `Download (${quality})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  global.AppComponents = global.AppComponents || {};
  global.AppComponents.SettingsModal = SettingsModal;
  global.AppComponents.VideoDownloaderModal = VideoDownloaderModal;
})(window);
