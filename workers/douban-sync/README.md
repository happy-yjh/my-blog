# 豆瓣自动同步 Worker

每周一 10:52（Asia/Shanghai）自动抓取豆瓣看过/想看，下载新海报，
通过 GitHub API 提交到本仓库 `main` 分支，Cloudflare Pages 随即重新部署。
无变化时不提交。抓取少于 50 条自动中止，保护现有数据。

## 一次性配置

1. GitHub 生成 fine-grained PAT：Settings → Developer settings →
   Fine-grained tokens → 只选 `happy-yjh/my-blog` 仓库，
   Repository permissions 里 Contents 设为 Read and write。
2. 部署 Worker（二选一）：
   - 本地：`cd workers/douban-sync && npx wrangler deploy`，
     然后 `npx wrangler secret put GITHUB_TOKEN` 粘贴上面的 PAT，
     再 `npx wrangler secret put SYNC_KEY` 设一个长随机串。
   - Cloudflare 控制台：Workers & Pages → Create Worker，
     把 `src/index.js` 内容粘贴进去，Settings → Triggers 加 Cron
     `52 2 * * 1`，Settings → Variables and Secrets 加
     `GITHUB_TOKEN` 和 `SYNC_KEY`（长随机串）。
3. 验证：浏览器打开 Worker 地址并带 `?key=<SYNC_KEY>`，
   返回 JSON 显示同步结果即成功。不带密钥访问返回 401，正常。

之后全自动，不依赖任何人的电脑。
