import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import db, {
  authenticateUser,
  createSession,
  createUser,
  deleteSession,
  getSessionUser,
  getSettings,
  parseLeadRow,
  updateSettings,
} from './db.js';
import { DEFAULT_NICHES, MAX_SMALL_BUSINESS_REVIEWS, PIPELINE_STAGES } from './constants.js';
import { scrapeGoogleMapsLeads } from './services/scraper.js';
import { runTechnicalAudit } from './services/auditor.js';
import { extractBusinessEmail } from './services/emailExtractor.js';
import { generateColdEmailPitch } from './services/aiPitch.js';
import { sendViaGmailSmtp, verifyGmailSmtp } from './services/mailer.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

const upsertLeadStmt = db.prepare(`
  INSERT INTO leads (
    place_id, business_name, niche, city, address, phone, website, rating, reviews_count,
    google_maps_url, email, email_source, email_status, site_type, is_ecommerce,
    audit_status, audit_ssl, audit_mobile_viewport, audit_cms, audit_ecommerce_signals,
    audit_copyright_year, audit_copyright_outdated, audit_load_time_ms, audit_slow_speed,
    audit_score, audit_summary, audit_findings, pipeline_stage, updated_at
  ) VALUES (
    @place_id, @business_name, @niche, @city, @address, @phone, @website, @rating, @reviews_count,
    @google_maps_url, @email, @email_source, @email_status, @site_type, @is_ecommerce,
    @audit_status, @audit_ssl, @audit_mobile_viewport, @audit_cms, @audit_ecommerce_signals,
    @audit_copyright_year, @audit_copyright_outdated, @audit_load_time_ms, @audit_slow_speed,
    @audit_score, @audit_summary, @audit_findings, @pipeline_stage, datetime('now')
  )
  ON CONFLICT(place_id) DO UPDATE SET
    business_name = excluded.business_name,
    address = excluded.address,
    phone = excluded.phone,
    website = excluded.website,
    rating = excluded.rating,
    reviews_count = excluded.reviews_count,
    email = COALESCE(leads.email, excluded.email),
    email_source = COALESCE(leads.email_source, excluded.email_source),
    email_status = CASE
      WHEN leads.email_status = 'sent' THEN 'sent'
      WHEN COALESCE(leads.email, excluded.email) IS NOT NULL AND TRIM(COALESCE(leads.email, excluded.email)) != '' THEN 'found'
      ELSE 'no_email'
    END,
    site_type = excluded.site_type,
    is_ecommerce = excluded.is_ecommerce,
    audit_status = excluded.audit_status,
    audit_ssl = excluded.audit_ssl,
    audit_mobile_viewport = excluded.audit_mobile_viewport,
    audit_cms = excluded.audit_cms,
    audit_ecommerce_signals = excluded.audit_ecommerce_signals,
    audit_copyright_year = excluded.audit_copyright_year,
    audit_copyright_outdated = excluded.audit_copyright_outdated,
    audit_load_time_ms = excluded.audit_load_time_ms,
    audit_slow_speed = excluded.audit_slow_speed,
    audit_score = excluded.audit_score,
    audit_summary = excluded.audit_summary,
    audit_findings = excluded.audit_findings,
    updated_at = datetime('now')
`);

function saveLeadsBatch(leads) {
  const tx = db.transaction((items) => {
    for (const lead of items) {
      upsertLeadStmt.run(lead);
    }
  });
  tx(leads);
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const headerToken = req.headers['x-auth-token'];
  return typeof headerToken === 'string' ? headerToken.trim() : '';
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  const user = getSessionUser(token);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  req.user = user;
  req.authToken = token;
  return next();
}

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = authenticateUser({ username, password });
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  const { token, expiresAt } = createSession(user.id);
  return res.json({ token, expiresAt, user });
});

app.post('/api/auth/register', (req, res) => {
  try {
    const { username, email, password } = req.body || {};
    const user = createUser({ username, email, password });
    const { token, expiresAt } = createSession(user.id);
    return res.status(201).json({ token, expiresAt, user });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractToken(req);
  if (token) {
    deleteSession(token);
  }
  res.json({ ok: true });
});

app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path.startsWith('/auth/')) {
    return next();
  }
  return requireAuth(req, res, next);
});

app.get('/api/meta', (_req, res) => {
  res.json({
    defaultNiches: DEFAULT_NICHES,
    pipelineStages: PIPELINE_STAGES,
    maxReviewsThreshold: MAX_SMALL_BUSINESS_REVIEWS,
  });
});

app.get('/api/settings', (_req, res) => {
  res.json(getSettings());
});

app.put('/api/settings', (req, res) => {
  try {
    const updated = updateSettings(req.body || {});
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/settings/test-gmail', async (req, res) => {
  try {
    const settings = getSettings();
    const gmailUser = req.body?.gmail_user ?? settings.gmail_user;
    const gmailAppPassword = req.body?.gmail_app_password ?? settings.gmail_app_password;
    const result = await verifyGmailSmtp({ gmailUser, gmailAppPassword });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/leads', (req, res) => {
  const { niche, email_status, pipeline_stage, site_type, search } = req.query;
  const conditions = [];
  const params = [];

  if (niche && niche !== 'all') {
    conditions.push('LOWER(niche) = LOWER(?)');
    params.push(niche);
  }
  if (email_status && email_status !== 'all') {
    if (email_status === 'has_email') {
      conditions.push("email IS NOT NULL AND TRIM(email) != ''");
    } else {
      conditions.push('email_status = ?');
      params.push(email_status);
    }
  }
  if (pipeline_stage && pipeline_stage !== 'all') {
    conditions.push('pipeline_stage = ?');
    params.push(pipeline_stage);
  }
  if (site_type && site_type !== 'all') {
    conditions.push('site_type = ?');
    params.push(site_type);
  }
  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    conditions.push('(business_name LIKE ? OR city LIKE ? OR email LIKE ? OR website LIKE ?)');
    params.push(term, term, term, term);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM leads ${whereClause} ORDER BY updated_at DESC, id DESC`)
    .all(...params);

  const leads = rows.map(parseLeadRow);

  const statsRow = db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN email IS NOT NULL AND TRIM(email) != '' THEN 1 ELSE 0 END) AS with_email,
        SUM(CASE WHEN email IS NULL OR TRIM(email) = '' THEN 1 ELSE 0 END) AS without_email,
        SUM(CASE WHEN ai_body IS NOT NULL AND TRIM(ai_body) != '' THEN 1 ELSE 0 END) AS drafted,
        SUM(CASE WHEN pipeline_stage = 'Sent' THEN 1 ELSE 0 END) AS sent,
        SUM(CASE WHEN site_type = 'no_website' THEN 1 ELSE 0 END) AS no_website
      FROM leads
    `)
    .get();

  const niches = db
    .prepare('SELECT DISTINCT niche FROM leads ORDER BY niche ASC')
    .all()
    .map((r) => r.niche);

  const recentRuns = db
    .prepare('SELECT * FROM scrape_runs ORDER BY id DESC LIMIT 5')
    .all();

  res.json({
    leads,
    stats: {
      total: statsRow.total || 0,
      with_email: statsRow.with_email || 0,
      without_email: statsRow.without_email || 0,
      drafted: statsRow.drafted || 0,
      sent: statsRow.sent || 0,
      no_website: statsRow.no_website || 0,
    },
    niches,
    recentRuns,
  });
});

app.post('/api/leads', async (req, res) => {
  try {
    const { business_name, niche, city, website, phone, address, email, runAudit = true } = req.body || {};
    if (!business_name || !niche || !city) {
      return res.status(400).json({ error: 'business_name, niche, and city are required.' });
    }

    const settings = getSettings();
    let audit = {
      site_type: website ? 'custom' : 'no_website',
      is_ecommerce: false,
      audit_status: website ? 'pending' : 'no_website',
      audit_ssl: null,
      audit_mobile_viewport: null,
      audit_cms: website ? 'Unknown' : 'None',
      audit_ecommerce_signals: [],
      audit_copyright_year: null,
      audit_copyright_outdated: null,
      audit_load_time_ms: null,
      audit_slow_speed: null,
      audit_score: website ? 50 : 10,
      audit_summary: website ? 'Pending audit' : 'No website listed',
      audit_findings: [],
      html: '',
    };

    let extractedEmail = email ? String(email).trim() : null;
    let emailSource = extractedEmail ? 'manual' : null;

    if (runAudit) {
      audit = await runTechnicalAudit(website);
      if (!extractedEmail) {
        const emailResult = await extractBusinessEmail({
          website,
          homepageHtml: audit.html,
          businessName: business_name,
          city,
          serpapiKey: settings.serpapi_key,
        });
        extractedEmail = emailResult.email;
        emailSource = emailResult.source;
      }
    }

    const placeId = `manual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const leadRecord = {
      place_id: placeId,
      business_name: String(business_name).trim(),
      niche: String(niche).trim(),
      city: String(city).trim(),
      address: address ? String(address).trim() : '',
      phone: phone ? String(phone).trim() : '',
      website: website ? String(website).trim() : '',
      rating: null,
      reviews_count: 0,
      google_maps_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${business_name} ${city}`)}`,
      email: extractedEmail,
      email_source: emailSource,
      email_status: extractedEmail ? 'found' : 'no_email',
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
      pipeline_stage: runAudit ? 'Audited' : 'New',
    };

    upsertLeadStmt.run(leadRecord);
    const saved = db.prepare('SELECT * FROM leads WHERE place_id = ?').get(placeId);
    res.status(201).json(parseLeadRow(saved));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/scrape', async (req, res) => {
  try {
    const {
      niche,
      city,
      limit = 15,
      excludeEcommerce,
      demoMode = false,
    } = req.body || {};

    if (!niche || !city) {
      return res.status(400).json({ error: 'Both niche and city are required.' });
    }

    const settings = getSettings();
    const useDemo = Boolean(demoMode);
    const maxReviews = Number(settings.max_reviews_threshold || MAX_SMALL_BUSINESS_REVIEWS);
    const shouldExcludeEcom =
      excludeEcommerce !== undefined
        ? Boolean(excludeEcommerce)
        : settings.exclude_ecommerce_on_scrape !== 'false';

    const result = await scrapeGoogleMapsLeads({
      niche: String(niche).trim(),
      city: String(city).trim(),
      serpapiKey: settings.serpapi_key,
      maxReviews,
      excludeEcommerce: shouldExcludeEcom,
      limit: Math.min(30, Math.max(1, Number(limit) || 15)),
      demoMode: useDemo,
    });

    if (result.leads.length > 0) {
      saveLeadsBatch(result.leads);
    }

    db.prepare(`
      INSERT INTO scrape_runs (
        niche, city, total_raw, filtered_chains, filtered_high_reviews, filtered_ecommerce, saved_count, mode
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(niche).trim(),
      String(city).trim(),
      result.total_raw,
      result.filtered_chains,
      result.filtered_high_reviews,
      result.filtered_ecommerce,
      result.leads.length,
      result.mode
    );

    res.json({
      mode: result.mode,
      total_raw: result.total_raw,
      filtered_chains: result.filtered_chains,
      filtered_high_reviews: result.filtered_high_reviews,
      filtered_ecommerce: result.filtered_ecommerce,
      saved_count: result.leads.length,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/leads/:id/audit', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
    if (!lead) return res.status(404).json({ error: 'Lead not found' });

    const settings = getSettings();
    const audit = await runTechnicalAudit(lead.website);

    let nextEmail = lead.email;
    let nextSource = lead.email_source;
    if (!nextEmail) {
      const emailResult = await extractBusinessEmail({
        website: lead.website,
        homepageHtml: audit.html,
        businessName: lead.business_name,
        city: lead.city,
        serpapiKey: settings.serpapi_key,
      });
      nextEmail = emailResult.email;
      nextSource = emailResult.source;
    }

    const nextEmailStatus =
      lead.email_status === 'sent' ? 'sent' : nextEmail ? 'found' : 'no_email';

    db.prepare(`
      UPDATE leads SET
        email = ?,
        email_source = ?,
        email_status = ?,
        site_type = ?,
        is_ecommerce = ?,
        audit_status = ?,
        audit_ssl = ?,
        audit_mobile_viewport = ?,
        audit_cms = ?,
        audit_ecommerce_signals = ?,
        audit_copyright_year = ?,
        audit_copyright_outdated = ?,
        audit_load_time_ms = ?,
        audit_slow_speed = ?,
        audit_score = ?,
        audit_summary = ?,
        audit_findings = ?,
        pipeline_stage = CASE WHEN pipeline_stage = 'New' THEN 'Audited' ELSE pipeline_stage END,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      nextEmail,
      nextSource,
      nextEmailStatus,
      audit.site_type,
      audit.is_ecommerce ? 1 : 0,
      audit.audit_status,
      audit.audit_ssl === null ? null : audit.audit_ssl ? 1 : 0,
      audit.audit_mobile_viewport === null ? null : audit.audit_mobile_viewport ? 1 : 0,
      audit.audit_cms,
      JSON.stringify(audit.audit_ecommerce_signals || []),
      audit.audit_copyright_year,
      audit.audit_copyright_outdated === null ? null : audit.audit_copyright_outdated ? 1 : 0,
      audit.audit_load_time_ms,
      audit.audit_slow_speed === null ? null : audit.audit_slow_speed ? 1 : 0,
      audit.audit_score,
      audit.audit_summary,
      JSON.stringify(audit.audit_findings || []),
      id
    );

    const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
    res.json(parseLeadRow(updated));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/leads/:id/generate-pitch', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Lead not found' });

    const lead = parseLeadRow(row);
    const settings = getSettings();
    const { provider } = req.body || {};

    const pitch = await generateColdEmailPitch(lead, settings, { provider });

    db.prepare(`
      UPDATE leads SET
        ai_subject = ?,
        ai_body = ?,
        ai_hook_used = ?,
        ai_provider = ?,
        pipeline_stage = CASE WHEN pipeline_stage IN ('New', 'Audited') THEN 'Drafted' ELSE pipeline_stage END,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(pitch.subject, pitch.body, pitch.hookUsed, pitch.provider, id);

    const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
    res.json(parseLeadRow(updated));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/leads/batch-pitch', async (req, res) => {
  try {
    const { ids, provider } = req.body || {};
    const settings = getSettings();

    let rows;
    if (Array.isArray(ids) && ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      rows = db.prepare(`SELECT * FROM leads WHERE id IN (${placeholders})`).all(...ids);
    } else {
      rows = db
        .prepare("SELECT * FROM leads WHERE (ai_body IS NULL OR TRIM(ai_body) = '') AND pipeline_stage != 'Excluded'")
        .all();
    }

    const results = [];
    const errors = [];

    for (const row of rows) {
      try {
        const lead = parseLeadRow(row);
        const pitch = await generateColdEmailPitch(lead, settings, { provider });
        db.prepare(`
          UPDATE leads SET
            ai_subject = ?,
            ai_body = ?,
            ai_hook_used = ?,
            ai_provider = ?,
            pipeline_stage = CASE WHEN pipeline_stage IN ('New', 'Audited') THEN 'Drafted' ELSE pipeline_stage END,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(pitch.subject, pitch.body, pitch.hookUsed, pitch.provider, lead.id);
        results.push(lead.id);
      } catch (err) {
        errors.push({ id: row.id, error: err.message });
      }
    }

    res.json({ generatedCount: results.length, errors });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/leads/:id/send-gmail', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Lead not found' });

    const settings = getSettings();
    const subject = req.body?.subject ?? row.ai_subject;
    const body = req.body?.body ?? row.ai_body;
    const to = req.body?.to ?? row.email;

    const result = await sendViaGmailSmtp({
      gmailUser: settings.gmail_user,
      gmailAppPassword: settings.gmail_app_password,
      to,
      subject,
      body,
      senderName: settings.sender_name,
    });

    db.prepare(`
      UPDATE leads SET
        email = ?,
        ai_subject = ?,
        ai_body = ?,
        email_status = 'sent',
        pipeline_stage = 'Sent',
        sent_at = datetime('now'),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(to, subject, body, id);

    const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
    res.json({
      lead: parseLeadRow(updated),
      delivery: result,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/leads/:id/toggle-sent', (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Lead not found' });

  const currentlySent = row.pipeline_stage === 'Sent' || row.email_status === 'sent';
  if (currentlySent) {
    const fallbackStage = row.ai_body ? 'Drafted' : 'Audited';
    const fallbackEmailStatus = row.email ? 'found' : 'no_email';
    db.prepare(`
      UPDATE leads SET
        pipeline_stage = ?,
        email_status = ?,
        sent_at = NULL,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(fallbackStage, fallbackEmailStatus, id);
  } else {
    db.prepare(`
      UPDATE leads SET
        pipeline_stage = 'Sent',
        email_status = 'sent',
        sent_at = datetime('now'),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(id);
  }

  const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  res.json(parseLeadRow(updated));
});

app.patch('/api/leads/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Lead not found' });

  const allowed = [
    'business_name',
    'niche',
    'city',
    'website',
    'phone',
    'address',
    'email',
    'email_source',
    'email_status',
    'ai_subject',
    'ai_body',
    'pipeline_stage',
    'notes',
  ];

  const updates = [];
  const params = [];
  for (const key of allowed) {
    if (req.body && key in req.body) {
      updates.push(`${key} = ?`);
      params.push(req.body[key]);
    }
  }

  if (req.body && 'email' in req.body && !('email_status' in req.body)) {
    const hasEmail = Boolean(req.body.email && String(req.body.email).trim());
    updates.push('email_status = ?');
    params.push(existing.email_status === 'sent' ? 'sent' : hasEmail ? 'found' : 'no_email');
    if (hasEmail && !existing.email_source) {
      updates.push('email_source = ?');
      params.push('manual');
    }
  }

  if (updates.length === 0) {
    return res.json(parseLeadRow(existing));
  }

  updates.push("updated_at = datetime('now')");
  params.push(id);

  db.prepare(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  const updated = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  res.json(parseLeadRow(updated));
});

app.post('/api/leads/batch-delete', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : [];
  if (ids.length === 0) return res.json({ deleted: 0 });
  const placeholders = ids.map(() => '?').join(',');
  const info = db.prepare(`DELETE FROM leads WHERE id IN (${placeholders})`).run(...ids);
  res.json({ deleted: info.changes });
});

app.delete('/api/leads/purge-no-email', (_req, res) => {
  const info = db
    .prepare("DELETE FROM leads WHERE email IS NULL OR TRIM(email) = ''")
    .run();
  res.json({ deleted: info.changes });
});

app.delete('/api/leads/clear-all', (_req, res) => {
  const info = db.prepare('DELETE FROM leads').run();
  res.json({ deleted: info.changes });
});

// Serve static Vite build in production (non-Vercel)
const distDir = path.resolve(process.cwd(), 'dist');
if (!process.env.VERCEL && process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`LeadGenerator AI server listening on http://localhost:${PORT}`);
  });
}

export default app;
