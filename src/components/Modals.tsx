import { useState, type FormEvent } from 'react';
import type { PortfolioDemo, ServiceDivision, SiteSettings } from '../types.ts';
import { safeHref } from '../utils/safeUrl.ts';

interface ServiceModalProps {
  service: ServiceDivision | null;
  onClose: () => void;
  onRequestQuote: (serviceTitle: string) => void;
}

export function ServiceModal({ service, onClose, onRequestQuote }: ServiceModalProps) {
  if (!service) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={service.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/45 p-4 backdrop-blur-md sm:items-center"
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[2rem] border border-neutral-200 bg-white p-7 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-[#f1f0ee] text-neutral-700 hover:bg-neutral-200"
        >
          ✕
        </button>
        <p className="font-mono-tabular text-xs font-semibold text-[#b15f2c]">
          {service.idx} · {service.price}
        </p>
        <h2 className="mt-1 text-2xl font-semibold text-neutral-950">{service.title}</h2>
        <p className="mt-1 text-sm text-neutral-600">{service.sub}</p>

        <div className="mt-5 grid gap-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#b15f2c]">
              Services Included
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-neutral-800">
              {service.inc.map((item, idx) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  {idx > 0 && <span aria-hidden="true" className="text-neutral-400">·</span>}
                  <span>{item}</span>
                </span>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#b15f2c]">
              Typical Deliverables
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-neutral-800">
              {service.del.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#b15f2c]">
              Scope Note
            </div>
            <p className="mt-1 text-sm text-neutral-600">{service.note}</p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => onRequestQuote(service.title)}
            className="rounded-full bg-[#0a0a0a] px-6 py-3 text-sm font-medium text-white hover:bg-neutral-800 whitespace-nowrap"
          >
            Request Quotation →
          </button>
        </div>
      </div>
    </div>
  );
}

interface DemoModalProps {
  demo: PortfolioDemo | null;
  onClose: () => void;
  onRequestStyle: (demoTitle: string) => void;
}

export function DemoModal({ demo, onClose, onRequestStyle }: DemoModalProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  if (!demo) return null;
  const liveUrl = safeHref(demo.url);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={demo.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/50 p-4 backdrop-blur-md sm:items-center"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[2rem] border border-[#d4af37]/45 bg-[#0d0d10] text-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#141419] px-5 py-3.5">
          <strong className="text-sm text-[#e5c158]">{demo.title}</strong>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewport === 'desktop' ? 'bg-white text-black' : 'text-neutral-300 hover:text-white'
              }`}
            >
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewport === 'mobile' ? 'bg-white text-black' : 'text-neutral-300 hover:text-white'
              }`}
            >
              Mobile
            </button>
            {liveUrl && (
              <a
                href={liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 whitespace-nowrap"
              >
                Live URL ↗
              </a>
            )}
            <button
              type="button"
              onClick={() => onRequestStyle(demo.title)}
              className="rounded-full bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-4 py-1.5 text-xs font-semibold text-[#0a0a0a] whitespace-nowrap"
            >
              Request This Style →
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-8 w-8 place-items-center rounded-lg border border-white/20 text-white hover:bg-white/10"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#08080a] p-5">
          <div
            style={{
              maxWidth: viewport === 'mobile' ? '390px' : '100%',
              backgroundColor: demo.bg,
              color: demo.fg,
            }}
            className="relative mx-auto flex min-h-[420px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 p-8 transition-all duration-300"
          >
            {demo.image && (
              <>
                <img
                  src={demo.image}
                  alt={demo.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover opacity-30"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{ background: `linear-gradient(120deg, ${demo.bg}e8 0%, ${demo.bg}a8 65%, ${demo.bg}c8 100%)` }}
                />
              </>
            )}
            <div className="relative z-10 flex items-center justify-between border-b border-current/25 pb-3 text-sm">
              <strong>{demo.title.split('·')[0]}</strong>
              <span className="text-xs opacity-80">{demo.cat}</span>
            </div>
            <div className="relative z-10 max-w-xl py-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-80">
                {demo.status}
              </p>
              <h3 className="font-serif-display mt-2 text-3xl leading-tight font-bold sm:text-4xl">
                {demo.headline}
              </h3>
              <p className="mt-3 text-sm opacity-90 sm:text-base">{demo.desc}</p>
            </div>
            <div className="relative z-10">
              <span
                style={{ backgroundColor: demo.accent, color: demo.bg }}
                className="inline-block rounded-lg px-4 py-2.5 text-xs font-bold"
              >
                Interactive Concept Ready
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface QuoteModalProps {
  open: boolean;
  preselect: string;
  services: ServiceDivision[];
  settings: SiteSettings;
  onClose: () => void;
}

export function QuoteModal({ open, preselect, services, settings, onClose }: QuoteModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const serviceOptions = Array.from(
    new Set([
      ...services.map((s) => s.title),
      'Wedding Website + Card',
      ...(preselect ? [preselect] : []),
    ])
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    const fd = new FormData(e.currentTarget);
    const payload = {
      name: String(fd.get('name') || ''),
      phone: String(fd.get('phone') || ''),
      email: String(fd.get('email') || ''),
      businessName: String(fd.get('businessName') || ''),
      preferredLanguage: String(fd.get('preferredLanguage') || 'English'),
      serviceCategory: String(fd.get('serviceCategory') || ''),
      budgetRange: String(fd.get('budgetRange') || ''),
      targetDate: String(fd.get('targetDate') || ''),
      referenceLink: String(fd.get('referenceLink') || ''),
      brief: String(fd.get('brief') || ''),
    };

    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        setErrorMsg(j.error || 'Could not submit enquiry.');
        setSubmitting(false);
        return;
      }
    } catch {
      // Allow WhatsApp summary fallback even if offline
    }

    const formatted = [
      `${settings.siteName} — Enquiry`,
      `Name: ${payload.name}`,
      `WhatsApp/Phone: ${payload.phone}`,
      payload.email ? `Email: ${payload.email}` : null,
      payload.businessName ? `Business/Event: ${payload.businessName}` : null,
      `Language: ${payload.preferredLanguage}`,
      `Category: ${payload.serviceCategory}`,
      `Budget: ${payload.budgetRange}`,
      payload.targetDate ? `Target Date: ${payload.targetDate}` : null,
      payload.referenceLink ? `Reference: ${payload.referenceLink}` : null,
      `Brief: ${payload.brief}`,
    ]
      .filter(Boolean)
      .join('\n');

    setSummary(formatted);
    setSubmitting(false);
  }

  function resetAndClose() {
    setSummary(null);
    setCopied(false);
    setErrorMsg('');
    onClose();
  }

  const waDigits = (settings.whatsappNumber || '94750274368').replace(/\D/g, '');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Request Quotation"
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/45 p-4 backdrop-blur-md sm:items-center"
    >
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[2rem] border border-neutral-200 bg-white p-7 shadow-2xl">
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-[#f1f0ee] text-neutral-700 hover:bg-neutral-200"
        >
          ✕
        </button>

        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#b15f2c]">
            Request Quotation
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-neutral-950">
            Tell us what you are building.
          </h2>
        </div>

        {!summary ? (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                name="name"
                required
                placeholder="Your Name *"
                className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
              />
              <input
                name="phone"
                required
                placeholder="WhatsApp / Phone *"
                className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="email"
                name="email"
                placeholder="Email (Optional)"
                className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
              />
              <input
                name="businessName"
                placeholder="Business / Event Name"
                className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                name="preferredLanguage"
                defaultValue="English"
                className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
              >
                <option value="English">English</option>
                <option value="Tamil (தமிழ்)">Tamil (தமிழ்)</option>
                <option value="Sinhala (සිංහල)">Sinhala (සිංහල)</option>
              </select>

              <select
                name="serviceCategory"
                defaultValue={preselect || serviceOptions[0]}
                className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
              >
                {serviceOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                name="budgetRange"
                defaultValue="LKR 15,000 – 30,000"
                className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
              >
                <option>LKR 2,500 – 10,000</option>
                <option>LKR 10,000 – 25,000</option>
                <option>LKR 15,000 – 30,000</option>
                <option>LKR 25,000 – 45,000</option>
                <option>LKR 45,000+</option>
                <option>Custom Quotation</option>
              </select>
              <input
                type="date"
                name="targetDate"
                title="Target Date (Optional)"
                className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
              />
            </div>

            <input
              type="url"
              name="referenceLink"
              placeholder="Reference Demo or URL (Optional)"
              className="w-full rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
            />

            <textarea
              name="brief"
              rows={3}
              required
              placeholder="Short Project Brief *"
              className="w-full resize-none rounded-xl border border-neutral-200 bg-[#f1f0ee]/60 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-500 focus:bg-white"
            />

            <label className="flex items-start gap-2 text-xs text-neutral-700">
              <input type="checkbox" required className="mt-0.5" />
              <span>I consent to be contacted via WhatsApp/Phone/Email regarding this enquiry.</span>
            </label>

            <p className="rounded-xl border border-[#e6decb] bg-[#faf7ef] p-2.5 text-xs text-neutral-700">
              Notice: Sending an enquiry does not confirm an order, booking, payment, or delivery date.
            </p>

            {errorMsg && <p className="text-xs font-semibold text-red-600">{errorMsg}</p>}

            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="text-xs text-neutral-500">{settings.phone} · Reply within 1 day</span>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-3 rounded-full bg-[#0a0a0a] py-1.5 pr-1.5 pl-5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60 whitespace-nowrap"
              >
                <span>{submitting ? 'Sending…' : 'Send Request'}</span>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#0a0a0a]">
                  ↗
                </span>
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
              Enquiry Saved & Ready to Send
            </div>
            <pre className="whitespace-pre-wrap rounded-xl border border-neutral-200 bg-[#f1f0ee] p-3.5 font-mono-tabular text-xs text-neutral-800">
              {summary}
            </pre>
            <div className="flex flex-wrap gap-2">
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(summary)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 rounded-full bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-5 py-2.5 text-center text-sm font-semibold text-[#0a0a0a] whitespace-nowrap"
              >
                Send on WhatsApp →
              </a>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(summary);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="rounded-full bg-[#0a0a0a] px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap"
              >
                {copied ? 'Copied ✓' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-full border border-neutral-300 px-5 py-2.5 text-sm font-medium text-neutral-800 whitespace-nowrap"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface NavOverlayProps {
  open: boolean;
  clockTime: string;
  settings: SiteSettings;
  onClose: () => void;
  onNavigate: (sectionId: string) => void;
  onOpenQuote: () => void;
}

export function NavOverlay({
  open,
  clockTime,
  settings,
  onClose,
  onNavigate,
  onOpenQuote,
}: NavOverlayProps) {
  if (!open) return null;
  const items = [
    { idx: '01', label: 'Home', id: 'home' },
    { idx: '02', label: 'Portfolio', id: 'works' },
    { idx: '03', label: 'Services', id: 'services' },
    { idx: '04', label: 'Wedding Studio', id: 'wedding' },
    { idx: '05', label: 'Pricing', id: 'pricing' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full navigation"
      className="fixed inset-0 z-[115] flex flex-col bg-[#0a0a0a] text-white"
    >
      <div className="mx-auto flex w-full max-w-[88rem] items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <svg width="20" height="20" viewBox="0 0 48 48" fill="#cf8047" aria-hidden="true">
            <path d="M24 2c2.2 13.8 7.9 19.6 22 22-14.1 2.4-19.8 8.2-22 22-2.2-13.8-7.9-19.6-22-22 14.1-2.4 19.8-8.2 22-22Z" />
          </svg>
          <span>{settings.siteName}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-white/10"
        >
          ✕ Close
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-[88rem] flex-1 flex-col justify-center px-5 sm:px-8">
        <ul className="flex flex-col gap-1">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(item.id);
                }}
                className="group flex items-baseline gap-4 py-1.5 text-left text-3xl font-semibold tracking-tight text-white/75 transition-colors hover:text-white sm:text-5xl"
              >
                <span className="font-mono-tabular text-base text-white/35 group-hover:text-[#cf8047]">
                  {item.idx}
                </span>
                <span>{item.label}</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQuote();
              }}
              className="group flex items-baseline gap-4 py-1.5 text-left text-3xl font-semibold tracking-tight text-white/75 transition-colors hover:text-white sm:text-5xl"
            >
              <span className="font-mono-tabular text-base text-white/35 group-hover:text-[#cf8047]">
                06
              </span>
              <span>Request Quotation</span>
            </button>
          </li>
        </ul>
      </div>

      <div className="mx-auto flex w-full max-w-[88rem] flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-6 text-xs uppercase tracking-wider text-white/50 sm:px-8">
        <span>
          Local time — {clockTime} · {settings.phone}
        </span>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenQuote();
          }}
          className="text-white/90 hover:text-[#e5c158]"
        >
          Start a project →
        </button>
      </div>
    </div>
  );
}

interface LegalModalProps {
  mode: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export function LegalModal({ mode, onClose }: LegalModalProps) {
  if (!mode) return null;
  const isPrivacy = mode === 'privacy';
  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/45 p-4 backdrop-blur-md sm:items-center"
    >
      <div className="relative w-full max-w-lg rounded-[2rem] border border-neutral-200 bg-white p-7 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-[#f1f0ee] text-neutral-700"
        >
          ✕
        </button>
        <h2 className="text-xl font-semibold text-neutral-950">
          {isPrivacy ? 'Privacy Notice' : 'Scope & Quotation Terms'}
        </h2>
        <p className="mt-3 text-sm text-neutral-700">
          {isPrivacy
            ? 'AAC Royal Art Creation collects enquiry details solely to review requirements and prepare custom quotations. Client photography and personal wedding details are never published without explicit authorization.'
            : 'All starter prices shown are LKR planning guides. Submitting an enquiry does not confirm an order, booking, payment, or delivery timeline until formal quotation approval.'}
        </p>
      </div>
    </div>
  );
}
