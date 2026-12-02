import { useEffect, useState, type ChangeEvent } from 'react';
import type { AdminStateResponse, SiteContent, SiteDb } from '../types.ts';

interface AdminVaultProps {
  open: boolean;
  onClose: () => void;
  onPublishedUpdate: (published: SiteContent) => void;
  onPreviewDraft: (draft: SiteContent) => void;
}

type AdminTab =
  | 'dashboard'
  | 'editor'
  | 'sections'
  | 'catalog'
  | 'media'
  | 'enquiries'
  | 'settings'
  | 'ai'
  | 'security';

export function AdminVault({ open, onClose, onPublishedUpdate, onPreviewDraft }: AdminVaultProps) {
  // Token kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(true);
  const [envControlled, setEnvControlled] = useState(false);
  const [pin, setPin] = useState('');
  const [authMode, setAuthMode] = useState<'pin' | 'recover' | 'recoveryKeyIssued'>('pin');
  const [authError, setAuthError] = useState('');
  const [authSubtitle, setAuthSubtitle] = useState('Enter Numeric Security PIN');
  const [issuedRecoveryKey, setIssuedRecoveryKey] = useState('');
  const [recoverKey, setRecoverKey] = useState('');
  const [recoverNewPin, setRecoverNewPin] = useState('');

  const [adminState, setAdminState] = useState<AdminStateResponse | null>(null);
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [statusLabel, setStatusLabel] = useState('Connected to Backend');

  // AI tab state
  const [aiProvider, setAiProvider] = useState<'gemini' | 'openai' | 'claude'>('gemini');
  const [aiModel, setAiModel] = useState('gemini-2.5-flash');
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResult, setAiResult] = useState('');

  // Security tab state
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinChgMsg, setPinChgMsg] = useState('');

  async function apiFetch(url: string, init: RequestInit = {}, overrideToken?: string) {
    const tok = overrideToken ?? token;
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string> | undefined),
    };
    if (tok) headers['Authorization'] = `Bearer ${tok}`;
    if (init.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(url, { ...init, headers });
  }

  async function loadWorkspace(overrideToken?: string) {
    const res = await apiFetch('/api/admin/state', {}, overrideToken);
    if (!res.ok) {
      setToken(null);
      setAdminState(null);
      return;
    }
    const data = (await res.json()) as AdminStateResponse;
    setAdminState(data);
    if (data.db?.draft) setDraft(structuredClone(data.db.draft));
    setAiProvider(data.aiConfig.provider);
    setAiModel(data.aiConfig.model);
  }

  useEffect(() => {
    if (!open) return;
    setPin('');
    setAuthError('');
    setAuthMode('pin');
    (async () => {
      try {
        const res = await apiFetch('/api/admin/status');
        const st = (await res.json()) as {
          initialized: boolean;
          authenticated: boolean;
          lockedUntil: number | null;
          envControlled: boolean;
        };
        setInitialized(st.initialized);
        setEnvControlled(st.envControlled);
        if (st.authenticated && token) {
          await loadWorkspace();
          return;
        }
        setAuthSubtitle(
          st.initialized
            ? 'Enter Numeric Security PIN'
            : 'First-Time Setup: Create Owner Numeric PIN (4–12 digits)'
        );
        if (st.lockedUntil) {
          setAuthError('Temporarily locked due to failed attempts.');
        }
      } catch {
        setAuthSubtitle('Backend Offline');
        setAuthError('Unable to reach admin backend.');
      }
    })();
  }, [open]);

  if (!open) return null;

  async function submitPin() {
    if (!/^\d{4,12}$/.test(pin)) {
      setAuthError('Enter 4 to 12 numeric digits.');
      return;
    }
    setAuthError('Verifying…');
    try {
      const endpoint = initialized ? '/api/admin/login' : '/api/admin/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = (await res.json()) as {
        token?: string;
        recoveryKey?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
        setPin('');
        return;
      }
      setToken(data.token);
      setPin('');
      setAuthError('');
      if (data.recoveryKey) {
        setIssuedRecoveryKey(data.recoveryKey);
        setAuthMode('recoveryKeyIssued');
        return;
      }
      await loadWorkspace(data.token);
    } catch {
      setAuthError('Backend unreachable.');
    }
  }

  async function submitRecovery() {
    setAuthError('');
    const res = await fetch('/api/admin/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryKey: recoverKey, newPin: recoverNewPin }),
    });
    const data = (await res.json()) as { newRecoveryKey?: string; error?: string };
    if (!res.ok || !data.newRecoveryKey) {
      setAuthError(data.error || 'Recovery failed.');
      return;
    }
    setIssuedRecoveryKey(data.newRecoveryKey);
    setRecoverKey('');
    setRecoverNewPin('');
    setAuthMode('recoveryKeyIssued');
  }

  function mutateDraft(updater: (copy: SiteContent) => void) {
    if (!draft) return;
    setUndoStack((prev) => [...prev.slice(-19), JSON.stringify(draft)]);
    const next = structuredClone(draft);
    updater(next);
    setDraft(next);
    setStatusLabel('Draft modified (unsaved)');
  }

  async function saveDraft(silent = false) {
    if (!draft) return;
    const res = await apiFetch('/api/admin/draft', {
      method: 'PUT',
      body: JSON.stringify({ draft, silent }),
    });
    if (res.ok) {
      setStatusLabel(`Draft saved · ${new Date().toLocaleTimeString()}`);
      if (!silent) await loadWorkspace();
    }
  }

  async function publishLive() {
    if (!draft) return;
    const res = await apiFetch('/api/admin/publish', {
      method: 'POST',
      body: JSON.stringify({ content: draft }),
    });
    if (res.ok) {
      const data = (await res.json()) as { db: SiteDb };
      onPublishedUpdate(data.db.published);
      setStatusLabel(`Published Live ✓ · ${new Date().toLocaleTimeString()}`);
      await loadWorkspace();
    }
  }

  async function handleLogout() {
    await apiFetch('/api/admin/logout', { method: 'POST' });
    setToken(null);
    setAdminState(null);
    onClose();
  }

  async function handleMediaUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const res = await apiFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, dataUrl: reader.result }),
      });
      if (res.ok) await loadWorkspace();
    };
    reader.readAsDataURL(file);
  }

  // Render PIN Vault Screen if not authenticated in workspace
  if (!adminState || !draft) {
    const dotCount = Math.max(4, Math.min(12, pin.length || 4));
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '→'];

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Master Admin Vault"
        className="fixed inset-0 z-[150] flex items-center justify-center bg-black/95 p-4 text-[#f5f2eb] backdrop-blur-lg"
      >
        <div className="w-full max-w-sm rounded-3xl border border-[#d4af37]/45 bg-gradient-to-br from-[#131318] to-[#08080a] p-7 text-center shadow-2xl">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-[#e5c158]">
            <svg width="18" height="18" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
              <path d="M24 2c2.2 13.8 7.9 19.6 22 22-14.1 2.4-19.8 8.2-22 22-2.2-13.8-7.9-19.6-22-22 14.1-2.4 19.8-8.2 22-22Z" />
            </svg>
            <span>MASTER ADMIN VAULT</span>
          </div>
          <p className="mt-1.5 text-xs text-zinc-400">{authSubtitle}</p>

          {authMode === 'pin' && (
            <div className="mt-4">
              <div className="my-4 flex justify-center gap-2">
                {Array.from({ length: dotCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-3 w-3 rounded-full border ${
                      idx < pin.length
                        ? 'border-[#d4af37] bg-[#d4af37] shadow-[0_0_10px_rgba(212,175,55,0.6)]'
                        : 'border-[#d4af37]/50'
                    }`}
                  />
                ))}
              </div>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={12}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitPin();
                }}
                placeholder="••••"
                autoComplete="off"
                className="w-full rounded-xl border border-white/15 bg-[#09090c] px-4 py-2.5 text-center text-lg tracking-[0.35em] text-white outline-none focus:border-[#d4af37]"
              />
              <div className="mt-3 grid grid-cols-3 gap-2">
                {keys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      if (k === '⌫') setPin((p) => p.slice(0, -1));
                      else if (k === '→') submitPin();
                      else if (pin.length < 12) setPin((p) => p + k);
                    }}
                    className="h-12 rounded-xl border border-white/10 bg-white/5 text-base font-semibold text-white hover:border-[#d4af37]/60 hover:bg-[#d4af37]/15 hover:text-[#e5c158]"
                  >
                    {k}
                  </button>
                ))}
              </div>
              <p className="mt-3 min-h-[1.1rem] text-xs text-red-300">{authError}</p>
              <div className="mt-2 flex justify-between text-xs">
                {!envControlled && initialized ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthMode('recover');
                    }}
                    className="text-[#e5c158] hover:underline"
                  >
                    Owner Recovery
                  </button>
                ) : (
                  <span />
                )}
                <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white">
                  Exit Vault
                </button>
              </div>
            </div>
          )}

          {authMode === 'recover' && (
            <div className="mt-5 text-left">
              <label className="text-xs text-zinc-400">Owner Recovery Key</label>
              <input
                type="text"
                value={recoverKey}
                onChange={(e) => setRecoverKey(e.target.value)}
                placeholder="AAC-..."
                className="mt-1 mb-3 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white outline-none focus:border-[#d4af37]"
              />
              <label className="text-xs text-zinc-400">New Numeric PIN (4–12 digits)</label>
              <input
                type="password"
                inputMode="numeric"
                value={recoverNewPin}
                onChange={(e) => setRecoverNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="New numeric PIN"
                className="mt-1 mb-3 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white outline-none focus:border-[#d4af37]"
              />
              {authError && <p className="mb-2 text-xs text-red-300">{authError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={submitRecovery}
                  className="flex-1 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#a67c1e] py-2 text-xs font-bold text-[#0a0a0a]"
                >
                  Reset PIN
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('pin')}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white"
                >
                  Back
                </button>
              </div>
            </div>
          )}

          {authMode === 'recoveryKeyIssued' && (
            <div className="mt-5 rounded-2xl border border-[#d4af37] bg-[#17171d] p-4 text-left">
              <strong className="text-xs text-[#e5c158]">
                Save Your One-Time Owner Recovery Key:
              </strong>
              <pre className="mt-2 break-all font-mono-tabular text-xs text-white">
                {issuedRecoveryKey}
              </pre>
              <button
                type="button"
                onClick={() => {
                  if (token) {
                    loadWorkspace(token);
                  } else {
                    setAuthMode('pin');
                    setAuthSubtitle('Sign in with your new PIN');
                  }
                }}
                className="mt-3 w-full rounded-xl bg-gradient-to-r from-[#d4af37] to-[#a67c1e] py-2.5 text-xs font-bold text-[#0a0a0a]"
              >
                Continue →
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'editor', label: 'Site & Theme Editor' },
    { id: 'sections', label: 'Sections & Custom Blocks' },
    { id: 'catalog', label: 'Demos, Pricing & QR' },
    { id: 'media', label: 'Media & Portrait Framing' },
    { id: 'enquiries', label: `Enquiries (${adminState.enquiries.length})` },
    { id: 'settings', label: 'Settings & SEO' },
    { id: 'ai', label: 'AI Studio Assistant' },
    { id: 'security', label: 'Security & Backups' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AAC Royal Master Control"
      className="fixed inset-0 z-[150] flex flex-col bg-[#08080a] text-[#f5f2eb]"
    >
      {/* Topbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d4af37]/25 bg-[#0d0d11] px-5 py-3">
        <div className="flex items-center gap-2.5">
          <svg width="20" height="20" viewBox="0 0 48 48" fill="#e5c158" aria-hidden="true">
            <path d="M24 2c2.2 13.8 7.9 19.6 22 22-14.1 2.4-19.8 8.2-22 22-2.2-13.8-7.9-19.6-22-22 14.1-2.4 19.8-8.2 22-22Z" />
          </svg>
          <div>
            <div className="text-sm font-bold text-[#e5c158]">AAC ROYAL MASTER CONTROL</div>
            <div className="text-xs text-zinc-400">{statusLabel}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={() => {
              const last = undoStack[undoStack.length - 1];
              if (!last) return;
              setUndoStack((prev) => prev.slice(0, -1));
              setDraft(JSON.parse(last) as SiteContent);
            }}
            className="rounded-lg border border-white/15 bg-[#1a1a22] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
          >
            ↺ Undo
          </button>
          <button
            type="button"
            onClick={() => saveDraft(false)}
            className="rounded-lg border border-white/15 bg-[#1a1a22] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#24242f]"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={publishLive}
            className="rounded-lg bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-3.5 py-1.5 text-xs font-bold text-[#0a0a0a]"
          >
            Publish Live ✓
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-red-400/45 bg-[#1a1a22] px-3 py-1.5 text-xs font-semibold text-red-300"
          >
            Lock & Exit
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[15.5rem_1fr]">
        <aside className="flex flex-wrap gap-1 border-b border-white/10 bg-[#0b0b0e] p-3 lg:flex-col lg:flex-nowrap lg:overflow-y-auto lg:border-r lg:border-b-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl px-3.5 py-2.5 text-left text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === t.id
                  ? 'border border-[#d4af37]/40 bg-gradient-to-r from-[#d4af37]/20 to-transparent text-[#e5c158]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </aside>

        <section className="overflow-y-auto p-5 sm:p-7">
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#e5c158]">Studio Dashboard</h2>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-[#111116] p-4">
                  <div className="text-xs text-zinc-400">Divisions</div>
                  <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#e5c158]">
                    {draft.services.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#111116] p-4">
                  <div className="text-xs text-zinc-400">Portfolio Demos</div>
                  <div className="mt-1 font-mono-tabular text-2xl font-bold">
                    {draft.demos.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#111116] p-4">
                  <div className="text-xs text-zinc-400">Media Assets</div>
                  <div className="mt-1 font-mono-tabular text-2xl font-bold">
                    {adminState.media.length}{' '}
                    <span className="text-xs font-normal text-zinc-400">
                      ({Math.round((adminState.storageBytes || 0) / 1024)} KB)
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#111116] p-4">
                  <div className="text-xs text-zinc-400">Enquiries</div>
                  <div className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
                    {adminState.enquiries.length}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <h3 className="mb-3 text-sm font-semibold text-[#e5c158]">Recent Activity Log</h3>
                <div className="space-y-2">
                  {adminState.audit.slice(0, 12).map((a) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap justify-between gap-2 border-b border-white/5 pb-2 text-xs"
                    >
                      <span>
                        <strong className="text-[#e5c158]">{a.action}</strong> — {a.detail}
                      </span>
                      <span className="text-zinc-500">
                        {new Date(a.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'editor' && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#e5c158]">
                Full Website & Theme Editor (English)
              </h2>
              <div className="grid gap-4 rounded-2xl border border-white/10 bg-[#111116] p-5 md:grid-cols-2">
                <div>
                  <label className="text-xs text-zinc-400">Hero Eyebrow</label>
                  <input
                    value={draft.i18n.en.heroEyebrow}
                    onChange={(e) =>
                      mutateDraft((c) => {
                        c.i18n.en.heroEyebrow = e.target.value;
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Hero Heading</label>
                  <input
                    value={draft.i18n.en.heroTitle}
                    onChange={(e) =>
                      mutateDraft((c) => {
                        c.i18n.en.heroTitle = e.target.value;
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Hero Subtext</label>
                  <input
                    value={draft.i18n.en.heroSub}
                    onChange={(e) =>
                      mutateDraft((c) => {
                        c.i18n.en.heroSub = e.target.value;
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Footer Tagline</label>
                  <input
                    value={draft.i18n.en.footerTagline}
                    onChange={(e) =>
                      mutateDraft((c) => {
                        c.i18n.en.footerTagline = e.target.value;
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <h3 className="mb-3 text-sm font-semibold text-[#e5c158]">Theme Palette</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(
                    [
                      ['background', 'Background'],
                      ['ink', 'Ink Black'],
                      ['accent', 'Accent'],
                      ['gold', 'Royal Gold'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="text-xs text-zinc-400">{label}</label>
                      <input
                        type="color"
                        value={draft.theme[key]}
                        onChange={(e) =>
                          mutateDraft((c) => {
                            c.theme[key] = e.target.value;
                          })
                        }
                        className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-white/15 bg-[#09090c]"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onPreviewDraft(draft);
                    onClose();
                  }}
                  className="mt-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-4 py-2 text-xs font-bold text-[#0a0a0a]"
                >
                  Apply Live Preview (Draft) ↗
                </button>
              </div>
            </div>
          )}

          {activeTab === 'sections' && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#e5c158]">
                Sections & Custom Announcement Blocks
              </h2>
              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <h3 className="mb-3 text-sm font-semibold text-[#e5c158]">Section Visibility</h3>
                <div className="space-y-2">
                  {draft.sectionOrder.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="flex items-center justify-between border-b border-white/5 pb-2 text-sm"
                    >
                      <span>{sec.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          mutateDraft((c) => {
                            c.sectionOrder[idx].visible = !c.sectionOrder[idx].visible;
                          })
                        }
                        className="rounded-lg border border-white/15 bg-[#1a1a22] px-3 py-1 text-xs font-semibold"
                      >
                        {sec.visible ? 'Visible ✓' : 'Hidden'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#e5c158]">Custom Sections</h3>
                  <button
                    type="button"
                    onClick={() =>
                      mutateDraft((c) => {
                        c.customSections.push({
                          id: 'cs-' + Date.now(),
                          eyebrow: 'Announcement',
                          title: 'New Studio Offer',
                          body: 'Describe your seasonal package or studio notice here.',
                          ctaLabel: 'Request Quotation',
                          dark: true,
                          visible: true,
                        });
                      })
                    }
                    className="rounded-lg bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-3 py-1.5 text-xs font-bold text-[#0a0a0a]"
                  >
                    + Add Custom Section
                  </button>
                </div>
                <div className="space-y-3">
                  {draft.customSections.map((cs, i) => (
                    <div key={cs.id} className="rounded-xl border border-white/10 p-4 space-y-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          value={cs.eyebrow}
                          onChange={(e) =>
                            mutateDraft((c) => {
                              c.customSections[i].eyebrow = e.target.value;
                            })
                          }
                          placeholder="Eyebrow"
                          className="rounded-lg border border-white/15 bg-[#09090c] px-3 py-1.5 text-xs text-white"
                        />
                        <input
                          value={cs.title}
                          onChange={(e) =>
                            mutateDraft((c) => {
                              c.customSections[i].title = e.target.value;
                            })
                          }
                          placeholder="Title"
                          className="rounded-lg border border-white/15 bg-[#09090c] px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={cs.body}
                        onChange={(e) =>
                          mutateDraft((c) => {
                            c.customSections[i].body = e.target.value;
                          })
                        }
                        className="w-full rounded-lg border border-white/15 bg-[#09090c] px-3 py-1.5 text-xs text-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((c) => {
                              c.customSections[i].dark = !c.customSections[i].dark;
                            })
                          }
                          className="rounded-lg border border-white/15 px-3 py-1 text-xs"
                        >
                          {cs.dark ? 'Dark Surface' : 'Light Surface'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((c) => {
                              c.customSections.splice(i, 1);
                            })
                          }
                          className="rounded-lg border border-red-400/40 px-3 py-1 text-xs text-red-300"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'catalog' && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#e5c158]">
                Portfolio Demos & Pricing Tiers
              </h2>
              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#e5c158]">
                    Portfolio Demos ({draft.demos.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      mutateDraft((c) => {
                        c.demos.unshift({
                          id: 'demo-' + Date.now(),
                          title: 'New Project Demo',
                          cat: 'Business & Corporate',
                          status: 'Concept Demo',
                          url: '',
                          desc: 'Custom digital experience.',
                          bg: '#111116',
                          fg: '#ffffff',
                          accent: '#d4af37',
                          headline: 'New Project Showcase',
                        });
                      })
                    }
                    className="rounded-lg bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-3 py-1.5 text-xs font-bold text-[#0a0a0a]"
                  >
                    + Add Demo
                  </button>
                </div>
                <div className="space-y-2">
                  {draft.demos.map((dm, i) => (
                    <div
                      key={dm.id}
                      className="grid gap-2 border-b border-white/5 pb-2 sm:grid-cols-2"
                    >
                      <input
                        value={dm.title}
                        onChange={(e) =>
                          mutateDraft((c) => {
                            c.demos[i].title = e.target.value;
                          })
                        }
                        className="rounded-lg border border-white/15 bg-[#09090c] px-3 py-1.5 text-xs text-white"
                      />
                      <div className="flex gap-2">
                        <input
                          value={dm.url}
                          onChange={(e) =>
                            mutateDraft((c) => {
                              c.demos[i].url = e.target.value;
                            })
                          }
                          placeholder="Live URL (https://...)"
                          className="flex-1 rounded-lg border border-white/15 bg-[#09090c] px-3 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((c) => {
                              c.demos.splice(i, 1);
                            })
                          }
                          className="rounded-lg border border-red-400/40 px-2.5 text-xs text-red-300"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#e5c158]">
                    Pricing Tiers ({draft.packages.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      mutateDraft((c) => {
                        c.packages.push({
                          name: 'Custom Package',
                          price: 'LKR 20,000+',
                          desc: 'Tailored scope',
                          featured: false,
                        });
                      })
                    }
                    className="rounded-lg bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-3 py-1.5 text-xs font-bold text-[#0a0a0a]"
                  >
                    + Add Tier
                  </button>
                </div>
                <div className="space-y-2">
                  {draft.packages.map((pk, i) => (
                    <div
                      key={pk.name + i}
                      className="grid gap-2 border-b border-white/5 pb-2 sm:grid-cols-2"
                    >
                      <input
                        value={pk.name}
                        onChange={(e) =>
                          mutateDraft((c) => {
                            c.packages[i].name = e.target.value;
                          })
                        }
                        className="rounded-lg border border-white/15 bg-[#09090c] px-3 py-1.5 text-xs text-white"
                      />
                      <div className="flex gap-2">
                        <input
                          value={pk.price}
                          onChange={(e) =>
                            mutateDraft((c) => {
                              c.packages[i].price = e.target.value;
                            })
                          }
                          className="flex-1 rounded-lg border border-white/15 bg-[#09090c] px-3 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((c) => {
                              c.packages.splice(i, 1);
                            })
                          }
                          className="rounded-lg border border-red-400/40 px-2.5 text-xs text-red-300"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'media' && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#e5c158]">
                Media Library & Portrait Face Framing
              </h2>
              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5 space-y-4">
                <div>
                  <label className="text-xs text-[#e5c158]">
                    Human Face Vertical Focus (Default 22% keeps face centered):{' '}
                    <strong>{draft.theme.heroFocalY}%</strong>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={draft.theme.heroFocalY}
                    onChange={(e) =>
                      mutateDraft((c) => {
                        c.theme.heroFocalY = Number(e.target.value);
                      })
                    }
                    className="mt-2 w-full"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs text-zinc-400">Hero B&W Base Image URL</label>
                    <input
                      value={draft.theme.heroBaseImage}
                      onChange={(e) =>
                        mutateDraft((c) => {
                          c.theme.heroBaseImage = e.target.value;
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#09090c] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">Hero Colour Reveal Image URL</label>
                    <input
                      value={draft.theme.heroRevealImage}
                      onChange={(e) =>
                        mutateDraft((c) => {
                          c.theme.heroRevealImage = e.target.value;
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#09090c] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <label className="block text-sm font-semibold text-[#e5c158]">
                  Upload New Photo / Video (Max 8MB)
                </label>
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm"
                  onChange={handleMediaUpload}
                  className="mt-2 w-full rounded-xl border border-white/15 bg-[#09090c] p-2 text-xs text-white"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {adminState.media.map((m) => (
                  <div
                    key={m.url}
                    className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#111116] p-3"
                  >
                    <img
                      src={m.url}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="h-16 w-16 rounded-xl bg-black object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium">{m.name}</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((c) => {
                              c.theme.heroBaseImage = m.url;
                            })
                          }
                          className="rounded-md border border-white/15 px-2 py-1 text-[11px]"
                        >
                          Set B&W Base
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateDraft((c) => {
                              c.theme.heroRevealImage = m.url;
                            })
                          }
                          className="rounded-md bg-[#d4af37] px-2 py-1 text-[11px] font-bold text-[#0a0a0a]"
                        >
                          Set Colour
                        </button>
                        {!m.builtIn && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/media?name=${encodeURIComponent(m.name)}`, {
                                method: 'DELETE',
                              });
                              await loadWorkspace();
                            }}
                            className="rounded-md border border-red-400/40 px-2 py-1 text-[11px] text-red-300"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'enquiries' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-[#e5c158]">
                Customer Enquiries ({adminState.enquiries.length})
              </h2>
              {adminState.enquiries.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#111116] p-6 text-sm text-zinc-400">
                  No enquiries received yet.
                </div>
              ) : (
                adminState.enquiries.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-2xl border border-white/10 bg-[#111116] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <strong>
                        {q.name} — {q.phone}
                      </strong>
                      <span className="text-xs uppercase text-[#e5c158]">
                        {q.status} · {new Date(q.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-300">
                      {q.serviceCategory} · {q.budgetRange} · {q.preferredLanguage}
                    </div>
                    <p className="text-xs text-zinc-400">{q.brief}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch('/api/admin/enquiries', {
                            method: 'PUT',
                            body: JSON.stringify({ id: q.id, status: 'quoted' }),
                          });
                          await loadWorkspace();
                        }}
                        className="rounded-lg border border-white/15 px-3 py-1 text-xs"
                      >
                        Mark Quoted
                      </button>
                      <a
                        href={`https://wa.me/${q.phone.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-3 py-1 text-xs font-bold text-[#0a0a0a]"
                      >
                        Reply WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/enquiries?id=${encodeURIComponent(q.id)}`, {
                            method: 'DELETE',
                          });
                          await loadWorkspace();
                        }}
                        className="rounded-lg border border-red-400/40 px-3 py-1 text-xs text-red-300"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#e5c158]">
                Master Settings, SEO & Maintenance
              </h2>
              <div className="grid gap-4 rounded-2xl border border-white/10 bg-[#111116] p-5 md:grid-cols-2">
                {(
                  [
                    ['siteName', 'Website Name'],
                    ['email', 'Contact Email'],
                    ['phone', 'Contact Phone'],
                    ['whatsappNumber', 'WhatsApp Digits (94...)'],
                    ['metaTitle', 'SEO Meta Title'],
                    ['geoRegion', 'GEO Region'],
                    ['location', 'Location Display'],
                    ['defaultLanguage', 'Default Language (en/ta/si)'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="text-xs text-zinc-400">{label}</label>
                    <input
                      value={String(draft.settings[key] ?? '')}
                      onChange={(e) =>
                        mutateDraft((c) => {
                          if (key === 'defaultLanguage') {
                            const v = e.target.value;
                            if (v === 'en' || v === 'ta' || v === 'si') {
                              c.settings.defaultLanguage = v;
                            }
                          } else {
                            c.settings[key] = e.target.value;
                          }
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                    />
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <label className="flex items-center gap-2 text-sm text-[#e5c158]">
                  <input
                    type="checkbox"
                    checked={draft.settings.maintenanceMode}
                    onChange={(e) =>
                      mutateDraft((c) => {
                        c.settings.maintenanceMode = e.target.checked;
                      })
                    }
                  />
                  <span>
                    Enable Maintenance Mode (Public site paused; 5-tap logo keeps Admin accessible)
                  </span>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#e5c158]">
                AI Studio Copywriter (Server-Side Protected)
              </h2>
              <div className="grid gap-4 rounded-2xl border border-white/10 bg-[#111116] p-5 md:grid-cols-2">
                <div>
                  <label className="text-xs text-zinc-400">Provider</label>
                  <select
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as 'gemini' | 'openai' | 'claude')}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                  >
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="claude">Anthropic Claude</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Model</label>
                  <input
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">
                    Optional Custom Key (Active: {adminState.aiConfig.maskedKeys[aiProvider] || 'None'})
                  </label>
                  <input
                    type="password"
                    value={aiKeyInput}
                    onChange={(e) => setAiKeyInput(e.target.value)}
                    placeholder="Leave blank to use server environment key"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch('/api/admin/ai-config', {
                        method: 'POST',
                        body: JSON.stringify({ provider: aiProvider, model: aiModel, apiKey: aiKeyInput }),
                      });
                      if (res.ok) {
                        setAiKeyInput('');
                        await loadWorkspace();
                      }
                    }}
                    className="rounded-xl bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-4 py-2 text-xs font-bold text-[#0a0a0a]"
                  >
                    Save AI Configuration
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <label className="text-xs text-zinc-400">Generate Studio Copy</label>
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g., Write a Tamil + English wedding website welcome message..."
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#09090c] px-3 py-2 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    setAiResult('Generating…');
                    const res = await apiFetch('/api/admin/ai-generate', {
                      method: 'POST',
                      body: JSON.stringify({ provider: aiProvider, prompt: aiPrompt }),
                    });
                    const j = (await res.json()) as { text?: string; error?: string };
                    setAiResult(res.ok ? j.text || '' : j.error || 'Generation failed.');
                  }}
                  className="mt-3 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-4 py-2 text-xs font-bold text-[#0a0a0a]"
                >
                  Run AI Assistant →
                </button>
                {aiResult && (
                  <pre className="mt-3 whitespace-pre-wrap text-xs text-[#e5c158]">{aiResult}</pre>
                )}
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#e5c158]">
                Security, Version History & Backup
              </h2>
              <div className="grid gap-4 rounded-2xl border border-white/10 bg-[#111116] p-5 md:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[#e5c158]">Change Numeric PIN</h3>
                  {envControlled ? (
                    <p className="text-xs text-zinc-400">
                      Controlled by ADMIN_PIN environment secret.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        value={oldPin}
                        onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="Current PIN"
                        className="w-full rounded-lg border border-white/15 bg-[#09090c] px-3 py-2 text-xs text-white"
                      />
                      <input
                        type="password"
                        inputMode="numeric"
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="New Numeric PIN (4–12)"
                        className="w-full rounded-lg border border-white/15 bg-[#09090c] px-3 py-2 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await apiFetch('/api/admin/change-pin', {
                            method: 'POST',
                            body: JSON.stringify({ currentPin: oldPin, newPin }),
                          });
                          const j = (await res.json()) as { error?: string };
                          setPinChgMsg(res.ok ? 'PIN updated ✓' : j.error || 'Failed');
                          if (res.ok) {
                            setOldPin('');
                            setNewPin('');
                          }
                        }}
                        className="rounded-lg bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-4 py-2 text-xs font-bold text-[#0a0a0a]"
                      >
                        Update PIN
                      </button>
                      {pinChgMsg && <p className="text-xs text-emerald-300">{pinChgMsg}</p>}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[#e5c158]">Backup & Sessions</h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!adminState.db) return;
                        const blob = new Blob([JSON.stringify(adminState.db, null, 2)], {
                          type: 'application/json',
                        });
                        const a = document.createElement('a');
                        a.href = URL.createObjectURL(blob);
                        a.download = `aac-backup-${Date.now()}.json`;
                        a.click();
                      }}
                      className="rounded-lg bg-gradient-to-r from-[#d4af37] to-[#a67c1e] px-3.5 py-2 text-xs font-bold text-[#0a0a0a]"
                    >
                      Download Backup JSON
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch('/api/admin/revoke-all', { method: 'POST' });
                        setToken(null);
                        setAdminState(null);
                        onClose();
                      }}
                      className="rounded-lg border border-red-400/40 px-3.5 py-2 text-xs font-semibold text-red-300"
                    >
                      Revoke All Sessions ({adminState.activeSessions})
                    </button>
                  </div>

                  <label className="mt-4 block text-xs text-zinc-400">Restore Backup JSON:</label>
                  <input
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const rd = new FileReader();
                      rd.onload = async () => {
                        try {
                          const parsed = JSON.parse(String(rd.result)) as SiteDb;
                          const res = await apiFetch('/api/admin/restore', {
                            method: 'POST',
                            body: JSON.stringify({ db: parsed }),
                          });
                          if (res.ok) {
                            const j = (await res.json()) as { db: SiteDb };
                            onPublishedUpdate(j.db.published);
                            await loadWorkspace();
                          }
                        } catch {
                          // ignore invalid JSON
                        }
                      };
                      rd.readAsText(f);
                    }}
                    className="mt-1 w-full rounded-lg border border-white/15 bg-[#09090c] p-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111116] p-5">
                <h3 className="mb-3 text-sm font-semibold text-[#e5c158]">
                  Published Version History
                </h3>
                <div className="space-y-2">
                  {(adminState.db?.versions || []).map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between border-b border-white/5 pb-2 text-xs"
                    >
                      <span>
                        {v.label}{' '}
                        <span className="text-zinc-500">
                          ({new Date(v.createdAt).toLocaleString()})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await apiFetch('/api/admin/rollback', {
                            method: 'POST',
                            body: JSON.stringify({ versionId: v.id }),
                          });
                          if (res.ok) {
                            const j = (await res.json()) as { db: SiteDb };
                            onPublishedUpdate(j.db.published);
                            await loadWorkspace();
                          }
                        }}
                        className="rounded-lg border border-white/15 px-3 py-1 text-xs"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
