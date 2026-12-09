
import express from "express";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();

const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp"
]);

const MODEL = process.env.OPENROUTER_MODEL || "openrouter/free";

app.disable("x-powered-by");
app.use(express.json({ limit: "7mb" }));
app.use(express.static(path.join(root, "public"), { extensions: ["html"] }));

function jsonError(res, status, error) {
  return res.status(status).json({ error });
}

function extractReply(data) {
  const content = data?.choices?.[0]?.message?.content;

  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .filter(part => part?.type === "text")
      .map(part => part.text || "")
      .join("\n")
      .trim();
  }

  return "";
}

function validateImage(dataUrl) {
  if (!dataUrl) return null;

  if (
    typeof dataUrl !== "string" ||
    dataUrl.length > MAX_IMAGE_BYTES * 1.4
  ) {
    throw new Error("Image is too large. Please upload an image under 5 MB.");
  }

  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/
  );

  if (!match || !ALLOWED_IMAGE_TYPES.has(match[1])) {
    throw new Error("Please upload a JPG, PNG or WEBP image.");
  }

  const size = Buffer.from(match[2], "base64").length;

  if (size > MAX_IMAGE_BYTES) {
    throw new Error("Image is over 5 MB. Please upload a smaller photo.");
  }

  return dataUrl;
}

async function solveWithOpenRouter({
  question,
  subject,
  level,
  imageDataUrl
}) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    const error = new Error(
      "The AI service is not configured yet. Add OPENROUTER_API_KEY to your hosting environment variables."
    );
    error.status = 503;
    throw error;
  }

  const prompt = [
    `Subject: ${subject || "General"}.`,
    `Learner level: ${level || "Explain for a beginner"}.`,
    question
      ? `Homework question:\n${question}`
      : "Please carefully read and solve the homework shown in the attached image.",
    "Teach the method, not only the final answer. Use numbered steps, define important terms, show calculations where relevant, and finish with a clearly labelled final answer. If the image or question is unclear, say exactly what needs clarification instead of guessing. If the question has multiple parts, answer each part separately. Keep the language suitable for the learner's level."
  ].join("\n\n");

  const content = [
    {
      type: "text",
      text: prompt
    }
  ];

  if (imageDataUrl) {
    content.push({
      type: "image_url",
      image_url: {
        url: imageDataUrl
      }
    });
  }

  const response = await fetch(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.APP_URL || "https://scanty-ai.com",
        "X-Title": "SCANTY AI"
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content:
              "You are SCANTY AI, a patient and accurate homework tutor for learners of all ages. Help students understand, not just copy answers. Be encouraging, precise, age-appropriate, and honest about uncertainty. Do not invent unreadable text from an image. Explain reasoning step by step and encourage independent practice."
          },
          {
            role: "user",
            content
          }
        ],
        max_tokens: 2200
      })
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error(
      "OpenRouter API error:",
      response.status,
      data?.error?.message || "Unknown provider error"
    );

    const error = new Error(
      response.status === 429
        ? "The AI service is busy or its usage limit has been reached. Please try again later."
        : "The AI service could not complete the request. Please check your OpenRouter configuration and try again."
    );

    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }

  const reply = extractReply(data);

  if (!reply) {
    const error = new Error(
      "The AI returned no readable answer. Please try again."
    );
    error.status = 502;
    throw error;
  }

  return reply;
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    name: "SCANTY AI",
    aiConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    provider: "OpenRouter",
    model: MODEL
  });
});

app.post(["/api/solve", "/api/chat"], async (req, res) => {
  const question =
    typeof req.body?.question === "string"
      ? req.body.question.trim()
      : typeof req.body?.message === "string"
        ? req.body.message.trim()
        : "";

  if (question.length > 12000) {
    return jsonError(
      res,
      400,
      "Your question is too long. Please keep it under 12,000 characters."
    );
  }

  try {
    const imageDataUrl = validateImage(req.body?.imageDataUrl);

    if (!question && !imageDataUrl) {
      return jsonError(
        res,
        400,
        "Type a question or upload a homework photo."
      );
    }

    const reply = await solveWithOpenRouter({
      question,
      subject: String(req.body?.subject || "General").slice(0, 80),
      level: String(
        req.body?.level || "Explain for a beginner"
      ).slice(0, 80),
      imageDataUrl
    });

    return res.json({ reply });
  } catch (error) {
    return jsonError(
      res,
      error.status || 400,
      error.message || "Unable to solve the question."
    );
  }
});

app.get("*splat", (_req, res) => {
  res.sendFile(path.join(root, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`SCANTY AI running on port ${PORT}`);
});
