// 团子工坊每日签到（Egern 原生脚本，抓 token 版，不需要填密码）
// - 你在浏览器打开团子工坊并登录后，脚本会自动捕获 Authorization token 存本地
// - 每天定时用这个 token 签到；token 过期会通知你重新打开网站登录一次
export default async function (ctx) {
  const API = "https://api.tuanzigf.com/api/v1";
  const notify = (body) => ctx.notify({ title: "团子工坊签到", body });

  // 抓取模式：http_request 脚本触发时，保存请求头里的 Authorization
  if (ctx.request) {
    try {
      const auth = ctx.request.headers.get("authorization") || ctx.request.headers["authorization"];
      if (auth) {
        const old = ctx.storage.get("tuanzi_token");
        if (auth !== old) {
          ctx.storage.set("tuanzi_token", auth);
          if (!old) notify("token 获取成功，之后每天自动签到");
        }
      }
    } catch (e) {}
    return; // 透传，不修改请求
  }

  // 定时模式：用存好的 token 签到
  const token = ctx.storage.get("tuanzi_token");
  if (!token) {
    notify("还没抓到 token：先在浏览器打开 app.tuanzigf.com 登录一次");
    return;
  }

  async function request(method, path) {
    const headers = { "Content-Type": "application/json", "Authorization": token };
    const resp = method === "GET"
      ? await ctx.http.get(API + path, { headers, timeout: 15000 })
      : await ctx.http.post(API + path, { headers, body: {}, timeout: 15000 });
    let data = null;
    try { data = await resp.json(); } catch (e) {}
    return { status: resp.status, data };
  }

  try {
    const st = await request("GET", "/user/checkin");
    if (st.status === 401 || st.status === 403) {
      ctx.storage.delete("tuanzi_token");
      notify("token 已过期：打开 app.tuanzigf.com 重新登录一次即可");
      return;
    }
    const info = (st.data && st.data.data) || {};
    const already = info.checked_in === true || info.is_checked === true ||
      info.today_checked === true || info.checked === true;
    if (already) {
      notify("今天已经签过了");
      return;
    }

    const r = await request("POST", "/user/checkin");
    const d = (r.data && r.data.data) || {};
    const msg = (r.data && r.data.message) || d.message || "";
    if (r.status >= 200 && r.status < 300) {
      const reward = d.reward || d.traffic || d.amount || d.points || "";
      notify("签到成功" + (reward ? "，奖励：" + reward : "") + (msg ? "（" + msg + "）" : ""));
    } else if (/已签|already/i.test(msg)) {
      notify("今天已经签过了");
    } else {
      notify("签到失败：" + (msg || "HTTP " + r.status));
    }
  } catch (e) {
    notify("签到出错：" + (e && e.message ? e.message : String(e)));
  }
}
