# Paw & Sage — Project Context

## What Is This?
Obsidian Vault for the Paw & Sage content business (pawandsage.com).
Affiliate blog + Pinterest + Short-Form Video in the cat behavior niche.
Part of a broader Financial Independence strategy alongside the CatPlay iOS app.

## Owner
Pascal Paternoga, 28 (born June 11, 1997). Project Manager at Wirtschaftsförderung Sachsen GmbH (WFS) in Dresden.
Building Paw & Sage and CatPlay as side projects alongside full-time job.
Long-term goal: emigrate with partner Pauline, achieve financial independence through location-independent digital income.
Target: €6-8k net/month by age 32-34, €10-12k by 35.

## Revenue Architecture
Pascal's FI model is a portfolio of 3-4 digital revenue streams:
1. **CatPlay App** — iOS subscription app for cat play tracking (€3.99/mo or €29.99/yr)
2. **Paw & Sage** — Pinterest-to-blog affiliate + display ad business (THIS PROJECT)
3. **App #2 (tbd)** — Second subscription micro-app (planned for Month 4+)
4. **App #3 (tbd)** — Third micro-app (planned for Month 6+)

## Paw & Sage Business Model
- **Traffic Sources**: Pinterest (primary, months 1-6), Google SEO (secondary, builds over time), Short-form video (TikTok/Reels/Shorts, from month 3)
- **Monetization**: Amazon Associates affiliate links (4% commission, currently the only active affiliate program), Display ads (Ezoic from ~month 4), Email list (ConvertKit, from month 3)
- **Content Volume**: 2 articles/week, 5 Pinterest pins per article, 5 videos/week from month 3
- **6-Month Target**: 48 articles, 192 pins, 80 videos, $800-1,800/month revenue

## Vault Structure
- `00-Dashboard/` — KPIs, Weekly Reviews, Home dashboard
- `01-Strategy/` — All strategy documents (content, Pinterest, video, affiliate, FI roadmap)
- `02-Articles/` — Blog articles: `drafts/` for WIP, `published/` for live articles
- `03-Pinterest/` — Board plan, pin tracker, pin design concepts
- `04-Video/` — Video plan, scripts, batch SOP
- `05-CatPlay/` — App development (separate revenue stream)
- `06-SOPs/` — Standard Operating Procedures for all recurring tasks
- `07-Resources/` — Brand voice, keyword research, affiliate links, templates
- `08-Archive/` — Completed/outdated items

## How Claude Code Should Work Here
- **Articles**: Always SEO-optimized, 800-1200 words, affiliate product slots marked as `[AFFILIATE: Product Name ($price)]`. Internal links to existing published articles where relevant.
- **Brand Voice**: Warm, knowledgeable, never preachy. Like a friend who happens to be a cat expert. No clickbait, no fluff, no "as a cat parent you know..." filler.
- **Language**: Articles in English, internal notes/strategy in German
- **Every article needs**: Primary keyword, secondary keywords, 3-5 affiliate products, 5 Pinterest pin concepts (follow the 5-pin formula in `06-SOPs/Pinterest-Posting-SOP.md`), 2-3 video script ideas
- **File naming**: `XX-slug-name.md` (e.g., `01-why-cat-knocks-things-off.md`)
- **Pinterest + IG Reel covers**: Always create these covers through one complete image-generation prompt that renders the full finished cover in the established Paw & Sage Pinterest style. Do **not** generate only a background photo and then rebuild typography locally with system fonts. The source of truth is the existing Pinterest cover system: cream editorial text field, Playfair Display-style serif headline, Nunito Sans-style supporting text, terracotta category line, sage divider/accent, warm editorial cat photo, and sage footer bar.

## Common Commands
- "Artikel X" or "Article X" → Write article #X from the Content Master Plan (see `01-Strategy/Content-Plan.md`)
- "Weekly Review" → Check KPIs in `00-Dashboard/KPIs.md`, give update and next week priorities
- "Video Scripts für Artikel X" → Create video scripts based on an article
- "Pin Konzepte für Artikel X" → Create 5 Pinterest pins for an article using the 5-pin formula (Problem / Listicle / Product-Price / Emotional / Save-this) in `06-SOPs/Pinterest-Posting-SOP.md`
- "Publish Artikel X" → Move from drafts/ to published/, update Article-Index.md
- "Status" → Overview of all streams: articles written, pins created, videos produced, revenue

## Current State
- Official plan articles #1 and #2 are written, and legacy live posts also exist outside the numbered plan
- Pinterest Business Profile exists but needs: domain verification, Rich Pins, board creation
- CatPlay is in development (MVP phase)
- Video production starts Month 3 (July 2026)
