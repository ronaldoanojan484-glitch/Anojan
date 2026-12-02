export type LangCode = 'en' | 'ta' | 'si';

export interface SiteSettings {
  siteName: string;
  watermark: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  aeoSchema: string;
  geoRegion: string;
  analyticsId: string;
  domain: string;
  defaultLanguage: LangCode;
  currency: string;
  email: string;
  phone: string;
  whatsappNumber: string;
  location: string;
  maintenanceMode: boolean;
  maintenanceMsg: string;
}

export interface SiteTheme {
  background: string;
  ink: string;
  accent: string;
  gold: string;
  surface: string;
  heroFocalY: number;
  heroBaseImage: string;
  heroRevealImage: string;
}

export interface SectionOrderItem {
  id: string;
  label: string;
  visible: boolean;
}

export interface CustomSection {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  ctaLabel: string;
  dark: boolean;
  visible: boolean;
}

export interface ServiceDivision {
  id: string;
  idx: string;
  title: string;
  price: string;
  short: string;
  sub: string;
  inc: string[];
  del: string[];
  note: string;
}

export interface PortfolioDemo {
  id: string;
  title: string;
  cat: string;
  status: string;
  url: string;
  image?: string;
  desc: string;
  bg: string;
  fg: string;
  accent: string;
  headline: string;
}

export interface PricingTier {
  name: string;
  price: string;
  desc: string;
  featured: boolean;
}

export interface QrEntry {
  badge: string;
  crown: boolean;
  title: string;
  url: string;
  note: string;
}

export interface StatItem {
  value: number;
  suffix: string;
  label: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface I18nDict {
  navHome: string;
  navServices: string;
  navPortfolio: string;
  navWedding: string;
  navPricing: string;
  navAbout: string;
  navContact: string;
  requestQuote: string;
  exploreServices: string;
  allDivisions: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSub: string;
  heroNote: string;
  aboutEyebrow: string;
  aboutFull: string;
  aboutBody: string;
  startingPrices: string;
  servicesEyebrow: string;
  servicesTitle: string;
  worksEyebrow: string;
  worksTitle: string;
  worksSub: string;
  wedEyebrow: string;
  wedTitle: string;
  wedSub: string;
  wedPrivacy: string;
  planWeddingBtn: string;
  pricingEyebrow: string;
  pricingTitle: string;
  pricingNote: string;
  qrEyebrow: string;
  qrTitle: string;
  statsEyebrow: string;
  statsTitle: string;
  faqTitle: string;
  footerTagline: string;
  navHeading: string;
  contactHeading: string;
}

export interface SiteContent {
  settings: SiteSettings;
  theme: SiteTheme;
  sectionOrder: SectionOrderItem[];
  customSections: CustomSection[];
  i18n: Record<LangCode, I18nDict>;
  services: ServiceDivision[];
  demos: PortfolioDemo[];
  packages: PricingTier[];
  qrList: QrEntry[];
  stats: StatItem[];
  faqs: FaqItem[];
}

export interface SiteVersion {
  id: string;
  label: string;
  createdAt: string;
  snapshot: SiteContent;
}

export interface SiteDb {
  draft: SiteContent;
  published: SiteContent;
  versions: SiteVersion[];
}

export interface EnquiryItem {
  id: string;
  name: string;
  phone: string;
  email?: string;
  businessName?: string;
  preferredLanguage: string;
  serviceCategory: string;
  budgetRange: string;
  targetDate?: string;
  referenceLink?: string;
  brief: string;
  status: 'new' | 'quoted' | 'archived';
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  detail: string;
  timestamp: string;
}

export interface MediaAsset {
  name: string;
  url: string;
  size: number;
  builtIn?: boolean;
}

export interface AdminStateResponse {
  db: SiteDb | null;
  enquiries: EnquiryItem[];
  audit: AuditEntry[];
  media: MediaAsset[];
  storageBytes: number;
  activeSessions: number;
  aiConfig: {
    provider: 'gemini' | 'openai' | 'claude';
    model: string;
    maskedKeys: Record<string, string>;
  };
}
