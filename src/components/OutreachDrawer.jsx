import { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  Sparkles,
  ExternalLink,
  Mail,
  Send,
  Copy,
  CheckCircle2,
  MapPin,
  Phone,
  Globe,
  Loader2,
  MonitorSmartphone,
} from 'lucide-react';
import { SixPointAuditGrid, SiteTypeBadge } from './AuditBadges.jsx';

export function OutreachDrawer({
  lead,
  settings,
  onClose,
  onAudit,
  onGeneratePitch,
  onUpdateLead,
  onSendGmail,
  onToggleSent,
  onNotify,
}) {
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [provider, setProvider] = useState(settings?.ai_provider || 'openai');
  const [zohoDomain, setZohoDomain] = useState(settings?.zoho_region || 'com');
  const [auditing, setAuditing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sendingGmail, setSendingGmail] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);

  useEffect(() => {
    if (lead) {
      setEmail(lead.email || '');
      setSubject(lead.ai_subject || '');
      setBody(lead.ai_body || '');
    }
  }, [lead]);

  useEffect(() => {
    if (settings?.ai_provider) setProvider(settings.ai_provider);
    if (settings?.zoho_region) setZohoDomain(settings.zoho_region);
  }, [settings]);

  if (!lead) return null;

  const handleSaveChanges = async () => {
    setSavingEdits(true);
    try {
      await onUpdateLead(lead.id, {
        email: email.trim() || null,
        ai_subject: subject,
        ai_body: body,
      });
      onNotify('Draft & contact updates saved.');
    } finally {
      setSavingEdits(false);
    }
  };

  const handleReAudit = async () => {
    setAuditing(true);
    try {
      await onAudit(lead.id);
    } finally {
      setAuditing(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await onGeneratePitch(lead.id, provider);
    } finally {
      setGenerating(false);
    }
  };

  const handleZohoWebmail = () => {
    const to = encodeURIComponent(email.trim());
    const sub = encodeURIComponent(subject || `Quick note for ${lead.business_name}`);
    const content = encodeURIComponent(body || '');
    const url = `https://mail.zoho.${zohoDomain}/zm/#compose?to=${to}&subject=${sub}&body=${content}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onNotify(`Opened Zoho Webmail (mail.zoho.${zohoDomain}) draft.`);
  };

  const handleDesktopTridentMail = async () => {
    if (body) {
      try {
        await navigator.clipboard.writeText(body);
        onNotify('Email body copied to clipboard & opening Desktop Mail / Zoho Trident!');
      } catch {
        onNotify('Opening Desktop Mail / Zoho Trident app...');
      }
    }
    const to = encodeURIComponent(email.trim());
    const sub = encodeURIComponent(subject || `Quick note for ${lead.business_name}`);
    const content = encodeURIComponent(body || '');
    window.location.href = `mailto:${to}?subject=${sub}&body=${content}`;
  };

  const handleGmailSend = async () => {
    setSendingGmail(true);
    try {
      await onSendGmail(lead.id, {
        to: email.trim(),
        subject,
        body,
      });
    } finally {
      setSendingGmail(false);
    }
  };

  const isSent = lead.pipeline_stage === 'Sent' || lead.email_status === 'sent';

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl bg-slate-900 border-l border-slate-800 h-full overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4 sticky top-0 bg-slate-900/95 backdrop-blur z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-white truncate">{lead.business_name}</h2>
              <SiteTypeBadge siteType={lead.site_type} cms={lead.audit_cms} />
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                {lead.city}
              </span>
              {lead.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  {lead.phone}
                </span>
              )}
              {lead.website && (
                <a
                  href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Visit Site
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1">
          {/* 6-Point Technical Audit */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  6-Point Technical Audit Engine
                </h3>
                <p className="text-xs text-slate-400">
                  Health Score: <span className="font-semibold text-slate-200">{lead.audit_score}/100</span>
                  {lead.reviews_count > 0 && ` • ${lead.reviews_count} Google reviews (${lead.rating || '—'}★)`}
                </p>
              </div>
              <button
                type="button"
                disabled={auditing}
                onClick={handleReAudit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${auditing ? 'animate-spin' : ''}`} />
                {auditing ? 'Auditing...' : 'Re-Run Audit & Email Crawl'}
              </button>
            </div>

            <SixPointAuditGrid lead={lead} />

            {Array.isArray(lead.audit_findings) && lead.audit_findings.length > 0 && (
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Detected Pitch Hooks
                </div>
                <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                  {lead.audit_findings.map((finding, idx) => (
                    <li key={idx}>{finding}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Direct Business Email */}
          <section className="space-y-2 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-white">
                Extracted Business Owner Email
              </label>
              {lead.email_source && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  Source: {lead.email_source}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="No email found yet — enter manually or re-run crawler"
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                disabled={savingEdits}
                onClick={handleSaveChanges}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
              >
                {savingEdits ? 'Saving...' : 'Save'}
              </button>
            </div>
          </section>

          {/* Audit-Driven AI Cold Email Generator */}
          <section className="space-y-3 pt-4 border-t border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Audit-Driven AI Cold Email Generator
                </h3>
                <p className="text-xs text-slate-400">
                  Weaves 1 exact technical finding + Daily AI 24/7 lead assistant offer.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="gemini">Gemini ({settings?.gemini_model || 'gemini-3.1-pro-preview'})</option>
                  <option value="openai">OpenAI ({settings?.openai_model || 'gpt-4o-mini'})</option>
                </select>
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {generating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {generating ? 'Drafting...' : lead.ai_body ? 'Regenerate Pitch' : 'Generate AI Pitch'}
                </button>
              </div>
            </div>

            {lead.ai_provider && (
              <div className="text-[11px] text-slate-400">
                Generated via <span className="text-emerald-300 font-medium">{lead.ai_provider}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Subject Line</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Click 'Generate AI Pitch' to create an audit-driven subject..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-slate-400">Email Body</label>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(body || '');
                      onNotify('Email body copied to clipboard!');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy Body
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Click 'Generate AI Pitch' or write your personalized cold outreach email..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </section>

          {/* Multi-Channel Cold Outreach */}
          <section className="space-y-3 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Multi-Channel Cold Outreach</h3>
              <button
                type="button"
                onClick={() => onToggleSent(lead.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                  isSent
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isSent ? 'Marked as Sent (Tap to Undo)' : '1-Tap Mark as Sent'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* 1-Click Zoho Webmail */}
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={handleZohoWebmail}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer transition"
                >
                  <Mail className="w-4 h-4" />
                  Zoho Webmail (.{zohoDomain})
                </button>
                <div className="flex justify-center gap-2 text-[11px] text-slate-400">
                  <button
                    type="button"
                    onClick={() => setZohoDomain('com')}
                    className={`cursor-pointer ${zohoDomain === 'com' ? 'text-sky-300 font-semibold' : ''}`}
                  >
                    .com
                  </button>
                  <span>/</span>
                  <button
                    type="button"
                    onClick={() => setZohoDomain('in')}
                    className={`cursor-pointer ${zohoDomain === 'in' ? 'text-sky-300 font-semibold' : ''}`}
                  >
                    .in
                  </button>
                </div>
              </div>

              {/* Zoho Trident / Desktop Mail App */}
              <button
                type="button"
                onClick={handleDesktopTridentMail}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold cursor-pointer h-[38px] transition"
                title="Opens OS mail app / Zoho Trident pre-filled and auto-copies body to clipboard"
              >
                <MonitorSmartphone className="w-4 h-4 text-amber-400" />
                Trident / Desktop Mail
              </button>

              {/* Automated Gmail SMTP Dispatch */}
              <button
                type="button"
                disabled={sendingGmail || !email.trim()}
                onClick={handleGmailSend}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer h-[38px] transition"
              >
                {sendingGmail ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {sendingGmail ? 'Sending...' : 'Send via Gmail SMTP'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
