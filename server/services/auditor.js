import * as cheerio from 'cheerio';
import { performance } from 'node:perf_hooks';

const FETCH_TIMEOUT_MS = 8500;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export function normalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

async function fetchWithTiming(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const start = performance.now();
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    const html = await res.text();
    const loadTimeMs = Math.round(performance.now() - start);
    return { ok: res.ok, status: res.status, finalUrl: res.url || url, headers: res.headers, html, loadTimeMs };
  } finally {
    clearTimeout(timer);
  }
}

function detectCms(html, headers) {
  const lowerHtml = html.toLowerCase();
  const poweredBy = (headers.get('x-powered-by') || '').toLowerCase();
  const serverHeader = (headers.get('server') || '').toLowerCase();

  if (
    lowerHtml.includes('cdn.shopify.com') ||
    lowerHtml.includes('shopify.theme') ||
    lowerHtml.includes('myshopify.com') ||
    headers.has('x-shopify-stage')
  ) {
    return 'Shopify';
  }
  if (
    lowerHtml.includes('wp-content/') ||
    lowerHtml.includes('wp-includes/') ||
    lowerHtml.includes('content="wordpress')
  ) {
    return 'WordPress';
  }
  if (
    lowerHtml.includes('wixstatic.com') ||
    lowerHtml.includes('parastorage.com') ||
    lowerHtml.includes('wix.com') ||
    headers.has('x-wix-request-id')
  ) {
    return 'Wix';
  }
  if (
    lowerHtml.includes('squarespace.com') ||
    lowerHtml.includes('static1.squarespace.com') ||
    serverHeader.includes('squarespace')
  ) {
    return 'Squarespace';
  }
  if (
    lowerHtml.includes('data-wf-domain') ||
    lowerHtml.includes('data-wf-page') ||
    lowerHtml.includes('website-files.com') ||
    lowerHtml.includes('webflow.js')
  ) {
    return 'Webflow';
  }
  if (poweredBy.includes('php') || lowerHtml.includes('godaddy')) {
    return 'Custom / Legacy';
  }
  return 'Custom / Static';
}

function detectEcommerce(html, cms) {
  const lowerHtml = html.toLowerCase();
  const signals = [];

  if (cms === 'Shopify' || lowerHtml.includes('cdn.shopify.com') || lowerHtml.includes('/cart.js')) {
    signals.push('Shopify');
  }
  if (
    lowerHtml.includes('woocommerce') ||
    lowerHtml.includes('wc-ajax') ||
    lowerHtml.includes('/wp-content/plugins/woocommerce')
  ) {
    signals.push('WooCommerce');
  }
  if (
    lowerHtml.includes('js.stripe.com') ||
    lowerHtml.includes('checkout.stripe.com') ||
    lowerHtml.includes('stripe.com/v3')
  ) {
    signals.push('Stripe');
  }
  if (lowerHtml.includes('bigcommerce.com') || lowerHtml.includes('snipcart')) {
    signals.push('Online Store');
  }

  return [...new Set(signals)];
}

function inspectCopyrightYear($, html) {
  const currentYear = new Date().getFullYear();
  const footerCandidates = [];

  $('footer, [class*="footer" i], [id*="footer" i]').each((_, el) => {
    footerCandidates.push($(el).text());
  });

  const searchTexts = footerCandidates.length > 0 ? footerCandidates : [html];
  const regex = /(?:©|&copy;|copyright|\(c\))\s*(?:20\d{2}\s*[-–—]\s*)?(20\d{2}|199\d)/gi;

  const years = [];
  for (const text of searchTexts) {
    let match;
    while ((match = regex.exec(text)) !== null) {
      const yr = Number.parseInt(match[1], 10);
      if (yr >= 1995 && yr <= currentYear + 1) {
        years.push(yr);
      }
    }
  }

  // Fallback: check full page text if footer yielded nothing
  if (years.length === 0 && footerCandidates.length > 0) {
    const bodyText = $('body').text();
    let match;
    while ((match = regex.exec(bodyText)) !== null) {
      const yr = Number.parseInt(match[1], 10);
      if (yr >= 1995 && yr <= currentYear + 1) {
        years.push(yr);
      }
    }
  }

  if (years.length === 0) return { year: null, outdated: false };
  const latestYear = Math.max(...years);
  // Flag if footer copyright is more than 1 year behind current year
  const outdated = latestYear <= currentYear - 2;
  return { year: latestYear, outdated };
}

function mapCmsToSiteType(cms, isEcommerce) {
  if (isEcommerce) return 'ecommerce';
  switch (cms) {
    case 'WordPress':
      return 'wordpress';
    case 'Wix':
      return 'wix';
    case 'Squarespace':
      return 'squarespace';
    case 'Webflow':
      return 'webflow';
    case 'Shopify':
      return 'shopify';
    default:
      return 'custom';
  }
}

export async function runTechnicalAudit(rawUrl) {
  const normalized = normalizeUrl(rawUrl);

  if (!normalized) {
    return {
      site_type: 'no_website',
      is_ecommerce: false,
      audit_status: 'no_website',
      audit_ssl: null,
      audit_mobile_viewport: null,
      audit_cms: 'None',
      audit_ecommerce_signals: [],
      audit_copyright_year: null,
      audit_copyright_outdated: null,
      audit_load_time_ms: null,
      audit_slow_speed: null,
      audit_score: 10,
      audit_summary: 'No website listed on Google Maps — prime candidate for a new site + 24/7 AI assistant.',
      audit_findings: [
        'No website URL is currently attached to their Google Business Profile',
      ],
      html: '',
      finalUrl: null,
    };
  }

  let response = null;
  let sslPassed = normalized.startsWith('https://');
  let fetchError = null;

  try {
    response = await fetchWithTiming(normalized);
    sslPassed = response.finalUrl.startsWith('https://');
  } catch (err) {
    fetchError = err;
    // If HTTPS failed, try HTTP fallback to detect missing/broken SSL certificate
    if (normalized.startsWith('https://')) {
      const httpUrl = normalized.replace(/^https:\/\//i, 'http://');
      try {
        response = await fetchWithTiming(httpUrl);
        sslPassed = false;
        fetchError = null;
      } catch (httpErr) {
        fetchError = httpErr;
      }
    }
  }

  if (!response || fetchError) {
    return {
      site_type: 'custom',
      is_ecommerce: false,
      audit_status: 'error',
      audit_ssl: false,
      audit_mobile_viewport: null,
      audit_cms: 'Unreachable',
      audit_ecommerce_signals: [],
      audit_copyright_year: null,
      audit_copyright_outdated: null,
      audit_load_time_ms: null,
      audit_slow_speed: null,
      audit_score: 20,
      audit_summary: `Website could not be reached (${fetchError?.message || 'connection failed'}).`,
      audit_findings: [
        'Website failed to load or has a broken SSL/DNS configuration',
      ],
      html: '',
      finalUrl: normalized,
    };
  }

  const { html, headers, loadTimeMs, finalUrl } = response;
  const $ = cheerio.load(html);

  // 1. SSL Check
  const hasSsl = sslPassed && finalUrl.startsWith('https://');

  // 2. Mobile Viewport Test
  const viewportContent = ($('meta[name="viewport" i]').attr('content') || '').toLowerCase();
  const hasMobileViewport =
    viewportContent.includes('width=device-width') || viewportContent.includes('initial-scale');

  // 3. CMS Detection
  const cms = detectCms(html, headers);

  // 4. E-Commerce Filter
  const ecommerceSignals = detectEcommerce(html, cms);
  const isEcommerce = ecommerceSignals.length > 0;

  // 5. Copyright Year Inspection
  const { year: copyrightYear, outdated: copyrightOutdated } = inspectCopyrightYear($, html);

  // 6. Speed Test (> 3000ms)
  const slowSpeed = loadTimeMs > 3000;

  // Build findings & health score
  const findings = [];
  let score = 100;

  if (!hasSsl) {
    findings.push('Insecure HTTP site missing an active SSL certificate ("Not Secure" browser warning)');
    score -= 25;
  }
  if (!hasMobileViewport) {
    findings.push('Missing mobile viewport meta tag — layout is not mobile-responsive on smartphones');
    score -= 25;
  }
  if (slowSpeed) {
    findings.push(`Slow page load speed (${(loadTimeMs / 1000).toFixed(1)}s, exceeding the 3s threshold)`);
    score -= 20;
  }
  if (copyrightOutdated && copyrightYear) {
    findings.push(`Outdated footer copyright notice showing © ${copyrightYear}`);
    score -= 15;
  }
  if (cms === 'Wix' || cms === 'WordPress' || cms === 'Custom / Legacy') {
    findings.push(`Built on ${cms} without an automated 24/7 AI lead capture assistant`);
    score -= 5;
  }

  if (findings.length === 0) {
    findings.push('Site passes basic technical checks, but lacks a 24/7 AI lead-capture chatbot');
  }

  score = Math.max(5, Math.min(100, score));
  const siteType = mapCmsToSiteType(cms, isEcommerce);

  return {
    site_type: siteType,
    is_ecommerce: isEcommerce,
    audit_status: 'completed',
    audit_ssl: hasSsl,
    audit_mobile_viewport: hasMobileViewport,
    audit_cms: cms,
    audit_ecommerce_signals: ecommerceSignals,
    audit_copyright_year: copyrightYear,
    audit_copyright_outdated: copyrightOutdated,
    audit_load_time_ms: loadTimeMs,
    audit_slow_speed: slowSpeed,
    audit_score: score,
    audit_summary: findings[0],
    audit_findings: findings,
    html,
    finalUrl,
  };
}
