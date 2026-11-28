/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
/**
 * UnifiedBalancePanel — Cross-chain USDC balance viewer + deposit
 * Uses @circle-fin/app-kit with wagmi EIP-1193 adapter
 */
import { useState } from 'react'
import { useAccount, useChainId, useSwitchChain } from 'wagmi'
import { createViemAdapterFromProvider } from '@circle-fin/adapter-viem-v2'
import { AppKit } from '@circle-fin/app-kit'
import type { EIP1193Provider } from 'viem'
import { sepolia, baseSepolia, arbitrumSepolia, arcTestnet } from 'viem/chains'
import { Layers, RefreshCw, Loader2, ArrowDownToLine, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'

const appKit = new AppKit()

interface SupportedChain { name: string; kitId: string; chainId: number; color: string }
const SUPPORTED: SupportedChain[] = [
  { name: 'Arc Testnet',      kitId: 'Arc_Testnet',       chainId: arcTestnet.id,    color: '#3b82f6' },
  { name: 'Eth Sepolia',      kitId: 'Ethereum_Sepolia',  chainId: sepolia.id,       color: '#6366f1' },
  { name: 'Base Sepolia',     kitId: 'Base_Sepolia',      chainId: baseSepolia.id,   color: '#2563eb' },
  { name: 'Arbitrum Sepolia', kitId: 'Arbitrum_Sepolia',  chainId: arbitrumSepolia.id, color: '#0ea5e9' },
]

interface ChainBalance { chain: string; confirmedBalance: string }
interface BalanceResult { totalConfirmedBalance?: string; breakdown?: { breakdown?: { breakdown?: ChainBalance[] }[] }[] }

const card: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.06)',
  backdropFilter: 'blur(24px) saturate(180%)',
  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: '24px',
}

export default function UnifiedBalancePanel() {
  const { connector, address } = useAccount()
  const chainId = useChainId()
  const { switchChainAsync } = useSwitchChain()

  const [balances, setBalances] = useState<BalanceResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [depositChain, setDepositChain] = useState<SupportedChain>(SUPPORTED[0])
  const [depositAmount, setDepositAmount] = useState('')
  const [depositing, setDepositing] = useState(false)

  async function getAdapter(requiredChainId: number) {
    if (!connector) throw new Error('Wallet not connected')
    if (chainId !== requiredChainId) await switchChainAsync({ chainId: requiredChainId })
    const provider = (await connector.getProvider()) as EIP1193Provider
    return createViemAdapterFromProvider({ provider })
  }

  async function fetchBalances() {
    if (!connector) return
    setLoading(true)
    try {
      const provider = (await connector.getProvider()) as EIP1193Provider
      const adapter = await createViemAdapterFromProvider({ provider })
      const result = await appKit.unifiedBalance.getBalances({ sources: { adapter }, networkType: 'testnet' })
      setBalances(result as BalanceResult)
    } catch (err) {
      toast.error('Could not fetch balances: ' + (err as Error)?.message?.slice(0, 80))
    } finally {
      setLoading(false)
    }
  }

  async function handleDeposit() {
    if (!connector || !depositAmount || parseFloat(depositAmount) <= 0) return
    setDepositing(true)
    try {
      const adapter = await getAdapter(depositChain.chainId)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await (appKit.unifiedBalance as any).deposit({ from: { adapter, chain: depositChain.kitId }, amount: depositAmount })
      toast.success(`Deposited ${depositAmount} USDC into unified balance!`)
      setDepositAmount('')
      // Auto-refresh balances
      const provider = (await connector.getProvider()) as EIP1193Provider
      const readAdapter = await createViemAdapterFromProvider({ provider })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const updated = await (appKit.unifiedBalance as any).getBalances({ sources: { adapter: readAdapter }, networkType: 'testnet' })
      setBalances(updated as BalanceResult)
      void result
    } catch (err) {
      const msg = (err as Error)?.message ?? ''
      if (msg.toLowerCase().includes('user rejected') || msg.toLowerCase().includes('denied')) toast.error('Cancelled.')
      else toast.error('Deposit failed: ' + msg.slice(0, 80))
    } finally {
      setDepositing(false)
    }
  }

  // Parse breakdown from nested API response
  const chainBreakdown: ChainBalance[] =
    balances?.breakdown?.[0]?.breakdown?.[0]?.breakdown ?? []

  const total = balances?.totalConfirmedBalance ?? null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2 rounded-2xl px-4 py-3"
           style={{ background: 'rgba(99,102,241,0.07)', border: '1px solid rgba(99,102,241,0.18)' }}>
        <Layers className="size-4 mt-0.5 shrink-0" style={{ color: '#6366f1' }} />
        <p className="text-xs" style={{ color: '#a5b4fc' }}>
          View your unified USDC balance across all testnets, and deposit into Circle's Gateway to enable instant cross-chain transfers.
        </p>
      </div>

      {/* Balance card */}
      <div className="flex flex-col gap-3 p-5" style={card}>
        <div className="h-0.5 -mx-5 -mt-5 mb-3 rounded-t-3xl"
             style={{ background: 'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899)' }} />

        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>Unified USDC balance</p>
            <p className="display text-3xl font-bold tabular-nums mt-0.5" style={{ color: 'var(--ink)' }}>
              {loading ? '—' : total !== null ? `$${parseFloat(total).toFixed(2)}` : address ? '—' : '—'}
            </p>
          </div>
          <button
            onClick={() => { void fetchBalances() }}
            disabled={!connector || loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium disabled:opacity-40"
            style={{ background: 'rgba(255,255,255,0.07)', color: 'var(--muted)' }}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            {balances ? 'Refresh' : 'Load balances'}
          </button>
        </div>

        {/* Per-chain breakdown */}
        {chainBreakdown.length > 0 && (
          <div className="flex flex-col gap-1.5 mt-1">
            {chainBreakdown.map(cb => {
              const chain = SUPPORTED.find(s => s.kitId === cb.chain)
              const bal = parseFloat(cb.confirmedBalance ?? '0')
              if (bal === 0) return null
              return (
                <div key={cb.chain} className="flex items-center justify-between px-3 py-2 rounded-xl"
                     style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                  <div className="flex items-center gap-2">
                    <div className="size-2 rounded-full" style={{ background: chain?.color ?? '#6366f1' }} />
                    <span className="text-xs" style={{ color: 'var(--ink)' }}>{chain?.name ?? cb.chain}</span>
                  </div>
                  <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>{bal.toFixed(2)} USDC</span>
                </div>
              )
            })}
          </div>
        )}

        {!connector && (
          <p className="text-xs text-center py-2" style={{ color: 'var(--subtle)' }}>Connect a wallet to view balances</p>
        )}
      </div>

      {/* Deposit into unified balance */}
      <div className="flex flex-col gap-3 p-5" style={card}>
        <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>Deposit into unified balance</p>

        {/* Chain selector */}
        <div className="flex gap-2 flex-wrap">
          {SUPPORTED.map(sc => (
            <button key={sc.kitId} onClick={() => setDepositChain(sc)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all"
              style={depositChain.kitId === sc.kitId
                ? { background: sc.color, color: '#fff' }
                : { background: 'rgba(255,255,255,0.07)', color: 'var(--ink)' }}>
              <div className="size-2 rounded-full" style={{ background: depositChain.kitId === sc.kitId ? '#fff' : sc.color }} />
              {sc.name}
            </button>
          ))}
        </div>

        <div className="rounded-2xl p-4" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px' }}>
          <input
            inputMode="decimal"
            value={depositAmount}
            onChange={e => { const v = e.target.value.replace(/[^0-9.]/g, ''); if (v === '' || /^\d*\.?\d*$/.test(v)) setDepositAmount(v) }}
            placeholder="0.00"
            className="display w-full bg-transparent text-3xl font-bold tabular-nums outline-none placeholder:opacity-25"
            style={{ color: 'var(--ink)' }}
          />
          <div className="mt-1 text-xs font-medium px-1" style={{ color: 'var(--muted)' }}>USDC from {depositChain.name}</div>
        </div>

        <button
          onClick={() => { void handleDeposit() }}
          disabled={!connector || !depositAmount || parseFloat(depositAmount) <= 0 || depositing}
          className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
          style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
        >
          {depositing
            ? <><Loader2 className="size-4 animate-spin" />Depositing…</>
            : <><ArrowDownToLine className="size-4" />Deposit to unified balance</>}
        </button>

        <div className="flex items-start gap-1.5 mt-1">
          <AlertCircle className="size-3.5 mt-0.5 shrink-0" style={{ color: 'var(--subtle)' }} />
          <p className="text-xs" style={{ color: 'var(--subtle)' }}>
            Deposits enter Circle Gateway. Withdrawals have a 7-day delay. Use the Bridge tab for simple one-time transfers.
          </p>
        </div>
      </div>
    </div>
  )
}
