(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useEffect, useMemo } = React;
  const { html, Icons } = global.AppUI;

  const NAV_SECTIONS = [
    {
      title: "AI",
      items: [{ route: "ai-chat", label: "AI Chat", icon: "Spark" }]
    },
    {
      title: "Document Tools",
      items: [
        { route: "edit-pdf", label: "Edit PDF", icon: "Edit" },
        { route: "convert", label: "Convert Documents", icon: "FileText" },
        { route: "merge-pdf", label: "Merge PDF", icon: "Layers" },
        { route: "split-pdf", label: "Split PDF", icon: "Scissors" },
        { route: "compress-pdf", label: "Compress PDF", icon: "Compress" },
        { route: "ocr", label: "OCR (Image to Text)", icon: "Scan" }
      ]
    },
    {
      title: "Media Tools",
      items: [
        { route: "video-downloader", label: "Video Downloader", icon: "Film" },
        { route: "audio-extractor", label: "Audio Extractor", icon: "Music" },
        { route: "video-converter", label: "Video Converter", icon: "Sliders" },
        { route: "video-compressor", label: "Video Compressor", icon: "Compress" }
      ]
    },
    {
      title: "Utilities",
      items: [
        { route: "qr", label: "QR Generator", icon: "QrCode" },
        { route: "password", label: "Password Generator", icon: "Key" },
        { route: "json", label: "JSON Formatter", icon: "Braces" }
      ]
    }
  ];

  function formatTimestamp(ts) {
    if (!ts) return "Just now";
    const diff = Date.now() - ts;
    if (diff < 60000) return "Just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    const date = new Date(ts);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  function groupChatsByDate(chats) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const yesterdayMs = todayMs - 86400000;

    const groups = { Pinned: [], Today: [], Yesterday: [], Earlier: [] };
    for (const chat of chats) {
      if (chat.pinned) {
        groups.Pinned.push(chat);
        continue;
      }
      const ts = chat.updatedAt || 0;
      if (ts >= todayMs) groups.Today.push(chat);
      else if (ts >= yesterdayMs) groups.Yesterday.push(chat);
      else groups.Earlier.push(chat);
    }
    return Object.entries(groups).filter(([, items]) => items.length > 0);
  }

  function Sidebar({
    chats,
    activeChatId,
    activeRoute,
    collapsed,
    searchQuery,
    isGenerating,
    onNavigate,
    onOpenSettings,
    onSearchChange,
    onNewChat,
    onSelectChat,
    onRenameChat,
    onDeleteChat,
    onTogglePin,
    onDuplicateChat,
    onExportChat,
    onExportAll,
    onClearAll,
    onCloseMobile
  }) {
    const [menuState, setMenuState] = useState(null);
    const [renamingId, setRenamingId] = useState(null);
    const [renameDraft, setRenameDraft] = useState("");
    const [openSections, setOpenSections] = useState({
      AI: true,
      "Document Tools": true,
      "Media Tools": false,
      Utilities: false
    });

    useEffect(() => {
      for (const sec of NAV_SECTIONS) {
        if (sec.items.some((i) => i.route === activeRoute)) {
          setOpenSections((prev) => ({ ...prev, [sec.title]: true }));
        }
      }
    }, [activeRoute]);

    useEffect(() => {
      if (!menuState) return;
      const close = () => setMenuState(null);
      window.addEventListener("click", close);
      window.addEventListener("scroll", close, true);
      return () => {
        window.removeEventListener("click", close);
        window.removeEventListener("scroll", close, true);
      };
    }, [menuState]);

    const grouped = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      const filtered = chats.filter((chat) => {
        if (!q) return true;
        return (
          (chat.title || "").toLowerCase().includes(q) ||
          (chat.messages || []).some((m) => (m.content || "").toLowerCase().includes(q))
        );
      });
      return groupChatsByDate(filtered);
    }, [chats, searchQuery]);

    const openContextMenu = (e, chat) => {
      e.preventDefault();
      e.stopPropagation();
      const x = Math.min(e.clientX, window.innerWidth - 190);
      const y = Math.min(e.clientY, window.innerHeight - 210);
      setMenuState({ x, y, chat });
    };

    const startRename = (chat) => {
      setRenamingId(chat.id);
      setRenameDraft(chat.title || "New Chat");
      setMenuState(null);
    };

    const commitRename = (chatId) => {
      const clean = renameDraft.trim();
      if (clean) onRenameChat(chatId, clean);
      setRenamingId(null);
    };

    return html`
      <div className=${`sidebar-scrim${collapsed ? "" : " open"}`} onClick=${onCloseMobile} />
      <aside className=${`sidebar${collapsed ? " collapsed" : ""}`} aria-label="Navigation & Conversations">
        <div className="sidebar-inner">
          <div className="sidebar-top">
            <div className="sidebar-brand-row">
              <div className="brand-mark">
                <span className="brand-orb"><${Icons.Spark} size=${16} /></span>
                <span>My AI</span>
              </div>
              <button
                type="button"
                className="icon-pill-btn"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                onClick=${onCloseMobile}
              >
                <${Icons.Sidebar} size=${15} />
              </button>
            </div>

            <button
              type="button"
              className="new-chat-btn"
              onClick=${() => {
                onNavigate("ai-chat");
                onNewChat();
              }}
              disabled=${isGenerating}
            >
              <${Icons.Plus} size=${16} />
              <span>New Chat</span>
            </button>
          </div>

          <div className="sidebar-scroll">
            <div className="nav-menu">
              <button
                type="button"
                className=${`nav-item${activeRoute === "home" ? " active" : ""}`}
                onClick=${() => onNavigate("home")}
              >
                <${Icons.Home} size=${15} />
                <span>Home</span>
              </button>

              ${NAV_SECTIONS.map((sec) => {
                const isOpen = openSections[sec.title];
                return html`
                  <div key=${sec.title} className="nav-section">
                    <button
                      type="button"
                      className="nav-section-toggle"
                      onClick=${() => setOpenSections((prev) => ({ ...prev, [sec.title]: !prev[sec.title] }))}
                    >
                      <span>${sec.title}</span>
                      <span className=${`nav-chevron${isOpen ? " open" : ""}`}><${Icons.Chevron} size=${12} /></span>
                    </button>
                    ${isOpen &&
                    html`
                      <div className="nav-section-items">
                        ${sec.items.map((item) => {
                          const IconComp = Icons[item.icon] || Icons.Spark;
                          return html`
                            <button
                              key=${item.route}
                              type="button"
                              className=${`nav-item${activeRoute === item.route ? " active" : ""}`}
                              onClick=${() => onNavigate(item.route)}
                            >
                              <${IconComp} size=${14} />
                              <span>${item.label}</span>
                            </button>
                          `;
                        })}
                      </div>
                    `}
                  </div>
                `;
              })}

              <button type="button" className="nav-item" onClick=${onOpenSettings}>
                <${Icons.Settings} size=${15} />
                <span>Settings</span>
              </button>
            </div>

            <div className="sidebar-divider" />

            <div className="sidebar-search-wrap" style=${{ marginBottom: "10px" }}>
              <span className="sidebar-search-icon"><${Icons.Search} size=${14} /></span>
              <input
                type="search"
                className="sidebar-search-input"
                placeholder="Search conversations..."
                value=${searchQuery}
                onInput=${(e) => onSearchChange(e.target.value)}
                aria-label="Search conversations"
              />
            </div>

            ${grouped.length === 0
              ? html`
                  <div className="sidebar-empty">
                    ${searchQuery ? "No matching conversations." : "Start a new conversation to see your recent history here."}
                  </div>
                `
              : grouped.map(
                  ([label, items]) => html`
                    <div key=${label} className="chat-group">
                      <div className="chat-group-label">${label}</div>
                      ${items.map((chat) => {
                        const isActive = activeRoute === "ai-chat" && chat.id === activeChatId;
                        const isRenaming = renamingId === chat.id;
                        return html`
                          <div
                            key=${chat.id}
                            className=${`chat-card${isActive ? " active" : ""}${chat.pinned ? " pinned" : ""}`}
                            role="button"
                            tabIndex="0"
                            onClick=${() => {
                              if (isRenaming) return;
                              onNavigate("ai-chat");
                              onSelectChat(chat.id);
                            }}
                            onContextMenu=${(e) => openContextMenu(e, chat)}
                            onKeyDown=${(e) => {
                              if ((e.key === "Enter" || e.key === " ") && !isRenaming) {
                                e.preventDefault();
                                onNavigate("ai-chat");
                                onSelectChat(chat.id);
                              }
                            }}
                          >
                            <span className="chat-card-icon">
                              ${chat.pinned ? html`<${Icons.Pin} size=${14} />` : html`<${Icons.Chat} size=${14} />`}
                            </span>
                            <div className="chat-card-meta">
                              ${isRenaming
                                ? html`
                                    <input
                                      className="chat-rename-input"
                                      value=${renameDraft}
                                      autoFocus
                                      onClick=${(e) => e.stopPropagation()}
                                      onInput=${(e) => setRenameDraft(e.target.value)}
                                      onBlur=${() => commitRename(chat.id)}
                                      onKeyDown=${(e) => {
                                        if (e.key === "Enter") commitRename(chat.id);
                                        if (e.key === "Escape") setRenamingId(null);
                                      }}
                                    />
                                  `
                                : html`
                                    <div className="chat-card-title">${chat.title || "New Chat"}</div>
                                    <div className="chat-card-time">${formatTimestamp(chat.updatedAt)}</div>
                                  `}
                            </div>
                            <button
                              type="button"
                              className="chat-card-more"
                              title="Conversation options"
                              aria-label="Conversation options"
                              onClick=${(e) => openContextMenu(e, chat)}
                            >
                              <${Icons.Dots} size=${14} />
                            </button>
                          </div>
                        `;
                      })}
                    </div>
                  `
                )}
          </div>

          <div className="sidebar-footer">
            <div className="sidebar-footer-btns">
              <button type="button" className="ghost-pill-btn" onClick=${onExportAll} title="Export all chats as JSON">
                <${Icons.Download} size=${13} />
                <span>Export</span>
              </button>
              <button
                type="button"
                className="ghost-pill-btn danger"
                onClick=${onClearAll}
                disabled=${isGenerating || chats.length === 0}
                title="Clear all conversations"
              >
                <${Icons.Trash} size=${13} />
                <span>Clear</span>
              </button>
            </div>
          </div>
        </div>

        ${menuState &&
        html`
          <div
            className="context-menu"
            style=${{ top: `${menuState.y}px`, left: `${menuState.x}px` }}
            onClick=${(e) => e.stopPropagation()}
          >
            <button type="button" className="context-menu-item" onClick=${() => startRename(menuState.chat)}>
              <${Icons.Edit} size=${14} />
              <span>Rename</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              onClick=${() => {
                onTogglePin(menuState.chat.id);
                setMenuState(null);
              }}
            >
              <${Icons.Pin} size=${14} />
              <span>${menuState.chat.pinned ? "Unpin" : "Pin"}</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              onClick=${() => {
                onDuplicateChat(menuState.chat.id);
                setMenuState(null);
              }}
            >
              <${Icons.Duplicate} size=${14} />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              onClick=${() => {
                onExportChat(menuState.chat);
                setMenuState(null);
              }}
            >
              <${Icons.Download} size=${14} />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              className="context-menu-item danger"
              onClick=${() => {
                onDeleteChat(menuState.chat.id);
                setMenuState(null);
              }}
            >
              <${Icons.Trash} size=${14} />
              <span>Delete</span>
            </button>
          </div>
        `}
      </aside>
    `;
  }

  global.AppComponents = global.AppComponents || {};
  global.AppComponents.Sidebar = Sidebar;
})(window);
