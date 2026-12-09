
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });

const MODEL = "openrouter/free";

function extractReply(data) {
  const content = data?.choices?.[0]?.message?.content;

  if (typeof content === "string") return content.trim();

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
    dataUrl.length > 7_000_000
  ) {
    throw new Error(
      "Image is too large. Please upload an image under 5 MB."
    );
  }

  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/
  );

  if (!match) {
    throw new Error("Please upload a JPG, PNG or WEBP image.");
  }

  const size = Buffer.from(match[2], "base64").length;

  if (size > 5 * 1024 * 1024) {
    throw new Error(
      "Image is over 5 MB. Please upload a smaller photo."
    );
  }

  return dataUrl;
}

async function solve(body, env) {
  if (!env.OPENROUTER_API_KEY) {
    return json(
      {
        error:
          "The AI service is not configured. Add OPENROUTER_API_KEY as a Worker secret."
      },
      503
    );
  }

  const question =
    typeof body?.question === "string"
      ? body.question.trim()
      : typeof body?.message === "string"
        ? body.message.trim()
        : "";

  if (question.length > 12000) {
    return json(
      {
        error: "Your question is too long. Keep it under 12,000 characters."
      },
      400
    );
  }

  let imageDataUrl;

  try {
    imageDataUrl = validateImage(body?.imageDataUrl);
  } catch (error) {
    return json({ error: error.message }, 400);
  }

  if (!question && !imageDataUrl) {
    return json(
      { error: "Type a question or upload a homework photo." },
      400
    );
  }

  const prompt = [
    `Subject: ${String(body?.subject || "General").slice(0, 80)}.`,
    `Learner level: ${String(body?.level || "Explain for a beginner").slice(0, 80)}.`,
    question
      ? `Homework question:\n${question}`
      : "Please carefully read and solve the homework shown in the attached image.",
    "Teach the method, not only the final answer. Use numbered steps, define important terms, show calculations where relevant, and finish with a clearly labelled final answer. If the image or question is unclear, say exactly what needs clarification instead of guessing. If there are multiple parts, answer each part separately. Keep the language suitable for the learner's level."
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
      image_url: { url: imageDataUrl }
    });
  }

  try {
    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": env.APP_URL || "https://scanty-ai.com",
          "X-Title": "SCANTY AI"
        },
        body: JSON.stringify({
          model: env.OPENROUTER_MODEL || MODEL,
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

    const data = await response.json();

    if (!response.ok) {
      console.error(
        "OpenRouter API error",
        response.status,
        data?.error?.message
      );

      return json(
        {
          error:
            response.status === 429
              ? "The AI service is busy or its usage limit has been reached. Please try again later."
              : "The AI service could not complete the request. Check the OpenRouter configuration and try again."
        },
        response.status === 429 ? 429 : 502
      );
    }

    const reply = extractReply(data);

    return reply
      ? json({ reply })
      : json(
          { error: "The AI returned no readable answer. Please try again." },
          502
        );
  } catch (error) {
    console.error("SCANTY AI request failed", error);

    return json(
      { error: "Could not reach the AI service. Please try again." },
      502
    );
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
        model: env.OPENROUTER_MODEL || MODEL
      });
    }

    if (
      url.pathname === "/api/solve" ||
      url.pathname === "/api/chat"
    ) {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405);
      }

      const length = Number(
        request.headers.get("content-length") || 0
      );

      if (length > 7_500_000) {
        return json(
          { error: "Request is too large. Please use an image under 5 MB." },
          413
        );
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
