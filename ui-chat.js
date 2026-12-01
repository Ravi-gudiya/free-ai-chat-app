(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useRef, useEffect, useMemo } = React;
  const { html, Icons } = global.AppUI;

  const QUICK_PROMPTS = [
    { label: "Generate Code", icon: "Code", cat: "Coding", prompt: "Write a clean, reusable debounce utility function in TypeScript with usage examples." },
    { label: "Create Website", icon: "Globe", cat: "Coding", prompt: "Design a sleek landing page hero section with modern CSS layout and subtle hover transitions." },
    { label: "Summarize", icon: "Chat", cat: "Research", prompt: "Summarize the key principles of clean system architecture in 5 concise bullet points." },
    { label: "Translate", icon: "Spark", cat: "Writing", prompt: "Translate 'Welcome! How can I help you build today?' into Telugu and Hindi with pronunciation." },
    { label: "Debug", icon: "Terminal", cat: "Debugging", prompt: "Help me systematically debug an async race condition in a JavaScript fetch workflow." },
    { label: "Explain", icon: "Brain", cat: "Learning", prompt: "Explain how attention mechanisms work in transformers using an intuitive everyday analogy." },
    { label: "Brainstorm", icon: "Bolt", cat: "Research", prompt: "Brainstorm 5 high-impact micro-SaaS product ideas a solo developer can ship in a weekend." },
    { label: "Write Email", icon: "Edit", cat: "Writing", prompt: "Draft a crisp, persuasive product launch announcement email for early beta users." },
    { label: "Generate SQL", icon: "Cpu", cat: "Coding", prompt: "Write an optimized PostgreSQL query to get monthly active users with 7-day retention." },
    { label: "Create Image", icon: "Image", cat: "Images", prompt: "Write a detailed prompt and clean SVG illustration code for a futuristic dark-mode dashboard icon." }
  ];

  const CAPABILITIES = ["Coding", "Writing", "Research", "Images", "Learning", "Debugging"];

  function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    return "Good Evening";
  }

  function HeroEmptyState({ onPickPrompt }) {
    const [filterText, setFilterText] = useState("");
    const [activeCategory, setActiveCategory] = useState("");
    const greeting = useMemo(() => getGreeting(), []);

    const visiblePrompts = useMemo(() => {
      const q = filterText.trim().toLowerCase();
      return QUICK_PROMPTS.filter((p) => {
        if (activeCategory && p.cat !== activeCategory) return false;
        if (!q) return true;
        return p.label.toLowerCase().includes(q) || p.prompt.toLowerCase().includes(q);
      });
    }, [filterText, activeCategory]);

    return html`
      <div className="hero-wrap">
        <div className="hero-badge">
          <span className="hero-spark"><${Icons.Spark} size=${13} /></span>
          <span>Workspace Ready</span>
        </div>

        <h1 className="hero-title">${greeting} 👋</h1>
        <p className="hero-subtitle">What are we creating today? Ready to build something amazing?</p>

        <div className="hero-search-bar">
          <span className="hero-search-icon"><${Icons.Search} size=${15} /></span>
          <input
            type="search"
            className="hero-search-input"
            placeholder="Search workflows, prompts, or tasks..."
            value=${filterText}
            onInput=${(e) => setFilterText(e.target.value)}
            aria-label="Search quick prompts"
          />
        </div>

        <div className="capability-strip">
          ${CAPABILITIES.map(
            (cap) => html`
              <button
                key=${cap}
                type="button"
                className=${`capability-tag${activeCategory === cap ? " active" : ""}`}
                onClick=${() => setActiveCategory((prev) => (prev === cap ? "" : cap))}
              >
                ${cap}
              </button>
            `
          )}
        </div>

        <div className="quick-prompts-section">
          <div className="quick-prompts-label">Popular Actions</div>
          <div className="quick-pills">
            ${visiblePrompts.map((item) => {
              const IconComp = Icons[item.icon] || Icons.Spark;
              return html`
                <button
                  key=${item.label}
                  type="button"
                  className="quick-pill"
                  onClick=${() => onPickPrompt(item.prompt)}
                >
                  <${IconComp} size=${14} />
                  <span>${item.label}</span>
                </button>
              `;
            })}
          </div>
        </div>
      </div>
    `;
  }

  function ChatFeed({
    messages,
    isGenerating,
    statusText,
    renderMarkdown,
    onRegenerate,
    onOpenVideoDownloader,
    viewportRef
  }) {
    const [copiedIdx, setCopiedIdx] = useState(null);
    const Svc = global.ProductivityServices;

    const handleCopy = async (text, idx) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedIdx(idx);
        setTimeout(() => setCopiedIdx(null), 1400);
      } catch (_) {
        // ignore clipboard failure
      }
    };

    const handleFeedClick = async (e) => {
      const btn = e.target.closest(".copy-code-btn");
      if (!btn) return;
      const codeEl = btn.closest(".code-block")?.querySelector("pre code");
      if (!codeEl) return;
      try {
        await navigator.clipboard.writeText(codeEl.textContent || "");
        const prev = btn.textContent;
        btn.textContent = "Copied!";
        setTimeout(() => {
          btn.textContent = prev;
        }, 1400);
      } catch (_) {
        // ignore
      }
    };

    return html`
      <div className="messages-feed" onClick=${handleFeedClick}>
        ${messages.map((msg, idx) => {
          const isUser = msg.role === "user";
          const isLast = idx === messages.length - 1;
          const isStreaming = isGenerating && isLast && !isUser;

          return html`
            <div key=${idx} className=${`msg-row ${msg.role}`}>
              <div className=${`msg-avatar ${msg.role}`}>
                ${isUser ? "You" : html`<${Icons.Spark} size=${15} />`}
              </div>

              <div className="msg-body-col">
                ${isUser
                  ? html`<div className="msg-bubble">${msg.displayContent || msg.content}</div>`
                  : isStreaming && !msg.content
                  ? html`
                      <div className="msg-bubble">
                        <div className="typing-indicator">
                          <span className="typing-dots"><span /><span /><span /></span>
                          <span>${statusText || "Thinking..."}</span>
                        </div>
                      </div>
                    `
                  : html`
                      <div
                        className="msg-bubble markdown-body"
                        dangerouslySetInnerHTML=${{ __html: renderMarkdown(msg.content) }}
                      />
                    `}

                ${!isStreaming &&
                Svc?.extractSupportedVideoUrls &&
                (() => {
                  const videoUrls = Svc.extractSupportedVideoUrls(msg.displayContent || msg.content || "");
                  if (!videoUrls.length) return null;
                  return html`
                    <div className="chat-media-links">
                      ${videoUrls.slice(0, 3).map((vUrl) => {
                        const plat = Svc.detectVideoPlatform ? Svc.detectVideoPlatform(vUrl) : null;
                        return html`
                          <button
                            key=${vUrl}
                            type="button"
                            className="chat-media-link-btn"
                            onClick=${() => onOpenVideoDownloader && onOpenVideoDownloader(vUrl)}
                            title=${vUrl}
                          >
                            <span className=${`platform-badge ${plat || ""}`}>
                              ${plat === "instagram" ? "Instagram" : "YouTube"}
                            </span>
                            <span>Preview & Download</span>
                          </button>
                        `;
                      })}
                    </div>
                  `;
                })()}

                ${!isStreaming &&
                html`
                  <div className="msg-actions">
                    <button
                      type="button"
                      className="msg-action-pill"
                      onClick=${() => handleCopy(msg.content, idx)}
                    >
                      <${Icons.Copy} size=${12} />
                      <span>${copiedIdx === idx ? "Copied!" : "Copy"}</span>
                    </button>
                    ${!isUser &&
                    isLast &&
                    !isGenerating &&
                    html`
                      <button
                        type="button"
                        className="msg-action-pill"
                        onClick=${onRegenerate}
                      >
                        <${Icons.Refresh} size=${12} />
                        <span>Regenerate</span>
                      </button>
                    `}
                  </div>
                `}
              </div>
            </div>
          `;
        })}
      </div>
    `;
  }

  function Composer({
    promptText,
    attachment,
    isGenerating,
    thinkingMode,
    webSearchMode,
    onPromptChange,
    onAttachFile,
    onRemoveAttachment,
    onToggleThinking,
    onToggleWebSearch,
    onOpenVideoDownloader,
    onSend,
    onStop
  }) {
    const [listening, setListening] = useState(false);
    const textareaRef = useRef(null);
    const fileInputRef = useRef(null);
    const recognitionRef = useRef(null);

    useEffect(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.style.height = "auto";
      ta.style.height = `${Math.min(ta.scrollHeight, 180)}px`;
    }, [promptText]);

    const handleFileSelect = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 200 * 1024) {
        alert("Please choose a text or code file smaller than 200 KB.");
        e.target.value = "";
        return;
      }
      const content = await file.text();
      onAttachFile({ name: file.name, content });
    };

    const toggleVoice = () => {
      const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (!SpeechRec) {
        alert("Voice dictation is supported in Chrome and Edge browsers.");
        return;
      }
      if (listening && recognitionRef.current) {
        recognitionRef.current.stop();
        setListening(false);
        return;
      }
      const rec = new SpeechRec();
      rec.lang = "en-US";
      rec.interimResults = false;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          onPromptChange((promptText ? promptText + " " : "") + transcript);
        }
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    };

    const insertImagePrompt = () => {
      const template = "Create a detailed visual concept and clean SVG graphic for: ";
      if (!promptText.trim()) {
        onPromptChange(template);
      } else if (!promptText.startsWith(template)) {
        onPromptChange(`${template}${promptText}`);
      }
      textareaRef.current?.focus();
    };

    const canSend = !isGenerating && (promptText.trim().length > 0 || Boolean(attachment));

    return html`
      <footer className="composer-dock">
        <div className="composer-shell">
          ${global.ProductivityServices?.extractSupportedVideoUrls &&
          (() => {
            const Svc = global.ProductivityServices;
            const composerUrls = Svc.extractSupportedVideoUrls(promptText || "");
            if (!composerUrls.length) return null;
            return html`
              <div className="chat-media-links composer-media-links">
                ${composerUrls.slice(0, 2).map((vUrl) => {
                  const plat = Svc.detectVideoPlatform ? Svc.detectVideoPlatform(vUrl) : null;
                  return html`
                    <button
                      key=${vUrl}
                      type="button"
                      className="chat-media-link-btn"
                      onClick=${() => onOpenVideoDownloader && onOpenVideoDownloader(vUrl)}
                      title=${vUrl}
                    >
                      <span className=${`platform-badge ${plat || ""}`}>
                        ${plat === "instagram" ? "Instagram" : "YouTube"}
                      </span>
                      <span>Preview & Download Video</span>
                    </button>
                  `;
                })}
              </div>
            `;
          })()}
          ${attachment &&
          html`
            <div className="attachment-chip">
              <${Icons.Paperclip} size=${13} />
              <span>${attachment.name}</span>
              <button
                type="button"
                className="attachment-remove"
                aria-label="Remove attachment"
                onClick=${() => {
                  onRemoveAttachment();
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                ✕
              </button>
            </div>
          `}

          <form
            className="composer-card"
            onSubmit=${(e) => {
              e.preventDefault();
              if (canSend) onSend();
            }}
          >
            <div className="composer-inner">
              <textarea
                ref=${textareaRef}
                className="composer-textarea"
                rows="1"
                placeholder="Ask anything..."
                aria-label="Ask anything"
                value=${promptText}
                onInput=${(e) => onPromptChange(e.target.value)}
                onKeyDown=${(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (canSend) onSend();
                  }
                }}
              />

              <div className="composer-toolbar">
                <div className="composer-tools-left">
                  <input
                    ref=${fileInputRef}
                    type="file"
                    accept=".txt,.md,.json,.js,.ts,.py,.html,.css,.csv,.xml,.log,.svg"
                    hidden
                    onChange=${handleFileSelect}
                  />
                  <button
                    type="button"
                    className="tool-chip"
                    onClick=${() => fileInputRef.current?.click()}
                    title="Attach file"
                  >
                    <${Icons.Paperclip} size=${14} />
                    <span className="tool-chip-label">Attach</span>
                  </button>

                  <button
                    type="button"
                    className="tool-chip"
                    onClick=${insertImagePrompt}
                    title="Image & SVG creation prompt"
                  >
                    <${Icons.Image} size=${14} />
                    <span className="tool-chip-label">Image</span>
                  </button>

                  <button
                    type="button"
                    className=${`tool-chip${webSearchMode ? " active" : ""}`}
                    onClick=${onToggleWebSearch}
                    title="Toggle Web Search style answers"
                  >
                    <${Icons.Globe} size=${14} />
                    <span className="tool-chip-label">Web Search</span>
                  </button>

                  <button
                    type="button"
                    className=${`tool-chip${thinkingMode ? " active" : ""}`}
                    onClick=${onToggleThinking}
                    title="Toggle step-by-step Thinking Mode"
                  >
                    <${Icons.Brain} size=${14} />
                    <span className="tool-chip-label">Thinking</span>
                  </button>
                </div>

                <div className="composer-tools-right">
                  <button
                    type="button"
                    className=${`tool-chip${listening ? " listening" : ""}`}
                    onClick=${toggleVoice}
                    title="Voice input"
                    aria-label="Voice input"
                  >
                    <${Icons.Mic} size=${14} />
                  </button>

                  ${isGenerating
                    ? html`
                        <button type="button" className="stop-pill-btn" onClick=${onStop}>
                          <${Icons.Stop} size=${13} />
                          <span>Stop</span>
                        </button>
                      `
                    : html`
                        <button type="submit" className="send-pill-btn" disabled=${!canSend}>
                          <span>Send</span>
                          <${Icons.Send} size=${14} />
                        </button>
                      `}
                </div>
              </div>
            </div>
          </form>

          <p className="composer-footnote">
            AI responses may be inaccurate. Your chats remain saved locally in your browser.
          </p>
        </div>
      </footer>
    `;
  }

  global.AppComponents = global.AppComponents || {};
  global.AppComponents.HeroEmptyState = HeroEmptyState;
  global.AppComponents.ChatFeed = ChatFeed;
  global.AppComponents.Composer = Composer;
})(window);
