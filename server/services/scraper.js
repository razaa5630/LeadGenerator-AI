import { MAX_SMALL_BUSINESS_REVIEWS, NATIONAL_CHAINS } from '../constants.js';
import { runTechnicalAudit } from './auditor.js';
import { extractBusinessEmail } from './emailExtractor.js';

export function isNationalChain(name = '') {
  const lower = name.toLowerCase();
  return NATIONAL_CHAINS.some((chain) => lower.includes(chain));
}

function generateDemoRawLeads(niche, city) {
  const cleanNiche = niche.trim() || 'Plumber';
  const cleanCity = city.trim() || 'Austin, TX';
  const slugBase = cleanNiche.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const citySlug = cleanCity.split(',')[0].toLowerCase().replace(/[^a-z0-9]+/g, '');

  return [
    {
      place_id: `demo_${slugBase}_${citySlug}_1`,
      title: `${cleanCity.split(',')[0]} Heritage ${cleanNiche} Co.`,
      address: `412 Oak Ridge Ln, ${cleanCity}`,
      phone: '(512) 555-0142',
      website: '',
      rating: 4.9,
      reviews: 47,
      gps_coordinates: { latitude: 30.2672, longitude: -97.7431 },
      _demoAudit: {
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
        email: `owner@${citySlug}heritage${slugBase}.example`,
        email_source: 'google_snippet',
      },
    },
    {
      place_id: `demo_${slugBase}_${citySlug}_2`,
      title: `Miller & Sons ${cleanNiche}`,
      address: `890 Cedar Park Blvd, ${cleanCity}`,
      phone: '(512) 555-0188',
      website: `http://miller${slugBase}.example.com`,
      rating: 4.7,
      reviews: 128,
      _demoAudit: {
        site_type: 'wordpress',
        is_ecommerce: false,
        audit_status: 'completed',
        audit_ssl: false,
        audit_mobile_viewport: false,
        audit_cms: 'WordPress',
        audit_ecommerce_signals: [],
        audit_copyright_year: 2018,
        audit_copyright_outdated: true,
        audit_load_time_ms: 4280,
        audit_slow_speed: true,
        audit_score: 25,
        audit_summary: 'Insecure HTTP site missing an active SSL certificate ("Not Secure" browser warning)',
        audit_findings: [
          'Insecure HTTP site missing an active SSL certificate ("Not Secure" browser warning)',
          'Missing mobile viewport meta tag — layout is not mobile-responsive on smartphones',
          'Slow page load speed (4.3s, exceeding the 3s threshold)',
          'Outdated footer copyright notice showing © 2018',
        ],
        email: `info@miller${slugBase}.example`,
        email_source: 'subpage (/contact)',
      },
    },
    {
      place_id: `demo_${slugBase}_${citySlug}_3`,
      title: `Bluebonnet Local ${cleanNiche}`,
      address: `1205 South Congress Ave, ${cleanCity}`,
      phone: '(512) 555-0163',
      website: `https://bluebonnet${slugBase}.example.com`,
      rating: 4.8,
      reviews: 84,
      _demoAudit: {
        site_type: 'wix',
        is_ecommerce: false,
        audit_status: 'completed',
        audit_ssl: true,
        audit_mobile_viewport: true,
        audit_cms: 'Wix',
        audit_ecommerce_signals: [],
        audit_copyright_year: 2020,
        audit_copyright_outdated: true,
        audit_load_time_ms: 3640,
        audit_slow_speed: true,
        audit_score: 60,
        audit_summary: 'Slow page load speed (3.6s, exceeding the 3s threshold)',
        audit_findings: [
          'Slow page load speed (3.6s, exceeding the 3s threshold)',
          'Outdated footer copyright notice showing © 2020',
          'Built on Wix without an automated 24/7 AI lead capture assistant',
        ],
        email: `hello@bluebonnet${slugBase}.example`,
        email_source: 'homepage',
      },
    },
    {
      place_id: `demo_${slugBase}_${citySlug}_4`,
      title: `Walmart Supercenter`,
      address: `7100 Highway 290, ${cleanCity}`,
      phone: '(512) 555-0199',
      website: 'https://www.walmart.com',
      rating: 4.0,
      reviews: 2450,
    },
    {
      place_id: `demo_${slugBase}_${citySlug}_5`,
      title: `MegaCity Corporate ${cleanNiche} Group`,
      address: `300 Downtown Plaza, ${cleanCity}`,
      phone: '(512) 555-0177',
      website: 'https://megacity.example.com',
      rating: 4.5,
      reviews: 612,
    },
    {
      place_id: `demo_${slugBase}_${citySlug}_6`,
      title: `Lone Star ${cleanNiche} Supply Store`,
      address: `544 Burnet Rd, ${cleanCity}`,
      phone: '(512) 555-0115',
      website: `https://lonestarsupply.example.com`,
      rating: 4.6,
      reviews: 95,
      _demoAudit: {
        site_type: 'ecommerce',
        is_ecommerce: true,
        audit_status: 'completed',
        audit_ssl: true,
        audit_mobile_viewport: true,
        audit_cms: 'Shopify',
        audit_ecommerce_signals: ['Shopify', 'Stripe'],
        audit_copyright_year: 2025,
        audit_copyright_outdated: false,
        audit_load_time_ms: 1950,
        audit_slow_speed: false,
        audit_score: 95,
        audit_summary: 'E-commerce storefront detected (Shopify, Stripe).',
        audit_findings: [
          'Complex online store detected (Shopify, Stripe)',
        ],
        email: null,
        email_source: null,
      },
    },
    {
      place_id: `demo_${slugBase}_${citySlug}_7`,
      title: `Oakwood Family ${cleanNiche}`,
      address: `221 Barton Springs Rd, ${cleanCity}`,
      phone: '(512) 555-0131',
      website: `https://oakwood${slugBase}.example.com`,
      rating: 4.9,
      reviews: 31,
      _demoAudit: {
        site_type: 'squarespace',
        is_ecommerce: false,
        audit_status: 'completed',
        audit_ssl: true,
        audit_mobile_viewport: false,
        audit_cms: 'Squarespace',
        audit_ecommerce_signals: [],
        audit_copyright_year: 2021,
        audit_copyright_outdated: true,
        audit_load_time_ms: 2150,
        audit_slow_speed: false,
        audit_score: 55,
        audit_summary: 'Missing mobile viewport meta tag — layout is not mobile-responsive on smartphones',
        audit_findings: [
          'Missing mobile viewport meta tag — layout is not mobile-responsive on smartphones',
          'Outdated footer copyright notice showing © 2021',
        ],
        email: null,
        email_source: null,
      },
    },
  ];
}

export async function scrapeGoogleMapsLeads({
  niche,
  city,
  serpapiKey,
  maxReviews = MAX_SMALL_BUSINESS_REVIEWS,
  excludeEcommerce = true,
  limit = 20,
  demoMode = false,
}) {
  let rawResults = [];
  let mode = demoMode ? 'demo' : 'serpapi';

  if (demoMode) {
    rawResults = generateDemoRawLeads(niche, city);
  } else {
    if (!serpapiKey) {
      throw new Error('SerpAPI key is required for live scraping. Add it in Settings or use Demo Mode.');
    }
    const url = new URL('https://serpapi.com/search.json');
    url.searchParams.set('engine', 'google_maps');
    url.searchParams.set('q', `${niche} in ${city}`);
    url.searchParams.set('type', 'search');
    url.searchParams.set('api_key', serpapiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`SerpAPI request failed (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    if (data.error) {
      throw new Error(`SerpAPI error: ${data.error}`);
    }
    rawResults = (data.local_results || []).slice(0, limit);
  }

  let filteredChains = 0;
  let filteredHighReviews = 0;
  let filteredEcommerce = 0;
  const processedLeads = [];

  for (const item of rawResults) {
    const businessName = item.title || item.name || 'Unknown Business';
    const reviewsCount = Number(item.reviews || 0);

    // Filter 1: National Chains
    if (isNationalChain(businessName)) {
      filteredChains += 1;
      continue;
    }

    // Filter 2: Corporate entities with > 350 reviews
    if (reviewsCount > maxReviews) {
      filteredHighReviews += 1;
      continue;
    }

    let audit;
    let emailResult;

    if (demoMode && item._demoAudit) {
      audit = item._demoAudit;
      emailResult = {
        email: item._demoAudit.email,
        source: item._demoAudit.email_source,
      };
    } else {
      audit = await runTechnicalAudit(item.website);
      emailResult = await extractBusinessEmail({
        website: item.website,
        homepageHtml: audit.html,
        businessName,
        city,
        serpapiKey,
      });
    }

    // Filter 3: E-Commerce Filter (Stripe / Shopify / WooCommerce)
    if (excludeEcommerce && audit.is_ecommerce) {
      filteredEcommerce += 1;
      continue;
    }

    const placeId =
      item.place_id ||
      item.data_id ||
      `${businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}_${city.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

    const mapsUrl =
      item.links?.directions ||
      (item.place_id
        ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(item.place_id)}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${businessName} ${city}`)}`);

    processedLeads.push({
      place_id: placeId,
      business_name: businessName,
      niche,
      city,
      address: item.address || '',
      phone: item.phone || '',
      website: item.website || '',
      rating: item.rating ? Number(item.rating) : null,
      reviews_count: reviewsCount,
      google_maps_url: mapsUrl,
      email: emailResult.email,
      email_source: emailResult.source,
      email_status: emailResult.email ? 'found' : 'no_email',
      site_type: audit.site_type,
      is_ecommerce: audit.is_ecommerce ? 1 : 0,
      audit_status: audit.audit_status,
      audit_ssl: audit.audit_ssl === null ? null : audit.audit_ssl ? 1 : 0,
      audit_mobile_viewport:
        audit.audit_mobile_viewport === null ? null : audit.audit_mobile_viewport ? 1 : 0,
      audit_cms: audit.audit_cms,
      audit_ecommerce_signals: JSON.stringify(audit.audit_ecommerce_signals || []),
      audit_copyright_year: audit.audit_copyright_year,
      audit_copyright_outdated:
        audit.audit_copyright_outdated === null ? null : audit.audit_copyright_outdated ? 1 : 0,
      audit_load_time_ms: audit.audit_load_time_ms,
      audit_slow_speed:
        audit.audit_slow_speed === null ? null : audit.audit_slow_speed ? 1 : 0,
      audit_score: audit.audit_score,
      audit_summary: audit.audit_summary,
      audit_findings: JSON.stringify(audit.audit_findings || []),
      pipeline_stage: 'Audited',
    });
  }

  return {
    mode,
    total_raw: rawResults.length,
    filtered_chains: filteredChains,
    filtered_high_reviews: filteredHighReviews,
    filtered_ecommerce: filteredEcommerce,
    leads: processedLeads,
  };
}
