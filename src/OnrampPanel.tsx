/**
 * OnrampPanel — Fiat-to-USDC on-ramp tab
 *
 * The Onramp Kit (@circle-fin/onramp-kit) is currently in private beta.
 * This panel uses the publicly accessible Circle onramp widget at onramp.arc.io
 * directly (no kit key needed for testnet demo), with a clean iframe embed
 * and lifecycle status messages via window.postMessage events from the widget.
 *
 * When the kit goes GA, replace the direct URL construction with
 * fetchOnrampSession → createOnrampKit().mountIframe() — one swap.
 */

import { useState, useEffect, useRef } from 'react'
import { useAccount } from 'wagmi'
import {
  CreditCard,
  Smartphone,
  Building2,
  ExternalLink,
  Loader2,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShieldCheck,
  Zap,
  Globe,
} from 'lucide-react'
import { toast } from 'sonner'

// ── Types ─────────────────────────────────────────────────────────────────────
type PayMethod = 'card' | 'apple_google' | 'bank'
type DepositStatus = 'idle' | 'loading' | 'open' | 'submitted' | 'settled' | 'failed'

interface WidgetEvent {
  event: string
  code?: string
  payload?: Record<string, unknown>
}

// ── Constants ─────────────────────────────────────────────────────────────────
const ONRAMP_BASE = 'https://onramp.arc.io'
const ARC_CHAIN   = 'ARC-TESTNET'

const PAYMENT_METHODS: { id: PayMethod; label: string; icon: React.ReactNode; desc: string }[] = [
  { id: 'card',          label: 'Debit Card',       icon: <CreditCard  className="size-5" />, desc: 'Instant · Visa & Mastercard' },
  { id: 'apple_google',  label: 'Apple / Google Pay',icon: <Smartphone  className="size-5" />, desc: 'One tap · Fast' },
  { id: 'bank',          label: 'Bank Transfer',     icon: <Building2   className="size-5" />, desc: '1–3 business days' },
]

const card: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.06)',
  backdropFilter: 'blur(24px) saturate(180%)',
  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: '24px',
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: DepositStatus }) {
  if (status === 'idle' || status === 'loading') return null
  const map: Record<string, { bg: string; color: string; label: string; icon: React.ReactNode }> = {
    open:      { bg: 'rgba(255,255,255,0.07)',    color: 'var(--ink)',     label: 'Widget open',       icon: <Loader2 className="size-3 animate-spin" /> },
    submitted: { bg: 'rgba(245,158,11,0.10)',  color: '#fbbf24',       label: 'Deposit submitted', icon: <Loader2 className="size-3 animate-spin" /> },
    settled:   { bg: 'rgba(26,128,71,0.10)',   color: 'var(--success)', label: 'Deposit settled!',  icon: <CheckCircle2 className="size-3" /> },
    failed:    { bg: 'rgba(186,43,76,0.08)',   color: 'var(--danger)',  label: 'Deposit not completed', icon: <XCircle className="size-3" /> },
  }
  const s = map[status]
  if (!s) return null
  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium"
         style={{ background: s.bg, color: s.color }}>
      {s.icon}<span>{s.label}</span>
    </div>
  )
}

// ── Main panel ─────────────────────────────────────────────────────────────────
export default function OnrampPanel() {
  const { address, isConnected } = useAccount()

  const [method, setMethod]     = useState<PayMethod>('card')
  const [amount, setAmount]     = useState('20')
  const [status, setStatus]     = useState<DepositStatus>('idle')
  const [iframeOpen, setIframeOpen] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  // Listen for postMessage events from the onramp widget
  useEffect(() => {
    function handleMessage(e: MessageEvent) {
      if (!e.origin.includes('arc.io') && !e.origin.includes('circle.com')) return
      const data = e.data as WidgetEvent
      if (!data?.event) return
      switch (data.event) {
        case 'INITIALIZATION_SUCCESS':
          setStatus('open')
          break
        case 'DEPOSIT_SUBMITTED':
          setStatus('submitted')
          toast.success('Deposit submitted! Waiting for settlement…')
          break
        case 'DEPOSIT_SETTLED':
          setStatus('settled')
          toast.success('USDC deposited to your wallet!')
          break
        case 'DEPOSIT_NOT_COMPLETED':
          setStatus(data.code === 'CANCELED_BY_CUSTOMER' ? 'idle' : 'failed')
          if (data.code !== 'CANCELED_BY_CUSTOMER') {
            toast.error(`Deposit not completed: ${data.code ?? 'unknown reason'}`)
          }
          break
        case 'INITIALIZATION_ERROR':
          setStatus('failed')
          toast.error('Onramp widget failed to load. Please try again.')
          break
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  // Build the widget URL
  function buildWidgetUrl() {
    const params = new URLSearchParams({
      destinationNetwork: ARC_CHAIN,
      amount: amount || '20',
      ...(address ? { destinationAddress: address } : {}),
    })
    return `${ONRAMP_BASE}?${params.toString()}`
  }

  function handleOpen() {
    if (!isConnected || !address) {
      toast.error('Connect your wallet first so USDC lands in your address.')
      return
    }
    setStatus('loading')
    setIframeOpen(true)
    // INITIALIZATION_SUCCESS from widget sets status to 'open'
    // Fallback: if widget doesn't fire the event, set open after 2s
    setTimeout(() => setStatus(s => s === 'loading' ? 'open' : s), 2000)
  }

  function handleClose() {
    setIframeOpen(false)
    setStatus('idle')
  }

  function handleReset() {
    setIframeOpen(false)
    setStatus('idle')
  }

  const amountNum = parseFloat(amount) || 0
  const validAmount = amountNum >= 1 && amountNum <= 10000

  return (
    <div className="flex flex-col gap-3">

      {/* Header card */}
      <div className="flex flex-col gap-4 p-5" style={card}>
        {/* Spectral strip */}
        <div className="h-0.5 -mx-5 -mt-5 mb-1 rounded-t-3xl"
             style={{ background: 'linear-gradient(90deg,#10b981,#3b82f6,#8b5cf6,#ec4899)' }} />

        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-bold" style={{ color: 'var(--ink)' }}>Buy USDC</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
              Fiat → USDC on Arc Testnet, no crypto needed
            </p>
          </div>
          <StatusBadge status={status} />
        </div>

        {/* Amount input */}
        <div>
          <label className="text-xs font-medium mb-1 block" style={{ color: 'var(--muted)' }}>Amount (USD)</label>
          <div className="flex items-center gap-2 rounded-2xl px-4 py-3"
               style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px' }}>
            <span className="text-lg font-bold" style={{ color: 'var(--muted)' }}>$</span>
            <input
              type="number"
              min={1}
              max={10000}
              step={1}
              value={amount}
              onChange={e => setAmount(e.target.value)}
              className="flex-1 bg-transparent text-2xl font-bold tabular-nums outline-none"
              style={{ color: 'var(--ink)' }}
              placeholder="20"
            />
            <span className="text-sm font-semibold px-2 py-0.5 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.07)', color: 'var(--muted)' }}>USD</span>
          </div>
          {/* Quick amounts */}
          <div className="flex gap-2 mt-2">
            {[10, 25, 50, 100].map(v => (
              <button key={v}
                onClick={() => setAmount(String(v))}
                className="flex-1 rounded-xl py-1.5 text-xs font-semibold transition-all hover:opacity-80"
                style={amount === String(v)
                  ? { background: 'var(--accent)', color: '#fff' }
                  : { background: 'rgba(255,255,255,0.06)', color: 'var(--muted)' }}
              >
                ${v}
              </button>
            ))}
          </div>
        </div>

        {/* Payment method selector */}
        <div>
          <label className="text-xs font-medium mb-2 block" style={{ color: 'var(--muted)' }}>Payment method</label>
          <div className="flex flex-col gap-1.5">
            {PAYMENT_METHODS.map(pm => (
              <button
                key={pm.id}
                onClick={() => setMethod(pm.id)}
                className="flex items-center gap-3 px-4 py-3 rounded-2xl transition-all text-left"
                style={method === pm.id
                  ? { background: 'rgba(255,255,255,0.08)', border: '1.5px solid var(--accent)', borderRadius: '16px' }
                  : { background: 'rgba(255,255,255,0.03)', border: '1.5px solid transparent', borderRadius: '16px' }}
              >
                <span style={{ color: method === pm.id ? 'var(--accent)' : 'var(--muted)' }}>{pm.icon}</span>
                <div className="flex-1">
                  <div className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>{pm.label}</div>
                  <div className="text-xs" style={{ color: 'var(--subtle)' }}>{pm.desc}</div>
                </div>
                <div className={`size-4 rounded-full border-2 flex items-center justify-center transition-all`}
                     style={{ borderColor: method === pm.id ? 'var(--accent)' : 'rgba(255,255,255,0.2)' }}>
                  {method === pm.id && <div className="size-2 rounded-full" style={{ background: 'var(--accent)' }} />}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Destination */}
        {isConnected && address && (
          <div className="flex items-center gap-2 rounded-xl px-3 py-2.5"
               style={{ background: 'rgba(26,128,71,0.06)', border: '1px solid rgba(26,128,71,0.15)' }}>
            <ShieldCheck className="size-4 shrink-0" style={{ color: 'var(--success)' }} />
            <p className="text-xs" style={{ color: 'var(--success)' }}>
              USDC will be sent to <span className="mono font-semibold">{address.slice(0,6)}…{address.slice(-4)}</span> on Arc Testnet
            </p>
          </div>
        )}

        {!isConnected && (
          <div className="flex items-center gap-2 rounded-xl px-3 py-2.5"
               style={{ background: 'rgba(186,43,76,0.06)', border: '1px solid rgba(186,43,76,0.15)' }}>
            <XCircle className="size-4 shrink-0" style={{ color: 'var(--danger)' }} />
            <p className="text-xs" style={{ color: 'var(--danger)' }}>Connect your wallet first to set your destination address.</p>
          </div>
        )}

        {/* CTA */}
        {status === 'settled' ? (
          <button
            onClick={handleReset}
            className="w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold transition-all hover:opacity-80"
            style={{ background: 'rgba(26,128,71,0.12)', color: 'var(--success)' }}
          >
            <CheckCircle2 className="size-4" />USDC settled — Buy more
          </button>
        ) : iframeOpen ? (
          <button
            onClick={handleClose}
            className="w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold transition-all hover:opacity-80"
            style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--muted)' }}
          >
            <XCircle className="size-4" />Close widget
          </button>
        ) : (
          <button
            onClick={handleOpen}
            disabled={!isConnected || !validAmount}
            className="w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold text-white transition-all hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: 'var(--accent)' }}
          >
            {status === 'loading'
              ? <><Loader2 className="size-4 animate-spin" />Loading…</>
              : <><Zap className="size-4" />Buy ${amount || '0'} USDC</>
            }
          </button>
        )}
      </div>

      {/* Embedded widget iframe */}
      {iframeOpen && (
        <div className="w-full rounded-3xl overflow-hidden relative"
             style={{ ...card, minHeight: 560 }}>
          {status === 'loading' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10"
                 style={{ background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(8px)' }}>
              <Loader2 className="size-8 animate-spin" style={{ color: 'var(--accent)' }} />
              <p className="text-sm" style={{ color: 'var(--muted)' }}>Loading payment widget…</p>
            </div>
          )}
          <iframe
            ref={iframeRef}
            src={buildWidgetUrl()}
            title="Circle USDC Onramp"
            allow="camera; microphone; payment; clipboard-write"
            className="w-full border-0"
            style={{ minHeight: 560, borderRadius: 24 }}
          />
        </div>
      )}

      {/* Open in new tab fallback */}
      {!iframeOpen && (
        <a
          href={buildWidgetUrl()}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 w-full rounded-2xl py-3 text-xs font-semibold transition-all hover:opacity-75"
          style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--muted)', border: '1px solid rgba(255,255,255,0.08)' }}
        >
          <Globe className="size-4" />Open onramp in new tab
          <ExternalLink className="size-3 opacity-60" />
        </a>
      )}

      {/* Trust badges */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { icon: <ShieldCheck className="size-4" />, label: 'KYC by Circle', sub: 'Licensed & compliant' },
          { icon: <Zap className="size-4" />,         label: 'Instant USDC',  sub: 'Card & mobile pay' },
          { icon: <Globe className="size-4" />,       label: '100+ countries',sub: 'Global access' },
        ].map(b => (
          <div key={b.label} className="flex flex-col items-center gap-1 rounded-2xl px-3 py-3" style={card}>
            <span style={{ color: 'var(--accent)' }}>{b.icon}</span>
            <span className="text-xs font-semibold text-center" style={{ color: 'var(--ink)' }}>{b.label}</span>
            <span className="text-xs text-center" style={{ color: 'var(--subtle)' }}>{b.sub}</span>
          </div>
        ))}
      </div>

      {/* Info note */}
      <div className="flex items-start gap-2 rounded-2xl px-4 py-3" style={{ ...card, background: 'rgba(255,255,255,0.06)' }}>
        <RefreshCw className="size-4 mt-0.5 shrink-0" style={{ color: 'var(--muted)' }} />
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          This is Circle's hosted fiat-on-ramp. KYC, payment processing, and compliance are handled by Circle — no card data ever touches xReserve. After settlement, you can mint any country stablecoin from the Mint tab.
        </p>
      </div>

    </div>
  )
}
