
import express from "express";
import dotenv from "dotenv";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { MongoClient, ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import session from "express-session";
import MongoStore from "connect-mongo";
import { rateLimit } from "express-rate-limit";

dotenv.config();

const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DB_NAME = process.env.MONGODB_DB || "scanty_ai";
const MODEL = process.env.OPENROUTER_MODEL || "openrouter/free";

const PREMIUM_PRICE = 100;
const PREMIUM_DAYS = 30;
const ADMIN_EMAIL = "scantyads@gmail.com";
const MOMO_NUMBER = "0538573022";
const MOMO_NAME = "Queenstar Ofori";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp"
]);

let mongoClient;
let db;
let mongoReady = false;

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "7mb" }));
app.use(express.static(path.join(root, "public"), { extensions: ["html"] }));

function jsonError(res, status, error) {
  return res.status(status).json({ error });
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function safeUser(user) {
  if (!user) return null;

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    premiumUntil: user.premiumUntil || null,
    premiumActive:
      user.role === "admin" ||
      Boolean(user.premiumUntil && new Date(user.premiumUntil) > new Date())
  };
}

function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));

  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing.");
  }

  mongoClient = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 12000,
    maxPoolSize: 10
  });

  await mongoClient.connect();
  db = mongoClient.db(DB_NAME);

  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("payments").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("payments").createIndex({ status: 1, createdAt: -1 }),
    db.collection("sessions").createIndex(
      { expires: 1 },
      { expireAfterSeconds: 0 }
    )
  ]);

  mongoReady = true;
  console.log(`MongoDB connected: ${DB_NAME}`);
}

function requireDatabase(req, res, next) {
  if (!mongoReady || !db) {
    return jsonError(res, 503, "The account database is temporarily unavailable.");
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.session?.userId) {
    return jsonError(res, 401, "Please sign in to continue.");
  }
  next();
}

async function loadUser(req, res, next) {
  try {
    if (!req.session?.userId) {
      req.user = null;
      return next();
    }

    req.user = await db.collection("users").findOne({
      _id: new ObjectId(req.session.userId)
    });

    if (!req.user) {
      req.session.destroy(() => {});
      return jsonError(res, 401, "Your session has expired. Please sign in again.");
    }

    next();
  } catch {
    jsonError(res, 401, "Please sign in again.");
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return jsonError(res, 403, "Administrator access is required.");
  }
  next();
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please wait and try again." }
});

const paymentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many payment submissions. Please try again later." }
});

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

  if (Buffer.from(match[2], "base64").length > MAX_IMAGE_BYTES) {
    throw new Error("Image is over 5 MB. Please upload a smaller photo.");
  }

  return dataUrl;
}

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

async function solveWithOpenRouter({
  question,
  subject,
  level,
  imageDataUrl
}) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    const error = new Error(
      "The AI service is not configured. Add OPENROUTER_API_KEY to your hosting environment."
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
    "Teach the method, not only the final answer. Use numbered steps, define important terms, show calculations where relevant, and finish with a clearly labelled final answer. If the image or question is unclear, say exactly what needs clarification instead of guessing. Answer each part separately."
  ].join("\n\n");

  const content = [{ type: "text", text: prompt }];

  if (imageDataUrl) {
    content.push({
      type: "image_url",
      image_url: { url: imageDataUrl }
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
              "You are SCANTY AI, a patient and accurate homework tutor. Help students understand, not just copy answers. Be encouraging, precise, age-appropriate, and honest about uncertainty."
          },
          { role: "user", content }
        ],
        max_tokens: 2200
      })
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error(
      "OpenRouter error:",
      response.status,
      data?.error?.message || "Unknown provider error"
    );

    const error = new Error(
      response.status === 429
        ? "The AI service is busy or its usage limit has been reached."
        : "The AI service could not complete the request. Please try again."
    );

    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }

  const reply = extractReply(data);

  if (!reply) {
    const error = new Error("The AI returned no readable answer.");
    error.status = 502;
    throw error;
  }

  return reply;
}

// Session cookies are HttpOnly and secure in production.
// MongoDB stores sessions so they survive server restarts.
app.use(
  session({
    name: "scanty_ai_session",
    secret: process.env.SESSION_SECRET || "",
    resave: false,
    saveUninitialized: false,
    rolling: true,
    store: process.env.MONGODB_URI
      ? MongoStore.create({
          mongoUrl: process.env.MONGODB_URI,
          dbName: DB_NAME,
          collectionName: "sessions",
          ttl: 60 * 60 * 24 * 7
        })
      : undefined,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);

// Reject cross-site browser submissions to API write routes.
app.use("/api", (req, res, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    return next();
  }

  const origin = req.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== req.get("host")) {
        return jsonError(res, 403, "Request origin is not allowed.");
      }
    } catch {
      return jsonError(res, 403, "Invalid request origin.");
    }
  }

  next();
});

app.use("/api", requireDatabase, loadUser);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    name: "SCANTY AI",
    aiConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    databaseConfigured: Boolean(process.env.MONGODB_URI),
    databaseConnected: mongoReady,
    provider: "OpenRouter",
    model: MODEL
  });
});

// Current account
app.get("/api/auth/me", (req, res) => {
  res.json({ user: safeUser(req.user) });
});

// Student registration
app.post("/api/auth/register", authLimiter, async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim().slice(0, 70);
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");

    if (name.length < 2) {
      return jsonError(res, 400, "Enter your name.");
    }

    if (!validEmail(email)) {
      return jsonError(res, 400, "Enter a valid email address.");
    }

    if (password.length < 10 || password.length > 100) {
      return jsonError(res, 400, "Password must be between 10 and 100 characters.");
    }

    const existing = await db.collection("users").findOne({ email });
    if (existing) {
      return jsonError(res, 409, "An account with this email already exists.");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = {
      name,
      email,
      passwordHash,
      role: "student",
      premiumUntil: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection("users").insertOne(user);

    await new Promise((resolve, reject) => {
      req.session.regenerate(err => err ? reject(err) : resolve());
    });

    req.session.userId = String(result.insertedId);

    res.status(201).json({
      user: safeUser({ ...user, _id: result.insertedId })
    });
  } catch (error) {
    if (error?.code === 11000) {
      return jsonError(res, 409, "An account with this email already exists.");
    }
    console.error("Registration error:", error);
    jsonError(res, 500, "Could not create your account.");
  }
});

// Login
app.post("/api/auth/login", authLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");

    const user = await db.collection("users").findOne({ email });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return jsonError(res, 401, "Incorrect email or password.");
    }

    await new Promise((resolve, reject) => {
      req.session.regenerate(err => err ? reject(err) : resolve());
    });

    req.session.userId = String(user._id);

    res.json({ user: safeUser(user) });
  } catch (error) {
    console.error("Login error:", error);
    jsonError(res, 500, "Could not sign in.");
  }
});

// Logout
app.post("/api/auth/logout", requireAuth, (req, res) => {
  req.session.destroy(error => {
    if (error) return jsonError(res, 500, "Could not sign out.");

    res.clearCookie("scanty_ai_session", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax"
    });

    res.json({ ok: true });
  });
});

// One-time admin bootstrap.
// Requires the allowlisted email and ADMIN_BOOTSTRAP_SECRET.
// It only works while no admin account exists.
app.post("/api/admin/bootstrap", authLimiter, async (req, res) => {
  try {
    const configuredSecret = process.env.ADMIN_BOOTSTRAP_SECRET;
    const suppliedSecret = String(req.body?.bootstrapSecret || "");
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");
    const name = String(req.body?.name || "SCANTY AI Admin").trim().slice(0, 70);

    if (!configuredSecret || configuredSecret.length < 32) {
      return jsonError(res, 503, "Admin setup is not configured on the server.");
    }

    if (!constantTimeEqual(suppliedSecret, configuredSecret)) {
      return jsonError(res, 403, "Invalid administrator setup secret.");
    }

    if (email !== ADMIN_EMAIL) {
      return jsonError(res, 403, "This email is not authorised for administrator setup.");
    }

    if (password.length < 12 || password.length > 100) {
      return jsonError(res, 400, "Admin password must be at least 12 characters.");
    }

    const admins = await db.collection("users").countDocuments({ role: "admin" });
    if (admins > 0) {
      return jsonError(res, 409, "Administrator setup has already been completed.");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await db.collection("users").updateOne(
      { email: ADMIN_EMAIL, role: { $ne: "admin" } },
      {
        $set: {
          name,
          email: ADMIN_EMAIL,
          passwordHash,
          role: "admin",
          updatedAt: new Date()
        },
        $setOnInsert: {
          createdAt: new Date(),
          premiumUntil: null
        }
      },
      { upsert: true }
    );

    const user = await db.collection("users").findOne({ email: ADMIN_EMAIL });

    await new Promise((resolve, reject) => {
      req.session.regenerate(err => err ? reject(err) : resolve());
    });

    req.session.userId = String(user._id);

    res.status(201).json({
      ok: true,
      message: "Administrator account created.",
      user: safeUser(user)
    });
  } catch (error) {
    console.error("Admin bootstrap error:", error);
    jsonError(res, 500, "Could not complete administrator setup.");
  }
});

// Premium plan information
app.get("/api/premium/info", (_req, res) => {
  res.json({
    price: PREMIUM_PRICE,
    currency: "GHS",
    durationDays: PREMIUM_DAYS,
    paymentMethod: "MTN Mobile Money",
    momoNumber: MOMO_NUMBER,
    accountName: MOMO_NAME,
    instructions: "Make the payment, then submit your transaction reference for manual verification."
  });
});

// Student submits payment for manual review
app.post("/api/premium/request", requireAuth, paymentLimiter, async (req, res) => {
  try {
    const reference = String(req.body?.reference || "").trim();
    const senderName = String(req.body?.senderName || "").trim().slice(0, 100);
    const senderNumber = String(req.body?.senderNumber || "").trim().slice(0, 30);

    if (reference.length < 4 || reference.length > 100) {
      return jsonError(res, 400, "Enter a valid MoMo transaction reference.");
    }

    if (senderName.length < 2 || senderNumber.length < 7) {
      return jsonError(res, 400, "Enter the sender name and MoMo number.");
    }

    const pending = await db.collection("payments").findOne({
      userId: req.user._id,
      status: "pending"
    });

    if (pending) {
      return jsonError(res, 409, "You already have a payment waiting for review.");
    }

    const payment = {
      userId: req.user._id,
      userEmail: req.user.email,
      userName: req.user.name,
      amount: PREMIUM_PRICE,
      currency: "GHS",
      method: "MTN Mobile Money",
      recipientNumber: MOMO_NUMBER,
      recipientName: MOMO_NAME,
      senderName,
      senderNumber,
      reference,
      status: "pending",
      createdAt: new Date(),
      reviewedAt: null,
      reviewedBy: null,
      subscriptionStart: null,
      subscriptionEnd: null
    };

    const result = await db.collection("payments").insertOne(payment);

    res.status(201).json({
      ok: true,
      message: "Payment request submitted. Premium will only activate after admin approval.",
      payment: {
        id: String(result.insertedId),
        status: "pending",
        amount: PREMIUM_PRICE,
        currency: "GHS"
      }
    });
  } catch (error) {
    console.error("Payment request error:", error);
    jsonError(res, 500, "Could not submit your payment request.");
  }
});

// Student payment history
app.get("/api/premium/my-payments", requireAuth, async (req, res) => {
  const payments = await db.collection("payments")
    .find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(30)
    .toArray();

  res.json({
    payments: payments.map(p => ({
      id: String(p._id),
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      reference: p.reference,
      createdAt: p.createdAt,
      reviewedAt: p.reviewedAt,
      subscriptionEnd: p.subscriptionEnd
    }))
  });
});

// Admin: list payment requests
app.get("/api/admin/payments", requireAuth, requireAdmin, async (_req, res) => {
  const payments = await db.collection("payments")
    .find({})
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();

  res.json({
    payments: payments.map(p => ({
      id: String(p._id),
      userId: String(p.userId),
      userName: p.userName,
      userEmail: p.userEmail,
      senderName: p.senderName,
      senderNumber: p.senderNumber,
      reference: p.reference,
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      createdAt: p.createdAt,
      reviewedAt: p.reviewedAt,
      subscriptionEnd: p.subscriptionEnd
    }))
  });
});

// Admin: approve or reject a payment.
// Approval activates 30 days from approval time.
app.post("/api/admin/payments/:id/review", requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return jsonError(res, 400, "Invalid payment request.");
    }

    const decision = String(req.body?.decision || "");
    const note = String(req.body?.note || "").trim().slice(0, 300);

    if (!["approve", "reject"].includes(decision)) {
      return jsonError(res, 400, "Choose approve or reject.");
    }

    const paymentId = new ObjectId(req.params.id);
    const payment = await db.collection("payments").findOne({
      _id: paymentId,
      status: "pending"
    });

    if (!payment) {
      return jsonError(res, 404, "Pending payment request not found.");
    }

    const now = new Date();
    const end = new Date(now.getTime() + PREMIUM_DAYS * 24 * 60 * 60 * 1000);
    const newStatus = decision === "approve" ? "approved" : "rejected";

    const update = await db.collection("payments").updateOne(
      { _id: paymentId, status: "pending" },
      {
        $set: {
          status: newStatus,
          reviewedAt: now,
          reviewedBy: req.user.email,
          reviewNote: note,
          subscriptionStart: decision === "approve" ? now : null,
          subscriptionEnd: decision === "approve" ? end : null
        }
      }
    );

    if (!update.modifiedCount) {
      return jsonError(res, 409, "This payment has already been reviewed.");
    }

    if (decision === "approve") {
      await db.collection("users").updateOne(
        { _id: payment.userId },
        {
          $set: {
            premiumUntil: end,
            updatedAt: now
          }
        }
      );
    }

    res.json({
      ok: true,
      message: decision === "approve"
        ? "Payment approved. Premium activated for 30 days."
        : "Payment rejected.",
      subscriptionEnd: decision === "approve" ? end : null
    });
  } catch (error) {
    console.error("Payment review error:", error);
    jsonError(res, 500, "Could not review this payment.");
  }
});

// Admin: revoke Premium access
app.post("/api/admin/users/:id/revoke-premium", requireAuth, requireAdmin, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return jsonError(res, 400, "Invalid user.");
  }

  const result = await db.collection("users").updateOne(
    { _id: new ObjectId(req.params.id), role: "student" },
    { $set: { premiumUntil: null, updatedAt: new Date() } }
  );

  if (!result.modifiedCount) {
    return jsonError(res, 404, "Student account not found.");
  }

  res.json({ ok: true, message: "Premium access revoked." });
});

// Keep the existing AI endpoints working
app.post(["/api/solve", "/api/chat"], async (req, res) => {
  const question =
    typeof req.body?.question === "string"
      ? req.body.question.trim()
      : typeof req.body?.message === "string"
        ? req.body.message.trim()
        : "";

  if (question.length > 12000) {
    return jsonError(res, 400, "Your question is too long. Keep it under 12,000 characters.");
  }

  try {
    const imageDataUrl = validateImage(req.body?.imageDataUrl);

    if (!question && !imageDataUrl) {
      return jsonError(res, 400, "Type a question or upload a homework photo.");
    }

    const reply = await solveWithOpenRouter({
      question,
      subject: String(req.body?.subject || "General").slice(0, 80),
      level: String(req.body?.level || "Explain for a beginner").slice(0, 80),
      imageDataUrl
    });

    res.json({ reply });
  } catch (error) {
    jsonError(res, error.status || 400, error.message || "Unable to solve the question.");
  }
});

app.get("*splat", (_req, res) => {
  res.sendFile(path.join(root, "public", "index.html"));
});

async function start() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET must be set to a random value of at least 32 characters.");
  }

  await connectDatabase();

  app.listen(PORT, () => {
    console.log(`SCANTY AI running on port ${PORT}`);
  });
}

start().catch(error => {
  console.error("SCANTY AI startup failed:", error.message);
  process.exit(1);
});
