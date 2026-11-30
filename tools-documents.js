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

  global.AppToolPages = global.AppToolPages || {};
  global.AppToolPages.DocumentConverterPage = DocumentConverterPage;
  global.AppToolPages.PdfToolsPage = PdfToolsPage;
  global.AppToolPages.OcrToolPage = OcrToolPage;
})(window);
