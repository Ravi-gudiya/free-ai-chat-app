(function (global) {
  "use strict";

  const React = global.React;
  const html = global.htm.bind(React.createElement);

  function Svg({ size = 16, children, className = "" }) {
    return html`
      <svg
        width=${size}
        height=${size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        className=${className}
        aria-hidden="true"
      >
        ${children}
      </svg>
    `;
  }

  const Icons = {
    Spark: (p) => html`<${Svg} ...${p}><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 3v4"/><path d="M21 5h-4"/></${Svg}>`,
    Plus: (p) => html`<${Svg} ...${p}><path d="M12 5v14"/><path d="M5 12h14"/></${Svg}>`,
    Search: (p) => html`<${Svg} ...${p}><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></${Svg}>`,
    Sidebar: (p) => html`<${Svg} ...${p}><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></${Svg}>`,
    Chat: (p) => html`<${Svg} ...${p}><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></${Svg}>`,
    Pin: (p) => html`<${Svg} ...${p}><path d="M12 17v5"/><path d="M9 3h6l1 7 2 2v2H6v-2l2-2 1-7z"/></${Svg}>`,
    Dots: (p) => html`<${Svg} ...${p}><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/><circle cx="5" cy="12" r="1.4"/></${Svg}>`,
    Edit: (p) => html`<${Svg} ...${p}><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></${Svg}>`,
    Copy: (p) => html`<${Svg} ...${p}><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></${Svg}>`,
    Trash: (p) => html`<${Svg} ...${p}><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></${Svg}>`,
    Download: (p) => html`<${Svg} ...${p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></${Svg}>`,
    Settings: (p) => html`<${Svg} ...${p}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></${Svg}>`,
    Sun: (p) => html`<${Svg} ...${p}><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.9 4.9l1.4 1.4"/><path d="M17.7 17.7l1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M6.3 17.7l-1.4 1.4"/><path d="M19.1 4.9l-1.4 1.4"/></${Svg}>`,
    Moon: (p) => html`<${Svg} ...${p}><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></${Svg}>`,
    Paperclip: (p) => html`<${Svg} ...${p}><path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/></${Svg}>`,
    Mic: (p) => html`<${Svg} ...${p}><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 19v3"/></${Svg}>`,
    Globe: (p) => html`<${Svg} ...${p}><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></${Svg}>`,
    Brain: (p) => html`<${Svg} ...${p}><path d="M9.5 3a3.5 3.5 0 0 0-3.5 3.5V7a3 3 0 0 0-2 5.2A3.5 3.5 0 0 0 6.5 18H9v3"/><path d="M14.5 3A3.5 3.5 0 0 1 18 6.5V7a3 3 0 0 1 2 5.2A3.5 3.5 0 0 1 17.5 18H15v3"/><path d="M9 12h6"/></${Svg}>`,
    Image: (p) => html`<${Svg} ...${p}><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></${Svg}>`,
    Send: (p) => html`<${Svg} ...${p}><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></${Svg}>`,
    Stop: (p) => html`<${Svg} ...${p}><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></${Svg}>`,
    Refresh: (p) => html`<${Svg} ...${p}><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/></${Svg}>`,
    Chevron: (p) => html`<${Svg} ...${p}><path d="M6 9l6 6 6-6"/></${Svg}>`,
    Close: (p) => html`<${Svg} ...${p}><path d="M18 6L6 18"/><path d="M6 6l12 12"/></${Svg}>`,
    Cpu: (p) => html`<${Svg} ...${p}><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/></${Svg}>`,
    Bolt: (p) => html`<${Svg} ...${p}><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z"/></${Svg}>`,
    Cloud: (p) => html`<${Svg} ...${p}><path d="M17.5 19H7a4 4 0 1 1 .9-7.9A5.5 5.5 0 0 1 18.6 12a3.5 3.5 0 0 1-1.1 7z"/></${Svg}>`,
    Terminal: (p) => html`<${Svg} ...${p}><path d="M4 17l6-6-6-6"/><path d="M12 19h8"/></${Svg}>`,
    Code: (p) => html`<${Svg} ...${p}><path d="M16 18l6-6-6-6"/><path d="M8 6l-6 6 6 6"/></${Svg}>`,
    Duplicate: (p) => html`<${Svg} ...${p}><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/></${Svg}>`
  };

  global.AppUI = { html, Icons };
})(window);
