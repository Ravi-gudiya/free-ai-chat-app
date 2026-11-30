(function (global) {
  "use strict";

  const React = global.React;
  const { useState, useEffect } = React;
  const { html, Icons } = global.AppUI;
  const Svc = global.ProductivityServices;
  const { useToolHistory, useFileDrop, useTaskRunner } = global.ProductivityHooks;

  const MODE_META = {
    "video-downloader": {
      title: "Video Downloader",
      sub: "Inspect direct media links or connect a compliant backend service to preview and download.",
      defaultTab: "video",
      localFormats: {
        video: [{ id: "webm-hd", label: "WebM · HD (1200 kbps)", ext: "webm", bitrate: 1200000, maxHeight: 720 }],
        audio: [{ id: "wav-pcm", label: "WAV · Extracted Audio", ext: "wav" }],
        images: [{ id: "png-frame", label: "PNG · Video Frame", ext: "png" }]
      }
    },
    "audio-extractor": {
      title: "Audio Extractor",
      sub: "Extract real playable WAV audio tracks directly from local video or audio files in your browser.",
      defaultTab: "audio",
      localFormats: {
        audio: [{ id: "wav-pcm", label: "WAV · Lossless 16-bit PCM", ext: "wav" }],
        video: [{ id: "webm-hd", label: "WebM · Balanced", ext: "webm", bitrate: 1200000, maxHeight: 720 }],
        images: [{ id: "png-frame", label: "PNG · Snapshot", ext: "png" }]
      }
    },
    "video-converter": {
      title: "Video Converter",
      sub: "Convert local videos to WebM or extract WAV audio directly inside your browser.",
      defaultTab: "video",
      localFormats: {
        video: [
          { id: "webm-1080", label: "WebM · High Quality (2.5 Mbps)", ext: "webm", bitrate: 2500000, maxHeight: 1080 },
          { id: "webm-720", label: "WebM · Balanced (1.2 Mbps)", ext: "webm", bitrate: 1200000, maxHeight: 720 }
        ],
        audio: [{ id: "wav-pcm", label: "WAV · Extracted Audio", ext: "wav" }],
        images: [{ id: "png-frame", label: "PNG · Video Frame", ext: "png" }]
      }
    },
    "video-compressor": {
      title: "Video Compressor",
      sub: "Shrink local video file sizes with browser-native resolution & bitrate compression.",
      defaultTab: "video",
      localFormats: {
        video: [
          { id: "webm-480", label: "WebM · Medium (720p · 800 kbps)", ext: "webm", bitrate: 800000, maxHeight: 720 },
          { id: "webm-360", label: "WebM · Compact (480p · 420 kbps)", ext: "webm", bitrate: 420000, maxHeight: 480 }
        ],
        audio: [{ id: "wav-pcm", label: "WAV · Audio Only", ext: "wav" }],
        images: [{ id: "png-frame", label: "PNG · Video Frame", ext: "png" }]
      }
    }
  };

  function captureVideoFrame(videoUrl) {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.src = videoUrl;
      video.muted = true;
      video.onloadeddata = () => {
        video.currentTime = Math.min(0.5, video.duration || 0);
      };
      video.onseeked = () => {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 360;
        canvas.getContext("2d").drawImage(video, 0, 0);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Frame capture failed."))), "image/png");
      };
      video.onerror = () => reject(new Error("Could not read video frame."));
    });
  }

  function MediaToolsPage({ mode }) {
    const meta = MODE_META[mode] || MODE_META["video-downloader"];
    const [mediaUrl, setMediaUrl] = useState("");
    const [activeTab, setActiveTab] = useState(meta.defaultTab);
    const [backendUrl, setBackendUrl] = useState(() => localStorage.getItem(Svc.HISTORY_KEYS.mediaEndpoint) || "");
    const [inspectData, setInspectData] = useState(null);
    const [selectedQuality, setSelectedQuality] = useState("");
    const [localFile, setLocalFile] = useState(null);
    const [localPreview, setLocalPreview] = useState("");
    const [statusMessage, setStatusMessage] = useState("");
    const history = useToolHistory(Svc.HISTORY_KEYS.downloads);
    const task = useTaskRunner();

    useEffect(() => {
      setActiveTab(meta.defaultTab);
      setStatusMessage("");
      task.reset();
    }, [mode, meta.defaultTab]);

    useEffect(() => {
      localStorage.setItem(Svc.HISTORY_KEYS.mediaEndpoint, backendUrl);
    }, [backendUrl]);

    useEffect(() => {
      return () => {
        if (localPreview) URL.revokeObjectURL(localPreview);
      };
    }, [localPreview]);

    const { isDragging, inputRef, bindDropzone, handleFiles } = useFileDrop({
      onFiles: (picked) => {
        if (!picked) return;
        if (localPreview) URL.revokeObjectURL(localPreview);
        const objUrl = URL.createObjectURL(picked);
        setLocalFile(picked);
        setLocalPreview(objUrl);
        setMediaUrl("");
        setStatusMessage("");
        task.reset();

        const formats = meta.localFormats;
        const firstFmt = formats[activeTab]?.[0]?.id || "";
        setSelectedQuality(firstFmt);
        setInspectData({
          title: picked.name,
          duration: Svc.formatBytes(picked.size),
          thumbnail: picked.type.startsWith("image/") ? objUrl : "",
          isDirectMedia: true,
          isLocalFile: true,
          formats
        });
      }
    });

    const handleInspect = async () => {
      setLocalFile(null);
      setStatusMessage("");
      const data = await task.run(async ({ onProgress }) => {
        onProgress(40);
        const res = await Svc.inspectMediaUrl(mediaUrl, backendUrl);
        onProgress(100);
        return res;
      });
      if (data) {
        setInspectData(data);
        const firstFmt = data.formats?.[activeTab]?.[0]?.id || "";
        setSelectedQuality(firstFmt);
      }
    };

    const formatList = inspectData?.formats?.[activeTab] || [];
    const needsBackendForUrl = Boolean(inspectData && !inspectData.isLocalFile && !inspectData.isDirectMedia && !backendUrl.trim());

    const handleDownload = async () => {
      if (!inspectData) return;
      const chosen = formatList.find((f) => f.id === selectedQuality) || formatList[0];
      setStatusMessage("");

      await task.run(async ({ signal, onProgress }) => {
        onProgress(15);
        if (inspectData.isLocalFile && localFile) {
          const baseName = localFile.name.replace(/\.[^.]+$/, "");
          if (activeTab === "audio") {
            const wavBlob = await Svc.extractAudioToWav(localFile, onProgress);
            const outName = `${baseName}.wav`;
            Svc.triggerBlobDownload(wavBlob, outName);
            setStatusMessage(`Extracted ${outName} (${Svc.formatBytes(wavBlob.size)})`);
            history.addItem({ name: outName, detail: `WAV Audio · ${Svc.formatBytes(wavBlob.size)}` });
            return;
          }
          if (activeTab === "images") {
            const pngBlob = await captureVideoFrame(localPreview);
            const outName = `${baseName}-frame.png`;
            onProgress(100);
            Svc.triggerBlobDownload(pngBlob, outName);
            setStatusMessage(`Captured ${outName} (${Svc.formatBytes(pngBlob.size)})`);
            history.addItem({ name: outName, detail: `PNG Frame · ${Svc.formatBytes(pngBlob.size)}` });
            return;
          }
          const webmBlob = await Svc.processLocalVideoWebm(localFile, {
            bitrate: chosen?.bitrate || 1000000,
            maxHeight: chosen?.maxHeight || 720,
            signal,
            onProgress
          });
          const outName = `${baseName}-processed.webm`;
          Svc.triggerBlobDownload(webmBlob, outName);
          setStatusMessage(`Saved ${outName} (${Svc.formatBytes(localFile.size)} → ${Svc.formatBytes(webmBlob.size)})`);
          history.addItem({ name: outName, detail: `${chosen?.label || "WebM"} · ${Svc.formatBytes(webmBlob.size)}` });
          return;
        }

        if (backendUrl.trim() && mediaUrl.trim()) {
          const res = await fetch(`${backendUrl.replace(/\/+$/, "")}/download`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal,
            body: JSON.stringify({ url: mediaUrl.trim(), format: chosen?.id, tab: activeTab })
          });
          if (!res.ok) throw new Error(`Media service returned HTTP ${res.status}`);
          const blob = await res.blob();
          onProgress(100);
          const outName = `${inspectData.title}.${chosen?.ext || "mp4"}`;
          Svc.triggerBlobDownload(blob, outName);
          setStatusMessage(`Downloaded ${outName}`);
          history.addItem({ name: outName, detail: `${activeTab.toUpperCase()} · ${chosen?.label || "Original"}` });
          return;
        }

        if (inspectData.directUrl) {
          try {
            const res = await fetch(inspectData.directUrl, { signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            onProgress(100);
            Svc.triggerBlobDownload(blob, inspectData.title);
            setStatusMessage(`Downloaded ${inspectData.title}`);
          } catch (_) {
            const a = document.createElement("a");
            a.href = inspectData.directUrl;
            a.download = inspectData.title;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.click();
            onProgress(100);
            setStatusMessage("Opened direct media link in a new tab (remote server blocks fetch CORS).");
          }
          history.addItem({ name: inspectData.title, detail: `${activeTab.toUpperCase()} · Direct URL` });
          return;
        }

        throw new Error(
          "This URL is a webpage, not a direct media file. Connect a compliant media backend URL below, or paste a direct .mp4 / .mp3 / .png file URL, or drop a local file."
        );
      });
    };

    return html`
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <h1 className="tool-page-title">${meta.title}</h1>
            <p className="tool-page-subtitle">${meta.sub}</p>
          </div>
        </header>

        <div className="tool-card">
          <div className="media-url-row">
            <input
              type="url"
              className="media-url-input"
              placeholder="Paste direct media URL (.mp4, .mp3, .png) or compliant service URL..."
              value=${mediaUrl}
              onInput=${(e) => setMediaUrl(e.target.value)}
            />
            <button type="button" className="btn-primary" onClick=${handleInspect} disabled=${!mediaUrl.trim() || task.status === "running"}>
              Fetch Info
            </button>
          </div>

          <div className="media-tabs">
            ${["video", "audio", "images"].map(
              (tab) => html`
                <button
                  key=${tab}
                  type="button"
                  className=${`submodel-chip${activeTab === tab ? " active" : ""}`}
                  onClick=${() => {
                    setActiveTab(tab);
                    const nextFirst = inspectData?.formats?.[tab]?.[0]?.id || "";
                    setSelectedQuality(nextFirst);
                  }}
                >
                  ${tab[0].toUpperCase() + tab.slice(1)}
                </button>
              `
            )}
          </div>

          <div className=${`dropzone compact${isDragging ? " dragging" : ""}`} ...${bindDropzone} role="button" tabIndex="0">
            <input ref=${inputRef} type="file" accept="video/*,audio/*,image/*" hidden onChange=${(e) => handleFiles(e.target.files)} />
            <div className="dropzone-title" style=${{ fontSize: "13.5px" }}>
              ${localFile ? `Loaded: ${localFile.name} (${Svc.formatBytes(localFile.size)})` : "Or drop a local video/audio file to extract audio, convert, or compress in-browser"}
            </div>
          </div>

          ${inspectData &&
          html`
            <div className="media-preview-card">
              <div className="media-thumb">
                ${inspectData.thumbnail
                  ? html`<img src=${inspectData.thumbnail} alt=${inspectData.title} />`
                  : localPreview && localFile?.type.startsWith("video/")
                  ? html`<video src=${localPreview} controls muted style=${{ width: "100%", height: "100%", objectFit: "cover" }} />`
                  : html`<${Icons.Film} size=${28} />`}
              </div>
              <div className="media-meta">
                <h4>${inspectData.title}</h4>
                <p className="tool-page-subtitle" style=${{ margin: "4px 0 10px" }}>
                  Duration / Info: ${inspectData.duration}
                </p>
                <div className="field" style=${{ maxWidth: "300px" }}>
                  <label>Output Format & Quality</label>
                  <select value=${selectedQuality} onChange=${(e) => setSelectedQuality(e.target.value)}>
                    ${formatList.map((f) => html`<option key=${f.id} value=${f.id}>${f.label}</option>`)}
                  </select>
                </div>
              </div>
            </div>
          `}

          ${needsBackendForUrl &&
          html`
            <div className="tool-alert">
              <span>This link points to a webpage rather than a direct media file. Enter your compliant media backend URL below to download from non-direct URLs, or use a local file / direct .mp4 link.</span>
            </div>
          `}

          ${task.status === "running" &&
          html`
            <div className="tool-progress-wrap">
              <div className="progress-banner-row"><span>Processing media...</span><span>${task.progress}%</span></div>
              <div className="progress-track"><div className="progress-fill" style=${{ width: `${task.progress}%` }} /></div>
            </div>
          `}

          ${task.status === "error" && html`<div className="tool-alert error">${task.error}</div>`}
          ${statusMessage && html`<div className="tool-alert success"><${Icons.Check} size=${16} /><span>${statusMessage}</span></div>`}

          <div className="tool-action-bar">
            <button
              type="button"
              className="btn-primary"
              disabled=${!inspectData || task.status === "running" || needsBackendForUrl}
              onClick=${handleDownload}
            >
              <${Icons.Download} size=${15} /> ${inspectData?.isLocalFile ? "Process & Download" : "Download"}
            </button>
            ${task.status === "running" && html`<button type="button" className="stop-pill-btn" onClick=${task.cancel}>Cancel</button>`}
          </div>

          <div className="field" style=${{ marginTop: "16px" }}>
            <label>Compliant Backend Service URL (for non-direct URLs)</label>
            <input
              type="url"
              placeholder="https://your-compliant-media-service.example.com"
              value=${backendUrl}
              onInput=${(e) => setBackendUrl(e.target.value)}
            />
          </div>
        </div>

        <section className="tool-card">
          <div className="tool-card-head">
            <h3>Recent Downloads</h3>
            <div className="tool-history-controls">
              <input
                type="search"
                className="tool-mini-search"
                placeholder="Search downloads..."
                value=${history.search}
                onInput=${(e) => history.setSearch(e.target.value)}
              />
              <button type="button" className="btn-secondary btn-compact" onClick=${history.clearHistory} disabled=${!history.items.length}>
                Clear History
              </button>
            </div>
          </div>
          ${history.filteredItems.length === 0
            ? html`<div className="tool-empty-note">No recent media downloads yet.</div>`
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
      </div>
    `;
  }

  global.AppToolPages = global.AppToolPages || {};
  global.AppToolPages.MediaToolsPage = MediaToolsPage;
})(window);
