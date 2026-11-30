(function (global) {
  "use strict";

  const React = global.React;
  const { html, Icons } = global.AppUI;

  const PROVIDER_META = {
    freecloud: {
      icon: "Spark",
      desc: "Instant shared Cloud AI that works right away for everyone with zero setup.",
      speed: "⚡ Instant",
      memory: "Free Cloud"
    },
    custom: {
      icon: "Bolt",
      desc: "Your personal backend endpoint for instant zero-setup replies.",
      speed: "⚡ Instant",
      memory: "Cloud Proxy"
    },
    webllm: {
      icon: "Cpu",
      desc: "Runs privately inside your browser via WebGPU with no API key.",
      speed: "💻 On-Device",
      memory: "~250MB–1GB"
    },
    gemini: {
      icon: "Spark",
      desc: "Google's latest Gemini Flash models for reasoning and coding.",
      speed: "🚀 Fast",
      memory: "Free Tier"
    },
    groq: {
      icon: "Bolt",
      desc: "Hardware-accelerated Llama & Gemma inference at ultra-low latency.",
      speed: "⚡ Ultra Fast",
      memory: "Free Tier"
    },
    openrouter: {
      icon: "Cloud",
      desc: "Unified gateway to Llama 3.3, Gemma 3, and DeepSeek R1 free models.",
      speed: "🚀 Fast",
      memory: ":free Models"
    },
    ollama: {
      icon: "Terminal",
      desc: "Connect directly to open-source models running locally on your machine.",
      speed: "💻 Local",
      memory: "Your RAM/GPU"
    },
    demo: {
      icon: "Chat",
      desc: "Offline interface preview with simulated streaming responses.",
      speed: "Instant",
      memory: "Offline"
    }
  };

  function getActiveModelLabel(providerConfig, settings) {
    const cfg = providerConfig[settings.provider] || providerConfig.webllm;
    const activeId = (settings.customModel && settings.customModel.trim()) || settings.model;
    const entry = cfg.models.find((m) => m.id === activeId);
    return entry ? entry.label : activeId;
  }

  function isProviderReady(providerConfig, settings) {
    const p = settings.provider;
    const cfg = providerConfig[p];
    if (!cfg) return false;
    if (p === "custom") return Boolean((settings.customApiUrl || "").trim());
    if (cfg.requiresKey) return Boolean((settings.apiKeys && settings.apiKeys[p] || "").trim());
    if (p === "webllm") return window.location.protocol !== "file:" && Boolean(navigator.gpu);
    return true;
  }

  function Header({
    sidebarCollapsed,
    theme,
    settings,
    providerConfig,
    onToggleSidebar,
    onOpenModelSelector,
    onOpenSettings,
    onToggleTheme
  }) {
    const cfg = providerConfig[settings.provider] || providerConfig.webllm;
    const modelLabel = getActiveModelLabel(providerConfig, settings);
    const meta = PROVIDER_META[settings.provider] || PROVIDER_META.webllm;
    const ProviderIcon = Icons[meta.icon] || Icons.Spark;
    const ready = isProviderReady(providerConfig, settings);

    return html`
      <header className="topbar">
        <div className="topbar-left">
          ${sidebarCollapsed &&
          html`
            <button
              type="button"
              className="icon-pill-btn"
              onClick=${onToggleSidebar}
              title="Open sidebar"
              aria-label="Open sidebar"
            >
              <${Icons.Sidebar} size=${16} />
            </button>
          `}
          ${sidebarCollapsed &&
          html`
            <div className="header-brand-chip">
              <span className="brand-orb"><${Icons.Spark} size=${14} /></span>
              <span>My AI</span>
            </div>
          `}
        </div>

        <div className="topbar-center">
          <button
            type="button"
            className="model-trigger"
            onClick=${onOpenModelSelector}
            title=${ready ? "Switch AI model" : "AI provider needs setup — click to configure"}
          >
            <span className=${`model-trigger-dot${ready ? "" : " warn"}`} />
            <${ProviderIcon} size=${14} />
            <span className="model-trigger-name">${cfg.name} · ${modelLabel}${ready ? "" : " (Setup needed)"}</span>
            <${Icons.Chevron} size=${14} />
          </button>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="profile-chip"
            onClick=${onOpenSettings}
            title="Persona & profile settings"
          >
            <span className="profile-avatar">AI</span>
            <span className="profile-label">${settings.persona || "general"}</span>
          </button>

          <button
            type="button"
            className="icon-pill-btn"
            onClick=${onToggleTheme}
            title="Toggle theme"
            aria-label="Toggle theme"
          >
            ${theme === "dark" ? html`<${Icons.Sun} size=${16} />` : html`<${Icons.Moon} size=${16} />`}
          </button>

          <button
            type="button"
            className="icon-pill-btn"
            onClick=${onOpenSettings}
            title="Settings"
            aria-label="Settings"
          >
            <${Icons.Settings} size=${16} />
          </button>
        </div>
      </header>
    `;
  }

  function ModelSelectorModal({
    open,
    settings,
    providerConfig,
    onSelectProviderModel,
    onOpenSettingsForProvider,
    onClose
  }) {
    if (!open) return null;

    const currentProvider = settings.provider;
    const currentCfg = providerConfig[currentProvider] || providerConfig.webllm;
    const providerKeys = Object.keys(providerConfig);

    const handleCardClick = (key) => {
      const cfg = providerConfig[key];
      const needsKey = cfg.requiresKey && !(settings.apiKeys && settings.apiKeys[key]);
      const needsCustomUrl = key === "custom" && !settings.customApiUrl;
      const defaultModel = cfg.models[0]?.id || "";
      onSelectProviderModel(key, defaultModel);
      if (needsKey || needsCustomUrl) {
        onOpenSettingsForProvider(key);
      }
    };

    return html`
      <div className="model-popover-backdrop" onClick=${onClose}>
        <div className="model-popover" role="dialog" aria-modal="true" aria-label="Select AI Model" onClick=${(e) => e.stopPropagation()}>
          <div className="model-popover-head">
            <div>
              <h3>Choose Intelligence</h3>
              <p className="model-popover-sub">Switch seamlessly between on-device, cloud, and local models.</p>
            </div>
            <button type="button" className="icon-pill-btn" onClick=${onClose} aria-label="Close">
              <${Icons.Close} size=${15} />
            </button>
          </div>

          <div className="model-cards-grid">
            ${providerKeys.map((key) => {
              const cfg = providerConfig[key];
              const meta = PROVIDER_META[key] || PROVIDER_META.webllm;
              const IconComp = Icons[meta.icon] || Icons.Spark;
              const isActive = currentProvider === key;
              return html`
                <button
                  key=${key}
                  type="button"
                  className=${`model-card${isActive ? " active" : ""}`}
                  onClick=${() => handleCardClick(key)}
                >
                  <div className="model-card-top">
                    <div className="model-card-id">
                      <span className="model-card-icon"><${IconComp} size=${16} /></span>
                      <span className="model-card-title">${cfg.name}</span>
                    </div>
                    <span className="metric-pill speed">${meta.speed}</span>
                  </div>
                  <div className="model-card-desc">${meta.desc}</div>
                  <div className="model-card-badges">
                    <span className="metric-pill">${meta.memory}</span>
                    ${cfg.badge &&
                    cfg.badge.toLowerCase() !== meta.memory.toLowerCase() &&
                    html`<span className="metric-pill">${cfg.badge}</span>`}
                  </div>
                </button>
              `;
            })}
          </div>

          ${currentCfg.models.length > 0 &&
          html`
            <div className="submodel-pills">
              <span className="submodel-label">${currentCfg.name} models:</span>
              ${currentCfg.models.map(
                (m) => html`
                  <button
                    key=${m.id}
                    type="button"
                    className=${`submodel-chip${settings.model === m.id && !settings.customModel ? " active" : ""}`}
                    onClick=${() => {
                      onSelectProviderModel(currentProvider, m.id);
                      onClose();
                    }}
                  >
                    ${m.label}
                  </button>
                `
              )}
            </div>
          `}
        </div>
      </div>
    `;
  }

  global.AppComponents = global.AppComponents || {};
  global.AppComponents.Header = Header;
  global.AppComponents.ModelSelectorModal = ModelSelectorModal;
})(window);
