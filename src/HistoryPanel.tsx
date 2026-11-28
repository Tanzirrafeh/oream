/**
 * HistoryPanel — on-chain transaction history for the connected wallet
 * Reads Minted + Redeemed events for the wallet from the ArcScan explorer API.
 * (The public RPC rejects eth_getLogs ranges above ~1,000 blocks, so RPC scanning
 * is not used here.)
 */
import { useState, useEffect, useCallback } from 'react'
import { useAccount } from 'wagmi'
import { formatUnits } from 'viem'
import { History, RefreshCw, ExternalLink, ArrowDownToLine, ArrowUpFromLine, Loader2 } from 'lucide-react'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { CHAIN_ID } from './currencies'
import { fetchFactoryEvents } from './explorerApi'

interface TxEntry {
  type: 'mint' | 'redeem'
  code: string
  txHash: string
  usdcAmount: bigint   // usdcIn (mint) or usdcOut (redeem)
  fxAmount: bigint     // fxOut (mint) or fxIn (redeem)
  ts: number           // unix seconds
}

const card: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.06)',
  backdropFilter: 'blur(24px) saturate(180%)',
  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: '24px',
}

function fmtAmount(n: bigint, dec: number): string {
  const s = parseFloat(formatUnits(n, dec))
  if (s === 0) return '0'
  if (s < 0.0001) return '< 0.0001'
  return s.toLocaleString('en-US', { maximumFractionDigits: 4 })
}

function timeAgo(ts: number): string {
  const diff = Math.floor(Date.now() / 1000) - ts
  if (diff < 60)   return `${diff}s ago`
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export default function HistoryPanel() {
  const { address, isConnected } = useAccount()
  const [entries, setEntries] = useState<TxEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const [loaded,  setLoaded]  = useState(false)

  const load = useCallback(async () => {
    if (!address) return
    setLoading(true)
    setError(null)
    try {
      const events = await fetchFactoryEvents(address)
      const all: TxEntry[] = events
        .map(e => ({ type: e.type, code: e.code, txHash: e.txHash, usdcAmount: e.usdc, fxAmount: e.fx, ts: e.ts }))
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 50)
      setEntries(all)
      setLoaded(true)
    } catch (e) {
      setError('Failed to load history. Try again.')
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [address])

  // Auto-load when wallet connects (deferred to avoid setState-in-effect lint)
  useEffect(() => {
    if (!isConnected || !address || loaded) return
    const timer = setTimeout(() => { void load() }, 0)
    return () => clearTimeout(timer)
  }, [isConnected, address, loaded, load])

  if (!isConnected) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 rounded-3xl" style={card}>
        <History className="size-8 opacity-30" style={{ color: 'var(--ink)' }} />
        <p className="text-sm" style={{ color: 'var(--muted)' }}>Connect your wallet to see transaction history</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <History className="size-4" style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>Transaction History</span>
        </div>
        <button
          onClick={() => { void load() }}
          disabled={loading}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl transition-all hover:opacity-75 disabled:opacity-40"
          style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--muted)' }}
        >
          <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="rounded-2xl px-4 py-3 text-sm text-center" style={{ background: 'rgba(186,43,76,0.06)', color: 'var(--danger)', border: '1px solid rgba(186,43,76,0.15)' }}>
          {error}
        </div>
      )}

      {!loaded && !loading && !error && (
        <div className="flex flex-col items-center gap-3 py-10 rounded-3xl" style={card}>
          <History className="size-8 opacity-20" style={{ color: 'var(--ink)' }} />
          <p className="text-sm" style={{ color: 'var(--muted)' }}>No history loaded yet</p>
          <button
            onClick={() => { void load() }}
            className="text-xs font-semibold px-4 py-2 rounded-xl"
            style={{ background: 'var(--accent)', color: '#fff' }}
          >
            Load History
          </button>
        </div>
      )}

      {loading && entries.length === 0 && (
        <div className="flex items-center justify-center gap-2 py-10 rounded-3xl" style={card}>
          <Loader2 className="size-5 animate-spin" style={{ color: 'var(--accent)' }} />
          <span className="text-sm" style={{ color: 'var(--muted)' }}>Reading on-chain events…</span>
        </div>
      )}

      {loaded && entries.length === 0 && !loading && (
        <div className="flex flex-col items-center gap-2 py-10 rounded-3xl" style={card}>
          <History className="size-8 opacity-20" style={{ color: 'var(--ink)' }} />
          <p className="text-sm" style={{ color: 'var(--muted)' }}>No mints or redeems found for this wallet</p>
        </div>
      )}

      {entries.length > 0 && (
        <div className="flex flex-col gap-2">
          {entries.map((e, i) => {
            const isMint = e.type === 'mint'
            const accentColor = isMint ? '#10b981' : '#6366f1'
            const bgColor     = isMint ? 'rgba(16,185,129,0.07)' : 'rgba(99,102,241,0.07)'
            const borderColor = isMint ? 'rgba(16,185,129,0.15)' : 'rgba(99,102,241,0.15)'

            return (
              <div key={`${e.txHash}-${i}`}
                   className="flex items-center justify-between px-4 py-3 rounded-2xl gap-3"
                   style={{ background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '18px' }}>

                {/* Icon */}
                <div className="size-9 rounded-xl flex items-center justify-center shrink-0"
                     style={{ background: bgColor, border: `1px solid ${borderColor}` }}>
                  {isMint
                    ? <ArrowDownToLine className="size-4" style={{ color: accentColor }} />
                    : <ArrowUpFromLine className="size-4" style={{ color: accentColor }} />
                  }
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                      {isMint ? 'Minted' : 'Redeemed'}
                    </span>
                    <span className="text-xs font-bold px-1.5 py-0.5 rounded-md"
                          style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent)' }}>
                      {e.code.toLowerCase()}X
                    </span>
                  </div>
                  <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--muted)' }}>
                    {isMint
                      ? `${fmtAmount(e.usdcAmount, 6)} USDC → ${fmtAmount(e.fxAmount, 6)} ${e.code.toLowerCase()}X`
                      : `${fmtAmount(e.fxAmount, 6)} ${e.code.toLowerCase()}X → ${fmtAmount(e.usdcAmount, 6)} USDC`
                    }
                  </div>
                </div>

                {/* Right: time + link */}
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="text-xs" style={{ color: 'var(--subtle)' }}>
                    {e.ts ? timeAgo(e.ts) : ''}
                  </span>
                  <a
                    href={buildTxExplorerUrl(CHAIN_ID, e.txHash)}
                    target="_blank" rel="noreferrer"
                    className="flex items-center gap-0.5 text-xs transition-opacity hover:opacity-75"
                    style={{ color: 'var(--accent)' }}
                  >
                    <ExternalLink className="size-3" />
                    <span>ArcScan</span>
                  </a>
                </div>
              </div>
            )
          })}
          <p className="text-center text-xs py-1" style={{ color: 'var(--subtle)' }}>
            Showing latest 50 events from ArcScan
          </p>
        </div>
      )}
    </div>
  )
}
