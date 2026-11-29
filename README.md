# FreeChat AI — Free AI Chat App

A fast, zero-dependency AI chat web app that runs **100% free** right from your browser. No Node.js, Python, or paid subscription required.

## How to Run

1. Open `index.html` directly in Chrome, Edge, or Firefox (double-click `index.html`).
2. *(Optional, for In-Browser WebGPU AI)*: Serve this folder over `http://localhost` (for example with VS Code **Live Server** or `npx serve` / `python -m http.server`).

## Free AI Modes Supported

Click the top bar model button or the **⚙ Settings** icon to switch modes anytime:

1. **Google Gemini (Free API Key)** — Get a free key at [Google AI Studio](https://aistudio.google.com/apikey) and use `gemini-3.8-flash` (or `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-4-hydrogen`). Works directly even when opening `index.html` as a local file.
2. **Groq (Free API Key)** — Get a free key at [Groq Console](https://console.groq.com/keys) for ultra-fast Llama 3.3 70B & Gemma 2.
3. **OpenRouter (`:free` models)** — Get a free key at [OpenRouter](https://openrouter.ai/keys) and select `:free` models like Llama 3.3 70B, Gemma 3 27B, or DeepSeek R1.
4. **In-Browser AI (WebGPU — Zero API Key)** — Runs open-source LLMs (`SmolLM2`, `Llama 3.2 1B`, `Qwen 2.5 1.5B`) completely locally inside your browser using WebGPU. *(Requires serving on `http://localhost` or `https://`)*
5. **Ollama (Local & Free)** — Connect to a local [Ollama](https://ollama.com) instance at `http://localhost:11434`.
6. **Offline Preview Mode** — Works immediately offline to test the UI, markdown, code blocks, and chat history.

## Features

- Streaming responses with **Stop** and **Regenerate** controls
- Safe Markdown rendering with syntax-framed code blocks and one-click **Copy**
- Multiple chat conversations saved in browser `localStorage` + search + JSON export
- File attachment support (`.txt`, `.md`, `.js`, `.py`, `.json`, etc.)
- Assistant personas (General, Coding Helper, Telugu & English Tutor, Creative Writer)
- Dark & Light theme toggle
