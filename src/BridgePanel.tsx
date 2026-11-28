/**
 * BridgePanel — CCTP cross-chain USDC bridge → Arc Testnet
 * Uses @circle-fin/app-kit + @circle-fin/adapter-viem-v2 with wagmi connector
 */
import React, { useState, useEffect, useRef } from 'react'
import { useAccount, useChainId, useSwitchChain, useReadContract } from 'wagmi'
import { createViemAdapterFromProvider } from '@circle-fin/adapter-viem-v2'
import { AppKit } from '@circle-fin/app-kit'
import { erc20Abi, formatUnits, parseUnits, type EIP1193Provider } from 'viem'
import { sepolia, baseSepolia, arbitrumSepolia } from 'viem/chains'
import {
  ArrowRight,
  Loader2,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import { getUsdc } from '@/onchain-facts'
import ChainIcon from './components/ChainIcon'

const appKit = new AppKit()

export interface SourceChain {
  name: string
  kitId: string          // App Kit chain identifier
  chainId: number        // wagmi / viem numeric chain ID
  latency: string
}

export const SOURCE_CHAINS: SourceChain[] = [
  { name: 'Base Sepolia',     kitId: 'Base_Sepolia',     chainId: baseSepolia.id,     latency: '~1–2 min' },
  { name: 'Arbitrum Sepolia', kitId: 'Arbitrum_Sepolia', chainId: arbitrumSepolia.id, latency: '~1–2 min' },
  { name: 'Ethereum Sepolia', kitId: 'Ethereum_Sepolia', chainId: sepolia.id,         latency: '~12–15 min' },
]

type BridgeStep = 'approve' | 'burn' | 'fetchAttestation' | 'mint'

interface StepState {
  state: 'pending' | 'active' | 'success' | 'error'
  txHash?: string
  explorerUrl?: string
}

interface BridgeRecord {
  id: string
  amount: string
  fromChain: string
  toChain: string
  timestamp: number
  txHash?: string
}

const STEP_LABELS: Record<BridgeStep, string> = {
  approve: 'Approve USDC Spend',
  burn: 'Burn on Source Chain',
  fetchAttestation: 'Circle CCTP Attestation',
  mint: 'Mint Native USDC on Arc',
}

const cardStyle: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.06)',
  backdropFilter: 'blur(24px) saturate(180%)',
  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: '24px',
}

const innerStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '18px',
}

export default function BridgePanel() {
  const { address, connector } = useAccount()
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

  const isMountedRef = useRef(true)
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Source chain USDC configuration
  const sourceUsdcInfo = getUsdc(source.chainId)
  const sourceUsdcAddress = sourceUsdcInfo?.address as `0x${string}` | undefined
  const sourceDecimals = sourceUsdcInfo?.decimals ?? 6

  const { data: sourceBalance, refetch: refetchSourceBalance } = useReadContract({
    address: sourceUsdcAddress,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: source.chainId,
    query: { enabled: !!address && !!sourceUsdcAddress },
  })

  function resetSteps() {
    setSteps({
      approve:          { state: 'pending' },
      burn:             { state: 'pending' },
      fetchAttestation: { state: 'pending' },
      mint:             { state: 'pending' },
    })
    setDone(false)
  }

  const parsedAmountBigInt = (() => {
    try {
      const trimmed = amount.trim()
      if (!trimmed || parseFloat(trimmed) <= 0) return 0n
      return parseUnits(trimmed, sourceDecimals)
    } catch {
      return 0n
    }
  })()

  const hasInsufficientBalance =
    sourceBalance !== undefined && parsedAmountBigInt > 0n && parsedAmountBigInt > sourceBalance

  async function handleBridge() {
    if (!connector || parsedAmountBigInt <= 0n || hasInsufficientBalance || bridging) return
    resetSteps()
    setBridging(true)

    // Listener cleanup helper
    let cleanupListener: (() => void) | null = null

    try {
      // Switch wallet to source chain if needed
      if (chainId !== source.chainId) {
        await switchChainAsync({ chainId: source.chainId })
      }

      const provider = (await connector.getProvider()) as EIP1193Provider
      const adapter = await createViemAdapterFromProvider({ provider })

      // Track step progress via kit events
      /* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
      const handleStepEvent = (event: unknown) => {
        if (!isMountedRef.current) return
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
      }

      appKit.on('bridgeStep' as Parameters<typeof appKit.on>[0], handleStepEvent)
      cleanupListener = () => {
        try {
          appKit.off('bridgeStep' as Parameters<typeof appKit.off>[0], handleStepEvent)
        } catch {
          // ignore
        }
      }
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
        void refetchSourceBalance()

        // Safely persist to local bridge history
        try {
          const raw = localStorage.getItem('xreserve_bridge_history')
          let safeArray: BridgeRecord[] = []
          if (raw) {
            const parsed: unknown = JSON.parse(raw)
            if (Array.isArray(parsed)) {
              safeArray = parsed as BridgeRecord[]
            }
          }

          const newRecord: BridgeRecord = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            amount,
            fromChain: source.name,
            toChain: 'Arc Testnet',
            timestamp: Date.now(),
          }

          const updated = [newRecord, ...safeArray].slice(0, 10)
          localStorage.setItem('xreserve_bridge_history', JSON.stringify(updated))
          window.dispatchEvent(new Event('xreserve-bridge-history-update'))
        } catch {
          // ignore
        }

        setAmount('')
      } else {
        toast.error('Bridge incomplete — please verify transaction steps.')
      }
    } catch (err) {
      const msg = (err as Error)?.message ?? ''
      if (msg.toLowerCase().includes('user rejected') || msg.toLowerCase().includes('denied')) {
        toast.error('Transaction cancelled.')
      } else {
        toast.error('Bridge error: ' + msg.slice(0, 80))
      }
    } finally {
      if (cleanupListener) cleanupListener()
      if (isMountedRef.current) {
        setBridging(false)
      }
    }
  }

  const amountNum = parseFloat(amount) || 0
  const canBridge = !!connector && amountNum > 0 && !hasInsufficientBalance && !bridging

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Main Bridge Card */}
      <div className="p-5 flex flex-col gap-4" style={cardStyle}>
        {/* Spectral Header Strip */}
        <div
          className="h-0.5 -mx-5 -mt-5 mb-1 rounded-t-3xl"
          style={{ background: 'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899,#f59e0b,#10b981)' }}
        />

        {/* Info Banner (Unified Emerald Tone) */}
        <div className="flex items-start gap-2.5 rounded-2xl px-3.5 py-2.5 bg-emerald-500/[0.06] border border-emerald-500/15">
          <ShieldCheck className="size-4 mt-0.5 shrink-0 text-emerald-400" />
          <p className="text-xs text-emerald-200/90 leading-relaxed">
            Deposit native USDC from external testnets to Arc Testnet via Circle CCTP. Zero slippage, 1:1 burn & mint.
          </p>
        </div>

        {/* Source Network Selector */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-semibold text-zinc-400">Select Source Chain</label>
          <div className="grid grid-cols-3 gap-2">
            {SOURCE_CHAINS.map((sc) => {
              const isSelected = source.kitId === sc.kitId
              return (
                <button
                  key={sc.kitId}
                  disabled={bridging}
                  onClick={() => {
                    setSource(sc)
                    resetSteps()
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-medium transition-all ${
                    isSelected
                      ? 'bg-white/15 text-white font-semibold border border-white/20 shadow-md ring-1 ring-white/10'
                      : 'bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/[0.08] border border-white/[0.07]'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  <ChainIcon chainId={sc.chainId} size={16} />
                  <span className="truncate">{sc.name.replace(' Sepolia', '')}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Route Visualizer with Latency Badge */}
        <div className="p-3.5 rounded-2xl bg-black/30 border border-white/10 flex items-center justify-between min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <ChainIcon chainId={source.chainId} size={18} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{source.name}</div>
              <div className="text-[10px] text-zinc-400">Source Network</div>
            </div>
          </div>

          <div className="flex flex-col items-center px-2 shrink-0">
            <span className="text-[10px] font-mono text-amber-300 flex items-center gap-1 font-semibold">
              <Zap className="size-3" /> {source.latency}
            </span>
            <div className="flex items-center gap-1 my-0.5">
              <div className="w-8 sm:w-12 h-px bg-gradient-to-r from-transparent via-amber-300 to-amber-300" />
              <ArrowRight className="size-3 text-amber-300" />
            </div>
            <span className="text-[9px] text-zinc-500">Circle CCTP</span>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-xs tracking-wider shrink-0">
              ARC
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">Arc Testnet</div>
              <div className="text-[10px] text-emerald-400">Destination</div>
            </div>
          </div>
        </div>

        {/* Amount Input */}
        <div className="rounded-2xl p-4" style={innerStyle}>
          <div className="text-xs text-zinc-400 font-medium mb-1">Bridge Amount</div>
          <input
            inputMode="decimal"
            disabled={bridging}
            value={amount}
            onChange={(e) => {
              const v = e.target.value.replace(/[^0-9.]/g, '')
              if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
            }}
            placeholder="0.00"
            className="display w-full bg-transparent text-4xl sm:text-5xl font-extralight tabular-nums outline-none placeholder:text-zinc-700 text-white disabled:opacity-50"
          />
          <div className="mt-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white/10 text-zinc-200">
              USDC
            </span>
            {address ? (
              <button
                disabled={bridging || !sourceBalance}
                onClick={() => sourceBalance && setAmount(formatUnits(sourceBalance, sourceDecimals))}
                className="text-xs font-semibold text-amber-300 hover:text-amber-200 disabled:opacity-40 tabular-nums transition-colors"
              >
                {sourceBalance !== undefined
                  ? `Balance: ${parseFloat(formatUnits(sourceBalance, sourceDecimals)).toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC · Max`
                  : 'Fetching balance…'}
              </button>
            ) : (
              <span className="text-xs text-zinc-500">Connect wallet</span>
            )}
          </div>
        </div>

        {/* Insufficient Balance Alert */}
        {hasInsufficientBalance && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs">
            <AlertCircle className="size-4 shrink-0" />
            <span>Insufficient USDC balance on {source.name}.</span>
          </div>
        )}

        {/* Action Button (Cohesive #E8FF1F CTA) */}
        <button
          disabled={!canBridge}
          onClick={() => { void handleBridge() }}
          className="w-full rounded-2xl py-4 text-sm font-semibold transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 text-black shadow-lg"
          style={{ background: '#E8FF1F', boxShadow: '0 8px 24px -6px rgba(232,255,31,0.4)' }}
        >
          {bridging ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="size-4 animate-spin" />
              Bridging in progress…
            </span>
          ) : hasInsufficientBalance ? (
            'Insufficient USDC Balance'
          ) : (
            `Bridge ${amountNum > 0 ? `${amountNum} ` : ''}USDC → Arc Testnet`
          )}
        </button>
      </div>

      {/* Step Tracker (Approve → Burn → Attestation → Mint) */}
      {(bridging || done || Object.values(steps).some((s) => s.state !== 'pending')) && (
        <div className="p-4 flex flex-col gap-2.5" style={cardStyle}>
          <div className="text-xs font-semibold text-zinc-400">CCTP Attestation Pipeline</div>
          {(['approve', 'burn', 'fetchAttestation', 'mint'] as BridgeStep[]).map((step, idx) => {
            const s = steps[step]
            const isActive = s.state === 'active'
            const isSuccess = s.state === 'success'
            const isError = s.state === 'error'
            return (
              <div
                key={step}
                className="flex items-center justify-between py-2 px-3 rounded-xl transition-colors"
                style={{
                  background: isSuccess
                    ? 'rgba(16,185,129,0.08)'
                    : isError
                    ? 'rgba(239,68,68,0.08)'
                    : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${
                    isSuccess
                      ? 'rgba(16,185,129,0.2)'
                      : isError
                      ? 'rgba(239,68,68,0.2)'
                      : 'rgba(255,255,255,0.07)'
                  }`,
                }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-mono text-zinc-500">{idx + 1}</span>
                  <span
                    className={`text-xs font-medium ${
                      isSuccess
                        ? 'text-emerald-400'
                        : isError
                        ? 'text-rose-400'
                        : isActive
                        ? 'text-white'
                        : 'text-zinc-400'
                    }`}
                  >
                    {STEP_LABELS[step]}
                  </span>
                  {isActive && <Loader2 className="size-3 animate-spin text-amber-300" />}
                  {isSuccess && <CheckCircle2 className="size-3.5 text-emerald-400" />}
                  {isError && <AlertCircle className="size-3.5 text-rose-400" />}
                </div>

                {isSuccess && s.explorerUrl && (
                  <a
                    href={s.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200 transition-colors"
                  >
                    <span>Tx</span>
                    <ExternalLink className="size-3" />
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
