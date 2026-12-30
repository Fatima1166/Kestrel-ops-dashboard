import { useState } from 'react'
import { Check, Copy, ExternalLink, Loader2, X } from 'lucide-react'
import { useAuth } from './AuthGate.jsx'

export function GoogleIcon({ className = 'h-[18px] w-[18px] shrink-0' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.83Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.29a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l4 3.1C6.23 6.86 8.88 4.75 12 4.75Z" />
    </svg>
  )
}

function CopyLine({ value }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }).catch(() => {})
  }
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-subtle px-3 py-2">
      <code className="truncate text-[11.5px] text-ink">{value}</code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${value}`}
        className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-mute hover:bg-hover hover:text-ink"
      >
        {copied ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
      </button>
    </div>
  )
}

export function GoogleSetupModal({ onClose }) {
  const origin = window.location.origin
  const uris = [
    `${origin}/api/auth/google/callback`,
    'http://127.0.0.1:5000/api/auth/google/callback',
  ].filter((v, i, a) => a.indexOf(v) === i)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="g-setup-title">
      <div className="anim-fade absolute inset-0 bg-ink/40 backdrop-blur-sm" onClick={onClose} />
      <div className="anim-toast relative w-full max-w-lg rounded-2xl border border-line bg-card p-6 shadow-lift">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-subtle">
              <GoogleIcon />
            </span>
            <div>
              <h2 id="g-setup-title" className="text-[16px] font-semibold tracking-[-0.01em] text-ink">Enable Continue with Google</h2>
              <p className="text-[12px] text-mute">OAuth credentials aren&apos;t set in .env yet</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg text-mute hover:bg-hover hover:text-ink">
            <X size={17} />
          </button>
        </div>

        <ol className="mt-5 space-y-3 text-[12.5px] leading-relaxed text-ink2">
          <li className="flex gap-2.5">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">1</span>
            <span>
              Open{' '}
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                Google Cloud Console <ExternalLink size={11} />
              </a>
              , configure the <strong>OAuth consent screen</strong> (add your Gmail under Test users if in Testing mode), and create a Web application <strong>OAuth 2.0 Client ID</strong>.
            </span>
          </li>
          <li className="space-y-1.5">
            <div className="flex gap-2.5">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">2</span>
              <span>Add this Authorized JavaScript origin and {uris.length === 1 ? 'redirect URI' : 'redirect URIs'}:</span>
            </div>
            <div className="ml-7 space-y-1.5">
              <CopyLine value={origin} />
              {uris.map((u) => <CopyLine key={u} value={u} />)}
            </div>
          </li>
          <li className="flex gap-2.5">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">3</span>
            <span>
              Copy <code className="rounded bg-subtle px-1 py-0.5 text-[11.5px] text-ink">.env.example</code> to <code className="rounded bg-subtle px-1 py-0.5 text-[11.5px] text-ink">.env</code>, paste <code className="rounded bg-subtle px-1 py-0.5 text-[11.5px] text-ink">GOOGLE_CLIENT_ID</code> and <code className="rounded bg-subtle px-1 py-0.5 text-[11.5px] text-ink">GOOGLE_CLIENT_SECRET</code>, then restart the Flask server.
            </span>
          </li>
        </ol>

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-white shadow-card hover:bg-accent-dark"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  )
}

export function GoogleButton({
  next = '/dashboard',
  label = 'Continue with Google',
  className = '',
  variant = 'surface',
  onNeedsSetup,
}) {
  const { googleEnabled } = useAuth()
  const [busy, setBusy] = useState(false)

  const handleClick = () => {
    if (!googleEnabled) {
      onNeedsSetup?.()
      return
    }
    setBusy(true)
    const target = `/api/auth/google?next=${encodeURIComponent(next)}`
    window.location.assign(target)
  }

  const base =
    variant === 'hero'
      ? 'border border-line bg-card text-ink shadow-card hover:border-strong hover:bg-hover'
      : variant === 'primary'
        ? 'border border-line bg-card text-ink shadow-card hover:border-strong hover:bg-hover'
        : 'border border-line bg-card/95 text-ink hover:border-strong hover:bg-hover shadow-sm'

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className={`inline-flex items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 text-[13.5px] font-medium transition active:scale-[.99] disabled:opacity-70 ${base} ${className}`}
    >
      {busy ? <Loader2 size={17} className="animate-spin text-accent" /> : <GoogleIcon />}
      <span>{busy ? 'Redirecting to Google…' : label}</span>
    </button>
  )
}
