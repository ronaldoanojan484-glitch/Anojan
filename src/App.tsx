import { useEffect, useRef, useState } from 'react';
import { AdminVault } from './components/AdminVault.tsx';
import { HeroLiquidPortrait } from './components/HeroLiquidPortrait.tsx';
import {
  DemoModal,
  LegalModal,
  NavOverlay,
  QuoteModal,
  ServiceModal,
} from './components/Modals.tsx';
import { DEFAULT_SITE } from './data/defaultSite.ts';
import type {
  LangCode,
  PortfolioDemo,
  ServiceDivision,
  SiteContent,
} from './types.ts';
import { safeHref } from './utils/safeUrl.ts';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  let h = now.getHours();
  const mer = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  const time = `${h}:${String(now.getMinutes()).padStart(2, '0')}${mer}`;
  return { time };
}

export default function App() {
  const [site, setSite] = useState<SiteContent>(DEFAULT_SITE);
  const [lang, setLang] = useState<LangCode>('en');
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const [selectedService, setSelectedService] = useState<ServiceDivision | null>(null);
  const [selectedDemo, setSelectedDemo] = useState<PortfolioDemo | null>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quotePreselect, setQuotePreselect] = useState('');
  const [navOpen, setNavOpen] = useState(false);
  const [legalMode, setLegalMode] = useState<'privacy' | 'terms' | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  // Scroll-driven stats count-up
  const statsPanelRef = useRef<HTMLDivElement | null>(null);
  const [statsProgress, setStatsProgress] = useState(1);

  // 5-tap secret logo trigger for Master Admin Vault
  const logoTapsRef = useRef<number[]>([]);

  const { time: clockTime } = useClock();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/site');
        if (!res.ok) return;
        const data = (await res.json()) as { published?: SiteContent };
        if (active && data.published) {
          setSite(data.published);
          setLang(data.published.settings.defaultLanguage || 'en');
        }
      } catch {
        // use DEFAULT_SITE when offline
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.title = site.settings.metaTitle || site.settings.siteName;
    const root = document.documentElement;
    root.style.setProperty('--background', site.theme.background || '#ffffff');
    root.style.setProperty('--ink', site.theme.ink || '#0a0a0a');
    root.style.setProperty('--accent', site.theme.accent || '#b15f2c');
    root.style.setProperty('--gold', site.theme.gold || '#d4af37');
    root.style.setProperty('--surface', site.theme.surface || '#f1f0ee');
  }, [site]);

  useEffect(() => {
    const onScroll = () => {
      const panel = statsPanelRef.current;
      if (!panel) return;
      const rect = panel.getBoundingClientRect();
      const vh = window.innerHeight;
      const raw = (vh - rect.top) / Math.max(1, vh - (vh * 0.5 - rect.height * 0.5));
      setStatsProgress(Math.max(0, Math.min(1, raw)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  function handleLogoTap(scrollHome = true) {
    const now = Date.now();
    const recent = logoTapsRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    logoTapsRef.current = recent;
    if (recent.length >= 5) {
      logoTapsRef.current = [];
      setAdminOpen(true);
    } else if (scrollHome && recent.length === 1) {
      scrollToSection('home');
    }
  }

  function openQuote(preselect = '') {
    setSelectedService(null);
    setSelectedDemo(null);
    setNavOpen(false);
    setQuotePreselect(preselect);
    setQuoteOpen(true);
  }

  const dict = site.i18n[lang] || site.i18n.en;
  const isSectionVisible = (id: string) => {
    const item = site.sectionOrder.find((s) => s.id === id);
    return item ? item.visible !== false : true;
  };

  const categories = ['all', ...Array.from(new Set(site.demos.map((d) => d.cat)))];
  const filteredDemos =
    activeCategory === 'all' ? site.demos : site.demos.filter((d) => d.cat === activeCategory);
  const waDigits = (site.settings.whatsappNumber || '94750274368').replace(/\D/g, '');

  if (site.settings.maintenanceMode && !adminOpen) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0a0a0a] p-8 text-center text-white">
        <button
          type="button"
          onClick={() => handleLogoTap(false)}
          className="flex items-center gap-2.5 text-2xl font-semibold text-[#e5c158]"
        >
          <svg width="28" height="28" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
            <path d="M24 2c2.2 13.8 7.9 19.6 22 22-14.1 2.4-19.8 8.2-22 22-2.2-13.8-7.9-19.6-22-22 14.1-2.4 19.8-8.2 22-22Z" />
          </svg>
          <span>{site.settings.siteName}</span>
        </button>
        <h1 className="mt-6 text-3xl font-semibold">Studio Maintenance in Progress</h1>
        <p className="mt-3 max-w-md text-sm text-white/65">{site.settings.maintenanceMsg}</p>
        <AdminVault
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          onPublishedUpdate={(pub) => setSite(pub)}
          onPreviewDraft={(dr) => setSite(dr)}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-[#0a0a0a] focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>

      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-neutral-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[88rem] items-center justify-between gap-8 px-5 py-3 sm:px-8">
          {/* Zone 1: Brand Wordmark (5-tap secret Admin Vault trigger) */}
          <button
            type="button"
            onClick={() => handleLogoTap(true)}
            aria-label={site.settings.siteName}
            className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-neutral-950 whitespace-nowrap shrink-0 select-none"
          >
            <svg width="20" height="20" viewBox="0 0 48 48" fill="#b15f2c" aria-hidden="true">
              <path d="M24 2c2.2 13.8 7.9 19.6 22 22-14.1 2.4-19.8 8.2-22 22-2.2-13.8-7.9-19.6-22-22 14.1-2.4 19.8-8.2 22-22Z" />
            </svg>
            <span>{site.settings.siteName}</span>
          </button>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav aria-label="Primary Navigation" className="hidden items-center gap-6 text-sm font-medium text-neutral-700 lg:flex">
            <button
              type="button"
              onClick={() => scrollToSection('works')}
              className="hover:text-neutral-950 whitespace-nowrap shrink-0"
            >
              {dict.navPortfolio}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('services')}
              className="hover:text-neutral-950 whitespace-nowrap shrink-0"
            >
              {dict.navServices}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('wedding')}
              className="hover:text-neutral-950 whitespace-nowrap shrink-0"
            >
              {dict.navWedding}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="hover:text-neutral-950 whitespace-nowrap shrink-0"
            >
              {dict.navPricing}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className="hover:text-neutral-950 whitespace-nowrap shrink-0"
            >
              {dict.navAbout}
            </button>
          </nav>

          {/* Zone 3: Language Switcher & Menu Action */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Language switcher"
              className="inline-flex items-center rounded-xl border border-neutral-200 bg-[#f1f0ee] p-0.5"
            >
              {(
                [
                  ['en', 'EN'],
                  ['ta', 'தமிழ்'],
                  ['si', 'සිංහල'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded-lg px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    lang === code
                      ? 'bg-[#0a0a0a] text-[#e5c158]'
                      : 'text-neutral-700 hover:text-neutral-950'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Open menu"
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-900 hover:bg-neutral-50 whitespace-nowrap shrink-0"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main">
        {/* Hero with Attached Portrait Black & White -> Colour LiquidReveal */}
        {isSectionVisible('home') && (
          <HeroLiquidPortrait
            theme={site.theme}
            settings={site.settings}
            dict={dict}
            services={site.services}
            onRequestQuote={() => openQuote('')}
            onExploreServices={() => scrollToSection('services')}
            onSelectService={(svc) => setSelectedService(svc)}
            onScrollDown={() => scrollToSection('about')}
          />
        )}

        {/* About Studio */}
        {isSectionVisible('about') && (
          <section id="about" className="mx-auto max-w-[88rem] px-5 py-20 sm:px-8 lg:py-28">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
              <div className="flex flex-col justify-between gap-10">
                <p className="text-sm font-medium text-neutral-600">{dict.aboutEyebrow}</p>
                <div className="flex items-center gap-3 text-sm text-neutral-700">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                    <circle cx="12" cy="12" r="9.25" />
                    <path d="M12 2.75c2.6 2.3 4 5.8 4 9.25s-1.4 6.95-4 9.25c-2.6-2.3-4-5.8-4-9.25s1.4-6.95 4-9.25zM2.75 12h18.5" />
                  </svg>
                  <span className="max-w-xs">{dict.aboutBody}</span>
                </div>
              </div>

              <div className="flex flex-col gap-10">
                <h2 className="text-balance text-2xl font-medium tracking-tight leading-snug text-neutral-950 sm:text-3xl">
                  {dict.aboutFull}
                </h2>
                <div className="flex flex-wrap items-end justify-between gap-6 border-t border-neutral-200 pt-6">
                  <div>
                    <div className="mb-2 text-xs font-medium text-neutral-500">
                      Direct Contact & Register
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center rounded-full bg-[#b15f2c] px-4 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap"
                      >
                        WhatsApp {site.settings.phone}
                      </a>
                      <a
                        href={`mailto:${site.settings.email}`}
                        className="inline-flex h-9 items-center rounded-full bg-[#f1f0ee] px-4 text-xs font-semibold text-neutral-800 hover:bg-neutral-200 whitespace-nowrap"
                      >
                        Email Studio
                      </a>
                      <button
                        type="button"
                        onClick={() => scrollToSection('qr-register')}
                        className="inline-flex h-9 items-center rounded-full bg-[#f1f0ee] px-4 text-xs font-semibold text-neutral-800 hover:bg-neutral-200 whitespace-nowrap"
                      >
                        QR Links
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollToSection('pricing')}
                    className="inline-flex items-center gap-3 rounded-full border border-neutral-200 bg-white py-1.5 pr-1.5 pl-5 text-sm font-medium text-neutral-900 hover:bg-neutral-50 whitespace-nowrap"
                  >
                    <span>{dict.startingPrices}</span>
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-[#0a0a0a] text-white">
                      →
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Create Band */}
        <section className="mx-auto max-w-[88rem] px-5 py-6 sm:px-8">
          <ul className="flex flex-col gap-3 sm:flex-row sm:gap-4">
            <li className="flex-1">
              <div className="grid h-24 place-items-center rounded-full bg-[#f1f0ee] text-2xl font-medium text-neutral-900 sm:h-36 sm:text-4xl">
                Design
              </div>
            </li>
            <li className="flex-1">
              <div className="grid h-24 place-items-center rounded-full bg-gradient-to-br from-[#cf8047] to-[#97501f] text-2xl font-medium text-white sm:h-36 sm:text-4xl">
                Build
              </div>
            </li>
            <li className="flex-1">
              <div className="grid h-24 place-items-center rounded-full bg-[#0a0a0a] text-[#e5c158] sm:h-36">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </div>
            </li>
            <li className="flex-1">
              <div className="grid h-24 place-items-center rounded-full bg-[#f1f0ee]/60 text-2xl font-medium text-neutral-500 sm:h-36 sm:text-4xl">
                Grow
              </div>
            </li>
          </ul>
        </section>

        {/* Portfolio & Demo Register */}
        {isSectionVisible('works') && (
          <section id="works" className="mx-auto max-w-[88rem] px-5 py-16 sm:px-8 lg:py-20">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-medium text-neutral-600">{dict.worksEyebrow}</p>
              <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
                {dict.worksTitle}
              </h2>
              <p className="mt-3 text-sm text-neutral-600">{dict.worksSub}</p>
            </div>

            <div className="my-8 flex flex-wrap justify-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`rounded-full border px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeCategory === cat
                      ? 'border-[#0a0a0a] bg-[#0a0a0a] text-[#e5c158]'
                      : 'border-neutral-200 bg-[#f1f0ee] text-neutral-700 hover:bg-neutral-200/70'
                  }`}
                >
                  {cat === 'all' ? `All ${site.demos.length} Demos` : cat}
                </button>
              ))}
            </div>

            <ul className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {filteredDemos.map((d) => {
                const validUrl = safeHref(d.url);
                return (
                  <li key={d.id}>
                    <article
                      onClick={() => setSelectedDemo(d)}
                      className="group relative flex min-h-[21rem] cursor-pointer flex-col justify-between overflow-hidden rounded-[2rem] border border-white/10 bg-[#0a0a0a] p-7 text-white transition-all duration-300 hover:-translate-y-1.5 hover:border-[#d4af37]/55 sm:min-h-[24rem] sm:p-8"
                    >
                      {d.image && (
                        <>
                          <img
                            src={d.image}
                            alt={d.title}
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-500 group-hover:scale-105 group-hover:opacity-65"
                          />
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/35"
                          />
                        </>
                      )}

                      <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-medium tracking-wide text-white/80">
                        <span>
                          {d.cat} · {d.status}
                        </span>
                        <span className="grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/50 text-white backdrop-blur-sm transition-all duration-300 group-hover:rotate-45 group-hover:bg-[#d4af37] group-hover:text-[#0a0a0a]">
                          ↗
                        </span>
                      </div>

                      <div className="relative z-10 mt-10">
                        <h3 className="text-2xl font-medium tracking-tight text-white">
                          {d.title}
                        </h3>
                        <p className="mt-2 max-w-md text-sm text-white/80">{d.desc}</p>
                        <div className="mt-5 flex flex-wrap items-center gap-4 text-xs font-medium">
                          <span className="text-white underline-offset-4 group-hover:underline">
                            Preview Demo
                          </span>
                          {validUrl && (
                            <a
                              href={validUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-[#e5c158] hover:underline"
                            >
                              Live URL ↗
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Six Service Divisions */}
        {isSectionVisible('services') && (
          <section id="services" className="mx-auto max-w-[88rem] px-5 py-16 sm:px-8">
            <p className="text-sm font-medium text-neutral-600">{dict.servicesEyebrow}</p>
            <h2 className="mt-2 mb-10 max-w-md text-balance text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
              {dict.servicesTitle}
            </h2>

            <ul>
              {site.services.map((sv, idx) => (
                <li key={sv.id} className={idx > 0 ? 'border-t border-neutral-200' : ''}>
                  <button
                    type="button"
                    onClick={() => setSelectedService(sv)}
                    className="group flex w-full items-center gap-4 rounded-2xl px-4 py-6 text-left transition-all duration-200 hover:bg-[#f1f0ee] hover:pl-7 sm:gap-6 sm:px-6 sm:py-8"
                  >
                    <span className="w-8 font-mono-tabular text-sm font-semibold text-neutral-400">
                      {sv.idx}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xl font-medium tracking-tight text-neutral-950 sm:text-2xl">
                        {sv.title}
                      </h3>
                      <p className="mt-1 text-sm text-neutral-600">{sv.short}</p>
                    </div>
                    <span className="hidden font-mono-tabular text-sm font-semibold text-[#b15f2c] sm:inline whitespace-nowrap">
                      {sv.price}
                    </span>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#0a0a0a] text-white transition-transform duration-200 group-hover:translate-x-1 group-hover:bg-[#b15f2c] sm:h-12 sm:w-12">
                      ↗
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Wedding Studio */}
        {isSectionVisible('wedding') && (
          <section id="wedding" className="mx-auto max-w-[88rem] px-5 py-12 sm:px-8">
            <div className="grid grid-cols-1 items-center gap-8 rounded-[2rem] border border-[#e6decb] bg-[#f7f4ec] p-6 sm:p-10 lg:grid-cols-2 lg:p-14">
              <div>
                <p className="text-sm font-medium text-[#b15f2c]">{dict.wedEyebrow}</p>
                <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
                  {dict.wedTitle}
                </h2>
                <p className="mt-3 text-sm text-neutral-700 sm:text-base">{dict.wedSub}</p>
                <p className="mt-3 text-xs font-semibold text-[#b15f2c]">{dict.wedPrivacy}</p>

                <button
                  type="button"
                  onClick={() => openQuote('Wedding Website + Card')}
                  className="mt-6 inline-flex items-center gap-3 rounded-full bg-[#0a0a0a] py-1.5 pr-1.5 pl-6 text-sm font-medium text-white hover:bg-neutral-800 whitespace-nowrap"
                >
                  <span>{dict.planWeddingBtn}</span>
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#0a0a0a]">
                    →
                  </span>
                </button>
              </div>

              <div className="space-y-3">
                <div className="overflow-hidden rounded-2xl border border-[#e6decb]">
                  <img
                    src="/src/assets/images/demo_wedding_luxury_1796213447606.jpg"
                    alt="Luxury black and antique gold wedding invitation showcase"
                    referrerPolicy="no-referrer"
                    className="h-52 w-full object-cover"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  [
                    'Couple Websites',
                    'Event schedule, live countdown, photo gallery, Google Maps directions & RSVP form.',
                  ],
                  [
                    'Digital Invitations',
                    'Static, animated, scroll-story & video cards tailored cleanly for phone viewing.',
                  ],
                  [
                    '3-Language Editions',
                    'Authentic Tamil, Sinhala & English wording with floral or photo-led themes.',
                  ],
                  [
                    'QR & Print Ready',
                    'Verified QR code output paired with short shareable guest links.',
                  ],
                ].map(([title, desc]) => (
                  <div
                    key={title}
                    className="rounded-2xl border border-neutral-200 bg-white p-5"
                  >
                    <h3 className="text-sm font-semibold text-neutral-950">{title}</h3>
                    <p className="mt-1.5 text-xs text-neutral-600">{desc}</p>
                  </div>
                ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Pricing Tiers */}
        {isSectionVisible('pricing') && (
          <section id="pricing" className="mx-auto max-w-[88rem] px-5 py-16 sm:px-8">
            <p className="text-sm font-medium text-neutral-600">{dict.pricingEyebrow}</p>
            <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
              {dict.pricingTitle}
            </h2>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {site.packages.map((pkg) => (
                <div
                  key={pkg.name}
                  className={`flex flex-col justify-between rounded-2xl border p-5 ${
                    pkg.featured
                      ? 'border-[#d4af37]/60 bg-[#0a0a0a] text-white'
                      : 'border-neutral-200 bg-[#f1f0ee] text-neutral-950'
                  }`}
                >
                  <div>
                    <h3 className="text-sm font-semibold">{pkg.name}</h3>
                    <div
                      className={`mt-2 font-mono-tabular text-lg font-bold ${
                        pkg.featured ? 'text-[#e5c158]' : 'text-[#b15f2c]'
                      }`}
                    >
                      {pkg.price}
                    </div>
                    <p className="mt-2 text-xs opacity-80">{pkg.desc}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openQuote(pkg.name)}
                    className={`mt-5 w-full rounded-full py-2.5 text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap ${
                      pkg.featured
                        ? 'bg-gradient-to-r from-[#d4af37] to-[#a67c1e] text-[#0a0a0a]'
                        : 'bg-[#0a0a0a] text-white'
                    }`}
                  >
                    Select Tier
                  </button>
                </div>
              ))}
            </div>

            <p className="mt-6 rounded-xl border border-[#e6decb] bg-[#faf7ef] px-5 py-3.5 text-xs text-neutral-700">
              {dict.pricingNote}
            </p>
          </section>
        )}

        {/* QR Register */}
        {isSectionVisible('qr-register') && (
          <section id="qr-register" className="mx-auto max-w-[88rem] px-5 py-12 sm:px-8">
            <p className="text-sm font-medium text-neutral-600">{dict.qrEyebrow}</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-neutral-950 sm:text-3xl">
              {dict.qrTitle}
            </h2>

            <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
              {site.qrList.map((q) => {
                const validQrUrl = safeHref(q.url);
                return (
                  <div
                    key={q.title}
                    className="flex items-center gap-4 rounded-2xl border border-neutral-200 bg-[#f1f0ee] p-4"
                  >
                    <div
                      className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl border text-xs font-bold ${
                        q.crown
                          ? 'border-[#d4af37]/50 bg-[#0a0a0a] text-[#e5c158]'
                          : 'border-neutral-200 bg-white text-neutral-950'
                      }`}
                    >
                      {q.badge}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-neutral-950">{q.title}</h3>
                      {validQrUrl ? (
                        <a
                          href={validQrUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block truncate font-mono-tabular text-xs text-[#b15f2c] hover:underline"
                        >
                          {validQrUrl}
                        </a>
                      ) : (
                        <span className="text-xs text-neutral-500">Verification pending</span>
                      )}
                      <p className="mt-1 text-xs text-neutral-600">{q.note}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 text-xs text-neutral-600">
              QR Quality Checklist: Scan final exported artwork from a second phone; test destination on Wi-Fi and mobile data; preserve quiet zone; avoid patterned overlays; print a human-readable URL beside the QR.
            </p>
          </section>
        )}

        {/* Stats & Customer Journey */}
        {isSectionVisible('process') && (
          <section id="process" className="mx-auto max-w-[88rem] px-5 py-12 sm:px-8">
            <div
              ref={statsPanelRef}
              className="rounded-[2rem] bg-[#0a0a0a] p-8 text-white sm:p-14"
            >
              <p className="text-sm font-medium text-white/70">{dict.statsEyebrow}</p>
              <h2 className="mt-3 max-w-xl text-balance text-3xl font-medium tracking-tight sm:text-4xl">
                {dict.statsTitle}
              </h2>

              <div className="mt-7 flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-xs text-white/80">
                <span>1. Choose Service</span>
                <span aria-hidden="true">→</span>
                <span>2. Inspect Demo & Starting Price</span>
                <span aria-hidden="true">→</span>
                <span>3. Submit Enquiry</span>
                <span aria-hidden="true">→</span>
                <span>4. Custom Quotation & Approval</span>
                <span aria-hidden="true">→</span>
                <span>5. Design, Build & QA</span>
                <span aria-hidden="true">→</span>
                <span>6. Launch & Support</span>
              </div>

              <ul className="mt-10 grid grid-cols-2 gap-8 lg:grid-cols-4">
                {site.stats.map((st) => {
                  const shown = Math.round(statsProgress * Number(st.value || 0));
                  return (
                    <li key={st.label}>
                      <div className="tabular-nums text-5xl font-semibold tracking-tight sm:text-6xl">
                        {shown}
                        {st.suffix}
                      </div>
                      <p className="mt-2 text-sm text-white/65">{st.label}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        )}

        {/* Custom Admin Sections */}
        {site.customSections
          .filter((cs) => cs.visible !== false)
          .map((cs) => (
            <section key={cs.id} className="mx-auto max-w-[88rem] px-5 pb-12 sm:px-8">
              <div
                className={`rounded-[2rem] p-8 sm:p-10 ${
                  cs.dark
                    ? 'bg-[#0a0a0a] text-white'
                    : 'border border-neutral-200 bg-[#f1f0ee] text-neutral-950'
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wider opacity-70">
                  {cs.eyebrow || 'Studio Update'}
                </p>
                <h2 className="mt-2 text-2xl font-semibold sm:text-3xl">{cs.title}</h2>
                <p className="mt-3 max-w-2xl text-sm opacity-85 sm:text-base">{cs.body}</p>
                {cs.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => openQuote(cs.title)}
                    className={`mt-5 rounded-full px-6 py-2.5 text-sm font-semibold ${
                      cs.dark
                        ? 'bg-gradient-to-r from-[#d4af37] to-[#a67c1e] text-[#0a0a0a]'
                        : 'bg-[#0a0a0a] text-white'
                    }`}
                  >
                    {cs.ctaLabel}
                  </button>
                )}
              </div>
            </section>
          ))}

        {/* FAQ */}
        {isSectionVisible('faq') && (
          <section id="faq" className="mx-auto max-w-4xl px-5 py-16 sm:px-8">
            <p className="text-sm font-medium text-neutral-600">FAQ</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950">
              {dict.faqTitle}
            </h2>
            <div className="mt-7 space-y-3">
              {site.faqs.map((f, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={f.q}
                    className="overflow-hidden rounded-2xl border border-neutral-200 bg-[#f1f0ee]"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-neutral-950"
                    >
                      <span>{f.q}</span>
                      <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && (
                      <div className="border-t border-neutral-200/70 px-5 py-4 text-sm text-neutral-700">
                        {f.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="rounded-t-[2rem] bg-[#0a0a0a] text-white">
        <div className="mx-auto max-w-[88rem] px-5 pt-16 pb-10 sm:px-8">
          <div className="flex flex-col gap-6 border-b border-white/10 pb-12">
            <h2 className="max-w-xl text-balance text-3xl font-semibold tracking-tight leading-tight sm:text-4xl">
              {dict.footerTagline}
            </h2>
            <div>
              <button
                type="button"
                onClick={() => openQuote('')}
                className="inline-flex items-center gap-3 rounded-full bg-[#f1f0ee] py-1.5 pr-1.5 pl-6 text-sm font-medium text-neutral-950 hover:bg-white whitespace-nowrap"
              >
                <span>{dict.requestQuote}</span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0a0a0a] text-white">
                  ↗
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-10 py-12 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2 text-lg font-semibold text-[#e5c158]">
                <svg width="20" height="20" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
                  <path d="M24 2c2.2 13.8 7.9 19.6 22 22-14.1 2.4-19.8 8.2-22 22-2.2-13.8-7.9-19.6-22-22 14.1-2.4 19.8-8.2 22-22Z" />
                </svg>
                <span>{site.settings.siteName}</span>
              </div>
              <p className="mt-3 max-w-xs text-sm text-white/60">
                Reliable Long-Term Support across English, Tamil & Sinhala.
              </p>
            </div>

            <div>
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/45">
                {dict.navHeading}
              </div>
              <div className="flex flex-col items-start gap-2 text-sm text-white/75">
                <button type="button" onClick={() => scrollToSection('services')} className="hover:text-white">
                  Services
                </button>
                <button type="button" onClick={() => scrollToSection('works')} className="hover:text-white">
                  Portfolio
                </button>
                <button type="button" onClick={() => scrollToSection('wedding')} className="hover:text-white">
                  Wedding Studio
                </button>
                <button type="button" onClick={() => scrollToSection('pricing')} className="hover:text-white">
                  Pricing
                </button>
              </div>
            </div>

            <div>
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/45">
                {dict.contactHeading}
              </div>
              <div className="flex flex-col items-start gap-2 text-sm text-white/75">
                <a href={`mailto:${site.settings.email}`} className="hover:text-white">
                  {site.settings.email}
                </a>
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  WhatsApp / Call: {site.settings.phone}
                </a>
                <span>{site.settings.location}</span>
              </div>
            </div>

            <div>
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/45">
                Legal
              </div>
              <div className="flex flex-col items-start gap-2 text-sm text-[#e5c158]">
                <button type="button" onClick={() => setLegalMode('privacy')} className="hover:underline">
                  Privacy Notice
                </button>
                <button type="button" onClick={() => setLegalMode('terms')} className="hover:underline">
                  Scope Terms
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-4 border-t border-white/10 pt-6 text-xs text-white/45">
            <span>© 2026 {site.settings.siteName}. All rights reserved.</span>
            <span>Local time — {clockTime}</span>
          </div>
        </div>
      </footer>

      {/* Modals & Master Admin Vault */}
      <NavOverlay
        open={navOpen}
        clockTime={clockTime}
        settings={site.settings}
        onClose={() => setNavOpen(false)}
        onNavigate={scrollToSection}
        onOpenQuote={() => openQuote('')}
      />

      <ServiceModal
        service={selectedService}
        onClose={() => setSelectedService(null)}
        onRequestQuote={(title) => openQuote(title)}
      />

      <DemoModal
        demo={selectedDemo}
        onClose={() => setSelectedDemo(null)}
        onRequestStyle={(title) => openQuote(title)}
      />

      <QuoteModal
        open={quoteOpen}
        preselect={quotePreselect}
        services={site.services}
        settings={site.settings}
        onClose={() => setQuoteOpen(false)}
      />

      <LegalModal mode={legalMode} onClose={() => setLegalMode(null)} />

      <AdminVault
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        onPublishedUpdate={(pub) => setSite(pub)}
        onPreviewDraft={(dr) => setSite(dr)}
      />
    </div>
  );
}
