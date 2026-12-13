function pickTopAuditFinding(lead) {
  const findings = Array.isArray(lead.audit_findings) ? lead.audit_findings : [];
  if (lead.site_type === 'no_website' || !lead.website) {
    return 'their Google Business Profile currently has no website attached, meaning potential local customers cannot check services or book online';
  }
  if (findings.length > 0) {
    return findings[0];
  }
  if (lead.audit_ssl === false) {
    return 'their website is loading over insecure HTTP without an SSL certificate, which shows a "Not Secure" warning in browsers';
  }
  if (lead.audit_mobile_viewport === false) {
    return 'their website is missing a mobile viewport configuration, making it hard to read and tap on smartphones';
  }
  if (lead.audit_slow_speed && lead.audit_load_time_ms) {
    return `their homepage took ${(lead.audit_load_time_ms / 1000).toFixed(1)} seconds to respond, which causes mobile visitors to bounce`;
  }
  if (lead.audit_copyright_outdated && lead.audit_copyright_year) {
    return `the footer copyright still reads © ${lead.audit_copyright_year}, which can make an active local business look outdated`;
  }
  return 'their site lacks an automated 24/7 AI lead capture assistant to convert after-hours visitors into booked jobs';
}

function buildPrompt(lead, settings, exactFinding) {
  const agencyName = settings.agency_name || 'Daily AI Digital';
  const senderName = settings.sender_name || 'Alex';

  return `You are ${senderName} from ${agencyName}, helping independent local service businesses upgrade their online presence.
Write a short, warm, respectful, human-sounding cold outreach email to the owner of "${lead.business_name}", a local ${lead.niche} in ${lead.city}.

Requirements:
1. Keep the email body under 130 words, conversational, zero spammy buzzwords, zero ALL CAPS, and respectful of their trade.
2. Weave in EXACTLY ONE specific technical observation naturally: "${exactFinding}".
3. Offer a modern website upgrade (or clean new starter site if they have no website) equipped with a built-in 24/7 AI lead capture chatbot powered by the Daily AI framework so they never miss customer inquiries after hours or while on a job.
4. End with a low-friction CTA (e.g., offering to send a quick 2-minute mockup or demo link).
5. Sign off as ${senderName}, ${agencyName}.

Return ONLY valid JSON with keys "subject" and "body".`;
}

async function generateWithOpenAI(prompt, apiKey, model = 'gpt-4o-mini') {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You write concise, high-converting, respectful B2B cold emails for local service businesses and always reply in valid JSON.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('OpenAI returned an empty response');
  return JSON.parse(content);
}

const GEMINI_FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.5-flash',
];

function parseJsonResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function callGeminiModel(prompt, apiKey, model) {
  const cleanModel = String(model || 'gemini-3.1-pro-preview').replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    const err = new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned an empty response');
  return { parsed: parseJsonResponse(text), modelUsed: cleanModel };
}

async function generateWithGemini(prompt, apiKey, model = 'gemini-3.1-pro-preview') {
  const primary = String(model || 'gemini-3.1-pro-preview').replace(/^models\//, '');
  const candidates = [primary, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== primary)];

  let lastError = null;
  for (const candidate of candidates) {
    try {
      return await callGeminiModel(prompt, apiKey, candidate);
    } catch (err) {
      lastError = err;
      // Retry on quota/rate-limit (429), high-demand (503), or deprecated/not-found (404)
      if ([429, 503, 404].includes(err.status)) {
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error('Gemini generation failed');
}

function generateSmartFallbackDraft(lead, settings, exactFinding) {
  const agencyName = settings.agency_name || 'Daily AI Digital';
  const senderName = settings.sender_name || 'Alex';
  const cityShort = (lead.city || 'your area').split(',')[0];
  const hasSite = Boolean(lead.website) && lead.site_type !== 'no_website';

  const subject = hasSite
    ? `Quick note on ${lead.business_name}'s website`
    : `Quick idea for ${lead.business_name} in ${cityShort}`;

  const body = `Hi ${lead.business_name} team,

I came across your listing in ${cityShort} while looking at top-rated local ${lead.niche.toLowerCase()} providers (${lead.rating ? `${lead.rating} stars` : 'great reviews'}).

I noticed ${exactFinding.charAt(0).toLowerCase() + exactFinding.slice(1)}. When homeowners search on their phones or after hours, small friction like that often sends them to the next listing.

We build fast, modern websites for local service businesses with a built-in 24/7 AI lead capture assistant (Daily AI framework) that answers common questions and books quote requests while you're on the job.

Would you be open to me sending over a free 2-minute mockup tailored to ${lead.business_name}?

Best regards,
${senderName}
${agencyName}`;

  return { subject, body };
}

export async function generateColdEmailPitch(lead, settings, options = {}) {
  const exactFinding = pickTopAuditFinding(lead);
  const prompt = buildPrompt(lead, settings, exactFinding);
  const requestedProvider = options.provider || settings.ai_provider || 'openai';

  if (requestedProvider === 'openai' && settings.openai_api_key) {
    const model = settings.openai_model || 'gpt-4o-mini';
    const parsed = await generateWithOpenAI(prompt, settings.openai_api_key, model);
    return {
      subject: parsed.subject,
      body: parsed.body,
      hookUsed: exactFinding,
      provider: `openai (${model})`,
    };
  }

  if (requestedProvider === 'gemini' && settings.gemini_api_key) {
    const model = settings.gemini_model || 'gemini-3.1-pro-preview';
    const { parsed, modelUsed } = await generateWithGemini(prompt, settings.gemini_api_key, model);
    return {
      subject: parsed.subject,
      body: parsed.body,
      hookUsed: exactFinding,
      provider: `gemini (${modelUsed})`,
    };
  }

  // Fallback if user switches to the other configured key or has no key yet
  if (settings.openai_api_key) {
    const model = settings.openai_model || 'gpt-4o-mini';
    const parsed = await generateWithOpenAI(prompt, settings.openai_api_key, model);
    return {
      subject: parsed.subject,
      body: parsed.body,
      hookUsed: exactFinding,
      provider: `openai (${model})`,
    };
  }

  if (settings.gemini_api_key) {
    const model = settings.gemini_model || 'gemini-3.1-pro-preview';
    const { parsed, modelUsed } = await generateWithGemini(prompt, settings.gemini_api_key, model);
    return {
      subject: parsed.subject,
      body: parsed.body,
      hookUsed: exactFinding,
      provider: `gemini (${modelUsed})`,
    };
  }

  if (options.requireApiKey) {
    throw new Error('No OpenAI or Gemini API key configured in Settings.');
  }

  const fallback = generateSmartFallbackDraft(lead, settings, exactFinding);
  return {
    subject: fallback.subject,
    body: fallback.body,
    hookUsed: exactFinding,
    provider: 'audit-template (add OpenAI/Gemini key for LLM)',
  };
}
