import { useCallback, useEffect, useState } from 'react';
import {
  Zap,
  Settings,
  Plus,
  Sparkles,
  Trash2,
  UserX,
  CheckCircle2,
  Mail,
  ExternalLink,
  Search,
  Bot,
  Send,
  GlobeLock,
  Loader2,
  RefreshCw,
  LogOut,
  User,
} from 'lucide-react';
import { api, getAuthToken, onUnauthorized } from './api.js';
import { LoginScreen } from './components/LoginScreen.jsx';
import { ScraperBar } from './components/ScraperBar.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { AddLeadModal } from './components/AddLeadModal.jsx';
import { OutreachDrawer } from './components/OutreachDrawer.jsx';
import { CompactAuditStrip, SiteTypeBadge } from './components/AuditBadges.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [leads, setLeads] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    with_email: 0,
    without_email: 0,
    drafted: 0,
    sent: 0,
    no_website: 0,
  });
  const [niches, setNiches] = useState([]);
  const [meta, setMeta] = useState({
    defaultNiches: ['Plumber', 'Dog Groomer', 'Handyman', 'Boutique Gym', 'Florist'],
    pipelineStages: ['New', 'Audited', 'Drafted', 'Sent', 'Replied', 'Converted', 'Excluded'],
  });
  const [settings, setSettings] = useState({});
  const [filters, setFilters] = useState({
    niche: 'all',
    email_status: 'all',
    pipeline_stage: 'all',
    site_type: 'all',
    search: '',
  });
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeLead, setActiveLead] = useState(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isScraping, setIsScraping] = useState(false);
  const [isBatchPitching, setIsBatchPitching] = useState(false);
  const [lastScrapeResult, setLastScrapeResult] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api.getLeads(filters);
      setLeads(data.leads || []);
      setStats(data.stats || {});
      setNiches(data.niches || []);
      setActiveLead((prev) =>
        prev ? data.leads.find((l) => l.id === prev.id) || prev : null
      );
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [filters, notify, user]);

  useEffect(() => {
    onUnauthorized(() => {
      setUser(null);
      setActiveLead(null);
      setSelectedIds([]);
    });

    if (!getAuthToken()) {
      setAuthChecking(false);
      return;
    }

    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecking(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    api.getMeta().then(setMeta).catch(() => {});
    api.getSettings().then(setSettings).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) return;
    loadData();
  }, [loadData, user]);

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setActiveLead(null);
    setSelectedIds([]);
  };

  const handleScrape = async (payload) => {
    setIsScraping(true);
    try {
      const res = await api.scrape(payload);
      setLastScrapeResult(res);
      notify(
        `Scraped ${res.total_raw} raw listings → saved ${res.saved_count} micro-business leads (${res.mode} mode).`
      );
      await loadData();
    } catch (err) {
      notify(err.message, 'error');
      if (err.message.toLowerCase().includes('serpapi key')) {
        setIsSettingsOpen(true);
      }
    } finally {
      setIsScraping(false);
    }
  };

  const handleAddLead = async (payload) => {
    try {
      const created = await api.addLead(payload);
      notify(`Added & audited ${created.business_name}.`);
      await loadData();
      setActiveLead(created);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSaveSettings = async (updated) => {
    try {
      const saved = await api.updateSettings(updated);
      setSettings(saved);
      notify('Settings saved to SQLite database.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleAuditLead = async (id) => {
    try {
      const updated = await api.auditLead(id);
      notify(`Audit & email crawl finished for ${updated.business_name}.`);
      await loadData();
      setActiveLead(updated);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleGeneratePitch = async (id, provider) => {
    try {
      const updated = await api.generatePitch(id, provider);
      notify(`AI cold email drafted via ${updated.ai_provider}.`);
      await loadData();
      setActiveLead(updated);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleBatchPitch = async () => {
    setIsBatchPitching(true);
    try {
      const targetIds = selectedIds.length > 0 ? selectedIds : undefined;
      const res = await api.batchPitch(targetIds, settings.ai_provider);
      notify(`Generated ${res.generatedCount} AI cold email drafts.`);
      await loadData();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setIsBatchPitching(false);
    }
  };

  const handleUpdateLead = async (id, payload) => {
    try {
      const updated = await api.updateLead(id, payload);
      await loadData();
      if (activeLead?.id === id) setActiveLead(updated);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSendGmail = async (id, payload) => {
    try {
      const res = await api.sendViaGmail(id, payload);
      notify(`Email dispatched via Gmail SMTP to ${res.lead.email}!`);
      await loadData();
      setActiveLead(res.lead);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleToggleSent = async (id) => {
    try {
      const updated = await api.toggleSent(id);
      notify(
        updated.pipeline_stage === 'Sent'
          ? `Marked ${updated.business_name} as Sent.`
          : `Moved ${updated.business_name} back to ${updated.pipeline_stage}.`
      );
      await loadData();
      if (activeLead?.id === id) setActiveLead(updated);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    const res = await api.batchDelete(selectedIds);
    setSelectedIds([]);
    notify(`Deleted ${res.deleted} selected leads.`);
    await loadData();
  };

  const handlePurgeNoEmail = async () => {
    const res = await api.purgeNoEmail();
    setSelectedIds([]);
    notify(`Purged ${res.deleted} leads without an email address.`);
    await loadData();
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all leads from the CRM database?')) return;
    const res = await api.clearAll();
    setSelectedIds([]);
    setActiveLead(null);
    notify(`Cleared ${res.deleted} leads.`);
    await loadData();
  };

  const allSelected = leads.length > 0 && selectedIds.length === leads.length;
  const toggleSelectAll = () => {
    setSelectedIds(allSelected ? [] : leads.map((l) => l.id));
  };
  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center gap-2.5 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
        Checking session...
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onAuthSuccess={(loggedInUser) => setUser(loggedInUser)} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
                LeadGenerator AI
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  Daily AI Engine
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Autonomous Micro-Business Lead Scraping, 6-Point Audit & Cold Pitch CRM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-indigo-400" />
              Add Business URL
            </button>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <Settings className="w-4 h-4 text-slate-400" />
              API & Mail Settings
            </button>
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-300">
              <User className="w-3.5 h-3.5 text-emerald-400" />
              <span>{user.username}</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-300 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* KPI Row */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Total Qualified Leads', value: stats.total || 0, icon: Sparkles, color: 'text-indigo-400' },
            { label: 'Direct Emails Found', value: stats.with_email || 0, icon: Mail, color: 'text-emerald-400' },
            { label: 'No Website (Hot)', value: stats.no_website || 0, icon: GlobeLock, color: 'text-rose-400' },
            { label: 'AI Pitches Drafted', value: stats.drafted || 0, icon: Bot, color: 'text-sky-400' },
            { label: 'Outreach Sent', value: stats.sent || 0, icon: Send, color: 'text-amber-400' },
            { label: 'No-Email Leads', value: stats.without_email || 0, icon: UserX, color: 'text-slate-400' },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-[11px] text-slate-400">{kpi.label}</div>
                  <div className="text-xl font-bold text-white mt-0.5">{kpi.value}</div>
                </div>
                <Icon className={`w-5 h-5 ${kpi.color}`} />
              </div>
            );
          })}
        </section>

        {/* Smart Google Maps Scraper */}
        <ScraperBar
          defaultNiches={meta.defaultNiches}
          hasSerpApiKey={Boolean(settings.serpapi_key)}
          onScrape={handleScrape}
          isScraping={isScraping}
          lastScrapeResult={lastScrapeResult}
        />

        {/* CRM Pipeline Controls & Filters */}
        <section className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl shadow-black/20">
          <div className="p-4 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  placeholder="Search business, city, email..."
                  className="bg-slate-950 border border-slate-700/80 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 w-48 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <select
                value={filters.niche}
                onChange={(e) => setFilters((f) => ({ ...f, niche: e.target.value }))}
                className="bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="all">All Niches</option>
                {niches.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>

              <select
                value={filters.email_status}
                onChange={(e) => setFilters((f) => ({ ...f, email_status: e.target.value }))}
                className="bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="all">All Email Status</option>
                <option value="has_email">Has Email</option>
                <option value="found">Found (Unsent)</option>
                <option value="no_email">No Email</option>
                <option value="sent">Sent</option>
              </select>

              <select
                value={filters.pipeline_stage}
                onChange={(e) => setFilters((f) => ({ ...f, pipeline_stage: e.target.value }))}
                className="bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="all">All Pipeline Stages</option>
                {meta.pipelineStages.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={filters.site_type}
                onChange={(e) => setFilters((f) => ({ ...f, site_type: e.target.value }))}
                className="bg-slate-950 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="all">All Site Types</option>
                <option value="no_website">No Website</option>
                <option value="wordpress">WordPress</option>
                <option value="wix">Wix</option>
                <option value="squarespace">Squarespace</option>
                <option value="webflow">Webflow</option>
                <option value="shopify">Shopify</option>
                <option value="ecommerce">E-Commerce</option>
                <option value="custom">Custom / Static</option>
              </select>
            </div>

            {/* Batch Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBatchPitching || leads.length === 0}
                onClick={handleBatchPitch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                {isBatchPitching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Bot className="w-3.5 h-3.5" />
                )}
                {selectedIds.length > 0
                  ? `Draft AI Pitch (${selectedIds.length})`
                  : 'Batch AI Draft Missing'}
              </button>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBatchDelete}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected ({selectedIds.length})
                </button>
              )}

              <button
                type="button"
                disabled={!stats.without_email}
                onClick={handlePurgeNoEmail}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                <UserX className="w-3.5 h-3.5 text-amber-400" />
                Purge No-Email
              </button>

              <button
                type="button"
                disabled={stats.total === 0}
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear All
              </button>
            </div>
          </div>

          {/* CRM Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-indigo-500"
                    />
                  </th>
                  <th className="py-3 px-3">Business</th>
                  <th className="py-3 px-3">Site & 6-Point Audit</th>
                  <th className="py-3 px-3">Direct Email</th>
                  <th className="py-3 px-3">AI Pitch</th>
                  <th className="py-3 px-3">Pipeline Stage</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {leads.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-slate-400">
                      <div className="max-w-md mx-auto space-y-2">
                        <p className="text-sm font-medium text-slate-200">
                          No leads in your CRM pipeline yet
                        </p>
                        <p className="text-xs text-slate-400">
                          Use <span className="text-indigo-400 font-medium">Scrape &amp; Audit Leads</span> with your SerpAPI key, click <span className="text-emerald-400 font-medium">Demo Scrape</span> to test instantly, or add a real local business URL to audit live.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  leads.map((lead) => {
                    const isSent = lead.pipeline_stage === 'Sent' || lead.email_status === 'sent';
                    const isSelected = selectedIds.includes(lead.id);
                    return (
                      <tr
                        key={lead.id}
                        className={`hover:bg-slate-800/40 transition ${
                          isSelected ? 'bg-indigo-950/20' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4 align-top">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(lead.id)}
                            className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-indigo-500 mt-0.5"
                          />
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <button
                            type="button"
                            onClick={() => setActiveLead(lead)}
                            className="text-left group cursor-pointer"
                          >
                            <div className="font-semibold text-white group-hover:text-indigo-300 transition">
                              {lead.business_name}
                            </div>
                          </button>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {lead.niche} • {lead.city}
                            {lead.reviews_count > 0 && ` • ${lead.rating || '—'}★ (${lead.reviews_count})`}
                          </div>
                          {lead.website && (
                            <a
                              href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 mt-1"
                            >
                              {lead.website.replace(/^https?:\/\//i, '').slice(0, 32)}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </td>

                        <td className="py-3.5 px-3 align-top space-y-1.5">
                          <div className="flex items-center gap-2">
                            <SiteTypeBadge siteType={lead.site_type} cms={lead.audit_cms} />
                            <span className="text-[11px] text-slate-400">
                              Score: {lead.audit_score}/100
                            </span>
                          </div>
                          <CompactAuditStrip lead={lead} />
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          {lead.email ? (
                            <div>
                              <div className="text-xs font-medium text-emerald-300 break-all">
                                {lead.email}
                              </div>
                              {lead.email_source && (
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  via {lead.email_source}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-400 border border-slate-700">
                              No Email
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          {lead.ai_body ? (
                            <button
                              type="button"
                              onClick={() => setActiveLead(lead)}
                              className="text-left max-w-[200px] cursor-pointer group"
                            >
                              <div className="text-xs font-medium text-slate-200 truncate group-hover:text-indigo-300">
                                {lead.ai_subject}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                {lead.ai_body.slice(0, 60)}...
                              </div>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleGeneratePitch(lead.id, settings.ai_provider)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600/30 border border-slate-700 hover:border-indigo-500/40 text-xs text-slate-200 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3 text-emerald-400" />
                              Draft AI Pitch
                            </button>
                          )}
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <select
                            value={lead.pipeline_stage}
                            onChange={(e) =>
                              handleUpdateLead(lead.id, { pipeline_stage: e.target.value })
                            }
                            className={`rounded-lg px-2 py-1 text-xs font-medium border bg-slate-950 cursor-pointer ${
                              lead.pipeline_stage === 'Sent'
                                ? 'border-emerald-500/40 text-emerald-300'
                                : lead.pipeline_stage === 'Drafted'
                                ? 'border-sky-500/40 text-sky-300'
                                : lead.pipeline_stage === 'Converted'
                                ? 'border-amber-500/40 text-amber-300'
                                : 'border-slate-700 text-slate-200'
                            }`}
                          >
                            {meta.pipelineStages.map((stage) => (
                              <option key={stage} value={stage}>
                                {stage}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3.5 px-4 align-top text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="1-tap Mark as Sent toggle"
                              onClick={() => handleToggleSent(lead.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition ${
                                isSent
                                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {isSent ? 'Sent' : 'Mark Sent'}
                            </button>

                            <button
                              type="button"
                              title="Re-run 6-point audit & email crawl"
                              onClick={() => handleAuditLead(lead.id)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setActiveLead(lead)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                            >
                              Pitch &amp; Send
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Modals & Drawers */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSave={handleSaveSettings}
      />

      <AddLeadModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAdd={handleAddLead}
      />

      <OutreachDrawer
        lead={activeLead}
        settings={settings}
        onClose={() => setActiveLead(null)}
        onAudit={handleAuditLead}
        onGeneratePitch={handleGeneratePitch}
        onUpdateLead={handleUpdateLead}
        onSendGmail={handleSendGmail}
        onToggleSent={handleToggleSent}
        onNotify={notify}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border shadow-2xl text-xs font-medium flex items-center gap-2 max-w-md ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
              : 'bg-slate-900/95 border-emerald-500/50 text-emerald-200'
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
