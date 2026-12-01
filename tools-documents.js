(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useEffect, useMemo } = React;
  const { html, Icons } = global.AppUI;
  const Svc = global.ProductivityServices;
  const { useToolHistory, useFileDrop, useTaskRunner } = global.ProductivityHooks;

  const CONVERTER_EXAMPLES = [
    { label: "PDF → Word", from: "PDF", to: "DOCX" },
    { label: "Word → PDF", from: "DOCX", to: "PDF" },
    { label: "PDF → JPG", from: "PDF", to: "JPG" },
    { label: "JPG → PDF", from: "JPG", to: "PDF" },
    { label: "Excel → CSV", from: "XLSX", to: "CSV" },
    { label: "CSV → Excel", from: "CSV", to: "XLSX" },
    { label: "PowerPoint → PDF", from: "PPTX", to: "PDF" },
    { label: "Text → PDF", from: "TXT", to: "PDF" },
    { label: "PNG → JPG", from: "PNG", to: "JPG" },
    { label: "WEBP → PNG", from: "WEBP", to: "PNG" },
    { label: "HEIC → JPG", from: "HEIC", to: "JPG" }
  ];

  function ToolHistorySection({ title, history }) {
    return html`
      <section className="tool-card">
        <div className="tool-card-head">
          <h3>${title}</h3>
          <div className="tool-history-controls">
            <input
              type="search"
              className="tool-mini-search"
              placeholder="Search history..."
              value=${history.search}
              onInput=${(e) => history.setSearch(e.target.value)}
            />
            <button
              type="button"
              className="btn-secondary btn-compact"
              onClick=${history.clearHistory}
              disabled=${history.items.length === 0}
            >
              Clear History
            </button>
          </div>
        </div>

        ${history.filteredItems.length === 0
          ? html`<div className="tool-empty-note">No recent items yet.</div>`
          : html`
              <div className="history-list">
                ${history.filteredItems.map(
                  (item) => html`
                    <div key=${item.id} className="history-row">
                      <div className="history-main">
                        <span className="history-title">${item.name}</span>
                        <span className="history-sub">${item.detail}</span>
                      </div>
                      <span className="metric-pill">${new Date(item.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                  `
                )}
              </div>
            `}
      </section>
    `;
  }

  function DocumentConverterPage() {
    const [file, setFile] = useState(null);
    const [fromFormat, setFromFormat] = useState("PNG");
    const [toFormat, setToFormat] = useState("JPG");
    const [layoutMode, setLayoutMode] = useState("editable");
    const [result, setResult] = useState(null);
    const history = useToolHistory(Svc.HISTORY_KEYS.conversions);
    const task = useTaskRunner();

    const availableTargets = useMemo(
      () => Svc.CONVERSION_TARGETS[fromFormat] || Svc.SUPPORTED_FORMATS.filter((f) => f !== fromFormat),
      [fromFormat]
    );

    const onSelectFile = (picked) => {
      if (!picked) return;
      const detected = Svc.detectFormat(picked.name);
      const targets = Svc.CONVERSION_TARGETS[detected] || ["PDF", "TXT"];
      setFile(picked);
      setFromFormat(detected);
      setToFormat(targets[0] || "PDF");
      setResult(null);
      task.reset();
    };

    const { isDragging, inputRef, bindDropzone, handleFiles } = useFileDrop({ onFiles: onSelectFile });

    const estimatedBytes = file ? Svc.estimateOutputSize(file.size, fromFormat, toFormat) : 0;

    const handleConvert = async () => {
      if (!file) return;
      setResult(null);
      const res = await task.run(({ signal, onProgress }) =>
        Svc.convertDocument({ file, fromFormat, toFormat, layoutMode, signal, onProgress })
      );
      if (res) {
        setResult(res);
        history.addItem({
          name: `${file.name} → ${res.outputName}`,
          detail: `${fromFormat} to ${toFormat} · ${Svc.formatBytes(res.outputSize)}`
        });
      }
    };

    return html`
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <h1 className="tool-page-title">Document Converter</h1>
            <p className="tool-page-subtitle">Convert your files quickly and securely.</p>
          </div>
          <div className="format-cloud">
            ${Svc.SUPPORTED_FORMATS.map((fmt) => html`<span key=${fmt} className="metric-pill">${fmt}</span>`)}
          </div>
        </header>

        <div className="tool-card">
          <div
            className=${`dropzone${isDragging ? " dragging" : ""}`}
            ...${bindDropzone}
            role="button"
            tabIndex="0"
          >
            <input
              ref=${inputRef}
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.csv,.txt,.rtf,.odt,.ods,.jpg,.jpeg,.png,.webp,.heic"
              hidden
              onChange=${(e) => handleFiles(e.target.files)}
            />
            <span className="dropzone-icon"><${Icons.Upload} size=${26} /></span>
            <div className="dropzone-title">
              ${file ? file.name : "Drag & drop your file here, or click to browse"}
            </div>
            <div className="dropzone-sub">
              ${file
                ? `Detected: ${fromFormat} · Size: ${Svc.formatBytes(file.size)} · Est. Output: ~${Svc.formatBytes(estimatedBytes)}`
                : "Supports PDF, Word, PowerPoint, Excel, CSV, TXT, RTF, ODT, ODS, JPG, PNG, WEBP, HEIC"}
            </div>
          </div>

          <div className="converter-controls">
            <div className="field">
              <label>Convert From</label>
              <select
                value=${fromFormat}
                onChange=${(e) => {
                  const next = e.target.value;
                  setFromFormat(next);
                  const targets = Svc.CONVERSION_TARGETS[next] || Svc.SUPPORTED_FORMATS;
                  if (!targets.includes(toFormat)) setToFormat(targets[0]);
                }}
              >
                ${Svc.SUPPORTED_FORMATS.map((f) => html`<option key=${f} value=${f}>${f}</option>`)}
              </select>
            </div>

            <div className="converter-arrow"><${Icons.ArrowDown} size=${18} /></div>

            <div className="field">
              <label>Convert To</label>
              <select value=${toFormat} onChange=${(e) => setToFormat(e.target.value)}>
                ${availableTargets.map((f) => html`<option key=${f} value=${f}>${f}</option>`)}
                ${Svc.SUPPORTED_FORMATS.filter((f) => f !== fromFormat && !availableTargets.includes(f)).map(
                  (f) => html`<option key=${f} value=${f}>${f}</option>`
                )}
              </select>
            </div>
          </div>

          ${fromFormat === "PDF" &&
          toFormat === "DOCX" &&
          html`
            <div className="field" style=${{ marginTop: "14px", maxWidth: "380px" }}>
              <label>PDF → Word Layout Mode</label>
              <select value=${layoutMode} onChange=${(e) => setLayoutMode(e.target.value)}>
                <option value="editable">Editable Word Document (Preserve Tables &amp; Boxes)</option>
                <option value="plain">Plain Text Only</option>
              </select>
            </div>
          `}

          <div className="quick-pills" style=${{ justifyContent: "flex-start", marginTop: "12px" }}>
            ${CONVERTER_EXAMPLES.map(
              (ex) => html`
                <button
                  key=${ex.label}
                  type="button"
                  className=${`submodel-chip${fromFormat === ex.from && toFormat === ex.to ? " active" : ""}`}
                  onClick=${() => {
                    setFromFormat(ex.from);
                    setToFormat(ex.to);
                  }}
                >
                  ${ex.label}
                </button>
              `
            )}
          </div>

          ${task.status === "running" &&
          html`
            <div className="tool-progress-wrap">
              <div className="progress-banner-row">
                <span>Converting ${fromFormat} → ${toFormat}...</span>
                <span>${task.progress}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style=${{ width: `${task.progress}%` }} />
              </div>
            </div>
          `}

          ${task.status === "error" && html`<div className="tool-alert error">${task.error}</div>`}
          ${task.status === "canceled" && html`<div className="tool-alert">Conversion canceled.</div>`}

          ${task.status === "success" &&
          result &&
          html`
            <div className="tool-alert success">
              <span className="success-check"><${Icons.Check} size=${16} /></span>
              <span>Ready! ${result.outputName} (${Svc.formatBytes(result.outputSize)})</span>
            </div>
          `}

          <div className="tool-action-bar">
            ${task.status === "running"
              ? html`<button type="button" className="stop-pill-btn" onClick=${task.cancel}>Cancel</button>`
              : html`
                  <button type="button" className="btn-primary" disabled=${!file} onClick=${handleConvert}>
                    Convert File
                  </button>
                `}
            ${(task.status === "error" || task.status === "canceled") &&
            file &&
            html`<button type="button" className="btn-secondary" onClick=${handleConvert}>Retry</button>`}
            ${result &&
            html`
              <button
                type="button"
                className="btn-primary"
                onClick=${() => Svc.triggerBlobDownload(result.blob, result.outputName)}
              >
                <${Icons.Download} size=${15} /> Download ${result.outputName}
              </button>
            `}
          </div>
        </div>

        <${ToolHistorySection} title="Recent Conversions" history=${history} />
      </div>
    `;
  }

  function PdfToolsPage({ mode }) {
    const [files, setFiles] = useState([]);
    const [rangeStr, setRangeStr] = useState("1-2");
    const [pageCount, setPageCount] = useState(null);
    const [compressLevel, setCompressLevel] = useState("lossless");
    const [outputBlob, setOutputBlob] = useState(null);
    const [outputName, setOutputName] = useState("output.pdf");
    const [metaNote, setMetaNote] = useState("");
    const task = useTaskRunner();

    const isMerge = mode === "merge-pdf";
    const isSplit = mode === "split-pdf";
    const isCompress = mode === "compress-pdf";

    const titles = {
      "merge-pdf": { title: "Merge PDF", sub: "Combine multiple PDF files into one unified document locally in your browser." },
      "split-pdf": { title: "Split PDF", sub: "Extract specific pages or ranges (e.g. 1-3, 5) into a new PDF." },
      "compress-pdf": { title: "Compress PDF", sub: "Optimize PDF streams or rasterize image-heavy pages to reduce file size." }
    };
    const copy = titles[mode] || titles["merge-pdf"];

    const { isDragging, inputRef, bindDropzone, handleFiles } = useFileDrop({
      multiple: isMerge,
      onFiles: async (picked) => {
        const list = Array.isArray(picked) ? picked : [picked];
        setFiles((prev) => (isMerge ? [...prev, ...list] : list));
        setOutputBlob(null);
        setMetaNote("");
        setPageCount(null);
        task.reset();
        if (isSplit && list[0]) {
          try {
            const count = await Svc.getPdfPageCount(list[0]);
            setPageCount(count);
            setRangeStr(count > 1 ? `1-${Math.min(2, count)}` : "1");
          } catch (_) {
            // ignore inspection failure
          }
        }
      }
    });

    const handleRun = async () => {
      if (!files.length) return;
      setOutputBlob(null);
      if (isMerge) {
        if (files.length < 2) {
          alert("Please add at least 2 PDF files to merge.");
          return;
        }
        const blob = await task.run(({ onProgress }) => Svc.mergePdfs(files, onProgress));
        if (blob) {
          setOutputBlob(blob);
          setOutputName("merged.pdf");
          setMetaNote(`Merged ${files.length} files (${Svc.formatBytes(blob.size)})`);
        }
      } else if (isSplit) {
        const res = await task.run(({ onProgress }) => Svc.splitPdf(files[0], rangeStr, onProgress));
        if (res) {
          setOutputBlob(res.blob);
          setOutputName(`split_${files[0].name}`);
          setMetaNote(`Extracted ${res.extractedPages} of ${res.totalPages} pages (${Svc.formatBytes(res.blob.size)})`);
        }
      } else {
        const blob = await task.run(({ onProgress }) => Svc.compressPdf(files[0], onProgress, compressLevel));
        if (blob) {
          const orig = files[0].size;
          const pct = orig > 0 ? Math.max(0, Math.round((1 - blob.size / orig) * 100)) : 0;
          setOutputBlob(blob);
          setOutputName(`compressed_${files[0].name}`);
          setMetaNote(`Original: ${Svc.formatBytes(orig)} → Output: ${Svc.formatBytes(blob.size)} (${pct}% smaller)`);
        }
      }
    };

    return html`
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <h1 className="tool-page-title">${copy.title}</h1>
            <p className="tool-page-subtitle">${copy.sub}</p>
          </div>
        </header>

        <div className="tool-card">
          <div className=${`dropzone${isDragging ? " dragging" : ""}`} ...${bindDropzone} role="button" tabIndex="0">
            <input ref=${inputRef} type="file" accept=".pdf" multiple=${isMerge} hidden onChange=${(e) => handleFiles(e.target.files)} />
            <span className="dropzone-icon"><${Icons.Upload} size=${26} /></span>
            <div className="dropzone-title">
              ${isMerge ? "Drop PDF files here to combine" : "Drop a PDF file here"}
            </div>
            <div className="dropzone-sub">Processed 100% locally in your browser — files never leave your device.</div>
          </div>

          ${files.length > 0 &&
          html`
            <div className="history-list" style=${{ marginTop: "14px" }}>
              ${files.map(
                (f, idx) => html`
                  <div key=${`${f.name}_${idx}`} className="history-row">
                    <div className="history-main">
                      <span className="history-title">${idx + 1}. ${f.name}</span>
                      <span className="history-sub">${Svc.formatBytes(f.size)}</span>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-compact"
                      onClick=${() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </button>
                  </div>
                `
              )}
            </div>
          `}

          ${isSplit &&
          html`
            <div className="field" style=${{ marginTop: "14px" }}>
              <label>Page Range (e.g. 1-3, 5)${pageCount ? ` · Total pages: ${pageCount}` : ""}</label>
              <input type="text" value=${rangeStr} onInput=${(e) => setRangeStr(e.target.value)} />
            </div>
          `}

          ${isCompress &&
          html`
            <div className="field" style=${{ marginTop: "14px", maxWidth: "320px" }}>
              <label>Compression Mode</label>
              <select value=${compressLevel} onChange=${(e) => setCompressLevel(e.target.value)}>
                <option value="lossless">Lossless Optimize (Keeps Text Selectable)</option>
                <option value="strong">Strong Compression (Smaller Size for Scans)</option>
              </select>
            </div>
          `}

          ${task.status === "running" &&
          html`
            <div className="tool-progress-wrap">
              <div className="progress-banner-row">
                <span>Processing PDF...</span>
                <span>${task.progress}%</span>
              </div>
              <div className="progress-track"><div className="progress-fill" style=${{ width: `${task.progress}%` }} /></div>
            </div>
          `}

          ${task.status === "error" && html`<div className="tool-alert error">${task.error}</div>`}
          ${task.status === "success" && metaNote && html`<div className="tool-alert success"><${Icons.Check} size=${16} /><span>${metaNote}</span></div>`}

          <div className="tool-action-bar">
            <button type="button" className="btn-primary" disabled=${!files.length || task.status === "running"} onClick=${handleRun}>
              ${copy.title}
            </button>
            ${outputBlob &&
            html`
              <button type="button" className="btn-primary" onClick=${() => Svc.triggerBlobDownload(outputBlob, outputName)}>
                <${Icons.Download} size=${15} /> Download ${outputName}
              </button>
            `}
          </div>
        </div>
      </div>
    `;
  }

  function OcrToolPage() {
    const [file, setFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState("");
    const [lang, setLang] = useState("eng");
    const [extracted, setExtracted] = useState("");
    const task = useTaskRunner();

    useEffect(() => {
      return () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
      };
    }, [previewUrl]);

    const { isDragging, inputRef, bindDropzone, handleFiles } = useFileDrop({
      onFiles: (picked) => {
        if (!picked) return;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setFile(picked);
        setPreviewUrl(URL.createObjectURL(picked));
        setExtracted("");
        task.reset();
      }
    });

    const handleExtract = async () => {
      if (!file) return;
      const text = await task.run(({ onProgress }) => Svc.runOcr(file, lang, onProgress));
      if (text !== null) setExtracted(text);
    };

    return html`
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <h1 className="tool-page-title">OCR (Image to Text)</h1>
            <p className="tool-page-subtitle">Extract selectable, editable text from images and screenshots in your browser.</p>
          </div>
        </header>

        <div className="tool-card">
          <div className=${`dropzone${isDragging ? " dragging" : ""}`} ...${bindDropzone} role="button" tabIndex="0">
            <input ref=${inputRef} type="file" accept="image/*" hidden onChange=${(e) => handleFiles(e.target.files)} />
            <span className="dropzone-icon"><${Icons.Scan} size=${26} /></span>
            <div className="dropzone-title">${file ? file.name : "Drop an image or screenshot here"}</div>
            <div className="dropzone-sub">Powered by Tesseract.js running locally in your browser.</div>
          </div>

          ${previewUrl &&
          html`<div className="ocr-preview-wrap"><img src=${previewUrl} alt="OCR preview" className="ocr-preview-img" /></div>`}

          <div className="field" style=${{ marginTop: "14px", maxWidth: "260px" }}>
            <label>Language</label>
            <select value=${lang} onChange=${(e) => setLang(e.target.value)}>
              <option value="eng">English</option>
              <option value="tel">Telugu</option>
              <option value="hin">Hindi</option>
              <option value="spa">Spanish</option>
            </select>
          </div>

          ${task.status === "running" &&
          html`
            <div className="tool-progress-wrap">
              <div className="progress-banner-row"><span>Recognizing text...</span><span>${task.progress}%</span></div>
              <div className="progress-track"><div className="progress-fill" style=${{ width: `${task.progress}%` }} /></div>
            </div>
          `}

          ${task.status === "error" && html`<div className="tool-alert error">${task.error}</div>`}

          <div className="tool-action-bar">
            <button type="button" className="btn-primary" disabled=${!file || task.status === "running"} onClick=${handleExtract}>
              Extract Text
            </button>
            ${extracted &&
            html`
              <button type="button" className="btn-secondary" onClick=${() => navigator.clipboard.writeText(extracted)}>
                <${Icons.Copy} size=${14} /> Copy Text
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick=${() => Svc.triggerBlobDownload(new Blob([extracted], { type: "text/plain" }), "extracted-text.txt")}
              >
                <${Icons.Download} size=${14} /> Download .txt
              </button>
            `}
          </div>

          ${extracted &&
          html`
            <div className="field" style=${{ marginTop: "14px" }}>
              <label>Extracted Text</label>
              <textarea rows="8" value=${extracted} onInput=${(e) => setExtracted(e.target.value)} />
            </div>
          `}
        </div>
      </div>
    `;
  }

  function PdfEditorPage() {
    const [apiUrl, setApiUrl] = useState(() => Svc.getPdfApiEndpoint());
    const [showApiConfig, setShowApiConfig] = useState(false);
    const [health, setHealth] = useState({ checking: true, online: false, label: "Checking PDF API..." });

    const [engineMode, setEngineMode] = useState("api"); // "api" | "local"
    const [docMeta, setDocMeta] = useState(null);
    const [localState, setLocalState] = useState(null); // { bytes, filename, history }
    const [currentPage, setCurrentPage] = useState(1);
    const [previewSrc, setPreviewSrc] = useState("");
    const [textItemsData, setTextItemsData] = useState(null);

    const [canvasMode, setCanvasMode] = useState("edit"); // "edit" | "add" | "view"
    const [activeTab, setActiveTab] = useState("text");
    const [busy, setBusy] = useState(false);
    const [statusMsg, setStatusMsg] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [extractedText, setExtractedText] = useState("");

    const [selectedItem, setSelectedItem] = useState(null);
    const [popover, setPopover] = useState(null);
    // popover: { kind: "edit"|"add", leftPct, topPct, pdfX, pdfY, text, fontSize, color, item }

    const [addForm, setAddForm] = useState({
      text: "Approved by Review Team",
      x: 72,
      y: 560,
      font_size: 14,
      color: "#1d4ed8",
      font_name: "helv",
      rotation: 0
    });
    const [editForm, setEditForm] = useState({
      new_text: "",
      font_size: 12,
      color: "#111827",
      font_name: "helv",
      background_color: "auto"
    });
    const [repForm, setRepForm] = useState({ search: "DRAFT", replace: "FINAL", page: "", color: "#15803d" });
    const [wmForm, setWmForm] = useState({ text: "CONFIDENTIAL", font_size: 44, opacity: 0.25, angle: 45, color: "#dc2626" });
    const [annForm, setAnnForm] = useState({ search: "PROJ-2026-ALPHA", annotation_type: "highlight", color: "#fde047" });
    const [redForm, setRedForm] = useState({ search: "PROJ-2026-ALPHA", page: "", fill_color: "#000000" });

    const refreshHealth = async (overrideUrl) => {
      const target = overrideUrl !== undefined ? overrideUrl : apiUrl;
      setHealth((prev) => ({ ...prev, checking: true }));
      const res = await Svc.checkPdfApiHealth(target);
      setHealth({ checking: false, ...res });
      return res;
    };

    useEffect(() => {
      const clean = apiUrl.trim() || Svc.DEFAULT_PDF_API_URL;
      localStorage.setItem(Svc.HISTORY_KEYS.pdfEndpoint, clean);
      void refreshHealth(clean);
    }, [apiUrl]);

    const syncLocalView = async (nextBytes, filename, history, pageNum) => {
      const meta = await Svc.PdfLocalEngine.inspect(nextBytes, filename, history.length);
      const safePage = Math.min(Math.max(1, pageNum), Math.max(1, meta.page_count));
      const [{ dataUrl }, itemsRes] = await Promise.all([
        Svc.PdfLocalEngine.renderPageDataUrl(nextBytes, safePage, 1.4),
        Svc.PdfLocalEngine.getPageTextItems(nextBytes, safePage)
      ]);
      setLocalState({ bytes: nextBytes, filename, history });
      setDocMeta(meta);
      setCurrentPage(safePage);
      setPreviewSrc(dataUrl);
      setTextItemsData(itemsRes);
      setSelectedItem(null);
      setPopover(null);
    };

    const syncApiView = async (meta, pageNum) => {
      const safePage = Math.min(Math.max(1, pageNum), Math.max(1, meta.page_count));
      setDocMeta(meta);
      setCurrentPage(safePage);
      setPreviewSrc(
        `${Svc.getPdfApiEndpoint(apiUrl)}/api/v1/documents/${meta.doc_id}/pages/${safePage}/preview?zoom=1.4&t=${Date.now()}`
      );
      try {
        const itemsRes = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${meta.doc_id}/pages/${safePage}/text-items`);
        setTextItemsData(itemsRes);
      } catch (_) {
        setTextItemsData(null);
      }
      setSelectedItem(null);
      setPopover(null);
    };

    const runAction = async (label, fn) => {
      setBusy(true);
      setErrorMsg("");
      setStatusMsg("");
      try {
        await fn();
        if (label) setStatusMsg(label);
      } catch (err) {
        setErrorMsg(err?.message || "PDF operation failed.");
      } finally {
        setBusy(false);
      }
    };

    const handleLoadSample = () =>
      runAction("Loaded sample PDF", async () => {
        const h = health.checking ? await refreshHealth() : health;
        if (h.online) {
          setEngineMode("api");
          const meta = await Svc.pdfApiFetch(apiUrl, "/api/v1/documents/sample", { method: "POST" });
          await syncApiView(meta, 1);
        } else {
          setEngineMode("local");
          const bytes = await Svc.PdfLocalEngine.createSampleBytes();
          await syncLocalView(bytes, "sample-report.pdf", [], 1);
        }
        setExtractedText("");
      });

    const handleCreateBlank = () =>
      runAction("Created blank PDF", async () => {
        const h = health.checking ? await refreshHealth() : health;
        if (h.online) {
          setEngineMode("api");
          const meta = await Svc.pdfApiFetch(apiUrl, "/api/v1/documents/new", {
            method: "POST",
            json: { filename: "blank.pdf", page_size: "LETTER", pages: 1, title: "Blank PDF" }
          });
          await syncApiView(meta, 1);
        } else {
          setEngineMode("local");
          const bytes = await Svc.PdfLocalEngine.createBlankBytes();
          await syncLocalView(bytes, "blank.pdf", [], 1);
        }
        setExtractedText("");
      });

    const handleUploadFile = (picked) => {
      if (!picked) return;
      runAction(`Loaded ${picked.name}`, async () => {
        const h = health.checking ? await refreshHealth() : health;
        if (h.online) {
          setEngineMode("api");
          const fd = new FormData();
          fd.append("file", picked);
          const meta = await Svc.pdfApiFetch(apiUrl, "/api/v1/documents", { method: "POST", formData: fd });
          await syncApiView(meta, 1);
        } else {
          setEngineMode("local");
          const bytes = new Uint8Array(await picked.arrayBuffer());
          await syncLocalView(bytes, picked.name, [], 1);
        }
        setExtractedText("");
      });
    };

    const { isDragging, inputRef, bindDropzone, handleFiles } = useFileDrop({
      multiple: false,
      onFiles: (picked) => handleUploadFile(Array.isArray(picked) ? picked[0] : picked)
    });

    const changePage = (delta) => {
      if (!docMeta) return;
      const next = Math.min(docMeta.page_count, Math.max(1, currentPage + delta));
      if (next === currentPage) return;
      runAction("", async () => {
        if (engineMode === "api") {
          await syncApiView(docMeta, next);
        } else {
          await syncLocalView(localState.bytes, localState.filename, localState.history, next);
        }
      });
    };

    const applyLocalMutation = async (mutator) => {
      const nextBytes = await mutator(localState.bytes);
      const nextHistory = [...localState.history.slice(-14), localState.bytes];
      await syncLocalView(nextBytes, localState.filename, nextHistory, currentPage);
    };

    const handleAddText = (override) => {
      if (!docMeta) return setErrorMsg("Load or upload a PDF first.");
      const payload = {
        page: currentPage,
        text: override?.text !== undefined ? override.text : addForm.text,
        x: Number(addForm.x),
        y: Number(addForm.y),
        font_size: Number(override?.font_size !== undefined ? override.font_size : addForm.font_size),
        color: override?.color !== undefined ? override.color : addForm.color,
        font_name: addForm.font_name,
        rotation: Number(addForm.rotation)
      };
      if (!String(payload.text || "").trim()) return setErrorMsg("Enter text to insert.");
      runAction("Inserted text into PDF", async () => {
        if (engineMode === "api") {
          const meta = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/text`, {
            method: "POST",
            json: payload
          });
          await syncApiView(meta, currentPage);
        } else {
          await applyLocalMutation((b) => Svc.PdfLocalEngine.addText(b, payload));
        }
      });
    };

    const handleSaveEditedText = (override) => {
      if (!docMeta || !selectedItem) return setErrorMsg("Click an existing text box on the PDF first.");
      const payload = {
        page: currentPage,
        bbox: selectedItem.bbox,
        origin_y: selectedItem.origin[1],
        new_text: override?.new_text !== undefined ? override.new_text : editForm.new_text,
        font_size: Number(override?.font_size !== undefined ? override.font_size : editForm.font_size),
        color: override?.color !== undefined ? override.color : editForm.color,
        font_name: editForm.font_name,
        background_color: editForm.background_color
      };
      runAction(payload.new_text ? "Updated text inside PDF" : "Deleted text from PDF", async () => {
        if (engineMode === "api") {
          const meta = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/edit-text`, {
            method: "POST",
            json: payload
          });
          await syncApiView(meta, currentPage);
        } else {
          await applyLocalMutation((b) => Svc.PdfLocalEngine.editText(b, payload));
        }
      });
    };

    const handleReplaceText = () => {
      if (!docMeta) return setErrorMsg("Load or upload a PDF first.");
      const payload = {
        search: repForm.search,
        replace: repForm.replace,
        page: repForm.page ? Number(repForm.page) : null,
        color: repForm.color
      };
      runAction("Applied Find & Replace", async () => {
        if (engineMode === "api") {
          const res = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/replace-text`, {
            method: "POST",
            json: payload
          });
          setStatusMsg(`Replaced ${res.occurrences_replaced} occurrence(s)`);
          await syncApiView(res.document, currentPage);
        } else {
          const res = await Svc.PdfLocalEngine.replaceText(localState.bytes, payload);
          const nextHistory = res.occurrences_replaced > 0 ? [...localState.history.slice(-14), localState.bytes] : localState.history;
          await syncLocalView(res.bytes, localState.filename, nextHistory, currentPage);
          setStatusMsg(`Replaced ${res.occurrences_replaced} occurrence(s)`);
        }
      });
    };

    const handleWatermark = () => {
      if (!docMeta) return setErrorMsg("Load or upload a PDF first.");
      const payload = {
        text: wmForm.text,
        font_size: Number(wmForm.font_size),
        opacity: Number(wmForm.opacity),
        angle: Number(wmForm.angle),
        color: wmForm.color
      };
      runAction("Applied watermark", async () => {
        if (engineMode === "api") {
          const meta = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/watermark`, {
            method: "POST",
            json: payload
          });
          await syncApiView(meta, currentPage);
        } else {
          await applyLocalMutation((b) => Svc.PdfLocalEngine.watermark(b, payload));
        }
      });
    };

    const handleAnnotate = () => {
      if (!docMeta) return setErrorMsg("Load or upload a PDF first.");
      const payload = {
        page: currentPage,
        search: annForm.search,
        annotation_type: annForm.annotation_type,
        color: annForm.color
      };
      runAction("Added annotation", async () => {
        if (engineMode === "api") {
          const meta = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/annotations`, {
            method: "POST",
            json: payload
          });
          await syncApiView(meta, currentPage);
        } else {
          await applyLocalMutation((b) => Svc.PdfLocalEngine.highlightOrRedact(b, "highlight", payload));
        }
      });
    };

    const handleRedact = () => {
      if (!docMeta) return setErrorMsg("Load or upload a PDF first.");
      const payload = {
        page: redForm.page ? Number(redForm.page) : null,
        search: redForm.search,
        fill_color: redForm.fill_color
      };
      runAction("Redacted matching text", async () => {
        if (engineMode === "api") {
          const meta = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/redact`, {
            method: "POST",
            json: payload
          });
          await syncApiView(meta, currentPage);
        } else {
          await applyLocalMutation((b) => Svc.PdfLocalEngine.highlightOrRedact(b, "redact", payload));
        }
      });
    };

    const handlePageOp = (op, payload, label) => {
      if (!docMeta) return setErrorMsg("Load or upload a PDF first.");
      runAction(label, async () => {
        if (engineMode === "api") {
          const routeMap = { rotate: "rotate", blank: "blank", delete: "delete" };
          const meta = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/pages/${routeMap[op]}`, {
            method: "POST",
            json: payload
          });
          await syncApiView(meta, currentPage);
        } else {
          await applyLocalMutation((b) => Svc.PdfLocalEngine.pageOp(b, op, payload));
        }
      });
    };

    const handleUndo = () => {
      if (!docMeta?.can_undo) return;
      runAction("Reverted last edit", async () => {
        if (engineMode === "api") {
          const meta = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/undo`, { method: "POST" });
          await syncApiView(meta, currentPage);
        } else {
          const prev = localState.history[localState.history.length - 1];
          const rest = localState.history.slice(0, -1);
          await syncLocalView(prev, localState.filename, rest, currentPage);
        }
      });
    };

    const handleExtractText = () => {
      if (!docMeta) return;
      runAction("Extracted document text", async () => {
        if (engineMode === "api") {
          const res = await Svc.pdfApiFetch(apiUrl, `/api/v1/documents/${docMeta.doc_id}/text`);
          setExtractedText(res.full_text || "(No text detected)");
        } else {
          const res = await Svc.PdfLocalEngine.extractText(localState.bytes);
          setExtractedText(res.full_text || "(No text detected)");
        }
      });
    };

    const handleDownload = () => {
      if (!docMeta) return;
      if (engineMode === "api") {
        window.open(`${Svc.getPdfApiEndpoint(apiUrl)}/api/v1/documents/${docMeta.doc_id}/download`, "_blank", "noopener");
      } else if (localState) {
        Svc.triggerBlobDownload(new Blob([localState.bytes], { type: "application/pdf" }), localState.filename);
      }
    };

    const handleCanvasClick = (e) => {
      if (canvasMode !== "add" || !docMeta) return;
      if (e.target.closest(".pdf-inline-popover")) return;
      const img = e.currentTarget.querySelector("img");
      if (!img) return;
      const rect = img.getBoundingClientRect();
      const pageInfo = docMeta.pages[currentPage - 1];
      const pw = textItemsData?.page_width || pageInfo?.width || 612;
      const ph = textItemsData?.page_height || pageInfo?.height || 792;
      const leftRatio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const topRatio = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const pdfX = Number((leftRatio * pw).toFixed(1));
      const pdfY = Number((topRatio * ph).toFixed(1));

      setAddForm((prev) => ({ ...prev, x: pdfX, y: pdfY }));
      setActiveTab("text");
      setPopover({
        kind: "add",
        leftPct: leftRatio * 100,
        topPct: topRatio * 100,
        pdfX,
        pdfY,
        text: addForm.text,
        fontSize: addForm.font_size,
        color: addForm.color
      });
    };

    const openEditBox = (e, item) => {
      e.stopPropagation();
      const pw = textItemsData?.page_width || 612;
      const ph = textItemsData?.page_height || 792;
      setSelectedItem(item);
      setEditForm((prev) => ({
        ...prev,
        new_text: item.text,
        font_size: item.font_size,
        color: item.color || "#111827"
      }));
      setActiveTab("edit");
      setPopover({
        kind: "edit",
        leftPct: (item.bbox[0] / pw) * 100,
        topPct: (item.bbox[3] / ph) * 100,
        text: item.text,
        fontSize: item.font_size,
        color: item.color || "#111827"
      });
    };

    return html`
      <div className="tool-page pdf-editor-page">
        <header className="tool-header">
          <div>
            <h1 className="tool-page-title">Edit PDF</h1>
            <p className="tool-page-subtitle">
              Click any text inside your PDF to edit or delete it, or click anywhere on a page to add new text.
            </p>
          </div>
          <div className="media-health-bar" style=${{ marginBottom: 0 }}>
            <span className=${`media-health-pill ${health.online ? "ok" : ""}`}>
              <span className="status-dot" />
              <span>${health.label}</span>
            </span>
            <button
              type="button"
              className="btn-secondary btn-compact"
              onClick=${() => setShowApiConfig((s) => !s)}
            >
              ${showApiConfig ? "Hide API Settings" : "PDF API Settings"}
            </button>
          </div>
        </header>

        ${showApiConfig &&
        html`
          <div className="tool-card" style=${{ padding: "14px 16px" }}>
            <div className="row" style=${{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
              <div className="field" style=${{ flex: 1, minWidth: "220px", marginBottom: 0 }}>
                <label>PDF Editor API URL (optional — works offline in-browser too)</label>
                <input
                  type="url"
                  value=${apiUrl}
                  onInput=${(e) => setApiUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8010"
                />
              </div>
              <button type="button" className="btn-secondary" onClick=${() => refreshHealth()}>
                Test Connection
              </button>
            </div>
          </div>
        `}

        <div className="pdf-editor-grid">
          <div className="pdf-editor-controls">
            <div className="tool-card">
              <div className="tool-card-head">
                <h3>1. Load or Create PDF</h3>
              </div>
              <div className=${`dropzone${isDragging ? " dragging" : ""}`} ...${bindDropzone} role="button" tabIndex="0" style=${{ padding: "16px" }}>
                <input ref=${inputRef} type="file" accept=".pdf,application/pdf" hidden onChange=${(e) => handleFiles(e.target.files)} />
                <span className="dropzone-icon"><${Icons.Upload} size=${22} /></span>
                <div className="dropzone-title">Drop PDF here or click to browse</div>
              </div>
              <div className="tool-action-bar" style=${{ marginTop: "10px" }}>
                <button type="button" className="btn-primary" disabled=${busy} onClick=${handleLoadSample}>
                  Load Sample PDF
                </button>
                <button type="button" className="btn-secondary" disabled=${busy} onClick=${handleCreateBlank}>
                  New Blank PDF
                </button>
              </div>
            </div>

            <div className="tool-card">
              <div className="tool-card-head">
                <h3>2. Edit Operations</h3>
              </div>
              <div className="quick-pills" style=${{ justifyContent: "flex-start", marginBottom: "12px" }}>
                ${[
                  ["text", "Add Text"],
                  ["edit", "Edit Selected"],
                  ["replace", "Find & Replace"],
                  ["watermark", "Watermark"],
                  ["annotate", "Highlight"],
                  ["redact", "Redact"],
                  ["pages", "Pages"]
                ].map(
                  ([key, label]) => html`
                    <button
                      key=${key}
                      type="button"
                      className=${`submodel-chip${activeTab === key ? " active" : ""}`}
                      onClick=${() => setActiveTab(key)}
                    >
                      ${label}
                    </button>
                  `
                )}
              </div>

              ${activeTab === "text" &&
              html`
                <div className="pdf-form-stack">
                  <div className="field">
                    <label>Text to Insert (supports multi-line)</label>
                    <textarea
                      rows="3"
                      value=${addForm.text}
                      onInput=${(e) => setAddForm({ ...addForm, text: e.target.value })}
                    />
                  </div>
                  <div className="pdf-form-two">
                    <div className="field">
                      <label>X (pts)</label>
                      <input type="number" step="0.5" value=${addForm.x} onInput=${(e) => setAddForm({ ...addForm, x: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Y (pts)</label>
                      <input type="number" step="0.5" value=${addForm.y} onInput=${(e) => setAddForm({ ...addForm, y: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Font Size</label>
                      <input type="number" min="4" value=${addForm.font_size} onInput=${(e) => setAddForm({ ...addForm, font_size: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Color</label>
                      <input type="color" value=${addForm.color} onInput=${(e) => setAddForm({ ...addForm, color: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Font</label>
                      <select value=${addForm.font_name} onChange=${(e) => setAddForm({ ...addForm, font_name: e.target.value })}>
                        <option value="helv">Helvetica</option>
                        <option value="hebo">Helvetica Bold</option>
                        <option value="heit">Helvetica Italic</option>
                        <option value="tiro">Times Roman</option>
                        <option value="tibo">Times Bold</option>
                        <option value="cour">Courier Mono</option>
                        <option value="cobo">Courier Bold</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Rotation</label>
                      <select value=${addForm.rotation} onChange=${(e) => setAddForm({ ...addForm, rotation: Number(e.target.value) })}>
                        <option value="0">0°</option>
                        <option value="90">90°</option>
                        <option value="180">180°</option>
                        <option value="270">270°</option>
                      </select>
                    </div>
                  </div>
                  <button type="button" className="btn-primary" disabled=${busy || !docMeta} onClick=${() => handleAddText()}>
                    Apply Add Text
                  </button>
                </div>
              `}

              ${activeTab === "edit" &&
              html`
                <div className="pdf-form-stack">
                  <div className="tool-empty-note" style=${{ textAlign: "left", padding: "6px 0" }}>
                    Switch to <strong>Edit Existing Text</strong> on the preview and click any line in the PDF.
                  </div>
                  <div className="field">
                    <label>Selected Text (leave empty to delete)</label>
                    <input
                      type="text"
                      value=${editForm.new_text}
                      placeholder="Click a text box on the PDF..."
                      onInput=${(e) => setEditForm({ ...editForm, new_text: e.target.value })}
                    />
                  </div>
                  <div className="pdf-form-two">
                    <div className="field">
                      <label>Font Size</label>
                      <input type="number" step="0.5" min="4" value=${editForm.font_size} onInput=${(e) => setEditForm({ ...editForm, font_size: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Color</label>
                      <input type="color" value=${editForm.color} onInput=${(e) => setEditForm({ ...editForm, color: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Font</label>
                      <select value=${editForm.font_name} onChange=${(e) => setEditForm({ ...editForm, font_name: e.target.value })}>
                        <option value="helv">Helvetica</option>
                        <option value="hebo">Helvetica Bold</option>
                        <option value="heit">Helvetica Italic</option>
                        <option value="tiro">Times Roman</option>
                        <option value="tibo">Times Bold</option>
                        <option value="cour">Courier Mono</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Background</label>
                      <select value=${editForm.background_color} onChange=${(e) => setEditForm({ ...editForm, background_color: e.target.value })}>
                        <option value="auto">Auto-match</option>
                        <option value="#ffffff">White (#ffffff)</option>
                      </select>
                    </div>
                  </div>
                  <button type="button" className="btn-primary" disabled=${busy || !selectedItem} onClick=${() => handleSaveEditedText()}>
                    Save Text Edit
                  </button>
                </div>
              `}

              ${activeTab === "replace" &&
              html`
                <div className="pdf-form-stack">
                  <div className="field">
                    <label>Find Text</label>
                    <input type="text" value=${repForm.search} onInput=${(e) => setRepForm({ ...repForm, search: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Replace With</label>
                    <input type="text" value=${repForm.replace} onInput=${(e) => setRepForm({ ...repForm, replace: e.target.value })} />
                  </div>
                  <div className="pdf-form-two">
                    <div className="field">
                      <label>Page (blank = all)</label>
                      <input type="number" min="1" placeholder="All" value=${repForm.page} onInput=${(e) => setRepForm({ ...repForm, page: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Text Color</label>
                      <input type="color" value=${repForm.color} onInput=${(e) => setRepForm({ ...repForm, color: e.target.value })} />
                    </div>
                  </div>
                  <button type="button" className="btn-primary" disabled=${busy || !docMeta} onClick=${handleReplaceText}>
                    Find &amp; Replace
                  </button>
                </div>
              `}

              ${activeTab === "watermark" &&
              html`
                <div className="pdf-form-stack">
                  <div className="field">
                    <label>Watermark Text</label>
                    <input type="text" value=${wmForm.text} onInput=${(e) => setWmForm({ ...wmForm, text: e.target.value })} />
                  </div>
                  <div className="pdf-form-two">
                    <div className="field">
                      <label>Font Size</label>
                      <input type="number" value=${wmForm.font_size} onInput=${(e) => setWmForm({ ...wmForm, font_size: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Opacity (0.05–1)</label>
                      <input type="number" step="0.05" min="0.05" max="1" value=${wmForm.opacity} onInput=${(e) => setWmForm({ ...wmForm, opacity: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Angle</label>
                      <input type="number" value=${wmForm.angle} onInput=${(e) => setWmForm({ ...wmForm, angle: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Color</label>
                      <input type="color" value=${wmForm.color} onInput=${(e) => setWmForm({ ...wmForm, color: e.target.value })} />
                    </div>
                  </div>
                  <button type="button" className="btn-primary" disabled=${busy || !docMeta} onClick=${handleWatermark}>
                    Apply Watermark
                  </button>
                </div>
              `}

              ${activeTab === "annotate" &&
              html`
                <div className="pdf-form-stack">
                  <div className="field">
                    <label>Search Text on Page ${currentPage}</label>
                    <input type="text" value=${annForm.search} onInput=${(e) => setAnnForm({ ...annForm, search: e.target.value })} />
                  </div>
                  <div className="pdf-form-two">
                    <div className="field">
                      <label>Type</label>
                      <select value=${annForm.annotation_type} onChange=${(e) => setAnnForm({ ...annForm, annotation_type: e.target.value })}>
                        <option value="highlight">Highlight</option>
                        <option value="underline">Underline</option>
                        <option value="strikeout">Strikeout</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Color</label>
                      <input type="color" value=${annForm.color} onInput=${(e) => setAnnForm({ ...annForm, color: e.target.value })} />
                    </div>
                  </div>
                  <button type="button" className="btn-primary" disabled=${busy || !docMeta} onClick=${handleAnnotate}>
                    Add Annotation
                  </button>
                </div>
              `}

              ${activeTab === "redact" &&
              html`
                <div className="pdf-form-stack">
                  <div className="field">
                    <label>Text to Redact</label>
                    <input type="text" value=${redForm.search} onInput=${(e) => setRedForm({ ...redForm, search: e.target.value })} />
                  </div>
                  <div className="pdf-form-two">
                    <div className="field">
                      <label>Page (blank = all)</label>
                      <input type="number" min="1" placeholder="All" value=${redForm.page} onInput=${(e) => setRedForm({ ...redForm, page: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Fill Color</label>
                      <input type="color" value=${redForm.fill_color} onInput=${(e) => setRedForm({ ...redForm, fill_color: e.target.value })} />
                    </div>
                  </div>
                  <button type="button" className="btn-primary" disabled=${busy || !docMeta} onClick=${handleRedact}>
                    Apply Redaction
                  </button>
                </div>
              `}

              ${activeTab === "pages" &&
              html`
                <div className="pdf-form-stack">
                  <div className="tool-action-bar" style=${{ marginTop: 0 }}>
                    <button type="button" className="btn-secondary" disabled=${busy || !docMeta} onClick=${() => handlePageOp("rotate", { angle: 90, pages: [currentPage] }, "Rotated page +90°")}>
                      Rotate +90°
                    </button>
                    <button type="button" className="btn-secondary" disabled=${busy || !docMeta} onClick=${() => handlePageOp("rotate", { angle: 180, pages: [currentPage] }, "Rotated page 180°")}>
                      Rotate 180°
                    </button>
                    <button type="button" className="btn-secondary" disabled=${busy || !docMeta} onClick=${() => handlePageOp("blank", { index: currentPage + 1, page_size: "LETTER" }, "Inserted blank page")}>
                      Insert Blank Page
                    </button>
                    <button type="button" className="btn-secondary" disabled=${busy || !docMeta || docMeta.page_count <= 1} onClick=${() => handlePageOp("delete", { pages: [currentPage] }, "Deleted page")}>
                      Delete Page ${currentPage}
                    </button>
                  </div>
                </div>
              `}
            </div>

            ${errorMsg && html`<div className="tool-alert error">${errorMsg}</div>`}
            ${statusMsg && html`<div className="tool-alert success"><${Icons.Check} size=${15} /><span>${statusMsg}</span></div>`}
          </div>

          <div className="pdf-editor-workspace">
            <div className="tool-card pdf-toolbar-card">
              <div className="pdf-toolbar-row">
                <div className="pdf-doc-title">
                  <strong>${docMeta ? docMeta.filename : "No document loaded"}</strong>
                  ${docMeta &&
                  html`<span className="metric-pill">${docMeta.page_count} page(s) · ${Svc.formatBytes(docMeta.size_bytes)}</span>`}
                </div>
                <div className="pdf-toolbar-actions">
                  <button type="button" className="btn-secondary btn-compact" disabled=${!docMeta || currentPage <= 1 || busy} onClick=${() => changePage(-1)}>
                    Prev
                  </button>
                  <span className="metric-pill">Page ${docMeta ? currentPage : 0} / ${docMeta ? docMeta.page_count : 0}</span>
                  <button type="button" className="btn-secondary btn-compact" disabled=${!docMeta || currentPage >= docMeta.page_count || busy} onClick=${() => changePage(1)}>
                    Next
                  </button>
                  <button type="button" className="btn-secondary btn-compact" disabled=${!docMeta?.can_undo || busy} onClick=${handleUndo}>
                    Undo
                  </button>
                  <button type="button" className="btn-secondary btn-compact" disabled=${!docMeta || busy} onClick=${handleExtractText}>
                    Extract Text
                  </button>
                  <button type="button" className="btn-primary btn-compact" disabled=${!docMeta} onClick=${handleDownload}>
                    <${Icons.Download} size=${14} /> Download PDF
                  </button>
                </div>
              </div>

              <div className="pdf-mode-row">
                <div className="quick-pills" style=${{ justifyContent: "flex-start" }}>
                  <button
                    type="button"
                    className=${`submodel-chip${canvasMode === "edit" ? " active" : ""}`}
                    onClick=${() => {
                      setCanvasMode("edit");
                      setPopover(null);
                    }}
                  >
                    Edit Existing Text
                  </button>
                  <button
                    type="button"
                    className=${`submodel-chip${canvasMode === "add" ? " active" : ""}`}
                    onClick=${() => {
                      setCanvasMode("add");
                      setPopover(null);
                    }}
                  >
                    Click to Add Text
                  </button>
                  <button
                    type="button"
                    className=${`submodel-chip${canvasMode === "view" ? " active" : ""}`}
                    onClick=${() => {
                      setCanvasMode("view");
                      setPopover(null);
                    }}
                  >
                    View Only
                  </button>
                </div>
                <span className="tool-page-subtitle" style=${{ fontSize: "12px", margin: 0 }}>
                  ${canvasMode === "edit"
                    ? "Click any outlined text line on the PDF to edit or delete it."
                    : canvasMode === "add"
                    ? "Click anywhere on the PDF page to place new text."
                    : "Read-only preview."}
                </span>
              </div>
            </div>

            <div className="pdf-preview-stage">
              ${!previewSrc
                ? html`
                    <div className="tool-empty-note" style=${{ padding: "48px 20px" }}>
                      <strong>Click "Load Sample PDF"</strong> or upload your own PDF on the left to start editing text directly on the page.
                    </div>
                  `
                : html`
                    <div
                      className=${`pdf-canvas-wrap${canvasMode === "add" ? " add-cursor" : ""}`}
                      onClick=${handleCanvasClick}
                    >
                      <img src=${previewSrc} alt=${`PDF Page ${currentPage}`} />
                      <div className="pdf-overlay-layer">
                        ${canvasMode === "edit" &&
                        textItemsData?.items?.map((item) => {
                          const pw = textItemsData.page_width || 612;
                          const ph = textItemsData.page_height || 792;
                          const [x0, y0, x1, y1] = item.bbox;
                          return html`
                            <div
                              key=${item.id}
                              className="pdf-text-hitbox"
                              title=${`Click to edit: "${item.text}"`}
                              style=${{
                                left: `${(x0 / pw) * 100}%`,
                                top: `${(y0 / ph) * 100}%`,
                                width: `${Math.max(1, ((x1 - x0) / pw) * 100)}%`,
                                height: `${Math.max(1, ((y1 - y0) / ph) * 100)}%`
                              }}
                              onClick=${(e) => openEditBox(e, item)}
                            />
                          `;
                        })}
                        ${popover?.kind === "add" &&
                        html`
                          <div
                            className="pdf-click-marker"
                            style=${{ left: `${popover.leftPct}%`, top: `${popover.topPct}%` }}
                          />
                        `}
                      </div>

                      ${popover &&
                      html`
                        <div
                          className="pdf-inline-popover"
                          style=${{
                            left: `${Math.min(62, Math.max(2, popover.leftPct))}%`,
                            top: `${Math.min(70, Math.max(2, popover.topPct + 1.5))}%`
                          }}
                          onClick=${(e) => e.stopPropagation()}
                        >
                          <div className="pdf-popover-title">
                            ${popover.kind === "edit"
                              ? "Edit Text Inside PDF"
                              : `Add Text at (${popover.pdfX}, ${popover.pdfY})`}
                          </div>
                          ${popover.kind === "edit"
                            ? html`
                                <input
                                  type="text"
                                  value=${popover.text}
                                  autoFocus
                                  onInput=${(e) => {
                                    const val = e.target.value;
                                    setPopover({ ...popover, text: val });
                                    setEditForm((prev) => ({ ...prev, new_text: val }));
                                  }}
                                />
                              `
                            : html`
                                <textarea
                                  rows="2"
                                  value=${popover.text}
                                  autoFocus
                                  onInput=${(e) => {
                                    const val = e.target.value;
                                    setPopover({ ...popover, text: val });
                                    setAddForm((prev) => ({ ...prev, text: val }));
                                  }}
                                />
                              `}
                          <div className="pdf-form-two" style=${{ marginTop: "8px" }}>
                            <div className="field">
                              <label>Size</label>
                              <input
                                type="number"
                                step="0.5"
                                min="4"
                                value=${popover.fontSize}
                                onInput=${(e) => {
                                  const val = e.target.value;
                                  setPopover({ ...popover, fontSize: val });
                                  if (popover.kind === "edit") setEditForm((p) => ({ ...p, font_size: val }));
                                  else setAddForm((p) => ({ ...p, font_size: val }));
                                }}
                              />
                            </div>
                            <div className="field">
                              <label>Color</label>
                              <input
                                type="color"
                                value=${popover.color}
                                onInput=${(e) => {
                                  const val = e.target.value;
                                  setPopover({ ...popover, color: val });
                                  if (popover.kind === "edit") setEditForm((p) => ({ ...p, color: val }));
                                  else setAddForm((p) => ({ ...p, color: val }));
                                }}
                              />
                            </div>
                          </div>
                          <div className="tool-action-bar" style=${{ marginTop: "8px" }}>
                            ${popover.kind === "edit"
                              ? html`
                                  <button
                                    type="button"
                                    className="btn-primary btn-compact"
                                    disabled=${busy}
                                    onClick=${() =>
                                      handleSaveEditedText({
                                        new_text: popover.text,
                                        font_size: popover.fontSize,
                                        color: popover.color
                                      })}
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary btn-compact"
                                    disabled=${busy}
                                    onClick=${() => handleSaveEditedText({ new_text: "" })}
                                  >
                                    Delete
                                  </button>
                                `
                              : html`
                                  <button
                                    type="button"
                                    className="btn-primary btn-compact"
                                    disabled=${busy}
                                    onClick=${() =>
                                      handleAddText({
                                        text: popover.text,
                                        font_size: popover.fontSize,
                                        color: popover.color
                                      })}
                                  >
                                    Add Here
                                  </button>
                                `}
                            <button
                              type="button"
                              className="btn-secondary btn-compact"
                              onClick=${() => setPopover(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      `}
                    </div>
                  `}
            </div>

            ${extractedText &&
            html`
              <div className="tool-card">
                <div className="tool-card-head">
                  <h3>Extracted PDF Text</h3>
                  <button
                    type="button"
                    className="btn-secondary btn-compact"
                    onClick=${() => navigator.clipboard.writeText(extractedText)}
                  >
                    <${Icons.Copy} size=${13} /> Copy
                  </button>
                </div>
                <textarea rows="7" readOnly value=${extractedText} />
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  global.AppToolPages = global.AppToolPages || {};
  global.AppToolPages.DocumentConverterPage = DocumentConverterPage;
  global.AppToolPages.PdfToolsPage = PdfToolsPage;
  global.AppToolPages.PdfEditorPage = PdfEditorPage;
  global.AppToolPages.OcrToolPage = OcrToolPage;
})(window);
