/**
 * Oream Factory — Multi-Currency Stablecoin Mint
 * Deposit USDC → mint bdtX / eurX / arsX / any country stablecoin at live forex rate
 * Redeem any fxToken back to USDC pro-rata
 */

import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  useAccount,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useSwitchChain,
} from 'wagmi'
import { erc20Abi, formatUnits, parseUnits } from 'viem'
import { arcTestnet } from 'viem/chains'
import {
  ExternalLink,
  ChevronDown,
  ArrowDownUp,
  Loader2,
  Info,
  AlertTriangle,
  Clock,
  PieChart,
  Layers,
  History,
  ArrowLeftRight,
  CreditCard,
  Fingerprint,
} from 'lucide-react'
import { toast } from 'sonner'
import { getUsdc, buildTxExplorerUrl } from '@/onchain-facts'
import HeaderNav, { HubId } from './components/HeaderNav'
import TradeIntelligencePanel, { Currency } from './components/TradeIntelligencePanel'
import TransferIntelligencePanel from './components/TransferIntelligencePanel'
import BridgePanel from './BridgePanel'
import PasskeyPanel from './PasskeyPanel'
import UnifiedBalancePanel from './UnifiedBalancePanel'
import OnrampPanel from './OnrampPanel'
import HistoryPanel from './HistoryPanel'
import DashboardPanel from './DashboardPanel'
import PortfolioPanel from './PortfolioPanel'
import LandingPage from './components/LandingPage'

// ── Contract constants ────────────────────────────────────────────────────────
const CHAIN_ID = arcTestnet.id // 5042002
const FACTORY_ADDRESS = '0x69c025a6d12262620a132d6fb482c72d521a5385' as const
const USDC_ADDRESS = (getUsdc(CHAIN_ID)?.address ?? '0x3600000000000000000000000000000000000000') as `0x${string}`
const USDC_DECIMALS = getUsdc(CHAIN_ID)?.decimals ?? 6

const FACTORY_ABI = [
  // write
  { name: 'mint',     type: 'function', stateMutability: 'nonpayable', inputs: [{ name: 'code', type: 'string' }, { name: 'usdcAmount', type: 'uint256' }], outputs: [] },
  { name: 'redeem',   type: 'function', stateMutability: 'nonpayable', inputs: [{ name: 'code', type: 'string' }, { name: 'fxAmount',   type: 'uint256' }], outputs: [] },
  // view
  { name: 'tokens',       type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'address' }] },
  { name: 'usdcReserve',  type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'uint256' }] },
  { name: 'rates',        type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'uint256' }] },
  { name: 'rateUpdatedAt',type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'uint256' }] },
] as const

// ── Supported currencies ──────────────────────────────────────────────────────
const CURRENCIES: Currency[] = [
  { code: 'BDT', name: 'Bangladeshi Taka',    flag: '🇧🇩', symbol: '৳',  ticker: 'bdtX' },
  { code: 'EUR', name: 'Euro',                flag: '🇪🇺', symbol: '€',  ticker: 'eurX' },
  { code: 'GBP', name: 'British Pound',       flag: '🇬🇧', symbol: '£',  ticker: 'gbpX' },
  { code: 'INR', name: 'Indian Rupee',        flag: '🇮🇳', symbol: '₹',  ticker: 'inrX' },
  { code: 'JPY', name: 'Japanese Yen',        flag: '🇯🇵', symbol: '¥',  ticker: 'jpyX' },
  { code: 'ARS', name: 'Argentine Peso',      flag: '🇦🇷', symbol: '$',  ticker: 'arsX' },
  { code: 'SAR', name: 'Saudi Riyal',         flag: '🇸🇦', symbol: '﷼', ticker: 'sarX' },
  { code: 'ZWL', name: 'Zimbabwean Dollar',   flag: '🇿🇼', symbol: 'Z$', ticker: 'zwlX' },
  { code: 'NGN', name: 'Nigerian Naira',      flag: '🇳🇬', symbol: '₦',  ticker: 'ngnX' },
  { code: 'PKR', name: 'Pakistani Rupee',     flag: '🇵🇰', symbol: '₨',  ticker: 'pkrX' },
  { code: 'CAD', name: 'Canadian Dollar',     flag: '🇨🇦', symbol: 'C$', ticker: 'cadX' },
  { code: 'AUD', name: 'Australian Dollar',   flag: '🇦🇺', symbol: 'A$', ticker: 'audX' },
  { code: 'CHF', name: 'Swiss Franc',         flag: '🇨🇭', symbol: 'Fr', ticker: 'chfX' },
  { code: 'BRL', name: 'Brazilian Real',      flag: '🇧🇷', symbol: 'R$', ticker: 'brlX' },
  { code: 'CNY', name: 'Chinese Yuan',        flag: '🇨🇳', symbol: '¥',  ticker: 'cnyX' },
  { code: 'MXN', name: 'Mexican Peso',        flag: '🇲🇽', symbol: '$',  ticker: 'mxnX' },
  { code: 'AED', name: 'UAE Dirham',          flag: '🇦🇪', symbol: 'د.إ',ticker: 'aedX' },
  { code: 'ZAR', name: 'South African Rand',  flag: '🇿🇦', symbol: 'R',  ticker: 'zarX' },
  { code: 'KRW', name: 'South Korean Won',    flag: '🇰🇷', symbol: '₩',  ticker: 'krwX' },
  { code: 'TRY', name: 'Turkish Lira',        flag: '🇹🇷', symbol: '₺',  ticker: 'tryX' },
  { code: 'SGD', name: 'Singapore Dollar',    flag: '🇸🇬', symbol: 'S$', ticker: 'sgdX' },
  { code: 'IDR', name: 'Indonesian Rupiah',   flag: '🇮🇩', symbol: 'Rp', ticker: 'idrX' },
  { code: 'PHP', name: 'Philippine Peso',     flag: '🇵🇭', symbol: '₱',  ticker: 'phpX' },
  { code: 'SEK', name: 'Swedish Krona',       flag: '🇸🇪', symbol: 'kr', ticker: 'sekX' },
  { code: 'THB', name: 'Thai Baht',           flag: '🇹🇭', symbol: '฿',  ticker: 'thbX' },
]

// ── Forex hook ────────────────────────────────────────────────────────────────
interface ForexState {
  rates: Record<string, number>
  loading: boolean
  error: string | null
  updatedAt: Date | null
}

function useForexRates() {
  const [state, setState] = useState<ForexState>({ rates: {}, loading: true, error: null, updatedAt: null })
  const cacheRef = useRef<{ rates: Record<string, number>; ts: number } | null>(null)

  const fetch_ = useCallback(async (silent = false) => {
    if (cacheRef.current && Date.now() - cacheRef.current.ts < 5 * 60_000) {
      setState(s => ({ ...s, rates: cacheRef.current!.rates, loading: false, error: null }))
      return
    }
    if (!silent) setState(s => ({ ...s, loading: true, error: null }))
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD')
      const json = await res.json() as { rates?: Record<string, number> }
      if (json.rates) {
        cacheRef.current = { rates: json.rates, ts: Date.now() }
        setState({ rates: json.rates, loading: false, error: null, updatedAt: new Date() })
        return
      }
    } catch { /* fall through to backup */ }
    try {
      const res = await fetch('https://api.frankfurter.app/latest?from=USD')
      const json = await res.json() as { rates?: Record<string, number> }
      if (json.rates) {
        cacheRef.current = { rates: { ...json.rates, USD: 1 }, ts: Date.now() }
        setState({ rates: { ...json.rates, USD: 1 }, loading: false, error: null, updatedAt: new Date() })
        return
      }
    } catch { /* both failed */ }
    setState(s => ({ ...s, loading: false, error: 'Rate feed unavailable' }))
  }, [])

  useEffect(() => { void fetch_(false) }, [fetch_])

  return { ...state, refresh: () => { cacheRef.current = null; void fetch_(false) } }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmt(n: bigint | undefined, decimals: number, dp = 4): string {
  if (n === undefined) return '—'
  const s = formatUnits(n, decimals)
  const num = parseFloat(s)
  if (num === 0) return '0'
  if (num < 0.0001) return '< 0.0001'
  return num.toLocaleString('en-US', { maximumFractionDigits: dp, minimumFractionDigits: 2 })
}

function fmtFiat(amount: number, symbol: string): string {
  if (!isFinite(amount) || amount === 0) return '—'
  return `${symbol}${amount.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`
}

function parseOnchainError(err: unknown): string {
  const msg = (err as Error)?.message?.toLowerCase() ?? ''
  if (msg.includes('user rejected') || msg.includes('denied')) return 'Transaction cancelled.'
  if (msg.includes('insufficient') && msg.includes('balance')) return 'Insufficient balance.'
  if (msg.includes('ratestale')) return 'Forex rate is stale (>1h). The oracle needs to update rates first.'
  if (msg.includes('ratenotset')) return 'No rate set for this currency yet.'
  if (msg.includes('currencynotfound')) return 'Currency not yet registered on-chain.'
  if (msg.includes('reverted')) return 'Transaction failed — check allowance and balance.'
  return 'Something went wrong. Please try again.'
}

type Tab = 'mint' | 'redeem'
type PortfolioSubTab = 'holdings' | 'balances' | 'history'
type TransferSubTab = 'bridge' | 'onramp' | 'passkey'

// ── Glass style constants ─────────────────────────────────────────────────────
const cardStyle: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: '24px',
}
const innerStyle: React.CSSProperties = {
  background: 'var(--surface-muted)',
  border: '1px solid var(--border)',
  borderRadius: '18px',
}

// ── App Component ─────────────────────────────────────────────────────────────
export default function App() {
  const { address, isConnected, chainId } = useAccount()
  const { switchChain } = useSwitchChain()
  const wrongChain = isConnected && chainId !== CHAIN_ID

  // Top-level navigation hubs (Uniswap-style)
  const [activeHub, setActiveHub] = useState<HubId>('overview')
  const [portfolioSubTab, setPortfolioSubTab] = useState<PortfolioSubTab>('holdings')
  const [transferSubTab, setTransferSubTab] = useState<TransferSubTab>('bridge')

  // Trade state
  const [tab, setTab] = useState<Tab>('mint')
  const [currency, setCurrency] = useState<Currency>(CURRENCIES[0]) // BDT default
  const [amount, setAmount] = useState('')
  const [dropOpen, setDropOpen] = useState(false)
  const [nowSecs, setNowSecs] = useState(() => Math.floor(Date.now() / 1000))

  useEffect(() => {
    const timer = setInterval(() => setNowSecs(Math.floor(Date.now() / 1000)), 15_000)
    return () => clearInterval(timer)
  }, [])

  const { rates, loading: ratesLoading, error: ratesError, updatedAt: ratesAt, refresh: refreshRates } = useForexRates()

  // ── On-chain reads ──────────────────────────────────────────────────────────
  const { data: usdcBalance, refetch: refetchUsdc } = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address },
  })

  const { data: usdcAllowance, refetch: refetchAllowance } = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, FACTORY_ADDRESS] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address },
  })

  // FxToken address for selected currency
  const { data: fxTokenAddress, refetch: refetchFxAddr } = useReadContract({
    address: FACTORY_ADDRESS,
    abi: FACTORY_ABI,
    functionName: 'tokens',
    args: [currency.code],
    chainId: CHAIN_ID,
  })

  // FxToken balance of user
  const { data: fxBalance, refetch: refetchFx } = useReadContract({
    address: fxTokenAddress,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address && !!fxTokenAddress && fxTokenAddress !== '0x0000000000000000000000000000000000000000' },
  })

  // FxToken total supply
  const { data: fxSupply, refetch: refetchSupply } = useReadContract({
    address: fxTokenAddress,
    abi: erc20Abi,
    functionName: 'totalSupply',
    chainId: CHAIN_ID,
    query: { enabled: !!fxTokenAddress && fxTokenAddress !== '0x0000000000000000000000000000000000000000' },
  })

  // USDC reserve for this currency
  const { data: usdcReserve, refetch: refetchReserve } = useReadContract({
    address: FACTORY_ADDRESS,
    abi: FACTORY_ABI,
    functionName: 'usdcReserve',
    args: [currency.code],
    chainId: CHAIN_ID,
  })

  // Oracle rate age for selected currency (for freshness dot)
  const { data: onChainRateUpdatedAt, refetch: refetchRateAge } = useReadContract({
    address: FACTORY_ADDRESS,
    abi: FACTORY_ABI,
    functionName: 'rateUpdatedAt',
    args: [currency.code],
    chainId: CHAIN_ID,
  })

  // FxToken allowance to factory (for redeem)
  const { data: fxAllowance, refetch: refetchFxAllowance } = useReadContract({
    address: fxTokenAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, FACTORY_ADDRESS] : undefined,
    chainId: CHAIN_ID,
    query: { enabled: !!address && !!fxTokenAddress && fxTokenAddress !== '0x0000000000000000000000000000000000000000' },
  })

  const currencyRegistered = !!fxTokenAddress && fxTokenAddress !== '0x0000000000000000000000000000000000000000'

  // ── Write hooks ─────────────────────────────────────────────────────────────
  const {
    writeContract: writeApproveUsdc,
    data: approveUsdcHash,
    isPending: approvingUsdc,
    reset: resetApproveUsdc,
  } = useWriteContract()

  const {
    writeContract: writeApproveFx,
    data: approveFxHash,
    isPending: approvingFx,
    reset: resetApproveFx,
  } = useWriteContract()

  const {
    writeContract: writeMint,
    data: mintHash,
    isPending: minting,
    reset: resetMint,
  } = useWriteContract()

  const {
    writeContract: writeRedeem,
    data: redeemHash,
    isPending: redeeming,
    reset: resetRedeem,
  } = useWriteContract()

  const { isLoading: confirmingApproveUsdc, isSuccess: approvedUsdc } =
    useWaitForTransactionReceipt({ hash: approveUsdcHash })

  const { isLoading: confirmingApproveFx, isSuccess: approvedFx } =
    useWaitForTransactionReceipt({ hash: approveFxHash })

  const { isLoading: confirmingMint, isSuccess: mintSuccess } =
    useWaitForTransactionReceipt({ hash: mintHash })

  const { isLoading: confirmingRedeem, isSuccess: redeemSuccess } =
    useWaitForTransactionReceipt({ hash: redeemHash })

  // Refetch after tx confirmation
  const refetchAll = useCallback(() => {
    void refetchUsdc()
    void refetchFx()
    void refetchAllowance()
    void refetchFxAllowance()
    void refetchSupply()
    void refetchReserve()
    void refetchFxAddr()
    void refetchRateAge()
  }, [refetchUsdc, refetchFx, refetchAllowance, refetchFxAllowance, refetchSupply, refetchReserve, refetchFxAddr, refetchRateAge])

  useEffect(() => {
    if (approvedUsdc || approvedFx || mintSuccess || redeemSuccess) {
      refetchAll()
    }
  }, [approvedUsdc, approvedFx, mintSuccess, redeemSuccess, refetchAll])

  useEffect(() => {
    if (mintSuccess) {
      toast.success(`${currency.ticker} minted!`)
      setTimeout(() => setAmount(''), 0)
    }
  }, [mintSuccess, currency.ticker])

  useEffect(() => {
    if (redeemSuccess) {
      toast.success('Redeemed to USDC!')
      setTimeout(() => setAmount(''), 0)
    }
  }, [redeemSuccess])

  // Refetch when currency changes
  useEffect(() => {
    void refetchFxAddr()
    void refetchFx()
    void refetchSupply()
    void refetchReserve()
    void refetchFxAllowance()
    void refetchRateAge()
  }, [currency.code, refetchFxAddr, refetchFx, refetchSupply, refetchReserve, refetchFxAllowance, refetchRateAge])

  // ── Derived values ──────────────────────────────────────────────────────────
  const fxRate = rates[currency.code] ?? 0
  const usdcAmountNum = parseFloat(amount) || 0

  const supplyNum = fxSupply ? Number(formatUnits(fxSupply, 6)) : 0
  const reserveNum = usdcReserve ? Number(formatUnits(usdcReserve, 6)) : 0

  let fxOutEstimate = 0
  if (tab === 'mint' && usdcAmountNum > 0 && fxRate > 0) {
    if (supplyNum === 0 || reserveNum === 0) {
      fxOutEstimate = usdcAmountNum * fxRate
    } else {
      fxOutEstimate = usdcAmountNum * supplyNum / reserveNum
    }
  }

  const fxInNum = parseFloat(amount) || 0
  let usdcOutEstimate = 0
  if (tab === 'redeem' && fxInNum > 0 && supplyNum > 0 && reserveNum > 0) {
    usdcOutEstimate = fxInNum * reserveNum / supplyNum
  }

  const parsedUsdc = (() => {
    try { return usdcAmountNum > 0 ? parseUnits(usdcAmountNum.toString(), USDC_DECIMALS) : 0n } catch { return 0n }
  })()
  const parsedFx = (() => {
    try { return fxInNum > 0 ? parseUnits(fxInNum.toString(), 6) : 0n } catch { return 0n }
  })()

  const needsUsdcApproval = tab === 'mint' && parsedUsdc > 0n && (usdcAllowance ?? 0n) < parsedUsdc
  const needsFxApproval   = tab === 'redeem' && parsedFx > 0n && (fxAllowance ?? 0n) < parsedFx

  const busyMint   = minting || confirmingMint
  const busyRedeem = redeeming || confirmingRedeem
  const busyApproveUsdc = approvingUsdc || confirmingApproveUsdc
  const busyApproveFx   = approvingFx || confirmingApproveFx
  const anyBusy = busyMint || busyRedeem || busyApproveUsdc || busyApproveFx

  const lastHash = tab === 'mint' ? mintHash : redeemHash
  const lastSuccess = tab === 'mint' ? mintSuccess : redeemSuccess

  // ── Handlers ─────────────────────────────────────────────────────────────────
  function handleApproveUsdc() {
    writeApproveUsdc({
      address: USDC_ADDRESS,
      abi: erc20Abi,
      functionName: 'approve',
      args: [FACTORY_ADDRESS, parsedUsdc],
      chainId: CHAIN_ID,
    }, { onError: (e) => toast.error(parseOnchainError(e)) })
  }

  function handleApproveFx() {
    if (!fxTokenAddress) return
    writeApproveFx({
      address: fxTokenAddress,
      abi: erc20Abi,
      functionName: 'approve',
      args: [FACTORY_ADDRESS, parsedFx],
      chainId: CHAIN_ID,
    }, { onError: (e) => toast.error(parseOnchainError(e)) })
  }

  function handleMint() {
    writeMint({
      address: FACTORY_ADDRESS,
      abi: FACTORY_ABI,
      functionName: 'mint',
      args: [currency.code, parsedUsdc],
      chainId: CHAIN_ID,
    }, { onError: (e) => toast.error(parseOnchainError(e)) })
  }

  function handleRedeem() {
    writeRedeem({
      address: FACTORY_ADDRESS,
      abi: FACTORY_ABI,
      functionName: 'redeem',
      args: [currency.code, parsedFx],
      chainId: CHAIN_ID,
    }, { onError: (e) => toast.error(parseOnchainError(e)) })
  }

  function handlePrimary() {
    if (wrongChain) { switchChain({ chainId: CHAIN_ID }); return }
    if (tab === 'mint') {
      if (needsUsdcApproval) {
        handleApproveUsdc()
      } else {
        handleMint()
      }
    } else {
      if (needsFxApproval) {
        handleApproveFx()
      } else {
        handleRedeem()
      }
    }
  }

  function handleTabSwitch(next: Tab) {
    setTab(next)
    setAmount('')
    resetMint(); resetRedeem(); resetApproveUsdc(); resetApproveFx()
  }

  function handleCurrencySelect(c: Currency) {
    setCurrency(c)
    setDropOpen(false)
    setAmount('')
    resetMint(); resetRedeem(); resetApproveUsdc(); resetApproveFx()
  }

  // ── Button label ─────────────────────────────────────────────────────────────
  const btnLabel = (() => {
    if (!isConnected) return 'Connect Wallet'
    if (wrongChain)   return 'Switch to Arc Testnet'
    if (busyApproveUsdc) return <span className="flex items-center justify-center gap-2"><Loader2 className="size-4 animate-spin" />{confirmingApproveUsdc ? 'Approving...' : 'Confirm in wallet...'}</span>
    if (busyApproveFx)   return <span className="flex items-center justify-center gap-2"><Loader2 className="size-4 animate-spin" />{confirmingApproveFx ? 'Approving...' : 'Confirm in wallet...'}</span>
    if (busyMint)    return <span className="flex items-center justify-center gap-2"><Loader2 className="size-4 animate-spin" />{confirmingMint ? 'Confirming...' : 'Confirm in wallet...'}</span>
    if (busyRedeem)  return <span className="flex items-center justify-center gap-2"><Loader2 className="size-4 animate-spin" />{confirmingRedeem ? 'Confirming...' : 'Confirm in wallet...'}</span>
    if (tab === 'mint')   return needsUsdcApproval ? `Approve USDC` : `Mint ${currency.ticker}`
    return needsFxApproval ? `Approve ${currency.ticker}` : `Redeem ${currency.ticker}`
  })()

  const btnDisabled = anyBusy || (!wrongChain && (
    (tab === 'mint'   && (parsedUsdc === 0n || !currencyRegistered)) ||
    (tab === 'redeem' && (parsedFx === 0n   || !currencyRegistered))
  ))

  const priceImpactPct = (() => {
    if (tab !== 'mint' || usdcAmountNum <= 0 || reserveNum <= 0) return 0
    return (usdcAmountNum / reserveNum) * 100
  })()
  const showPriceImpact = priceImpactPct >= 10

  const rateAgeSecs = onChainRateUpdatedAt && onChainRateUpdatedAt > 0n
    ? nowSecs - Number(onChainRateUpdatedAt)
    : null

  const rateFreshness: 'green' | 'yellow' | 'red' | 'none' = (() => {
    if (rateAgeSecs === null) return 'none'
    const m = rateAgeSecs / 60
    if (m < 30)  return 'green'
    if (m < 55)  return 'yellow'
    return 'red'
  })()

  const freshDotColor = { green: '#10b981', yellow: '#f59e0b', red: '#ef4444', none: '#94a3b8' }[rateFreshness]
  const freshDotTitle = {
    green:  `Rate fresh — updated ${Math.floor((rateAgeSecs ?? 0) / 60)}m ago`,
    yellow: `Rate aging — updated ${Math.floor((rateAgeSecs ?? 0) / 60)}m ago`,
    red:    `Rate stale — ${Math.floor((rateAgeSecs ?? 0) / 60)}m old, minting blocked`,
    none:   'No oracle rate set on-chain yet',
  }[rateFreshness]

  const spectral = 'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899,#f59e0b,#10b981)'

  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-start px-4 py-6 pb-24 text-white"
      style={{ background: 'var(--bg-gradient, #0b0b0d)' }}
    >
      {/* ── Uniswap-Style Global Header ────────────────────────────────────── */}
      <HeaderNav activeHub={activeHub} onSelectHub={setActiveHub} />

      {/* ── Main Canvas (Unified max-w-6xl for consistent layout) ────────────── */}
      <main className="w-full max-w-6xl flex flex-col gap-6">

        {/* 0. OVERVIEW / LANDING PAGE */}
        {activeHub === 'overview' && <LandingPage onSelectHub={setActiveHub} />}

        {/* 1. TRADE HUB (2-Column Desktop Grid) */}
        {activeHub === 'trade' && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Focused Mint & Redeem Card */}
            <div className="lg:col-span-7 flex flex-col gap-4 max-w-xl mx-auto w-full lg:max-w-none">
              <div className="flex flex-col gap-3.5 p-5" style={cardStyle}>
                {/* Spectral bar */}
                <div className="h-0.5 -mx-5 -mt-5 mb-2 rounded-t-3xl" style={{ background: spectral }} />

                {/* Sub-Tabs: Mint vs Redeem (Uniswap-style segmented control) */}
                <div className="flex gap-1.5 p-1 rounded-2xl bg-black/30 border border-white/10">
                  {(['mint', 'redeem'] as Tab[]).map((t) => (
                    <button
                      key={t}
                      onClick={() => handleTabSwitch(t)}
                      className={`flex-1 rounded-xl py-2 text-sm font-semibold transition-all capitalize ${
                        tab === t
                          ? 'bg-white/15 text-white shadow-sm border border-white/10'
                          : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                      }`}
                    >
                      {t === 'mint' ? 'Deposit & Mint' : 'Redeem to USDC'}
                    </button>
                  ))}
                </div>

                {/* Currency Selector */}
                <div className="relative">
                  <button
                    onClick={() => setDropOpen((o) => !o)}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-2xl hover:bg-white/[0.08] transition-colors"
                    style={innerStyle}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{currency.flag}</span>
                      <div className="text-left">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">{currency.name}</span>
                          <span className="text-xs font-bold px-1.5 py-0.5 rounded-md bg-amber-400/15 text-amber-300">
                            {currency.ticker}
                          </span>
                          <span
                            className="size-2 rounded-full shrink-0"
                            style={{ background: freshDotColor, boxShadow: `0 0 5px ${freshDotColor}` }}
                            title={freshDotTitle}
                          />
                        </div>
                        <div className="text-xs text-zinc-400">
                          {ratesLoading
                            ? 'Loading rate...'
                            : ratesError
                            ? 'Rate unavailable'
                            : fxRate > 0
                            ? `1 USD = ${fxRate.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${currency.code}`
                            : 'Rate unavailable'}
                        </div>
                      </div>
                    </div>
                    <ChevronDown
                      className="size-4 text-zinc-400 transition-transform duration-200"
                      style={{ transform: dropOpen ? 'rotate(180deg)' : 'none' }}
                    />
                  </button>

                  {/* Dropdown Menu */}
                  {dropOpen && (
                    <div
                      className="absolute top-full mt-2 w-full z-50 overflow-y-auto rounded-2xl py-2 max-h-72 border border-white/10 shadow-2xl"
                      style={{ background: '#111114' }}
                    >
                      {CURRENCIES.map((c) => (
                        <button
                          key={c.code}
                          onClick={() => handleCurrencySelect(c)}
                          className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/10 transition-colors text-left"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-xl">{c.flag}</span>
                            <div>
                              <div className="text-sm font-medium text-white">{c.name}</div>
                              <div className="text-xs text-zinc-400">
                                {c.ticker} ·{' '}
                                {rates[c.code]
                                  ? `1 USD = ${rates[c.code].toLocaleString('en-US', { maximumFractionDigits: 2 })} ${c.code}`
                                  : '—'}
                              </div>
                            </div>
                          </div>
                          {c.code === currency.code && (
                            <span className="size-2 rounded-full bg-amber-400" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Amount Input */}
                <div className="rounded-2xl p-4" style={innerStyle}>
                  <div className="text-xs text-zinc-400 font-medium mb-1">
                    {tab === 'mint' ? 'You pay (collateral)' : 'You burn (stablecoin)'}
                  </div>
                  <input
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => {
                      const v = e.target.value.replace(/[^0-9.]/g, '')
                      if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        if (tab === 'mint') void handleMint()
                        else void handleRedeem()
                      }
                    }}
                    placeholder="0.00"
                    className="display w-full bg-transparent text-4xl sm:text-5xl font-extralight tabular-nums outline-none placeholder:text-zinc-700 text-white"
                  />
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white/10 text-zinc-200">
                      {tab === 'mint' ? 'USDC' : currency.ticker}
                    </span>
                    {tab === 'mint' ? (
                      <button
                        onClick={() => usdcBalance && setAmount(formatUnits(usdcBalance, USDC_DECIMALS))}
                        disabled={!usdcBalance}
                        className="text-xs font-semibold text-amber-300 hover:text-amber-200 disabled:opacity-40 tabular-nums transition-colors"
                      >
                        {usdcBalance !== undefined ? `Balance: ${fmt(usdcBalance, USDC_DECIMALS, 2)} USDC · Max` : 'Balance: 0.00'}
                      </button>
                    ) : (
                      <button
                        onClick={() => fxBalance && setAmount(formatUnits(fxBalance, 6))}
                        disabled={!fxBalance}
                        className="text-xs font-semibold text-amber-300 hover:text-amber-200 disabled:opacity-40 tabular-nums transition-colors"
                      >
                        {fxBalance !== undefined ? `Balance: ${fmt(fxBalance, 6, 2)} ${currency.ticker} · Max` : 'Balance: 0.00'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Arrow Switch Icon */}
                <div className="flex justify-center -my-1">
                  <div className="size-8 rounded-xl flex items-center justify-center bg-white/10 text-zinc-400">
                    <ArrowDownUp className="size-4" />
                  </div>
                </div>

                {/* You Receive Preview */}
                <div className="rounded-2xl px-4 py-3.5" style={innerStyle}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">You receive</span>
                    <span className="text-xs font-semibold text-zinc-300">{tab === 'mint' ? currency.ticker : 'USDC'}</span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="display text-3xl sm:text-4xl font-extralight tabular-nums text-white">
                      {tab === 'mint'
                        ? fxOutEstimate > 0 ? fxOutEstimate.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '0.00'
                        : usdcOutEstimate > 0 ? usdcOutEstimate.toLocaleString('en-US', { maximumFractionDigits: 6 }) : '0.00'}
                    </span>
                    <span className="text-sm font-medium text-zinc-400">
                      {tab === 'mint' ? currency.ticker : 'USDC'}
                    </span>
                  </div>
                  {tab === 'mint' && fxRate > 0 && usdcAmountNum > 0 && (
                    <div className="text-xs mt-1 text-zinc-400 font-mono">
                      ≈ {fmtFiat(usdcAmountNum * fxRate, currency.symbol)} {currency.code} at live rate
                    </div>
                  )}
                  {tab === 'redeem' && fxInNum > 0 && fxRate > 0 && usdcOutEstimate > 0 && (
                    <div className="text-xs mt-1 text-zinc-400 font-mono">
                      ≈ {fmtFiat(usdcOutEstimate * fxRate, currency.symbol)} {currency.code}
                    </div>
                  )}
                </div>

                {/* Warnings */}
                {showPriceImpact && tab === 'mint' && (
                  <div className="flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/20">
                    <AlertTriangle className="size-4 mt-0.5 shrink-0 text-amber-400" />
                    <p className="text-xs text-amber-200">
                      <strong>Large mint:</strong> Your deposit is {priceImpactPct.toFixed(1)}% of this reserve pool.
                      Pro-rata share allocation protects pool solvency.
                    </p>
                  </div>
                )}

                {rateFreshness === 'red' && tab === 'mint' && currencyRegistered && (
                  <div className="flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 bg-rose-500/10 border border-rose-500/20">
                    <Clock className="size-4 mt-0.5 shrink-0 text-rose-400" />
                    <p className="text-xs text-rose-200">
                      Oracle rate is stale ({Math.floor((rateAgeSecs ?? 0) / 60)}m old). Transactions are temporarily paused until refreshed.
                    </p>
                  </div>
                )}

                {isConnected && !wrongChain && !currencyRegistered && (
                  <div className="flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 bg-rose-500/10 border border-rose-500/20">
                    <Info className="size-4 mt-0.5 shrink-0 text-rose-400" />
                    <p className="text-xs text-rose-200">
                      <strong>{currency.ticker}</strong> contract is not yet initialized on Arc Testnet.
                    </p>
                  </div>
                )}

                {/* Primary Action Button */}
                <button
                  disabled={btnDisabled}
                  onClick={handlePrimary}
                  className="w-full rounded-2xl py-4 text-sm font-semibold transition-all hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 text-black shadow-lg"
                  style={{ background: '#e8ff1f', boxShadow: '0 8px 24px -6px rgba(232,255,31,0.4)' }}
                >
                  {btnLabel}
                </button>

                {/* Success Receipt Deep Links */}
                {lastSuccess && lastHash && (
                  <div className="flex gap-2 mt-1">
                    <a
                      href={buildTxExplorerUrl(CHAIN_ID, lastHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-medium bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                    >
                      <ExternalLink className="size-3.5" />
                      <span>View Transaction</span>
                    </a>
                    <a
                      href={`${buildTxExplorerUrl(CHAIN_ID, lastHash)}#eventlog`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-1.5 px-4 rounded-xl py-2.5 text-xs font-medium bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                    >
                      <ExternalLink className="size-3.5" />
                      <span>Events</span>
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Trade Intelligence Panel (Market stats + Forex feed) */}
            <div className="lg:col-span-5 w-full">
              <TradeIntelligencePanel
                currency={currency}
                currencies={CURRENCIES}
                rates={rates}
                ratesLoading={ratesLoading}
                ratesError={ratesError}
                ratesAt={ratesAt}
                onRefreshRates={refreshRates}
                onSelectCurrency={handleCurrencySelect}
                fxSupply={fxSupply}
                usdcReserve={usdcReserve}
                tokenAddress={fxTokenAddress && fxTokenAddress !== '0x0000000000000000000000000000000000000000' ? fxTokenAddress : undefined}
                rateAgeSecs={rateAgeSecs}
                rateFreshness={rateFreshness}
                chainId={CHAIN_ID}
              />
            </div>
          </div>
        )}

        {/* 2. PORTFOLIO HUB */}
        {activeHub === 'portfolio' && (
          <div className="w-full flex flex-col gap-4">
            {/* Uniswap-style Sub-navigation Tabs */}
            <div className="flex items-center justify-start overflow-x-auto pb-1">
              <div className="flex gap-1.5 p-1 rounded-2xl bg-white/[0.05] border border-white/[0.08] backdrop-blur-md">
                <button
                  onClick={() => setPortfolioSubTab('holdings')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                    portfolioSubTab === 'holdings'
                      ? 'bg-white/15 text-white shadow-sm border border-white/10'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <PieChart className="size-3.5" />
                  <span>Holdings & Bento</span>
                </button>
                <button
                  onClick={() => setPortfolioSubTab('balances')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                    portfolioSubTab === 'balances'
                      ? 'bg-white/15 text-white shadow-sm border border-white/10'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Layers className="size-3.5" />
                  <span>Multi-Chain Balances</span>
                </button>
                <button
                  onClick={() => setPortfolioSubTab('history')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                    portfolioSubTab === 'history'
                      ? 'bg-white/15 text-white shadow-sm border border-white/10'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <History className="size-3.5" />
                  <span>Activity History</span>
                </button>
              </div>
            </div>

            {/* Sub-Panel Rendering */}
            <div className="w-full">
              {portfolioSubTab === 'holdings' && (
                <PortfolioPanel onGoToTrade={() => setActiveHub('trade')} />
              )}
              {portfolioSubTab === 'balances' && <UnifiedBalancePanel />}
              {portfolioSubTab === 'history' && <HistoryPanel />}
            </div>
          </div>
        )}

        {/* 3. TRANSFER & FUNDING HUB (2-Column Responsive Grid) */}
        {activeHub === 'transfer' && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Rail: Funding Widget with Integrated Sub-Tabs */}
            <div className="lg:col-span-7 flex flex-col gap-4 max-w-xl mx-auto w-full lg:max-w-none">
              {/* Integrated Sub-Tabs in Card Header */}
              <div className="flex items-center justify-start overflow-x-auto pb-0.5">
                <div className="flex gap-1.5 p-1 rounded-2xl bg-white/[0.05] border border-white/[0.08] backdrop-blur-md w-full sm:w-auto">
                  <button
                    onClick={() => setTransferSubTab('bridge')}
                    className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                      transferSubTab === 'bridge'
                        ? 'bg-white/15 text-white shadow-sm border border-white/10'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <ArrowLeftRight className="size-3.5" />
                    <span>Cross-Chain Bridge</span>
                  </button>
                  <button
                    onClick={() => setTransferSubTab('onramp')}
                    className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                      transferSubTab === 'onramp'
                        ? 'bg-white/15 text-white shadow-sm border border-white/10'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <CreditCard className="size-3.5" />
                    <span>Buy / Onramp</span>
                  </button>
                  <button
                    onClick={() => setTransferSubTab('passkey')}
                    className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                      transferSubTab === 'passkey'
                        ? 'bg-white/15 text-white shadow-sm border border-white/10'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <Fingerprint className="size-3.5" />
                    <span>Smart Account</span>
                  </button>
                </div>
              </div>

              {/* Action Widget */}
              <div className="w-full">
                {transferSubTab === 'bridge' && <BridgePanel />}
                {transferSubTab === 'onramp' && <OnrampPanel />}
                {transferSubTab === 'passkey' && <PasskeyPanel />}
              </div>
            </div>

            {/* Right Rail: Transfer Intelligence & Context */}
            <div className="lg:col-span-5 w-full max-w-xl mx-auto lg:max-w-none">
              <TransferIntelligencePanel subTab={transferSubTab} />
            </div>
          </div>
        )}

        {/* 4. RESERVE TRANSPARENCY HUB */}
        {activeHub === 'reserve' && (
          <div className="w-full">
            <DashboardPanel />
          </div>
        )}

      </main>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="w-full max-w-6xl mt-12 py-6 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
        <div className="flex items-center gap-2">
          <img
            src="/oream_logo.png"
            alt="Oream"
            className="size-4 rounded-md object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
          <span className="text-zinc-400 font-medium">Oream Protocol</span>
          <span>• Arc Testnet Sovereign Stablecoins</span>
        </div>
        <div className="flex items-center gap-4 text-zinc-400">
          <a
            href="https://explorer.testnet.arc.io"
            target="_blank"
            rel="noreferrer"
            className="hover:text-white transition-colors"
          >
            ArcScan Explorer
          </a>
          <a
            href="https://faucet.circle.com/"
            target="_blank"
            rel="noreferrer"
            className="hover:text-white transition-colors"
          >
            Circle Faucet
          </a>
          <button
            onClick={() => setActiveHub('trade')}
            className="hover:text-amber-300 transition-colors"
          >
            Mint App
          </button>
        </div>
      </footer>
    </div>
  )
}
