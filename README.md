# SCANTY AI

SCANTY AI is a mobile-first AI homework helper for learners at every level. Students can ask a question by typing or uploading a photo and receive a step-by-step explanation.

## Included in this MVP

- Colorful, responsive homework-solving website
- Subject and learner-level selection
- Text questions and JPG / PNG / WEBP photo questions
- OpenAI Responses API integration (API key stays server-side)
- Step-by-step tutoring instructions
- Recent-question history stored locally in the student's browser
- Free and Premium plan presentation (Premium checkout is not enabled yet)
- Express server runtime and Cloudflare Workers runtime
- Health endpoint at `/api/health`

## Run with Node.js

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Put your OpenAI API key in `.env` as `OPENAI_API_KEY`.
4. Install and run:

```bash
npm install
cp .env.example .env
# Edit .env and add your API key
npm start
```

Open `http://localhost:3000`.

Run syntax checks with:

```bash
npm run check
```

## Deploy to Cloudflare Workers

The project includes `wrangler.jsonc`.

```bash
npm install
npx wrangler secret put OPENAI_API_KEY
# Paste the secret when prompted
npx wrangler deploy
```

The model is configured as `gpt-6.1-sol` in `wrangler.jsonc`. You can change `OPENAI_MODEL` in the Worker variables if needed.

## Deploy to a Node host

Set these environment variables in your hosting dashboard:

- `OPENAI_API_KEY` — required; store it as a secret, never in frontend code or Git.
- `OPENAI_MODEL` — optional; defaults to `gpt-6.1-sol`.
- `PORT` — usually supplied by the host.

Build command: `npm install`  
Start command: `npm start`

## Important scope notes

This is the first working homework-solver release. It does not yet include account registration, cloud-synced student history, administrator tools, or payment processing. The Premium page is a preview only; do not advertise paid subscriptions until a payment provider, verified payment webhooks, database, and subscription entitlements have been implemented.

The current question history is saved in the student's browser only. Clearing browser data will remove that local history.

## Security

- Never commit `.env` or paste the API key into client-side JavaScript.
- Configure `OPENAI_API_KEY` as a hosting secret.
- The server validates image types and limits uploads to 5 MB.
- The browser does not receive the API key.
