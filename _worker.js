// Cloudflare Pages 高级模式入口（放在输出目录根部，文件名必须是 _worker.js）
// 作用：静态页面走 ASSETS，/api/config 与 /api/chat 走同源代理，Key 只存在环境变量里。
// 需要配置的环境变量（Pages → Settings → Environment variables，加密保存）：
//   MODEL_API_KEY   必填
//   MODEL_NAME      选填，默认 glm-4-flash
//   MODEL_API_BASE  选填，默认 https://open.bigmodel.cn/api/paas/v4

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*'
    }
  });
}

async function handleConfig(env) {
  const model = (env && env.MODEL_NAME) || 'glm-4-flash';
  const hasKey = !!(env && env.MODEL_API_KEY);
  return json({ ok: hasKey, model: model, apiBase: '/api/chat' });
}

async function handleChat(request, env) {
  const key = env && env.MODEL_API_KEY;
  if (!key) return json({ error: 'model_not_configured', message: '云端还没有配置 MODEL_API_KEY' }, 503);

  const base = ((env && env.MODEL_API_BASE) || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, '');
  const model = (env && env.MODEL_NAME) || 'glm-4-flash';

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ error: 'bad_request', message: '请求体不是合法 JSON' }, 400);
  }
  const messages = Array.isArray(body && body.messages) ? body.messages.slice(-10) : [];
  if (!messages.length) return json({ error: 'bad_request', message: 'messages 为空' }, 400);

  const payload = {
    model: (body && body.model) ? String(body.model) : model,
    messages: messages,
    temperature: 0.7,
    max_tokens: Math.min(Number(body && body.max_tokens) || 500, 800)
  };

  let upstream;
  try {
    upstream = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    return json({ error: 'upstream_unreachable', message: String((e && e.message) || e) }, 502);
  }
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/config') return handleConfig(env);
    if (url.pathname === '/api/chat') {
      if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      return handleChat(request, env);
    }

    return env.ASSETS.fetch(request);
  }
};
