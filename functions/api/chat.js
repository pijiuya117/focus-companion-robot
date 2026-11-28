// POST /api/chat
// 云端同源代理：页面 → 本函数（同域，无跨域） → OpenAI 兼容接口。
// Key 只存在平台环境变量里，前端与仓库都拿不到。
// 环境变量：MODEL_API_KEY（必填）、MODEL_NAME、MODEL_API_BASE（选填）

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}

export async function onRequestPost({ request, env }) {
  const key = env && env.MODEL_API_KEY;
  if (!key) {
    return json({ error: 'model_not_configured', message: '云端还没有配置 MODEL_API_KEY' }, 503);
  }

  const base = ((env && env.MODEL_API_BASE) || 'https://open.bigmodel.cn/api/paas/v4')
    .replace(/\/+$/, '');
  const model = (env && env.MODEL_NAME) || 'glm-4-flash';

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ error: 'bad_request', message: '请求体不是合法 JSON' }, 400);
  }

  const messages = Array.isArray(body && body.messages) ? body.messages.slice(-10) : [];
  if (!messages.length) {
    return json({ error: 'bad_request', message: 'messages 为空' }, 400);
  }

  const payload = {
    model: body && body.model ? String(body.model) : model,
    messages: messages,
    temperature: 0.7,
    max_tokens: Math.min(Number(body && body.max_tokens) || 500, 800)
  };

  let upstream;
  try {
    upstream = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer ' + key
      },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    return json({ error: 'upstream_unreachable', message: String(e && e.message || e) }, 502);
  }

  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}
