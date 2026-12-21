// 豆瓣数据自动同步 Worker
// 每周一 10:52 (Asia/Shanghai) 由 Cron Trigger 触发：
// 抓取看过/想看 -> 下载新海报 -> 通过 GitHub API 提交到 my-blog 仓库 main 分支
// -> Cloudflare Pages 自动重新部署。无变化时不提交。
// 需要的 Secret: GITHUB_TOKEN（fine-grained PAT，仅 my-blog 仓库 Contents 读写）
//             SYNC_KEY（手动触发访问密钥，任意长随机串；定时任务不受影响）

const DOUBAN_ID = "204088971";
const OWNER = "happy-yjh";
const REPO = "my-blog";
const BRANCH = "main";
const CACHE_PATH = "src/data/douban-cache.json";
const RATING = { 5: "力荐", 4: "推荐", 3: "还行", 2: "较差", 1: "很差" };
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchRetry(url, options = {}, binary = false) {
  let last;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url, options);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return binary ? await res.arrayBuffer() : await res.text();
    } catch (e) {
      last = e;
      await sleep(3000 * (attempt + 1));
    }
  }
  throw last;
}

function unescapeHtml(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function scrape(kind, status) {
  const items = [];
  let start = 0;
  while (true) {
    const url = `https://movie.douban.com/people/${DOUBAN_ID}/${kind}?start=${start}&sort=time&rating=all&filter=all&mode=grid`;
    const html = await fetchRetry(url, { headers: HEADERS });
    const blocks = html.match(/class="item[\s\S]*?(?=class="item|$)/g) || [];
    if (!blocks.length) break;
    for (const b of blocks) {
      const sid = b.match(/subject\/(\d+)/);
      const img = b.match(/<img alt="([^"]*)" src="([^"]+)"/);
      const date = b.match(/class="date">(\d{4}-\d{2}-\d{2})/);
      const stars = b.match(/rating(\d)-t/);
      if (!sid || !img) continue;
      const s = stars ? parseInt(stars[1]) : 0;
      items.push({
        title: unescapeHtml(img[1]),
        status,
        link: `https://movie.douban.com/subject/${sid[1]}/`,
        date: date ? date[1] : "",
        stars: s,
        rating: RATING[s] || "",
        comment: "",
        poster: `/posters/${sid[1]}.svg`,
        _posterUrl: img[2],
        _sid: sid[1],
      });
    }
    if (blocks.length < 15) break;
    start += 15;
    await sleep(1200);
  }
  return items;
}

function ghHeaders(env) {
  return {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "douban-sync-worker",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function ghGetFile(env, path) {
  const res = await fetch(
    `https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}?ref=${BRANCH}`,
    { headers: ghHeaders(env) }
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub GET ${path}: HTTP ${res.status}`);
  return res.json();
}

function b64encodeBytes(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function b64encodeText(text) {
  return b64encodeBytes(new TextEncoder().encode(text));
}

async function ghPutFile(env, path, contentB64, message, sha) {
  const body = { message, content: contentB64, branch: BRANCH };
  if (sha) body.sha = sha;
  const res = await fetch(
    `https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`,
    {
      method: "PUT",
      headers: { ...ghHeaders(env), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    throw new Error(`GitHub PUT ${path}: HTTP ${res.status} ${await res.text()}`);
  }
  return res.json();
}

async function posterSvg(item) {
  const url = item._posterUrl.replace("s_ratio_poster", "m_ratio_poster");
  const buf = await fetchRetry(
    url,
    { headers: { ...HEADERS, Referer: "https://movie.douban.com/" } },
    true
  );
  const b64 = b64encodeBytes(buf);
  // 尺寸未知时用海报常见比例 320x480，img 标签会按容器缩放
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 480"><image width="320" height="480" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${b64}"/></svg>`;
}

export async function sync(env) {
  const items = [
    ...(await scrape("collect", "看过")),
    ...(await scrape("wish", "想看")),
  ];
  if (items.length < 50) {
    throw new Error(`scraped only ${items.length} items, aborting`);
  }

  // 与仓库现有缓存对比，无变化直接结束
  const existing = await ghGetFile(env, CACHE_PATH);
  let oldItems = [];
  if (existing?.content) {
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(existing.content.replace(/\n/g, "")), (c) =>
        c.charCodeAt(0)
      )
    );
    oldItems = JSON.parse(text);
  }
  const key = (i) => `${i.link}|${i.status}`;
  const oldKeys = new Set(oldItems.map(key));
  const newKeys = new Set(items.map(key));
  const added = items.filter((i) => !oldKeys.has(key(i)));
  const removed = oldItems.filter((i) => !newKeys.has(key(i)));

  const clean = items.map(({ _posterUrl, _sid, ...rest }) => rest);
  const newCacheText = JSON.stringify(clean);
  const oldCacheText = JSON.stringify(oldItems);
  if (!added.length && !removed.length && newCacheText === oldCacheText) {
    return { changed: false, total: items.length };
  }

  // 先补新海报（已存在的跳过），再提交缓存
  for (const item of added) {
    const path = `public/posters/${item._sid}.svg`;
    const found = await ghGetFile(env, path);
    if (!found) {
      const svg = await posterSvg(item);
      await ghPutFile(env, path, b64encodeText(svg), "chore: 同步豆瓣数据");
    }
  }
  await ghPutFile(
    env,
    CACHE_PATH,
    b64encodeText(newCacheText),
    "chore: 同步豆瓣数据",
    existing?.sha
  );
  return {
    changed: true,
    total: items.length,
    added: added.length,
    removed: removed.length,
  };
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      sync(env).then(
        (r) => console.log("douban sync", JSON.stringify(r)),
        (e) => console.error("douban sync failed", e.message)
      )
    );
  },
  // 手动触发：部署后访问 Worker 地址带 ?key=<SYNC_KEY> 立即同步一次（方便验证）
  async fetch(request, env) {
    const key = new URL(request.url).searchParams.get("key");
    if (!env.SYNC_KEY || key !== env.SYNC_KEY) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
    try {
      const r = await sync(env);
      return Response.json(r);
    } catch (e) {
      return Response.json({ error: e.message }, { status: 500 });
    }
  },
};
