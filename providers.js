(function (global) {
  "use strict";

  // Paste your deployed Cloudflare Worker URL here so all visitors can chat immediately without entering any key:
  const DEFAULT_CUSTOM_API_URL = "";

  const PROVIDER_CONFIG = {
    custom: {
      name: "My AI",
      badge: "AI",
      requiresKey: false,
      infoHtml:
        'Connects to <strong>your own Cloudflare Worker API</strong> (from <code>cloudflare-worker/worker.js</code>) so your API keys stay hidden on the server and visitors can chat directly.',
      models: [{ id: "default", label: "Fast Assistant" }]
    },
    webllm: {
      name: "In-Browser AI",
      badge: "Free • Local",
      requiresKey: false,
      infoHtml:
        'Runs 100% free inside your browser using <strong>WebGPU</strong> — no API key or server needed. ' +
        'The first load downloads model weights and caches them locally. Requires Chrome/Edge 113+ with WebGPU.',
      models: [
        { id: "SmolLM2-360M-Instruct-q4f16_1-MLC", label: "SmolLM2 360M (Fastest, ~250MB)" },
        { id: "Llama-3.2-1B-Instruct-q4f16_1-MLC", label: "Llama 3.2 1B (Balanced, ~700MB)" },
        { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", label: "Qwen 2.5 1.5B (Smart, ~1GB)" }
      ]
    },
    gemini: {
      name: "Google Gemini",
      badge: "Free Tier",
      requiresKey: true,
      infoHtml:
        'Get a free API key from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>. ' +
        'Free tier includes generous daily requests for Flash models.',
      models: [
        { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (Recommended • Free)" },
        { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (Fastest • Free)" },
        { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash (Free)" },
        { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (Free)" }
      ]
    },
    groq: {
      name: "Groq",
      badge: "Free Tier",
      requiresKey: true,
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      infoHtml:
        'Get a free API key from <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer">Groq Console</a>. ' +
        'Ultra-fast inference with free daily rate limits.',
      models: [
        { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile" },
        { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant" },
        { id: "gemma2-9b-it", label: "Gemma 2 9B IT" }
      ]
    },
    openrouter: {
      name: "OpenRouter",
      badge: "Free Models",
      requiresKey: true,
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      infoHtml:
        'Get a free API key from <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer">OpenRouter</a>. ' +
        'Select any <code>:free</code> model to chat at zero cost.',
      models: [
        { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B Instruct (:free)" },
        { id: "google/gemma-3-27b-it:free", label: "Gemma 3 27B IT (:free)" },
        { id: "deepseek/deepseek-r1:free", label: "DeepSeek R1 (:free)" }
      ]
    },
    ollama: {
      name: "Ollama",
      badge: "Local • Free",
      requiresKey: false,
      infoHtml:
        'Runs free on your own computer via <a href="https://ollama.com" target="_blank" rel="noopener noreferrer">Ollama</a>. ' +
        'If calling from a browser, start Ollama with <code>OLLAMA_ORIGINS=*</code>.',
      models: [
        { id: "llama3.2", label: "llama3.2" },
        { id: "qwen2.5", label: "qwen2.5" },
        { id: "gemma3", label: "gemma3" }
      ]
    },
    demo: {
      name: "Demo Mode",
      badge: "Offline",
      requiresKey: false,
      infoHtml:
        'Offline preview mode so you can test the chat UI immediately. Switch to <strong>In-Browser AI (WebGPU)</strong>, ' +
        '<strong>Google Gemini</strong>, <strong>Groq</strong>, or <strong>OpenRouter</strong> anytime for real free AI responses.',
      models: [{ id: "offline-preview", label: "Offline Preview" }]
    }
  };

  let webllmEngine = null;
  let loadedWebllmModel = null;

  async function readSseLines(response, onDataLine, signal) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      if (signal && signal.aborted) {
        await reader.cancel();
        throw new DOMException("Aborted", "AbortError");
      }
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line) onDataLine(line);
      }
    }
    if (buffer.trim()) onDataLine(buffer.trim());
  }

  async function extractHttpError(response) {
    let message = `HTTP ${response.status}`;
    try {
      const data = await response.json();
      const entry = Array.isArray(data) ? data[0] : data;
      message = entry?.error?.message || entry?.message || message;
    } catch (_) {
      // keep default status text
    }
    const err = new Error(message);
    err.status = response.status;
    return err;
  }

  function buildOpenAiMessages(messages, systemPrompt) {
    const formatted = [];
    if (systemPrompt && systemPrompt.trim()) {
      formatted.push({ role: "system", content: systemPrompt.trim() });
    }
    for (const msg of messages) {
      formatted.push({ role: msg.role, content: msg.content });
    }
    return formatted;
  }

  async function streamOpenAICompatible({ endpoint, apiKey, model, messages, systemPrompt, temperature, extraHeaders, signal, onToken }) {
    if (!apiKey) {
      throw new Error("Please add your free API key in Settings.");
    }

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(extraHeaders || {})
    };

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify({
        model,
        messages: buildOpenAiMessages(messages, systemPrompt),
        temperature,
        stream: true
      })
    });

    if (!response.ok) throw await extractHttpError(response);

    let fullText = "";
    await readSseLines(
      response,
      (line) => {
        if (!line.startsWith("data:")) return;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") return;
        try {
          const json = JSON.parse(payload);
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            onToken(delta, fullText);
          }
        } catch (_) {
          // ignore partial JSON frames
        }
      },
      signal
    );
    return fullText;
  }

  const DEPRECATED_GEMINI_MODELS = new Set([
    "gemini-2.0-flash",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite"
  ]);

  function normalizeGeminiModel(model) {
    if (!model || DEPRECATED_GEMINI_MODELS.has(model)) {
      return "gemini-3.8-flash";
    }
    return model;
  }

  function isTransientCapacityError(err) {
    if (!err || err.name === "AbortError") return false;
    if (err.isTimeout || err.status === 429 || err.status === 503 || err.status === 502) return true;
    return /high demand|overloaded|temporarily unavailable|try again later|quota|rate limit/i.test(err.message || "");
  }

  async function streamGeminiAttempt({ apiKey, activeModel, messages, systemPrompt, temperature, signal, onToken }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(activeModel)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
    const contents = messages.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }]
    }));

    const body = { contents };
    if (/^gemini-3\.[68]/i.test(activeModel)) {
      body.generationConfig = {
        maxOutputTokens: 8192,
        thinkingConfig: { thinkingLevel: "LOW" }
      };
    } else if (/^gemini-[34]/i.test(activeModel)) {
      body.generationConfig = { maxOutputTokens: 8192 };
    } else {
      body.generationConfig = { temperature, maxOutputTokens: 8192 };
    }
    if (systemPrompt && systemPrompt.trim()) {
      body.systemInstruction = { parts: [{ text: systemPrompt.trim() }] };
    }

    const attemptController = new AbortController();
    let timedOut = false;
    const onParentAbort = () => attemptController.abort();
    if (signal) {
      if (signal.aborted) attemptController.abort();
      else signal.addEventListener("abort", onParentAbort, { once: true });
    }
    const startTimeoutId = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, 10000);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: attemptController.signal,
        body: JSON.stringify(body)
      });

      if (!response.ok) throw await extractHttpError(response);

      let fullText = "";
      let lastFinishReason = "";
      let blockReason = "";

      const extractFromGeminiPayload = (json) => {
        if (json?.error?.message) {
          throw new Error(json.error.message);
        }
        if (json?.promptFeedback?.blockReason) {
          blockReason = json.promptFeedback.blockReason;
        }
        const candidate = json?.candidates?.[0];
        if (candidate?.finishReason) {
          lastFinishReason = candidate.finishReason;
        }
        const parts = candidate?.content?.parts || [];
        const chunk = parts
          .filter((p) => !p.thought && typeof p.text === "string")
          .map((p) => p.text)
          .join("");
        if (chunk) {
          clearTimeout(startTimeoutId);
          fullText += chunk;
          onToken(chunk, fullText);
        }
      };

      const contentType = (response.headers.get("content-type") || "").toLowerCase();
      if (contentType.includes("application/json")) {
        const json = await response.json();
        const items = Array.isArray(json) ? json : [json];
        for (const item of items) extractFromGeminiPayload(item);
      } else {
        await readSseLines(
          response,
          (line) => {
            if (!line.startsWith("data:")) return;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") return;
            try {
              extractFromGeminiPayload(JSON.parse(payload));
            } catch (parseErr) {
              if (!(parseErr instanceof SyntaxError)) {
                throw parseErr;
              }
            }
          },
          attemptController.signal
        );
      }

      if (!fullText) {
        const reason = blockReason || lastFinishReason;
        if (reason && reason !== "STOP") {
          throw new Error(`Gemini returned an empty response (reason: ${reason}).`);
        }
      }
      return fullText;
    } catch (err) {
      if (timedOut && (!signal || !signal.aborted)) {
        const timeoutErr = new Error(`${activeModel} took too long to respond.`);
        timeoutErr.isTimeout = true;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(startTimeoutId);
      if (signal) signal.removeEventListener("abort", onParentAbort);
    }
  }

  async function streamGemini({ apiKey, model, messages, systemPrompt, temperature, signal, onToken, onStatus }) {
    if (!apiKey) {
      throw new Error("Please add your free Google Gemini API key in Settings.");
    }

    const primary = normalizeGeminiModel(model);
    const fallbacks = PROVIDER_CONFIG.gemini.models.map((m) => m.id).filter((id) => id !== primary);
    const candidates = [primary, ...fallbacks];

    let primaryError = null;
    for (let i = 0; i < candidates.length; i += 1) {
      const activeModel = candidates[i];
      let emittedTokens = false;
      onStatus?.(i === 0 ? `Thinking with ${activeModel}...` : `Trying faster fallback ${activeModel}...`);
      try {
        return await streamGeminiAttempt({
          apiKey,
          activeModel,
          messages,
          systemPrompt,
          temperature,
          signal,
          onToken: (delta, fullText) => {
            emittedTokens = true;
            onToken(delta, fullText);
          }
        });
      } catch (err) {
        if (!primaryError) primaryError = err;
        const canFallback =
          !emittedTokens &&
          (isTransientCapacityError(err) || (activeModel !== primary && err?.status === 404));
        if (!canFallback) {
          throw err;
        }
      }
    }
    throw primaryError || new Error("All Gemini free models are currently busy. Please try again shortly.");
  }

  async function streamOllama({ baseUrl, model, messages, systemPrompt, temperature, signal, onToken }) {
    const cleanUrl = (baseUrl || "http://localhost:11434").replace(/\/+$/, "");
    const response = await fetch(`${cleanUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        model,
        messages: buildOpenAiMessages(messages, systemPrompt),
        options: { temperature },
        stream: true
      })
    });

    if (!response.ok) throw await extractHttpError(response);

    let fullText = "";
    await readSseLines(
      response,
      (line) => {
        try {
          const json = JSON.parse(line);
          const chunk = json.message?.content;
          if (chunk) {
            fullText += chunk;
            onToken(chunk, fullText);
          }
        } catch (_) {
          // ignore non-json line
        }
      },
      signal
    );
    return fullText;
  }

  async function streamWebLLM({ model, messages, systemPrompt, temperature, signal, onToken, onStatus, onModelProgress }) {
    const adapter = navigator.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
    if (!adapter) {
      throw new Error("WebGPU is not supported on this browser/device. Open in Chrome/Edge 113+ on desktop, or open ⚙ Settings to use a free Gemini/Groq API key.");
    }
    if (window.location.protocol === "file:") {
      throw new Error("In-Browser WebGPU AI requires serving over http://localhost (browser security blocks model cache on file://). Use Gemini/Groq on file://, or run a local static server.");
    }

    if (!webllmEngine || loadedWebllmModel !== model) {
      onStatus?.("Downloading & loading in-browser AI model (first time only)...");
      onModelProgress?.({ text: `Loading ${model}...`, progress: 0 });
      const webllm = await import("https://esm.run/@mlc-ai/web-llm");
      webllmEngine = await webllm.CreateMLCEngine(model, {
        initProgressCallback: (report) => {
          onModelProgress?.({
            text: report.text || "Downloading model...",
            progress: Math.round((report.progress || 0) * 100)
          });
        }
      });
      loadedWebllmModel = model;
      onModelProgress?.({ text: "Model ready", progress: 100, done: true });
    }

    const chunks = await webllmEngine.chat.completions.create({
      messages: buildOpenAiMessages(messages, systemPrompt),
      temperature,
      stream: true
    });

    let fullText = "";
    for await (const chunk of chunks) {
      if (signal && signal.aborted) {
        await webllmEngine.interruptGenerate();
        throw new DOMException("Aborted", "AbortError");
      }
      const delta = chunk.choices?.[0]?.delta?.content || "";
      if (delta) {
        fullText += delta;
        onToken(delta, fullText);
      }
    }
    return fullText;
  }

  async function streamDemo({ messages, signal, onToken }) {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content || "";
    const reply =
      `You are currently in **Offline Preview Mode**.\n\n` +
      `Your message was:\n> ${lastUserMsg.slice(0, 220)}${lastUserMsg.length > 220 ? "..." : ""}\n\n` +
      `### How to enable real Free AI (takes 30 seconds)\n` +
      `1. Click **Demo • Offline Preview** in the top bar (or the **⚙ Settings** button).\n` +
      `2. Pick any free option:\n` +
      `   - **Google Gemini (Free Tier)**: Paste a free key from \`aistudio.google.com/apikey\`\n` +
      `   - **Groq (Free Tier)**: Paste a free key from \`console.groq.com/keys\`\n` +
      `   - **OpenRouter (:free models)**: Paste a free key from \`openrouter.ai/keys\`\n` +
      `   - **In-Browser WebGPU AI**: Zero API key needed (works when served on \`localhost\`)\n\n` +
      `\`\`\`js\n// FreeChat AI supports markdown, code blocks, streaming & local chat history!\nconsole.log("Ready for free AI chat!");\n\`\`\``;

    const words = reply.split(/(\s+)/);
    let fullText = "";
    for (const token of words) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      fullText += token;
      onToken(token, fullText);
      await new Promise((r) => setTimeout(r, 18));
    }
    return fullText;
  }

  async function streamCustomApi({ endpoint, model, messages, systemPrompt, temperature, signal, onToken }) {
    const targetUrl = (endpoint || DEFAULT_CUSTOM_API_URL || "").trim();
    if (!targetUrl) {
      throw new Error(
        "Your backend API URL is not configured yet. Deploy cloudflare-worker/worker.js on Cloudflare (free) and paste your Worker URL in ⚙ Settings → Backend API URL."
      );
    }

    const response = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ model, messages, systemPrompt, temperature })
    });

    if (!response.ok) throw await extractHttpError(response);

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("application/json")) {
      const json = await response.json();
      if (json?.error) throw new Error(typeof json.error === "string" ? json.error : json.error.message || "API error");
      const text = json?.text || json?.reply || json?.response || json?.choices?.[0]?.message?.content || "";
      if (text) onToken(text, text);
      return text;
    }

    let fullText = "";
    await readSseLines(
      response,
      (line) => {
        if (!line.startsWith("data:")) return;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") return;
        try {
          const json = JSON.parse(payload);
          if (json?.error) {
            throw new Error(typeof json.error === "string" ? json.error : json.error.message || "Stream error");
          }
          const delta = json?.text ?? json?.choices?.[0]?.delta?.content ?? "";
          if (delta) {
            fullText += delta;
            onToken(delta, fullText);
          }
        } catch (parseErr) {
          if (!(parseErr instanceof SyntaxError)) throw parseErr;
        }
      },
      signal
    );
    return fullText;
  }

  async function fetchOllamaModels(baseUrl) {
    const cleanUrl = (baseUrl || "http://localhost:11434").replace(/\/+$/, "");
    const response = await fetch(`${cleanUrl}/api/tags`);
    if (!response.ok) throw await extractHttpError(response);
    const data = await response.json();
    return (data.models || []).map((m) => ({ id: m.name, label: m.name }));
  }

  async function streamChatResponse(options) {
    const { provider, model, customModel, customApiUrl, apiKeys, ollamaUrl, messages, systemPrompt, temperature, signal, onToken, onStatus, onModelProgress } = options;
    const chosenModel = (customModel && customModel.trim()) || model;

    if (provider === "custom") {
      return streamCustomApi({ endpoint: customApiUrl, model: chosenModel, messages, systemPrompt, temperature, signal, onToken });
    }
    if (provider === "webllm") {
      return streamWebLLM({ model: chosenModel, messages, systemPrompt, temperature, signal, onToken, onStatus, onModelProgress });
    }
    if (provider === "gemini") {
      return streamGemini({ apiKey: apiKeys.gemini, model: chosenModel, messages, systemPrompt, temperature, signal, onToken, onStatus });
    }
    if (provider === "groq") {
      return streamOpenAICompatible({
        endpoint: PROVIDER_CONFIG.groq.endpoint,
        apiKey: apiKeys.groq,
        model: chosenModel,
        messages,
        systemPrompt,
        temperature,
        signal,
        onToken
      });
    }
    if (provider === "openrouter") {
      return streamOpenAICompatible({
        endpoint: PROVIDER_CONFIG.openrouter.endpoint,
        apiKey: apiKeys.openrouter,
        model: chosenModel,
        messages,
        systemPrompt,
        temperature,
        extraHeaders: { "X-Title": "FreeChat AI" },
        signal,
        onToken
      });
    }
    if (provider === "ollama") {
      return streamOllama({ baseUrl: ollamaUrl, model: chosenModel, messages, systemPrompt, temperature, signal, onToken });
    }
    return streamDemo({ messages, signal, onToken });
  }

  global.FreeChatProviders = {
    PROVIDER_CONFIG,
    DEFAULT_CUSTOM_API_URL,
    normalizeGeminiModel,
    streamChatResponse,
    fetchOllamaModels
  };
})(window);
