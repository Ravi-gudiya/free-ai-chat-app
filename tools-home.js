(function (global) {
  "use strict";

  const React = global.React;
  const { html, Icons } = global.AppUI;

  const FEATURE_GROUPS = [
    {
      category: "AI Workspace",
      items: [
        { route: "ai-chat", label: "AI Chat", desc: "Stream answers, write code, analyze files, and brainstorm.", icon: "Spark", badge: "Core" }
      ]
    },
    {
      category: "Document Tools",
      items: [
        { route: "edit-pdf", label: "Edit PDF", desc: "Click PDF text to edit or delete, add text anywhere, watermark, highlight, redact, and rotate.", icon: "Edit", badge: "Interactive" },
        { route: "convert", label: "Convert Documents", desc: "Convert PDF, Word, Excel, PowerPoint, Text, and Images.", icon: "FileText", badge: "15 Formats" },
        { route: "merge-pdf", label: "Merge PDF", desc: "Combine multiple PDF documents in seconds.", icon: "Layers", badge: "Local" },
        { route: "split-pdf", label: "Split PDF", desc: "Extract custom page ranges into a clean PDF.", icon: "Scissors", badge: "Local" },
        { route: "compress-pdf", label: "Compress PDF", desc: "Optimize PDF streams for smaller sharing size.", icon: "Compress", badge: "Local" },
        { route: "ocr", label: "OCR (Image to Text)", desc: "Extract editable text from screenshots & scans.", icon: "Scan", badge: "AI Vision" }
      ]
    },
    {
      category: "Media Tools",
      items: [
        { route: "video-downloader", label: "Video Downloader", desc: "Inspect media links and save via compliant endpoints.", icon: "Film", badge: "Media" },
        { route: "audio-extractor", label: "Audio Extractor", desc: "Extract MP3, M4A, or WAV tracks from media.", icon: "Music", badge: "Audio" },
        { route: "video-converter", label: "Video Converter", desc: "Prepare MP4, WebM, and MOV format conversions.", icon: "Sliders", badge: "Format" },
        { route: "video-compressor", label: "Video Compressor", desc: "Reduce video size with quality presets.", icon: "Compress", badge: "Size" }
      ]
    },
    {
      category: "Utilities",
      items: [
        { route: "qr", label: "QR Generator", desc: "Generate crisp custom-color QR codes & export PNG.", icon: "QrCode", badge: "Instant" },
        { route: "password", label: "Password Generator", desc: "Cryptographically random passwords with strength meter.", icon: "Key", badge: "Secure" },
        { route: "json", label: "JSON Formatter", desc: "Format, validate, minify, and inspect JSON payloads.", icon: "Braces", badge: "Dev" }
      ]
    }
  ];

  function HomeDashboard({ chatsCount, onNavigate }) {
    return html`
      <div className="tool-page">
        <div className="tool-hero-card">
          <div className="hero-badge">
            <span className="hero-spark"><${Icons.Spark} size=${13} /></span>
            <span>AI + Productivity Suite</span>
          </div>
          <h1 className="tool-page-title">Your All-in-One AI & File Workspace</h1>
          <p className="tool-page-subtitle">
            Switch effortlessly between intelligent AI conversations, PDF & document conversions, OCR, media workflows, and developer utilities.
          </p>
          <div className="home-cta-row">
            <button type="button" className="btn-primary" onClick=${() => onNavigate("ai-chat")}>
              Open AI Chat (${chatsCount} saved)
            </button>
            <button type="button" className="btn-secondary" onClick=${() => onNavigate("convert")}>
              Convert Documents
            </button>
          </div>
        </div>

        ${FEATURE_GROUPS.map(
          (group) => html`
            <section key=${group.category} className="home-section">
              <h2 className="home-section-title">${group.category}</h2>
              <div className="tool-cards-grid">
                ${group.items.map((item) => {
                  const IconComp = Icons[item.icon] || Icons.Spark;
                  return html`
                    <button
                      key=${item.route}
                      type="button"
                      className="tool-nav-card"
                      onClick=${() => onNavigate(item.route)}
                    >
                      <div className="tool-nav-card-top">
                        <span className="model-card-icon"><${IconComp} size=${17} /></span>
                        <span className="metric-pill">${item.badge}</span>
                      </div>
                      <div className="tool-nav-card-title">${item.label}</div>
                      <div className="tool-nav-card-desc">${item.desc}</div>
                    </button>
                  `;
                })}
              </div>
            </section>
          `
        )}
      </div>
    `;
  }

  global.AppToolPages = global.AppToolPages || {};
  global.AppToolPages.HomeDashboard = HomeDashboard;
})(window);
