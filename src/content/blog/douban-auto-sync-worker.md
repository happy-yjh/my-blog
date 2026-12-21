---
title: '基于 Cloudflare Worker 的豆瓣数据定时同步方案'
description: '利用 Cloudflare Worker 的 Cron 触发器实现豆瓣标记数据的周期性抓取，经 GitHub API 写入仓库并触发 Pages 自动部署，构建无人工干预的数据同步链路。'
pubDate: '2026-12-21'
tags: ['Cloudflare', 'Worker', '自动化', '博客搭建']
---

## 背景

本站「关于我」页面展示豆瓣「看过 / 想看」标记数据。原有方案依赖本地 Python 脚本手动执行：抓取列表页、生成缓存 JSON 与海报文件、提交至仓库。该方案的缺陷在于同步过程与人工操作强绑定，执行环境不可用时数据即停止更新。

本文记录一套云端定时同步方案的完整实现，目标为零人工干预。

## 方案概述

本站部署于 Cloudflare Pages，故采用同平台的 **Cloudflare Worker + Cron 触发器**：Worker 按计划周期运行，完成数据抓取、差异比对与仓库写入，Pages 监听仓库变更并自动重新部署。整条链路运行于云端，不依赖本地设备。

## 实现细节

Worker 代码位于仓库 `workers/douban-sync/src/index.js`，执行流程分为四个阶段：

1. **数据抓取**：分页请求豆瓣个人主页的 collect（看过）与 wish（想看）列表页，通过正则解析条目标题、链接、标记日期、星级及海报地址。抓取范围限定于标记状态，不包含短评内容。
2. **差异比对**：经 GitHub API 读取仓库内现有缓存 `src/data/douban-cache.json`，以「条目链接 + 标记状态」为键与新数据比对。无差异时直接终止，不产生提交，避免无意义的部署。
3. **海报补全**：新增条目的海报下载后以 base64 编码内嵌至 SVG 文件，存放于 `public/posters/`，与既有海报格式保持一致。
4. **仓库写入**：通过 GitHub Contents API 将海报与缓存 JSON 提交至 `main` 分支，Cloudflare Pages 随即触发重新部署。

异常防护措施包括：

- 抓取结果低于 50 条时自动中止，防止目标站点改版或限流导致现有数据被异常结果覆盖。
- 手动触发接口设置访问密钥校验，无密钥请求返回 401，避免接口地址泄露后被第三方反复调用。
- GitHub 访问令牌采用 fine-grained PAT，权限限定为单一仓库的 Contents 读写，最小化泄露影响面。

## 配置步骤

1. **生成 GitHub 令牌**：Settings → Developer settings → Fine-grained tokens，仓库范围限定为本站仓库，Repository permissions 中 Contents 设为 Read and write。有效期设置为一年，到期前 GitHub 将发送邮件提醒续期。
2. **创建 Worker**：Cloudflare 控制台「Workers 和 Pages」→ 创建应用程序 → 从 Hello World 开始，命名为 `douban-sync`；部署后进入代码编辑器，以仓库中 `index.js` 的内容全量替换默认代码并重新部署。
3. **配置密钥**：Worker 设置 → 运行时变量和密钥，添加两个 Secret：`GITHUB_TOKEN` 为上一步生成的令牌，`SYNC_KEY` 为自设的长随机字符串。
4. **设置定时触发**：设置 → 触发事件 → Cron 触发器，表达式为 `52 2 * * 1`。Cron 表达式以 UTC 计时，该表达式对应 UTC 周日 02:52，即北京时间周一 10:52。
5. **验证**：访问 Worker 地址并携带 `?key=<SYNC_KEY>` 参数，返回 `{"changed":false,"total":368}` 表明抓取与比对链路正常（数据无变化，故未产生提交）。

## 注意事项

- **令牌保密**：访问令牌生成后仅应填入 Cloudflare 密钥配置，不得经聊天工具等渠道传输；一旦泄露须立即作废并重新生成。
- **账号登录方式**：Cloudflare 账号以 GitHub 第三方登录注册，邮箱密码方式无法登录，须使用 GitHub 快捷登录。切勿新建账号，新账号下不存在本站项目。
- **Cron 时区换算**：表达式按 UTC 解析，换算北京时间需加 8 小时，星期亦相应偏移一日。
- **令牌有效期**：默认值 30 天过短，到期后同步将静默停止。应设置较长有效期并关注续期提醒。

## 运行效果

每周一 10:52，Worker 自动执行抓取与比对，存在新增标记时写入仓库并触发部署。本地脚本与人工同步流程已退役，站点数据实现自主更新。
