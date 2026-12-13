import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { isNationalChain, scrapeGoogleMapsLeads } from './services/scraper.js';
import { runTechnicalAudit } from './services/auditor.js';
import { extractBusinessEmail } from './services/emailExtractor.js';
import { generateColdEmailPitch } from './services/aiPitch.js';
import db from './db.js';

test('SQLite runs in WAL mode', () => {
  const mode = db.pragma ? undefined : db.prepare('PRAGMA journal_mode').get();
  assert.equal(mode.journal_mode.toLowerCase(), 'wal');
});

test('National chain filter catches Walmart, Petco, Starbucks, Home Depot', () => {
  assert.equal(isNationalChain('Walmart Supercenter #123'), true);
  assert.equal(isNationalChain('Petco Grooming'), true);
  assert.equal(isNationalChain('Starbucks Coffee'), true);
  assert.equal(isNationalChain('The Home Depot'), true);
  assert.equal(isNationalChain("Joe's Neighborhood Plumbing"), false);
});

test('Demo scrape filters chains, >350 reviews, and e-commerce stores', async () => {
  const res = await scrapeGoogleMapsLeads({
    niche: 'Plumber',
    city: 'Austin, TX',
    maxReviews: 350,
    excludeEcommerce: true,
    demoMode: true,
  });

  assert.equal(res.total_raw, 7);
  assert.equal(res.filtered_chains, 1);
  assert.equal(res.filtered_high_reviews, 1);
  assert.equal(res.filtered_ecommerce, 1);
  assert.equal(res.leads.length, 4);
  assert.ok(res.leads.every((l) => l.reviews_count <= 350));
  assert.ok(res.leads.every((l) => !isNationalChain(l.business_name)));
});

test('6-Point Audit & DOM Context Email Extractor work on live HTTP pages', async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url === '/contact') {
      res.end(`
        <html><body>
          <h1>Contact Us</h1>
          <p>Reach our office directly at <a href="mailto:owner@localcraftplumber.com">owner@localcraftplumber.com</a></p>
          <footer>Designed by CoolAgency — agency@coolwebdesign.com</footer>
        </body></html>
      `);
      return;
    }
    res.end(`
      <html>
        <head><title>Local Craft Plumber</title></head>
        <body>
          <link rel="stylesheet" href="/wp-content/themes/classic/style.css" />
          <h1>Welcome to Local Craft Plumber</h1>
          <footer>
            <p>Copyright © 2018 Local Craft Plumber. All rights reserved.</p>
            <p>Website by <a href="mailto:support@agencybuilder.com">support@agencybuilder.com</a></p>
          </footer>
        </body>
      </html>
    `);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const audit = await runTechnicalAudit(baseUrl);
    assert.equal(audit.audit_ssl, false);
    assert.equal(audit.audit_mobile_viewport, false);
    assert.equal(audit.audit_cms, 'WordPress');
    assert.equal(audit.is_ecommerce, false);
    assert.equal(audit.audit_copyright_year, 2018);
    assert.equal(audit.audit_copyright_outdated, true);
    assert.equal(audit.audit_slow_speed, false);

    const extracted = await extractBusinessEmail({
      website: baseUrl,
      homepageHtml: audit.html,
      businessName: 'Local Craft Plumber',
      city: 'Austin, TX',
    });

    // Must ignore support@agencybuilder.com ("Website by...") and agency@coolwebdesign.com ("Designed by...")
    // and extract owner@localcraftplumber.com from /contact!
    assert.equal(extracted.email, 'owner@localcraftplumber.com');
    assert.equal(extracted.source, 'subpage (/contact)');

    const pitch = await generateColdEmailPitch(
      {
        business_name: 'Local Craft Plumber',
        niche: 'Plumber',
        city: 'Austin, TX',
        website: baseUrl,
        rating: 4.8,
        audit_findings: audit.audit_findings,
      },
      { agency_name: 'Daily AI Digital', sender_name: 'Alex' }
    );
    assert.ok(pitch.subject.includes('Local Craft Plumber'));
    assert.ok(pitch.body.includes('Daily AI framework'));
    assert.ok(pitch.hookUsed.length > 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
