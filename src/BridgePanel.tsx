/**
 * BridgePanel — CCTP cross-chain USDC bridge → Arc Testnet
 * Uses @circle-fin/app-kit + @circle-fin/adapter-viem-v2 with wagmi connector
 */
import { useState } from 'react'
import { useAccount, useChainId, useSwitchChain } from 'wagmi'
import { createViemAdapterFromProvider } from '@circle-fin/adapter-viem-v2'
import { AppKit } from '@circle-fin/app-kit'
import type { EIP1193Provider } from 'viem'
import { sepolia, baseSepolia, arbitrumSepolia } from 'viem/chains'
import { ArrowRight, Loader2, ExternalLink, AlertCircle, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'

const appKit = new AppKit()

interface SourceChain {
  name: string
  kitId: string          // App Kit chain identifier
  chainId: number        // wagmi / viem numeric chain ID
  flag: string
}

const SOURCE_CHAINS: SourceChain[] = [
  { name: 'Ethereum Sepolia', kitId: 'Ethereum_Sepolia', chainId: sepolia.id,        flag: '⟠' },
  { name: 'Base Sepolia',     kitId: 'Base_Sepolia',     chainId: baseSepolia.id,    flag: '🔵' },
  { name: 'Arbitrum Sepolia', kitId: 'Arbitrum_Sepolia', chainId: arbitrumSepolia.id,flag: '🔷' },
]

type BridgeStep = 'approve' | 'burn' | 'fetchAttestation' | 'mint'

interface StepState {
  state: 'pending' | 'active' | 'success' | 'error'
  txHash?: string
  explorerUrl?: string
}

const STEP_LABELS: Record<BridgeStep, string> = {
  approve: 'Approve USDC',
  burn: 'Burn on source chain',
  fetchAttestation: 'Circle attestation',
  mint: 'Mint on Arc Testnet',
}

const card: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.06)',
  backdropFilter: 'blur(24px) saturate(180%)',
  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: '24px',
}

export default function BridgePanel() {
  const { connector } = useAccount()
  const chainId = useChainId()
  const { switchChainAsync } = useSwitchChain()

  const [source, setSource] = useState<SourceChain>(SOURCE_CHAINS[0])
  const [amount, setAmount] = useState('')
  const [bridging, setBridging] = useState(false)
  const [steps, setSteps] = useState<Record<BridgeStep, StepState>>({
    approve:          { state: 'pending' },
    burn:             { state: 'pending' },
    fetchAttestation: { state: 'pending' },
    mint:             { state: 'pending' },
  })
  const [done, setDone] = useState(false)

  function resetSteps() {
    setSteps({ approve: { state: 'pending' }, burn: { state: 'pending' }, fetchAttestation: { state: 'pending' }, mint: { state: 'pending' } })
    setDone(false)
  }

  async function handleBridge() {
    if (!connector || !amount || parseFloat(amount) <= 0) return
    resetSteps()
    setBridging(true)

    try {
      // Switch wallet to source chain
      if (chainId !== source.chainId) {
        await switchChainAsync({ chainId: source.chainId })
      }

      const provider = (await connector.getProvider()) as EIP1193Provider
      const adapter = await createViemAdapterFromProvider({ provider })

      // Track step progress via kit events
      /* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
      appKit.on('bridgeStep' as Parameters<typeof appKit.on>[0], (event: unknown) => {
        const e = event as Record<string, any>
        const step = e?.step as Record<string, any> | undefined
        if (!step) return
        const stepName = step.name as BridgeStep | undefined
        if (!stepName) return
        setSteps(prev => ({
          ...prev,
          [stepName]: {
            state: (step.state === 'success' ? 'success' : step.state === 'error' ? 'error' : 'active') as StepState['state'],
            txHash:      step.txHash as string | undefined,
            explorerUrl: step.explorerUrl as string | undefined,
          },
        }))
      })
      /* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */

      /* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
      const result = await (appKit.bridge as (...a: any[]) => Promise<{ state: string }>)({
        from: { adapter, chain: source.kitId },
        to:   { adapter, chain: 'Arc_Testnet' },
        amount,
      })
      /* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */

      if (result.state === 'success') {
        setDone(true)
        toast.success(`Bridged ${amount} USDC to Arc Testnet!`)
        setAmount('')
      } else {
        toast.error('Bridge incomplete — check steps below.')
      }
    } catch (err) {
      const msg = (err as Error)?.message ?? ''
      if (msg.toLowerCase().includes('user rejected') || msg.toLowerCase().includes('denied')) {
        toast.error('Cancelled.')
      } else {
        toast.error('Bridge failed: ' + msg.slice(0, 80))
      }
    } finally {
      setBridging(false)
    }
  }

  const amountNum = parseFloat(amount) || 0
  const canBridge = !!connector && amountNum > 0 && !bridging

  return (
    <div className="flex flex-col gap-4">
      {/* Info banner */}
      <div className="flex items-start gap-2 rounded-2xl px-4 py-3"
           style={{ background: 'rgba(99,102,241,0.07)', border: '1px solid rgba(99,102,241,0.18)' }}>
        <AlertCircle className="size-4 mt-0.5 shrink-0" style={{ color: '#6366f1' }} />
        <p className="text-xs" style={{ color: '#a5b4fc' }}>
          Bridge USDC from another testnet into Arc Testnet via Circle's CCTP — then use it to mint stablecoins here.
        </p>
      </div>

      {/* Source chain selector */}
      <div className="flex flex-col gap-2 p-5" style={card}>
        <div className="h-0.5 -mx-5 -mt-5 mb-3 rounded-t-3xl"
             style={{ background: 'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899)' }} />

        <label className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Source chain</label>
        <div className="flex gap-2 flex-wrap">
          {SOURCE_CHAINS.map(sc => (
            <button
              key={sc.kitId}
              onClick={() => { setSource(sc); resetSteps() }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-all"
              style={source.kitId === sc.kitId
                ? { background: 'var(--accent)', color: '#fff' }
                : { background: 'rgba(255,255,255,0.07)', color: 'var(--ink)' }}
            >
              <span>{sc.flag}</span><span>{sc.name}</span>
            </button>
          ))}
        </div>

        {/* Arrow */}
        <div className="flex items-center gap-3 py-1 mt-1">
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
          <ArrowRight className="size-4" style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-medium" style={{ color: 'var(--accent)' }}>Arc Testnet</span>
          <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
        </div>

        {/* Amount */}
        <div className="rounded-2xl p-4" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px' }}>
          <input
            inputMode="decimal"
            value={amount}
            onChange={e => { const v = e.target.value.replace(/[^0-9.]/g, ''); if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v) }}
            placeholder="0.00"
            className="display w-full bg-transparent text-4xl font-bold tabular-nums outline-none placeholder:opacity-25"
            style={{ color: 'var(--ink)' }}
          />
          <div className="mt-1 text-xs font-medium px-1" style={{ color: 'var(--muted)' }}>USDC</div>
        </div>

        <button
          disabled={!canBridge}
          onClick={() => { void handleBridge() }}
          className="w-full rounded-2xl py-3.5 text-sm font-semibold text-white transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed mt-1"
          style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
        >
          {bridging
            ? <span className="flex items-center justify-center gap-2"><Loader2 className="size-4 animate-spin" />Bridging…</span>
            : `Bridge ${amountNum > 0 ? amountNum + ' ' : ''}USDC → Arc`}
        </button>
      </div>

      {/* Step tracker */}
      {(bridging || done || Object.values(steps).some(s => s.state !== 'pending')) && (
        <div className="flex flex-col gap-2 p-4 rounded-2xl" style={card}>
          <div className="text-xs font-semibold mb-1" style={{ color: 'var(--muted)' }}>CCTP steps</div>
          {(['approve', 'burn', 'fetchAttestation', 'mint'] as BridgeStep[]).map((step, idx) => {
            const s = steps[step]
            const isActive = s.state === 'active'
            const isSuccess = s.state === 'success'
            const isError = s.state === 'error'
            return (
              <div key={step} className="flex items-center justify-between py-2 px-3 rounded-xl"
                   style={{ background: isSuccess ? 'rgba(26,128,71,0.07)' : isError ? 'rgba(186,43,76,0.07)' : 'rgba(255,255,255,0.04)', border: `1px solid ${isSuccess ? 'rgba(26,128,71,0.18)' : isError ? 'rgba(186,43,76,0.18)' : 'rgba(255,255,255,0.07)'}` }}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono" style={{ color: 'var(--subtle)' }}>{idx + 1}</span>
                  <span className="text-xs font-medium" style={{ color: isSuccess ? 'var(--success)' : isError ? 'var(--danger)' : 'var(--ink)' }}>
                    {STEP_LABELS[step]}
                  </span>
                  {isActive && <Loader2 className="size-3 animate-spin" style={{ color: 'var(--accent)' }} />}
                  {isSuccess && <CheckCircle2 className="size-3" style={{ color: 'var(--success)' }} />}
                </div>
                {isSuccess && s.explorerUrl && (
                  <a href={s.explorerUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs hover:opacity-70" style={{ color: 'var(--accent)' }}>
                    <ExternalLink className="size-3" />Tx
                  </a>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
