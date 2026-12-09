# SCANTY AI

SCANTY AI is a study assistant for typed questions and homework photos. Its tutor prompts support mathematics, science, BECE/JHS, and WASSCE/SHS study.

## Runtime choices

`npm start` runs `server.js`, the Express runtime. It serves the dashboard and retains the MongoDB-backed account, Premium, payment, and administrator routes.

`wrangler.jsonc` points to `src/index.js`, a Cloudflare Worker that serves the static assets and AI endpoints. The Worker does not implement the Express MongoDB, session, Premium, or payment APIs. Use the Express runtime when those features are required.

## OpenRouter model policy

The AI calls OpenRouter's Chat Completions API. The default model is `google/gemma-4-31b-it:free`, a free model that supports text and image input. `OPENROUTER_MODEL` may be set to `openrouter/free` or another model ID ending in `:free`; paid model IDs are rejected. If the selected free model returns a provider 502 or 503, SCANTY AI makes one fallback request through OpenRouter's free-model router. No paid model is used as a fallback.

The free-model router may choose a different model for each request. Successful responses include the actual model ID. Provider rate limits, unavailable free models, request IDs, and output truncation are surfaced for diagnosis. The response limit is 4,096 tokens; typed questions remain limited to 12,000 characters, with recent conversation context bounded separately.

## Express setup

Set these variables in the hosting environment:

- `OPENROUTER_API_KEY` — OpenRouter key stored as a server-side secret.
- `OPENROUTER_MODEL` — optional free model ID; defaults to `google/gemma-4-31b-it:free`.
- `MONGODB_URI` — MongoDB connection string.
- `SESSION_SECRET` — random value of at least 32 characters.
- `ADMIN_PASSWORD` — initial administrator password.
- `PORT` — optional hosting port.

Install dependencies and start the server:

```bash
npm install
npm start
```

## Cloudflare Worker setup

Set the API key as a Worker secret and deploy with Wrangler:

```bash
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler deploy
```

The free model is configured in `wrangler.jsonc`. Do not add a paid model ID or API key to source control.

## Checks

```bash
npm run check
node --test tests/openrouter.test.js
```
