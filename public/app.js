const form = document.querySelector("#solve-form");
const questionInput = document.querySelector("#question");
const subjectInput = document.querySelector("#subject");
const levelInput = document.querySelector("#level");
const imageInput = document.querySelector("#image-input");
const uploadZone = document.querySelector("#upload-zone");
const imagePreviewWrap = document.querySelector("#image-preview-wrap");
const imagePreview = document.querySelector("#image-preview");
const solveButton = document.querySelector("#solve-button");
const answerSection = document.querySelector("#answer-section");
const answerContent = document.querySelector("#answer-content");
const historyList = document.querySelector("#history-list");
const toast = document.querySelector("#toast");
const HISTORY_KEY = "scanty-ai-homework-history-v1";
let imageDataUrl = "";
let latestQuestion = "";
let history = loadHistory();

document.querySelector("#year").textContent = new Date().getFullYear();

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]").slice(0, 12); }
  catch { return []; }
}
function saveHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 12)));
  renderHistory();
}
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function renderHistory() {
  if (!history.length) {
    historyList.innerHTML = '<div class="empty-history"><span>✎</span><p>Your solved questions will appear here.</p></div>';
    return;
  }
  historyList.replaceChildren();
  history.forEach((item, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-item";
    const title = document.createElement("strong");
    title.textContent = item.question || "Photo homework";
    const meta = document.createElement("span");
    meta.textContent = `${item.subject} · ${new Date(item.createdAt).toLocaleDateString()}`;
    button.append(title, meta);
    button.addEventListener("click", () => {
      questionInput.value = item.question || "";
      subjectInput.value = item.subject || "Other";
      levelInput.value = item.level || "Explain for a beginner";
      imageDataUrl = "";
      imagePreviewWrap.hidden = true;
      imagePreview.removeAttribute("src");
      answerContent.textContent = item.answer;
      document.querySelector("#answer-title").textContent = "Your saved explanation";
      answerSection.hidden = false;
      answerSection.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    historyList.append(button);
  });
}
renderHistory();

questionInput.addEventListener("input", () => {
  document.querySelector("#char-count").textContent = questionInput.value.length.toLocaleString();
});
document.querySelector("#browse-image").addEventListener("click", () => imageInput.click());
uploadZone.addEventListener("click", (event) => {
  if (event.target.closest("button") || event.target.closest(".image-preview-wrap")) return;
  imageInput.click();
});
imageInput.addEventListener("change", () => handleImage(imageInput.files?.[0]));
["dragenter", "dragover"].forEach(type => uploadZone.addEventListener(type, event => {
  event.preventDefault(); uploadZone.classList.add("dragging");
}));
["dragleave", "drop"].forEach(type => uploadZone.addEventListener(type, event => {
  event.preventDefault(); uploadZone.classList.remove("dragging");
}));
uploadZone.addEventListener("drop", event => handleImage(event.dataTransfer.files?.[0]));

function handleImage(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    notify("Please choose a JPG, PNG or WEBP image."); return;
  }
  if (file.size > 5 * 1024 * 1024) {
    notify("That image is over 5 MB. Please choose a smaller photo."); return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    imageDataUrl = String(reader.result);
    imagePreview.src = imageDataUrl;
    imagePreviewWrap.hidden = false;
    notify("Homework photo added.");
  };
  reader.onerror = () => notify("Could not read that image. Try again.");
  reader.readAsDataURL(file);
}
document.querySelector("#remove-image").addEventListener("click", event => {
  event.stopPropagation();
  imageDataUrl = "";
  imageInput.value = "";
  imagePreview.removeAttribute("src");
  imagePreviewWrap.hidden = true;
});
document.querySelectorAll("[data-example]").forEach(button => button.addEventListener("click", () => {
  questionInput.value = button.dataset.example;
  document.querySelector("#char-count").textContent = questionInput.value.length;
  questionInput.focus();
}));
document.querySelector("#clear-history").addEventListener("click", () => {
  history = [];
  saveHistory();
  notify("Recent questions cleared from this device.");
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  const question = questionInput.value.trim();
  if (!question && !imageDataUrl) { notify("Type a question or upload a homework photo first."); return; }
  latestQuestion = question;
  solveButton.disabled = true;
  solveButton.innerHTML = "Working through it… <span>✦</span>";
  answerSection.hidden = false;
  document.querySelector("#answer-title").textContent = "Working through your question";
  answerContent.textContent = "SCANTY AI is reading your question and preparing a step-by-step explanation. This may take a moment…";
  answerSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
  try {
    const response = await fetch("/api/solve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        subject: subjectInput.value,
        level: levelInput.value,
        imageDataUrl
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The solver could not complete that request.");
    if (!data.reply) throw new Error("The AI returned an empty answer. Please try again.");
    answerContent.textContent = data.reply;
    document.querySelector("#answer-title").textContent = "Here’s how to solve it";
    history.unshift({
      question: question || "Homework photo",
      subject: subjectInput.value,
      level: levelInput.value,
      answer: data.reply,
      createdAt: new Date().toISOString()
    });
    history = history.slice(0, 12);
    saveHistory();
  } catch (error) {
    answerContent.textContent = error.message || "Something went wrong. Please try again.";
    document.querySelector("#answer-title").textContent = "We couldn’t solve that yet";
  } finally {
    solveButton.disabled = false;
    solveButton.innerHTML = 'Solve my homework <span>✦</span>';
  }
});

document.querySelector("#copy-answer").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(answerContent.textContent);
    notify("Explanation copied.");
  } catch { notify("Copy is unavailable in this browser."); }
});
document.querySelector("#ask-followup").addEventListener("click", () => {
  const snippet = answerContent.textContent.slice(0, 1400);
  questionInput.value = `I have a follow-up about this solution:\n${snippet}\n\nPlease explain the part I may be misunderstanding: `;
  document.querySelector("#char-count").textContent = questionInput.value.length;
  questionInput.focus();
  document.querySelector("#solver").scrollIntoView({ behavior: "smooth" });
});
document.querySelector("#premium-notify").addEventListener("click", () => notify("Premium is coming soon. Payment and account setup are not enabled yet."));

fetch("/api/health").then(r => r.json()).then(data => {
  const status = document.querySelector(".live-status");
  if (status && !data.aiConfigured) {
    status.innerHTML = '<i style="background:#e4a44d"></i> SETUP NEEDED';
    status.style.color = "#c18b3e";
  }
}).catch(() => {
  const status = document.querySelector(".live-status");
  if (status) status.textContent = "CHECK SERVER";
});
