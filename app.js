(function () {
  "use strict";

  const React = window.React;
  const ReactDOM = window.ReactDOM;
  const { useState, useEffect, useRef, useMemo, useCallback } = React;
  const { html } = window.AppUI;

  const { renderMarkdown } = window.FreeChatMarkdown;
  const {
    PROVIDER_CONFIG,
    DEFAULT_CUSTOM_API_URL,
    normalizeGeminiModel,
    fetchWebSearchContext,
    streamChatResponse,
    fetchOllamaModels
  } = window.FreeChatProviders;

  const { Sidebar, Header, ModelSelectorModal, HeroEmptyState, ChatFeed, Composer, SettingsModal, VideoDownloaderModal } = window.AppComponents;
  const { useLazyModule } = window.ProductivityHooks;

  const TOOL_ROUTES = {
    home: { script: "tools-home.js?v=25", component: "HomeDashboard" },
    convert: { script: "tools-documents.js?v=25", component: "DocumentConverterPage" },
    "edit-pdf": { script: "tools-documents.js?v=25", component: "PdfEditorPage" },
    "merge-pdf": { script: "tools-documents.js?v=25", component: "PdfToolsPage" },
    "split-pdf": { script: "tools-documents.js?v=25", component: "PdfToolsPage" },
    "compress-pdf": { script: "tools-documents.js?v=25", component: "PdfToolsPage" },
    ocr: { script: "tools-documents.js?v=25", component: "OcrToolPage" },
    "video-downloader": { script: "tools-media.js?v=25", component: "MediaToolsPage" },
    "audio-extractor": { script: "tools-media.js?v=25", component: "MediaToolsPage" },
    "video-converter": { script: "tools-media.js?v=25", component: "MediaToolsPage" },
    "video-compressor": { script: "tools-media.js?v=25", component: "MediaToolsPage" },
    qr: { script: "tools-utilities.js?v=25", component: "QrGeneratorPage" },
    password: { script: "tools-utilities.js?v=25", component: "PasswordGeneratorPage" },
    json: { script: "tools-utilities.js?v=25", component: "JsonFormatterPage" }
  };

  function readRouteFromHash() {
    const raw = (window.location.hash || "").replace(/^#\/?/, "").trim();
    const pathPart = raw.split("?")[0].trim();
    if (pathPart && TOOL_ROUTES[pathPart]) return pathPart;
    return "ai-chat";
  }

  function LazyToolView({ route, chatsCount, onNavigate }) {
    const cfg = TOOL_ROUTES[route];
    const { ready, error } = useLazyModule(
      cfg.component,
      cfg.script,
      () => Boolean(window.AppToolPages && window.AppToolPages[cfg.component])
    );

    if (error) return html`<div className="tool-page"><div className="tool-alert error">${error}</div></div>`;
    if (!ready) return html`<div className="tool-page"><div className="tool-card">Loading tool module...</div></div>`;

    const Comp = window.AppToolPages[cfg.component];
    return html`<${Comp} mode=${route} chatsCount=${chatsCount} onNavigate=${onNavigate} />`;
  }

  const STORAGE_KEYS = {
    chats: "freechat_chats_v1",
    settings: "freechat_settings_v1",
    theme: "freechat_theme_v1"
  };

  const PERSONA_PROMPTS = {
    general: "You are a helpful, accurate, and concise AI assistant.",
    coder: "You are an expert software engineer. Write clean, production-ready code with brief, clear explanations.",
    tutor: "You are a friendly bilingual tutor fluent in Telugu and English. Explain concepts clearly with simple examples.",
    writer: "You are a creative writer and editor. Craft engaging, clear, and well-structured text."
  };

  const DEFAULT_SETTINGS = DEFAULT_CUSTOM_API_URL
    ? {
        provider: "custom",
        model: "assistant",
        customModel: "",
        customApiUrl: DEFAULT_CUSTOM_API_URL,
        apiKeys: { gemini: "", groq: "", openrouter: "" },
        ollamaUrl: "http://localhost:11434",
        persona: "general",
        systemPrompt: PERSONA_PROMPTS.general,
        temperature: 0.7
      }
    : {
        provider: "freecloud",
        model: "openai",
        customModel: "",
        customApiUrl: "",
        apiKeys: { gemini: "", groq: "", openrouter: "" },
        ollamaUrl: "http://localhost:11434",
        persona: "general",
        systemPrompt: PERSONA_PROMPTS.general,
        temperature: 0.7
      };

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || "null");
      if (!saved) return structuredClone(DEFAULT_SETTINGS);
      const merged = {
        ...DEFAULT_SETTINGS,
        ...saved,
        apiKeys: { ...DEFAULT_SETTINGS.apiKeys, ...(saved.apiKeys || {}) }
      };
      if (merged.provider === "demo" && DEFAULT_CUSTOM_API_URL) {
        merged.provider = "custom";
        merged.model = "assistant";
      } else if (merged.provider === "demo" && !DEFAULT_CUSTOM_API_URL) {
        merged.provider = "freecloud";
        merged.model = "openai";
      }
      if (merged.provider === "custom" && !merged.customApiUrl) {
        if (DEFAULT_CUSTOM_API_URL) {
          merged.customApiUrl = DEFAULT_CUSTOM_API_URL;
        } else {
          merged.provider = "freecloud";
          merged.model = "openai";
        }
      }
      if (merged.provider === "custom" && (!merged.model || merged.model === "default")) {
        merged.model = "assistant";
      }
      if (
        DEFAULT_CUSTOM_API_URL &&
        !localStorage.getItem("freechat_migrated_local_api_v26") &&
        (merged.provider === "freecloud" || merged.provider === "custom")
      ) {
        merged.provider = "custom";
        merged.model = merged.model === "default" || !merged.model ? "assistant" : merged.model;
        merged.customApiUrl = DEFAULT_CUSTOM_API_URL;
        localStorage.setItem("freechat_migrated_local_api_v26", "1");
        localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(merged));
      }
      if (
        !DEFAULT_CUSTOM_API_URL &&
        !localStorage.getItem("freechat_migrated_freecloud_v1") &&
        (merged.provider === "webllm" || merged.provider === "custom") &&
        !merged.customApiUrl &&
        !merged.apiKeys?.gemini &&
        !merged.apiKeys?.groq &&
        !merged.apiKeys?.openrouter
      ) {
        merged.provider = "freecloud";
        merged.model = "openai";
        localStorage.setItem("freechat_migrated_freecloud_v1", "1");
        localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(merged));
      }
      if (merged.provider === "gemini") {
        const nextModel = normalizeGeminiModel(merged.model);
        if (nextModel !== merged.model) {
          merged.model = nextModel;
          localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(merged));
        }
      }
      return merged;
    } catch (_) {
      return structuredClone(DEFAULT_SETTINGS);
    }
  }

  function loadChats() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.chats) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch (_) {
      return [];
    }
  }

  function createId() {
    return (
      (crypto.randomUUID && crypto.randomUUID()) ||
      `id_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    );
  }

  function downloadJson(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function App() {
    const [chats, setChats] = useState(loadChats);
    const [activeChatId, setActiveChatId] = useState(() => loadChats()[0]?.id || null);
    const [activeRoute, setActiveRoute] = useState(readRouteFromHash);
    const [settings, setSettings] = useState(loadSettings);
    const [theme, setTheme] = useState(() => localStorage.getItem(STORAGE_KEYS.theme) || "dark");
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => window.innerWidth <= 900);
    const [searchQuery, setSearchQuery] = useState("");
    const [promptText, setPromptText] = useState("");
    const [attachment, setAttachment] = useState(null);
    const [thinkingMode, setThinkingMode] = useState(false);
    const [webSearchMode, setWebSearchMode] = useState(false);
    const [videoModalUrl, setVideoModalUrl] = useState(null);
    const [isGenerating, setIsGenerating] = useState(false);
    const [statusText, setStatusText] = useState("");
    const [modelProgress, setModelProgress] = useState(null);
    const [modelSelectorOpen, setModelSelectorOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);

    const abortRef = useRef(null);
    const viewportRef = useRef(null);
    const chatsRef = useRef(chats);
    chatsRef.current = chats;

    useEffect(() => {
      document.documentElement.setAttribute("data-theme", theme);
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    }, [theme]);

    useEffect(() => {
      localStorage.setItem(STORAGE_KEYS.chats, JSON.stringify(chats));
    }, [chats]);

    useEffect(() => {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    }, [settings]);

    useEffect(() => {
      const onHashChange = () => setActiveRoute(readRouteFromHash());
      window.addEventListener("hashchange", onHashChange);
      return () => window.removeEventListener("hashchange", onHashChange);
    }, []);

    const navigateTo = useCallback((route) => {
      setActiveRoute(route);
      window.location.hash = route === "ai-chat" ? "#/chat" : `#/${route}`;
      if (window.innerWidth <= 900) setSidebarCollapsed(true);
    }, []);

    const activeChat = useMemo(
      () => chats.find((c) => c.id === activeChatId) || null,
      [chats, activeChatId]
    );

    const scrollToBottom = useCallback(() => {
      const node = viewportRef.current;
      if (node) node.scrollTop = node.scrollHeight;
    }, []);

    useEffect(() => {
      scrollToBottom();
    }, [activeChat?.messages?.length, isGenerating, scrollToBottom]);

    const createNewChat = useCallback(() => {
      if (isGenerating) return;
      const newChat = { id: createId(), sessionId: null, title: "New Chat", updatedAt: Date.now(), messages: [] };
      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(newChat.id);
      if (window.innerWidth <= 900) setSidebarCollapsed(true);
    }, [isGenerating]);

    const updateChatMessages = useCallback((chatId, updater) => {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, updatedAt: Date.now(), messages: updater(c.messages) } : c))
      );
    }, []);

    const runAssistantTurn = useCallback(
      async (chatId, contextMessages) => {
        const existingSessionId = chatsRef.current.find((c) => c.id === chatId)?.sessionId || null;
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? { ...c, updatedAt: Date.now(), messages: [...contextMessages, { role: "assistant", content: "" }] }
              : c
          )
        );

        setIsGenerating(true);
        setStatusText("Thinking...");
        const controller = new AbortController();
        abortRef.current = controller;

        let effectivePrompt = settings.systemPrompt || PERSONA_PROMPTS.general;
        if (thinkingMode) {
          effectivePrompt += "\nThink carefully step-by-step before giving a clear final answer.";
        }

        const cleanMessages = contextMessages
          .filter(
            (m) =>
              m &&
              (m.role === "user" ||
                (m.role === "assistant" &&
                  m.content &&
                  !/^\*\*Error:\*\*/.test(m.content) &&
                  m.content !== "_(Generation stopped)_" &&
                  m.content !== "_(No response returned)_"))
          )
          .map((m) =>
            m.role === "assistant"
              ? { ...m, content: m.content.replace(/\n\n_\(Generation stopped\)_$/, "") }
              : m
          );

        let finalContent = "";
        try {
          if (webSearchMode) {
            const lastUserQuery = [...cleanMessages].reverse().find((m) => m.role === "user")?.content || "";
            setStatusText("Searching web context...");
            const searchCtx = await fetchWebSearchContext(lastUserQuery, controller.signal);
            if (searchCtx) {
              effectivePrompt += `\n\n[Live Web Context]\n${searchCtx}\n\nUse the web context above when relevant and clearly note any uncertainty.`;
            } else {
              effectivePrompt += "\nProvide thorough, well-structured, factual context and clearly note any uncertainty.";
            }
            setStatusText("Thinking...");
          }

          const defaultPersonaPrompt = PERSONA_PROMPTS[settings.persona || "general"] || PERSONA_PROMPTS.general;
          const isUnmodifiedDefaultPrompt =
            settings.provider === "custom" &&
            !thinkingMode &&
            !webSearchMode &&
            (!settings.systemPrompt || settings.systemPrompt.trim() === defaultPersonaPrompt);

          await streamChatResponse({
            provider: settings.provider,
            model: settings.model,
            customModel: settings.customModel,
            customApiUrl: settings.customApiUrl,
            persona: settings.persona,
            sessionId: existingSessionId,
            stream: true,
            apiKeys: settings.apiKeys,
            ollamaUrl: settings.ollamaUrl,
            messages: cleanMessages,
            systemPrompt: isUnmodifiedDefaultPrompt ? null : effectivePrompt,
            temperature: Number(settings.temperature),
            signal: controller.signal,
            onModelProgress: (info) => {
              if (!info || info.done) setModelProgress(null);
              else setModelProgress(info);
            },
            onStatus: (text) => setStatusText(text),
            onSessionId: (nextSessionId) => {
              if (!nextSessionId) return;
              chatsRef.current = chatsRef.current.map((c) =>
                c.id === chatId ? { ...c, sessionId: nextSessionId } : c
              );
              setChats((prev) =>
                prev.map((c) =>
                  c.id === chatId && c.sessionId !== nextSessionId ? { ...c, sessionId: nextSessionId } : c
                )
              );
            },
            onToken: (_, fullText) => {
              finalContent = fullText;
              updateChatMessages(chatId, (msgs) => {
                const next = msgs.slice();
                next[next.length - 1] = { role: "assistant", content: fullText };
                return next;
              });
              scrollToBottom();
            }
          });

          if (!finalContent) {
            updateChatMessages(chatId, (msgs) => {
              const next = msgs.slice();
              next[next.length - 1] = { role: "assistant", content: "_(No response returned)_" };
              return next;
            });
          }
        } catch (err) {
          const message =
            err && err.name === "AbortError"
              ? finalContent
                ? `${finalContent}\n\n_(Generation stopped)_`
                : "_(Generation stopped)_"
              : `**Error:** ${err?.message || "Failed to generate response."}`;

          updateChatMessages(chatId, (msgs) => {
            const next = msgs.slice();
            next[next.length - 1] = { role: "assistant", content: message };
            return next;
          });
          setModelProgress(null);
        } finally {
          setIsGenerating(false);
          setStatusText("");
          abortRef.current = null;
        }
      },
      [settings, thinkingMode, webSearchMode, updateChatMessages, scrollToBottom]
    );

    const handleSend = useCallback(
      async (overrideText) => {
        if (isGenerating) return;
        const raw = typeof overrideText === "string" ? overrideText : promptText;
        const trimmed = raw.trim();
        if (!trimmed && !attachment) return;

        let targetId = activeChatId;
        let existingMessages = activeChat ? activeChat.messages : [];

        if (!targetId) {
          const titleBase = trimmed || attachment?.name || "New Chat";
          const newChat = {
            id: createId(),
            sessionId: null,
            title: titleBase.slice(0, 42) + (titleBase.length > 42 ? "…" : ""),
            updatedAt: Date.now(),
            messages: []
          };
          targetId = newChat.id;
          existingMessages = [];
          chatsRef.current = [newChat, ...chatsRef.current];
          setChats((prev) => [newChat, ...prev]);
          setActiveChatId(targetId);
        } else if (existingMessages.length === 0) {
          const titleBase = trimmed || attachment?.name || "New Chat";
          const newTitle = titleBase.slice(0, 42) + (titleBase.length > 42 ? "…" : "");
          setChats((prev) => prev.map((c) => (c.id === targetId ? { ...c, title: newTitle } : c)));
        }

        let content = trimmed;
        let displayContent = trimmed;
        if (attachment) {
          const header = `[Attached file: ${attachment.name}]`;
          displayContent = trimmed ? `${header}\n\n${trimmed}` : header;
          content = `${trimmed ? trimmed + "\n\n" : ""}Attached file (${attachment.name}):\n\`\`\`\n${attachment.content}\n\`\`\``;
        }

        const nextMessages = [...existingMessages, { role: "user", content, displayContent }];
        if (typeof overrideText !== "string") setPromptText("");
        setAttachment(null);

        await runAssistantTurn(targetId, nextMessages);
      },
      [isGenerating, promptText, attachment, activeChatId, activeChat, runAssistantTurn]
    );

    const handleRegenerate = useCallback(async () => {
      if (isGenerating || !activeChat || !activeChat.messages.length) return;
      const msgs = activeChat.messages.slice();
      if (msgs[msgs.length - 1].role === "assistant") msgs.pop();
      if (!msgs.length) return;
      await runAssistantTurn(activeChat.id, msgs);
    }, [isGenerating, activeChat, runAssistantTurn]);

    const handleRenameChat = useCallback((chatId, title) => {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, title } : c)));
    }, []);

    const handleDeleteChat = useCallback(
      (chatId) => {
        if (isGenerating && chatId === activeChatId) return;
        setChats((prev) => {
          const next = prev.filter((c) => c.id !== chatId);
          if (activeChatId === chatId) setActiveChatId(next[0]?.id || null);
          return next;
        });
      },
      [isGenerating, activeChatId]
    );

    const handleTogglePin = useCallback((chatId) => {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, pinned: !c.pinned } : c)));
    }, []);

    const handleDuplicateChat = useCallback((chatId) => {
      const source = chatsRef.current.find((c) => c.id === chatId);
      if (!source) return;
      const copy = {
        ...structuredClone(source),
        id: createId(),
        sessionId: null,
        title: `${source.title || "Chat"} (Copy)`,
        pinned: false,
        updatedAt: Date.now()
      };
      setChats((prev) => [copy, ...prev]);
      setActiveChatId(copy.id);
    }, []);

    return html`
      <div className="app-shell">
        <${Sidebar}
          chats=${chats}
          activeChatId=${activeChatId}
          activeRoute=${activeRoute}
          collapsed=${sidebarCollapsed}
          searchQuery=${searchQuery}
          isGenerating=${isGenerating}
          onNavigate=${navigateTo}
          onOpenSettings=${() => setSettingsOpen(true)}
          onSearchChange=${setSearchQuery}
          onNewChat=${createNewChat}
          onSelectChat=${(id) => {
            if (isGenerating) return;
            setActiveChatId(id);
            if (window.innerWidth <= 900) setSidebarCollapsed(true);
          }}
          onRenameChat=${handleRenameChat}
          onDeleteChat=${handleDeleteChat}
          onTogglePin=${handleTogglePin}
          onDuplicateChat=${handleDuplicateChat}
          onExportChat=${(chat) => downloadJson(chat, `${(chat.title || "chat").replace(/[^a-z0-9_-]/gi, "_")}.json`)}
          onExportAll=${() => downloadJson(chats, `my-ai-history-${new Date().toISOString().slice(0, 10)}.json`)}
          onClearAll=${() => {
            if (isGenerating || !chats.length) return;
            if (!window.confirm("Delete all saved conversations?")) return;
            setChats([]);
            setActiveChatId(null);
          }}
          onCloseMobile=${() => setSidebarCollapsed((s) => !s)}
        />

        <main className="main-stage">
          <${Header}
            sidebarCollapsed=${sidebarCollapsed}
            theme=${theme}
            settings=${settings}
            providerConfig=${PROVIDER_CONFIG}
            onToggleSidebar=${() => setSidebarCollapsed((s) => !s)}
            onOpenModelSelector=${() => setModelSelectorOpen(true)}
            onOpenSettings=${() => setSettingsOpen(true)}
            onToggleTheme=${() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          />

          ${modelProgress &&
          html`
            <div className="progress-banner" role="status" aria-live="polite">
              <div className="progress-banner-row">
                <span>${modelProgress.text || "Loading model..."}</span>
                <span>${Math.max(0, Math.min(100, modelProgress.progress || 0))}%</span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style=${{ width: `${Math.max(0, Math.min(100, modelProgress.progress || 0))}%` }}
                />
              </div>
            </div>
          `}

          <section ref=${viewportRef} className="chat-viewport" aria-live="polite">
            ${activeRoute !== "ai-chat"
              ? html`<${LazyToolView} route=${activeRoute} chatsCount=${chats.length} onNavigate=${navigateTo} />`
              : !activeChat || activeChat.messages.length === 0
              ? html`<${HeroEmptyState} onPickPrompt=${(p) => handleSend(p)} />`
              : html`
                  <${ChatFeed}
                    messages=${activeChat.messages}
                    isGenerating=${isGenerating}
                    statusText=${statusText}
                    renderMarkdown=${renderMarkdown}
                    onRegenerate=${handleRegenerate}
                    onOpenVideoDownloader=${setVideoModalUrl}
                    viewportRef=${viewportRef}
                  />
                `}
          </section>

          ${activeRoute === "ai-chat" &&
          html`
            <${Composer}
              promptText=${promptText}
              attachment=${attachment}
              isGenerating=${isGenerating}
              thinkingMode=${thinkingMode}
              webSearchMode=${webSearchMode}
              onPromptChange=${setPromptText}
              onAttachFile=${setAttachment}
              onRemoveAttachment=${() => setAttachment(null)}
              onToggleThinking=${() => setThinkingMode((v) => !v)}
              onToggleWebSearch=${() => setWebSearchMode((v) => !v)}
              onOpenVideoDownloader=${setVideoModalUrl}
              onSend=${() => handleSend()}
              onStop=${() => abortRef.current && abortRef.current.abort()}
            />
          `}
        </main>

        <${ModelSelectorModal}
          open=${modelSelectorOpen}
          settings=${settings}
          providerConfig=${PROVIDER_CONFIG}
          onSelectProviderModel=${(provider, model) =>
            setSettings((prev) => ({ ...prev, provider, model, customModel: "" }))}
          onOpenSettingsForProvider=${(provider) => {
            setModelSelectorOpen(false);
            setSettings((prev) => ({ ...prev, provider }));
            setSettingsOpen(true);
          }}
          onClose=${() => setModelSelectorOpen(false)}
        />

        <${SettingsModal}
          open=${settingsOpen}
          settings=${settings}
          providerConfig=${PROVIDER_CONFIG}
          personaPrompts=${PERSONA_PROMPTS}
          onFetchOllamaModels=${fetchOllamaModels}
          onSave=${(nextSettings) => {
            setSettings(nextSettings);
            setSettingsOpen(false);
          }}
          onClose=${() => setSettingsOpen(false)}
        />

        ${VideoDownloaderModal &&
        html`
          <${VideoDownloaderModal}
            open=${Boolean(videoModalUrl)}
            initialUrl=${videoModalUrl || ""}
            onClose=${() => setVideoModalUrl(null)}
            onOpenFullDownloader=${(u) => {
              setVideoModalUrl(null);
              const q = u ? `?url=${encodeURIComponent(u)}` : "";
              window.location.hash = `#/video-downloader${q}`;
            }}
          />
        `}
      </div>
    `;
  }

  ReactDOM.createRoot(document.getElementById("root")).render(html`<${App} />`);
})();
