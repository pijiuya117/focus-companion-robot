#!/usr/bin/env node
/* 专注陪伴型学习机器人 · 本地演示服务
 *
 * 作用有两个：
 *   1. 把当前目录当作网站托管出去（http://127.0.0.1:8787），避免 file:// 直接双击打开时的一些限制；
 *   2. 转发 /api/chat 到 OpenAI 兼容的大模型接口，API Key 只存在服务端，不写进前端代码、不进仓库。
 *
 * 启动：
 *   node server.js
 * 配置 Key（二选一，任选其一即可）：
 *   a) 环境变量：set MODEL_API_KEY=你的key  然后 node server.js
 *   b) 本地文件：项目根目录新建 .local/model.json，内容形如
 *      { "apiBase": "https://open.bigmodel.cn/api/paas/v4", "model": "glm-4-flash", "apiKey": "你的key" }
 *      （.local/ 已在 .gitignore 里，不会被提交）
 *
 * 没有配置 Key 时也能正常打开页面，对话会使用内置陪伴话术，不影响演示。
 */

'use strict';

var http = require('http');
var https = require('https');
var fs = require('fs');
var path = require('path');

var ROOT = __dirname;
var PORT = Number(process.env.PORT || 8787);
var CFG_PATH = path.join(ROOT, '.local', 'model.json');

function readCfg() {
  try {
    return JSON.parse(fs.readFileSync(CFG_PATH, 'utf8'));
  } catch (e) {
    return {};
  }
}

var cfg = readCfg();
var API_BASE = String(process.env.MODEL_API_BASE || cfg.apiBase || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, '');
var API_KEY = String(process.env.MODEL_API_KEY || cfg.apiKey || '');
var MODEL = String(process.env.MODEL_NAME || cfg.model || 'glm-4-flash');

var MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf'
};

function sendJson(res, code, obj) {
  var body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

/* 把请求转发给大模型接口 */
function proxyChat(req, res, rawBody) {
  if (!API_KEY) {
    sendJson(res, 503, { error: 'server_no_key', message: '本地服务没有配置模型 Key' });
    return;
  }

  var target = new URL(API_BASE + '/chat/completions');
  var payload = rawBody;
  try {
    var obj = JSON.parse(rawBody);
    if (!obj.model) obj.model = MODEL;
    payload = JSON.stringify(obj);
  } catch (e) {
    sendJson(res, 400, { error: 'bad_json' });
    return;
  }

  var options = {
    method: 'POST',
    hostname: target.hostname,
    port: target.port || 443,
    path: target.pathname + target.search,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + API_KEY,
      'Content-Length': Buffer.byteLength(payload)
    },
    timeout: 30000
  };

  var up = https.request(options, function (upRes) {
    var chunks = [];
    upRes.on('data', function (c) { chunks.push(c); });
    upRes.on('end', function () {
      var buf = Buffer.concat(chunks);
      res.writeHead(upRes.statusCode || 502, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store'
      });
      res.end(buf);
    });
  });

  up.on('timeout', function () { up.destroy(new Error('timeout')); });
  up.on('error', function (err) {
    sendJson(res, 502, { error: 'upstream_failed', message: String(err && err.message || err) });
  });
  up.end(payload);
}

function serveStatic(req, res, pathname) {
  var rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  var file = path.join(ROOT, rel);
  if (file.indexOf(ROOT) !== 0) { res.writeHead(403); res.end('forbidden'); return; }

  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(file).pipe(res);
  });
}

var server = http.createServer(function (req, res) {
  var url = new URL(req.url, 'http://127.0.0.1');

  if (req.method === 'GET' && url.pathname === '/api/config') {
    sendJson(res, 200, { ok: !!API_KEY, model: MODEL, apiBase: API_KEY ? '/api/chat' : '' });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/chat') {
    var chunks = [];
    req.on('data', function (c) { chunks.push(c); });
    req.on('end', function () { proxyChat(req, res, Buffer.concat(chunks).toString('utf8')); });
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(req, res, url.pathname);
    return;
  }

  res.writeHead(405);
  res.end('method not allowed');
});

server.listen(PORT, '127.0.0.1', function () {
  console.log('专注陪伴型学习机器人 · 本地演示');
  console.log('打开：http://127.0.0.1:' + PORT + '/index.html');
  console.log(API_KEY ? ('模型：' + MODEL + '（代理已就绪）') : '模型：未配置 Key，对话使用内置陪伴话术');
});
