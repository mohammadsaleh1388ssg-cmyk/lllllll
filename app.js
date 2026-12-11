'use strict';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'nexora_ai_chats_v1';
const state = { chats: [], activeId: null, busy: false, recognition: null };
const els = {
  welcome: $('#welcomePanel'), messages: $('#messages'), chatScroll: $('#chatScroll'), input: $('#messageInput'),
  send: $('#sendBtn'), form: $('#chatForm'), history: $('#historyList'), statusDot: $('#statusDot'),
  statusTitle: $('#statusTitle'), statusSubtitle: $('#statusSubtitle'), model: $('#modelLabel'), toast: $('#toast'), sidebar: $('#sidebar')
};

function makeId() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    state.chats = Array.isArray(saved) ? saved.filter(c => c && typeof c.id === 'string' && Array.isArray(c.messages)) : [];
  } catch { state.chats = []; }
  renderHistory();
}
function saveChats() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.chats.slice(0, 50))); }
  catch { showToast('فضای ذخیره‌سازی مرورگر پر شده است.'); }
}
function currentChat() { return state.chats.find(chat => chat.id === state.activeId) || null; }
function newChat() {
  state.activeId = null;
  renderMessages();
  renderHistory();
  els.input.focus();
  els.sidebar.classList.remove('open');
}
function openChat(id) {
  state.activeId = id;
  renderMessages();
  renderHistory();
  els.sidebar.classList.remove('open');
}
function ensureChat(firstText) {
  let chat = currentChat();
  if (!chat) {
    chat = { id: makeId(), title: firstText.slice(0, 34) || 'گفت‌وگوی جدید', updatedAt: Date.now(), messages: [] };
    state.chats.unshift(chat);
    state.activeId = chat.id;
  }
  return chat;
}
function renderHistory() {
  els.history.innerHTML = '';
  if (!state.chats.length) {
    const empty = document.createElement('div'); empty.className = 'history-empty'; empty.textContent = 'هنوز گفت‌وگویی نداری'; els.history.append(empty); return;
  }
  state.chats.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 50).forEach(chat => {
    const button = document.createElement('button');
    button.className = `history-item${chat.id === state.activeId ? ' active' : ''}`;
    button.type = 'button'; button.textContent = chat.title || 'گفت‌وگوی جدید'; button.title = button.textContent;
    button.addEventListener('click', () => openChat(chat.id));
    els.history.append(button);
  });
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
}
function formatMessage(text) {
  const blocks = [];
  let safe = escapeHtml(text).replace(/```([\w+-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const index = blocks.length; blocks.push({ lang: lang || 'code', code }); return `%%CODE_${index}%%`;
  });
  safe = safe.replace(/`([^`\n]+)`/g, '<code class="inline-code">$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .split(/\n{2,}/).map(part => `<p>${part.replace(/\n/g, '<br>')}</p>`).join('');
  safe = safe.replace(/%%CODE_(\d+)%%/g, (_, index) => {
    const block = blocks[Number(index)];
    if (!block) return '';
    return `<div class="code-wrap"><div class="code-head"><span>${escapeHtml(block.lang)}</span><button class="copy-code" type="button">کپی کد</button></div><pre><code>${block.code}</code></pre></div>`;
  });
  return safe;
}
function renderMessages() {
  const chat = currentChat();
  els.messages.innerHTML = '';
  const hasMessages = Boolean(chat && chat.messages.length);
  els.welcome.style.display = hasMessages ? 'none' : 'flex';
  els.messages.classList.toggle('visible', hasMessages);
  if (!hasMessages) return;
  chat.messages.forEach((message, index) => {
    const row = document.createElement('article'); row.className = `message ${message.role === 'user' ? 'user' : 'assistant'}`;
    const avatar = document.createElement('div'); avatar.className = 'avatar'; avatar.textContent = message.role === 'user' ? 'ش' : 'N';
    const content = document.createElement('div'); content.className = 'message-content';
    const name = document.createElement('div'); name.className = 'message-name'; name.textContent = message.role === 'user' ? 'شما' : 'NEXORA AI';
    const bubble = document.createElement('div'); bubble.className = 'bubble'; bubble.innerHTML = formatMessage(message.content || '');
    content.append(name, bubble);
    if (message.role === 'assistant' && message.content) {
      const tools = document.createElement('div'); tools.className = 'message-tools';
      const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'کپی پاسخ';
      copy.addEventListener('click', () => copyText(message.content)); tools.append(copy); content.append(tools);
    }
    row.append(avatar, content); els.messages.append(row);
  });
  els.messages.querySelectorAll('.copy-code').forEach(button => button.addEventListener('click', () => {
    const code = button.closest('.code-wrap')?.querySelector('pre code')?.textContent || '';
    copyText(code);
  }));
  scrollToBottom();
}
function scrollToBottom() { requestAnimationFrame(() => { els.chatScroll.scrollTop = els.chatScroll.scrollHeight; }); }
function showTyping() {
  const row = document.createElement('article'); row.className = 'message assistant'; row.id = 'typingRow';
  const avatar = document.createElement('div'); avatar.className = 'avatar'; avatar.textContent = 'N';
  const content = document.createElement('div'); content.className = 'message-content';
  const name = document.createElement('div'); name.className = 'message-name'; name.textContent = 'NEXORA در حال فکر کردن...';
  const dots = document.createElement('div'); dots.className = 'typing'; dots.innerHTML = '<span></span><span></span><span></span>';
  content.append(name, dots); row.append(avatar, content); els.messages.append(row); scrollToBottom();
}
function removeTyping() { $('#typingRow')?.remove(); }
function showToast(message) {
  els.toast.textContent = message; els.toast.classList.add('show');
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => els.toast.classList.remove('show'), 2400);
}
async function copyText(value) {
  try { await navigator.clipboard.writeText(value); showToast('متن کپی شد.'); }
  catch { showToast('کپی خودکار در این مرورگر در دسترس نیست.'); }
}
function setBusy(value) {
  state.busy = value; els.send.disabled = value || !els.input.value.trim();
  els.send.querySelector('span').textContent = value ? '...' : 'ارسال';
}
function resizeInput() { els.input.style.height = 'auto'; els.input.style.height = `${Math.min(els.input.scrollHeight, 160)}px`; }
async function sendMessage(text) {
  const message = String(text || '').trim();
  if (!message || state.busy) return;
  const chat = ensureChat(message);
  chat.messages.push({ role: 'user', content: message }); chat.updatedAt = Date.now();
  if (chat.messages.filter(m => m.role === 'user').length === 1) chat.title = message.slice(0, 34);
  els.input.value = ''; resizeInput(); setBusy(true); saveChats(); renderHistory(); renderMessages(); showTyping();
  try {
    const response = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: chat.messages })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `خطای سرور (${response.status})`);
    const reply = String(data.reply || '').trim();
    if (!reply) throw new Error('سرور پاسخ خالی برگرداند.');
    chat.messages.push({ role: 'assistant', content: reply });
  } catch (error) {
    chat.messages.push({ role: 'assistant', content: `خطا: ${error.message}\n\nاین نسخه GitHub Pages برای پاسخ‌گویی به یک backend امن نیاز دارد. برای اجرای محلی، نسخه ویندوز را اجرا کن.` });
  } finally {
    chat.updatedAt = Date.now(); removeTyping(); setBusy(false); saveChats(); renderHistory(); renderMessages();
  }
}
function setStatus(title, subtitle, online) {
  els.statusTitle.textContent = title; els.statusSubtitle.textContent = subtitle;
  els.statusDot.classList.toggle('online', Boolean(online));
}
async function checkHealth() {
  setStatus('نیازمند سرور هوش مصنوعی', 'برای چت واقعی، backend امن OpenAI را راه‌اندازی کن.', false);
  els.model.textContent = 'OpenAI API';
}
function configureApi() {
  window.alert('کلید OpenAI را در مرورگر یا GitHub Pages وارد نکن. برای اجرای امن، در نسخه ویندوز فایل setup-openai.bat را اجرا کن؛ برای سایت آنلاین باید backend جداگانه راه‌اندازی شود.');
}
function setupVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const button = $('#voiceBtn');
  if (!SpeechRecognition) { button.title = 'ورودی صوتی در این مرورگر پشتیبانی نمی‌شود'; button.addEventListener('click', () => showToast('ورودی صوتی در این مرورگر پشتیبانی نمی‌شود.')); return; }
  button.addEventListener('click', () => {
    if (state.recognition) { state.recognition.stop(); state.recognition = null; button.style.color = ''; return; }
    const recognition = new SpeechRecognition(); state.recognition = recognition;
    recognition.lang = 'fa-IR'; recognition.interimResults = false; recognition.maxAlternatives = 1;
    recognition.onstart = () => { button.style.color = '#a995ff'; showToast('گوش می‌دهم؛ صحبت کن.'); };
    recognition.onresult = event => { els.input.value = `${els.input.value} ${event.results[0][0].transcript}`.trim(); resizeInput(); els.send.disabled = !els.input.value.trim(); };
    recognition.onerror = () => showToast('دسترسی میکروفون یا تشخیص گفتار با مشکل روبه‌رو شد.');
    recognition.onend = () => { state.recognition = null; button.style.color = ''; };
    try { recognition.start(); } catch { state.recognition = null; showToast('شروع ورودی صوتی ممکن نشد.'); }
  });
}

els.form.addEventListener('submit', event => { event.preventDefault(); sendMessage(els.input.value); });
els.input.addEventListener('input', () => { resizeInput(); els.send.disabled = state.busy || !els.input.value.trim(); });
els.input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); sendMessage(els.input.value); }
});
$('#newChatBtn').addEventListener('click', newChat);
$('#settingsBtn').addEventListener('click', configureApi);
$('#clearBtn').addEventListener('click', () => {
  const chat = currentChat();
  if (!chat) return showToast('گفت‌وگوی فعالی وجود ندارد.');
  if (!window.confirm('پیام‌های این گفت‌وگو پاک شوند؟')) return;
  chat.messages = []; chat.title = 'گفت‌وگوی جدید'; chat.updatedAt = Date.now(); saveChats(); renderMessages(); renderHistory(); showToast('گفت‌وگو پاک شد.');
});
$('#mobileMenuBtn').addEventListener('click', () => els.sidebar.classList.toggle('open'));
document.addEventListener('click', event => {
  if (window.innerWidth <= 650 && els.sidebar.classList.contains('open') && !els.sidebar.contains(event.target) && !$('#mobileMenuBtn').contains(event.target)) els.sidebar.classList.remove('open');
});
document.querySelectorAll('.suggestion').forEach(button => button.addEventListener('click', () => sendMessage(button.dataset.prompt || '')));

loadChats(); setupVoice(); checkHealth();
