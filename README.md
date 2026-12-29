# Vision Journal

A quiet, local-first trading journal inside Obsidian, on computer and phone. Every trade is a Markdown note in your own vault.

> **TrueVision keys are paid.** The journal is free: logging, reviews, accounts and statistics need no account or key, run on your device and work offline. The TrueVision options and order flow pages need TrueVision keys, which are a paid service sold separately.

![The Vision dashboard with net profit, the running total and recent trades](screenshots/1-dashboard.png)

All trades and figures in these pictures are made up.

## Journal, analytics and calendar

![The journal, with trades listed by day and their setups and results](screenshots/2-journal.png)

![Analytics, showing win rate, average win and loss, and results by setup and weekday](screenshots/3-analytics.png)

![The calendar, with the profit or loss of each day in a month](screenshots/4-calendar.png)

## TrueVision

Each page asks one question, answers it, and says what would change the answer.

![TrueVision asking "Is money behind the move?" with the answer and what would change it](screenshots/5-truevision.png)

## A trading day

Before the open, while the market is live, and after the close.

![The session panel before the open, during the session and after the close](screenshots/6-session.png)

## Five themes

Vision, monopo, Vision Pro Ultra Max, Cursor and trueLAB.

![The dashboard in the five themes, side by side](screenshots/7-themes.png)

## Share cards

A trade, a day or a month as a picture, drawn in the theme you use.

![Five share cards, one from each theme](screenshots/8-share-cards.png)

## Wrapped

Your month as a story, drawn from your own trades.

![Three pages of a monthly Wrapped](screenshots/9-wrapped.png)

## On a phone

![Vision on four phones, showing the dashboard, calendar, TrueVision and Wrapped](screenshots/phone.png)

## Features

- **Trades are Markdown notes.** Entry, exit, size, fees, account, setups, mistakes, feelings, grade and notes, readable without the plugin.
- **Import.** CSV and platform files from Tradovate, TopstepX, NinjaTrader, Rithmic, Sierra Chart, TradingView, cTrader, MetaTrader, IBKR, Bybit, Hyperliquid, Blofin and more, with time-zone conversion.
- **Dashboard and analytics.** Net profit and loss, expectancy, win rate, R, drawdown, durations, setups and a calendar. You can hide the money.
- **Accounts and prop firms.** Evaluation phases, trailing drawdown, daily loss limits and payout rules.
- **Reviews.** Daily and weekly reviews, lessons and a Study tab.
- **Session panel.** It shows the plan, goal and checklist before the open, the Trade Gate while the market is live, and the day review after the close. The Trade Gate asks your own yes or no questions.
- **TrueVision.** News, volatility, net drift, levels, exposure, hedging, order flow and footprint, each answering a question. News needs no key; the others need your own TrueVision keys, which are a paid service. It is not financial advice.
- **Share cards, certificates and milestones** in the design of your theme, with Night or Day.
- **Wrapped.** A monthly story of your own trading.
- **Five themes.** Vision, monopo, Vision Pro Ultra Max, Cursor and trueLAB, each light or dark, with optional backgrounds.
- **English and Vietnamese.**

The matching Obsidian theme, for notes and the rest of the window, is [Vision by daniel](https://github.com/danieomai/vision-theme).

## Installation

### From Obsidian Community Plugins

1. Open **Settings → Community plugins → Browse**.
2. Search for **Vision Journal**, then **Install** and **Enable**.

### By hand

1. Download `main.js`, `manifest.json` and `styles.css` from the latest [GitHub release](https://github.com/danieomai/vision-obsidian/releases/latest).
2. Create the folder `plugins/vision-journal/` inside your vault's configuration folder (usually `.obsidian`) and copy the three files into it.
3. Reload Obsidian and enable **Vision Journal** under **Settings → Community plugins**.

Needs Obsidian 1.6.6 or newer. Backgrounds are a separate download: get `vision-backgrounds.zip` from the [backgrounds release](https://github.com/danieomai/vision-obsidian/releases/tag/backgrounds) and put the "Vision Backgrounds" folder at the top of your vault.

## Network Usage and external services

Trade logging, reviews, accounts and statistics work without any account or key. TrueVision's options and order flow pages need your own TrueVision keys, which are a paid service.

Your trade notes, reviews, accounts and settings stay in your vault. These are the requests the plugin makes, and when:

- **Economic calendar.** From **Forex Factory**, `https://nfs.faireconomy.media`. Once a day, shortly after Obsidian opens. If today's copy is missing, the Session panel, a calendar card or TrueVision's News page asks for it again. TrueVision's Brief and Plan read the saved copy.
- **TrueVision News, no key.** While the News page is open, and at most every 15 minutes, it reads public headline feeds from **Bloomberg** `https://feeds.bloomberg.com`, **CNBC** `https://www.cnbc.com`, **MarketWatch** `https://feeds.content.dowjones.io`, **BBC** `https://feeds.bbci.co.uk`, the **Federal Reserve** `https://www.federalreserve.gov` and **Google News** `https://news.google.com`. Nothing from your journal is sent.
- **TrueVision options, optional.** If you enter a TrueVision server and key, the option pages and the day's plan request market data from that server and send it your key.
- **TrueVision order flow, optional.** If you enter a TrueVision Orderflow key, the Brief, Plan, Order flow and Footprint pages and the **Flow** tab of NQ, MNQ, ES and MES trades request data from `https://trtrade1.xyz` and send it that key. Plan and Order flow refresh about once a minute while they are on screen and the market is trading.
- **Yahoo Finance**, `https://query1.finance.yahoo.com`. Price bars when you open a trade's **Chart** tab or a share card that draws the price line, the future's price for TrueVision's levels, and the VIX beside the order flow.
- **Databento**, `https://hist.databento.com`. Only if you add your own key, for 1-second futures bars.
- **Exchange rates**, `https://open.er-api.com`. When you choose a display currency other than US dollars. It needs no key and sends nothing about you.
- **Pictures you paste as a link.** The plugin downloads the image at that address, including TradingView snapshots from `https://s3.tradingview.com`.
- **Video, music and lyrics.** Only when you add a link or play something. **YouTube** `https://www.youtube.com` and `https://i.ytimg.com`, **SoundCloud** `https://soundcloud.com` and `https://w.soundcloud.com`, **TikTok** `https://www.tiktok.com`, **Instagram** share links on desktop, **Radio Browser** `https://de1.api.radio-browser.info` and the station you play (each station streams from its own server), and **LRCLIB** `https://lrclib.net` for lyrics.

## Optional desktop files and tools

These are off on phones.

- **Export folder.** You can choose a folder outside your vault for saved cards and videos.
- **`yt-dlp` and `ffmpeg`.** If they are installed and switched on in Settings, Vision runs them without a shell to download a video link or render a card clip.
- **macOS window buttons.** With edge hiding on, Vision changes the visibility of Obsidian's window buttons.

## Typefaces and licences

The fonts are inside the plugin. Nothing is loaded from a font service.

**Inter**, **Inter Tight**, **Geist Mono**, **Onest**, **JetBrains Mono**, **Instrument Serif** and **Cormorant Garamond**, all under the SIL Open Font License 1.1. The licence texts are in [`plugin/fonts/`](plugin/fonts).

## Third-party code

The Fluted Glass background shader is adapted from [Paper Shaders](https://shaders.paper.design/fluted-glass), used under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0).

Prop firm and trading platform names and logos belong to their owners. Vision Journal is not affiliated with them.

## License

[MIT](LICENSE)
