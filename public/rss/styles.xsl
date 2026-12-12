<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes" />
  <xsl:template match="/">
    <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title><xsl:value-of select="/rss/channel/title" /> · RSS 订阅</title>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <style>
          :root {
            --bg: #f8f6f1;
            --card: #fffdf9;
            --subtle: #f0ece3;
            --text: #171614;
            --secondary: #524e48;
            --muted: #847e74;
            --border: #e5dfd3;
            --accent: #c45335;
            --accent-soft: rgba(196, 83, 53, 0.1);
          }
          @media (prefers-color-scheme: dark) {
            :root {
              --bg: #0e0e10;
              --card: #161619;
              --subtle: #1e1e22;
              --text: #f3efe8;
              --secondary: #a8a299;
              --muted: #757068;
              --border: #26252a;
              --accent: #e57a5c;
              --accent-soft: rgba(229, 122, 92, 0.14);
            }
          }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
            background: var(--bg);
            color: var(--text);
            line-height: 1.75;
            -webkit-font-smoothing: antialiased;
          }
          .wrap {
            max-width: 760px;
            margin: 0 auto;
            padding: 3rem 1.4rem 5rem;
          }
          .banner {
            background: var(--card);
            border: 1px solid var(--border);
            border-radius: 16px;
            padding: 1.75rem;
            margin-bottom: 2.5rem;
          }
          .kicker {
            display: inline-flex;
            align-items: center;
            gap: 0.45rem;
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 0.72rem;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: var(--accent);
            background: var(--accent-soft);
            padding: 0.22rem 0.65rem;
            border-radius: 999px;
            margin-bottom: 0.85rem;
          }
          h1 {
            margin: 0 0 0.55rem;
            font-family: 'Noto Serif SC', 'Songti SC', Georgia, serif;
            font-size: 1.85rem;
            line-height: 1.25;
            letter-spacing: -0.02em;
          }
          .desc {
            margin: 0 0 1.25rem;
            color: var(--secondary);
            font-size: 0.96rem;
          }
          .guide {
            margin: 0 0 1.25rem;
            padding: 0.85rem 1rem;
            border-radius: 10px;
            background: var(--subtle);
            border: 1px solid var(--border);
            font-size: 0.86rem;
            color: var(--secondary);
          }
          .feed-box {
            display: flex;
            flex-wrap: wrap;
            gap: 0.6rem;
            align-items: center;
          }
          .feed-url {
            flex: 1;
            min-width: 220px;
            padding: 0.55rem 0.85rem;
            border-radius: 10px;
            border: 1px solid var(--border);
            background: var(--bg);
            color: var(--text);
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 0.84rem;
          }
          .btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 0.56rem 1.15rem;
            border-radius: 999px;
            font-size: 0.85rem;
            font-weight: 600;
            text-decoration: none;
            cursor: pointer;
            border: 1px solid transparent;
            transition: opacity 0.18s ease, background-color 0.18s ease;
          }
          .btn-primary {
            background: var(--text);
            color: var(--bg);
          }
          .btn-primary:hover {
            background: var(--accent);
            color: #ffffff;
          }
          .btn-ghost {
            background: var(--bg);
            color: var(--secondary);
            border-color: var(--border);
          }
          .btn-ghost:hover {
            color: var(--accent);
            border-color: var(--accent);
          }
          .section-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding-bottom: 0.7rem;
            margin-bottom: 0.5rem;
            border-bottom: 1px solid var(--border);
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 0.78rem;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--muted);
          }
          .item {
            display: block;
            padding: 1.25rem 0.85rem;
            margin: 0 -0.85rem;
            border-bottom: 1px solid var(--border);
            border-radius: 12px;
            text-decoration: none;
            color: inherit;
            transition: background-color 0.18s ease;
          }
          .item:last-child { border-bottom: none; }
          .item:hover { background: var(--card); }
          .item-title {
            margin: 0 0 0.35rem;
            font-family: 'Noto Serif SC', 'Songti SC', Georgia, serif;
            font-size: 1.18rem;
            font-weight: 600;
            color: var(--text);
          }
          .item:hover .item-title { color: var(--accent); }
          .item-desc {
            margin: 0 0 0.45rem;
            font-size: 0.9rem;
            color: var(--secondary);
          }
          .item-meta {
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 0.75rem;
            color: var(--muted);
          }
        </style>
      </head>
      <body>
        <div class="wrap">
          <div class="banner">
            <div class="kicker">RSS 2.0 FEED</div>
            <h1><xsl:value-of select="/rss/channel/title" /></h1>
            <p class="desc"><xsl:value-of select="/rss/channel/description" /></p>
            <div class="guide">
              这是一个标准的 <strong>RSS 订阅源</strong>。将下方链接复制到任意 RSS 阅读器（如 Follow、Inoreader、Feedly、NetNewsWire、Reeder），即可在新文章发布时第一时间收到更新推送，无算法打扰。
            </div>
            <div class="feed-box">
              <input id="rss-url-input" class="feed-url" type="text" readonly="readonly">
                <xsl:attribute name="value"><xsl:value-of select="/rss/channel/link" />rss.xml</xsl:attribute>
              </input>
              <button id="copy-rss-btn" type="button" class="btn btn-primary">复制订阅地址</button>
              <a class="btn btn-ghost">
                <xsl:attribute name="href"><xsl:value-of select="/rss/channel/link" /></xsl:attribute>
                返回博客首页
              </a>
            </div>
          </div>

          <div class="section-head">
            <span>最新文章预览</span>
            <span>共 <xsl:value-of select="count(/rss/channel/item)" /> 篇</span>
          </div>

          <div>
            <xsl:for-each select="/rss/channel/item">
              <a class="item">
                <xsl:attribute name="href"><xsl:value-of select="link" /></xsl:attribute>
                <div class="item-title"><xsl:value-of select="title" /></div>
                <p class="item-desc"><xsl:value-of select="description" /></p>
                <div class="item-meta"><xsl:value-of select="pubDate" /></div>
              </a>
            </xsl:for-each>
          </div>
        </div>
        <script>
          <![CDATA[
          (function () {
            var input = document.getElementById('rss-url-input');
            var btn = document.getElementById('copy-rss-btn');
            if (input) {
              input.value = window.location.href;
            }
            if (btn && input) {
              btn.addEventListener('click', function () {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                  navigator.clipboard.writeText(input.value).then(function () {
                    btn.textContent = '已复制 ✓';
                    setTimeout(function () { btn.textContent = '复制订阅地址'; }, 1800);
                  });
                } else {
                  input.select();
                  document.execCommand('copy');
                  btn.textContent = '已复制 ✓';
                  setTimeout(function () { btn.textContent = '复制订阅地址'; }, 1800);
                }
              });
            }
          })();
          ]]>
        </script>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
