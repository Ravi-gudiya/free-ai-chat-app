(function () {
  "use strict";

  const { renderMarkdown } = window.FreeChatMarkdown;
  const { PROVIDER_CONFIG, DEFAULT_CUSTOM_API_URL, normalizeGeminiModel, streamChatResponse, fetchOllamaModels } = window.FreeChatProviders;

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
        model: "default",
        customModel: "",
        customApiUrl: DEFAULT_CUSTOM_API_URL,
        apiKeys: { gemini: "", groq: "", openrouter: "" },
        ollamaUrl: "http://localhost:11434",
        persona: "general",
        systemPrompt: PERSONA_PROMPTS.general,
        temperature: 0.7
      }
    : {
        provider: "webllm",
        model: "SmolLM2-360M-Instruct-q4f16_1-MLC",
        customModel: "",
        customApiUrl: "",
        apiKeys: { gemini: "", groq: "", openrouter: "" },
        ollamaUrl: "http://localhost:11434",
        persona: "general",
        systemPrompt: PERSONA_PROMPTS.general,
        temperature: 0.7
      };

  const state = {
    chats: [],
    activeChatId: null,
    settings: loadSettings(),
    theme: localStorage.getItem(STORAGE_KEYS.theme) || "dark",
    searchQuery: "",
    attachment: null,
    isGenerating: false,
    abortController: null
  };

  const el = {
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    sidebar: document.getElementById("sidebar"),
    newChatBtn: document.getElementById("newChatBtn"),
    searchChatsInput: document.getElementById("searchChatsInput"),
    chatList: document.getElementById("chatList"),
    activeProviderPill: document.getElementById("activeProviderPill"),
    activeProviderLabel: document.getElementById("activeProviderLabel"),
    exportChatsBtn: document.getElementById("exportChatsBtn"),
    clearChatsBtn: document.getElementById("clearChatsBtn"),

    menuToggleBtn: document.getElementById("menuToggleBtn"),
    providerQuickBtn: document.getElementById("providerQuickBtn"),
    topbarProviderBadge: document.getElementById("topbarProviderBadge"),
    topbarModelName: document.getElementById("topbarModelName"),
    personaSelect: document.getElementById("personaSelect"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    openSettingsBtn: document.getElementById("openSettingsBtn"),

    modelProgressBanner: document.getElementById("modelProgressBanner"),
    modelProgressText: document.getElementById("modelProgressText"),
    modelProgressPct: document.getElementById("modelProgressPct"),
    modelProgressFill: document.getElementById("modelProgressFill"),

    messagesContainer: document.getElementById("messagesContainer"),
    emptyState: document.getElementById("emptyState"),
    messagesList: document.getElementById("messagesList"),

    attachmentChip: document.getElementById("attachmentChip"),
    attachmentName: document.getElementById("attachmentName"),
    removeAttachmentBtn: document.getElementById("removeAttachmentBtn"),
    chatForm: document.getElementById("chatForm"),
    fileInput: document.getElementById("fileInput"),
    promptInput: document.getElementById("promptInput"),
    stopBtn: document.getElementById("stopBtn"),
    sendBtn: document.getElementById("sendBtn"),

    settingsModal: document.getElementById("settingsModal"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    providerSelect: document.getElementById("providerSelect"),
    customApiUrlGroup: document.getElementById("customApiUrlGroup"),
    customApiUrlInput: document.getElementById("customApiUrlInput"),
    providerInfoBox: document.getElementById("providerInfoBox"),
    modelSelect: document.getElementById("modelSelect"),
    customModelGroup: document.getElementById("customModelGroup"),
    customModelInput: document.getElementById("customModelInput"),
    apiKeyGroup: document.getElementById("apiKeyGroup"),
    apiKeyInput: document.getElementById("apiKeyInput"),
    toggleApiKeyBtn: document.getElementById("toggleApiKeyBtn"),
    ollamaUrlGroup: document.getElementById("ollamaUrlGroup"),
    ollamaUrlInput: document.getElementById("ollamaUrlInput"),
    fetchOllamaModelsBtn: document.getElementById("fetchOllamaModelsBtn"),
    systemPromptInput: document.getElementById("systemPromptInput"),
    temperatureInput: document.getElementById("temperatureInput"),
    temperatureValue: document.getElementById("temperatureValue"),
    cancelSettingsBtn: document.getElementById("cancelSettingsBtn"),
    saveSettingsBtn: document.getElementById("saveSettingsBtn")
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
        merged.model = "default";
      } else if (merged.provider === "demo" && !DEFAULT_CUSTOM_API_URL) {
        merged.provider = "webllm";
        merged.model = "SmolLM2-360M-Instruct-q4f16_1-MLC";
      }
      if (merged.provider === "custom" && !merged.customApiUrl) {
        if (DEFAULT_CUSTOM_API_URL) {
          merged.customApiUrl = DEFAULT_CUSTOM_API_URL;
        } else {
          merged.provider = "webllm";
          merged.model = "SmolLM2-360M-Instruct-q4f16_1-MLC";
        }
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

  function saveSettingsToStorage() {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings));
  }

  function loadChats() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.chats) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch (_) {
      return [];
    }
  }

  function saveChats() {
    localStorage.setItem(STORAGE_KEYS.chats, JSON.stringify(state.chats));
  }

  function createId() {
    return (crypto.randomUUID && crypto.randomUUID()) || `id_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function getActiveChat() {
    return state.chats.find((c) => c.id === state.activeChatId) || null;
  }

  function createNewChat() {
    const chat = {
      id: createId(),
      title: "New Chat",
      updatedAt: Date.now(),
      messages: []
    };
    state.chats.unshift(chat);
    state.activeChatId = chat.id;
    saveChats();
    renderChatList();
    renderMessages();
    closeSidebarOnMobile();
    el.promptInput.focus();
    return chat;
  }

  function deleteChat(chatId) {
    state.chats = state.chats.filter((c) => c.id !== chatId);
    if (state.activeChatId === chatId) {
      state.activeChatId = state.chats[0]?.id || null;
    }
    saveChats();
    renderChatList();
    renderMessages();
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    el.themeToggleBtn.textContent = theme === "dark" ? "☀" : "🌙";
  }

  function updateProviderDisplay() {
    const cfg = PROVIDER_CONFIG[state.settings.provider] || PROVIDER_CONFIG.demo;
    const modelName = (state.settings.customModel && state.settings.customModel.trim()) || state.settings.model;
    const modelEntry = cfg.models.find((m) => m.id === modelName);
    const shortModel = modelEntry ? modelEntry.label : modelName;

    el.topbarProviderBadge.textContent = cfg.badge;
    el.topbarModelName.textContent = `${cfg.name} • ${shortModel}`;
    el.activeProviderLabel.textContent = `${cfg.name} (${cfg.badge})`;

    const dot = el.activeProviderPill.querySelector(".status-dot");
    if (dot) {
      dot.classList.toggle("demo", state.settings.provider === "demo");
    }
    el.personaSelect.value = state.settings.persona || "general";
  }

  function renderChatList() {
    const query = state.searchQuery.trim().toLowerCase();
    const filtered = state.chats.filter((chat) => {
      if (!query) return true;
      return (
        chat.title.toLowerCase().includes(query) ||
        chat.messages.some((m) => m.content.toLowerCase().includes(query))
      );
    });

    el.chatList.innerHTML = "";
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.style.padding = "14px 10px";
      empty.style.fontSize = "12.5px";
      empty.style.color = "var(--text-muted)";
      empty.textContent = query ? "No matching chats." : "No saved chats yet.";
      el.chatList.appendChild(empty);
      return;
    }

    for (const chat of filtered) {
      const item = document.createElement("div");
      item.className = `chat-item${chat.id === state.activeChatId ? " active" : ""}`;
      item.setAttribute("role", "button");
      item.tabIndex = 0;

      const title = document.createElement("span");
      title.className = "chat-item-title";
      title.textContent = chat.title || "New Chat";

      const delBtn = document.createElement("button");
      delBtn.className = "chat-delete-btn";
      delBtn.type = "button";
      delBtn.title = "Delete chat";
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteChat(chat.id);
      });

      item.addEventListener("click", () => {
        if (state.isGenerating) return;
        state.activeChatId = chat.id;
        renderChatList();
        renderMessages();
        closeSidebarOnMobile();
      });
      item.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          item.click();
        }
      });

      item.append(title, delBtn);
      el.chatList.appendChild(item);
    }
  }

  function renderMessageNode(msg, index, totalMessages, isStreamingNode = false) {
    const row = document.createElement("div");
    row.className = `message-row ${msg.role}`;

    const avatar = document.createElement("div");
    avatar.className = `avatar ${msg.role === "user" ? "user" : "ai"}`;
    avatar.textContent = msg.role === "user" ? "You" : "✦";

    const wrap = document.createElement("div");
    wrap.className = "message-content-wrap";

    const bubble = document.createElement("div");
    bubble.className = `message-bubble${msg.role === "assistant" ? " markdown-body" : ""}`;
    if (msg.role === "user") {
      bubble.textContent = msg.displayContent || msg.content;
    } else {
      if (isStreamingNode && !msg.content) {
        bubble.innerHTML = "<em>Thinking...</em>";
      } else {
        bubble.innerHTML = renderMarkdown(msg.content);
      }
      if (isStreamingNode) bubble.classList.add("typing-cursor");
    }

    const actions = document.createElement("div");
    actions.className = "message-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "msg-action-btn";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", () => copyText(msg.content, copyBtn));
    actions.appendChild(copyBtn);

    if (msg.role === "assistant" && index === totalMessages - 1 && !state.isGenerating) {
      const regenBtn = document.createElement("button");
      regenBtn.type = "button";
      regenBtn.className = "msg-action-btn";
      regenBtn.textContent = "↻ Regenerate";
      regenBtn.addEventListener("click", () => regenerateLastResponse());
      actions.appendChild(regenBtn);
    }

    wrap.append(bubble, actions);
    row.append(avatar, wrap);
    return { row, bubble };
  }

  function renderMessages() {
    const chat = getActiveChat();
    const hasMessages = Boolean(chat && chat.messages.length > 0);
    el.emptyState.classList.toggle("hidden", hasMessages);
    el.messagesList.innerHTML = "";

    if (!hasMessages) return;

    chat.messages.forEach((msg, idx) => {
      const isLastStreaming = state.isGenerating && idx === chat.messages.length - 1 && msg.role === "assistant";
      const { row } = renderMessageNode(msg, idx, chat.messages.length, isLastStreaming);
      el.messagesList.appendChild(row);
    });

    scrollToBottom();
  }

  function scrollToBottom() {
    el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight;
  }

  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const prev = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(() => {
        btn.textContent = prev;
      }, 1400);
    } catch (_) {
      // ignore clipboard errors
    }
  }

  function updateComposerButtons() {
    const hasInput = el.promptInput.value.trim().length > 0 || Boolean(state.attachment);
    el.sendBtn.disabled = state.isGenerating || !hasInput;
    el.sendBtn.classList.toggle("hidden", state.isGenerating);
    el.stopBtn.classList.toggle("hidden", !state.isGenerating);
  }

  function autoResizeTextarea() {
    el.promptInput.style.height = "auto";
    el.promptInput.style.height = `${Math.min(el.promptInput.scrollHeight, 180)}px`;
  }

  function setAttachment(fileObj) {
    state.attachment = fileObj;
    if (fileObj) {
      el.attachmentName.textContent = `📎 ${fileObj.name}`;
      el.attachmentChip.classList.remove("hidden");
    } else {
      el.attachmentName.textContent = "";
      el.attachmentChip.classList.add("hidden");
      el.fileInput.value = "";
    }
    updateComposerButtons();
  }

  function showModelProgress(info) {
    if (!info) return;
    if (info.done) {
      el.modelProgressBanner.classList.add("hidden");
      return;
    }
    el.modelProgressBanner.classList.remove("hidden");
    el.modelProgressText.textContent = info.text || "Loading model...";
    const pct = Math.max(0, Math.min(100, info.progress || 0));
    el.modelProgressPct.textContent = `${pct}%`;
    el.modelProgressFill.style.width = `${pct}%`;
  }

  async function sendMessage(rawText) {
    if (state.isGenerating) return;
    const trimmed = rawText.trim();
    if (!trimmed && !state.attachment) return;

    let chat = getActiveChat();
    if (!chat) chat = createNewChat();

    let content = trimmed;
    let displayContent = trimmed;
    if (state.attachment) {
      const fileHeader = `[Attached file: ${state.attachment.name}]`;
      displayContent = trimmed ? `${fileHeader}\n\n${trimmed}` : fileHeader;
      content = `${trimmed ? trimmed + "\n\n" : ""}Attached file (${state.attachment.name}):\n\`\`\`\n${state.attachment.content}\n\`\`\``;
    }

    if (chat.messages.length === 0) {
      const titleBase = trimmed || state.attachment?.name || "New Chat";
      chat.title = titleBase.slice(0, 42) + (titleBase.length > 42 ? "…" : "");
    }

    chat.messages.push({ role: "user", content, displayContent });
    chat.updatedAt = Date.now();

    el.promptInput.value = "";
    autoResizeTextarea();
    setAttachment(null);
    saveChats();
    renderChatList();

    await runAssistantTurn(chat);
  }

  async function regenerateLastResponse() {
    if (state.isGenerating) return;
    const chat = getActiveChat();
    if (!chat || !chat.messages.length) return;
    if (chat.messages[chat.messages.length - 1].role === "assistant") {
      chat.messages.pop();
    }
    if (!chat.messages.length) return;
    await runAssistantTurn(chat);
  }

  async function runAssistantTurn(chat) {
    const contextMessages = chat.messages.map((m) => ({ role: m.role, content: m.content }));
    const assistantMsg = { role: "assistant", content: "" };
    chat.messages.push(assistantMsg);

    state.isGenerating = true;
    state.abortController = new AbortController();
    updateComposerButtons();
    renderMessages();

    const lastBubble = el.messagesList.lastElementChild?.querySelector(".message-bubble");

    try {
      await streamChatResponse({
        provider: state.settings.provider,
        model: state.settings.model,
        customModel: state.settings.customModel,
        customApiUrl: state.settings.customApiUrl,
        apiKeys: state.settings.apiKeys,
        ollamaUrl: state.settings.ollamaUrl,
        messages: contextMessages,
        systemPrompt: state.settings.systemPrompt,
        temperature: Number(state.settings.temperature),
        signal: state.abortController.signal,
        onModelProgress: showModelProgress,
        onStatus: (statusText) => {
          if (!assistantMsg.content && lastBubble) {
            const em = document.createElement("em");
            em.textContent = statusText;
            lastBubble.innerHTML = "";
            lastBubble.appendChild(em);
            scrollToBottom();
          }
        },
        onToken: (_, fullText) => {
          assistantMsg.content = fullText;
          if (lastBubble) {
            lastBubble.innerHTML = renderMarkdown(fullText);
            scrollToBottom();
          }
        }
      });

      if (!assistantMsg.content) {
        assistantMsg.content = "_(No response returned)_";
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        assistantMsg.content = assistantMsg.content
          ? `${assistantMsg.content}\n\n_(Generation stopped)_`
          : "_(Generation stopped)_";
      } else {
        assistantMsg.content = `**Error:** ${err?.message || "Failed to generate response."}`;
      }
      el.modelProgressBanner.classList.add("hidden");
    } finally {
      state.isGenerating = false;
      state.abortController = null;
      chat.updatedAt = Date.now();
      saveChats();
      updateComposerButtons();
      renderMessages();
    }
  }

  /* Settings Modal */
  function populateSettingsModal(providerOverride) {
    const provider = providerOverride || state.settings.provider;
    const cfg = PROVIDER_CONFIG[provider] || PROVIDER_CONFIG.demo;

    el.providerSelect.value = provider;
    el.providerInfoBox.innerHTML = cfg.infoHtml;

    el.modelSelect.innerHTML = "";
    for (const m of cfg.models) {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.label;
      el.modelSelect.appendChild(opt);
    }

    const currentModelMatches = cfg.models.some((m) => m.id === state.settings.model);
    if (provider === state.settings.provider && currentModelMatches) {
      el.modelSelect.value = state.settings.model;
    }

    el.customApiUrlGroup.classList.toggle("hidden", provider !== "custom");
    el.customApiUrlInput.value = state.settings.customApiUrl || DEFAULT_CUSTOM_API_URL || "";

    el.apiKeyGroup.classList.toggle("hidden", !cfg.requiresKey);
    if (cfg.requiresKey) {
      el.apiKeyInput.value = state.settings.apiKeys[provider] || "";
    }

    const supportsCustom = provider === "openrouter" || provider === "ollama" || provider === "gemini" || provider === "groq";
    el.customModelGroup.classList.toggle("hidden", !supportsCustom);
    el.customModelInput.value = provider === state.settings.provider ? state.settings.customModel || "" : "";

    el.ollamaUrlGroup.classList.toggle("hidden", provider !== "ollama");
    el.ollamaUrlInput.value = state.settings.ollamaUrl || "http://localhost:11434";

    el.systemPromptInput.value = state.settings.systemPrompt || PERSONA_PROMPTS.general;
    el.temperatureInput.value = String(state.settings.temperature ?? 0.7);
    el.temperatureValue.textContent = el.temperatureInput.value;
  }

  function openSettingsModal() {
    populateSettingsModal();
    el.settingsModal.classList.remove("hidden");
  }

  function closeSettingsModal() {
    el.settingsModal.classList.add("hidden");
    el.apiKeyInput.type = "password";
    el.toggleApiKeyBtn.textContent = "Show";
  }

  function saveSettingsFromModal() {
    const provider = el.providerSelect.value;
    const cfg = PROVIDER_CONFIG[provider] || PROVIDER_CONFIG.demo;

    state.settings.provider = provider;
    state.settings.model = el.modelSelect.value;
    state.settings.customModel = el.customModelInput.value.trim();
    state.settings.customApiUrl = el.customApiUrlInput.value.trim();
    if (cfg.requiresKey) {
      state.settings.apiKeys[provider] = el.apiKeyInput.value.trim();
    }
    state.settings.ollamaUrl = el.ollamaUrlInput.value.trim() || "http://localhost:11434";
    state.settings.systemPrompt = el.systemPromptInput.value.trim() || PERSONA_PROMPTS.general;
    state.settings.temperature = Number(el.temperatureInput.value);

    saveSettingsToStorage();
    updateProviderDisplay();
    closeSettingsModal();
  }

  function openSidebarOnMobile() {
    el.sidebar.classList.add("open");
    el.sidebarBackdrop.classList.add("open");
  }

  function closeSidebarOnMobile() {
    el.sidebar.classList.remove("open");
    el.sidebarBackdrop.classList.remove("open");
  }

  function exportAllChats() {
    const blob = new Blob([JSON.stringify(state.chats, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `freechat-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    el.newChatBtn.addEventListener("click", () => {
      if (!state.isGenerating) createNewChat();
    });

    el.searchChatsInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderChatList();
    });

    el.exportChatsBtn.addEventListener("click", exportAllChats);

    el.clearChatsBtn.addEventListener("click", () => {
      if (state.isGenerating) return;
      if (!state.chats.length) return;
      if (!window.confirm("Delete all saved chats?")) return;
      state.chats = [];
      state.activeChatId = null;
      saveChats();
      renderChatList();
      renderMessages();
    });

    el.menuToggleBtn.addEventListener("click", openSidebarOnMobile);
    el.sidebarBackdrop.addEventListener("click", closeSidebarOnMobile);

    el.openSettingsBtn.addEventListener("click", openSettingsModal);
    el.providerQuickBtn.addEventListener("click", openSettingsModal);
    el.activeProviderPill.addEventListener("click", openSettingsModal);
    el.activeProviderPill.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openSettingsModal();
      }
    });

    el.closeSettingsBtn.addEventListener("click", closeSettingsModal);
    el.cancelSettingsBtn.addEventListener("click", closeSettingsModal);
    el.settingsModal.addEventListener("click", (e) => {
      if (e.target === el.settingsModal) closeSettingsModal();
    });

    el.providerSelect.addEventListener("change", (e) => {
      populateSettingsModal(e.target.value);
    });

    el.toggleApiKeyBtn.addEventListener("click", () => {
      const hidden = el.apiKeyInput.type === "password";
      el.apiKeyInput.type = hidden ? "text" : "password";
      el.toggleApiKeyBtn.textContent = hidden ? "Hide" : "Show";
    });

    el.temperatureInput.addEventListener("input", (e) => {
      el.temperatureValue.textContent = e.target.value;
    });

    el.fetchOllamaModelsBtn.addEventListener("click", async () => {
      el.fetchOllamaModelsBtn.disabled = true;
      el.fetchOllamaModelsBtn.textContent = "Loading...";
      try {
        const models = await fetchOllamaModels(el.ollamaUrlInput.value);
        if (models.length) {
          el.modelSelect.innerHTML = "";
          for (const m of models) {
            const opt = document.createElement("option");
            opt.value = m.id;
            opt.textContent = m.label;
            el.modelSelect.appendChild(opt);
          }
        }
      } catch (err) {
        alert(`Could not connect to Ollama: ${err.message}`);
      } finally {
        el.fetchOllamaModelsBtn.disabled = false;
        el.fetchOllamaModelsBtn.textContent = "Refresh Models";
      }
    });

    el.saveSettingsBtn.addEventListener("click", saveSettingsFromModal);

    el.personaSelect.addEventListener("change", (e) => {
      const persona = e.target.value;
      state.settings.persona = persona;
      state.settings.systemPrompt = PERSONA_PROMPTS[persona] || PERSONA_PROMPTS.general;
      saveSettingsToStorage();
    });

    el.themeToggleBtn.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    document.querySelectorAll(".starter-card").forEach((card) => {
      card.addEventListener("click", () => {
        const prompt = card.getAttribute("data-prompt") || "";
        if (prompt) sendMessage(prompt);
      });
    });

    el.promptInput.addEventListener("input", () => {
      autoResizeTextarea();
      updateComposerButtons();
    });

    el.promptInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (!state.isGenerating) sendMessage(el.promptInput.value);
      }
    });

    el.chatForm.addEventListener("submit", (e) => {
      e.preventDefault();
      sendMessage(el.promptInput.value);
    });

    el.stopBtn.addEventListener("click", () => {
      if (state.abortController) state.abortController.abort();
    });

    el.fileInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 200 * 1024) {
        alert("Please choose a text/code file smaller than 200 KB.");
        el.fileInput.value = "";
        return;
      }
      const text = await file.text();
      setAttachment({ name: file.name, content: text });
    });

    el.removeAttachmentBtn.addEventListener("click", () => setAttachment(null));

    el.messagesList.addEventListener("click", (e) => {
      const copyCodeBtn = e.target.closest(".copy-code-btn");
      if (!copyCodeBtn) return;
      const codeEl = copyCodeBtn.closest(".code-block")?.querySelector("pre code");
      if (codeEl) copyText(codeEl.textContent || "", copyCodeBtn);
    });
  }

  function init() {
    state.chats = loadChats();
    state.activeChatId = state.chats[0]?.id || null;

    applyTheme(state.theme);
    updateProviderDisplay();
    renderChatList();
    renderMessages();
    updateComposerButtons();
    bindEvents();
  }

  init();
})();
