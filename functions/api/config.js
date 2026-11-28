// GET /api/config
// 让前端探测「云端是否已经配好模型」。配好就返回 ok:true，页面会自动切到真模型对话。
// 环境变量（在部署平台的控制台里填，不要写进代码）：
//   MODEL_API_KEY  必填
//   MODEL_NAME     选填，默认 glm-4-flash
//   MODEL_API_BASE 选填，默认 https://open.bigmodel.cn/api/paas/v4

export async function onRequestGet({ env }) {
  const model = (env && env.MODEL_NAME) || 'glm-4-flash';
  const hasKey = !!(env && env.MODEL_API_KEY);
  return new Response(JSON.stringify({ ok: hasKey, model: model, apiBase: '/api/chat' }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}
