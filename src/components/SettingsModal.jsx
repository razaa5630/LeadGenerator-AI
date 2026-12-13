import { useEffect, useState } from 'react';
import { X, KeyRound, Mail, Bot, Shield, Save, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { api } from '../api.js';

export function SettingsModal({ isOpen, onClose, settings, onSave }) {
  const [form, setForm] = useState(settings || {});
  const [saving, setSaving] = useState(false);
  const [testingGmail, setTestingGmail] = useState(false);
  const [gmailTestResult, setGmailTestResult] = useState(null);

  useEffect(() => {
    if (settings) setForm(settings);
    setGmailTestResult(null);
  }, [settings, isOpen]);

  if (!isOpen) return null;

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleTestGmail = async () => {
    setTestingGmail(true);
    setGmailTestResult(null);
    try {
      const res = await api.testGmailSmtp({
        gmail_user: form.gmail_user,
        gmail_app_password: form.gmail_app_password,
      });
      setGmailTestResult({
        ok: true,
        message: `Connected cleanly to Gmail SMTP as ${res.user}!`,
      });
    } catch (err) {
      setGmailTestResult({ ok: false, message: err.message });
    } finally {
      setTestingGmail(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 sticky top-0 bg-slate-900/95 backdrop-blur">
          <div>
            <h2 className="text-lg font-semibold text-white">Engine & Integrations Settings</h2>
            <p className="text-xs text-slate-400">
              Stored locally in SQLite (WAL mode). Configure API keys for live scraping, AI pitching & Gmail dispatch.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-6">
          {/* SerpAPI */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-300">
              <KeyRound className="w-4 h-4" />
              Google Maps Lead Scraper (SerpAPI)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">SerpAPI Key</label>
                <input
                  type="password"
                  value={form.serpapi_key || ''}
                  onChange={(e) => setField('serpapi_key', e.target.value)}
                  placeholder="Enter your SerpAPI private key"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Max Reviews Cutoff</label>
                <input
                  type="number"
                  value={form.max_reviews_threshold || '350'}
                  onChange={(e) => setField('max_reviews_threshold', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </section>

          {/* AI Pitching */}
          <section className="space-y-3 pt-4 border-t border-slate-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <Bot className="w-4 h-4" />
              AI Cold Email Generator (OpenAI / Gemini)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Default AI Provider</label>
                <select
                  value={form.ai_provider || 'gemini'}
                  onChange={(e) => setField('ai_provider', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="gemini">Google Gemini ({form.gemini_model || 'gemini-3.1-pro-preview'})</option>
                  <option value="openai">OpenAI ({form.openai_model || 'gpt-4o-mini'})</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Agency / Brand Name</label>
                <input
                  type="text"
                  value={form.agency_name || ''}
                  onChange={(e) => setField('agency_name', e.target.value)}
                  placeholder="Daily AI Digital"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Google Gemini Model</label>
                <input
                  type="text"
                  list="gemini-models"
                  value={form.gemini_model || 'gemini-3.1-pro-preview'}
                  onChange={(e) => setField('gemini_model', e.target.value)}
                  placeholder="gemini-3.1-pro-preview"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100"
                />
                <datalist id="gemini-models">
                  <option value="gemini-3.1-pro-preview" />
                  <option value="gemini-3-flash-preview" />
                  <option value="gemini-3.1-flash-lite-preview" />
                  <option value="gemini-3.5-flash" />
                </datalist>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Google Gemini API Key</label>
                <input
                  type="password"
                  value={form.gemini_api_key || ''}
                  onChange={(e) => setField('gemini_api_key', e.target.value)}
                  placeholder="AQ... or AIza..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">OpenAI API Key (optional)</label>
                <input
                  type="password"
                  value={form.openai_api_key || ''}
                  onChange={(e) => setField('openai_api_key', e.target.value)}
                  placeholder="sk-..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100"
                />
              </div>
            </div>
          </section>

          {/* Multi-Channel Outreach */}
          <section className="space-y-3 pt-4 border-t border-slate-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-sky-300">
              <Mail className="w-4 h-4" />
              Outreach Channels (Gmail SMTP & Zoho Webmail)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Sender Name</label>
                <input
                  type="text"
                  value={form.sender_name || ''}
                  onChange={(e) => setField('sender_name', e.target.value)}
                  placeholder="Alex"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Zoho Webmail Region</label>
                <select
                  value={form.zoho_region || 'com'}
                  onChange={(e) => setField('zoho_region', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100"
                >
                  <option value="com">mail.zoho.com (Global / US)</option>
                  <option value="in">mail.zoho.in (India)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Gmail Address (SMTP)</label>
                <input
                  type="email"
                  value={form.gmail_user || ''}
                  onChange={(e) => setField('gmail_user', e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Gmail App Password</label>
                <input
                  type="password"
                  value={form.gmail_app_password || ''}
                  onChange={(e) => setField('gmail_app_password', e.target.value)}
                  placeholder="16-char Google App Password"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Use a 16-char{' '}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:text-sky-300 underline"
                  >
                    Google App Password
                  </a>{' '}
                  (requires 2-Step Verification; normal Gmail passwords fail with 535).
                </span>
              </p>
              <button
                type="button"
                disabled={testingGmail || !form.gmail_user || !form.gmail_app_password}
                onClick={handleTestGmail}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-40"
              >
                {testingGmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5 text-sky-400" />}
                {testingGmail ? 'Testing...' : 'Test Gmail SMTP'}
              </button>
            </div>
            {gmailTestResult && (
              <div
                className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                  gmailTestResult.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                }`}
              >
                {gmailTestResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                )}
                <span>{gmailTestResult.message}</span>
              </div>
            )}
          </section>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-700 text-sm text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
