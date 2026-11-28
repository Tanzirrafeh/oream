/**
 * PortfolioPanel: the connected wallet's Oream holdings in the Finance Bento layout.
 * All numbers come from usePortfolioData (live contract reads + explorer events).
 */
import { useMemo } from 'react'
import { useAccount } from 'wagmi'
import { PieChart, RefreshCw, Loader2, Wallet, Info } from 'lucide-react'
import { FinanceBento } from '@/components/ui/finance-bento'
import { usePortfolioData } from './usePortfolioData'
import { buildBento } from './portfolioBento'

const card: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: '20px',
}

interface EmptyStateProps {
  icon: React.ReactNode
  text: string
  hint?: string
  action?: { label: string; onClick: () => void }
}

function EmptyState({ icon, text, hint, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 px-6 text-center" style={card}>
      {icon}
      <p className="text-sm" style={{ color: 'var(--muted)' }}>{text}</p>
      {hint && <p className="text-xs max-w-md" style={{ color: 'var(--subtle)' }}>{hint}</p>}
      {action && (
        <button
          onClick={action.onClick}
          className="mt-2 text-xs font-semibold px-4 py-2 rounded-xl transition-all hover:opacity-90 active:scale-95"
          style={{ background: 'var(--accent)', color: 'var(--accent-ink, #090a0d)' }}
        >
          {action.label}
        </button>
      )}
    </div>
  )
}

export interface PortfolioPanelProps {
  onGoToTrade?: () => void
}

export default function PortfolioPanel({ onGoToTrade }: PortfolioPanelProps = {}) {
  const { address, isConnected } = useAccount()
  const { data, refresh } = usePortfolioData(address)

  const ready = data.status === 'ready' && data.holdings.length > 0
  // Memoised so the dashboard only redraws when the underlying data changes
  const bundle = useMemo(() => (ready ? buildBento(data) : null), [ready, data])

  if (!isConnected || !address) {
    return <EmptyState icon={<Wallet className="size-7" style={{ color: 'var(--subtle)' }} />} text="Connect your wallet to see your portfolio" />
  }

  const loading = data.status === 'loading' || data.status === 'idle'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <PieChart className="size-4" style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>Portfolio</span>
        </div>
        <button
          onClick={refresh}
          disabled={loading}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl transition-all hover:opacity-75 disabled:opacity-40"
          style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--muted)' }}
        >
          <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {loading && !bundle && (
        <div className="flex items-center justify-center gap-2 py-12" style={card}>
          <Loader2 className="size-5 animate-spin" style={{ color: 'var(--accent)' }} />
          <span className="text-sm" style={{ color: 'var(--muted)' }}>Reading your balances on Arc Testnet…</span>
        </div>
      )}

      {data.status === 'error' && (
        <div className="rounded-2xl px-4 py-3 text-sm text-center"
             style={{ background: 'rgba(255,122,149,0.08)', color: 'var(--danger)', border: '1px solid rgba(255,122,149,0.2)' }}>
          {data.error}
        </div>
      )}

      {data.status === 'ready' && data.registeredCount === 0 && (
        <EmptyState
          icon={<Info className="size-7" style={{ color: 'var(--subtle)' }} />}
          text="No currencies are registered on-chain yet"
          hint="The reserve owner has to create each currency before anyone can mint it."
        />
      )}

      {data.status === 'ready' && data.registeredCount > 0 && data.holdings.length === 0 && (
        <EmptyState
          icon={<PieChart className="size-7" style={{ color: 'var(--subtle)' }} />}
          text="You don't hold any Oream tokens yet"
          hint={`Mint country stablecoins with USDC. Wallet balance: ${data.walletUsdc.toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC`}
          action={onGoToTrade ? { label: 'Mint Stablecoins →', onClick: onGoToTrade } : undefined}
        />
      )}

      {bundle && (
        <>
          <FinanceBento
            data={bundle.data}
            config={bundle.config}
            title="Portfolio"
            subtitle={bundle.subtitle}
            credit={false}
          />
          <p className="text-xs px-2" style={{ color: 'var(--subtle)' }}>
            Values are what you would receive by redeeming today, in USDC. The chart shows your net mint/redeem
            deposits over time per token, ending at today's redeemable value. Tokens received by transfer are not counted as deposits.
          </p>
        </>
      )}

      {data.activityError && (
        <p className="text-xs px-2" style={{ color: 'var(--danger)' }}>{data.activityError} Balances above are still live.</p>
      )}
    </div>
  )
}
