import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import {
  DEFAULT_FREE_MODEL,
  FREE_ROUTER_MODEL,
  MAX_HISTORY_CHARS,
  MAX_OUTPUT_TOKENS,
  TUTOR_SYSTEM_PROMPT,
  askOpenRouter,
  buildTutorMessages,
  resolveFreeModel,
  sanitizeHistory
} from "../src/openrouter.js";

const apiKey = "test-key-never-printed";

function providerResponse(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", ...headers }
  });
}

function answer(model = DEFAULT_FREE_MODEL, finishReason = "stop") {
  return {
    id: "test-request-id",
    model,
    choices: [{ message: { content: "\(x = 4\)" }, finish_reason: finishReason }],
    usage: { prompt_tokens: 12, completion_tokens: 8 }
  };
}

test("accepts only the free router or explicitly free model IDs", () => {
  assert.equal(resolveFreeModel(undefined), DEFAULT_FREE_MODEL);
  assert.equal(resolveFreeModel(" openrouter/free "), FREE_ROUTER_MODEL);
  assert.equal(resolveFreeModel("google/gemma-4-31b-it:free"), DEFAULT_FREE_MODEL);
  assert.throws(() => resolveFreeModel("openai/gpt-4o"), { code: "NON_FREE_MODEL_BLOCKED" });
  assert.throws(() => resolveFreeModel("google/gemma-4-31b-it"), { code: "NON_FREE_MODEL_BLOCKED" });
});

test("tutor prompt asks for step-by-step reasoning and readable LaTeX", () => {
  assert.match(TUTOR_SYSTEM_PROMPT, /show each substitution and calculation/i);
  assert.match(TUTOR_SYSTEM_PROMPT, /BECE\/JHS and WASSCE\/SHS/i);
  assert.match(TUTOR_SYSTEM_PROMPT, /state what is missing/i);
  assert.ok(TUTOR_SYSTEM_PROMPT.includes("\\("));
});

test("restores exam-mode guidance without presenting generated questions as official", () => {
  const expectations = [
    ["WASSCE exam preparation", /WASSCE\/SHS level/],
    ["BECE exam preparation", /BECE\/JHS level/],
    ["Past-question practice", /never claim it is official/],
    ["Mock examination", /Let the student attempt it before revealing answers/]
  ];
  for (const [mode, expectation] of expectations) {
    const messages = buildTutorMessages({ question: "Help me practise.", mode });
    assert.match(messages[1].content, expectation);
  }
});

test("bounds conversation history and excludes saved API failure notices", () => {
  const history = [
    { role: "user", content: "Earlier question" },
    { role: "assistant", content: "The free AI service is rate-limited right now." },
    ...Array.from({ length: 12 }, (_, index) => ({
      role: index % 2 ? "assistant" : "user",
      content: `Message ${index}: ${"x".repeat(900)}`
    }))
  ];
  const clean = sanitizeHistory(history);
  assert.ok(clean.length <= 10);
  assert.ok(clean.reduce((sum, item) => sum + item.content.length, 0) <= MAX_HISTORY_CHARS);
  assert.ok(clean.every(item => !item.content.startsWith("The free AI service")));
  assert.equal(clean.at(-1).content.startsWith("Message 11"), true);
});

test("builds tutor context with subject, level, mode, and a prior image", () => {
  const image = "data:image/png;base64,AAAA";
  const messages = buildTutorMessages({
    question: "Explain why the answer is 4.",
    subject: "Mathematics",
    level: "BECE / JHS",
    mode: "Homework help",
    history: [{ role: "user", content: "Here is my diagram", image }],
    validateImage: value => value
  });
  assert.equal(messages[0].role, "system");
  assert.match(messages[1].content, /Subject: Mathematics/);
  assert.match(messages[1].content, /Learner level: BECE \/ JHS/);
  assert.ok(Array.isArray(messages[2].content));
  assert.equal(messages[2].content[1].image_url.url, image);
  assert.match(messages.at(-1).content[0].text, /Current question/);
});

test("sends the configured free model and reports the provider's actual model", async () => {
  let requestBody;
  let authorization;
  const result = await askOpenRouter({
    apiKey,
    configuredModel: DEFAULT_FREE_MODEL,
    messages: [{ role: "user", content: "2 + 2?" }],
    fetchImpl: async (_url, init) => {
      requestBody = JSON.parse(init.body);
      authorization = init.headers.Authorization;
      return providerResponse(answer("google/gemma-4-31b-it:free"));
    }
  });
  assert.equal(requestBody.model, DEFAULT_FREE_MODEL);
  assert.equal(requestBody.max_tokens, MAX_OUTPUT_TOKENS);
  assert.equal(authorization, `Bearer ${apiKey}`);
  assert.equal(result.model, "google/gemma-4-31b-it:free");
  assert.equal(result.fallback, false);
  assert.equal(result.incomplete, false);
});

test("fails over once to the free router after a selected free model returns 503", async () => {
  const requestedModels = [];
  const result = await askOpenRouter({
    apiKey,
    configuredModel: DEFAULT_FREE_MODEL,
    messages: [{ role: "user", content: "Explain photosynthesis." }],
    fetchImpl: async (_url, init) => {
      const request = JSON.parse(init.body);
      requestedModels.push(request.model);
      if (requestedModels.length === 1) {
        return providerResponse({ error: { code: 503, message: "provider unavailable" } }, 503);
      }
      return providerResponse(answer("meta-llama/llama-4-scout:free"));
    }
  });
  assert.deepEqual(requestedModels, [DEFAULT_FREE_MODEL, FREE_ROUTER_MODEL]);
  assert.equal(result.model, "meta-llama/llama-4-scout:free");
  assert.equal(result.fallback, true);
});

test("recognizes provider errors embedded in an HTTP 200 body and fails over only to free routing", async () => {
  const requestedModels = [];
  const result = await askOpenRouter({
    apiKey,
    configuredModel: DEFAULT_FREE_MODEL,
    messages: [{ role: "user", content: "Balance this equation." }],
    fetchImpl: async (_url, init) => {
      const request = JSON.parse(init.body);
      requestedModels.push(request.model);
      if (requestedModels.length === 1) {
        return providerResponse({ error: { code: 503, message: "upstream unavailable" } });
      }
      return providerResponse(answer("google/gemma-4-31b-it:free"));
    }
  });
  assert.deepEqual(requestedModels, [DEFAULT_FREE_MODEL, FREE_ROUTER_MODEL]);
  assert.equal(result.fallback, true);
});

test("surfaces rate limits and Retry-After without retrying the provider", async () => {
  let requests = 0;
  await assert.rejects(
    askOpenRouter({
      apiKey,
      configuredModel: DEFAULT_FREE_MODEL,
      messages: [{ role: "user", content: "Solve this." }],
      fetchImpl: async () => {
        requests++;
        return providerResponse({ error: { code: 429, message: "rate limited" } }, 429, { "retry-after": "27" });
      }
    }),
    error => error.status === 429 && error.retryAfterSeconds === 27 && /27 seconds/.test(error.message)
  );
  assert.equal(requests, 1);
});

test("marks length-limited responses as incomplete", async () => {
  const result = await askOpenRouter({
    apiKey,
    configuredModel: DEFAULT_FREE_MODEL,
    messages: [{ role: "user", content: "Show all steps." }],
    fetchImpl: async () => providerResponse(answer(DEFAULT_FREE_MODEL, "length"))
  });
  assert.equal(result.incomplete, true);
  assert.equal(result.finishReason, "length");
});

test("does not claim an actual routed model when OpenRouter omits model metadata", async () => {
  const payload = answer(FREE_ROUTER_MODEL);
  delete payload.model;
  const result = await askOpenRouter({
    apiKey,
    configuredModel: FREE_ROUTER_MODEL,
    messages: [{ role: "user", content: "What is a force?" }],
    fetchImpl: async () => providerResponse(payload)
  });
  assert.equal(result.model, null);
});

test("Worker chat endpoint returns actual model and incomplete/fallback metadata", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => providerResponse(answer("google/gemma-4-31b-it:free", "length"));
    const response = await worker.fetch(
      new Request("https://scanty.test/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "Solve 2x + 3 = 11 step by step.", subject: "Mathematics", level: "BECE / JHS" })
      }),
      { OPENROUTER_API_KEY: apiKey, OPENROUTER_MODEL: DEFAULT_FREE_MODEL }
    );
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.model, "google/gemma-4-31b-it:free");
    assert.equal(body.incomplete, true);
    assert.equal(body.fallback, false);
    assert.match(body.reply, /x = 4/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Worker endpoint builds context for mathematics, science, BECE, WASSCE, and a harder problem", async () => {
  const originalFetch = globalThis.fetch;
  const upstreamRequests = [];
  const scenarios = [
    { subject: "Mathematics", level: "BECE / JHS", mode: "Homework help", question: "Solve 2x + 3 = 11 step by step." },
    { subject: "Integrated Science", level: "BECE / JHS", mode: "BECE exam preparation", question: "Explain how evaporation and condensation form rain." },
    { subject: "Physics", level: "WASSCE / SHS", mode: "WASSCE exam preparation", question: "Calculate the acceleration of a 0.20 kg object under a 4 N force." },
    { subject: "Chemistry", level: "WASSCE / SHS", mode: "Past-question practice", question: "Explain how to determine the limiting reagent in a difficult stoichiometry problem." },
    { subject: "Biology", level: "WASSCE / SHS", mode: "Mock examination", question: "Compare aerobic and anaerobic respiration, including energy yield." }
  ];

  try {
    globalThis.fetch = async (_url, init) => {
      upstreamRequests.push(JSON.parse(init.body));
      return providerResponse(answer("google/gemma-4-31b-it:free"));
    };

    for (const scenario of scenarios) {
      const response = await worker.fetch(
        new Request("https://scanty.test/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(scenario)
        }),
        { OPENROUTER_API_KEY: apiKey, OPENROUTER_MODEL: DEFAULT_FREE_MODEL }
      );
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.model, "google/gemma-4-31b-it:free");
      assert.equal(body.fallback, false);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(upstreamRequests.length, scenarios.length);
  scenarios.forEach((scenario, index) => {
    const request = upstreamRequests[index];
    assert.equal(request.model, DEFAULT_FREE_MODEL);
    assert.match(request.messages[1].content, new RegExp(`Subject: ${scenario.subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    assert.ok(request.messages[1].content.includes(`Learner level: ${scenario.level}.`));
    assert.ok(request.messages[1].content.includes(`Study mode: ${scenario.mode}.`));
    assert.ok(request.messages.at(-1).content[0].text.includes(scenario.question));
  });
});
