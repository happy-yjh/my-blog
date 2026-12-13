# 浪浪山小鱼的个人技术站

基于 [Astro](https://astro.build/) 构建的个人博客与数字花园，线上地址：<https://yandl.space>。

## 内容

- 技术博客：学习笔记、踩坑心得与技术总结
- 网站推荐：开发文档、实用工具与设计资源导航
- 在线小工具：轻量网页工具集合
- Steam / 豆瓣书影：游戏与书影音动态展示

## 本地开发

需要 Node.js >= 22.12.0。

```sh
npm install
npm run dev
```

常用命令：

| 命令 | 说明 |
| :-- | :-- |
| `npm run dev` | 启动本地开发服务器 |
| `npm run build` | 构建生产站点到 `dist/` |
| `npm run preview` | 本地预览构建结果 |

## 发新文章

在 `src/content/blog/` 下新建 Markdown 文件，frontmatter 至少包含：

```md
---
title: '文章标题'
description: '一句话描述'
pubDate: '2026-01-01'
---
```

## 部署

代码托管于 GitHub，通过 Cloudflare Pages 分发。推送到 `main` 分支后自动构建部署。
