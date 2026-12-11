'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');

function loadEnvFile() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnvFile();

const PORT = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
const AI_BASE_URL = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const AI_MODEL = process.env.AI_MODEL || 'gpt-4o-mini';
const AI_API_KEY = process.env.AI_API_KEY || '';
const AI_SYSTEM_PROMPT = process.env.AI_SYSTEM_PROMPT || 'تو NEXORA AI هستی؛ یک دستیار دقیق، مفید و خوش‌برخورد. به زبان کاربر پاسخ بده.';
const IS_LOCAL_PROVIDER = /localhost|127\.0\.0\.1|\[::1\]/i.test(AI_BASE_URL);
const USE_UPSTREAM = Boolean(AI_API_KEY) || IS_LOCAL_PROVIDER;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function readJson(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('حجم درخواست بیش از حد مجاز است.'), { status: 413 }));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        reject(Object.assign(new Error('ساختار درخواست معتبر نیست.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function demoReply(messages) {
  const last = [...messages].reverse().find(item => item && item.role === 'user');
  const prompt = String(last?.content || '').trim();
  if (!prompt) return 'پیامت خالی است؛ لطفاً سؤال یا درخواستت را بنویس.';
  const lower = prompt.toLowerCase();

  if (/^(سلام|درود|hi\b|hello\b)/i.test(prompt)) {
    return 'سلام! 👋 من NEXORA AI هستم. در حالت آزمایشی اجرا شده‌ام و آماده‌ام کمکت کنم.\n\nبرای پاسخ‌های واقعی و هوشمند، یک سرویس سازگار با API یا Ollama را در فایل `.env` تنظیم کن.';
  }
  if (lower.includes('اسم') && (lower.includes('تو') || lower.includes('چی'))) {
    return 'اسم من NEXORA AI است؛ دستیار هوشمند و همراه پروژه‌های تو. ✨';
  }
  if (lower.includes('زمان') || lower.includes('ساعت')) {
    return `زمان فعلی سرور: ${new Date().toLocaleString('fa-IR', { dateStyle: 'full', timeStyle: 'short' })}\n\nاین پاسخ در حالت آزمایشی تولید شده است.`;
  }
  if (lower.includes('کد') || lower.includes('برنامه') || lower.includes('html') || lower.includes('javascript') || lower.includes('پایتون')) {
    return 'حتماً! می‌توانم در طراحی الگوریتم، نوشتن کد و رفع خطا کمک کنم. برای دریافت کد دقیق، زبان برنامه‌نویسی و نتیجه‌ای را که می‌خواهی توضیح بده.\n\n**توجه:** این نسخه فعلاً در حالت آزمایشی است؛ برای تولید پاسخ تخصصی واقعی، اتصال مدل هوش مصنوعی را از طریق فایل `.env` فعال کن.';
  }
  return `پیامت را دریافت کردم: «${prompt.slice(0, 500)}${prompt.length > 500 ? '…' : ''}»\n\nاین نسخه از NEXORA AI با موفقیت اجرا شده، اما اکنون در حالت آزمایشی (Demo) است و پاسخ‌هایش به مدل زبانی واقعی وصل نیست.\n\nبرای فعال‌کردن هوش مصنوعی واقعی:\n۱. فایل \.env.example را به \.env تغییر نام بده.\n۲. مقدارهای AI_BASE_URL، AI_MODEL و AI_API_KEY را با اطلاعات سرویس سازگار وارد کن.\n۳. برنامه را دوباره اجرا کن.\n\nهمچنین می‌توانی از Ollama روی سیستم خودت استفاده کنی.`;
}

async function handleChat(req, res) {
  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    return sendJson(res, error.status || 400, { error: error.message || 'درخواست نامعتبر است.' });
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length || messages.length > 60) {
    return sendJson(res, 400, { error: 'گفت‌وگو معتبر نیست یا تعداد پیام‌ها بیش از حد مجاز است.' });
  }

  const normalized = [];
  for (const item of messages) {
    if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string') continue;
    const content = item.content.trim();
    if (content) normalized.push({ role: item.role, content: content.slice(0, 30000) });
  }
  if (!normalized.some(item => item.role === 'user')) {
    return sendJson(res, 400, { error: 'حداقل یک پیام کاربر لازم است.' });
  }

  if (!USE_UPSTREAM) {
    return sendJson(res, 200, { reply: demoReply(normalized), mode: 'demo', model: 'NEXORA Demo' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const upstreamResponse = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(AI_API_KEY ? { Authorization: `Bearer ${AI_API_KEY}` } : {})
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [{ role: 'system', content: AI_SYSTEM_PROMPT }, ...normalized],
        temperature: 0.7
      }),
      signal: controller.signal
    });

    const result = await upstreamResponse.json().catch(() => ({}));
    if (!upstreamResponse.ok) {
      const message = result?.error?.message || result?.message || `سرویس هوش مصنوعی پاسخ ناموفق داد (HTTP ${upstreamResponse.status}).`;
      return sendJson(res, 502, { error: String(message).slice(0, 700) });
    }
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) {
      return sendJson(res, 502, { error: 'پاسخ سرویس خالی یا با قالب ناشناخته بود.' });
    }
    return sendJson(res, 200, { reply: reply.trim(), mode: 'api', model: AI_MODEL });
  } catch (error) {
    const message = error.name === 'AbortError'
      ? 'زمان انتظار برای پاسخ هوش مصنوعی تمام شد. دوباره تلاش کن.'
      : `اتصال به سرویس هوش مصنوعی برقرار نشد: ${error.message}`;
    return sendJson(res, 502, { error: message });
  } finally {
    clearTimeout(timeout);
  }
}

function serveStatic(req, res, pathname) {
  const requested = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
  const filePath = path.resolve(PUBLIC_DIR, `.${requested}`);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== path.join(PUBLIC_DIR, 'index.html')) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 - فایل پیدا نشد');
    }
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': path.extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=3600'
    });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      name: 'NEXORA AI',
      mode: USE_UPSTREAM ? 'api' : 'demo',
      model: USE_UPSTREAM ? AI_MODEL : 'NEXORA Demo',
      provider: IS_LOCAL_PROVIDER ? 'Ollama / Local API' : 'OpenAI-compatible API',
      hasKey: Boolean(AI_API_KEY)
    });
  }
  if (req.method === 'POST' && url.pathname === '/api/chat') return void handleChat(req, res);
  if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'مسیر API پیدا نشد.' });
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end('Method Not Allowed');
  }
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\nNEXORA AI is running: http://localhost:${PORT}`);
  console.log(`Mode: ${USE_UPSTREAM ? `API (${AI_MODEL})` : 'Demo'}`);
  console.log('Press Ctrl+C to stop.\n');
});

process.on('uncaughtException', error => console.error('Unexpected server error:', error));
process.on('unhandledRejection', error => console.error('Unhandled promise:', error));
