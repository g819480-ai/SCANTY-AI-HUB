const $ = (selector) => document.querySelector(selector);
const HISTORY_KEY = "scanty-ai-chat-history-v1";
const form = $("#chat-form");
const input = $("#message-input");
const messagesEl = $("#messages");
const welcome = $("#welcome");
const historyEl = $("#chat-history");
const fileInput = $("#file-input");
let attachment = "";
let chats = loadChats();
let activeChatId = null;
let busy = false;
let recognition = null;

function loadChats(){try{return JSON.parse(localStorage.getItem(HISTORY_KEY)||"[]").slice(0,40)}catch{return[]}}
function saveChats(){localStorage.setItem(HISTORY_KEY,JSON.stringify(chats.slice(0,40)));renderHistory()}
function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2400)}
function newId(){return `${Date.now()}-${Math.random().toString(36).slice(2,8)}`}
function currentChat(){return chats.find(c=>c.id===activeChatId)}
function newChat(){activeChatId=null;messagesEl.replaceChildren();welcome.hidden=false;input.value="";resizeInput();clearAttachment();renderHistory();input.focus();closeSidebar()}
function renderHistory(filter=""){
  historyEl.replaceChildren();
  const list=chats.filter(c=>c.title.toLowerCase().includes(filter.toLowerCase()));
  if(!list.length){const p=document.createElement("p");p.className="history-empty";p.textContent=filter?"No matching conversations.":"Your conversations will appear here.";historyEl.append(p);return}
  list.forEach(chat=>{
    const row=document.createElement("div");row.className="history-entry";
    const open=document.createElement("button");open.type="button";open.textContent=chat.title;open.className=chat.id===activeChatId?"selected":"";
    open.addEventListener("click",()=>openChat(chat.id));
    const del=document.createElement("button");del.type="button";del.className="history-delete";del.textContent="×";del.title="Delete conversation";
    del.addEventListener("click",()=>{chats=chats.filter(c=>c.id!==chat.id);if(activeChatId===chat.id)newChat();saveChats()});
    row.append(open,del);historyEl.append(row);
  });
}
function openChat(id){const chat=chats.find(c=>c.id===id);if(!chat)return;activeChatId=id;welcome.hidden=true;messagesEl.replaceChildren();chat.messages.forEach(m=>addMessage(m.role,m.content,m.image,false));renderHistory();closeSidebar();window.scrollTo({top:0,behavior:"smooth"})}
function addMessage(role,content,image="",actions=true){
  welcome.hidden=true;
  const article=document.createElement("article");article.className=`message ${role==="assistant"?"assistant":"user"}`;
  const avatar=document.createElement("div");avatar.className="message-avatar";avatar.textContent=role==="assistant"?"✦":"S";
  const body=document.createElement("div");body.className="message-body";
  const label=document.createElement("div");label.className="message-role";label.textContent=role==="assistant"?"SCANTY AI":"You";
  const text=document.createElement("div");text.className="message-text";text.textContent=content;
  body.append(label);
  if(image){const img=document.createElement("img");img.className="message-image";img.src=image;img.alt="Attached homework image";body.append(img)}
  body.append(text);
  if(role==="assistant"&&actions){const bar=document.createElement("div");bar.className="message-actions";const copy=document.createElement("button");copy.textContent="Copy";copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(content);toast("Copied to clipboard.")}catch{toast("Copy is unavailable in this browser.")}});bar.append(copy);body.append(bar)}
  if(role==="user")article.append(body,avatar);else article.append(avatar,body);
  messagesEl.append(article);article.scrollIntoView({behavior:"smooth",block:"nearest"});return text;
}
function ensureChat(firstMessage){if(currentChat())return currentChat();const chat={id:newId(),title:firstMessage.slice(0,48)||"New conversation",createdAt:new Date().toISOString(),messages:[]};chats.unshift(chat);activeChatId=chat.id;return chat}
function resizeInput(){input.style.height="auto";input.style.height=Math.min(input.scrollHeight,180)+"px"}
function clearAttachment(){attachment="";fileInput.value="";$("#attachment-preview").hidden=true;$("#attachment-image").removeAttribute("src")}
function closeSidebar(){$("#sidebar").classList.remove("open");$("#mobile-backdrop").classList.remove("show")}
function setTheme(dark){document.body.classList.toggle("dark",dark);localStorage.setItem("scanty-ai-theme",dark?"dark":"light")}
function addTyping(){const node=document.createElement("article");node.className="message assistant";node.id="typing-indicator";node.innerHTML='<div class="message-avatar">✦</div><div class="message-body"><div class="message-role">SCANTY AI</div><div class="typing"><i></i><i></i><i></i></div></div>';messagesEl.append(node);node.scrollIntoView({behavior:"smooth",block:"nearest"})}

async function sendMessage(textOverride){
  if(busy)return;
  const text=(textOverride??input.value).trim();
  if(!text&&!attachment){toast("Write a message or attach a homework photo first.");return}
  const imageForMessage=attachment;
  const chat=ensureChat(text||"Homework photo");
  chat.messages.push({role:"user",content:text||"Please solve the attached homework photo.",image:imageForMessage});
  addMessage("user",text||"Please solve the attached homework photo.",imageForMessage);
  input.value="";resizeInput();clearAttachment();saveChats();
  busy=true;$("#send-button").disabled=true;addTyping();
  const subject=$("#subject-select").value;
  const prior=chat.messages.slice(-9,-1).map(m=>`${m.role==="user"?"Student":"Tutor"}: ${m.content}`).join("\n\n");
  const contextualQuestion=[prior?`Conversation so far:\n${prior}`:"",`Current message:\n${text||"Please solve the attached homework photo."}`].filter(Boolean).join("\n\n");
  try{
    const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:contextualQuestion,question:contextualQuestion,subject,level:"Explain clearly for a learner",imageDataUrl:imageForMessage})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||"SCANTY AI could not answer. Please try again.");
    if(!data.reply)throw new Error("The AI returned an empty response. Please try again.");
    $("#typing-indicator")?.remove();
    chat.messages.push({role:"assistant",content:data.reply});
    addMessage("assistant",data.reply);saveChats();
  }catch(error){
    $("#typing-indicator")?.remove();
    const message=error.message||"Something went wrong. Please try again.";
    chat.messages.push({role:"assistant",content:message});addMessage("assistant",message);saveChats();
  }finally{busy=false;$("#send-button").disabled=false;input.focus()}
}

form.addEventListener("submit",e=>{e.preventDefault();sendMessage()});
input.addEventListener("input",resizeInput);
input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}});
$("#new-chat").addEventListener("click",newChat);
document.querySelectorAll("[data-prompt]").forEach(button=>button.addEventListener("click",()=>{input.value=button.dataset.prompt;resizeInput();input.focus()}));
$("#search-chats").addEventListener("input",e=>renderHistory(e.target.value));
$("#clear-history").addEventListener("click",()=>{if(!chats.length)return;chats=[];activeChatId=null;saveChats();newChat();toast("Conversation history cleared from this device.")});
$("#attach-button").addEventListener("click",()=>fileInput.click());
fileInput.addEventListener("change",()=>{
  const file=fileInput.files?.[0];if(!file)return;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)){toast("Choose a JPG, PNG or WEBP image.");return}
  if(file.size>5*1024*1024){toast("Image must be smaller than 5 MB.");return}
  const reader=new FileReader();reader.onload=()=>{attachment=String(reader.result);$("#attachment-image").src=attachment;$("#attachment-preview").hidden=false};reader.onerror=()=>toast("Could not read that image.");reader.readAsDataURL(file);
});
$("#remove-attachment").addEventListener("click",clearAttachment);
$("#theme-toggle").addEventListener("click",()=>setTheme(!document.body.classList.contains("dark")));
$("#modal-theme-toggle").addEventListener("click",()=>setTheme(!document.body.classList.contains("dark")));
$("#profile-button").addEventListener("click",()=>$("#settings-modal").hidden=false);
$("#close-settings").addEventListener("click",()=>$("#settings-modal").hidden=true);
$("#settings-modal").addEventListener("click",e=>{if(e.target.id==="settings-modal")e.target.hidden=true});
$("#modal-clear-history").addEventListener("click",()=>{chats=[];saveChats();newChat();$("#settings-modal").hidden=true;toast("History cleared.")});
$("#upgrade-button").addEventListener("click",()=>toast("Premium plans are coming soon. Billing is not enabled yet."));
document.querySelectorAll(".nav-item").forEach(button=>button.addEventListener("click",()=>{
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.remove("active"));button.classList.add("active");
  const prompts={chat:"",study:"Act as my study tutor. Teach me a topic step by step, ask what I already know, and check my understanding.",quiz:"Create a short practice quiz for me. Ask me for the subject and topic if I have not provided them.",flashcards:"Help me create useful study flashcards. Ask me for the topic if I have not provided one.",writing:"Help me plan, improve, or understand a piece of writing. Keep my own voice and explain your edits."};
  if(button.dataset.tool==="chat"){newChat();return}
  newChat();input.value=prompts[button.dataset.tool];resizeInput();input.focus();closeSidebar();
}));
$("#voice-button").addEventListener("click",()=>{
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SpeechRecognition){toast("Voice input is not supported in this browser.");return}
  if(recognition){recognition.stop();recognition=null;return}
  recognition=new SpeechRecognition();recognition.lang="en";recognition.interimResults=true;
  recognition.onresult=e=>{input.value=Array.from(e.results).map(r=>r[0].transcript).join("");resizeInput()};
  recognition.onerror=()=>toast("Voice input could not start. Check microphone permission.");
  recognition.onend=()=>{recognition=null};recognition.start();toast("Listening… speak now.");
});
$("#open-sidebar").addEventListener("click",()=>{$("#sidebar").classList.add("open");$("#mobile-backdrop").classList.add("show")});
$("#close-sidebar").addEventListener("click",closeSidebar);
$("#mobile-backdrop").addEventListener("click",closeSidebar);

setTheme(localStorage.getItem("scanty-ai-theme")==="dark");
renderHistory();
fetch("/api/health").then(r=>r.json()).then(data=>{if(!data.aiConfigured){$(".status-pill").innerHTML="<i style='background:#d99b42'></i> Setup needed";toast("AI provider key is not configured on the server.")}}).catch(()=>{$(".status-pill").innerHTML="<i style='background:#d99b42'></i> Server check needed"});

// ==========================================
// SCANTY AI ACCOUNTS, PREMIUM AND ADMIN
// ==========================================

let currentAccount = null;
let authMode = "login";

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

  if (currentAccount) {
    $("#account-name").textContent = currentAccount.name;
    $("#account-email").textContent = currentAccount.email;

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
        ? "View Premium payment history"
        : "Upgrade to Premium";
  }
}

async function refreshAccount() {
  try {
    const data = await apiRequest("/api/auth/me");
    currentAccount = data.user;
    updateAccountButton();
  } catch {
    currentAccount = null;
    updateAccountButton();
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

  $("#auth-title");
  $("#account-title").textContent =
    registering ? "Create your account" : "Welcome back";

  $("#auth-submit").textContent =
    registering ? "Create account" : "Sign in";

  $("#auth-password").autocomplete =
    registering ? "new-password" : "current-password";

  $("#auth-note").textContent = registering
    ? "Create an account to save your learning progress and request Premium."
    : "Sign in to access your SCANTY AI account.";
}

$("#account-button").addEventListener("click", async () => {
  await refreshAccount();

  if (currentAccount) {
    $("#auth-panel").hidden = true;
    $("#account-panel").hidden = false;
  } else {
    $("#auth-panel").hidden = false;
    $("#account-panel").hidden = true;
    setAuthMode("login");
  }

  showModal("account-modal");
});

$("#login-tab").addEventListener("click", () => setAuthMode("login"));
$("#register-tab").addEventListener("click", () => setAuthMode("register"));

$("#auth-form").addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("#auth-submit");
  button.disabled = true;

  try {
    const payload = {
      email: $("#auth-email").value.trim(),
      password: $("#auth-password").value
    };

    if (authMode === "register") {
      payload.name = $("#auth-name").value.trim();
    }

    const endpoint = authMode === "register"
      ? "/api/auth/register"
      : "/api/auth/login";

    const data = await apiRequest(endpoint, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    currentAccount = data.user;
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

$("#logout-button").addEventListener("click", async () => {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
    currentAccount = null;
    updateAccountButton();
    closeModal("account-modal");
    toast("You have signed out.");
  } catch (error) {
    toast(error.message);
  }
});

async function openPremium() {
  await refreshAccount();

  if (!currentAccount) {
    showModal("account-modal");
    $("#auth-panel").hidden = false;
    $("#account-panel").hidden = true;
    setAuthMode("login");
    toast("Sign in before requesting Premium.");
    return;
  }

  if (currentAccount.role === "admin") {
    toast("Administrator accounts do not need a Premium subscription.");
    return;
  }

  showModal("premium-modal");

  try {
    const data = await apiRequest("/api/premium/info");
    document.querySelector(".premium-price strong").textContent =
      `GH₵${data.price}`;

    $("#payment-status").hidden = true;
  } catch (error) {
    toast(error.message);
  }
}

$("#upgrade-button").addEventListener("click", openPremium);
$("#account-premium-button").addEventListener("click", () => {
  closeModal("account-modal");
  openPremium();
});

$("#payment-form").addEventListener("submit", async event => {
  event.preventDefault();

  const button = event.submitter;
  if (button) button.disabled = true;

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
      data.message + " Your request is now pending review.";

    $("#payment-form").reset();
    toast("Payment request submitted.");
  } catch (error) {
    toast(error.message);
  } finally {
    if (button) button.disabled = false;
  }
});

async function loadAdminPayments() {
  const container = $("#admin-payment-list");
  container.replaceChildren();

  try {
    const data = await apiRequest("/api/admin/payments");

    if (!data.payments.length) {
      container.textContent = "No payment requests yet.";
      return;
    }

    data.payments.forEach(payment => {
      const card = document.createElement("article");
      card.className = "admin-payment-card";

      const title = document.createElement("strong");
      title.textContent = payment.userName || payment.userEmail;

      const details = document.createElement("p");
      details.textContent =
        `${payment.userEmail} · GH₵${payment.amount} · ${payment.status.toUpperCase()}`;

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
        approve.className = "modal-primary";
        approve.textContent = "Approve";

        const reject = document.createElement("button");
        reject.className = "setting-action danger";
        reject.textContent = "Reject";

        approve.addEventListener("click", () =>
          reviewPayment(payment.id, "approve")
        );

        reject.addEventListener("click", () =>
          reviewPayment(payment.id, "reject")
        );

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
    ? "Confirm that you have verified this MoMo payment before approving it?"
    : "Are you sure you want to reject this payment request?";

  if (!window.confirm(confirmation)) return;

  try {
    const data = await apiRequest(
      `/api/admin/payments/${encodeURIComponent(id)}/review`,
      {
        method: "POST",
        body: JSON.stringify({ decision })
      }
    );

    toast(data.message);
    await loadAdminPayments();
    await refreshAccount();
  } catch (error) {
    toast(error.message);
  }
}

$("#admin-dashboard-button").addEventListener("click", async () => {
  closeModal("account-modal");
  showModal("admin-modal");
  await loadAdminPayments();
});

$("#refresh-payments").addEventListener("click", loadAdminPayments);

// One-time administrator setup
const bootstrapLink = document.createElement("button");
bootstrapLink.type = "button";
bootstrapLink.className = "setting-action";
bootstrapLink.textContent = "Initial administrator setup";
bootstrapLink.addEventListener("click", () => showModal("bootstrap-modal"));
$("#auth-panel").append(bootstrapLink);

$("#bootstrap-form").addEventListener("submit", async event => {
  event.preventDefault();

  const button = event.submitter;
  if (button) button.disabled = true;

  try {
    const data = await apiRequest("/api/admin/bootstrap", {
      method: "POST",
      body: JSON.stringify({
        email: $("#bootstrap-email").value.trim(),
        password: $("#bootstrap-password").value,
        bootstrapSecret: $("#bootstrap-secret").value
      })
    });

    currentAccount = data.user;
    updateAccountButton();
    closeModal("bootstrap-modal");
    closeModal("account-modal");
    toast("Administrator account created successfully.");
  } catch (error) {
    toast(error.message);
  } finally {
    if (button) button.disabled = false;
  }
});

// Close account, payment, admin and setup modals
document.querySelectorAll("[data-close-modal]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.closeModal);
  });
});

document.querySelectorAll(
  "#account-modal, #premium-modal, #admin-modal, #bootstrap-modal"
).forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) modal.hidden = true;
  });
});

refreshAccount();
