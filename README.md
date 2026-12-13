# LeadGenerator AI — Autonomous Micro-Business Lead Scraping & AI Pitching Engine

Full-stack, self-hosted B2B lead generation, 6-point website auditing, smart email extraction, and multi-channel AI cold outreach CRM.

## Quick Start (5 Minutes)

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Optional environment config**:
   Copy `.env.example` to `.env` and add your keys, or configure them directly inside the web UI under **API & Mail Settings** (stored in SQLite WAL database at `./data/leads.db`):
   - `SERPAPI_KEY` — Google Maps Lead Scraper & search snippet fallback
   - `OPENAI_API_KEY` (`gpt-4o-mini`) or `GEMINI_API_KEY` (`gemini-1.5-flash`) — Audit-Driven AI Cold Email Generator
   - `GMAIL_USER` & `GMAIL_APP_PASSWORD` — Direct Nodemailer Gmail SMTP dispatch
3. **Run in Development**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:3001`
4. **Production Build & Start**:
   ```bash
   npm run build
   npm start
   ```

## Core Capabilities

- **Smart Google Maps Lead Scraper (SerpAPI)**: Filters out national chains (Walmart, Petco, Starbucks, Home Depot, etc.) and corporate entities with >350 reviews. Includes a built-in **Demo Scrape** mode for instant testing without API credits.
- **Automated 6-Point Technical Audit Engine**: SSL check, mobile viewport test, CMS detection (WordPress, Wix, Squarespace, Webflow, Shopify), e-commerce detection (Stripe, Shopify, WooCommerce), copyright year inspection, and load speed test (>3s).
- **Smart Business Email Extractor**: Crawls homepage and contact subpages (`/contact`, `/about`, `/contact-us`, `/get-in-touch`), uses Google Search snippet fallback regex, and applies DOM context filtering to ignore web developer/agency credits (`"Design by..."`).
- **Audit-Driven AI Cold Email Generator**: Uses OpenAI (`gpt-4o-mini`) or Google Gemini (`gemini-1.5-flash`) to weave 1 exact audit finding into a warm pitch offering modern website upgrades with 24/7 AI lead capture chatbots (Daily AI framework).
- **Multi-Channel Cold Outreach & CRM Pipeline**: 1-click Zoho Webmail (`.com` / `.in`), Zoho Trident / Desktop Mail App (`mailto:` + auto-copy body), Gmail SMTP dispatch, multi-filter CRM table, batch delete, purge no-email leads, clear all, and 1-tap Mark as Sent.
