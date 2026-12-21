---
title: '让博客自己更新豆瓣数据：Cloudflare Worker 定时同步'
description: '用 Cloudflare Worker 的 Cron 触发器，每周自动抓取豆瓣看过/想看，经 GitHub API 提交仓库，Pages 自动部署，全程不依赖任何人的电脑。'
pubDate: '2026-12-21'
tags: ['Cloudflare', 'Worker', '自动化', '博客搭建']
---

## 背景

博客的关于我页展示豆瓣「看过 / 想看」数据。之前的做法是本地跑一个 Python 脚本抓取、生成缓存 JSON 和海报文件，再提交到仓库。问题是：同步依赖有人记得跑脚本，电脑关机就停。

目标：网站自己定时获取，零人工。

## 方案选型

对比了三条路：

1. **GitHub Actions**：仓库里放定时工作流跑同步脚本。标准做法，但我的 GitHub 集成没有 workflows 权限，文件推不上去，需要手动粘贴。
2. **页面运行时抓取**：访客打开页面时实时请求豆瓣。豆瓣有反爬和跨域限制，不稳定，还会暴露账号信息，排除。
3. **Cloudflare Worker + Cron 触发器**：博客本来就部署在 Cloudflare Pages 上，再加一个 Worker 定时运行，抓数据、提交仓库、Pages 自动重新部署，全程在云端。

选了第 3 条。

## 实现

Worker 代码放在仓库 `workers/douban-sync/src/index.js`，逻辑分四步：

1. **抓取**：分页请求豆瓣个人主页的 collect（看过）和 wish（想看）列表页，正则解析出标题、条目链接、标记日期、星级和海报地址。只抓看过/想看，不抓短评。
2. **对比**：通过 GitHub API 读取仓库里现有的 `src/data/douban-cache.json`，和新抓的数据按「链接 + 状态」对比。无变化直接结束，不产生提交。
3. **补海报**：新增条目的海报下载下来，base64 内嵌进 SVG 文件存到 `public/posters/`，和原有海报格式一致。
4. **提交**：用 GitHub Contents API 把海报和缓存 JSON 提交到 `main` 分支，Cloudflare Pages 检测到提交后自动重新部署。

几个保护措施：

- 抓取结果少于 50 条自动中止，防止豆瓣改版或被限流时把现有数据冲掉。
- 手动触发地址带访问密钥校验（`?key=...`），没密钥返回 401，防止别人知道网址后反复触发。
- GitHub 令牌用 fine-grained PAT，只给这一个仓库的 Contents 读写权限，泄露影响面最小。

## 一次性配置

1. **GitHub 生成令牌**：Settings → Developer settings → Fine-grained tokens，只选博客仓库，Repository permissions 里 Contents 设为 Read and write。有效期选一年，到期 GitHub 会发邮件提醒续。
2. **Cloudflare 创建 Worker**：Workers 和 Pages → 创建应用程序 → 从 Hello World 开始，名字填 `douban-sync`，部署后进「编辑代码」，把仓库里 `index.js` 的内容全量粘贴替换，再部署。
3. **填密钥**：Worker 设置 → 运行时变量和密钥，添加两个 Secret：`GITHUB_TOKEN` 填上一步的令牌，`SYNC_KEY` 自己编一串长随机字符。
4. **设定时**：设置 → 触发事件 → Cron 触发器，表达式 `52 2 * * 1`。注意 Cron 用 UTC 时间，这个表达式是 UTC 周日 02:52，即北京时间周一 10:52。
5. **验证**：浏览器打开 Worker 网址带上 `?key=<SYNC_KEY>`，返回 `{"changed":false,"total":368}` 说明抓取和对比都通了（无变化所以不提交）。

## 踩过的坑

- **令牌千万不要发到聊天里**。生成后只填进 Cloudflare 密钥，发出去等于公开，作废重生成。
- **Cloudflare 登录方式**：当初用 GitHub 注册的账号，邮箱密码登不了，要点 GitHub 快捷登录。别新注册账号，新账号里没有博客。
- **Cron 时区**：表达式按 UTC 算，北京时间要减 8 小时换算，星期也会差一天。
- **令牌有效期**：默认 30 天太短，到期同步会悄悄停掉。选一年并留意续期邮件。

## 效果

每周一 10:52，Worker 自动抓豆瓣、有新标记就提交、Pages 自动部署。本地脚本和人工同步都退役了，博客数据自己会更新。
