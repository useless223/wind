// 风电智慧养护系统 · 生产服务器（零依赖）
// 职责：静态资源托管 + 登录鉴权 API + 安全加固（限流 / 安全头 / 路径穿越防护）
//
// 环境变量：
//   PORT                监听端口（默认 8080）
//   ADMIN_USERNAME      管理员用户名（默认 admin）
//   ADMIN_PASSWORD      管理员密码（默认 Wind@2026，生产环境务必通过环境变量覆盖）
//   ADMIN_PASSWORD_HASH scrypt 哈希（格式 salt:hash，hex），设置后忽略 ADMIN_PASSWORD
//   AUTH_SECRET         令牌签名密钥（不设置则每次启动随机生成，重启后旧令牌全部失效）
//   TOKEN_TTL_SECONDS   登录态有效期（默认 28800 = 8 小时）
//   TRUST_PROXY         置 1 时信任 X-Forwarded-For / X-Forwarded-Proto（位于 nginx 等反代之后时必须开启）
//   COOKIE_SECURE       置 1 强制 Cookie 带 Secure（HTTPS 部署时建议开启；反代终结 TLS 时配合 TRUST_PROXY 自动判断）

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');

const PORT = Number(process.env.PORT || 8080);
const USERNAME = process.env.ADMIN_USERNAME || 'admin';
const TOKEN_TTL = Number(process.env.TOKEN_TTL_SECONDS || 28800);
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const COOKIE_SECURE_FORCE = process.env.COOKIE_SECURE === '1';
const SECRET = process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');

if (!process.env.AUTH_SECRET) {
  console.warn('[warn] AUTH_SECRET 未设置，已生成随机密钥：服务重启后所有登录态将失效');
}
if (!process.env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD_HASH) {
  console.warn('[warn] 正在使用默认密码，公网部署请务必通过 ADMIN_PASSWORD / ADMIN_PASSWORD_HASH 覆盖');
}

// ---------- 密码（scrypt） ----------
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
const PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || hashPassword(process.env.ADMIN_PASSWORD || 'Wind@2026');

function verifyPassword(password) {
  const [salt, expected] = PASSWORD_HASH.split(':');
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const want = Buffer.from(expected, 'hex');
  return actual.length === want.length && crypto.timingSafeEqual(actual, want);
}

// ---------- 令牌（HMAC 签名，无状态） ----------
const b64u = (buf) => Buffer.from(buf).toString('base64url');

function signToken(username) {
  const payload = b64u(JSON.stringify({ u: username, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL }));
  const sig = crypto.createHmac('sha256', SECRET).update(`v1.${payload}`).digest('base64url');
  return `v1.${payload}.${sig}`;
}

function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const [v, payload, sig] = token.split('.');
  if (v !== 'v1' || !payload || !sig) return null;
  const expect = crypto.createHmac('sha256', SECRET).update(`v1.${payload}`).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.u || typeof data.exp !== 'number' || data.exp < Date.now() / 1000) return null;
    return data.u;
  } catch { return null; }
}

// ---------- 限流 ----------
// 登录接口：同一 IP 10 分钟内失败 5 次，锁定 10 分钟
const loginFails = new Map(); // ip -> { count, first, lockedUntil }
const LOGIN_WINDOW = 10 * 60 * 1000;
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK = 10 * 60 * 1000;

function loginThrottle(ip) {
  const rec = loginFails.get(ip);
  if (!rec) return 0;
  if (rec.lockedUntil && rec.lockedUntil > Date.now()) return Math.ceil((rec.lockedUntil - Date.now()) / 1000);
  return 0;
}
function recordLoginFail(ip) {
  const now = Date.now();
  let rec = loginFails.get(ip);
  if (!rec || now - rec.first > LOGIN_WINDOW) rec = { count: 0, first: now, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= LOGIN_MAX_FAILS) { rec.lockedUntil = now + LOGIN_LOCK; rec.count = 0; rec.first = now; }
  loginFails.set(ip, rec);
}
function clearLoginFail(ip) { loginFails.delete(ip); }

// 全局限流：同一 IP 每分钟 600 次请求
const globalHits = new Map(); // ip -> { count, reset }
const GLOBAL_MAX = 600;
function globalThrottle(ip) {
  const now = Date.now();
  let rec = globalHits.get(ip);
  if (!rec || now > rec.reset) { rec = { count: 0, reset: now + 60000 }; globalHits.set(ip, rec); }
  rec.count += 1;
  return rec.count > GLOBAL_MAX;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, rec] of loginFails) if (now - rec.first > LOGIN_WINDOW && (!rec.lockedUntil || rec.lockedUntil < now)) loginFails.delete(ip);
  for (const [ip, rec] of globalHits) if (now > rec.reset) globalHits.delete(ip);
}, 5 * 60 * 1000).unref();

// ---------- 工具 ----------
function clientIp(req) {
  if (TRUST_PROXY) {
    const fwd = req.headers['x-forwarded-for'];
    if (fwd) return String(fwd).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}
function isHttps(req) {
  return !!req.socket.encrypted || COOKIE_SECURE_FORCE || (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https');
}
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('payload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function securityHeaders(res, isHtml) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; " +
    "worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'");
  if (isHtml) res.setHeader('Cache-Control', 'no-cache');
}
function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(body);
}

// ---------- 静态资源 ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.mp4': 'video/mp4', '.glb': 'model/gltf-binary',
};

function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.normalize(path.join(DIST, rel));
  if (!filePath.startsWith(DIST + path.sep)) { // 路径穿越防护
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      // SPA fallback：无扩展名的路径回退到 index.html
      if (!path.extname(rel)) {
        const index = path.join(DIST, 'index.html');
        securityHeaders(res, true);
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        fs.createReadStream(index).pipe(res);
        return;
      }
      res.writeHead(404); res.end('Not Found'); return;
    }
    const ext = path.extname(filePath).toLowerCase();
    securityHeaders(res, ext === '.html');
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size };
    if (rel.startsWith('/assets/')) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

// ---------- 服务 ----------
const server = http.createServer(async (req, res) => {
  const ip = clientIp(req);
  if (globalThrottle(ip)) { sendJson(res, 429, { error: '请求过于频繁' }); return; }

  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;

  try {
    // ----- API -----
    if (p === '/api/health' && req.method === 'GET') {
      sendJson(res, 200, { ok: true }); return;
    }

    if (p === '/api/auth/login' && req.method === 'POST') {
      if (!String(req.headers['content-type'] || '').includes('application/json')) {
        sendJson(res, 415, { error: '不支持的请求格式' }); return;
      }
      const locked = loginThrottle(ip);
      if (locked > 0) {
        sendJson(res, 429, { error: `尝试次数过多，请 ${Math.ceil(locked / 60)} 分钟后再试`, retryAfter: locked },
          { 'Retry-After': String(locked) });
        return;
      }
      let body;
      try { body = JSON.parse(await readBody(req)); } catch {
        sendJson(res, 400, { error: '请求体不合法' }); return;
      }
      const username = String(body.username || '');
      const password = String(body.password || '');
      const ok = username === USERNAME && password.length <= 128 && verifyPassword(password);
      if (!ok) {
        recordLoginFail(ip);
        console.log(`[auth] 登录失败 ip=${ip} user=${username.slice(0, 32)} time=${new Date().toISOString()}`);
        await new Promise((r) => setTimeout(r, 400)); // 拖延爆破
        sendJson(res, 401, { error: '用户名或密码错误' }); return;
      }
      clearLoginFail(ip);
      console.log(`[auth] 登录成功 ip=${ip} user=${username} time=${new Date().toISOString()}`);
      const token = signToken(username);
      const cookie = [
        `wind_token=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Strict',
        `Max-Age=${TOKEN_TTL}`, isHttps(req) ? 'Secure' : '',
      ].filter(Boolean).join('; ');
      sendJson(res, 200, { ok: true, user: { name: username } }, { 'Set-Cookie': cookie });
      return;
    }

    if (p === '/api/auth/logout' && req.method === 'POST') {
      sendJson(res, 200, { ok: true }, {
        'Set-Cookie': 'wind_token=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0',
      });
      return;
    }

    if (p === '/api/auth/me' && req.method === 'GET') {
      const user = verifyToken(parseCookies(req).wind_token);
      if (!user) { sendJson(res, 401, { error: '未登录或登录已过期' }); return; }
      sendJson(res, 200, { user: { name: user } });
      return;
    }

    if (p.startsWith('/api/')) { sendJson(res, 404, { error: '接口不存在' }); return; }

    // ----- 静态资源 -----
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405); res.end('Method Not Allowed'); return;
    }
    serveStatic(req, res, p);
  } catch (e) {
    console.error('[error]', e.message);
    if (!res.headersSent) sendJson(res, 500, { error: '服务器内部错误' });
  }
});

server.listen(PORT, () => {
  console.log(`[wind-cockpit] listening on :${PORT} (dist: ${fs.existsSync(DIST) ? DIST : '未找到，仅 API 模式'})`);
});
