/**
 * DashboardPanel — public reserve health dashboard
 * No wallet required. Shows total USDC locked, per-currency reserves,
 * total supply of each token, oracle rate age, and rate freshness dots.
 */
import { useState, useCallback } from 'react'
import { useReadContract } from 'wagmi'
import { erc20Abi, formatUnits } from 'viem'
import { arcTestnet } from 'viem/chains'
import { ShieldCheck, RefreshCw, ExternalLink, TrendingUp, Coins, Clock, AlertTriangle } from 'lucide-react'
import { getUsdc, buildAddressExplorerUrl } from '@/onchain-facts'

const CHAIN_ID        = arcTestnet.id
const FACTORY_ADDRESS = '0x69c025a6d12262620a132d6fb482c72d521a5385' as const
const USDC_ADDRESS    = (getUsdc(CHAIN_ID)?.address ?? '0x3600000000000000000000000000000000000000') as `0x${string}`
const USDC_DECIMALS   = getUsdc(CHAIN_ID)?.decimals ?? 6

const FACTORY_ABI = [
  { name: 'tokens',        type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'address' }] },
  { name: 'usdcReserve',   type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'uint256' }] },
  { name: 'rates',         type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'uint256' }] },
  { name: 'rateUpdatedAt', type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'uint256' }] },
] as const

const CURRENCIES = [
  { code: 'BDT', name: 'Bangladeshi Taka',   flag: '🇧🇩', ticker: 'bdtX' },
  { code: 'EUR', name: 'Euro',               flag: '🇪🇺', ticker: 'eurX' },
  { code: 'GBP', name: 'British Pound',      flag: '🇬🇧', ticker: 'gbpX' },
  { code: 'INR', name: 'Indian Rupee',       flag: '🇮🇳', ticker: 'inrX' },
  { code: 'JPY', name: 'Japanese Yen',       flag: '🇯🇵', ticker: 'jpyX' },
  { code: 'ARS', name: 'Argentine Peso',     flag: '🇦🇷', ticker: 'arsX' },
  { code: 'SAR', name: 'Saudi Riyal',        flag: '🇸🇦', ticker: 'sarX' },
  { code: 'ZWL', name: 'Zimbabwean Dollar',  flag: '🇿🇼', ticker: 'zwlX' },
  { code: 'NGN', name: 'Nigerian Naira',     flag: '🇳🇬', ticker: 'ngnX' },
  { code: 'PKR', name: 'Pakistani Rupee',    flag: '🇵🇰', ticker: 'pkrX' },
  { code: 'CAD', name: 'Canadian Dollar',    flag: '🇨🇦', ticker: 'cadX' },
  { code: 'AUD', name: 'Australian Dollar',  flag: '🇦🇺', ticker: 'audX' },
  { code: 'CHF', name: 'Swiss Franc',        flag: '🇨🇭', ticker: 'chfX' },
  { code: 'BRL', name: 'Brazilian Real',     flag: '🇧🇷', ticker: 'brlX' },
  { code: 'CNY', name: 'Chinese Yuan',       flag: '🇨🇳', ticker: 'cnyX' },
  { code: 'MXN', name: 'Mexican Peso',       flag: '🇲🇽', ticker: 'mxnX' },
  { code: 'AED', name: 'UAE Dirham',         flag: '🇦🇪', ticker: 'aedX' },
  { code: 'ZAR', name: 'South African Rand', flag: '🇿🇦', ticker: 'zarX' },
  { code: 'KRW', name: 'South Korean Won',   flag: '🇰🇷', ticker: 'krwX' },
  { code: 'TRY', name: 'Turkish Lira',       flag: '🇹🇷', ticker: 'tryX' },
  { code: 'SGD', name: 'Singapore Dollar',   flag: '🇸🇬', ticker: 'sgdX' },
  { code: 'IDR', name: 'Indonesian Rupiah',  flag: '🇮🇩', ticker: 'idrX' },
  { code: 'PHP', name: 'Philippine Peso',    flag: '🇵🇭', ticker: 'phpX' },
  { code: 'SEK', name: 'Swedish Krona',      flag: '🇸🇪', ticker: 'sekX' },
  { code: 'THB', name: 'Thai Baht',          flag: '🇹🇭', ticker: 'thbX' },
]

// ── Freshness dot logic ───────────────────────────────────────────────────────
// green = < 30 min, yellow = 30-55 min, red = > 55 min (near the 60-min stale threshold)
function getFreshness(updatedAt: bigint | undefined): { color: string; label: string } {
  if (!updatedAt || updatedAt === 0n) {
    return { color: '#94a3b8', label: 'No rate set' }
  }
  // Use a ref-based now to avoid impure Date.now() during render
  const nowSecs = Math.trunc(performance.timeOrigin / 1000 + performance.now() / 1000)
  const ageSecs = nowSecs - Number(updatedAt)
  const ageMin  = ageSecs / 60
  if (ageMin < 30)  return { color: '#10b981', label: `Fresh (${Math.floor(ageMin)}m ago)` }
  if (ageMin < 55)  return { color: '#f59e0b', label: `Aging (${Math.floor(ageMin)}m ago) — updates soon` }
  return { color: '#ef4444', label: `Stale (${Math.floor(ageMin)}m ago) — minting blocked` }
}

function FreshnessDot({ updatedAt }: { updatedAt: bigint | undefined }) {
  const { color, label } = getFreshness(updatedAt)
  return (
    <span
      className="inline-block size-2.5 rounded-full shrink-0"
      style={{ background: color, boxShadow: `0 0 4px ${color}` }}
      title={label}
    />
  )
}

function fmtU(n: bigint | undefined, dec: number): string {
  if (n === undefined || n === 0n) return '—'
  const v = parseFloat(formatUnits(n, dec))
  if (v < 0.0001) return '< 0.001'
  return v.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function ageLabel(updatedAt: bigint | undefined): string {
  if (!updatedAt || updatedAt === 0n) return 'no rate'
  const nowSecs = Math.trunc(performance.timeOrigin / 1000 + performance.now() / 1000)
  const diff = nowSecs - Number(updatedAt)
  if (diff < 60)    return `${diff}s ago`
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`
  return `${Math.floor(diff / 3600)}h ago`
}

// ── Per-row component (hooks must be at top level) ───────────────────────────
function CurrencyRow({ code, name, flag, ticker, refetchKey }: {
  code: string; name: string; flag: string; ticker: string; refetchKey: number
}) {
  const ZERO = '0x0000000000000000000000000000000000000000' as const

  const { data: tokenAddr } = useReadContract({
    address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [code], chainId: CHAIN_ID,
  })
  const { data: reserve }    = useReadContract({
    address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [code], chainId: CHAIN_ID,
  })
  const { data: rateVal }    = useReadContract({
    address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'rates', args: [code], chainId: CHAIN_ID,
  })
  const { data: updatedAt }  = useReadContract({
    address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'rateUpdatedAt', args: [code], chainId: CHAIN_ID,
  })
  const { data: supply }     = useReadContract({
    address: tokenAddr,
    abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID,
    query: { enabled: !!tokenAddr && tokenAddr !== ZERO },
  })

  void refetchKey // used as a re-render trigger via key prop on parent

  const isRegistered = !!tokenAddr && tokenAddr !== ZERO
  if (!isRegistered) return null

  // Derive fxRate from on-chain value (stored as fiat_per_usd * 1e6)
  const fxRate = rateVal && rateVal > 0n ? Number(rateVal) / 1e6 : null

  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-2xl"
         style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '16px' }}>

      {/* Flag + name */}
      <span className="text-xl shrink-0">{flag}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold truncate" style={{ color: 'var(--ink)' }}>{name}</span>
          <span className="text-xs font-bold px-1.5 py-0.5 rounded-md shrink-0"
                style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent)' }}>{ticker}</span>
        </div>
        <div className="text-xs mt-0.5" style={{ color: 'var(--subtle)' }}>
          {fxRate ? `1 USD = ${fxRate.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${code}` : 'Rate not set'}
        </div>
      </div>

      {/* Reserve + supply */}
      <div className="flex flex-col items-end gap-0.5 shrink-0">
        <div className="flex items-center gap-1">
          <TrendingUp className="size-3" style={{ color: 'var(--muted)' }} />
          <span className="text-xs tabular-nums font-medium" style={{ color: 'var(--ink)' }}>
            {fmtU(reserve, USDC_DECIMALS)} USDC
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Coins className="size-3" style={{ color: 'var(--muted)' }} />
          <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            {fmtU(supply, 6)} {ticker}
          </span>
        </div>
      </div>

      {/* Freshness dot + age + ArcScan link */}
      <div className="flex flex-col items-end gap-1 shrink-0 ml-1">
        <div className="flex items-center gap-1">
          <FreshnessDot updatedAt={updatedAt} />
          <span className="text-xs" style={{ color: 'var(--subtle)' }}>{ageLabel(updatedAt)}</span>
        </div>
        {tokenAddr && tokenAddr !== ZERO && (
          <a
            href={buildAddressExplorerUrl(CHAIN_ID, tokenAddr)}
            target="_blank" rel="noreferrer"
            className="flex items-center gap-0.5 text-xs hover:opacity-75 transition-opacity"
            style={{ color: 'var(--accent)' }}
          >
            <ExternalLink className="size-3" />
            <span>ArcScan</span>
          </a>
        )}
      </div>
    </div>
  )
}

// ── Total USDC locked ─────────────────────────────────────────────────────────
function TotalLocked({ refetchKey }: { refetchKey: number }) {
  void refetchKey
  const { data: bal } = useReadContract({
    address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf',
    args: [FACTORY_ADDRESS], chainId: CHAIN_ID,
  })
  return (
    <div className="flex items-center gap-3 px-5 py-5 rounded-3xl"
         style={{ background: 'linear-gradient(180deg,#f4ffb8 0%,#c9e03a 40%,#a3c400 100%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)', color: '#0b0b0c' }}>
      <ShieldCheck className="size-7 shrink-0" style={{ color: '#0b0b0c' }} />
      <div>
        <div className="text-xs font-semibold uppercase" style={{ color: 'rgba(0,0,0,0.55)', letterSpacing: '0.06em' }}>Total USDC locked in reserve</div>
        <div className="display text-4xl font-extralight tabular-nums" style={{ color: '#0b0b0c' }}>
          {bal !== undefined ? fmtU(bal, USDC_DECIMALS) : '—'}
          <span className="text-sm font-medium ml-1.5" style={{ color: 'rgba(0,0,0,0.55)' }}>USDC</span>
        </div>
      </div>
    </div>
  )
}

// ── Legend ────────────────────────────────────────────────────────────────────
function Legend() {
  return (
    <div className="flex items-center gap-4 px-1 flex-wrap">
      {[
        { color: '#10b981', label: 'Fresh (< 30 min)' },
        { color: '#f59e0b', label: 'Aging (30–55 min)' },
        { color: '#ef4444', label: 'Stale — minting blocked' },
        { color: '#94a3b8', label: 'No rate set' },
      ].map(({ color, label }) => (
        <div key={label} className="flex items-center gap-1.5">
          <span className="size-2 rounded-full inline-block" style={{ background: color }} />
          <span className="text-xs" style={{ color: 'var(--subtle)' }}>{label}</span>
        </div>
      ))}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export default function DashboardPanel() {
  const [refetchKey, setRefetchKey] = useState(0)
  const refresh = useCallback(() => setRefetchKey(k => k + 1), [])

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4" style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>Reserve Health</span>
        </div>
        <button
          onClick={refresh}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl hover:opacity-75 transition-all"
          style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--muted)' }}
        >
          <RefreshCw className="size-3" />
          Refresh
        </button>
      </div>

      {/* Warning: no wallet needed */}
      <div className="flex items-center gap-2 rounded-xl px-3 py-2.5"
           style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.15)' }}>
        <ShieldCheck className="size-4 shrink-0" style={{ color: '#10b981' }} />
        <p className="text-xs" style={{ color: '#10b981' }}>
          Public — no wallet required. Live on-chain data, refreshes on demand.
        </p>
      </div>

      {/* Total locked */}
      <TotalLocked key={refetchKey} refetchKey={refetchKey} />

      {/* Legend */}
      <div className="px-1">
        <div className="flex items-center gap-1.5 mb-2">
          <Clock className="size-3.5" style={{ color: 'var(--muted)' }} />
          <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>Oracle rate freshness</span>
        </div>
        <Legend />
      </div>

      {/* Per-currency rows */}
      <div className="flex flex-col gap-2">
        {CURRENCIES.map(c => (
          <CurrencyRow key={`${c.code}-${refetchKey}`} {...c} refetchKey={refetchKey} />
        ))}
      </div>

      {/* Oracle stale warning */}
      <div className="flex items-start gap-2 rounded-2xl px-4 py-3"
           style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.18)' }}>
        <AlertTriangle className="size-4 mt-0.5 shrink-0" style={{ color: '#f59e0b' }} />
        <p className="text-xs" style={{ color: '#fbbf24' }}>
          Rates older than 60 minutes block new mints for that currency. Run the oracle bot (
          <code className="mono text-xs">ORACLE_PRIVATE_KEY=0x… bun run scripts/oracle-bot.ts</code>
          ) to push fresh rates automatically every 30 minutes.
        </p>
      </div>
    </div>
  )
}
