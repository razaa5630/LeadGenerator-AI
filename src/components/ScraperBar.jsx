import { useState } from 'react';
import { MapPin, Search, Sparkles, Filter, Loader2, PlayCircle } from 'lucide-react';

export function ScraperBar({
  defaultNiches,
  hasSerpApiKey,
  onScrape,
  isScraping,
  lastScrapeResult,
}) {
  const [niche, setNiche] = useState('Plumber');
  const [city, setCity] = useState('Austin, TX');
  const [limit, setLimit] = useState(15);
  const [excludeEcommerce, setExcludeEcommerce] = useState(true);

  const handleSubmit = (demoMode) => {
    if (!niche.trim() || !city.trim()) return;
    onScrape({
      niche: niche.trim(),
      city: city.trim(),
      limit: Number(limit) || 15,
      excludeEcommerce,
      demoMode,
    });
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl shadow-black/20">
      <div className="flex flex-col lg:flex-row lg:items-end gap-3">
        <div className="flex-1 min-w-[180px]">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">
            Business Niche / Trade
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              list="niche-presets"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="e.g. Plumber, Dog Groomer, Florist"
              className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/60 focus:border-indigo-500"
            />
            <datalist id="niche-presets">
              {defaultNiches.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="flex-1 min-w-[180px]">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">
            Target City / Location
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Austin, TX"
              className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/60 focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="w-full sm:w-28">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Max Leads</label>
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
          >
            <option value={10}>10</option>
            <option value={15}>15</option>
            <option value={20}>20</option>
            <option value={30}>30</option>
          </select>
        </div>

        <div className="flex items-center gap-2 pb-1.5 lg:pb-2.5 px-1">
          <input
            id="exclude-ecom-toggle"
            type="checkbox"
            checked={excludeEcommerce}
            onChange={(e) => setExcludeEcommerce(e.target.checked)}
            className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
          />
          <label
            htmlFor="exclude-ecom-toggle"
            className="text-xs text-slate-300 whitespace-nowrap cursor-pointer"
          >
            Skip E-Commerce
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isScraping}
            onClick={() => handleSubmit(false)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition cursor-pointer shadow-lg shadow-indigo-600/25"
          >
            {isScraping ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {hasSerpApiKey ? 'Scrape & Audit Leads' : 'Live Scrape (SerpAPI)'}
          </button>

          <button
            type="button"
            disabled={isScraping}
            onClick={() => handleSubmit(true)}
            title="Test the full scraping, chain-filtering, 6-point audit, and email pipeline without consuming SerpAPI credits"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-slate-200 text-sm font-medium transition cursor-pointer"
          >
            <PlayCircle className="w-4 h-4 text-emerald-400" />
            Demo Scrape
          </button>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 text-slate-300">
            <Filter className="w-3.5 h-3.5 text-indigo-400" />
            Auto-Filters Active:
          </span>
          <span>National chains excluded (Walmart, Petco, Starbucks, Home Depot...)</span>
          <span className="text-slate-600">•</span>
          <span>&gt;350 reviews excluded</span>
          <span className="text-slate-600">•</span>
          <span>6-Point Audit + Email Crawl</span>
        </div>

        {lastScrapeResult && (
          <div className="text-emerald-300 font-medium">
            Last run ({lastScrapeResult.mode}): {lastScrapeResult.saved_count} qualified saved •{' '}
            {lastScrapeResult.filtered_chains} chains, {lastScrapeResult.filtered_high_reviews}{' '}
            &gt;350 reviews, {lastScrapeResult.filtered_ecommerce} e-com filtered
          </div>
        )}
      </div>
    </div>
  );
}
