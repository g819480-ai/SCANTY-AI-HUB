"use strict";

const $ = selector => document.querySelector(selector);

const HISTORY_KEY = "scanty-ai-chat-history-v1";
const HISTORY_CONTEXT_CHARS = 6000;
const form = $("#chat-form");
const input = $("#message-input");
const messagesEl = $("#messages");
const welcome = $("#welcome");
const studySuggestions = $("#study-suggestions");
const historyEl = $("#chat-history");
const fileInput = $("#file-input");

let attachment = "";
let chats = loadChats();
let activeChatId = null;
let busy = false;
let recognition = null;
let currentAccount = null;
let authMode = "login";

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(saved) ? saved.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveChats() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(chats.slice(0, 40)));
  } catch {
    toast("This device could not save more chat history.");
  }
  renderHistory();
}

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
}

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function currentChat() {
  return chats.find(chat => chat.id === activeChatId);
}

function newChat() {
  activeChatId = null;
  messagesEl.replaceChildren();
  welcome.hidden = false;
  studySuggestions.hidden = false;
  input.value = "";
  resizeInput();
  clearAttachment();
  renderHistory();
  input.focus();
  closeSidebar();
}

function renderHistory(filter = "") {
  if (!historyEl) return;
  historyEl.replaceChildren();

  const list = chats.filter(chat =>
    String(chat.title || "").toLowerCase().includes(filter.toLowerCase())
  );

  if (!list.length) {
    const p = document.createElement("p");
    p.className = "history-empty";
    p.textContent = filter
      ? "No matching conversations."
      : "Your conversations will appear here.";
    historyEl.append(p);
    return;
  }

  list.forEach(chat => {
    const row = document.createElement("div");
    row.className = "history-entry";

    const open = document.createElement("button");
    open.type = "button";
    open.textContent = chat.title || "New conversation";
    open.className = chat.id === activeChatId ? "selected" : "";
    open.addEventListener("click", () => openChat(chat.id));

    const del = document.createElement("button");
    del.type = "button";
    del.className = "history-delete";
    del.textContent = "×";
    del.title = "Delete conversation";

    del.addEventListener("click", () => {
      chats = chats.filter(item => item.id !== chat.id);
      if (activeChatId === chat.id) {
        activeChatId = null;
        messagesEl.replaceChildren();
        welcome.hidden = false;
        studySuggestions.hidden = false;
      }
      saveChats();
    });

    row.append(open, del);
    historyEl.append(row);
  });
}

function openChat(id) {
  const chat = chats.find(item => item.id === id);
  if (!chat) return;

  activeChatId = id;
  welcome.hidden = true;
  studySuggestions.hidden = true;
  messagesEl.replaceChildren();

  (chat.messages || []).forEach(message => {
    addMessage(message.role, message.content, message.image || "", false, message);
  });

  renderHistory();
  closeSidebar();
}

function appendInlineMarkdown(parent, text) {
  const pattern = /(\*\*[^*]+\*\*|__.*?__|~~.*?~~|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.append(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    const token = match[0];
    let element;

    if (token.startsWith("**") || token.startsWith("__")) {
      element = document.createElement("strong");
      element.textContent = token.slice(2, -2);
    } else if (token.startsWith("~~")) {
      element = document.createElement("del");
      element.textContent = token.slice(2, -2);
    } else if (token.startsWith("`")) {
      element = document.createElement("code");
      element.textContent = token.slice(1, -1);
    } else {
      element = document.createElement("em");
      element.textContent = token.slice(1, -1);
    }

    parent.append(element);
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parent.append(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderMarkdown(container, content) {
  container.replaceChildren();

  const lines = String(content || "").replace(/\r/g, "").split("\n");
  let paragraph = [];
  let list = null;
  let codeLines = [];
  let inCode = false;
  let codeLanguage = "";

  function flushParagraph() {
    if (!paragraph.length) return;
    const p = document.createElement("p");
    appendInlineMarkdown(p, paragraph.join(" "));
    container.append(p);
    paragraph = [];
  }

  function closeList() {
    if (list) {
      container.append(list);
      list = null;
    }
  }

  function flushCode() {
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    if (codeLanguage) code.dataset.language = codeLanguage;
    code.textContent = codeLines.join("\n");
    pre.append(code);
    container.append(pre);
    codeLines = [];
    codeLanguage = "";
  }

  function isTableSeparator(line) {
    return /^[\s:|-]+$/.test(line.trim()) && line.includes("-");
  }

  function renderTable(startIndex) {
    const headers = lines[startIndex].trim().replace(/^\||\|$/g, "")
      .split("|").map(value => value.trim());

    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const tbody = document.createElement("tbody");
    const headerRow = document.createElement("tr");

    headers.forEach(value => {
      const th = document.createElement("th");
      appendInlineMarkdown(th, value);
      headerRow.append(th);
    });

    thead.append(headerRow);
    let index = startIndex + 2;

    while (index < lines.length && lines[index].includes("|")) {
      const values = lines[index].trim().replace(/^\||\|$/g, "")
        .split("|").map(value => value.trim());
      const row = document.createElement("tr");

      headers.forEach((_, columnIndex) => {
        const td = document.createElement("td");
        appendInlineMarkdown(td, values[columnIndex] || "");
        row.append(td);
      });

      tbody.append(row);
      index++;
    }

    table.append(thead, tbody);
    container.append(table);
    return index;
  }

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();

    if (trimmed.startsWith("```")) {
      flushParagraph();
      closeList();

      if (!inCode) {
        inCode = true;
        codeLanguage = trimmed.slice(3).trim();
      } else {
        inCode = false;
        flushCode();
      }
      continue;
    }

    if (inCode) {
      codeLines.push(lines[i]);
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      closeList();
      continue;
    }

    if (trimmed.includes("|") && i + 1 < lines.length &&
        isTableSeparator(lines[i + 1])) {
      flushParagraph();
      closeList();
      i = renderTable(i) - 1;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      flushParagraph();
      closeList();
      container.append(document.createElement("hr"));
      continue;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      closeList();
      const h = document.createElement("h" + heading[1].length);
      appendInlineMarkdown(h, heading[2]);
      container.append(h);
      continue;
    }

    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      closeList();
      const blockquote = document.createElement("blockquote");
      appendInlineMarkdown(blockquote, quote[1]);
      container.append(blockquote);
      continue;
    }

    const bullet = trimmed.match(/^[-*+]\s+(.+)$/);
    const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);

    if (bullet || numbered) {
      flushParagraph();
      const type = bullet ? "ul" : "ol";

      if (!list || list.tagName.toLowerCase() !== type) {
        closeList();
        list = document.createElement(type);
      }

      const li = document.createElement("li");
      appendInlineMarkdown(li, (bullet || numbered)[1]);
      list.append(li);
      continue;
    }

    closeList();
    paragraph.push(trimmed);
  }

  if (inCode) flushCode();
  flushParagraph();
  closeList();
}

function addMessage(role, content, image = "", actions = true, metadata = {}) {
  welcome.hidden = true;
  studySuggestions.hidden = true;

  const article = document.createElement("article");
  article.className = `message ${role === "assistant" ? "assistant" : "user"}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "assistant" ? "✦" : "S";

  const body = document.createElement("div");
  body.className = "message-body";

  const label = document.createElement("div");
  label.className = "message-role";
  label.textContent = role === "assistant" ? "SCANTY AI" : "You";

  const text = document.createElement("div");
  text.className = "message-text";
  renderMarkdown(text, content);
  if (typeof window.renderMathInElement === "function") {
    try {
      window.renderMathInElement(text, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\[", right: "\\]", display: true },
          { left: "\\(", right: "\\)", display: false },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false,
        trust: false
      });
    } catch {
      // A blocked CDN or malformed expression must not hide the plain-text answer.
    }
  }
  body.append(label);

  if (image) {
    const img = document.createElement("img");
    img.className = "message-image";
    img.src = image;
    img.alt = "Attached homework image";
    body.append(img);
  }

  body.append(text);

  if (role === "assistant" && metadata.incomplete) {
    const note = document.createElement("p");
    note.className = "answer-incomplete";
    note.textContent = "This answer may have stopped early. Ask SCANTY AI to continue before relying on a missing final step.";
    body.append(note);
  }

  if (role === "assistant" && actions) {
    const bar = document.createElement("div");
    bar.className = "message-actions";

    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(content);
        toast("Copied to clipboard.");
      } catch {
        toast("Copy is unavailable in this browser.");
      }
    });

    bar.append(copy);
    body.append(bar);
  }

  if (role === "user") article.append(body, avatar);
  else article.append(avatar, body);

  messagesEl.append(article);
  article.scrollIntoView({ behavior: "smooth", block: "nearest" });
  return text;
}

function ensureChat(firstMessage) {
  if (currentChat()) return currentChat();

  const chat = {
    id: newId(),
    title: firstMessage.slice(0, 48) || "New conversation",
    createdAt: new Date().toISOString(),
    messages: []
  };

  chats.unshift(chat);
  activeChatId = chat.id;
  return chat;
}

function resizeInput() {
  if (!input) return;
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 180) + "px";
}

function clearAttachment() {
  attachment = "";
  if (fileInput) fileInput.value = "";
  $("#attachment-preview").hidden = true;
  $("#attachment-image").removeAttribute("src");
}

function closeSidebar() {
  $("#sidebar")?.classList.remove("open");
  $("#mobile-backdrop")?.classList.remove("show");
}

function setTheme(dark) {
  document.body.classList.toggle("dark", dark);
  try {
    localStorage.setItem("scanty-ai-theme", dark ? "dark" : "light");
  } catch {}
}

function addTyping() {
  $("#typing-indicator")?.remove();

  const node = document.createElement("article");
  node.className = "message assistant";
  node.id = "typing-indicator";

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = "✦";

  const body = document.createElement("div");
  body.className = "message-body";

  const label = document.createElement("div");
  label.className = "message-role";
  label.textContent = "SCANTY AI";

  const dots = document.createElement("div");
  dots.className = "typing";

  for (let i = 0; i < 3; i++) dots.append(document.createElement("i"));

  body.append(label, dots);
  node.append(avatar, body);
  messagesEl.append(node);
  node.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/* Read the three study choices. */
function getStudySettings() {
  return {
    subject: $("#subject-select")?.value || "General",
    educationLevel: $("#level-select")?.value || "General learner",
    examMode: $("#exam-mode")?.value || "Homework help"
  };
}

function getConversationHistory(messages, currentHasImage) {
  const selected = [];
  let remaining = HISTORY_CONTEXT_CHARS;
  let previousImageIncluded = false;

  for (const message of [...messages].reverse()) {
    if (remaining <= 0) break;
    if (message.role !== "user" && message.role !== "assistant") continue;
    const content = String(message.content || "").trim();
    if (!content) continue;
    if (message.role === "assistant" && /^(the ai service|the free ai service|the selected free ai model|openrouter blocked|the ai returned no readable answer|could not reach (?:the ai|the free ai) service|scanty ai could not answer|something went wrong)/i.test(content)) continue;

    const clipped = content.length > remaining ? content.slice(-remaining) : content;
    const item = { role: message.role, content: clipped };
    if (!currentHasImage && !previousImageIncluded && message.role === "user" && message.image) {
      item.image = message.image;
      previousImageIncluded = true;
    }
    selected.unshift(item);
    remaining -= clipped.length;
  }

  return selected;
}

async function sendMessage(textOverride, retry = false) {
  if (busy) return;

  const text = (textOverride ?? input.value).trim();
  if (!text && !attachment) {
    toast("Write a message or attach a homework photo first.");
    return;
  }
  if (text.length > 12000) {
    toast("Keep your question under 12,000 characters.");
    return;
  }

  let imageForMessage = attachment;
  const chat = ensureChat(text || "Homework photo");
  const userMessage = text || "Please solve the attached homework photo.";

  const lastMessage = chat.messages.at(-1);
  if (retry && lastMessage?.role === "user" && lastMessage.content === userMessage) {
    imageForMessage = lastMessage.image || imageForMessage;
    chat.messages.pop();
  } else {
    retry = false;
  }

  chat.messages.push({ role: "user", content: userMessage, image: imageForMessage });
  if (!retry) addMessage("user", userMessage, imageForMessage);
  input.value = "";
  resizeInput();
  clearAttachment();
  saveChats();

  busy = true;
  $("#send-button").disabled = true;
  addTyping();

  const settings = getStudySettings();
  const history = getConversationHistory(chat.messages.slice(0, -1), Boolean(imageForMessage));

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: userMessage,
        question: userMessage,
        subject: settings.subject,
        level: settings.educationLevel,
        mode: settings.examMode,
        history,
        imageDataUrl: imageForMessage
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "SCANTY AI could not answer. Please try again.");
    }

    if (typeof data.reply !== "string" || !data.reply.trim()) {
      throw new Error("The AI returned an empty response. Please try again.");
    }

    $("#typing-indicator")?.remove();

    const assistantMessage = {
      role: "assistant",
      content: data.reply.trim(),
      model: typeof data.model === "string" ? data.model : "",
      incomplete: Boolean(data.incomplete)
    };
    chat.messages.push(assistantMessage);
    addMessage("assistant", assistantMessage.content, "", true, assistantMessage);
    saveChats();
  } catch (error) {
    $("#typing-indicator")?.remove();
    const message = error.message || "Something went wrong. Please try again.";
    const errorText = addMessage("assistant", message, "", false);
    const actions = document.createElement("div");
    actions.className = "message-actions";
    const retryButton = document.createElement("button");
    retryButton.type = "button";
    retryButton.textContent = "Retry";
    retryButton.addEventListener("click", () => {
      errorText.closest(".message")?.remove();
      void sendMessage(userMessage, true);
    });
    actions.append(retryButton);
    errorText.parentElement.append(actions);
  } finally {
    busy = false;
    $("#send-button").disabled = false;
    input.focus();
  }
}
// CHAT EVENTS

form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage();
});

input.addEventListener("input", resizeInput);

input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});

$("#new-chat").addEventListener("click", newChat);

const studyTaskPrompts = {
  explain: "Act as my study tutor. Help me understand a difficult concept in clear, simple steps with an example. Ask which concept I would like to learn if I have not named one, and check my understanding as we go.",
  solve: "Work through my maths or science problem step by step. Ask me to share the question if I have not provided it, show the method, and explain why each step works.",
  practise: "Help me practise for a test by asking one question at a time about a subject and topic I choose. Ask me for them if I have not named them. Wait for my answer before giving feedback or revealing the solution.",
  writing: "Help me plan, edit, and strengthen my writing while keeping my own voice. Ask me to share my draft or describe the assignment if I have not provided it, and explain useful changes."
};

document.querySelectorAll("[data-study-task]").forEach(button => {
  button.addEventListener("click", () => {
    const prompt = studyTaskPrompts[button.dataset.studyTask];
    if (prompt) void sendMessage(prompt);
  });
});

$("#search-chats").addEventListener("input", event => {
  renderHistory(event.target.value);
});

$("#clear-history").addEventListener("click", () => {
  if (!chats.length) return;
  chats = [];
  activeChatId = null;
  saveChats();
  newChat();
  toast("Conversation history cleared from this device.");
});

// IMAGE ATTACHMENTS

$("#attach-button").addEventListener("click", () => {
  fileInput.click();
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (!file) return;

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    toast("Choose a JPG, PNG or WEBP image.");
    clearAttachment();
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    toast("Image must be smaller than 5 MB.");
    clearAttachment();
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    attachment = String(reader.result);
    $("#attachment-image").src = attachment;
    $("#attachment-preview").hidden = false;
  };

  reader.onerror = () => toast("Could not read that image.");
  reader.readAsDataURL(file);
});

$("#remove-attachment").addEventListener("click", clearAttachment);

// THEME

$("#theme-toggle").addEventListener("click", () => {
  setTheme(!document.body.classList.contains("dark"));
});

$("#modal-theme-toggle").addEventListener("click", () => {
  setTheme(!document.body.classList.contains("dark"));
});

// SETTINGS

$("#profile-button").addEventListener("click", () => {
  $("#settings-modal").hidden = false;
});

$("#close-settings").addEventListener("click", () => {
  $("#settings-modal").hidden = true;
});

$("#settings-modal").addEventListener("click", event => {
  if (event.target.id === "settings-modal") event.target.hidden = true;
});

$("#modal-clear-history").addEventListener("click", () => {
  chats = [];
  activeChatId = null;
  saveChats();
  newChat();
  $("#settings-modal").hidden = true;
  toast("History cleared.");
});

// STUDY TOOLS

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    const prompts = {
      chat: "",
      study: "Act as my personal study tutor. Teach me the topic step by step, explain difficult ideas simply, give examples, and check my understanding.",
      quiz: "Create a practice quiz for me based on my selected subject, education level and study mode. Ask one question at a time, wait for my answer, mark it and explain it.",
      flashcards: "Create useful question-and-answer flashcards for my selected subject and education level. Organise them from basic to difficult.",
      writing: "Help me plan, improve or understand a piece of writing. Keep my own voice and explain your edits."
    };

    if (button.dataset.tool === "chat") {
      newChat();
      return;
    }

    newChat();
    input.value = prompts[button.dataset.tool] || "";
    resizeInput();
    input.focus();
    closeSidebar();
  });
});

// VOICE INPUT

$("#voice-button").addEventListener("click", () => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    toast("Voice input is not supported in this browser.");
    return;
  }

  if (recognition) {
    recognition.stop();
    recognition = null;
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = "en";
  recognition.interimResults = true;

  recognition.onresult = event => {
    input.value = Array.from(event.results)
      .map(result => result[0].transcript)
      .join("");
    resizeInput();
  };

  recognition.onerror = () => {
    toast("Voice input could not start. Check microphone permission.");
  };

  recognition.onend = () => {
    recognition = null;
  };

  recognition.start();
  toast("Listening… speak now.");
});

// MOBILE SIDEBAR

$("#open-sidebar").addEventListener("click", () => {
  $("#sidebar").classList.add("open");
  $("#mobile-backdrop").classList.add("show");
});

$("#close-sidebar").addEventListener("click", closeSidebar);
$("#mobile-backdrop").addEventListener("click", closeSidebar);

// INITIAL DISPLAY

try {
  setTheme(localStorage.getItem("scanty-ai-theme") === "dark");
} catch {
  setTheme(false);
}

renderHistory();

fetch("/api/health")
  .then(response => response.json())
  .then(data => {
    if (!data.aiConfigured || data.modelConfigValid === false) {
      $(".status-pill").innerHTML =
        '<i style="background:#d99b42"></i> Setup needed';
      toast(!data.aiConfigured
        ? "AI provider key is not configured on the server."
        : "Choose openrouter/free or an OpenRouter model ending in :free.");
    }
  })
  .catch(() => {
    $(".status-pill").innerHTML =
      '<i style="background:#d99b42"></i> Server check needed';
  });

// ==========================================
// ACCOUNT, LOGIN, PREMIUM AND ADMIN
// ==========================================

function showModal(id) {
  document.querySelectorAll(".modal-backdrop").forEach(modal => {
    if (modal.id !== "settings-modal") modal.hidden = true;
  });

  const modal = document.getElementById(id);
  if (modal) modal.hidden = false;
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.hidden = true;
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "The request could not be completed.");
  }

  return data;
}

function updateAccountButton() {
  const button = $("#account-button");
  if (!button) return;

  button.textContent = currentAccount
    ? (currentAccount.name || "My account").split(" ")[0]
    : "Sign in";

  if (!currentAccount) return;

  $("#account-name").textContent = currentAccount.name || "";
  $("#account-email").textContent = currentAccount.email || "";

  $("#account-plan").textContent =
    currentAccount.role === "admin"
      ? "Administrator"
      : currentAccount.premiumActive
        ? "Premium member"
        : "Free plan";

  $("#admin-dashboard-button").hidden =
    currentAccount.role !== "admin";

  $("#account-premium-button").textContent =
    currentAccount.premiumActive
      ? "View Premium status"
      : "Upgrade to Premium";
}

async function refreshAccount() {
  try {
    const data = await apiRequest("/api/auth/me");
    currentAccount = data.user || null;
    updateAccountButton();
    return currentAccount;
  } catch {
    currentAccount = null;
    updateAccountButton();
    return null;
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const registering = mode === "register";

  $("#login-tab").classList.toggle("active", !registering);
  $("#register-tab").classList.toggle("active", registering);

  $("#auth-name").hidden = !registering;
  $("#auth-name-label").hidden = !registering;
  $("#auth-name").required = registering;

  $("#account-title").textContent =
    registering ? "Create your account" : "Welcome back";

  $("#auth-submit").textContent =
    registering ? "Create account" : "Sign in";

  $("#auth-password").autocomplete =
    registering ? "new-password" : "current-password";

  $("#auth-password").minLength = 8;
  $("#auth-password").placeholder = "At least 8 characters";

  $("#auth-note").textContent = registering
    ? "Create an account to access your SCANTY AI workspace and request Premium."
    : "Sign in to access your SCANTY AI account.";
}

// ACCOUNT BUTTON

$("#account-button").addEventListener("click", async () => {
  showModal("account-modal");
  $("#auth-panel").hidden = false;
  $("#account-panel").hidden = true;
  setAuthMode("register");

  const user = await refreshAccount();

  if (user) {
    $("#auth-panel").hidden = true;
    $("#account-panel").hidden = false;
  }
});

// AUTH TABS

$("#login-tab").addEventListener("click", () => setAuthMode("login"));
$("#register-tab").addEventListener("click", () => setAuthMode("register"));

// SIGN IN AND REGISTRATION

$("#auth-form").addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("#auth-submit");
  if (button.disabled) return;
  button.disabled = true;

  try {
    const payload = {
      email: $("#auth-email").value.trim(),
      password: $("#auth-password").value
    };

    if (payload.password.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }

    if (authMode === "register") {
      payload.name = $("#auth-name").value.trim();
      if (payload.name.length < 2) {
        throw new Error("Please enter your full name.");
      }
    }

    const endpoint = authMode === "register"
      ? "/api/auth/register"
      : "/api/auth/login";

    const data = await apiRequest(endpoint, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    currentAccount = data.user || null;
    updateAccountButton();

    $("#auth-panel").hidden = true;
    $("#account-panel").hidden = false;
    $("#auth-form").reset();

    toast(authMode === "register"
      ? "Your account has been created."
      : "Welcome back.");
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
});

// SIGN OUT

$("#logout-button").addEventListener("click", async () => {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });

    currentAccount = null;
    updateAccountButton();

    $("#auth-panel").hidden = false;
    $("#account-panel").hidden = true;

    closeModal("account-modal");
    toast("You have signed out.");
  } catch (error) {
    toast(error.message);
  }
});
// PREMIUM PLAN

async function openPremium() {
  showModal("premium-modal");
  $("#payment-status").hidden = true;

  const user = await refreshAccount();

  if (!user) {
    closeModal("premium-modal");
    showModal("account-modal");

    $("#auth-panel").hidden = false;
    $("#account-panel").hidden = true;

    setAuthMode("login");
    toast("Please sign in before requesting Premium.");
    return;
  }

  if (user.role === "admin") {
    closeModal("premium-modal");
    toast("Administrator accounts do not need Premium.");
    return;
  }

  try {
    const data = await apiRequest("/api/premium/info");

    $(".premium-price strong").textContent = `GH₵${data.price}`;

    const instructions = $(".payment-instructions");
    instructions.replaceChildren();

    const heading = document.createElement("p");
    const headingStrong = document.createElement("strong");
    headingStrong.textContent = "Manual MoMo payment";
    heading.append(headingStrong);

    const numberRow = document.createElement("div");
    const numberLabel = document.createElement("span");
    const numberValue = document.createElement("strong");
    numberLabel.textContent = "Mobile Money number";
    numberValue.textContent = data.momoNumber || "";
    numberRow.append(numberLabel, numberValue);

    const nameRow = document.createElement("div");
    const nameLabel = document.createElement("span");
    const nameValue = document.createElement("strong");
    nameLabel.textContent = "Account name";
    nameValue.textContent = data.accountName || "";
    nameRow.append(nameLabel, nameValue);

    const note = document.createElement("p");
    note.className = "modal-note";
    note.textContent =
      `Send GH₵${data.price} to this account. Submit your transaction details below. Premium activates only after administrator approval.`;

    instructions.append(heading, numberRow, nameRow, note);
  } catch (error) {
    toast(error.message);
  }
}

$("#upgrade-button").addEventListener("click", openPremium);

$("#account-premium-button").addEventListener("click", () => {
  closeModal("account-modal");
  openPremium();
});

// SUBMIT PREMIUM PAYMENT

$("#payment-form").addEventListener("submit", async event => {
  event.preventDefault();

  const button = event.submitter ||
    $("#payment-form").querySelector('[type="submit"]');

  if (button.disabled) return;
  button.disabled = true;

  try {
    const data = await apiRequest("/api/premium/request", {
      method: "POST",
      body: JSON.stringify({
        senderName: $("#payment-sender-name").value.trim(),
        senderNumber: $("#payment-sender-number").value.trim(),
        reference: $("#payment-reference").value.trim()
      })
    });

    $("#payment-status").hidden = false;
    $("#payment-status").textContent =
      data.message || "Your payment request has been submitted.";

    $("#payment-form").reset();
    toast("Payment submitted for verification.");
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
});

// PAYMENT HISTORY

async function loadMyPayments() {
  try {
    const data = await apiRequest("/api/premium/my-payments");
    return data.payments || [];
  } catch (error) {
    toast(error.message);
    return [];
  }
}

// ADMIN PAYMENT DASHBOARD

async function loadAdminPayments() {
  const container = $("#admin-payment-list");
  container.replaceChildren();

  try {
    const data = await apiRequest("/api/admin/payments");

    if (!data.payments || !data.payments.length) {
      container.textContent = "No payment requests yet.";
      return;
    }

    data.payments.forEach(payment => {
      const card = document.createElement("article");
      card.className = "admin-payment-card";

      const title = document.createElement("strong");
      title.textContent =
        payment.userName || payment.userEmail || "Student";

      const details = document.createElement("p");
      details.textContent =
        `${payment.userEmail} · GH₵${payment.amount} · ${String(payment.status || "").toUpperCase()}`;

      const sender = document.createElement("p");
      sender.textContent =
        `Sender: ${payment.senderName} (${payment.senderNumber})`;

      const reference = document.createElement("p");
      reference.textContent = `Reference: ${payment.reference}`;

      const date = document.createElement("small");
      date.textContent = new Date(payment.createdAt).toLocaleString();

      card.append(title, details, sender, reference, date);

      if (payment.status === "pending") {
        const actions = document.createElement("div");
        actions.className = "admin-payment-actions";

        const approve = document.createElement("button");
        approve.type = "button";
        approve.className = "modal-primary";
        approve.textContent = "Approve";

        const reject = document.createElement("button");
        reject.type = "button";
        reject.className = "setting-action danger";
        reject.textContent = "Reject";

        approve.addEventListener("click", () => {
          reviewPayment(payment.id, "approve");
        });

        reject.addEventListener("click", () => {
          reviewPayment(payment.id, "reject");
        });

        actions.append(approve, reject);
        card.append(actions);
      }

      container.append(card);
    });
  } catch (error) {
    container.textContent = error.message;
  }
}

async function reviewPayment(id, decision) {
  const confirmation = decision === "approve"
    ? "Have you verified that this MoMo payment was received?"
    : "Are you sure you want to reject this payment?";

  if (!window.confirm(confirmation)) return;

  try {
    const data = await apiRequest(
      `/api/admin/payments/${encodeURIComponent(id)}/review`,
      {
        method: "POST",
        body: JSON.stringify({ decision })
      }
    );

    toast(data.message || "Payment review completed.");
    await loadAdminPayments();
    await refreshAccount();
  } catch (error) {
    toast(error.message);
  }
}

// OPEN ADMIN DASHBOARD

$("#admin-dashboard-button").addEventListener("click", async () => {
  closeModal("account-modal");
  showModal("admin-modal");
  await loadAdminPayments();
});

$("#refresh-payments").addEventListener("click", loadAdminPayments);
// CLOSE MODALS

document.querySelectorAll("[data-close-modal]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.closeModal);
  });
});

document.querySelectorAll(
  "#account-modal, #premium-modal, #admin-modal"
).forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.hidden = true;
    }
  });
});

// INITIAL ACCOUNT CHECK

refreshAccount();
