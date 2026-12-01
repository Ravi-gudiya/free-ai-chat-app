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
      sub: "Preview and download YouTube & Instagram videos or MP3 audio using the local downloader API (http://127.0.0.1:3000).",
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

  function getHashUrlParam() {
    const hash = window.location.hash || "";
    const qIdx = hash.indexOf("?");
    if (qIdx === -1) return "";
    return (new URLSearchParams(hash.slice(qIdx + 1)).get("url") || "").trim();
  }

  function MediaToolsPage({ mode }) {
    const meta = MODE_META[mode] || MODE_META["video-downloader"];
    const [mediaUrl, setMediaUrl] = useState(() => getHashUrlParam());
    const [activeTab, setActiveTab] = useState(meta.defaultTab);
    const [backendUrl, setBackendUrl] = useState(() => Svc.getMediaApiEndpoint());
    const [healthState, setHealthState] = useState({ checking: false, online: false, ok: false, label: "Checking API..." });
    const [inspectData, setInspectData] = useState(null);
    const [selectedQuality, setSelectedQuality] = useState("720p");
    const [downloadMode, setDownloadMode] = useState("stream");
    const [localFile, setLocalFile] = useState(null);
    const [localPreview, setLocalPreview] = useState("");
    const [statusMessage, setStatusMessage] = useState("");
    const history = useToolHistory(Svc.HISTORY_KEYS.downloads);
    const task = useTaskRunner();

    const refreshHealth = async (endpointOverride) => {
      const target = endpointOverride !== undefined ? endpointOverride : backendUrl;
      setHealthState((prev) => ({ ...prev, checking: true, label: "Checking API..." }));
      const status = await Svc.checkMediaApiHealth(target);
      setHealthState({ checking: false, ...status });
    };

    useEffect(() => {
      setActiveTab(meta.defaultTab);
      setStatusMessage("");
      task.reset();
    }, [mode, meta.defaultTab]);

    useEffect(() => {
      const clean = backendUrl.trim() || Svc.DEFAULT_MEDIA_API_URL;
      localStorage.setItem(Svc.HISTORY_KEYS.mediaEndpoint, clean);
      void refreshHealth(clean);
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

    const handleInspect = async (overrideUrl) => {
      const targetUrl = (typeof overrideUrl === "string" ? overrideUrl : mediaUrl).trim();
      if (!targetUrl) return;
      setLocalFile(null);
      setStatusMessage("");
      const platform = Svc.detectVideoPlatform(targetUrl);
      let resolvedFull = false;

      if (platform) {
        void Svc.previewMediaUrl(targetUrl, backendUrl)
          .then((preview) => {
            if (!resolvedFull && preview) {
              setInspectData(preview);
            }
          })
          .catch(() => {});
      }

      const data = await task.run(async ({ signal, onProgress }) => {
        onProgress(35);
        const res = await Svc.inspectMediaUrl(targetUrl, backendUrl, signal);
        resolvedFull = true;
        onProgress(100);
        return res;
      });
      if (data) {
        setInspectData(data);
        const tabFormats = data.formats?.[activeTab] || [];
        const preferred =
          activeTab === "audio"
            ? tabFormats.find((f) => f.id === "audio")?.id
            : tabFormats.find((f) => f.id === selectedQuality)?.id || tabFormats.find((f) => f.id === "720p")?.id;
        setSelectedQuality(preferred || tabFormats[0]?.id || "");
      }
    };

    useEffect(() => {
      const initialHashUrl = getHashUrlParam();
      if (initialHashUrl && mode === "video-downloader") {
        setMediaUrl(initialHashUrl);
        void handleInspect(initialHashUrl);
      }
    }, [mode]);

    const formatList = inspectData?.formats?.[activeTab] || [];
    const detectedPlatform = Svc.detectVideoPlatform(mediaUrl);
    const needsBackendForUrl = Boolean(inspectData && !inspectData.isLocalFile && !inspectData.isDirectMedia && !inspectData.isApiMedia && !backendUrl.trim());

    const handleDownload = async () => {
      if (!inspectData && !mediaUrl.trim()) return;
      const chosen = formatList.find((f) => f.id === selectedQuality) || formatList[0];
      setStatusMessage("");

      await task.run(async ({ signal, onProgress }) => {
        onProgress(15);
        if (inspectData?.isLocalFile && localFile) {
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

        if (inspectData?.directUrl || (activeTab === "images" && inspectData?.thumbnail)) {
          const direct = activeTab === "images" && inspectData?.thumbnail ? inspectData.thumbnail : inspectData.directUrl;
          try {
            const res = await fetch(direct, { signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();
            onProgress(100);
            const outName = activeTab === "images" ? `${inspectData.title || "thumbnail"}.jpg` : inspectData.title;
            Svc.triggerBlobDownload(blob, outName);
            setStatusMessage(`Downloaded ${outName}`);
          } catch (_) {
            const a = document.createElement("a");
            a.href = direct;
            a.download = inspectData.title || "media";
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.click();
            onProgress(100);
            setStatusMessage("Opened media link in a new tab (remote host blocks direct fetch).");
          }
          history.addItem({ name: inspectData.title || "Media", detail: `${activeTab.toUpperCase()} · Direct URL` });
          return;
        }

        const targetUrl = (inspectData?.webpageUrl || mediaUrl || "").trim();
        if (targetUrl && (inspectData?.isApiMedia || Svc.detectVideoPlatform(targetUrl) || backendUrl.trim())) {
          const qualityParam = activeTab === "audio" ? "audio" : (chosen?.id || selectedQuality || "720p");
          const result = await Svc.downloadFromMediaApi(targetUrl, {
            quality: qualityParam,
            mode: downloadMode,
            baseUrl: backendUrl,
            title: inspectData?.title || "video",
            signal,
            onProgress
          });
          if (downloadMode === "save") {
            setStatusMessage(`Saved "${result.filename}" (${Svc.formatBytes(result.sizeBytes)}) to ${result.path}`);
            history.addItem({ name: result.filename, detail: `${qualityParam.toUpperCase()} · Saved to server (${Svc.formatBytes(result.sizeBytes)})` });
          } else {
            setStatusMessage(`Downloaded "${result.filename}" (${Svc.formatBytes(result.sizeBytes)})`);
            history.addItem({ name: result.filename, detail: `${qualityParam.toUpperCase()} · ${Svc.formatBytes(result.sizeBytes)}` });
          }
          return;
        }

        throw new Error(
          "Enter a YouTube/Instagram link, a direct .mp4 / .mp3 / .png URL, or drop a local video/audio file."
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
          <div className="media-health-bar">
            <span className=${`media-health-pill ${healthState.ok ? "ok" : "err"}`} title=${healthState.endpoint || ""}>
              <span className="media-health-dot" />
              <span>${healthState.label}</span>
            </span>
            <button type="button" className="btn-secondary btn-compact" onClick=${() => refreshHealth()} disabled=${healthState.checking}>
              Check API
            </button>
          </div>
        </header>

        <div className="tool-card">
          <form
            className="media-url-row"
            onSubmit=${(e) => {
              e.preventDefault();
              void handleInspect();
            }}
          >
            <div className="media-input-wrap">
              <input
                type="url"
                className="media-url-input"
                placeholder="Paste YouTube or Instagram link (or direct .mp4/.mp3 URL)..."
                value=${mediaUrl}
                onInput=${(e) => setMediaUrl(e.target.value)}
              />
              ${detectedPlatform &&
              html`
                <span className=${`platform-badge ${detectedPlatform}`}>
                  ${detectedPlatform === "youtube" ? "YouTube" : "Instagram"}
                </span>
              `}
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick=${async () => {
                try {
                  const clip = (await navigator.clipboard.readText()).trim();
                  if (clip) setMediaUrl(clip);
                } catch (_) {
                  setStatusMessage("Clipboard permission denied — press Ctrl+V in the box.");
                }
              }}
            >
              Paste
            </button>
            <button type="submit" className="btn-primary" disabled=${!mediaUrl.trim() || task.status === "running"}>
              Fetch Info
            </button>
          </form>

          <div className="media-tabs">
            ${["video", "audio", "images"].map(
              (tab) => html`
                <button
                  key=${tab}
                  type="button"
                  className=${`submodel-chip${activeTab === tab ? " active" : ""}`}
                  onClick=${() => {
                    setActiveTab(tab);
                    const nextList = inspectData?.formats?.[tab] || [];
                    const nextDefault = tab === "audio" ? "audio" : (nextList.find((f) => f.id === "720p")?.id || nextList[0]?.id || "");
                    setSelectedQuality(nextDefault);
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
                <div className="media-meta-top">
                  ${inspectData.platform &&
                  html`
                    <span className=${`platform-badge inline ${inspectData.platform}`}>
                      ${inspectData.platform === "youtube" ? "YouTube" : "Instagram"}
                    </span>
                  `}
                  ${inspectData.uploader && html`<span className="media-uploader">by ${inspectData.uploader}</span>`}
                </div>
                <h4>${inspectData.title}</h4>
                <p className="tool-page-subtitle" style=${{ margin: "4px 0 8px" }}>
                  Duration: ${inspectData.duration}${inspectData.formatsSummary ? ` · ${inspectData.formatsSummary}` : ""}
                </p>
                <div className="media-options-grid">
                  <div className="field" style=${{ minWidth: "210px" }}>
                    <label>Quality / Format</label>
                    <select value=${selectedQuality} onChange=${(e) => setSelectedQuality(e.target.value)}>
                      ${formatList.map((f) => html`<option key=${f.id} value=${f.id}>${f.label}</option>`)}
                    </select>
                  </div>
                  ${inspectData.isApiMedia &&
                  html`
                    <div className="field" style=${{ minWidth: "180px" }}>
                      <label>Delivery Mode</label>
                      <select value=${downloadMode} onChange=${(e) => setDownloadMode(e.target.value)}>
                        <option value="stream">Download to Browser (Stream)</option>
                        <option value="save">Save on API Server</option>
                      </select>
                    </div>
                  `}
                </div>
              </div>
            </div>
          `}

          ${needsBackendForUrl &&
          html`
            <div className="tool-alert">
              <span>Start the local video-downloader API server at http://127.0.0.1:3000 (or set your URL below).</span>
            </div>
          `}

          ${task.status === "running" &&
          html`
            <div className="tool-progress-wrap">
              <div className="progress-banner-row"><span>Processing media with downloader API...</span><span>${task.progress}%</span></div>
              <div className="progress-track"><div className="progress-fill" style=${{ width: `${task.progress}%` }} /></div>
            </div>
          `}

          ${task.status === "error" && html`<div className="tool-alert error">${task.error}</div>`}
          ${statusMessage && html`<div className="tool-alert success"><${Icons.Check} size=${16} /><span>${statusMessage}</span></div>`}

          <div className="tool-action-bar">
            <button
              type="button"
              className="btn-primary"
              disabled=${(!inspectData && !detectedPlatform) || task.status === "running" || needsBackendForUrl}
              onClick=${handleDownload}
            >
              <${Icons.Download} size=${15} />
              ${inspectData?.isLocalFile
                ? "Process & Download"
                : downloadMode === "save"
                ? "Save to Server"
                : activeTab === "audio"
                ? "Download MP3"
                : `Download Video (${selectedQuality || "720p"})`}
            </button>
            ${task.status === "running" && html`<button type="button" className="stop-pill-btn" onClick=${task.cancel}>Cancel</button>`}
          </div>

          <div className="field" style=${{ marginTop: "16px" }}>
            <label>Video Downloader API URL</label>
            <input
              type="url"
              placeholder="http://127.0.0.1:3000"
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
