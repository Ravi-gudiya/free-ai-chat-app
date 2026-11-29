(function (global) {
  "use strict";

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInline(escapedText) {
    const codeTokens = [];
    let text = escapedText.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code class="inline-code">${code}</code>`);
      return `@@CODE_${idx}@@`;
    });

    text = text.replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

    text = text.replace(/@@CODE_(\d+)@@/g, (_, idx) => codeTokens[Number(idx)] || "");
    return text;
  }

  function renderTextBlocks(rawSegment) {
    const lines = rawSegment.split("\n");
    const html = [];
    let listType = null;
    let paragraph = [];

    const flushParagraph = () => {
      if (!paragraph.length) return;
      html.push(`<p>${formatInline(escapeHtml(paragraph.join("\n"))).replace(/\n/g, "<br>")}</p>`);
      paragraph = [];
    };

    const closeList = () => {
      if (!listType) return;
      html.push(`</${listType}>`);
      listType = null;
    };

    for (const line of lines) {
      const trimmed = line.trim();

      if (!trimmed) {
        flushParagraph();
        closeList();
        continue;
      }

      const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        flushParagraph();
        closeList();
        const level = headingMatch[1].length;
        html.push(`<h${level}>${formatInline(escapeHtml(headingMatch[2]))}</h${level}>`);
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        flushParagraph();
        closeList();
        html.push("<hr>");
        continue;
      }

      const quoteMatch = trimmed.match(/^>\s?(.*)$/);
      if (quoteMatch) {
        flushParagraph();
        closeList();
        html.push(`<blockquote>${formatInline(escapeHtml(quoteMatch[1]))}</blockquote>`);
        continue;
      }

      const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
      if (ulMatch) {
        flushParagraph();
        if (listType !== "ul") {
          closeList();
          listType = "ul";
          html.push("<ul>");
        }
        html.push(`<li>${formatInline(escapeHtml(ulMatch[1]))}</li>`);
        continue;
      }

      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        flushParagraph();
        if (listType !== "ol") {
          closeList();
          listType = "ol";
          html.push("<ol>");
        }
        html.push(`<li>${formatInline(escapeHtml(olMatch[1]))}</li>`);
        continue;
      }

      closeList();
      paragraph.push(line);
    }

    flushParagraph();
    closeList();
    return html.join("");
  }

  function buildCodeBlock(lang, code) {
    const safeLang = escapeHtml((lang || "text").trim() || "text");
    const safeCode = escapeHtml(code.replace(/\n$/, ""));
    return (
      `<div class="code-block">` +
      `<div class="code-block-header">` +
      `<span>${safeLang}</span>` +
      `<button type="button" class="copy-code-btn">Copy</button>` +
      `</div>` +
      `<pre><code>${safeCode}</code></pre>` +
      `</div>`
    );
  }

  /**
   * Renders safe Markdown into HTML for assistant messages.
   */
  function renderMarkdown(markdown) {
    if (!markdown) return "";

    const parts = [];
    const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;

    while ((match = fenceRegex.exec(markdown)) !== null) {
      if (match.index > lastIndex) {
        parts.push(renderTextBlocks(markdown.slice(lastIndex, match.index)));
      }
      parts.push(buildCodeBlock(match[1], match[2]));
      lastIndex = fenceRegex.lastIndex;
    }

    const remainder = markdown.slice(lastIndex);
    const unclosedFence = remainder.match(/```([a-zA-Z0-9_-]*)\n([\s\S]*)$/);
    if (unclosedFence) {
      const before = remainder.slice(0, unclosedFence.index);
      if (before) parts.push(renderTextBlocks(before));
      parts.push(buildCodeBlock(unclosedFence[1], unclosedFence[2]));
    } else if (remainder) {
      parts.push(renderTextBlocks(remainder));
    }

    return parts.join("");
  }

  global.FreeChatMarkdown = { renderMarkdown };
})(window);
