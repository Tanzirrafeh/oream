import React, { useState } from 'react'
import {
  Coins,
  TrendingUp,
  RefreshCw,
  Search,
  ExternalLink,
  Copy,
  Check as CheckIcon,
  ShieldCheck,
  Clock,
  Sparkles,
} from 'lucide-react'
import { formatUnits } from 'viem'
import { buildAddressExplorerUrl } from '@/onchain-facts'

export interface Currency {
  code: string
  name: string
  flag: string
  symbol: string
  ticker: string
}

export interface TradeIntelligencePanelProps {
  currency: Currency
  currencies: Currency[]
  rates: Record<string, number>
  ratesLoading: boolean
  ratesError: string | null
  ratesAt: Date | null
  onRefreshRates: () => void
  onSelectCurrency: (c: Currency) => void
  fxSupply?: bigint
  usdcReserve?: bigint
  tokenAddress?: `0x${string}`
  rateAgeSecs: number | null
  rateFreshness: 'green' | 'yellow' | 'red' | 'none'
  chainId: number
}

function fmt(n: bigint | undefined, decimals: number, dp = 2): string {
  if (n === undefined) return '—'
  const s = formatUnits(n, decimals)
  const num = parseFloat(s)
  if (num === 0) return '0'
  if (num < 0.0001) return '< 0.0001'
  return num.toLocaleString('en-US', { maximumFractionDigits: dp, minimumFractionDigits: dp })
}

const cardStyle: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)',
  background: 'rgba(255,255,255,0.05)',
  backdropFilter: 'blur(20px) saturate(180%)',
  WebkitBackdropFilter: 'blur(20px) saturate(180%)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '24px',
}

const innerCardStyle: React.CSSProperties = {
  background: 'rgba(0,0,0,0.25)',
  border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: '18px',
}

export default function TradeIntelligencePanel({
  currency,
  currencies,
  rates,
  ratesLoading,
  ratesError,
  ratesAt,
  onRefreshRates,
  onSelectCurrency,
  fxSupply,
  usdcReserve,
  tokenAddress,
  rateAgeSecs,
  rateFreshness,
  chainId,
}: TradeIntelligencePanelProps) {
  const [search, setSearch] = useState('')
  const [copied, setCopied] = useState(false)

  const copyAddress = (addr: string) => {
    void navigator.clipboard.writeText(addr)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const filteredCurrencies = currencies.filter(
    (c) =>
      c.code.toLowerCase().includes(search.toLowerCase()) ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.ticker.toLowerCase().includes(search.toLowerCase())
  )

  const freshDotColor = {
    green: '#10b981',
    yellow: '#f59e0b',
    red: '#ef4444',
    none: '#71717a',
  }[rateFreshness]

  const freshDotTitle = {
    green: `Rate fresh (updated ${Math.floor((rateAgeSecs ?? 0) / 60)}m ago)`,
    yellow: `Rate aging (${Math.floor((rateAgeSecs ?? 0) / 60)}m ago)`,
    red: `Rate stale (${Math.floor((rateAgeSecs ?? 0) / 60)}m ago)`,
    none: 'Oracle rate not yet published',
  }[rateFreshness]

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* 1. Selected Currency Collateral & Market Intelligence */}
      <div className="p-5 flex flex-col gap-4" style={cardStyle}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{currency.flag}</span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold text-white">{currency.name}</span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-400/10 text-amber-300 border border-amber-400/20">
                  {currency.ticker}
                </span>
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ background: freshDotColor, boxShadow: `0 0 6px ${freshDotColor}` }}
                  title={freshDotTitle}
                />
              </div>
              <div className="text-xs text-zinc-400 flex items-center gap-1.5 mt-0.5">
                <Clock className="size-3 text-zinc-500" />
                {rateAgeSecs !== null
                  ? `Oracle updated ${Math.floor(rateAgeSecs / 60)}m ago`
                  : 'Oracle rate pending'}
              </div>
            </div>
          </div>

          {tokenAddress && (
            <div className="flex items-center gap-1 bg-white/[0.05] border border-white/[0.08] px-2.5 py-1 rounded-xl">
              <span className="text-[11px] font-mono text-zinc-400">
                {tokenAddress.slice(0, 6)}…{tokenAddress.slice(-4)}
              </span>
              <button
                onClick={() => copyAddress(tokenAddress)}
                className="text-zinc-400 hover:text-white transition-colors p-1"
                title="Copy token contract address"
              >
                {copied ? <CheckIcon className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
              </button>
              <a
                href={buildAddressExplorerUrl(chainId, tokenAddress)}
                target="_blank"
                rel="noreferrer"
                className="text-zinc-400 hover:text-white transition-colors p-1"
                title="View on block explorer"
              >
                <ExternalLink className="size-3" />
              </a>
            </div>
          )}
        </div>

        {/* Metric Tiles */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 flex flex-col gap-1" style={innerCardStyle}>
            <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-medium">
              <Coins className="size-3.5 text-amber-300" />
              <span>Circulating Supply</span>
            </div>
            <div className="text-xl font-light tabular-nums text-white mt-0.5">
              {fmt(fxSupply, 6, 2)}
            </div>
            <span className="text-[11px] text-zinc-500 font-medium">{currency.ticker}</span>
          </div>

          <div className="p-3.5 flex flex-col gap-1" style={innerCardStyle}>
            <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-medium">
              <TrendingUp className="size-3.5 text-emerald-400" />
              <span>USDC Reserve</span>
            </div>
            <div className="text-xl font-light tabular-nums text-white mt-0.5">
              ${fmt(usdcReserve, 6, 2)}
            </div>
            <span className="text-[11px] text-zinc-500 font-medium">100% Backed Collateral</span>
          </div>
        </div>

        {/* Reserve Guarantee Callout */}
        <div className="p-3 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/15 flex items-start gap-2.5">
          <ShieldCheck className="size-4 text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-xs text-emerald-200/90 leading-relaxed">
            <strong>Pro-Rata Solvency Model:</strong> The collateral pool is always mathematically solvent.
            Redemptions are based on proportional reserve shares, eliminating bank-run vulnerability.
          </p>
        </div>
      </div>

      {/* 2. Live Forex Rates Feed & Currency Explorer */}
      <div className="p-5 flex flex-col gap-3.5" style={cardStyle}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-white">Live Forex Rates</h3>
          </div>
          <div className="flex items-center gap-2">
            {ratesAt && (
              <span className="text-[11px] text-zinc-500">
                Feed: {ratesAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <button
              onClick={onRefreshRates}
              disabled={ratesLoading}
              className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] transition-colors text-zinc-400 hover:text-white disabled:opacity-40"
              title="Refresh Forex Rates"
            >
              <RefreshCw className={`size-3.5 ${ratesLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="size-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search currency, flag, or ticker..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-black/30 border border-white/10 text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-400/40 transition-colors"
          />
        </div>

        {/* Scrollable Currency Rates List */}
        <div className="max-h-56 overflow-y-auto flex flex-col gap-1 pr-1 custom-scrollbar">
          {ratesLoading && Object.keys(rates).length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">Loading forex feed…</div>
          ) : ratesError ? (
            <div className="py-4 text-center text-xs text-rose-400">{ratesError}</div>
          ) : filteredCurrencies.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">No matching currencies found</div>
          ) : (
            filteredCurrencies.map((c) => {
              const rate = rates[c.code]
              const isSelected = c.code === currency.code
              return (
                <button
                  key={c.code}
                  onClick={() => onSelectCurrency(c)}
                  className={`flex items-center justify-between p-2.5 rounded-xl transition-all text-left ${
                    isSelected
                      ? 'bg-amber-400/10 border border-amber-400/30'
                      : 'hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-lg">{c.flag}</span>
                    <div>
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <span>{c.name}</span>
                        <span className="text-[10px] text-zinc-400 font-mono">({c.ticker})</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono">
                        {rate ? `1 USD = ${rate.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${c.code}` : 'Rate sync…'}
                      </div>
                    </div>
                  </div>
                  {isSelected ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded-md">
                      Active
                    </span>
                  ) : (
                    <span className="text-xs text-zinc-500 hover:text-zinc-300">Select</span>
                  )}
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
