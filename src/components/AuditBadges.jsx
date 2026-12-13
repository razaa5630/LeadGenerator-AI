import {
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Gauge,
  CalendarClock,
  ShoppingCart,
  Globe,
  GlobeLock,
} from 'lucide-react';

export function SiteTypeBadge({ siteType, cms }) {
  const styles = {
    no_website: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    wordpress: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    wix: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    squarespace: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    webflow: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    shopify: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    ecommerce: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    custom: 'bg-slate-700/60 text-slate-200 border-slate-600',
  };

  const labelMap = {
    no_website: 'No Website',
    wordpress: 'WordPress',
    wix: 'Wix',
    squarespace: 'Squarespace',
    webflow: 'Webflow',
    shopify: 'Shopify',
    ecommerce: 'E-Commerce',
    custom: cms || 'Custom Site',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border ${
        styles[siteType] || styles.custom
      }`}
    >
      {siteType === 'no_website' ? <GlobeLock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
      {labelMap[siteType] || cms || 'Unknown'}
    </span>
  );
}

export function CompactAuditStrip({ lead }) {
  if (lead.site_type === 'no_website') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-rose-500/10 text-rose-300 border border-rose-500/25">
        <GlobeLock className="w-3.5 h-3.5" />
        Hot Lead: No Website
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {lead.audit_ssl === false && (
        <span
          title="Missing SSL Certificate (HTTP)"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-rose-500/15 text-rose-300 border border-rose-500/30"
        >
          <ShieldAlert className="w-3 h-3" />
          No SSL
        </span>
      )}
      {lead.audit_ssl === true && (
        <span
          title="Valid HTTPS SSL"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/25"
        >
          <ShieldCheck className="w-3 h-3" />
          SSL
        </span>
      )}
      {lead.audit_mobile_viewport === false && (
        <span
          title="No Mobile Viewport Meta Tag"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30"
        >
          <Smartphone className="w-3 h-3" />
          Not Mobile
        </span>
      )}
      {lead.audit_slow_speed && (
        <span
          title={`Slow Load Time: ${lead.audit_load_time_ms}ms`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-orange-500/15 text-orange-300 border border-orange-500/30"
        >
          <Gauge className="w-3 h-3" />
          {(lead.audit_load_time_ms / 1000).toFixed(1)}s
        </span>
      )}
      {lead.audit_copyright_outdated && lead.audit_copyright_year && (
        <span
          title={`Outdated Footer Copyright (${lead.audit_copyright_year})`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-yellow-500/15 text-yellow-300 border border-yellow-500/30"
        >
          <CalendarClock className="w-3 h-3" />
          © {lead.audit_copyright_year}
        </span>
      )}
      {lead.is_ecommerce && (
        <span
          title="E-Commerce Store Detected"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium bg-purple-500/15 text-purple-300 border border-purple-500/30"
        >
          <ShoppingCart className="w-3 h-3" />
          E-Com
        </span>
      )}
    </div>
  );
}

export function SixPointAuditGrid({ lead }) {
  const checks = [
    {
      label: '1. SSL Certificate',
      value:
        lead.site_type === 'no_website'
          ? 'N/A'
          : lead.audit_ssl === true
          ? 'HTTPS Secure'
          : lead.audit_ssl === false
          ? 'Missing SSL (HTTP)'
          : 'Unknown',
      ok: lead.audit_ssl === true,
      warn: lead.audit_ssl === false,
    },
    {
      label: '2. Mobile Viewport',
      value:
        lead.site_type === 'no_website'
          ? 'N/A'
          : lead.audit_mobile_viewport === true
          ? 'Responsive Tag OK'
          : lead.audit_mobile_viewport === false
          ? 'Not Mobile Friendly'
          : 'Unknown',
      ok: lead.audit_mobile_viewport === true,
      warn: lead.audit_mobile_viewport === false,
    },
    {
      label: '3. CMS / Platform',
      value: lead.audit_cms || 'Unknown',
      ok: Boolean(lead.audit_cms && lead.audit_cms !== 'None'),
      warn: lead.site_type === 'no_website',
    },
    {
      label: '4. E-Commerce Filter',
      value: lead.is_ecommerce
        ? `Detected (${(lead.audit_ecommerce_signals || []).join(', ') || 'Store'})`
        : 'Clean Service Biz',
      ok: !lead.is_ecommerce,
      warn: lead.is_ecommerce,
    },
    {
      label: '5. Copyright Year',
      value: lead.audit_copyright_year
        ? `© ${lead.audit_copyright_year}${lead.audit_copyright_outdated ? ' (Outdated)' : ''}`
        : 'Not Found',
      ok: Boolean(lead.audit_copyright_year && !lead.audit_copyright_outdated),
      warn: Boolean(lead.audit_copyright_outdated),
    },
    {
      label: '6. Speed Test',
      value:
        lead.audit_load_time_ms !== null && lead.audit_load_time_ms !== undefined
          ? `${(lead.audit_load_time_ms / 1000).toFixed(2)}s${
              lead.audit_slow_speed ? ' (>3s Slow)' : ' (Fast)'
            }`
          : 'N/A',
      ok: lead.audit_load_time_ms !== null && !lead.audit_slow_speed,
      warn: Boolean(lead.audit_slow_speed),
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2.5">
      {checks.map((c) => (
        <div
          key={c.label}
          className={`p-2.5 rounded-lg border text-xs ${
            c.warn
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : c.ok
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
              : 'bg-slate-800/70 border-slate-700 text-slate-300'
          }`}
        >
          <div className="text-[11px] text-slate-400 mb-0.5">{c.label}</div>
          <div className="font-semibold truncate">{c.value}</div>
        </div>
      ))}
    </div>
  );
}
