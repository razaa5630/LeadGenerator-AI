import * as cheerio from 'cheerio';
import { DEVELOPER_CREDIT_PATTERNS, IGNORED_EMAIL_DOMAINS } from '../constants.js';
import { normalizeUrl } from './auditor.js';

const CONTACT_PATHS = ['/contact', '/about', '/contact-us', '/get-in-touch'];
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g;
const ASSET_EXTENSIONS = /\.(png|jpg|jpeg|gif|svg|webp|ico|css|js|woff|woff2|pdf)$/i;
const FETCH_TIMEOUT_MS = 6500;

function isValidBusinessEmail(email, contextText = '') {
  if (!email) return false;
  const cleaned = email.trim().toLowerCase().replace(/^mailto:/, '').split('?')[0];
  if (!cleaned.includes('@') || ASSET_EXTENSIONS.test(cleaned)) return false;

  const domain = cleaned.split('@')[1];
  if (!domain || !domain.includes('.')) return false;
  if (IGNORED_EMAIL_DOMAINS.some((ignored) => domain === ignored || domain.endsWith(`.${ignored}`))) {
    return false;
  }

  // Filter placeholder local parts
  const local = cleaned.split('@')[0];
  if (['noreply', 'no-reply', 'donotreply', 'test', 'example', 'user', 'email'].includes(local)) {
    return false;
  }

  // DOM Context Filter: reject developer / web agency credit emails
  const lowerCtx = contextText.toLowerCase();
  for (const phrase of DEVELOPER_CREDIT_PATTERNS) {
    if (lowerCtx.includes(phrase)) {
      return false;
    }
  }

  return true;
}

function extractEmailsFromHtml(html) {
  if (!html) return [];
  const $ = cheerio.load(html);
  const candidates = [];

  // 1. Inspect mailto: links with surrounding DOM context
  $('a[href^="mailto:" i]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const rawEmail = href.replace(/^mailto:/i, '').split('?')[0].trim();
    const contextText = [
      $(el).text(),
      $(el).parent().text(),
      $(el).parent().parent().text(),
    ]
      .join(' ')
      .slice(0, 400);

    if (isValidBusinessEmail(rawEmail, contextText)) {
      candidates.push(rawEmail.toLowerCase());
    }
  });

  // 2. Inspect text elements containing '@' so we retain DOM context around each email
  $('p, span, div, li, a, td, footer, address, section').each((_, el) => {
    const ownText = $(el).clone().children().remove().end().text();
    const combinedText = ownText.includes('@') ? $(el).parent().text() : '';
    const matches = ownText.match(EMAIL_REGEX);
    if (!matches) return;

    const contextText = `${ownText} ${combinedText}`.slice(0, 400);
    for (const m of matches) {
      if (isValidBusinessEmail(m, contextText)) {
        candidates.push(m.toLowerCase());
      }
    }
  });

  return [...new Set(candidates)];
}

function pickBestEmail(emails, websiteUrl) {
  if (!emails || emails.length === 0) return null;
  let siteHost = '';
  try {
    if (websiteUrl) {
      siteHost = new URL(normalizeUrl(websiteUrl)).hostname.replace(/^www\./, '').toLowerCase();
    }
  } catch {
    siteHost = '';
  }

  // Prefer emails matching the business's own domain
  if (siteHost) {
    const domainMatch = emails.find((e) => e.endsWith(`@${siteHost}`));
    if (domainMatch) return domainMatch;
  }

  // Next prefer common owner/contact prefixes
  const preferredPrefixes = ['info@', 'hello@', 'contact@', 'office@', 'admin@', 'support@', 'owner@'];
  for (const prefix of preferredPrefixes) {
    const match = emails.find((e) => e.startsWith(prefix));
    if (match) return match;
  }

  return emails[0];
}

async function fetchHtmlSafe(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

async function searchSnippetFallback(businessName, city, serpapiKey) {
  if (!serpapiKey) return null;
  try {
    const query = `"${businessName}" "${city}" email OR "@"`;
    const url = new URL('https://serpapi.com/search.json');
    url.searchParams.set('engine', 'google');
    url.searchParams.set('q', query);
    url.searchParams.set('num', '6');
    url.searchParams.set('api_key', serpapiKey);

    const res = await fetch(url.toString());
    if (!res.ok) return null;
    const data = await res.json();
    const results = data.organic_results || [];
    const found = [];

    for (const item of results) {
      const text = `${item.title || ''} ${item.snippet || ''}`;
      const matches = text.match(EMAIL_REGEX) || [];
      for (const email of matches) {
        if (isValidBusinessEmail(email, text)) {
          found.push(email.toLowerCase());
        }
      }
    }
    return found.length > 0 ? found[0] : null;
  } catch {
    return null;
  }
}

export async function extractBusinessEmail({
  website,
  homepageHtml = '',
  businessName,
  city,
  serpapiKey = '',
}) {
  const normalizedSite = normalizeUrl(website);

  if (normalizedSite) {
    // Step 1: Check homepage HTML
    const homeHtml = homepageHtml || (await fetchHtmlSafe(normalizedSite));
    const homeEmails = extractEmailsFromHtml(homeHtml);
    if (homeEmails.length > 0) {
      return {
        email: pickBestEmail(homeEmails, normalizedSite),
        source: 'homepage',
      };
    }

    // Step 2: Crawl contact subpages (/contact, /about, /contact-us, /get-in-touch)
    let origin = '';
    try {
      origin = new URL(normalizedSite).origin;
    } catch {
      origin = '';
    }

    if (origin) {
      for (const subPath of CONTACT_PATHS) {
        const subHtml = await fetchHtmlSafe(`${origin}${subPath}`);
        if (!subHtml) continue;
        const subEmails = extractEmailsFromHtml(subHtml);
        if (subEmails.length > 0) {
          return {
            email: pickBestEmail(subEmails, normalizedSite),
            source: `subpage (${subPath})`,
          };
        }
      }
    }
  }

  // Step 3: Google Search snippet fallback regex via SerpAPI
  if (serpapiKey && businessName) {
    const snippetEmail = await searchSnippetFallback(businessName, city || '', serpapiKey);
    if (snippetEmail) {
      return {
        email: snippetEmail,
        source: 'google_snippet',
      };
    }
  }

  return {
    email: null,
    source: null,
  };
}
