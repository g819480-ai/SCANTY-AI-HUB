const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});

function outputText(data) {
  if (typeof data?.output_text === "string" && data.output_text.trim()) return data.output_text.trim();
  return (data?.output || []).flatMap(item => item?.content || [])
    .filter(part => part?.type === "output_text" && typeof part.text === "string")
    .map(part => part.text).join("\n").trim();
}

function validateImage(dataUrl) {
  if (!dataUrl) return null;
  if (typeof dataUrl !== "string" || dataUrl.length > 7_000_000) throw new Error("Image is too large. Please upload an image under 5 MB.");
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error("Please upload a JPG, PNG or WEBP image.");
  const size = Math.floor(match[2].length * 3 / 4);
  if (size > 5 * 1024 * 1024) throw new Error("Image is over 5 MB. Please upload a smaller photo.");
  return dataUrl;
}

async function solve(body, env) {
  if (!env.OPENAI_API_KEY) return json({ error: "The AI service is not configured. Add OPENAI_API_KEY as a Worker secret." }, 503);
  const question = typeof body?.question === "string" ? body.question.trim()
    : typeof body?.message === "string" ? body.message.trim() : "";
  if (question.length > 12000) return json({ error: "Your question is too long. Keep it under 12,000 characters." }, 400);
  let imageDataUrl;
  try { imageDataUrl = validateImage(body?.imageDataUrl); }
  catch (error) { return json({ error: error.message }, 400); }
  if (!question && !imageDataUrl) return json({ error: "Type a question or upload a homework photo." }, 400);

  const prompt = [
    `Subject: ${String(body?.subject || "General").slice(0, 80)}.`,
    `Learner level: ${String(body?.level || "Explain for a beginner").slice(0, 80)}.`,
    question ? `Homework question:\n${question}` : "Please carefully read and solve the homework shown in the attached image.",
    "Teach the method, not only the final answer. Use numbered steps, define important terms, show calculations where relevant, and finish with a clearly labelled final answer. If the image or question is unclear, say exactly what needs clarification instead of guessing. If there are multiple parts, answer each part separately. Keep the language suitable for the learner's level."
  ].join("\n\n");
  const content = [{ type: "input_text", text: prompt }];
  if (imageDataUrl) content.push({ type: "input_image", image_url: imageDataUrl, detail: "high" });

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.OPENAI_MODEL || "gpt-6.1-sol",
        instructions: "You are SCANTY AI, a patient and accurate homework tutor for learners of all ages. Help students understand, not just copy answers. Be encouraging, precise, age-appropriate, and honest about uncertainty. Do not invent unreadable text from an image. Explain reasoning step by step and encourage independent practice.",
        input: [{ role: "user", content }],
        max_output_tokens: 2200
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("OpenAI API error", response.status, data?.error?.message);
      return json({ error: response.status === 429
        ? "The AI service is busy or its usage limit has been reached. Please try again later."
        : "The AI service could not complete the request. Check the API configuration and try again." }, response.status === 429 ? 429 : 502);
    }
    const reply = outputText(data);
    return reply ? json({ reply }) : json({ error: "The AI returned no readable answer. Please try again." }, 502);
  } catch (error) {
    console.error("SCANTY AI request failed", error);
    return json({ error: "Could not reach the AI service. Please try again." }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return json({ ok: true, name: "SCANTY AI", runtime: "Cloudflare Workers", aiConfigured: Boolean(env.OPENAI_API_KEY), model: env.OPENAI_MODEL || "gpt-6.1-sol" });
    }
    if (url.pathname === "/api/solve" || url.pathname === "/api/chat") {
      if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 7_500_000) return json({ error: "Request is too large. Please use an image under 5 MB." }, 413);
      let body;
      try { body = await request.json(); }
      catch { return json({ error: "Invalid JSON request." }, 400); }
      return solve(body, env);
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "API route not found." }, 404);
    return env.ASSETS.fetch(request);
  }
};
