(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useEffect, useRef, useMemo } = React;
  const { html, Icons } = global.AppUI;
  const Svc = global.ProductivityServices;
  const { useLazyModule } = global.ProductivityHooks;

  function QrGeneratorPage() {
    const [text, setText] = useState("https://ravi-gudiya.github.io/free-ai-chat-app/");
    const [fgColor, setFgColor] = useState("#09090b");
    const [bgColor, setBgColor] = useState("#ffffff");
    const [size, setSize] = useState(240);
    const canvasRef = useRef(null);

    const { ready, error } = useLazyModule(
      "qrcode",
      "https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js",
      () => Boolean(global.QRCode)
    );

    useEffect(() => {
      if (!ready || !canvasRef.current || !global.QRCode) return;
      const content = text.trim() || "https://example.com";
      global.QRCode.toCanvas(canvasRef.current, content, {
        width: size,
        margin: 2,
        color: { dark: fgColor, light: bgColor }
      }).catch(() => {});
    }, [ready, text, fgColor, bgColor, size]);

    const downloadPng = () => {
      if (!canvasRef.current) return;
      canvasRef.current.toBlob((blob) => {
        if (blob) Svc.triggerBlobDownload(blob, "qr-code.png");
      });
    };

    return html`
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <h1 className="tool-page-title">QR Code Generator</h1>
            <p className="tool-page-subtitle">Create crisp, scannable QR codes for links, Wi-Fi, or text and export as PNG.</p>
          </div>
        </header>

        <div className="tool-card util-two-col">
          <div className="util-form">
            <div className="field">
              <label>URL or Text</label>
              <textarea rows="3" value=${text} onInput=${(e) => setText(e.target.value)} placeholder="Enter URL or text..." />
            </div>
            <div className="util-color-row">
              <div className="field">
                <label>Foreground</label>
                <input type="color" value=${fgColor} onInput=${(e) => setFgColor(e.target.value)} />
              </div>
              <div className="field">
                <label>Background</label>
                <input type="color" value=${bgColor} onInput=${(e) => setBgColor(e.target.value)} />
              </div>
              <div className="field">
                <label>Size (${size}px)</label>
                <input type="range" min="160" max="360" step="20" value=${size} onInput=${(e) => setSize(Number(e.target.value))} />
              </div>
            </div>
            <div className="tool-action-bar">
              <button type="button" className="btn-primary" disabled=${!ready} onClick=${downloadPng}>
                <${Icons.Download} size=${15} /> Download PNG
              </button>
            </div>
            ${error && html`<div className="tool-alert error">${error}</div>`}
          </div>

          <div className="qr-stage">
            ${!ready ? html`<div className="tool-empty-note">Loading QR engine...</div>` : html`<canvas ref=${canvasRef} className="qr-canvas" />`}
          </div>
        </div>
      </div>
    `;
  }

  function generateSecurePassword(length, opts) {
    let pool = "";
    if (opts.upper) pool += "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (opts.lower) pool += "abcdefghijklmnopqrstuvwxyz";
    if (opts.numbers) pool += "0123456789";
    if (opts.symbols) pool += "!@#$%^&*()-_=+[]{}|;:,.<>?";
    if (!pool) pool = "abcdefghijklmnopqrstuvwxyz0123456789";

    const bytes = new Uint32Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => pool[b % pool.length]).join("");
  }

  function PasswordGeneratorPage() {
    const [length, setLength] = useState(18);
    const [opts, setOpts] = useState({ upper: true, lower: true, numbers: true, symbols: true });
    const [password, setPassword] = useState(() => generateSecurePassword(18, { upper: true, lower: true, numbers: true, symbols: true }));
    const [copied, setCopied] = useState(false);

    const regenerate = (nextLen = length, nextOpts = opts) => {
      setPassword(generateSecurePassword(nextLen, nextOpts));
      setCopied(false);
    };

    const strength = useMemo(() => {
      const variety = [opts.upper, opts.lower, opts.numbers, opts.symbols].filter(Boolean).length;
      if (length >= 16 && variety >= 3) return { label: "Very Strong", color: "#22c55e" };
      if (length >= 12 && variety >= 2) return { label: "Strong", color: "#3b82f6" };
      return { label: "Moderate", color: "#f59e0b" };
    }, [length, opts]);

    return html`
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <h1 className="tool-page-title">Password Generator</h1>
            <p className="tool-page-subtitle">Generate cryptographically random passwords directly inside your browser.</p>
          </div>
        </header>

        <div className="tool-card">
          <div className="password-display">
            <code className="password-value">${password}</code>
            <span className="metric-pill" style=${{ color: strength.color }}>${strength.label}</span>
          </div>

          <div className="field" style=${{ marginTop: "16px" }}>
            <div className="field-row">
              <label>Length: ${length} characters</label>
            </div>
            <input
              type="range"
              min="8"
              max="64"
              value=${length}
              onInput=${(e) => {
                const n = Number(e.target.value);
                setLength(n);
                regenerate(n, opts);
              }}
            />
          </div>

          <div className="quick-pills" style=${{ justifyContent: "flex-start", marginTop: "14px" }}>
            ${[
              ["upper", "Uppercase (A-Z)"],
              ["lower", "Lowercase (a-z)"],
              ["numbers", "Numbers (0-9)"],
              ["symbols", "Symbols (!@#$)"]
            ].map(
              ([key, label]) => html`
                <button
                  key=${key}
                  type="button"
                  className=${`submodel-chip${opts[key] ? " active" : ""}`}
                  onClick=${() => {
                    const next = { ...opts, [key]: !opts[key] };
                    setOpts(next);
                    regenerate(length, next);
                  }}
                >
                  ${label}
                </button>
              `
            )}
          </div>

          <div className="tool-action-bar">
            <button type="button" className="btn-primary" onClick=${() => regenerate()}>
              <${Icons.Refresh} size=${14} /> Generate New
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick=${() => {
                navigator.clipboard.writeText(password);
                setCopied(true);
              }}
            >
              <${Icons.Copy} size=${14} /> ${copied ? "Copied!" : "Copy Password"}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function JsonFormatterPage() {
    const [raw, setRaw] = useState('{\n  "product": "My AI",\n  "features": ["AI Chat", "Document Tools", "Utilities"],\n  "fast": true\n}');
    const [status, setStatus] = useState({ ok: true, message: "Valid JSON" });

    const formatJson = (spaces) => {
      try {
        const parsed = JSON.parse(raw);
        setRaw(JSON.stringify(parsed, null, spaces));
        const keys = typeof parsed === "object" && parsed ? Object.keys(parsed).length : 0;
        setStatus({ ok: true, message: `Valid JSON · ${keys} top-level keys` });
      } catch (err) {
        setStatus({ ok: false, message: err.message });
      }
    };

    return html`
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <h1 className="tool-page-title">JSON Formatter</h1>
            <p className="tool-page-subtitle">Pretty-print, minify, and validate JSON payloads instantly.</p>
          </div>
        </header>

        <div className="tool-card">
          <div className="tool-action-bar" style=${{ marginTop: 0, marginBottom: "12px" }}>
            <button type="button" className="btn-primary" onClick=${() => formatJson(2)}>Format (2 spaces)</button>
            <button type="button" className="btn-secondary" onClick=${() => formatJson(0)}>Minify</button>
            <button type="button" className="btn-secondary" onClick=${() => navigator.clipboard.writeText(raw)}>
              <${Icons.Copy} size=${14} /> Copy
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick=${() => Svc.triggerBlobDownload(new Blob([raw], { type: "application/json" }), "formatted.json")}
            >
              <${Icons.Download} size=${14} /> Download .json
            </button>
          </div>

          <div className=${`tool-alert ${status.ok ? "success" : "error"}`} style=${{ marginBottom: "12px" }}>
            <span>${status.message}</span>
          </div>

          <div className="field">
            <textarea
              rows="14"
              style=${{ fontFamily: "JetBrains Mono, Consolas, monospace", fontSize: "13px" }}
              value=${raw}
              onInput=${(e) => setRaw(e.target.value)}
            />
          </div>
        </div>
      </div>
    `;
  }

  global.AppToolPages = global.AppToolPages || {};
  global.AppToolPages.QrGeneratorPage = QrGeneratorPage;
  global.AppToolPages.PasswordGeneratorPage = PasswordGeneratorPage;
  global.AppToolPages.JsonFormatterPage = JsonFormatterPage;
})(window);
