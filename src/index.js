import {
  DEFAULT_FREE_MODEL,
  MAX_HISTORY_CHARS,
  buildTutorMessages,
  askOpenRouter,
  resolveFreeModel
} from "./openrouter.js";

const MAX_QUESTION_CHARS = 12000;
const MAX_REQUEST_BYTES = 7_500_000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });

function validateImage(dataUrl) {
  if (!dataUrl) return null;
  if (typeof dataUrl !== "string" || dataUrl.length > 7_000_000) {
    throw new Error("Image is too large. Please upload an image under 5 MB.");
  }

  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/
  );
  if (!match || match[2].length % 4 !== 0) {
    throw new Error("Please upload a JPG, PNG or WEBP image.");
  }

  const padding = match[2].endsWith("==") ? 2 : match[2].endsWith("=") ? 1 : 0;
  const size = Math.floor(match[2].length * 3 / 4) - padding;
  if (size > MAX_IMAGE_BYTES) {
    throw new Error("Image is over 5 MB. Please upload a smaller photo.");
  }
  return dataUrl;
}

function getConfiguredModel(env) {
  try {
    return resolveFreeModel(env.OPENROUTER_MODEL || DEFAULT_FREE_MODEL);
  } catch {
    return null;
  }
}

function errorResponse(error) {
  const status = Number(error?.status) || 502;
  const body = { error: error?.message || "The free AI service could not complete this request." };
  if (error?.retryAfterSeconds) body.retryAfterSeconds = error.retryAfterSeconds;
  if (error?.code) body.code = error.code;
  return json(body, status);
}

async function solve(body, env) {
  const question = typeof body?.question === "string"
    ? body.question.trim()
    : typeof body?.message === "string"
      ? body.message.trim()
      : "";

  if (question.length > MAX_QUESTION_CHARS) {
    return json({ error: "Your question is too long. Keep it under 12,000 characters." }, 400);
  }

  let imageDataUrl;
  try {
    imageDataUrl = validateImage(body?.imageDataUrl);
  } catch (error) {
    return json({ error: error.message }, 400);
  }

  if (!question && !imageDataUrl) {
    return json({ error: "Type a question or upload a homework photo." }, 400);
  }

  let messages;
  try {
    messages = buildTutorMessages({
      question,
      subject: body?.subject,
      level: body?.level,
      mode: body?.mode,
      history: body?.history,
      imageDataUrl,
      validateImage
    });
  } catch {
    return json({ error: "Conversation context could not be read. Please start a new message." }, 400);
  }

  try {
    const result = await askOpenRouter({
      apiKey: env.OPENROUTER_API_KEY,
      configuredModel: env.OPENROUTER_MODEL || DEFAULT_FREE_MODEL,
      messages
    });
    return json({
      reply: result.reply,
      model: result.model,
      fallback: result.fallback,
      incomplete: result.incomplete,
      finishReason: result.finishReason,
      requestId: result.requestId
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        name: "SCANTY AI",
        runtime: "Cloudflare Workers",
        aiConfigured: Boolean(env.OPENROUTER_API_KEY),
        provider: "OpenRouter",
        model: getConfiguredModel(env),
        modelConfigValid: Boolean(getConfiguredModel(env)),
        historyCharacterLimit: MAX_HISTORY_CHARS
      });
    }

    if (url.pathname === "/api/solve" || url.pathname === "/api/chat") {
      if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > MAX_REQUEST_BYTES) {
        return json({ error: "Request is too large. Please use an image under 5 MB." }, 413);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON request." }, 400);
      }
      return solve(body, env);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "API route not found." }, 404);
    }
    return env.ASSETS.fetch(request);
  }
};
