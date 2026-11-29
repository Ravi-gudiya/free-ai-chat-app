# My AI — Personal AI Chat App

A fast, zero-dependency AI chat web app that runs on **GitHub Pages** and connects to **your own hidden AI API proxy** (Cloudflare Worker) so visitors can chat directly without seeing or entering any API keys.

## Live Website Setup (Your Own Free API Proxy)

1. **Deploy the Cloudflare Worker (`cloudflare-worker/worker.js`):**
   - Sign in to [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Create Worker** (free tier: 100,000 requests/day).
   - Paste the contents of `cloudflare-worker/worker.js` into `worker.js` and click **Deploy**.
   - Go to Worker **Settings → Variables and Secrets** and add:
     - `GEMINI_API_KEY` = your free key from [Google AI Studio](https://aistudio.google.com/apikey)
     - *(Optional)* `GROQ_API_KEY` = your free key from [Groq Console](https://console.groq.com/keys) for ultra-fast fallback
     - *(Optional)* `ALLOWED_ORIGIN` = `https://ravi-gudiya.github.io`
2. **Connect the Worker URL to the Frontend:**
   - Copy your Worker URL (e.g. `https://my-ai-api.<subdomain>.workers.dev`).
   - Paste it into `DEFAULT_CUSTOM_API_URL` at the top of `providers.js` and commit to GitHub.
   - Everyone visiting your GitHub Pages site can now chat immediately with zero setup.

## Other Supported Modes (in ⚙ Settings)

- **My Own API** — Your deployed Cloudflare Worker or any custom backend endpoint
- **Google Gemini / Groq / OpenRouter (`:free`)** — Direct browser calls with your own API key
- **In-Browser AI (WebGPU)** — Runs open-source LLMs locally in Chrome/Edge with zero API key
- **Ollama** — Connect to a local Ollama server (`http://localhost:11434`)
