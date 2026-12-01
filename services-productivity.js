(function (global) {
  "use strict";

  const HISTORY_KEYS = {
    conversions: "freechat_conversions_v1",
    downloads: "freechat_media_downloads_v1",
    mediaEndpoint: "freechat_media_api_v1",
    pdfEndpoint: "freechat_pdf_api_v1"
  };

  const DEFAULT_PDF_API_URL = "http://127.0.0.1:8010";

  const SUPPORTED_FORMATS = [
    "PDF", "DOCX", "DOC", "PPT", "PPTX", "XLSX", "CSV",
    "TXT", "RTF", "ODT", "ODS", "JPG", "PNG", "WEBP", "HEIC"
  ];

  const CONVERSION_TARGETS = {
    PDF: ["DOCX", "JPG", "PNG", "TXT"],
    DOCX: ["PDF", "TXT", "RTF", "ODT"],
    DOC: ["PDF", "DOCX", "TXT"],
    PPT: ["PDF", "PPTX"],
    PPTX: ["PDF", "JPG", "PNG"],
    XLSX: ["CSV", "PDF", "ODS"],
    CSV: ["XLSX", "TXT", "PDF"],
    TXT: ["PDF", "DOCX", "RTF"],
    RTF: ["PDF", "DOCX", "TXT"],
    ODT: ["PDF", "DOCX", "TXT"],
    ODS: ["XLSX", "CSV", "PDF"],
    JPG: ["PDF", "PNG", "WEBP"],
    PNG: ["PDF", "JPG", "WEBP"],
    WEBP: ["PNG", "JPG", "PDF"],
    HEIC: ["JPG", "PNG", "PDF"]
  };

  const MIME_MAP = {
    PDF: "application/pdf",
    DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    DOC: "application/msword",
    PPT: "application/vnd.ms-powerpoint",
    PPTX: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    CSV: "text/csv",
    TXT: "text/plain",
    RTF: "application/rtf",
    ODT: "application/vnd.oasis.opendocument.text",
    ODS: "application/vnd.oasis.opendocument.spreadsheet",
    JPG: "image/jpeg",
    PNG: "image/png",
    WEBP: "image/webp",
    HEIC: "image/heic"
  };

  const loadedScripts = new Map();

  function loadExternalScript(src) {
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const promise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        loadedScripts.delete(src);
        reject(new Error(`Failed to load library: ${src}`));
      };
      document.head.appendChild(script);
    });
    loadedScripts.set(src, promise);
    return promise;
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let val = bytes;
    let idx = 0;
    while (val >= 1024 && idx < units.length - 1) {
      val /= 1024;
      idx += 1;
    }
    return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
  }

  function detectFormat(filename) {
    const ext = (filename.split(".").pop() || "").toUpperCase();
    if (ext === "JPEG") return "JPG";
    return SUPPORTED_FORMATS.includes(ext) ? ext : "PDF";
  }

  function estimateOutputSize(inputBytes, fromFmt, toFmt) {
    const ratios = {
      "PNG->JPG": 0.45,
      "PNG->WEBP": 0.35,
      "JPG->PNG": 1.65,
      "JPG->WEBP": 0.72,
      "WEBP->PNG": 1.8,
      "WEBP->JPG": 0.9,
      "PDF->JPG": 1.2,
      "TXT->PDF": 2.4,
      "CSV->PDF": 2.2
    };
    const ratio = ratios[`${fromFmt}->${toFmt}`] || 0.92;
    return Math.max(1024, Math.round(inputBytes * ratio));
  }

  function readFileAsImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Unable to decode image in this browser."));
      };
      img.src = url;
    });
  }

  async function convertImageCanvas(file, targetFmt) {
    const img = await readFileAsImage(file);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 800;
    canvas.height = img.naturalHeight || 600;
    const ctx = canvas.getContext("2d");
    if (targetFmt === "JPG") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    const mime = MIME_MAP[targetFmt] || "image/png";
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Canvas conversion failed."))),
        mime,
        0.92
      );
    });
  }

  async function ensurePdfLib() {
    if (!global.PDFLib) {
      await loadExternalScript("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js");
    }
    return global.PDFLib;
  }

  async function ensurePdfJs() {
    if (!global.pdfjsLib) {
      await loadExternalScript("https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js");
      global.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    }
    return global.pdfjsLib;
  }

  async function ensureJsZip() {
    if (!global.JSZip) {
      await loadExternalScript("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js");
    }
    return global.JSZip;
  }

  async function ensureXlsx() {
    if (!global.XLSX) {
      await loadExternalScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js");
    }
    return global.XLSX;
  }

  async function loadPdfDocument(file) {
    const pdfjsLib = await ensurePdfJs();
    const data = new Uint8Array(await file.arrayBuffer());
    const opts = window.location.protocol === "file:" ? { data, disableWorker: true } : { data };
    return pdfjsLib.getDocument(opts).promise;
  }

  function looksGarbledText(text) {
    const trimmed = (text || "").trim();
    if (!trimmed || trimmed.length < 12) return true;
    const weird = (trimmed.match(/[\^~`|\\{}\[\]<>]/g) || []).length;
    const upsideDownHits = (trimmed.match(/\b(aql|pue|uaaq|sll|jequnr|sllelap)\b/gi) || []).length;
    return weird / trimmed.length > 0.06 || upsideDownHits >= 2;
  }

  async function extractPdfText(file, onProgress) {
    const pdf = await loadPdfDocument(file);
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const items = (content.items || [])
        .filter((it) => it.str && it.str.trim())
        .map((it) => ({
          str: it.str,
          x: it.transform ? it.transform[4] : 0,
          y: it.transform ? it.transform[5] : 0
        }))
        .sort((a, b) => {
          const rowDiff = Math.round(b.y / 5) - Math.round(a.y / 5);
          return rowDiff !== 0 ? rowDiff : a.x - b.x;
        });

      const lines = [];
      let currentY = null;
      let currentLine = [];
      for (const item of items) {
        if (currentY !== null && Math.abs(item.y - currentY) > 5) {
          lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
          currentLine = [];
        }
        currentLine.push(item.str);
        currentY = item.y;
      }
      if (currentLine.length) lines.push(currentLine.join(" ").replace(/\s+/g, " ").trim());
      pages.push(lines.filter(Boolean).join("\n"));
      onProgress?.(20 + Math.round((i / pdf.numPages) * 45));
    }
    return pages.join("\n\n");
  }

  async function renderPdfPagesAsCanvases(file, scale, maxPages, onProgress) {
    const pdf = await loadPdfDocument(file);
    const count = Math.min(pdf.numPages, maxPages || 6);
    const canvases = [];
    for (let i = 1; i <= count; i += 1) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: scale || 1.8 });
      const c = document.createElement("canvas");
      c.width = Math.round(viewport.width);
      c.height = Math.round(viewport.height);
      await page.render({ canvasContext: c.getContext("2d"), viewport }).promise;
      canvases.push(c);
      onProgress?.(20 + Math.round((i / count) * 40));
    }
    return canvases;
  }

  async function renderPdfToImageBlob(file, targetFmt, onProgress) {
    const canvases = await renderPdfPagesAsCanvases(file, 1.5, 8, onProgress);
    const maxWidth = canvases.reduce((m, c) => Math.max(m, c.width), 800);
    let totalHeight = 0;
    const included = [];
    for (const c of canvases) {
      if (totalHeight + c.height > 14000 && included.length > 0) break;
      included.push(c);
      totalHeight += c.height + 16;
    }

    const outCanvas = document.createElement("canvas");
    outCanvas.width = maxWidth;
    outCanvas.height = Math.max(200, totalHeight - 16);
    const ctx = outCanvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    let yOffset = 0;
    for (const c of included) {
      ctx.drawImage(c, 0, yOffset);
      yOffset += c.height + 16;
    }

    const mime = MIME_MAP[targetFmt] || "image/jpeg";
    return new Promise((resolve, reject) => {
      outCanvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Failed to render PDF page to image."))),
        mime,
        0.92
      );
    });
  }

  function escapeXml(str) {
    return String(str || "")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  async function buildDocxArchive({
    bodyXml,
    mediaFiles = [],
    pageMargins = { top: 720, right: 720, bottom: 720, left: 720 },
    pageWidthTwips = 11906,
    pageHeightTwips = 16838,
  }) {
    const JSZip = await ensureJsZip();
    const zip = new JSZip();

    const imageDefault = mediaFiles.length
      ? '<Default Extension="png" ContentType="image/png"/>'
      : "";

    zip.file(
      "[Content_Types].xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        imageDefault +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        "</Types>"
    );

    zip.folder("_rels").file(
      ".rels",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        "</Relationships>"
    );

    const wordFolder = zip.folder("word");
    if (mediaFiles.length) {
      const mediaFolder = wordFolder.folder("media");
      const relEntries = mediaFiles
        .map((m, idx) => {
          const rId = m.rId || `rImg${idx + 1}`;
          mediaFolder.file(m.name, m.data);
          return `<Relationship Id="${escapeXml(rId)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`;
        })
        .join("");
      wordFolder.folder("_rels").file(
        "document.xml.rels",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relEntries}</Relationships>`
      );
    }

    const pgW = Math.round(pageWidthTwips || 11906);
    const pgH = Math.round(pageHeightTwips || 16838);
    const orientAttr = pgW > pgH ? ' w:orient="landscape"' : "";
    const sectPr =
      `<w:sectPr>` +
      `<w:pgSz w:w="${pgW}" w:h="${pgH}"${orientAttr}/>` +
      `<w:pgMar w:top="${pageMargins.top}" w:right="${pageMargins.right}" w:bottom="${pageMargins.bottom}" w:left="${pageMargins.left}" w:header="360" w:footer="360" w:gutter="0"/>` +
      `</w:sectPr>`;

    wordFolder.file(
      "document.xml",
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
        'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
        'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        `<w:body>${bodyXml}${sectPr}</w:body></w:document>`
    );

    return zip.generateAsync({ type: "blob", mimeType: MIME_MAP.DOCX });
  }

  function buildWordParagraph(
    text,
    {
      align = "left",
      bold = false,
      italic = false,
      underline = false,
      color = "",
      fontFamily = "Calibri",
      sizeHalfPt = 21,
      spaceBefore = 0,
      spaceAfter = 60,
      indentLeft = 0,
      rightTabPos = 0,
      rightText = "",
    } = {}
  ) {
    const jc = align !== "left" ? `<w:jc w:val="${align}"/>` : "";
    const tabs = rightTabPos > 0 && rightText ? `<w:tabs><w:tab w:val="right" w:pos="${Math.round(rightTabPos)}"/></w:tabs>` : "";
    const ind = indentLeft > 0 ? `<w:ind w:left="${Math.round(indentLeft)}"/>` : "";
    const pPr = `<w:pPr>${jc}${tabs}<w:spacing w:before="${Math.round(spaceBefore)}" w:after="${Math.round(spaceAfter)}"/>${ind}</w:pPr>`;
    const fontName = escapeXml(fontFamily || "Calibri");
    const rPr =
      `<w:rPr><w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}"/>` +
      `${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}${underline ? '<w:u w:val="single"/>' : ""}` +
      `${color ? `<w:color w:val="${escapeXml(color)}"/>` : ""}` +
      `<w:sz w:val="${sizeHalfPt}"/><w:szCs w:val="${sizeHalfPt}"/></w:rPr>`;
    const runs = rightText
      ? `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r><w:r>${rPr}<w:tab/><w:t xml:space="preserve">${escapeXml(rightText)}</w:t></w:r>`
      : `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
    return `<w:p>${pPr}${runs}</w:p>`;
  }

  async function createDocxBlob(text) {
    const paragraphs = String(text || "").replace(/\r/g, "").split("\n");
    const bodyXml = paragraphs.map((line) => buildWordParagraph(line)).join("");
    return buildDocxArchive({ bodyXml });
  }

  function clusterCoords(values, gap = 6) {
    if (!values.length) return [];
    const sorted = [...values].sort((a, b) => a - b);
    const groups = [[sorted[0]]];
    for (let i = 1; i < sorted.length; i += 1) {
      const last = groups[groups.length - 1];
      if (sorted[i] - last[last.length - 1] <= gap) last.push(sorted[i]);
      else groups.push([sorted[i]]);
    }
    return groups.map((g) => Math.round(g.reduce((s, v) => s + v, 0) / g.length));
  }

  function buildDarkMask(canvas, lumThreshold = 175) {
    const { width, height } = canvas;
    const data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
    const mask = new Uint8Array(width * height);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      mask[p] = lum < lumThreshold ? 1 : 0;
    }
    return { mask, width, height };
  }

  function detectHorizontalLines({ mask, width, height }) {
    const raw = [];
    const minSpan = Math.round(width * 0.28);
    // Allow gaps up to 36px so center fold creases do not break table rows in half,
    // while requiring >= 56% solid dark density, unbroken horizontal runs, and thin vertical profile (rejects text lines).
    const maxGap = Math.max(24, Math.round(width * 0.032));
    const minSolidRun = Math.max(22, Math.round(width * 0.02));

    for (let y = 0; y < height; y += 1) {
      const rowOffset = y * width;
      let runStart = -1;
      let runEnd = -1;
      let runDark = 0;
      let gap = 0;
      let solidRun = 0;
      let runBestSolid = 0;
      let bestStart = 0;
      let bestEnd = 0;
      let bestDark = 0;
      let bestSolid = 0;
      for (let x = 0; x < width; x += 1) {
        const hit =
          mask[rowOffset + x] ||
          (y > 0 && mask[(y - 1) * width + x]) ||
          (y + 1 < height && mask[(y + 1) * width + x]);
        if (hit) {
          if (runStart === -1) {
            runStart = x;
            runDark = 0;
            solidRun = 0;
            runBestSolid = 0;
          }
          runEnd = x;
          runDark += 1;
          solidRun = gap <= 1 ? solidRun + 1 : 1;
          if (solidRun > runBestSolid) runBestSolid = solidRun;
          gap = 0;
        } else if (runStart !== -1) {
          gap += 1;
          if (gap > maxGap) {
            if (runEnd - runStart > bestEnd - bestStart) {
              bestStart = runStart;
              bestEnd = runEnd;
              bestDark = runDark;
              bestSolid = runBestSolid;
            }
            runStart = -1;
          }
        }
      }
      if (runStart !== -1 && runEnd - runStart > bestEnd - bestStart) {
        bestStart = runStart;
        bestEnd = runEnd;
        bestDark = runDark;
        bestSolid = runBestSolid;
      }
      const span = bestEnd - bestStart;
      if (span >= minSpan && bestDark / span >= 0.56 && bestSolid >= minSolidRun) {
        // Reject printed text rows: letters extend +/-5px vertically, whereas a thin horizontal border is clear above & below
        let samples = 0;
        let aboveHits = 0;
        let belowHits = 0;
        const yOff = Math.max(5, Math.round(width * 0.0028));
        const yUp = Math.max(0, y - yOff);
        const yDn = Math.min(height - 1, y + yOff);
        for (let x = bestStart; x <= bestEnd; x += 3) {
          if (mask[rowOffset + x] || (y > 0 && mask[(y - 1) * width + x]) || (y + 1 < height && mask[(y + 1) * width + x])) {
            samples += 1;
            if (mask[yUp * width + x] || mask[Math.max(0, y - (yOff - 1)) * width + x]) aboveHits += 1;
            if (mask[yDn * width + x] || mask[Math.min(height - 1, y + (yOff - 1)) * width + x]) belowHits += 1;
          }
        }
        if (samples > 0 && (aboveHits / samples > 0.36 || belowHits / samples > 0.36)) {
          continue;
        }
        raw.push({ y, xMin: bestStart, xMax: bestEnd });
      }
    }

    if (!raw.length) return [];
    const clustered = [];
    let group = [raw[0]];
    for (let i = 1; i < raw.length; i += 1) {
      if (raw[i].y - group[group.length - 1].y <= 8) {
        group.push(raw[i]);
      } else {
        clustered.push({
          y: Math.round(group.reduce((s, r) => s + r.y, 0) / group.length),
          xMin: Math.min(...group.map((r) => r.xMin)),
          xMax: Math.max(...group.map((r) => r.xMax))
        });
        group = [raw[i]];
      }
    }
    clustered.push({
      y: Math.round(group.reduce((s, r) => s + r.y, 0) / group.length),
      xMin: Math.min(...group.map((r) => r.xMin)),
      xMax: Math.max(...group.map((r) => r.xMax))
    });
    return clustered;
  }

  function hasDarkVerticalSegment({ mask, width }, x, yStart, yEnd, threshold = 0.5, tol = 5) {
    const len = Math.max(1, yEnd - yStart);
    let hits = 0;
    for (let y = yStart; y < yEnd; y += 1) {
      const row = y * width;
      const xMin = Math.max(0, x - tol);
      const xMax = Math.min(width - 1, x + tol);
      let found = false;
      for (let xx = xMin; xx <= xMax; xx += 1) {
        if (mask[row + xx]) {
          found = true;
          break;
        }
      }
      if (found) hits += 1;
    }
    return hits / len >= threshold;
  }

  function hasCellVerticalBorder(grid, x, y0, y1) {
    const sy = Math.round(y0) + 2;
    const ey = Math.round(y1) - 2;
    const len = ey - sy;
    if (len < 6) return false;
    const { mask, width } = grid;
    const rx = refineVerticalEdgeX(grid, x, y0, y1, 8);
    const xMin = Math.max(0, Math.round(rx) - 3);
    const xMax = Math.min(width - 1, Math.round(rx) + 3);
    let hits = 0;
    let topHits = 0;
    let botHits = 0;
    const q = Math.max(3, Math.floor(len * 0.28));
    for (let y = sy; y < ey; y += 1) {
      const row = y * width;
      let found = false;
      for (let xx = xMin; xx <= xMax; xx += 1) {
        if (mask[row + xx]) {
          found = true;
          break;
        }
      }
      if (found) {
        hits += 1;
        if (y - sy < q) topHits += 1;
        if (ey - 1 - y < q) botHits += 1;
      }
    }
    return hits / len >= 0.68 && topHits >= 2 && botHits >= 2;
  }

  function refineVerticalEdgeX({ mask, width }, approxX, y0, y1, radius = 8) {
    const sy = Math.round(y0) + 2;
    const ey = Math.round(y1) - 2;
    const len = ey - sy;
    if (len < 6) return approxX;
    let bestX = approxX;
    let bestHits = 0;
    const minX = Math.max(0, Math.round(approxX) - radius);
    const maxX = Math.min(width - 1, Math.round(approxX) + radius);
    for (let x = minX; x <= maxX; x += 1) {
      let hits = 0;
      for (let y = sy; y < ey; y += 1) {
        const row = y * width;
        if (mask[row + x] || (x > 0 && mask[row + x - 1]) || (x + 1 < width && mask[row + x + 1])) {
          hits += 1;
        }
      }
      if (hits > bestHits) {
        bestHits = hits;
        bestX = x;
      }
    }
    return bestHits / len >= 0.55 ? bestX : approxX;
  }

  function deskewCanvas(canvas) {
    const scale = Math.min(1, 760 / Math.max(1, canvas.width));
    const sw = Math.max(80, Math.round(canvas.width * scale));
    const sh = Math.max(80, Math.round(canvas.height * scale));
    const small = document.createElement("canvas");
    small.width = sw;
    small.height = sh;
    const sctx = small.getContext("2d");
    sctx.fillStyle = "#ffffff";
    sctx.fillRect(0, 0, sw, sh);
    sctx.drawImage(canvas, 0, 0, sw, sh);
    const data = sctx.getImageData(0, 0, sw, sh).data;

    const pts = [];
    for (let y = 10; y < sh - 10; y += 2) {
      const row = y * sw;
      for (let x = 10; x < sw - 10; x += 2) {
        const idx = (row + x) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        if (lum < 195) pts.push([x - sw / 2, y - sh / 2]);
      }
    }
    if (pts.length < 200) return canvas;

    function scoreAngle(deg) {
      const rad = (deg * Math.PI) / 180;
      const s = Math.sin(rad);
      const c = Math.cos(rad);
      const bins = new Int32Array(sh);
      const halfH = sh / 2;
      for (let i = 0; i < pts.length; i += 1) {
        const py = Math.round(pts[i][0] * s + pts[i][1] * c + halfH);
        if (py >= 0 && py < sh) bins[py] += 1;
      }
      let energy = 0;
      for (let y = 0; y < sh; y += 1) energy += bins[y] * bins[y];
      return energy;
    }

    let bestAngle = 0;
    let bestScore = -1;
    for (let a = -3.0; a <= 3.001; a += 0.25) {
      const sc = scoreAngle(a);
      if (sc > bestScore) {
        bestScore = sc;
        bestAngle = a;
      }
    }
    const base = bestAngle;
    for (let a = base - 0.25; a <= base + 0.251; a += 0.05) {
      const sc = scoreAngle(a);
      if (sc > bestScore) {
        bestScore = sc;
        bestAngle = a;
      }
    }

    if (Math.abs(bestAngle) < 0.25) return canvas;

    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    octx.translate(out.width / 2, out.height / 2);
    octx.rotate((bestAngle * Math.PI) / 180);
    octx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    return out;
  }

  function detectTablesFromCanvas(canvas) {
    // Use softer luminance (< 202) so thin gray scanned table lines are captured cleanly
    const grid = buildDarkMask(canvas, 202);
    const hLines = detectHorizontalLines(grid);
    if (hLines.length < 2) return [];

    // Group consecutive horizontal lines into table bands when vertically connected
    const bands = [];
    let cur = [hLines[0]];
    for (let i = 1; i < hLines.length; i += 1) {
      const prev = cur[cur.length - 1];
      const next = hLines[i];
      const leftEdge = Math.max(prev.xMin, next.xMin) + 2;
      const rightEdge = Math.min(prev.xMax, next.xMax) - 2;
      const midX = Math.round((leftEdge + rightEdge) / 2);
      const xOverlap = rightEdge - leftEdge;
      const sameLeftOrSubrow = Math.abs(prev.xMin - next.xMin) <= grid.width * 0.16;
      const sameRight = Math.abs(prev.xMax - next.xMax) <= grid.width * 0.14;
      const hasVerticalLink =
        hasDarkVerticalSegment(grid, leftEdge, prev.y, next.y, 0.38, 12) ||
        hasDarkVerticalSegment(grid, rightEdge, prev.y, next.y, 0.38, 12) ||
        hasDarkVerticalSegment(grid, midX, prev.y, next.y, 0.38, 20);
      if (next.y - prev.y <= 14 || (xOverlap > grid.width * 0.25 && sameLeftOrSubrow && sameRight && hasVerticalLink)) {
        cur.push(next);
      } else {
        // If a stray horizontal fragment lies between two aligned table borders connected by vertical edges, skip it
        const peek = hLines[i + 1];
        const peekLeftOk = peek && Math.abs(prev.xMin - peek.xMin) <= grid.width * 0.16;
        const peekRightOk = peek && Math.abs(prev.xMax - peek.xMax) <= grid.width * 0.14;
        const peekLinked =
          peek &&
          peekLeftOk &&
          peekRightOk &&
          hasDarkVerticalSegment(grid, prev.xMin + 2, prev.y, peek.y, 0.45, 12) &&
          hasDarkVerticalSegment(grid, prev.xMax - 2, prev.y, peek.y, 0.45, 12);
        if (peekLinked) continue;
        if (cur.length >= 2) bands.push(cur);
        cur = [next];
      }
    }
    if (cur.length >= 2) bands.push(cur);

    const tables = [];
    for (const band of bands) {
      let yTop = band[0].y;
      let yBottom = band[band.length - 1].y;
      if (yBottom - yTop < 40) continue;
      const xLeft = Math.min(...band.map((l) => l.xMin));
      const xRight = Math.max(...band.map((l) => l.xMax));

      let rowYs = clusterCoords(band.map((l) => l.y), 10);

      // Trim any leading/trailing horizontal lines that do not actually belong inside outer left+right borders
      while (
        rowYs.length >= 2 &&
        (!hasDarkVerticalSegment(grid, xLeft, rowYs[0] + 3, rowYs[1] - 3, 0.45, 10) ||
          !hasDarkVerticalSegment(grid, xRight, rowYs[0] + 3, rowYs[1] - 3, 0.45, 10))
      ) {
        rowYs.shift();
      }
      while (
        rowYs.length >= 2 &&
        (!hasDarkVerticalSegment(grid, xLeft, rowYs[rowYs.length - 2] + 3, rowYs[rowYs.length - 1] - 3, 0.45, 10) ||
          !hasDarkVerticalSegment(grid, xRight, rowYs[rowYs.length - 2] + 3, rowYs[rowYs.length - 1] - 3, 0.45, 10))
      ) {
        rowYs.pop();
      }
      if (rowYs.length < 2) continue;

      // Drop accidental thin blank slit rows (< 16px tall with zero ink inside)
      const cleanedRows = [rowYs[0]];
      for (let i = 1; i < rowYs.length; i += 1) {
        const prevY = cleanedRows[cleanedRows.length - 1];
        const nextY = rowYs[i];
        if (nextY - prevY < 16 && !hasInkInBox(grid, xLeft + 10, prevY + 2, xRight - 10, nextY - 2, 12)) {
          if (i === rowYs.length - 1) cleanedRows[cleanedRows.length - 1] = nextY;
          continue;
        }
        cleanedRows.push(nextY);
      }
      rowYs = cleanedRows;
      if (rowYs.length < 2) continue;

      yTop = rowYs[0];
      yBottom = rowYs[rowYs.length - 1];
      if (yBottom - yTop < 40) continue;

      // Require real outer left & outer right vertical borders (tol=12 handles slight scan variance)
      const hasOuterLeft = hasDarkVerticalSegment(grid, xLeft, yTop, yBottom, 0.52, 12);
      const hasOuterRight = hasDarkVerticalSegment(grid, xRight, yTop, yBottom, 0.52, 12);
      if (!hasOuterLeft || !hasOuterRight) continue;

      const rawVerts = [];
      for (let x = Math.max(0, xLeft - 4); x <= Math.min(grid.width - 1, xRight + 4); x += 1) {
        if (hasDarkVerticalSegment(grid, x, yTop, yBottom, 0.55, 7)) {
          rawVerts.push(x);
        }
      }
      const vCols = clusterCoords(rawVerts, 14);
      if (vCols.length < 2) continue;

      const colXs = [xLeft];
      for (const vx of vCols) {
        if (vx - colXs[colXs.length - 1] >= 24 && xRight - vx >= 24) {
          colXs.push(vx);
        }
      }
      colXs.push(xRight);

      if (rowYs.length >= 2 && colXs.length >= 2) {
        tables.push({ yTop, yBottom, xLeft, xRight, rowYs, colXs, grid });
      }
    }
    return tables;
  }

  function hasDarkHorizontalSegment({ mask, width, height }, y, xStart, xEnd, threshold = 0.45) {
    const len = Math.max(1, xEnd - xStart);
    let hits = 0;
    for (let x = xStart; x < xEnd; x += 1) {
      let found = false;
      for (let dy = -2; dy <= 2; dy += 1) {
        const yy = Math.max(0, Math.min(height - 1, y + dy));
        if (mask[yy * width + x]) {
          found = true;
          break;
        }
      }
      if (found) hits += 1;
    }
    return hits / len >= threshold;
  }

  function hasInkInBox({ mask, width, height }, x0, y0, x1, y1, minPixels = 10) {
    const sx = Math.max(0, Math.floor(x0));
    const sy = Math.max(0, Math.floor(y0));
    const ex = Math.min(width - 1, Math.ceil(x1));
    const ey = Math.min(height - 1, Math.ceil(y1));
    let count = 0;
    for (let y = sy; y <= ey; y += 1) {
      const row = y * width;
      for (let x = sx; x <= ex; x += 1) {
        if (mask[row + x]) {
          count += 1;
          if (count >= minPixels) return true;
        }
      }
    }
    return false;
  }

  function cropPaddedCanvas(srcCanvas, x0, y0, x1, y1, scale = 1.6, pad = 16) {
    const sw = Math.max(4, Math.round(x1 - x0));
    const sh = Math.max(4, Math.round(y1 - y0));
    const out = document.createElement("canvas");
    out.width = Math.round(sw * scale) + pad * 2;
    out.height = Math.round(sh * scale) + pad * 2;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(srcCanvas, x0, y0, sw, sh, pad, pad, Math.round(sw * scale), Math.round(sh * scale));

    // Contrast-stretch faint scan ink while keeping paper background white and antialiased edges smooth
    const imgData = ctx.getImageData(0, 0, out.width, out.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum >= 210) {
        d[i] = d[i + 1] = d[i + 2] = 255;
      } else {
        const stretched = lum <= 80 ? 0 : Math.min(255, Math.round(((lum - 80) * 255) / 130));
        d[i] = d[i + 1] = d[i + 2] = stretched;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return out;
  }

  function extractAndMaskCheckboxes(cropCanvas, minBoxPx, maxBoxPx) {
    const w = cropCanvas.width;
    const h = cropCanvas.height;
    if (w < minBoxPx || h < minBoxPx) return [];
    const ctx = cropCanvas.getContext("2d");
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const total = w * h;
    const rawDark = new Uint8Array(total);
    for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum < 195) rawDark[p] = 1;
    }

    // Bridge 1-2px photocopy dropout gaps horizontally & vertically so broken square checkboxes connect cleanly
    const dark = new Uint8Array(rawDark);
    for (let y = 2; y < h - 2; y += 1) {
      const row = y * w;
      for (let x = 2; x < w - 2; x += 1) {
        const p = row + x;
        if (!rawDark[p]) {
          if ((rawDark[p - 1] && rawDark[p + 1]) || (rawDark[p - 2] && rawDark[p + 2]) || (rawDark[p - w] && rawDark[p + w]) || (rawDark[p - 2 * w] && rawDark[p + 2 * w])) {
            dark[p] = 1;
          }
        }
      }
    }

    const visited = new Uint8Array(total);
    const queue = new Int32Array(Math.min(total, 65536));
    const boxes = [];

    for (let start = 0; start < total; start += 1) {
      if (!dark[start] || visited[start]) continue;
      let qHead = 0;
      let qTail = 0;
      queue[qTail++] = start;
      visited[start] = 1;
      let bx0 = w;
      let by0 = h;
      let bx1 = 0;
      let by1 = 0;
      let overflow = false;

      while (qHead < qTail) {
        const cur = queue[qHead++];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        if (cx < bx0) bx0 = cx;
        if (cx > bx1) bx1 = cx;
        if (cy < by0) by0 = cy;
        if (cy > by1) by1 = cy;

        for (let dy = -1; dy <= 1; dy += 1) {
          const ny = cy + dy;
          if (ny < 0 || ny >= h) continue;
          const rowOff = ny * w;
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= w) continue;
            const np = rowOff + nx;
            if (dark[np] && !visited[np]) {
              visited[np] = 1;
              if (qTail < queue.length) {
                queue[qTail++] = np;
              } else {
                overflow = true;
              }
            }
          }
        }
      }

      if (overflow) continue;
      const bw = bx1 - bx0 + 1;
      const bh = by1 - by0 + 1;
      if (bw < minBoxPx || bw > maxBoxPx || bh < minBoxPx || bh > maxBoxPx) continue;
      if (Math.abs(bw - bh) > Math.max(8, Math.max(bw, bh) * 0.28)) continue;

      const t = Math.max(3, Math.round(Math.min(bw, bh) * 0.18));
      let topHits = 0;
      let botHits = 0;
      for (let x = bx0; x <= bx1; x += 1) {
        let th = false;
        let bhHit = false;
        for (let dy = 0; dy <= t; dy += 1) {
          if (by0 + dy <= by1 && dark[(by0 + dy) * w + x]) th = true;
          if (by1 - dy >= by0 && dark[(by1 - dy) * w + x]) bhHit = true;
        }
        if (th) topHits += 1;
        if (bhHit) botHits += 1;
      }
      if (topHits / bw < 0.64 || botHits / bw < 0.64) continue;

      let leftHits = 0;
      let rightHits = 0;
      for (let y = by0; y <= by1; y += 1) {
        let lh = false;
        let rh = false;
        const rowOff = y * w;
        for (let dx = 0; dx <= t; dx += 1) {
          if (bx0 + dx <= bx1 && dark[rowOff + bx0 + dx]) lh = true;
          if (bx1 - dx >= bx0 && dark[rowOff + bx1 - dx]) rh = true;
        }
        if (lh) leftHits += 1;
        if (rh) rightHits += 1;
      }
      if (leftHits / bh < 0.64 || rightHits / bh < 0.64) continue;

      // Require tight square outer corners (2-3px) so curved O/D/G/0 letters never match
      const cWin = Math.max(2, Math.round(Math.min(bw, bh) * 0.1));
      const cornerHasInk = (cx0, cy0, cx1, cy1) => {
        for (let y = Math.max(by0, cy0); y <= Math.min(by1, cy1); y += 1) {
          const rowOff = y * w;
          for (let x = Math.max(bx0, cx0); x <= Math.min(bx1, cx1); x += 1) {
            if (dark[rowOff + x]) return true;
          }
        }
        return false;
      };
      const cornersOk =
        (cornerHasInk(bx0, by0, bx0 + cWin, by0 + cWin) ? 1 : 0) +
        (cornerHasInk(bx1 - cWin, by0, bx1, by0 + cWin) ? 1 : 0) +
        (cornerHasInk(bx0, by1 - cWin, bx0 + cWin, by1) ? 1 : 0) +
        (cornerHasInk(bx1 - cWin, by1 - cWin, bx1, by1) ? 1 : 0);
      if (cornersOk < 3) continue;

      // Reject glyphs embedded inside words: checkboxes must have white-space gaps horizontally on left and right
      const isoGap = Math.max(5, Math.round(Math.min(bw, bh) * 0.22));
      let adjInk = 0;
      for (let y = by0 + 2; y <= by1 - 2; y += 1) {
        const rowOff = y * w;
        for (let x = Math.max(0, bx0 - isoGap); x <= Math.max(-1, bx0 - 2); x += 1) {
          if (dark[rowOff + x]) adjInk += 1;
        }
        for (let x = Math.min(w, bx1 + 2); x <= Math.min(w - 1, bx1 + isoGap); x += 1) {
          if (dark[rowOff + x]) adjInk += 1;
        }
      }
      if (adjInk > 3) continue;

      const ix0 = bx0 + t + 1;
      const ix1 = bx1 - t - 1;
      const iy0 = by0 + t + 1;
      const iy1 = by1 - t - 1;
      let innerDark = 0;
      let innerTotal = 0;
      if (ix1 > ix0 && iy1 > iy0) {
        for (let y = iy0; y <= iy1; y += 1) {
          const rowOff = y * w;
          for (let x = ix0; x <= ix1; x += 1) {
            innerTotal += 1;
            if (dark[rowOff + x]) innerDark += 1;
          }
        }
      }
      const innerRatio = innerTotal > 0 ? innerDark / innerTotal : 0;
      if (innerRatio > 0.48) continue;

      boxes.push({
        x0: bx0,
        y0: by0,
        x1: bx1,
        y1: by1,
        cx: (bx0 + bx1) / 2,
        cy: (by0 + by1) / 2,
        char: innerRatio >= 0.16 ? "☑" : "☐",
        used: false,
      });
    }

    if (boxes.length) {
      ctx.fillStyle = "#ffffff";
      for (const b of boxes) {
        ctx.fillRect(Math.max(0, b.x0 - 2), Math.max(0, b.y0 - 2), Math.min(w, b.x1 - b.x0 + 5), Math.min(h, b.y1 - b.y0 + 5));
      }
    }
    return boxes;
  }

  function mergeLineWordsWithCheckboxes(words, lineBbox, boxes) {
    if (!boxes || !boxes.length) return words || [];
    const ly0 = (lineBbox?.y0 || 0) - 14;
    const ly1 = (lineBbox?.y1 || 0) + 14;
    const matched = [];
    for (const b of boxes) {
      if (!b.used && b.cy >= ly0 && b.cy <= ly1) {
        b.used = true;
        matched.push({
          text: b.char,
          bbox: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 },
        });
      }
    }
    if (!matched.length) return words || [];
    return [...(words || []), ...matched].sort((a, b) => (a.bbox?.x0 || 0) - (b.bbox?.x0 || 0));
  }

  function normalizeOcrText(text) {
    return String(text || "")
      .replace(/\r/g, "")
      .replace(/\[\s*[\|_\/\\]?\s*\]|\[\|/g, "☐")
      .replace(/\[\s*[✓✔√v]\s*\]/gi, "☑")
      .replace(/^(?:[:;\[\]|lIoOc(\)]{1,3}|TC|L)\s+(?=(?:Have not|Have be|The KYC|As the DSC))/gm, "☐ ")
      .replace(/^[\|¦\[\]]+\s*/gm, "")
      .replace(/\s*[\|¦]+$/gm, "")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }

  function sampleCellShading(canvas, x0, y0, x1, y1) {
    const sx = Math.max(0, Math.round(x0 + 8));
    const sy = Math.max(0, Math.round(y0 + 6));
    const sw = Math.max(1, Math.round(x1 - x0 - 16));
    const sh = Math.max(1, Math.round(y1 - y0 - 12));
    if (sw < 6 || sh < 6) return "";
    const data = canvas.getContext("2d").getImageData(sx, sy, sw, sh).data;
    const buckets = new Map();
    let total = 0;
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 140 && lum < 242) {
        const key = `${Math.round(r / 12) * 12},${Math.round(g / 12) * 12},${Math.round(b / 12) * 12}`;
        buckets.set(key, (buckets.get(key) || 0) + 1);
      }
      total += 1;
    }
    let bestKey = "";
    let bestCount = 0;
    for (const [k, cnt] of buckets.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestKey = k;
      }
    }
    if (bestCount / Math.max(1, total) < 0.45) return "";
    return bestKey
      .split(",")
      .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }

  function hasUnderlineBelowLine({ mask, width, height }, x0, x1, y1) {
    const span = Math.round(x1 - x0);
    if (span < 18) return false;
    const sx = Math.max(0, Math.round(x0));
    const ex = Math.min(width - 1, Math.round(x1));
    for (let dy = 1; dy <= 7; dy += 1) {
      const y = Math.min(height - 1, Math.round(y1 + dy));
      let hits = 0;
      for (let x = sx; x <= ex; x += 1) {
        if (mask[y * width + x]) hits += 1;
      }
      if (hits / span >= 0.72) return true;
    }
    return false;
  }

  function mapPdfFontFamily(fontFamily) {
    if (!fontFamily) return "Calibri";
    if (/times|serif/i.test(fontFamily)) return "Times New Roman";
    if (/courier|mono/i.test(fontFamily)) return "Courier New";
    if (/arial|helvetica|sans/i.test(fontFamily)) return "Arial";
    return "Calibri";
  }

  function buildWordTableXmlFromStrings(table, cellLinesGrid, { canvas, canvasWidth, usableWidthTwips, pageHeightTwips, canvasHeight }) {
    const pxWidth = Math.max(1, table.xRight - table.xLeft);
    const totalTwips = Math.min(
      usableWidthTwips,
      Math.max(4000, Math.round((pxWidth / Math.max(1, canvasWidth)) * (usableWidthTwips + 1080)))
    );
    const colWidths = [];
    let acc = 0;
    for (let c = 0; c < table.colXs.length - 1; c += 1) {
      const isLast = c === table.colXs.length - 2;
      const w = isLast
        ? Math.max(360, totalTwips - acc)
        : Math.max(360, Math.round(((table.colXs[c + 1] - table.colXs[c]) / pxWidth) * totalTwips));
      colWidths.push(w);
      acc += w;
    }

    const rowCount = table.rowYs.length - 1;
    const colCount = colWidths.length;
    const vMergeMatrix = Array.from({ length: rowCount }, () => Array(colCount).fill("none"));

    for (let r = 0; r < rowCount; r += 1) {
      for (let c = 0; c < colCount; c += 1) {
        if (r > 0 && !hasDarkHorizontalSegment(table.grid, table.rowYs[r], table.colXs[c] + 5, table.colXs[c + 1] - 5, 0.35)) {
          if (vMergeMatrix[r - 1][c] === "none") vMergeMatrix[r - 1][c] = "restart";
          vMergeMatrix[r][c] = "continue";
        }
      }
    }

    const tblGrid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
    const tblBorders =
      '<w:tblBorders>' +
      '<w:top w:val="single" w:sz="6" w:space="0" w:color="333333"/>' +
      '<w:left w:val="single" w:sz="6" w:space="0" w:color="333333"/>' +
      '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="333333"/>' +
      '<w:right w:val="single" w:sz="6" w:space="0" w:color="333333"/>' +
      '<w:insideH w:val="single" w:sz="6" w:space="0" w:color="333333"/>' +
      '<w:insideV w:val="single" w:sz="6" w:space="0" w:color="333333"/>' +
      "</w:tblBorders>";

    const rowsXml = [];
    for (let r = 0; r < rowCount; r += 1) {
      const y0 = table.rowYs[r];
      const y1 = table.rowYs[r + 1];
      const rowHeightTwips = Math.max(200, Math.round(((y1 - y0) / Math.max(1, canvasHeight)) * pageHeightTwips * 0.78));
      let c = 0;
      const cellsXml = [];
      while (c < colCount) {
        let span = 1;
        while (
          c + span < colCount &&
          !hasCellVerticalBorder(table.grid, table.colXs[c + span], y0, y1)
        ) {
          span += 1;
        }
        const spanW = colWidths.slice(c, c + span).reduce((s, w) => s + w, 0);
        const gridSpanXml = span > 1 ? `<w:gridSpan w:val="${span}"/>` : "";
        const mergeState = vMergeMatrix[r][c];
        const vMergeXml =
          mergeState === "restart"
            ? '<w:vMerge w:val="restart"/>'
            : mergeState === "continue"
            ? "<w:vMerge/>"
            : "";

        const shdHex = canvas ? sampleCellShading(canvas, table.colXs[c], y0, table.colXs[c + span], y1) : "";
        const shdXml = shdHex ? `<w:shd w:val="clear" w:color="auto" w:fill="${shdHex}"/>` : "";

        let pXml = '<w:p><w:pPr><w:spacing w:before="0" w:after="6"/></w:pPr></w:p>';
        let vAlignCenter = false;
        if (mergeState !== "continue") {
          const collected = [];
          for (let sc = c; sc < c + span; sc += 1) {
            collected.push(...(cellLinesGrid[r]?.[sc] || []));
          }
          if (mergeState === "restart") {
            vAlignCenter = true;
            let rr = r + 1;
            while (rr < rowCount && vMergeMatrix[rr][c] === "continue") {
              for (let sc = c; sc < c + span; sc += 1) {
                collected.push(...(cellLinesGrid[rr]?.[sc] || []));
              }
              rr += 1;
            }
          }
          const cleanLines = collected.filter(Boolean);
          if (cleanLines.length) {
            pXml = cleanLines
              .map((entry, lIdx) => {
                const txt = typeof entry === "string" ? entry : entry.text;
                const isCenter =
                  (typeof entry === "object" && entry.align === "center") ||
                  /^(Yes\s*\/\s*No)$/i.test(txt.trim());
                if (isCenter) vAlignCenter = true;
                const isBold =
                  (typeof entry === "object" && entry.bold) ||
                  isCenter ||
                  /\b(Previous employment details|KYC Details)\b/i.test(txt);
                return buildWordParagraph(txt, {
                  align: isCenter ? "center" : (entry?.align || "left"),
                  bold: isBold,
                  italic: Boolean(typeof entry === "object" && entry.italic),
                  underline: Boolean(typeof entry === "object" && entry.underline),
                  fontFamily: entry?.fontFamily || "Calibri",
                  sizeHalfPt: entry?.sizeHalfPt || 16,
                  spaceAfter: lIdx < cleanLines.length - 1 ? 8 : 4
                });
              })
              .join("");
          }
        }

        const vAlignXml = vAlignCenter ? '<w:vAlign w:val="center"/>' : "";
        cellsXml.push(
          `<w:tc><w:tcPr><w:tcW w:w="${spanW}" w:type="dxa"/>${gridSpanXml}${vMergeXml}${shdXml}${vAlignXml}` +
            '<w:tcMar><w:top w:w="14" w:type="dxa"/><w:left w:w="72" w:type="dxa"/><w:bottom w:w="14" w:type="dxa"/><w:right w:w="72" w:type="dxa"/></w:tcMar>' +
            `</w:tcPr>${pXml}</w:tc>`
        );
        c += span;
      }
      rowsXml.push(`<w:tr><w:trPr><w:trHeight w:val="${rowHeightTwips}" w:hRule="atLeast"/></w:trPr>${cellsXml.join("")}</w:tr>`);
    }

    return (
      `<w:tbl>` +
      `<w:tblPr><w:tblW w:w="${totalTwips}" w:type="dxa"/><w:jc w:val="center"/>${tblBorders}<w:tblLayout w:type="fixed"/></w:tblPr>` +
      `<w:tblGrid>${tblGrid}</w:tblGrid>` +
      `${rowsXml.join("")}` +
      `</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="24"/></w:pPr></w:p>`
    );
  }

  function canvasRegionToPngBytes(sourceCanvas, x, y, w, h) {
    return new Promise((resolve) => {
      const sx = Math.max(0, Math.floor(x));
      const sy = Math.max(0, Math.floor(y));
      const sw = Math.max(1, Math.min(sourceCanvas.width - sx, Math.round(w)));
      const sh = Math.max(1, Math.min(sourceCanvas.height - sy, Math.round(h)));
      const c = document.createElement("canvas");
      c.width = sw;
      c.height = sh;
      c.getContext("2d").drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      c.toBlob(async (blob) => {
        if (!blob) return resolve(null);
        try {
          const buf = await blob.arrayBuffer();
          resolve(new Uint8Array(buf));
        } catch {
          resolve(null);
        }
      }, "image/png");
    });
  }

  function buildInlineImageParagraphXml(rId, docPrId, widthEmu, heightEmu, align = "left", indentLeft = 0) {
    const jc = align !== "left" ? `<w:jc w:val="${align}"/>` : "";
    const ind = indentLeft > 0 ? `<w:ind w:left="${Math.round(indentLeft)}"/>` : "";
    const w = Math.max(91440, Math.round(widthEmu));
    const h = Math.max(91440, Math.round(heightEmu));
    return (
      `<w:p><w:pPr>${jc}<w:spacing w:before="0" w:after="40"/>${ind}</w:pPr><w:r><w:drawing>` +
      `<wp:inline distT="0" distB="0" distL="0" distR="0">` +
      `<wp:extent cx="${w}" cy="${h}"/>` +
      `<wp:docPr id="${docPrId}" name="Picture ${docPrId}"/>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
      `<pic:pic><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="image${docPrId}.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${escapeXml(rId)}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
    );
  }

  async function extractEmbeddedImageRegions(pdfPage, viewport, canvas) {
    const pdfjsLib = global.pdfjsLib;
    const OPS = pdfjsLib?.OPS;
    if (!OPS || !pdfjsLib?.Util || typeof pdfPage.getOperatorList !== "function") return [];

    try {
      const opList = await pdfPage.getOperatorList();
      if (!opList || !opList.fnArray) return [];

      let ctm = [1, 0, 0, 1, 0, 0];
      const stack = [];
      const regions = [];
      const pageArea = Math.max(1, canvas.width * canvas.height);

      for (let i = 0; i < opList.fnArray.length; i += 1) {
        const fn = opList.fnArray[i];
        const args = opList.argsArray[i];
        if (fn === OPS.save) {
          stack.push([...ctm]);
        } else if (fn === OPS.restore) {
          ctm = stack.length ? stack.pop() : [1, 0, 0, 1, 0, 0];
        } else if (fn === OPS.transform && Array.isArray(args)) {
          ctm = pdfjsLib.Util.transform(ctm, args);
        } else if (
          fn === OPS.paintImageXObject ||
          fn === OPS.paintInlineImageXObject ||
          fn === OPS.paintImageMaskXObject
        ) {
          const m = pdfjsLib.Util.transform(viewport.transform, ctm);
          const pts = [
            [m[4], m[5]],
            [m[0] + m[4], m[1] + m[5]],
            [m[2] + m[4], m[3] + m[5]],
            [m[0] + m[2] + m[4], m[1] + m[3] + m[5]],
          ];
          const xs = pts.map((p) => p[0]);
          const ys = pts.map((p) => p[1]);
          const x0 = Math.max(0, Math.min(...xs));
          const x1 = Math.min(canvas.width, Math.max(...xs));
          const y0 = Math.max(0, Math.min(...ys));
          const y1 = Math.min(canvas.height, Math.max(...ys));
          const w = x1 - x0;
          const h = y1 - y0;
          // Never embed full-page scans or huge background layers; keep only logos/charts/illustrations.
          if (w < 24 || h < 24) continue;
          if ((w >= canvas.width * 0.78 && h >= canvas.height * 0.78) || w * h >= pageArea * 0.58) continue;
          const dup = regions.some((r) => Math.abs(r.x0 - x0) < 12 && Math.abs(r.y0 - y0) < 12 && Math.abs(r.w - w) < 12);
          if (!dup) regions.push({ x0, y0, x1, y1, w, h });
        }
      }
      return regions;
    } catch {
      return [];
    }
  }

  async function extractDigitalWords(pdfPage, canvas) {
    const baseViewport = pdfPage.getViewport({ scale: 1 });
    const renderScale = canvas.width / Math.max(1, baseViewport.width);
    const viewport = pdfPage.getViewport({ scale: renderScale });
    const content = await pdfPage.getTextContent().catch(() => null);
    const pdfjsLib = global.pdfjsLib;
    if (!content || !content.items || !content.items.length || !pdfjsLib?.Util) return null;

    const rawText = content.items.map((it) => it.str || "").join(" ");
    if (looksGarbledText(rawText)) return null;

    const styles = content.styles || {};
    const words = [];
    for (const item of content.items) {
      const str = (item.str || "").trim();
      if (!str) continue;
      const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
      const pxFontSize = Math.hypot(tx[2], tx[3]) || 12;
      const ptFontSize = Math.max(6, Math.min(48, pxFontSize / Math.max(0.5, renderScale)));
      const x0 = tx[4];
      const y1 = tx[5];
      const y0 = y1 - pxFontSize;
      const w = Math.max(8, (item.width || str.length * 5) * viewport.scale);
      const styleInfo = styles[item.fontName] || {};
      const fontDesc = `${item.fontName || ""} ${styleInfo.fontFamily || ""}`;
      words.push({
        text: str,
        x0,
        y0,
        x1: x0 + w,
        y1,
        height: pxFontSize,
        ptSize: ptFontSize,
        fontFamily: mapPdfFontFamily(fontDesc),
        bold: /bold|black|heavy|demi|semibold/i.test(fontDesc),
        italic: /italic|oblique/i.test(fontDesc),
      });
    }
    return words;
  }

  async function orientCanvasForOcr(worker, canvas, fixedAngle) {
    if (fixedAngle !== null && fixedAngle !== undefined) {
      return { canvas: rotateCanvas(canvas, fixedAngle), angle: fixedAngle };
    }
    const first = await worker.recognize(canvas);
    let bestAngle = 0;
    let bestCanvas = canvas;
    let bestConf = Number(first?.data?.confidence || 0);
    let bestGarbled = looksGarbledText(first?.data?.text || "");
    if (bestConf < 65 || bestGarbled) {
      for (const angle of [180, 90, 270]) {
        const rot = rotateCanvas(canvas, angle);
        const res = await worker.recognize(rot);
        const conf = Number(res?.data?.confidence || 0);
        const garbled = looksGarbledText(res?.data?.text || "");
        if ((!garbled && bestGarbled) || conf > bestConf + 5) {
          bestConf = conf;
          bestGarbled = garbled;
          bestAngle = angle;
          bestCanvas = rot;
        }
        if (conf >= 72 && !garbled) break;
      }
    }
    return { canvas: bestCanvas, angle: bestAngle };
  }

  function buildFreeLinesXml(linesList, pageWidth, usableWidthTwips = 10466, pageMask = null, pageHeight = 0, pageHeightTwips = 16838) {
    if (!linesList || !linesList.length) return [];
    const sorted = [...linesList].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);

    // Group segments that share the same visual baseline (e.g., "Place:" on left and "Signature" on right)
    const visualRows = [];
    for (const seg of sorted) {
      const segH = Math.max(12, (seg.y1 || seg.y0 + 18) - seg.y0);
      const lastRow = visualRows[visualRows.length - 1];
      if (lastRow && Math.abs(seg.y0 - lastRow[0].y0) <= Math.max(10, segH * 0.55)) {
        lastRow.push(seg);
      } else {
        visualRows.push([seg]);
      }
    }

    const leftMargins = visualRows
      .filter((r) => r.length && r[0].x0 < pageWidth * 0.35)
      .map((r) => r[0].x0)
      .sort((a, b) => a - b);
    const baseLeftX = leftMargins.length ? leftMargins[Math.floor(leftMargins.length * 0.15)] : pageWidth * 0.06;

    const pageCenter = pageWidth / 2;
    const blocks = [];

    for (let i = 0; i < visualRows.length; i += 1) {
      const row = [...visualRows[i]].sort((a, b) => a.x0 - b.x0);
      const nextRow = visualRows[i + 1];
      const gapBelowTwips =
        nextRow && pageHeight > 0
          ? Math.min(240, Math.max(20, Math.round(((nextRow[0].y0 - (row[0].y1 || row[0].y0 + 18)) / pageHeight) * pageHeightTwips * 0.65)))
          : 36;

      // Check for wide horizontal split (left item + right item on same line)
      let splitIdx = -1;
      let widestGap = 0;
      for (let s = 1; s < row.length; s += 1) {
        const g = row[s].x0 - row[s - 1].x1;
        if (g > pageWidth * 0.18 && g > widestGap) {
          widestGap = g;
          splitIdx = s;
        }
      }

      if (splitIdx > 0) {
        const leftText = row.slice(0, splitIdx).map((r) => r.text.trim()).filter(Boolean).join(" ");
        const rightText = row.slice(splitIdx).map((r) => r.text.trim()).filter(Boolean).join(" ");
        const rep = row[0];
        const indentPx = Math.max(0, rep.x0 - baseLeftX);
        const indentLeft = indentPx > pageWidth * 0.02 ? Math.min(3600, Math.round((indentPx / pageWidth) * usableWidthTwips)) : 0;
        const sizeHalfPt = rep.ptSize ? Math.round(rep.ptSize * 2) : rep.bold ? 20 : 18;
        blocks.push({
          y: rep.y0,
          xml: buildWordParagraph(leftText, {
            align: "left",
            bold: Boolean(rep.bold || row.slice(splitIdx).some((r) => r.bold)),
            italic: Boolean(rep.italic),
            fontFamily: rep.fontFamily || "Calibri",
            sizeHalfPt,
            spaceAfter: gapBelowTwips,
            indentLeft,
            rightTabPos: usableWidthTwips,
            rightText,
          }),
        });
        continue;
      }

      const mergedText = row.map((r) => r.text.trim()).filter(Boolean).join(" ");
      if (!mergedText) continue;
      const lineX0 = row[0].x0;
      const lineX1 = row[row.length - 1].x1;
      const lineY0 = Math.min(...row.map((r) => r.y0));
      const lineY1 = Math.max(...row.map((r) => r.y1 || r.y0 + 18));
      const lineCenter = (lineX0 + lineX1) / 2;
      const lineWidth = lineX1 - lineX0;

      let align = "left";
      if (lineX0 > pageWidth * 0.42 && lineX1 > pageWidth * 0.72) {
        align = "right";
      } else if (Math.abs(lineCenter - pageCenter) < pageWidth * 0.085 && lineWidth < pageWidth * 0.8) {
        align = "center";
      }

      const indentPx = align === "left" ? Math.max(0, lineX0 - baseLeftX) : 0;
      const indentLeft = indentPx > pageWidth * 0.02 ? Math.min(3600, Math.round((indentPx / pageWidth) * usableWidthTwips)) : 0;
      const bold = row.some((r) => r.bold) || (align !== "left" && mergedText.length < 64 && mergedText === mergedText.toUpperCase());
      const italic = row.some((r) => r.italic) || (/^\(.+\)$/.test(mergedText) && lineWidth < pageWidth * 0.55);
      const underline = Boolean(row.some((r) => r.underline) || (pageMask && hasUnderlineBelowLine(pageMask, lineX0, lineX1, lineY1)));
      const avgPt = row.find((r) => r.ptSize)?.ptSize;
      const sizeHalfPt = avgPt ? Math.round(avgPt * 2) : bold ? 20 : 18;
      const fontFamily = row.find((r) => r.fontFamily)?.fontFamily || "Calibri";

      blocks.push({
        y: lineY0,
        xml: buildWordParagraph(mergedText, {
          align,
          bold,
          italic,
          underline,
          fontFamily,
          sizeHalfPt,
          spaceAfter: gapBelowTwips,
          indentLeft,
        }),
      });
    }
    return blocks;
  }

  async function convertPdfToLayoutDocx(file, layoutMode, onProgress) {
    const pdf = await loadPdfDocument(file);
    const totalPages = Math.min(pdf.numPages, 10);

    // Smart Editable Tables + Native Formatting + Cell-by-Cell Cropped OCR
    const pageMargins = { top: 440, right: 480, bottom: 440, left: 480 };
    const mediaFiles = [];
    let firstPageWidthTwips = 11906;
    let firstPageHeightTwips = 16838;
    const pageEntries = [];
    let detectedAngle = null;
    let ocrWorker = null;

    try {
      for (let p = 1; p <= totalPages; p += 1) {
        const page = await pdf.getPage(p);
        const ptViewport = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 2.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

        let pageWidthTwips = Math.round(ptViewport.width * 20);
        let pageHeightTwips = Math.round(ptViewport.height * 20);

        const digitalWords = await extractDigitalWords(page, canvas);
        let workingCanvas = canvas;
        const blocks = [];

        if (digitalWords) {
          const usableWidthTwips = Math.max(4000, pageWidthTwips - pageMargins.left - pageMargins.right);
          const pageMask = buildDarkMask(workingCanvas, 195);
          const tables = detectTablesFromCanvas(workingCanvas);
          const used = new Set();

          for (const table of tables) {
            const cellLines = Array.from({ length: table.rowYs.length - 1 }, () =>
              Array.from({ length: table.colXs.length - 1 }, () => [])
            );
            const cellWordBuckets = Array.from({ length: table.rowYs.length - 1 }, () =>
              Array.from({ length: table.colXs.length - 1 }, () => [])
            );
            digitalWords.forEach((w, idx) => {
              const cx = (w.x0 + w.x1) / 2;
              const cy = (w.y0 + w.y1) / 2;
              if (cx >= table.xLeft - 6 && cx <= table.xRight + 6 && cy >= table.yTop - 6 && cy <= table.yBottom + 6) {
                const rIdx = table.rowYs.findIndex((_, r) => r < table.rowYs.length - 1 && cy >= table.rowYs[r] - 4 && cy <= table.rowYs[r + 1] + 4);
                const cIdx = table.colXs.findIndex((_, c) => c < table.colXs.length - 1 && cx >= table.colXs[c] - 4 && cx <= table.colXs[c + 1] + 4);
                if (rIdx >= 0 && cIdx >= 0) {
                  cellWordBuckets[rIdx][cIdx].push(w);
                  used.add(idx);
                }
              }
            });
            for (let r = 0; r < table.rowYs.length - 1; r += 1) {
              for (let c = 0; c < table.colXs.length - 1; c += 1) {
                const cellW = Math.max(1, table.colXs[c + 1] - table.colXs[c]);
                const cellCenter = (table.colXs[c] + table.colXs[c + 1]) / 2;
                cellLines[r][c] = groupWordsIntoLines(cellWordBuckets[r][c]).map((lw) => {
                  const text = normalizeOcrText(lw.map((w) => w.text).join(" "));
                  const lx0 = lw[0].x0;
                  const lx1 = lw[lw.length - 1].x1;
                  let align = "left";
                  if ((lx0 - table.colXs[c]) > cellW * 0.18 && (table.colXs[c + 1] - lx1) > cellW * 0.18 && Math.abs((lx0 - table.colXs[c]) - (table.colXs[c + 1] - lx1)) < cellW * 0.14) {
                    align = "center";
                  } else if (lx0 > table.colXs[c] + cellW * 0.45 && lx1 > table.colXs[c + 1] - cellW * 0.15) {
                    align = "right";
                  }
                  return {
                    text,
                    align,
                    bold: lw.some((w) => w.bold),
                    italic: lw.some((w) => w.italic),
                    fontFamily: lw[0].fontFamily || "Calibri",
                    sizeHalfPt: Math.round((lw[0].ptSize || 9) * 2),
                  };
                });
              }
            }
            blocks.push({
              y: table.yTop,
              xml: buildWordTableXmlFromStrings(table, cellLines, {
                canvas: workingCanvas,
                canvasWidth: workingCanvas.width,
                usableWidthTwips,
                pageHeightTwips,
                canvasHeight: workingCanvas.height,
              }),
            });
          }

          // Retain genuine embedded images/logos/diagrams (excluding areas inside tables and excluding full-page scans)
          const imageRegions = await extractEmbeddedImageRegions(page, viewport, workingCanvas);
          for (const reg of imageRegions) {
            const insideTable = tables.some(
              (t) => reg.x0 >= t.xLeft - 10 && reg.x1 <= t.xRight + 10 && reg.y0 >= t.yTop - 10 && reg.y1 <= t.yBottom + 10
            );
            if (insideTable) continue;
            const pngBytes = await canvasRegionToPngBytes(workingCanvas, reg.x0, reg.y0, reg.w, reg.h);
            if (!pngBytes) continue;
            const imgIdx = mediaFiles.length + 1;
            const rId = `rImg${imgIdx}`;
            mediaFiles.push({ rId, name: `image${imgIdx}.png`, data: pngBytes });
            const maxEmuW = usableWidthTwips * 635;
            const rawEmuW = (reg.w / Math.max(1, workingCanvas.width)) * pageWidthTwips * 635;
            const rawEmuH = (reg.h / Math.max(1, workingCanvas.height)) * pageHeightTwips * 635;
            const scaleFit = rawEmuW > maxEmuW ? maxEmuW / rawEmuW : 1;
            const regCenter = (reg.x0 + reg.x1) / 2;
            let imgAlign = "left";
            if (reg.x0 > workingCanvas.width * 0.55) imgAlign = "right";
            else if (Math.abs(regCenter - workingCanvas.width / 2) < workingCanvas.width * 0.12) imgAlign = "center";
            blocks.push({
              y: reg.y0,
              xml: buildInlineImageParagraphXml(rId, imgIdx, rawEmuW * scaleFit, rawEmuH * scaleFit, imgAlign),
            });
          }

          const freeLines = groupWordsIntoLines(digitalWords.filter((_, idx) => !used.has(idx))).map((lw) => ({
            x0: lw[0].x0,
            x1: lw[lw.length - 1].x1,
            y0: lw[0].y0,
            y1: lw[0].y1,
            ptSize: lw[0].ptSize,
            fontFamily: lw[0].fontFamily,
            text: normalizeOcrText(lw.map((w) => w.text).join(" ")),
            bold: lw.some((w) => w.bold),
            italic: lw.some((w) => w.italic),
          }));
          blocks.push(...buildFreeLinesXml(freeLines, workingCanvas.width, usableWidthTwips, pageMask, workingCanvas.height, pageHeightTwips));
        } else {
          // Scanned PDF: create ONE reusable Tesseract worker, render at native 300-DPI (4.2x) resolution, extract checkboxes, and OCR cell-by-cell
          if (!ocrWorker) {
            await loadExternalScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
            ocrWorker = await global.Tesseract.createWorker("eng");
            const ocrParams = {
              user_defined_dpi: "300",
              preserve_interword_spaces: "1",
            };
            if (global.Tesseract.PSM) {
              ocrParams.tessedit_pageseg_mode = global.Tesseract.PSM.SINGLE_BLOCK;
            }
            await ocrWorker.setParameters(ocrParams);
          }

          const hiViewport = page.getViewport({ scale: 4.2 });
          const hiCanvas = document.createElement("canvas");
          hiCanvas.width = Math.round(hiViewport.width);
          hiCanvas.height = Math.round(hiViewport.height);
          await page.render({ canvasContext: hiCanvas.getContext("2d"), viewport: hiViewport }).promise;

          const oriented = await orientCanvasForOcr(ocrWorker, hiCanvas, detectedAngle);
          workingCanvas = deskewCanvas(oriented.canvas);
          detectedAngle = oriented.angle;
          if (detectedAngle === 90 || detectedAngle === 270) {
            const tmp = pageWidthTwips;
            pageWidthTwips = pageHeightTwips;
            pageHeightTwips = tmp;
          }
          const usableWidthTwips = Math.max(4000, pageWidthTwips - pageMargins.left - pageMargins.right);

          const tables = detectTablesFromCanvas(workingCanvas);
          const pageMask = buildDarkMask(workingCanvas);

          // 1. OCR each table cell individually (cropped inside borders)
          for (const table of tables) {
            const rowCount = table.rowYs.length - 1;
            const colCount = table.colXs.length - 1;
            const cellLines = Array.from({ length: rowCount }, () => Array.from({ length: colCount }, () => []));

            for (let r = 0; r < rowCount; r += 1) {
              if (table.rowYs[r + 1] - table.rowYs[r] - 16 < 14) continue;

              let c = 0;
              while (c < colCount) {
                let span = 1;
                while (
                  c + span < colCount &&
                  !hasCellVerticalBorder(table.grid, table.colXs[c + span], table.rowYs[r], table.rowYs[r + 1])
                ) {
                  span += 1;
                }
                const isMergedCont =
                  r > 0 &&
                  !hasDarkHorizontalSegment(table.grid, table.rowYs[r], table.colXs[c] + 6, table.colXs[c + span] - 6, 0.35);
                if (isMergedCont) {
                  c += span;
                  continue;
                }
                let rEnd = r + 1;
                while (
                  rEnd < rowCount &&
                  !hasDarkHorizontalSegment(table.grid, table.rowYs[rEnd], table.colXs[c] + 6, table.colXs[c + span] - 6, 0.35)
                ) {
                  rEnd += 1;
                }
                const ry0 = table.rowYs[r] + 8;
                const ry1 = table.rowYs[rEnd] - 8;
                const leftEdge = refineVerticalEdgeX(table.grid, table.colXs[c], table.rowYs[r], table.rowYs[rEnd], 11);
                const rightEdge = refineVerticalEdgeX(table.grid, table.colXs[c + span], table.rowYs[r], table.rowYs[rEnd], 11);
                const cx0 = leftEdge + 8;
                const cx1 = rightEdge - 8;
                if (ry1 - ry0 >= 14 && cx1 - cx0 >= 16 && hasInkInBox(pageMask, cx0 + 2, ry0 + 2, cx1 - 2, ry1 - 2, 16)) {
                  const cellScale = 1.35;
                  const cellPad = 24;
                  const crop = cropPaddedCanvas(workingCanvas, cx0, ry0, cx1, ry1, cellScale, cellPad);
                  const minBox = Math.round(workingCanvas.width * 0.0085 * cellScale);
                  const maxBox = Math.round(workingCanvas.width * 0.034 * cellScale);
                  const cellBoxes = extractAndMaskCheckboxes(crop, minBox, maxBox);
                  const res = await ocrWorker.recognize(crop);
                  const rawLines = res?.data?.lines || [];
                  if (rawLines.length) {
                    const cellW = cx1 - cx0;
                    cellLines[r][c] = rawLines
                      .map((l) => {
                        const mergedWords = mergeLineWordsWithCheckboxes(l.words, l.bbox, cellBoxes);
                        const txt = normalizeOcrText(
                          mergedWords.length ? mergedWords.map((w) => w.text).join(" ") : l.text || ""
                        );
                        if (!txt) return null;
                        const lx0 = cx0 + Math.max(0, ((l.bbox?.x0 || 0) - cellPad) / cellScale);
                        const lx1 = cx0 + Math.max(0, ((l.bbox?.x1 || 0) - cellPad) / cellScale);
                        const isCenter =
                          lx0 - cx0 > cellW * 0.18 &&
                          cx1 - lx1 > cellW * 0.18 &&
                          Math.abs((lx0 - cx0) - (cx1 - lx1)) < cellW * 0.14;
                        return {
                          text: txt,
                          align: isCenter ? "center" : "left",
                          sizeHalfPt: 16,
                        };
                      })
                      .filter(Boolean);
                  } else {
                    const cleaned = normalizeOcrText(res?.data?.text || "");
                    if (cleaned) {
                      cellLines[r][c] = cleaned.split("\n").map((s) => s.trim()).filter(Boolean);
                    }
                  }
                }
                c += span;
              }
              onProgress?.(25 + Math.round(((r + 1) / rowCount) * 55));
            }

            blocks.push({
              y: table.yTop,
              xml: buildWordTableXmlFromStrings(table, cellLines, {
                canvas: workingCanvas,
                canvasWidth: workingCanvas.width,
                usableWidthTwips,
                pageHeightTwips,
                canvasHeight: workingCanvas.height,
              }),
            });
          }

          // 2. OCR free regions above, between, and below detected tables
          const bands = [];
          let cursorY = 0;
          const sortedTables = [...tables].sort((a, b) => a.yTop - b.yTop);
          for (const t of sortedTables) {
            if (t.yTop - cursorY > 24) bands.push({ y0: cursorY, y1: t.yTop - 5 });
            cursorY = Math.max(cursorY, t.yBottom + 5);
          }
          if (workingCanvas.height - cursorY > 24) bands.push({ y0: cursorY, y1: workingCanvas.height });

          for (const band of bands) {
            if (!hasInkInBox(pageMask, 10, band.y0, workingCanvas.width - 10, band.y1, 24)) continue;
            const scale = 1.25;
            const pad = 20;
            const crop = cropPaddedCanvas(workingCanvas, 0, band.y0, workingCanvas.width, band.y1, scale, pad);
            const minBox = Math.round(workingCanvas.width * 0.008 * scale);
            const maxBox = Math.round(workingCanvas.width * 0.032 * scale);
            const bandBoxes = extractAndMaskCheckboxes(crop, minBox, maxBox);
            const res = await ocrWorker.recognize(crop);
            const lines = [];
            for (const l of res?.data?.lines || []) {
              const lWords = mergeLineWordsWithCheckboxes(l.words, l.bbox, bandBoxes).filter((w) =>
                normalizeOcrText(w.text || "")
              );
              if (lWords.length > 1) {
                let chunk = [lWords[0]];
                for (let wi = 1; wi < lWords.length; wi += 1) {
                  const prevW = lWords[wi - 1];
                  const curW = lWords[wi];
                  const gapPx = ((curW.bbox?.x0 || 0) - (prevW.bbox?.x1 || 0)) / scale;
                  if (gapPx > workingCanvas.width * 0.14) {
                    const cText = normalizeOcrText(chunk.map((w) => w.text).join(" "));
                    if (cText) {
                      const cy0 = band.y0 + Math.max(0, (Math.min(...chunk.map((w) => w.bbox?.y0 || 0)) - pad) / scale);
                      const cy1 = band.y0 + Math.max(0, (Math.max(...chunk.map((w) => w.bbox?.y1 || 0)) - pad) / scale);
                      const ptEst = Math.max(7.5, Math.min(13, ((cy1 - cy0) / Math.max(1, workingCanvas.height)) * (pageHeightTwips / 20) * 0.8));
                      lines.push({
                        x0: Math.max(0, ((chunk[0].bbox?.x0 || 0) - pad) / scale),
                        x1: Math.max(0, ((chunk[chunk.length - 1].bbox?.x1 || 0) - pad) / scale),
                        y0: cy0,
                        y1: cy1,
                        ptSize: ptEst,
                        text: cText,
                        bold: false,
                      });
                    }
                    chunk = [curW];
                  } else {
                    chunk.push(curW);
                  }
                }
                const lastText = normalizeOcrText(chunk.map((w) => w.text).join(" "));
                if (lastText) {
                  const cy0 = band.y0 + Math.max(0, (Math.min(...chunk.map((w) => w.bbox?.y0 || 0)) - pad) / scale);
                  const cy1 = band.y0 + Math.max(0, (Math.max(...chunk.map((w) => w.bbox?.y1 || 0)) - pad) / scale);
                  const ptEst = Math.max(7.5, Math.min(13, ((cy1 - cy0) / Math.max(1, workingCanvas.height)) * (pageHeightTwips / 20) * 0.8));
                  lines.push({
                    x0: Math.max(0, ((chunk[0].bbox?.x0 || 0) - pad) / scale),
                    x1: Math.max(0, ((chunk[chunk.length - 1].bbox?.x1 || 0) - pad) / scale),
                    y0: cy0,
                    y1: cy1,
                    ptSize: ptEst,
                    text: lastText,
                    bold: false,
                  });
                }
              } else {
                const mergedSingle = mergeLineWordsWithCheckboxes(l.words, l.bbox, bandBoxes);
                const txt = normalizeOcrText(
                  mergedSingle.length ? mergedSingle.map((w) => w.text).join(" ") : l.text || ""
                );
                if (!txt) continue;
                const ly0 = band.y0 + Math.max(0, ((l.bbox?.y0 || 0) - pad) / scale);
                const ly1 = band.y0 + Math.max(0, ((l.bbox?.y1 || 0) - pad) / scale);
                const ptEst = Math.max(7.5, Math.min(13, ((ly1 - ly0) / Math.max(1, workingCanvas.height)) * (pageHeightTwips / 20) * 0.8));
                lines.push({
                  x0: Math.max(0, ((l.bbox?.x0 || 0) - pad) / scale),
                  x1: Math.max(0, ((l.bbox?.x1 || 0) - pad) / scale),
                  y0: ly0,
                  y1: ly1,
                  ptSize: ptEst,
                  text: txt,
                  bold: false,
                });
              }
            }
            blocks.push(...buildFreeLinesXml(lines, workingCanvas.width, usableWidthTwips, pageMask, workingCanvas.height, pageHeightTwips));
          }
        }

        if (p === 1) {
          firstPageWidthTwips = pageWidthTwips;
          firstPageHeightTwips = pageHeightTwips;
        }
        blocks.sort((a, b) => a.y - b.y);
        pageEntries.push({
          xml: blocks.map((b) => b.xml).join(""),
          pageWidthTwips,
          pageHeightTwips,
        });
        onProgress?.(20 + Math.round((p / totalPages) * 72));
      }

      const bodyParts = pageEntries.map((entry, idx) => {
        if (idx === pageEntries.length - 1) return entry.xml;
        const next = pageEntries[idx + 1];
        if (next.pageWidthTwips !== entry.pageWidthTwips || next.pageHeightTwips !== entry.pageHeightTwips) {
          const orientAttr = entry.pageWidthTwips > entry.pageHeightTwips ? ' w:orient="landscape"' : "";
          return (
            entry.xml +
            `<w:p><w:pPr><w:sectPr><w:pgSz w:w="${entry.pageWidthTwips}" w:h="${entry.pageHeightTwips}"${orientAttr}/>` +
            `<w:pgMar w:top="${pageMargins.top}" w:right="${pageMargins.right}" w:bottom="${pageMargins.bottom}" w:left="${pageMargins.left}" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:pPr></w:p>`
          );
        }
        return entry.xml + '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      });

      const lastPage = pageEntries[pageEntries.length - 1];
      return buildDocxArchive({
        bodyXml: bodyParts.join("") || buildWordParagraph("Empty PDF"),
        mediaFiles,
        pageMargins,
        pageWidthTwips: lastPage?.pageWidthTwips || firstPageWidthTwips,
        pageHeightTwips: lastPage?.pageHeightTwips || firstPageHeightTwips,
      });
    } finally {
      if (ocrWorker) {
        await ocrWorker.terminate().catch(() => {});
      }
    }
  }

  async function createOdtBlob(text) {
    const JSZip = await ensureJsZip();
    const zip = new JSZip();
    const paragraphs = String(text || "").replace(/\r/g, "").split("\n");
    const bodyXml = paragraphs.map((line) => `<text:p>${escapeXml(line)}</text:p>`).join("");

    zip.file("mimetype", "application/vnd.oasis.opendocument.text", { compression: "STORE" });
    zip.folder("META-INF").file(
      "manifest.xml",
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0">' +
        '<manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>' +
        '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
        "</manifest:manifest>"
    );
    zip.file(
      "content.xml",
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">' +
        `<office:body><office:text>${bodyXml}</office:text></office:body></office:document-content>`
    );
    return zip.generateAsync({ type: "blob", mimeType: MIME_MAP.ODT });
  }

  function createRtfBlob(text) {
    const escaped = String(text || "")
      .replace(/\r/g, "")
      .replace(/\\/g, "\\\\")
      .replace(/{/g, "\\{")
      .replace(/}/g, "\\}")
      .replace(/\n/g, "\\par\n");
    return new Blob([`{\\rtf1\\ansi\\deff0 ${escaped}}`], { type: MIME_MAP.RTF });
  }

  function stripRtf(rtfText) {
    return String(rtfText || "")
      .replace(/\\par[d]?/g, "\n")
      .replace(/\{\\\*[^}]+\}/g, "")
      .replace(/\\[a-z]+-?\d*\s?/gi, "")
      .replace(/[{}]/g, "")
      .trim();
  }

  function extractPrintableRuns(uint8) {
    const ascii = new TextDecoder("latin1").decode(uint8);
    const matches = ascii.match(/[A-Za-z0-9 ,.;:!?'"()\-/\n]{5,}/g) || [];
    return matches.join("\n").trim();
  }

  async function extractTextFromFile(file, fromFormat, onProgress) {
    if (fromFormat === "PDF") {
      const pdfText = await extractPdfText(file, onProgress);
      if (pdfText.trim() && !looksGarbledText(pdfText)) {
        return pdfText;
      }
      const canvases = await renderPdfPagesAsCanvases(file, 2.0, 5, onProgress);
      const pageTexts = [];
      let bestAngle = null;
      for (let i = 0; i < canvases.length; i += 1) {
        const res = await runOcrCanvasAuto(canvases[i], "eng", bestAngle, onProgress);
        bestAngle = res.angle;
        if (res.text.trim()) pageTexts.push(res.text.trim());
      }
      return pageTexts.join("\n\n");
    }
    if (fromFormat === "TXT" || fromFormat === "CSV") return file.text();
    if (fromFormat === "RTF") return stripRtf(await file.text());

    if (fromFormat === "DOCX" || fromFormat === "ODT" || fromFormat === "PPTX") {
      const JSZip = await ensureJsZip();
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const parser = new DOMParser();

      if (fromFormat === "DOCX") {
        const xmlStr = await zip.file("word/document.xml")?.async("string");
        if (!xmlStr) throw new Error("Invalid DOCX archive (missing word/document.xml).");
        const doc = parser.parseFromString(xmlStr, "application/xml");
        const paras = Array.from(doc.getElementsByTagName("w:p"));
        return paras
          .map((p) => Array.from(p.getElementsByTagName("w:t")).map((t) => t.textContent).join(""))
          .join("\n");
      }

      if (fromFormat === "ODT") {
        const xmlStr = await zip.file("content.xml")?.async("string");
        if (!xmlStr) throw new Error("Invalid ODT archive (missing content.xml).");
        const doc = parser.parseFromString(xmlStr, "application/xml");
        const paras = Array.from(doc.getElementsByTagName("text:p"));
        return paras.map((p) => p.textContent || "").join("\n");
      }

      const slideNames = Object.keys(zip.files)
        .filter((n) => /^ppt\/slides\/slide\d+\.xml$/i.test(n))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
      const slidesText = [];
      for (const name of slideNames) {
        const xmlStr = await zip.file(name).async("string");
        const doc = parser.parseFromString(xmlStr, "application/xml");
        const texts = Array.from(doc.getElementsByTagName("a:t")).map((t) => t.textContent).filter(Boolean);
        if (texts.length) slidesText.push(`--- ${name.split("/").pop().replace(".xml", "")} ---\n${texts.join("\n")}`);
      }
      return slidesText.join("\n\n");
    }

    if (fromFormat === "XLSX" || fromFormat === "ODS") {
      const XLSX = await ensureXlsx();
      const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
      return wb.SheetNames.map((name) => XLSX.utils.sheet_to_csv(wb.Sheets[name])).join("\n\n");
    }

    if (fromFormat === "DOC" || fromFormat === "PPT") {
      const raw = new Uint8Array(await file.arrayBuffer());
      const head = new TextDecoder("latin1").decode(raw.slice(0, 12));
      if (head.startsWith("{\\rtf")) return stripRtf(new TextDecoder("latin1").decode(raw));
      const text = extractPrintableRuns(raw);
      if (!text) throw new Error(`Could not extract readable text from legacy ${fromFormat} binary.`);
      return text;
    }

    if (["JPG", "PNG", "WEBP", "HEIC"].includes(fromFormat)) {
      const imgFile = fromFormat === "HEIC" ? await convertHeicBlob(file, "PNG") : file;
      return runOcr(imgFile, "eng", onProgress);
    }

    return file.text();
  }

  async function convertHeicBlob(file, targetFmt) {
    if (!global.heic2any) {
      await loadExternalScript("https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js");
    }
    const mime = targetFmt === "PNG" ? "image/png" : "image/jpeg";
    const out = await global.heic2any({ blob: file, toType: mime, quality: 0.92 });
    return Array.isArray(out) ? out[0] : out;
  }

  async function renderTextToImageBlob(text, targetFmt) {
    const lines = String(text || "Empty document").replace(/\r/g, "").split("\n").slice(0, 60);
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = Math.max(640, lines.length * 24 + 96);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#111827";
    ctx.font = "16px Inter, Segoe UI, sans-serif";
    lines.forEach((line, i) => ctx.fillText(line.slice(0, 105), 48, 56 + i * 24));
    const mime = MIME_MAP[targetFmt] || "image/png";
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image rendering failed."))), mime, 0.92);
    });
  }

  async function convertImageToPdf(file) {
    const PDFLib = await ensurePdfLib();
    const pdfDoc = await PDFLib.PDFDocument.create();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fmt = detectFormat(file.name);
    let embedded;
    if (fmt === "JPG") {
      embedded = await pdfDoc.embedJpg(bytes);
    } else if (fmt === "PNG") {
      embedded = await pdfDoc.embedPng(bytes);
    } else {
      const pngBlob = await convertImageCanvas(file, "PNG");
      embedded = await pdfDoc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
    }
    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
    const out = await pdfDoc.save();
    return new Blob([out], { type: "application/pdf" });
  }

  function wrapTextLine(line, maxChars) {
    const words = String(line || "").split(/\s+/);
    const out = [];
    let current = "";
    for (const w of words) {
      if (!w) continue;
      if (current.length + w.length + 1 > maxChars) {
        if (current) out.push(current);
        current = w.length > maxChars ? w.slice(0, maxChars) : w;
      } else {
        current = current ? `${current} ${w}` : w;
      }
    }
    if (current || !out.length) out.push(current);
    return out;
  }

  async function convertTextToPdf(text) {
    const PDFLib = await ensurePdfLib();
    const pdfDoc = await PDFLib.PDFDocument.create();
    const font = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
    const normalized = String(text || "")
      .replace(/\r/g, "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/\u2022/g, "*")
      .replace(/\t/g, "  ");
    const lines = normalized.split("\n");
    const fontSize = 11;
    const lineHeight = 16;
    const margin = 48;
    let page = pdfDoc.addPage([595, 842]);
    let y = 842 - margin;

    for (const rawLine of lines) {
      const chunks = wrapTextLine(rawLine, 84);
      for (const chunk of chunks) {
        if (y < margin) {
          page = pdfDoc.addPage([595, 842]);
          y = 842 - margin;
        }
        const safeText = chunk.replace(/[^\x20-\x7E]/g, " ");
        page.drawText(safeText, { x: margin, y, size: fontSize, font });
        y -= lineHeight;
      }
    }
    const out = await pdfDoc.save();
    return new Blob([out], { type: "application/pdf" });
  }

  function replaceExtension(filename, newExt) {
    const base = filename.replace(/\.[^.]+$/, "");
    return `${base}.${newExt.toLowerCase()}`;
  }

  async function convertDocument({ file, fromFormat, toFormat, layoutMode = "editable", signal, onProgress }) {
    const checkAbort = () => {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
    };

    onProgress?.(12);
    checkAbort();

    const imgFormats = new Set(["JPG", "PNG", "WEBP"]);
    let blob = null;
    const note = "Converted locally in browser";

    if (fromFormat === toFormat) {
      blob = new Blob([await file.arrayBuffer()], { type: MIME_MAP[toFormat] || file.type });
    } else if (fromFormat === "PDF" && toFormat === "DOCX" && layoutMode !== "plain") {
      blob = await convertPdfToLayoutDocx(file, layoutMode, onProgress);
    } else if (fromFormat === "HEIC" && imgFormats.has(toFormat)) {
      onProgress?.(45);
      const converted = await convertHeicBlob(file, toFormat === "WEBP" ? "PNG" : toFormat);
      blob = toFormat === "WEBP" ? await convertImageCanvas(converted, "WEBP") : converted;
    } else if (fromFormat === "HEIC" && toFormat === "PDF") {
      onProgress?.(45);
      const pngBlob = await convertHeicBlob(file, "PNG");
      const wrapped = new File([pngBlob], replaceExtension(file.name, "PNG"), { type: "image/png" });
      blob = await convertImageToPdf(wrapped);
    } else if (imgFormats.has(fromFormat) && imgFormats.has(toFormat)) {
      onProgress?.(55);
      blob = await convertImageCanvas(file, toFormat);
    } else if (imgFormats.has(fromFormat) && toFormat === "PDF") {
      onProgress?.(55);
      blob = await convertImageToPdf(file);
    } else if (fromFormat === "PDF" && imgFormats.has(toFormat)) {
      blob = await renderPdfToImageBlob(file, toFormat, onProgress);
    } else if (["CSV", "XLSX", "ODS"].includes(fromFormat) && ["CSV", "XLSX", "ODS"].includes(toFormat)) {
      onProgress?.(45);
      const XLSX = await ensureXlsx();
      const wb =
        fromFormat === "CSV"
          ? XLSX.read(await file.text(), { type: "string" })
          : XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
      if (toFormat === "CSV") {
        const csv = XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
        blob = new Blob([csv], { type: MIME_MAP.CSV });
      } else {
        const bookType = toFormat.toLowerCase();
        const buf = XLSX.write(wb, { bookType, type: "array" });
        blob = new Blob([buf], { type: MIME_MAP[toFormat] });
      }
    } else {
      const text = await extractTextFromFile(file, fromFormat, onProgress);
      checkAbort();
      onProgress?.(78);

      if (toFormat === "PDF") {
        blob = await convertTextToPdf(text);
      } else if (toFormat === "DOCX") {
        blob = await createDocxBlob(text);
      } else if (toFormat === "ODT") {
        blob = await createOdtBlob(text);
      } else if (toFormat === "RTF") {
        blob = createRtfBlob(text);
      } else if (toFormat === "TXT" || toFormat === "CSV") {
        blob = new Blob([text], { type: MIME_MAP[toFormat] || "text/plain" });
      } else if (imgFormats.has(toFormat)) {
        blob = await renderTextToImageBlob(text, toFormat);
      } else {
        blob = await createDocxBlob(text);
      }
    }

    checkAbort();
    onProgress?.(100);
    return {
      blob,
      outputName: replaceExtension(file.name, toFormat),
      outputSize: blob.size,
      note
    };
  }

  async function mergePdfs(files, onProgress) {
    onProgress?.(20);
    const PDFLib = await ensurePdfLib();
    const merged = await PDFLib.PDFDocument.create();
    for (let i = 0; i < files.length; i += 1) {
      const bytes = new Uint8Array(await files[i].arrayBuffer());
      const doc = await PDFLib.PDFDocument.load(bytes);
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach((p) => merged.addPage(p));
      onProgress?.(20 + Math.round(((i + 1) / files.length) * 70));
    }
    const out = await merged.save();
    onProgress?.(100);
    return new Blob([out], { type: "application/pdf" });
  }

  function parsePageRange(rangeStr, totalPages) {
    const indices = new Set();
    const parts = (rangeStr || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!parts.length) {
      for (let i = 0; i < totalPages; i += 1) indices.add(i);
      return [...indices];
    }
    for (const part of parts) {
      const dash = part.match(/^(\d+)-(\d+)$/);
      if (dash) {
        const start = Math.max(1, Number(dash[1]));
        const end = Math.min(totalPages, Number(dash[2]));
        for (let p = start; p <= end; p += 1) indices.add(p - 1);
      } else {
        const n = Number(part);
        if (n >= 1 && n <= totalPages) indices.add(n - 1);
      }
    }
    return [...indices].sort((a, b) => a - b);
  }

  async function splitPdf(file, rangeStr, onProgress) {
    onProgress?.(25);
    const PDFLib = await ensurePdfLib();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const src = await PDFLib.PDFDocument.load(bytes);
    const indices = parsePageRange(rangeStr, src.getPageCount());
    if (!indices.length) {
      throw new Error(`No valid pages selected (document has ${src.getPageCount()} pages).`);
    }
    onProgress?.(60);
    const dest = await PDFLib.PDFDocument.create();
    const copied = await dest.copyPages(src, indices);
    copied.forEach((p) => dest.addPage(p));
    const out = await dest.save();
    onProgress?.(100);
    return {
      blob: new Blob([out], { type: "application/pdf" }),
      totalPages: src.getPageCount(),
      extractedPages: indices.length
    };
  }

  async function getPdfPageCount(file) {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.load(new Uint8Array(await file.arrayBuffer()));
    return doc.getPageCount();
  }

  async function compressPdf(file, onProgress, level = "lossless") {
    onProgress?.(20);
    const PDFLib = await ensurePdfLib();
    if (level === "strong") {
      const canvases = await renderPdfPagesAsCanvases(file, 1.25, 25, onProgress);
      const outDoc = await PDFLib.PDFDocument.create();
      for (let i = 0; i < canvases.length; i += 1) {
        const jpgBlob = await new Promise((res) => canvases[i].toBlob(res, "image/jpeg", 0.62));
        const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const embedded = await outDoc.embedJpg(jpgBytes);
        const page = outDoc.addPage([embedded.width, embedded.height]);
        page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
        onProgress?.(60 + Math.round(((i + 1) / canvases.length) * 35));
      }
      const out = await outDoc.save({ useObjectStreams: true });
      onProgress?.(100);
      return new Blob([out], { type: "application/pdf" });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = await PDFLib.PDFDocument.load(bytes);
    onProgress?.(65);
    const out = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    onProgress?.(100);
    return new Blob([out], { type: "application/pdf" });
  }

  function rotateCanvas(srcCanvas, degrees) {
    if (!degrees) return srcCanvas;
    const rad = (degrees * Math.PI) / 180;
    const swap = degrees === 90 || degrees === 270;
    const out = document.createElement("canvas");
    out.width = swap ? srcCanvas.height : srcCanvas.width;
    out.height = swap ? srcCanvas.width : srcCanvas.height;
    const ctx = out.getContext("2d");
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
    return out;
  }

  async function recognizeCanvas(canvas, lang, onProgress) {
    await loadExternalScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
    const result = await global.Tesseract.recognize(canvas, lang || "eng", {
      logger: (m) => {
        if (m && typeof m.progress === "number") {
          onProgress?.(Math.max(15, Math.round(m.progress * 100)));
        }
      }
    });
    return {
      text: result?.data?.text || "",
      confidence: Number(result?.data?.confidence || 0)
    };
  }

  async function runOcrCanvasAuto(canvas, lang, fixedAngle, onProgress) {
    if (fixedAngle !== null && fixedAngle !== undefined) {
      const target = rotateCanvas(canvas, fixedAngle);
      const res = await recognizeCanvas(target, lang, onProgress);
      return { ...res, angle: fixedAngle };
    }

    const first = await recognizeCanvas(canvas, lang, onProgress);
    if (first.confidence >= 65 && !looksGarbledText(first.text)) {
      return { ...first, angle: 0 };
    }

    let best = { ...first, angle: 0 };
    for (const angle of [180, 90, 270]) {
      const rotated = rotateCanvas(canvas, angle);
      const candidate = await recognizeCanvas(rotated, lang, onProgress);
      const candGarbled = looksGarbledText(candidate.text);
      const bestGarbled = looksGarbledText(best.text);
      if ((!candGarbled && bestGarbled) || candidate.confidence > best.confidence + 5) {
        best = { ...candidate, angle };
      }
      if (best.confidence >= 72 && !looksGarbledText(best.text)) break;
    }
    return best;
  }

  async function runOcr(fileOrBlob, lang, onProgress) {
    onProgress?.(10);
    const img = await readFileAsImage(fileOrBlob);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 800;
    canvas.height = img.naturalHeight || 600;
    canvas.getContext("2d").drawImage(img, 0, 0);
    const best = await runOcrCanvasAuto(canvas, lang, null, onProgress);
    onProgress?.(100);
    return best.text || "";
  }

  function encodeAudioBufferToWav(audioBuffer) {
    const numChannels = Math.min(2, audioBuffer.numberOfChannels || 1);
    const sampleRate = audioBuffer.sampleRate;
    const length = audioBuffer.length;
    const bytesPerSample = 2;
    const blockAlign = numChannels * bytesPerSample;
    const dataSize = length * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, dataSize, true);

    const channels = [];
    for (let c = 0; c < numChannels; c += 1) channels.push(audioBuffer.getChannelData(c));
    let offset = 44;
    for (let i = 0; i < length; i += 1) {
      for (let c = 0; c < numChannels; c += 1) {
        const sample = Math.max(-1, Math.min(1, channels[c][i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([buffer], { type: "audio/wav" });
  }

  async function extractAudioToWav(file, onProgress) {
    onProgress?.(20);
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) throw new Error("Web Audio API is not supported in this browser.");
    const ctx = new AudioCtx();
    try {
      const arrayBuf = await file.arrayBuffer();
      onProgress?.(45);
      const audioBuffer = await ctx.decodeAudioData(arrayBuf);
      onProgress?.(80);
      const wavBlob = encodeAudioBufferToWav(audioBuffer);
      onProgress?.(100);
      return wavBlob;
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  async function processLocalVideoWebm(file, { bitrate = 1200000, maxHeight = 720, signal, onProgress }) {
    if (!global.MediaRecorder) throw new Error("MediaRecorder is not supported in this browser.");
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.src = url;
    video.muted = true;
    video.playsInline = true;

    try {
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error("Could not decode video file in this browser."));
      });

      const scale = video.videoHeight > maxHeight ? maxHeight / video.videoHeight : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(2, Math.round((video.videoWidth || 640) * scale));
      canvas.height = Math.max(2, Math.round((video.videoHeight || 360) * scale));
      const ctx = canvas.getContext("2d");

      const canvasStream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const recorder = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: bitrate });
      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
        recorder.onerror = (e) => reject(e.error || new Error("Video recording failed."));
      });

      let rafId = null;
      const drawFrame = () => {
        if (signal?.aborted) {
          video.pause();
          if (recorder.state !== "inactive") recorder.stop();
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        if (video.duration > 0) {
          onProgress?.(Math.min(96, Math.round((video.currentTime / video.duration) * 95)));
        }
        if (!video.ended && !video.paused) {
          rafId = requestAnimationFrame(drawFrame);
        }
      };

      video.onended = () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (recorder.state !== "inactive") recorder.stop();
      };

      recorder.start(250);
      await video.play();
      drawFrame();

      const blob = await donePromise;
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      onProgress?.(100);
      return blob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const DEFAULT_MEDIA_API_URL = "http://127.0.0.1:3000";

  const MEDIA_QUALITIES = [
    { id: "best", label: "Best Quality (MP4)", ext: "mp4", group: "video" },
    { id: "1080p", label: "1080p Full HD (MP4)", ext: "mp4", group: "video" },
    { id: "720p", label: "720p HD (MP4)", ext: "mp4", group: "video" },
    { id: "480p", label: "480p SD (MP4)", ext: "mp4", group: "video" },
    { id: "360p", label: "360p Compact (MP4)", ext: "mp4", group: "video" },
    { id: "audio", label: "Audio Only (MP3)", ext: "mp3", group: "audio" }
  ];

  function getMediaApiEndpoint(customEndpoint) {
    const raw =
      (customEndpoint !== undefined ? customEndpoint : "") ||
      (typeof localStorage !== "undefined" ? localStorage.getItem(HISTORY_KEYS.mediaEndpoint) : "") ||
      DEFAULT_MEDIA_API_URL;
    return String(raw || DEFAULT_MEDIA_API_URL).trim().replace(/\/+$/, "");
  }

  function detectVideoPlatform(rawUrl) {
    try {
      const parsed = new URL(String(rawUrl || "").trim());
      if (!/^https?:$/i.test(parsed.protocol)) return null;
      const host = parsed.hostname.toLowerCase();
      if (host.includes("youtube.com") || host === "youtu.be") return "youtube";
      if (host.includes("instagram.com")) return "instagram";
    } catch (_) {
      return null;
    }
    return null;
  }

  function extractSupportedVideoUrls(text) {
    const matches = String(text || "").match(/https?:\/\/[^\s<>"'`)\]]+/gi) || [];
    const seen = new Set();
    const out = [];
    for (const raw of matches) {
      const cleaned = raw.replace(/[.,!?;:]+$/, "");
      if (seen.has(cleaned)) continue;
      if (detectVideoPlatform(cleaned)) {
        seen.add(cleaned);
        out.push(cleaned);
      }
    }
    return out;
  }

  function formatMediaDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
    const total = Math.floor(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${mins}:${String(secs).padStart(2, "0")}`;
  }

  function buildApiFormats(info) {
    const rawRes = Array.isArray(info?.formats)
      ? [...new Set(info.formats.map((f) => f?.resolution).filter(Boolean))]
      : [];
    return {
      video: MEDIA_QUALITIES.filter((q) => q.group === "video").map((q) => ({
        ...q,
        detected: rawRes.length > 0 ? `${q.label} · [${rawRes.slice(-4).join(", ")}]` : q.label
      })),
      audio: MEDIA_QUALITIES.filter((q) => q.group === "audio"),
      images: info?.thumbnail ? [{ id: "thumb", label: "PNG/JPG · Video Thumbnail", ext: "jpg" }] : []
    };
  }

  async function extractApiError(response, fallback) {
    try {
      const data = await response.json();
      return data?.error?.message || data?.message || fallback;
    } catch (_) {
      return fallback;
    }
  }

  async function checkMediaApiHealth(baseUrl, signal) {
    const endpoint = getMediaApiEndpoint(baseUrl);
    try {
      const res = await fetch(`${endpoint}/health`, { signal });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        return { online: false, ok: false, endpoint, label: `API error (HTTP ${res.status})` };
      }
      const ytAvail = Boolean(data?.tools?.ytdlp?.available);
      const ytVer = data?.tools?.ytdlp?.version || "";
      const ffAvail = Boolean(data?.tools?.ffmpeg?.available);
      const label = ytAvail
        ? `Ready (yt-dlp ${ytVer}${ffAvail ? " + ffmpeg" : ""})`
        : "yt-dlp unavailable";
      return { online: true, ok: data.status === "ok", endpoint, ytdlpAvailable: ytAvail, ffmpegAvailable: ffAvail, label };
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      return { online: false, ok: false, endpoint, label: `API offline (${endpoint})` };
    }
  }

  async function previewMediaUrl(url, baseUrl, signal) {
    const cleanUrl = (url || "").trim();
    const endpoint = getMediaApiEndpoint(baseUrl);
    const res = await fetch(`${endpoint}/api/preview?url=${encodeURIComponent(cleanUrl)}`, { signal });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const p = data?.preview;
    if (!p) return null;
    return {
      partial: true,
      isApiMedia: true,
      platform: p.platform || detectVideoPlatform(cleanUrl),
      title: p.title || "Loading title...",
      uploader: p.uploader || "",
      durationSeconds: p.durationSeconds ?? null,
      duration: p.durationSeconds ? formatMediaDuration(p.durationSeconds) : "Loading…",
      thumbnail: p.thumbnail || "",
      webpageUrl: p.webpageUrl || cleanUrl,
      formatsSummary: "Loading available formats & duration…",
      formats: buildApiFormats(p)
    };
  }

  async function fetchMediaInfo(url, baseUrl, signal) {
    const cleanUrl = (url || "").trim();
    if (!cleanUrl) throw new Error("Please enter a YouTube or Instagram URL.");
    const endpoint = getMediaApiEndpoint(baseUrl);
    let res;
    try {
      res = await fetch(`${endpoint}/api/info`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({ url: cleanUrl })
      });
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      throw new Error(
        `Cannot reach Video Downloader API at ${endpoint}. Start video-downloader-api on http://127.0.0.1:3000 and try again.`
      );
    }
    if (!res.ok) {
      throw new Error(await extractApiError(res, `Media API returned HTTP ${res.status}`));
    }
    const info = await res.json();
    const resolutions = Array.isArray(info.formats)
      ? [...new Set(info.formats.map((f) => f?.resolution).filter(Boolean))]
      : [];
    return {
      partial: false,
      isApiMedia: true,
      platform: info.platform || detectVideoPlatform(cleanUrl),
      id: info.id || null,
      title: info.title || "Untitled Video",
      uploader: info.uploader || "",
      durationSeconds: info.durationSeconds ?? null,
      duration: info.durationSeconds ? formatMediaDuration(info.durationSeconds) : "Ready",
      thumbnail: info.thumbnail || "",
      webpageUrl: info.webpageUrl || cleanUrl,
      formatsSummary:
        resolutions.length > 0
          ? `Detected formats: ${resolutions.slice(-6).join(", ")}`
          : "Ready to download with selected quality.",
      rawFormats: info.formats || [],
      formats: buildApiFormats(info)
    };
  }

  async function inspectMediaUrl(url, backendEndpoint, signal) {
    const cleanUrl = (url || "").trim();
    if (!cleanUrl) throw new Error("Please enter a valid media URL.");
    const platform = detectVideoPlatform(cleanUrl);
    if (platform || (backendEndpoint && backendEndpoint.trim())) {
      return fetchMediaInfo(cleanUrl, backendEndpoint, signal);
    }
    const parsed = new URL(cleanUrl);
    const filename = parsed.pathname.split("/").filter(Boolean).pop() || parsed.hostname;
    const isDirectMedia = /\.(mp4|webm|mov|mp3|wav|ogg|m4a|png|jpg|jpeg|webp)$/i.test(parsed.pathname);
    return {
      title: decodeURIComponent(filename),
      duration: isDirectMedia ? "Direct File" : "Requires Compliant Backend",
      thumbnail: /\.(png|jpg|jpeg|webp)$/i.test(parsed.pathname) ? cleanUrl : "",
      directUrl: isDirectMedia ? cleanUrl : "",
      isDirectMedia,
      formats: {
        video: [
          { id: "mp4-1080", label: "MP4 · 1080p HD", ext: "mp4" },
          { id: "mp4-720", label: "MP4 · 720p", ext: "mp4" },
          { id: "webm-480", label: "WebM · 480p", ext: "webm" }
        ],
        audio: [
          { id: "mp3-320", label: "MP3 · 320 kbps", ext: "mp3" },
          { id: "m4a-192", label: "M4A · 192 kbps", ext: "m4a" },
          { id: "wav-lossless", label: "WAV · Lossless", ext: "wav" }
        ],
        images: [
          { id: "png-orig", label: "PNG · Original", ext: "png" },
          { id: "jpg-high", label: "JPG · High Quality", ext: "jpg" },
          { id: "webp-opt", label: "WebP · Optimized", ext: "webp" }
        ]
      }
    };
  }

  async function downloadFromMediaApi(
    url,
    { quality = "720p", mode = "stream", baseUrl, title = "video", signal, onProgress } = {}
  ) {
    const cleanUrl = (url || "").trim();
    if (!cleanUrl) throw new Error("Please enter a valid video URL.");
    const endpoint = getMediaApiEndpoint(baseUrl);

    if (mode === "save") {
      const res = await fetch(`${endpoint}/api/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({ url: cleanUrl, quality, mode: "save" })
      });
      if (!res.ok) {
        throw new Error(await extractApiError(res, `Download failed (HTTP ${res.status})`));
      }
      const data = await res.json();
      onProgress?.(100);
      return data;
    }

    const query = new URLSearchParams({ url: cleanUrl, quality, mode: "stream" });
    const res = await fetch(`${endpoint}/api/download?${query.toString()}`, { signal });
    if (!res.ok) {
      throw new Error(await extractApiError(res, `Download failed (HTTP ${res.status})`));
    }

    const disp = res.headers.get("content-disposition");
    const dispMatch = disp ? /filename="?([^";\r\n]+)"?/i.exec(disp) : null;
    const ext = quality === "audio" ? "mp3" : "mp4";
    const safeTitle = String(title || "video").replace(/[\\/:*?"<>|\r\n]+/g, "_").trim() || "video";
    const filename = dispMatch ? dispMatch[1] : `${safeTitle}.${ext}`;

    const totalBytes = Number(res.headers.get("content-length") || 0);
    let blob;
    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        if (signal && signal.aborted) {
          await reader.cancel().catch(() => {});
          throw new DOMException("Aborted", "AbortError");
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.length;
          if (totalBytes > 0) {
            onProgress?.(Math.min(99, Math.max(15, Math.round((received / totalBytes) * 100))));
          }
        }
      }
      blob = new Blob(chunks, { type: res.headers.get("content-type") || (quality === "audio" ? "audio/mpeg" : "video/mp4") });
    } else {
      blob = await res.blob();
    }

    onProgress?.(100);
    triggerBlobDownload(blob, filename);
    return { mode: "stream", filename, sizeBytes: blob.size, quality };
  }

  function getPdfApiEndpoint(override) {
    const raw = (override !== undefined ? override : localStorage.getItem(HISTORY_KEYS.pdfEndpoint) || DEFAULT_PDF_API_URL).trim();
    return (raw || DEFAULT_PDF_API_URL).replace(/\/+$/, "");
  }

  async function checkPdfApiHealth(baseUrl, signal) {
    const endpoint = getPdfApiEndpoint(baseUrl);
    try {
      const res = await fetch(`${endpoint}/health`, { signal });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status !== "ok") {
        return { online: false, endpoint, label: `Browser Mode (API HTTP ${res.status})` };
      }
      return { online: true, endpoint, label: `API Connected (${endpoint})` };
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      return { online: false, endpoint, label: "Browser Mode (API offline — running locally)" };
    }
  }

  async function pdfApiFetch(baseUrl, path, { method = "GET", json, formData } = {}) {
    const endpoint = getPdfApiEndpoint(baseUrl);
    const opts = { method };
    if (formData) {
      opts.body = formData;
    } else if (json !== undefined) {
      opts.headers = { "Content-Type": "application/json" };
      opts.body = JSON.stringify(json);
    }
    const res = await fetch(`${endpoint}${path}`, opts);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.detail || `PDF API request failed (HTTP ${res.status})`);
    }
    return data;
  }

  function hexToPdfLibRgb(PDFLib, hex) {
    const raw = String(hex || "#111827").replace(/^#/, "");
    const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw.padEnd(6, "0");
    const r = parseInt(full.slice(0, 2), 16) / 255;
    const g = parseInt(full.slice(2, 4), 16) / 255;
    const b = parseInt(full.slice(4, 6), 16) / 255;
    return PDFLib.rgb(Number.isFinite(r) ? r : 0, Number.isFinite(g) ? g : 0, Number.isFinite(b) ? b : 0);
  }

  function resolvePdfLibFont(PDFLib, fontName) {
    const map = {
      helv: PDFLib.StandardFonts.Helvetica,
      hebo: PDFLib.StandardFonts.HelveticaBold,
      heit: PDFLib.StandardFonts.HelveticaOblique,
      tiro: PDFLib.StandardFonts.TimesRoman,
      tibo: PDFLib.StandardFonts.TimesRomanBold,
      cour: PDFLib.StandardFonts.Courier,
      cobo: PDFLib.StandardFonts.CourierBold
    };
    return map[fontName] || PDFLib.StandardFonts.Helvetica;
  }

  async function loadPdfJsFromBytes(bytes) {
    const pdfjsLib = await ensurePdfJs();
    const copy = new Uint8Array(bytes);
    const opts = window.location.protocol === "file:" ? { data: copy, disableWorker: true } : { data: copy };
    return pdfjsLib.getDocument(opts).promise;
  }

  async function createLocalSamplePdfBytes() {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.create();
    const helv = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    const helvBold = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);

    const p1 = doc.addPage([612, 792]);
    p1.drawText("Quarterly Project Report", { x: 72, y: 708, size: 24, font: helvBold, color: PDFLib.rgb(0.07, 0.11, 0.18) });
    p1.drawText("Status: DRAFT - Confidential Internal Review", { x: 72, y: 678, size: 12, font: helv, color: PDFLib.rgb(0.35, 0.4, 0.48) });
    p1.drawLine({ start: { x: 72, y: 664 }, end: { x: 540, y: 664 }, thickness: 1.2, color: PDFLib.rgb(0.82, 0.85, 0.9) });
    const lines = [
      "Welcome to the Edit PDF Workspace.",
      "",
      "You can edit this document directly:",
      "- Click any existing text line to edit or delete it",
      "- Switch to Click to Add Text to insert new text anywhere",
      "- Apply watermarks, highlights, find & replace, or rotate pages"
    ];
    lines.forEach((line, idx) => {
      if (line) {
        p1.drawText(line, { x: 72, y: 632 - idx * 20, size: 12, font: helv, color: PDFLib.rgb(0.15, 0.18, 0.24) });
      }
    });
    p1.drawRectangle({
      x: 72,
      y: 272,
      width: 468,
      height: 72,
      color: PDFLib.rgb(0.94, 0.97, 1.0),
      borderColor: PDFLib.rgb(0.23, 0.51, 0.96),
      borderWidth: 1
    });
    p1.drawText("Sample Secret Code: PROJ-2026-ALPHA", { x: 90, y: 304, size: 11, font: helvBold, color: PDFLib.rgb(0.12, 0.25, 0.55) });

    const p2 = doc.addPage([612, 792]);
    p2.drawText("Page 2 - Appendix & Notes", { x: 72, y: 708, size: 20, font: helvBold, color: PDFLib.rgb(0.07, 0.11, 0.18) });
    p2.drawText("Use the Pages tab to rotate, insert blank pages, or delete this page.", { x: 72, y: 672, size: 12, font: helv, color: PDFLib.rgb(0.25, 0.3, 0.38) });
    doc.setTitle("Sample PDF Document");
    return new Uint8Array(await doc.save());
  }

  async function createLocalBlankPdfBytes() {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.create();
    doc.addPage([612, 792]);
    doc.setTitle("Blank PDF");
    return new Uint8Array(await doc.save());
  }

  async function inspectLocalPdf(bytes, filename, historyDepth) {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.load(bytes);
    const pages = doc.getPages().map((pg, idx) => {
      const sz = pg.getSize();
      return {
        page_number: idx + 1,
        width: Number(sz.width.toFixed(2)),
        height: Number(sz.height.toFixed(2)),
        rotation: pg.getRotation().angle || 0
      };
    });
    return {
      doc_id: "local",
      filename: filename || "document.pdf",
      page_count: pages.length,
      size_bytes: bytes.byteLength,
      can_undo: historyDepth > 0,
      history_depth: historyDepth,
      metadata: {
        title: doc.getTitle() || "",
        author: doc.getAuthor() || "",
        subject: doc.getSubject() || ""
      },
      pages
    };
  }

  async function renderLocalPdfPageDataUrl(bytes, pageNumber, zoom = 1.4) {
    const pdf = await loadPdfJsFromBytes(bytes);
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: zoom });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    return { dataUrl: canvas.toDataURL("image/png"), canvas };
  }

  async function getLocalPageTextItems(bytes, pageNumber) {
    const pdfjsLib = await ensurePdfJs();
    const pdf = await loadPdfJsFromBytes(bytes);
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.0 });
    const content = await page.getTextContent();

    const rawItems = (content.items || [])
      .filter((it) => it.str && it.str.trim())
      .map((it) => {
        const tx = pdfjsLib.Util.transform(viewport.transform, it.transform);
        const fontSize = Math.max(6, Math.hypot(tx[0], tx[1]) || it.height || 12);
        const x = tx[4];
        const baselineY = tx[5];
        const w = Math.max(4, it.width || it.str.length * fontSize * 0.5);
        return {
          text: it.str,
          x0: x,
          y0: baselineY - fontSize * 0.88,
          x1: x + w,
          y1: baselineY + fontSize * 0.22,
          originX: x,
          originY: baselineY,
          font_size: Number(fontSize.toFixed(2))
        };
      })
      .sort((a, b) => (Math.abs(a.originY - b.originY) > 4 ? a.originY - b.originY : a.x0 - b.x0));

    const lines = [];
    for (const seg of rawItems) {
      const prev = lines[lines.length - 1];
      if (prev && Math.abs(seg.originY - prev.origin[1]) <= 4.5 && seg.x0 - prev.bbox[2] < 24) {
        const gap = seg.x0 - prev.bbox[2] > 2 ? " " : "";
        prev.text = `${prev.text}${gap}${seg.text}`.trim();
        prev.bbox = [
          Number(Math.min(prev.bbox[0], seg.x0).toFixed(2)),
          Number(Math.min(prev.bbox[1], seg.y0).toFixed(2)),
          Number(Math.max(prev.bbox[2], seg.x1).toFixed(2)),
          Number(Math.max(prev.bbox[3], seg.y1).toFixed(2))
        ];
      } else {
        lines.push({
          id: lines.length,
          text: seg.text.trim(),
          bbox: [Number(seg.x0.toFixed(2)), Number(seg.y0.toFixed(2)), Number(seg.x1.toFixed(2)), Number(seg.y1.toFixed(2))],
          origin: [Number(seg.originX.toFixed(2)), Number(seg.originY.toFixed(2))],
          font_size: seg.font_size,
          color: "#111827"
        });
      }
    }

    return {
      doc_id: "local",
      page: pageNumber,
      page_width: Number(viewport.width.toFixed(2)),
      page_height: Number(viewport.height.toFixed(2)),
      items: lines
    };
  }

  async function localAddText(bytes, payload) {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.load(bytes);
    const pg = doc.getPage((payload.page || 1) - 1);
    const { height } = pg.getSize();
    const font = await doc.embedFont(resolvePdfLibFont(PDFLib, payload.font_name));
    const size = Number(payload.font_size) || 14;
    const color = hexToPdfLibRgb(PDFLib, payload.color);
    const lines = String(payload.text || "").split("\n");
    lines.forEach((line, i) => {
      if (!line) return;
      pg.drawText(line, {
        x: Number(payload.x) || 72,
        y: height - ((Number(payload.y) || 72) + i * size * 1.25),
        size,
        font,
        color,
        rotate: PDFLib.degrees(-(Number(payload.rotation) || 0))
      });
    });
    return new Uint8Array(await doc.save());
  }

  async function localEditText(bytes, payload) {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.load(bytes);
    const pg = doc.getPage((payload.page || 1) - 1);
    const { height } = pg.getSize();
    const [x0, y0, x1, y1] = payload.bbox;
    let bgColor = PDFLib.rgb(1, 1, 1);
    if (payload.background_color && payload.background_color !== "auto") {
      bgColor = hexToPdfLibRgb(PDFLib, payload.background_color);
    } else {
      try {
        const { canvas } = await renderLocalPdfPageDataUrl(bytes, payload.page || 1, 1.0);
        const ctx = canvas.getContext("2d");
        const px = Math.max(0, Math.min(canvas.width - 1, Math.round(x0 - 2)));
        const py = Math.max(0, Math.min(canvas.height - 1, Math.round(y0 - 2)));
        const d = ctx.getImageData(px, py, 1, 1).data;
        bgColor = PDFLib.rgb(d[0] / 255, d[1] / 255, d[2] / 255);
      } catch (_) {
        bgColor = PDFLib.rgb(1, 1, 1);
      }
    }
    pg.drawRectangle({
      x: x0 - 1.5,
      y: height - y1 - 1.5,
      width: Math.max(4, x1 - x0 + 3),
      height: Math.max(4, y1 - y0 + 3),
      color: bgColor
    });
    if (payload.new_text) {
      const font = await doc.embedFont(resolvePdfLibFont(PDFLib, payload.font_name));
      const size = Number(payload.font_size) || Math.max(8, (y1 - y0) * 0.78);
      const baselineY = payload.origin_y ? height - payload.origin_y : height - (y1 - size * 0.18);
      pg.drawText(payload.new_text, {
        x: x0,
        y: baselineY,
        size,
        font,
        color: hexToPdfLibRgb(PDFLib, payload.color)
      });
    }
    return new Uint8Array(await doc.save());
  }

  async function localReplaceText(bytes, payload) {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.load(bytes);
    const total = doc.getPageCount();
    const targetPages = payload.page ? [payload.page] : Array.from({ length: total }, (_, i) => i + 1);
    let nextBytes = bytes;
    let count = 0;
    for (const pNum of targetPages) {
      const info = await getLocalPageTextItems(nextBytes, pNum);
      for (const item of info.items) {
        if (item.text.includes(payload.search)) {
          const updated = item.text.split(payload.search).join(payload.replace);
          nextBytes = await localEditText(nextBytes, {
            page: pNum,
            bbox: item.bbox,
            origin_y: item.origin[1],
            new_text: updated,
            font_size: payload.font_size || item.font_size,
            color: payload.color || item.color,
            font_name: "helv",
            background_color: "auto"
          });
          count += 1;
        }
      }
    }
    return { bytes: nextBytes, occurrences_replaced: count };
  }

  async function localWatermark(bytes, payload) {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.load(bytes);
    const font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
    const size = Number(payload.font_size) || 44;
    const color = hexToPdfLibRgb(PDFLib, payload.color);
    const opacity = Number(payload.opacity) || 0.25;
    const angle = Number(payload.angle) || 45;
    const textW = font.widthOfTextAtSize(payload.text, size);
    doc.getPages().forEach((pg) => {
      const { width, height } = pg.getSize();
      pg.drawText(payload.text, {
        x: width / 2 - textW * 0.35,
        y: height / 2 - size * 0.3,
        size,
        font,
        color,
        opacity,
        rotate: PDFLib.degrees(angle)
      });
    });
    return new Uint8Array(await doc.save());
  }

  async function localHighlightOrRedact(bytes, mode, payload) {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.load(bytes);
    const total = doc.getPageCount();
    const targetPages = payload.page ? [payload.page] : Array.from({ length: total }, (_, i) => i + 1);
    let matched = 0;
    for (const pNum of targetPages) {
      const info = await getLocalPageTextItems(bytes, pNum);
      const pg = doc.getPage(pNum - 1);
      const { height } = pg.getSize();
      for (const item of info.items) {
        if (payload.search && item.text.toLowerCase().includes(payload.search.toLowerCase())) {
          const [x0, y0, x1, y1] = item.bbox;
          pg.drawRectangle({
            x: x0,
            y: height - y1,
            width: Math.max(4, x1 - x0),
            height: Math.max(4, y1 - y0),
            color: hexToPdfLibRgb(PDFLib, mode === "redact" ? payload.fill_color || "#000000" : payload.color || "#fde047"),
            opacity: mode === "redact" ? 1 : 0.38
          });
          matched += 1;
        }
      }
    }
    if (!matched) {
      throw new Error(`No matches found for "${payload.search}".`);
    }
    return new Uint8Array(await doc.save());
  }

  async function localPageOp(bytes, op, payload) {
    const PDFLib = await ensurePdfLib();
    const doc = await PDFLib.PDFDocument.load(bytes);
    if (op === "rotate") {
      const indices = payload.pages ? payload.pages.map((p) => p - 1) : doc.getPageIndices();
      indices.forEach((idx) => {
        const pg = doc.getPage(idx);
        const cur = pg.getRotation().angle || 0;
        pg.setRotation(PDFLib.degrees((cur + (payload.angle || 90) + 360) % 360));
      });
    } else if (op === "blank") {
      const insertAt = payload.index ? Math.min(doc.getPageCount(), Math.max(0, payload.index - 1)) : doc.getPageCount();
      doc.insertPage(insertAt, [612, 792]);
    } else if (op === "delete") {
      const targets = [...new Set(payload.pages || [])].sort((a, b) => b - a);
      if (targets.length >= doc.getPageCount()) {
        throw new Error("Cannot delete all pages from a PDF.");
      }
      targets.forEach((p) => doc.removePage(p - 1));
    } else if (op === "metadata") {
      if (payload.title !== undefined) doc.setTitle(payload.title);
      if (payload.author !== undefined) doc.setAuthor(payload.author);
      if (payload.subject !== undefined) doc.setSubject(payload.subject);
    }
    return new Uint8Array(await doc.save());
  }

  async function localExtractAllText(bytes) {
    const text = await extractPdfText(new Blob([bytes], { type: "application/pdf" }));
    return { full_text: text };
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  global.ProductivityServices = {
    HISTORY_KEYS,
    DEFAULT_MEDIA_API_URL,
    DEFAULT_PDF_API_URL,
    MEDIA_QUALITIES,
    SUPPORTED_FORMATS,
    CONVERSION_TARGETS,
    loadExternalScript,
    formatBytes,
    formatMediaDuration,
    detectFormat,
    detectVideoPlatform,
    extractSupportedVideoUrls,
    getMediaApiEndpoint,
    checkMediaApiHealth,
    getPdfApiEndpoint,
    checkPdfApiHealth,
    pdfApiFetch,
    PdfLocalEngine: {
      createSampleBytes: createLocalSamplePdfBytes,
      createBlankBytes: createLocalBlankPdfBytes,
      inspect: inspectLocalPdf,
      renderPageDataUrl: renderLocalPdfPageDataUrl,
      getPageTextItems: getLocalPageTextItems,
      addText: localAddText,
      editText: localEditText,
      replaceText: localReplaceText,
      watermark: localWatermark,
      highlightOrRedact: localHighlightOrRedact,
      pageOp: localPageOp,
      extractText: localExtractAllText
    },
    previewMediaUrl,
    fetchMediaInfo,
    downloadFromMediaApi,
    estimateOutputSize,
    convertDocument,
    mergePdfs,
    splitPdf,
    compressPdf,
    getPdfPageCount,
    runOcr,
    extractAudioToWav,
    processLocalVideoWebm,
    inspectMediaUrl,
    triggerBlobDownload
  };
})(window);
