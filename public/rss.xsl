<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="zh-CN">
      <head>
        <meta charset="utf-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title><xsl:value-of select="/rss/channel/title"/> · RSS 订阅</title>
        <style>
          body{margin:0;background:#f5f8fc;color:#33475b;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;line-height:1.8}
          main{max-width:680px;margin:0 auto;padding:64px 24px 96px}
          .badge{display:inline-block;color:#1479d6;font-size:13px;letter-spacing:.18em;font-weight:700}
          h1{color:#0b1f33;font-size:32px;line-height:1.3;margin:12px 0 8px}
          .desc{color:#5f7488;margin:0 0 28px}
          .box{background:#fff;border:1px solid #cfddec;border-radius:14px;padding:20px 22px;margin-bottom:36px}
          .box p{margin:0 0 12px}
          code{display:block;background:#eef5fc;border-radius:8px;padding:10px 14px;font-size:14px;word-break:break-all;color:#0b4f8a}
          h2{color:#0b1f33;font-size:20px;margin:0 0 8px}
          ul{list-style:none;margin:0;padding:0}
          li{padding:16px 0;border-bottom:1px solid #e2ecf5}
          li a{color:#0b1f33;text-decoration:none;font-weight:700;font-size:17px}
          li a:hover{color:#1479d6}
          .date{color:#8aa0b4;font-size:13px;margin-top:2px}
          .sum{color:#5f7488;font-size:14px;margin-top:4px}
          footer{margin-top:40px;color:#8aa0b4;font-size:13px}
          footer a{color:#1479d6}
        </style>
      </head>
      <body>
        <main>
          <span class="badge">RSS FEED</span>
          <h1><xsl:value-of select="/rss/channel/title"/></h1>
          <p class="desc"><xsl:value-of select="/rss/channel/description"/></p>
          <div class="box">
            <p>这是 RSS 订阅源。把下面这个链接复制到你的阅读器（Feedly、Inoreader、NetNewsWire 等）里添加订阅，新文章会自动送达。</p>
            <code>https://yandl.space/rss.xml</code>
          </div>
          <h2>最新文章</h2>
          <ul>
            <xsl:for-each select="/rss/channel/item">
              <li>
                <a href="{link}"><xsl:value-of select="title"/></a>
                <div class="date"><xsl:value-of select="pubDate"/></div>
                <div class="sum"><xsl:value-of select="description"/></div>
              </li>
            </xsl:for-each>
          </ul>
          <footer><a href="/">← 回到首页</a></footer>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
