import express from "express";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();

const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

app.disable("x-powered-by");
app.use(express.json({ limit: "7mb" }));
app.use(express.static(path.join(root, "public"), { extensions: ["html"] }));

function jsonError(res, status, error) {
  return res.status(status).json({ error });
}
function extractOutputText(data) {
  if (typeof data?.output_text === "string" && data.output_text.trim()) return data.output_text.trim();
  return (data?.output || [])
    .flatMap(item => item?.content || [])
    .filter(part => part?.type === "output_text" && typeof part.text === "string")
    .map(part => part.text)
    .join("\n")
    .trim();
}
function validateImage(dataUrl) {
  if (!dataUrl) return null;
  if (typeof dataUrl !== "string" || dataUrl.length > MAX_IMAGE_BYTES * 1.4) {
    throw new Error("Image is too large. Please upload an image under 5 MB.");
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match || !ALLOWED_IMAGE_TYPES.has(match[1])) {
    throw new Error("Please upload a JPG, PNG or WEBP image.");
  }
  const size = Buffer.from(match[2], "base64").length;
  if (size > MAX_IMAGE_BYTES) throw new Error("Image is over 5 MB. Please upload a smaller photo.");
  return dataUrl;
}
async function solveWithOpenAI({ question, subject, level, imageDataUrl }) {
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error("The AI service is not configured yet. Add OPENAI_API_KEY to your hosting environment variables.");
    error.status = 503;
    throw error;
  }
  const prompt = [
    `Subject: ${subject || "General"}.`,
    `Learner level: ${level || "Explain for a beginner"}.`,
    question ? `Homework question:\n${question}` : "Please carefully read and solve the homework shown in the attached image.",
    "Teach the method, not only the final answer. Use numbered steps, define important terms, show calculations where relevant, and finish with a clearly labelled final answer. If the image or question is unclear, say exactly what needs clarification instead of guessing. If the question has multiple parts, answer each part separately. Keep the language suitable for the learner's level."
  ].join("\n\n");

  const content = [{ type: "input_text", text: prompt }];
  if (imageDataUrl) content.push({ type: "input_image", image_url: imageDataUrl, detail: "high" });

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-6.1-sol",
      instructions: "You are SCANTY AI, a patient and accurate homework tutor for learners of all ages. Your goal is to help students understand. Be encouraging, precise, age-appropriate, and honest about uncertainty. Do not invent unreadable text from an image. Explain reasoning step by step and encourage the learner to try a similar problem independently.",
      input: [{ role: "user", content }],
      max_output_tokens: 2200
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("OpenAI Responses API error:", response.status, data?.error?.message || "Unknown provider error");
    const error = new Error(response.status === 429
      ? "The AI service is busy or its usage limit has been reached. Please try again later."
      : "The AI service could not complete the request. Please check the API configuration and try again.");
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  const reply = extractOutputText(data);
  if (!reply) {
    const error = new Error("The AI returned no readable answer. Please try again.");
    error.status = 502;
    throw error;
  }
  return reply;
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    name: "SCANTY AI",
    aiConfigured: Boolean(process.env.OPENAI_API_KEY),
    model: process.env.OPENAI_MODEL || "gpt-6.1-sol"
  });
});

app.post(["/api/solve", "/api/chat"], async (req, res) => {
  const question = typeof req.body?.question === "string"
    ? req.body.question.trim()
    : typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (question.length > 12000) return jsonError(res, 400, "Your question is too long. Please keep it under 12,000 characters.");
  let imageDataUrl;
  try {
    imageDataUrl = validateImage(req.body?.imageDataUrl);
    if (!question && !imageDataUrl) return jsonError(res, 400, "Type a question or upload a homework photo.");
    const reply = await solveWithOpenAI({
      question,
      subject: String(req.body?.subject || "General").slice(0, 80),
      level: String(req.body?.level || "Explain for a beginner").slice(0, 80),
      imageDataUrl
    });
    return res.json({ reply });
  } catch (error) {
    return jsonError(res, error.status || 400, error.message || "Unable to solve the question.");
  }
});

app.get("*splat", (_req, res) => {
  res.sendFile(path.join(root, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`SCANTY AI running on port ${PORT}`);
});
