(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useEffect, useMemo } = React;
  const { html, Icons } = global.AppUI;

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
    collapsed,
    searchQuery,
    isGenerating,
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
      <aside className=${`sidebar${collapsed ? " collapsed" : ""}`} aria-label="Conversations">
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
              onClick=${onNewChat}
              disabled=${isGenerating}
            >
              <${Icons.Plus} size=${16} />
              <span>New Chat</span>
            </button>

            <div className="sidebar-search-wrap">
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
          </div>

          <div className="sidebar-scroll">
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
                        const isActive = chat.id === activeChatId;
                        const isRenaming = renamingId === chat.id;
                        return html`
                          <div
                            key=${chat.id}
                            className=${`chat-card${isActive ? " active" : ""}${chat.pinned ? " pinned" : ""}`}
                            role="button"
                            tabIndex="0"
                            onClick=${() => !isRenaming && onSelectChat(chat.id)}
                            onContextMenu=${(e) => openContextMenu(e, chat)}
                            onKeyDown=${(e) => {
                              if ((e.key === "Enter" || e.key === " ") && !isRenaming) {
                                e.preventDefault();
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
