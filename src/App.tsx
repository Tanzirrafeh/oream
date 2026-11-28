/**
 * xReserve Factory — Multi-Currency Stablecoin Mint
 * Deposit USDC → mint bdtX / eurX / arsX / any country stablecoin at live forex rate
 * Redeem any fxToken back to USDC pro-rata
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import {
  useAccount,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useSwitchChain,
} from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import { erc20Abi, formatUnits, parseUnits } from 'viem'
import { arcTestnet } from 'viem/chains'
import {
  ExternalLink,
  RefreshCw,
  ChevronDown,
  ArrowDownUp,
  Loader2,
  TrendingUp,
  Coins,
  Info,
  Wallet,
  Copy,
  Check as CheckIcon,
  ArrowLeftRight,
  Fingerprint,
  Layers,
  CreditCard,
  History,
  ShieldCheck,
  PieChart,
  AlertTriangle,
  Clock,
} from 'lucide-react'
import { toast } from 'sonner'
import { getUsdc, buildTxExplorerUrl, buildAddressExplorerUrl } from '@/onchain-facts'
import BridgePanel from './BridgePanel'
import PasskeyPanel from './PasskeyPanel'
import UnifiedBalancePanel from './UnifiedBalancePanel'
import OnrampPanel from './OnrampPanel'
import HistoryPanel from './HistoryPanel'
import DashboardPanel from './DashboardPanel'
import PortfolioPanel from './PortfolioPanel'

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
interface Currency {
  code: string   // forex API code (e.g. "BDT")
  name: string
  flag: string
  symbol: string
  ticker: string // on-chain token ticker (e.g. "bdtX")
}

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
type TopTab = 'trade' | 'portfolio' | 'bridge' | 'passkey' | 'balance' | 'onramp' | 'history' | 'dashboard'

// ── Portfolio types ────────────────────────────────────────────────────────────
interface PortfolioEntry {
  currency: Currency
  tokenAddress: `0x${string}`
  balance: bigint
  usdcReserveAmt: bigint
  supply: bigint
}

// ── Copy-to-clipboard mini hook ────────────────────────────────────────────────
function useCopyAddress() {
  const [copied, setCopied] = useState<string | null>(null)
  function copy(addr: string) {
    void navigator.clipboard.writeText(addr)
    setCopied(addr)
    setTimeout(() => setCopied(null), 2000)
  }
  return { copied, copy }
}

// ── PortfolioSection — own component so hooks are called at top level ──────────
interface PortfolioSectionProps {
  address: `0x${string}`
  rates: Record<string, number>
  onSelectCurrency: (c: Currency) => void
  onSwitchTab: (t: Tab) => void
}

function PortfolioSection({ address, rates, onSelectCurrency, onSwitchTab }: PortfolioSectionProps) {
  const { copied, copy } = useCopyAddress()

  // token addresses
  const { data: ta0  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[0].code],  chainId: CHAIN_ID })
  const { data: ta1  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[1].code],  chainId: CHAIN_ID })
  const { data: ta2  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[2].code],  chainId: CHAIN_ID })
  const { data: ta3  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[3].code],  chainId: CHAIN_ID })
  const { data: ta4  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[4].code],  chainId: CHAIN_ID })
  const { data: ta5  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[5].code],  chainId: CHAIN_ID })
  const { data: ta6  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[6].code],  chainId: CHAIN_ID })
  const { data: ta7  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[7].code],  chainId: CHAIN_ID })
  const { data: ta8  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[8].code],  chainId: CHAIN_ID })
  const { data: ta9  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[9].code],  chainId: CHAIN_ID })
  const { data: ta10 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[10].code], chainId: CHAIN_ID })
  const { data: ta11 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[11].code], chainId: CHAIN_ID })
  const { data: ta12 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[12].code], chainId: CHAIN_ID })
  const { data: ta13 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[13].code], chainId: CHAIN_ID })
  const { data: ta14 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[14].code], chainId: CHAIN_ID })
  const { data: ta15 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[15].code], chainId: CHAIN_ID })
  const { data: ta16 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[16].code], chainId: CHAIN_ID })
  const { data: ta17 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[17].code], chainId: CHAIN_ID })
  const { data: ta18 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[18].code], chainId: CHAIN_ID })
  const { data: ta19 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[19].code], chainId: CHAIN_ID })
  const { data: ta20 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[20].code], chainId: CHAIN_ID })
  const { data: ta21 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[21].code], chainId: CHAIN_ID })
  const { data: ta22 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[22].code], chainId: CHAIN_ID })
  const { data: ta23 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[23].code], chainId: CHAIN_ID })
  const { data: ta24 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens', args: [CURRENCIES[24].code], chainId: CHAIN_ID })

  const ZERO = '0x0000000000000000000000000000000000000000'
  const tokenAddrs = [ta0,ta1,ta2,ta3,ta4,ta5,ta6,ta7,ta8,ta9,ta10,ta11,ta12,ta13,ta14,ta15,ta16,ta17,ta18,ta19,ta20,ta21,ta22,ta23,ta24]
  const validAddrs = tokenAddrs.map(a => (a && a !== ZERO) ? a : undefined)

  // balances
  const { data: b0  } = useReadContract({ address: validAddrs[0],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[0]  } })
  const { data: b1  } = useReadContract({ address: validAddrs[1],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[1]  } })
  const { data: b2  } = useReadContract({ address: validAddrs[2],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[2]  } })
  const { data: b3  } = useReadContract({ address: validAddrs[3],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[3]  } })
  const { data: b4  } = useReadContract({ address: validAddrs[4],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[4]  } })
  const { data: b5  } = useReadContract({ address: validAddrs[5],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[5]  } })
  const { data: b6  } = useReadContract({ address: validAddrs[6],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[6]  } })
  const { data: b7  } = useReadContract({ address: validAddrs[7],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[7]  } })
  const { data: b8  } = useReadContract({ address: validAddrs[8],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[8]  } })
  const { data: b9  } = useReadContract({ address: validAddrs[9],  abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[9]  } })
  const { data: b10 } = useReadContract({ address: validAddrs[10], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[10] } })
  const { data: b11 } = useReadContract({ address: validAddrs[11], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[11] } })
  const { data: b12 } = useReadContract({ address: validAddrs[12], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[12] } })
  const { data: b13 } = useReadContract({ address: validAddrs[13], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[13] } })
  const { data: b14 } = useReadContract({ address: validAddrs[14], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[14] } })
  const { data: b15 } = useReadContract({ address: validAddrs[15], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[15] } })
  const { data: b16 } = useReadContract({ address: validAddrs[16], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[16] } })
  const { data: b17 } = useReadContract({ address: validAddrs[17], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[17] } })
  const { data: b18 } = useReadContract({ address: validAddrs[18], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[18] } })
  const { data: b19 } = useReadContract({ address: validAddrs[19], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[19] } })
  const { data: b20 } = useReadContract({ address: validAddrs[20], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[20] } })
  const { data: b21 } = useReadContract({ address: validAddrs[21], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[21] } })
  const { data: b22 } = useReadContract({ address: validAddrs[22], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[22] } })
  const { data: b23 } = useReadContract({ address: validAddrs[23], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[23] } })
  const { data: b24 } = useReadContract({ address: validAddrs[24], abi: erc20Abi, functionName: 'balanceOf', args: [address], chainId: CHAIN_ID, query: { enabled: !!validAddrs[24] } })
  const balances = [b0,b1,b2,b3,b4,b5,b6,b7,b8,b9,b10,b11,b12,b13,b14,b15,b16,b17,b18,b19,b20,b21,b22,b23,b24]

  // supplies
  const { data: s0  } = useReadContract({ address: validAddrs[0],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[0]  } })
  const { data: s1  } = useReadContract({ address: validAddrs[1],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[1]  } })
  const { data: s2  } = useReadContract({ address: validAddrs[2],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[2]  } })
  const { data: s3  } = useReadContract({ address: validAddrs[3],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[3]  } })
  const { data: s4  } = useReadContract({ address: validAddrs[4],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[4]  } })
  const { data: s5  } = useReadContract({ address: validAddrs[5],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[5]  } })
  const { data: s6  } = useReadContract({ address: validAddrs[6],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[6]  } })
  const { data: s7  } = useReadContract({ address: validAddrs[7],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[7]  } })
  const { data: s8  } = useReadContract({ address: validAddrs[8],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[8]  } })
  const { data: s9  } = useReadContract({ address: validAddrs[9],  abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[9]  } })
  const { data: s10 } = useReadContract({ address: validAddrs[10], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[10] } })
  const { data: s11 } = useReadContract({ address: validAddrs[11], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[11] } })
  const { data: s12 } = useReadContract({ address: validAddrs[12], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[12] } })
  const { data: s13 } = useReadContract({ address: validAddrs[13], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[13] } })
  const { data: s14 } = useReadContract({ address: validAddrs[14], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[14] } })
  const { data: s15 } = useReadContract({ address: validAddrs[15], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[15] } })
  const { data: s16 } = useReadContract({ address: validAddrs[16], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[16] } })
  const { data: s17 } = useReadContract({ address: validAddrs[17], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[17] } })
  const { data: s18 } = useReadContract({ address: validAddrs[18], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[18] } })
  const { data: s19 } = useReadContract({ address: validAddrs[19], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[19] } })
  const { data: s20 } = useReadContract({ address: validAddrs[20], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[20] } })
  const { data: s21 } = useReadContract({ address: validAddrs[21], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[21] } })
  const { data: s22 } = useReadContract({ address: validAddrs[22], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[22] } })
  const { data: s23 } = useReadContract({ address: validAddrs[23], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[23] } })
  const { data: s24 } = useReadContract({ address: validAddrs[24], abi: erc20Abi, functionName: 'totalSupply', chainId: CHAIN_ID, query: { enabled: !!validAddrs[24] } })
  const supplies = [s0,s1,s2,s3,s4,s5,s6,s7,s8,s9,s10,s11,s12,s13,s14,s15,s16,s17,s18,s19,s20,s21,s22,s23,s24]

  // usdcReserves
  const { data: ur0  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[0].code],  chainId: CHAIN_ID })
  const { data: ur1  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[1].code],  chainId: CHAIN_ID })
  const { data: ur2  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[2].code],  chainId: CHAIN_ID })
  const { data: ur3  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[3].code],  chainId: CHAIN_ID })
  const { data: ur4  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[4].code],  chainId: CHAIN_ID })
  const { data: ur5  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[5].code],  chainId: CHAIN_ID })
  const { data: ur6  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[6].code],  chainId: CHAIN_ID })
  const { data: ur7  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[7].code],  chainId: CHAIN_ID })
  const { data: ur8  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[8].code],  chainId: CHAIN_ID })
  const { data: ur9  } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[9].code],  chainId: CHAIN_ID })
  const { data: ur10 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[10].code], chainId: CHAIN_ID })
  const { data: ur11 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[11].code], chainId: CHAIN_ID })
  const { data: ur12 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[12].code], chainId: CHAIN_ID })
  const { data: ur13 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[13].code], chainId: CHAIN_ID })
  const { data: ur14 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[14].code], chainId: CHAIN_ID })
  const { data: ur15 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[15].code], chainId: CHAIN_ID })
  const { data: ur16 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[16].code], chainId: CHAIN_ID })
  const { data: ur17 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[17].code], chainId: CHAIN_ID })
  const { data: ur18 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[18].code], chainId: CHAIN_ID })
  const { data: ur19 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[19].code], chainId: CHAIN_ID })
  const { data: ur20 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[20].code], chainId: CHAIN_ID })
  const { data: ur21 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[21].code], chainId: CHAIN_ID })
  const { data: ur22 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[22].code], chainId: CHAIN_ID })
  const { data: ur23 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[23].code], chainId: CHAIN_ID })
  const { data: ur24 } = useReadContract({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve', args: [CURRENCIES[24].code], chainId: CHAIN_ID })
  const usdcReserves = [ur0,ur1,ur2,ur3,ur4,ur5,ur6,ur7,ur8,ur9,ur10,ur11,ur12,ur13,ur14,ur15,ur16,ur17,ur18,ur19,ur20,ur21,ur22,ur23,ur24]

  // Build entries — only currencies with balance > 0
  const portfolio: PortfolioEntry[] = CURRENCIES
    .map((c, i) => ({
      currency: c,
      tokenAddress: (tokenAddrs[i] ?? ZERO),
      balance: balances[i] ?? 0n,
      supply: supplies[i] ?? 0n,
      usdcReserveAmt: usdcReserves[i] ?? 0n,
    }))
    .filter(e => e.tokenAddress !== ZERO && e.balance > 0n)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <Wallet className="size-4" style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>My Portfolio</span>
        </div>
        <span className="text-xs" style={{ color: 'var(--subtle)' }}>
          {portfolio.length === 0 ? 'No tokens held yet' : `${portfolio.length} token${portfolio.length !== 1 ? 's' : ''}`}
        </span>
      </div>

      {portfolio.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 rounded-2xl"
             style={{ background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '24px', opacity: 0.7 }}>
          <Coins className="size-7" style={{ color: 'var(--subtle)' }} />
          <p className="text-sm" style={{ color: 'var(--muted)' }}>Mint a stablecoin to see it here</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {portfolio.map(entry => {
            const fxRate_ = rates[entry.currency.code] ?? 0
            const balNum = Number(formatUnits(entry.balance, 6))
            const supplyNum_ = Number(formatUnits(entry.supply, 6))
            const reserveNum_ = Number(formatUnits(entry.usdcReserveAmt, 6))
            const usdcValue = supplyNum_ > 0 ? balNum * reserveNum_ / supplyNum_ : balNum
            const shortAddr = `${entry.tokenAddress.slice(0, 6)}…${entry.tokenAddress.slice(-4)}`
            const isCopied = copied === entry.tokenAddress

            const cardStyle: React.CSSProperties = {
              background: 'rgba(255,255,255,0.06)',
              backdropFilter: 'blur(24px) saturate(180%)',
              WebkitBackdropFilter: 'blur(24px) saturate(180%)',
              border: '1px solid rgba(255,255,255,0.10)',
              borderRadius: '20px',
            }

            return (
              <div key={entry.currency.code} className="flex flex-col gap-3 p-4" style={cardStyle}>
                {/* Top: flag + name + balance */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{entry.currency.flag}</span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>{entry.currency.name}</span>
                        <span className="text-xs font-bold px-1.5 py-0.5 rounded-md"
                              style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent)' }}>
                          {entry.currency.ticker}
                        </span>
                      </div>
                      {fxRate_ > 0 && (
                        <div className="text-xs mt-0.5" style={{ color: 'var(--subtle)' }}>
                          1 USD = {fxRate_.toLocaleString('en-US', { maximumFractionDigits: 2 })} {entry.currency.code}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="display text-lg font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
                      {balNum.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--muted)' }}>
                      ≈ {usdcValue.toLocaleString('en-US', { maximumFractionDigits: 4 })} USDC
                    </div>
                  </div>
                </div>

                {/* Divider */}
                <div className="h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />

                {/* Contract row */}
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs mb-0.5" style={{ color: 'var(--subtle)' }}>Token contract</div>
                    <div className="mono text-xs font-medium" style={{ color: 'var(--ink)' }}>{shortAddr}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => copy(entry.tokenAddress)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all hover:opacity-75"
                      style={{ background: 'rgba(255,255,255,0.07)', color: 'var(--muted)' }}
                    >
                      {isCopied
                        ? <><CheckIcon className="size-3" style={{ color: 'var(--success)' }} /><span style={{ color: 'var(--success)' }}>Copied</span></>
                        : <><Copy className="size-3" /><span>Copy</span></>
                      }
                    </button>
                    <a
                      href={buildAddressExplorerUrl(CHAIN_ID, entry.tokenAddress)}
                      target="_blank" rel="noreferrer"
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all hover:opacity-75"
                      style={{ background: 'rgba(255,255,255,0.07)', color: 'var(--muted)' }}
                    >
                      <ExternalLink className="size-3" /><span>ArcScan</span>
                    </a>
                  </div>
                </div>

                {/* Pool stats */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Your balance', value: `${balNum.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${entry.currency.ticker}` },
                    { label: 'Total supply',  value: supplyNum_.toLocaleString('en-US', { maximumFractionDigits: 2 }) },
                    { label: 'USDC reserve',  value: reserveNum_.toLocaleString('en-US', { maximumFractionDigits: 2 }) },
                  ].map(stat => (
                    <div key={stat.label} className="rounded-xl px-3 py-2"
                         style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                      <div className="text-xs mb-0.5" style={{ color: 'var(--subtle)' }}>{stat.label}</div>
                      <div className="text-xs font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>{stat.value}</div>
                    </div>
                  ))}
                </div>

                {/* Quick redeem */}
                <button
                  onClick={() => { onSelectCurrency(entry.currency); onSwitchTab('redeem') }}
                  className="w-full rounded-xl py-2 text-xs font-semibold transition-all hover:opacity-80"
                  style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--muted)' }}
                >
                  Redeem {entry.currency.ticker} →
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Bento building blocks ─────────────────────────────────────────────────────
/** Small 5x3 dot mark used as the logo (same dot language as the dashboard charts). */
function DotMark() {
  const on = new Set(['0,0', '4,0', '1,1', '3,1', '2,2'])
  return (
    <div
      className="grid shrink-0 p-2 rounded-xl"
      aria-hidden="true"
      style={{ gridTemplateColumns: 'repeat(5, 4px)', gridTemplateRows: 'repeat(3, 4px)', gap: 3, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)' }}
    >
      {Array.from({ length: 15 }, (_, i) => {
        const lit = on.has(`${i % 5},${Math.floor(i / 5)}`)
        return <span key={i} className="rounded-full" style={{ width: 4, height: 4, background: lit ? '#E8FF1F' : 'rgba(255,255,255,0.16)' }} />
      })}
    </div>
  )
}

const BENTO_GRADIENTS = {
  copper: { top: '#f6bf96', base: '#c2683a', bottom: '#dc8a5c', core: '#1d0b05' },
  green:  { top: '#a6e8c8', base: '#36956f', bottom: '#58b58c', core: '#061d15' },
} as const

/** Gradient stat tile: a label, a light-weight number, and the soft dark core glow. */
function StatTile({ tone, icon, label, value }: { tone: keyof typeof BENTO_GRADIENTS; icon: React.ReactNode; label: string; value: string }) {
  const g = BENTO_GRADIENTS[tone]
  return (
    <div className="relative overflow-hidden rounded-3xl px-4 py-4" style={{ minHeight: 96 }}>
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg,${g.top} 0%,${g.base} 36%,${g.base} 74%,${g.bottom} 100%)` }} />
      <div className="absolute" style={{ left: '10%', right: '10%', top: '16%', bottom: '-6%', borderRadius: 90, filter: 'blur(60px)', background: g.core }} />
      <div className="relative">
        <div className="flex items-center gap-1.5 mb-2" style={{ color: 'rgba(255,255,255,0.78)' }}>
          {icon}
          <span className="text-xs font-semibold uppercase" style={{ letterSpacing: '0.06em' }}>{label}</span>
        </div>
        <div className="display text-2xl font-extralight tabular-nums text-white">{value}</div>
      </div>
      <div className="absolute inset-0 rounded-3xl pointer-events-none"
           style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), inset 0 0 0 1px rgba(255,255,255,0.06)' }} />
    </div>
  )
}

// ── Glass style constants ─────────────────────────────────────────────────────
const card: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.06)',
  backdropFilter: 'blur(24px) saturate(180%)',
  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: '24px',
}
const inner: React.CSSProperties = {
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '16px',
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  const { address, isConnected, chainId } = useAccount()
  const { switchChain } = useSwitchChain()
  const wrongChain = isConnected && chainId !== CHAIN_ID

  const [topTab, setTopTab] = useState<TopTab>('trade')
  const [tab, setTab] = useState<Tab>('mint')
  const [currency, setCurrency] = useState<Currency>(CURRENCIES[0]) // BDT default
  const [amount, setAmount] = useState('')
  const [dropOpen, setDropOpen] = useState(false)

  const { rates, loading: ratesLoading, error: ratesError, updatedAt: ratesAt, refresh: refreshRates } = useForexRates()
  const [portfolioKey, setPortfolioKey] = useState(0)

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
      setTimeout(() => setPortfolioKey(k => k + 1), 100)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approvedUsdc, approvedFx, mintSuccess, redeemSuccess])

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
  const fxRate = rates[currency.code] ?? 0          // fiat units per 1 USD
  const usdcAmountNum = parseFloat(amount) || 0

  // Mint: how many fxTokens will I get?
  // Bootstrap: fxOut = usdcIn * rate (same 6-dec math as contract)
  // Pro-rata: fxOut = usdcIn * supply / reserve (mirror contract formula)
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

  // Redeem: how many USDC will I get back?
  // usdcOut = fxIn * reserve / supply
  const fxInNum = parseFloat(amount) || 0
  let usdcOutEstimate = 0
  if (tab === 'redeem' && fxInNum > 0 && supplyNum > 0 && reserveNum > 0) {
    usdcOutEstimate = fxInNum * reserveNum / supplyNum
  }

  // Amounts parsed to on-chain units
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

  // ── Price impact warning (feature 6) ────────────────────────────────────────
  // Show a warning when a mint would be > 10% of the pool (shallow pool risk).
  const priceImpactPct = (() => {
    if (tab !== 'mint' || usdcAmountNum <= 0 || reserveNum <= 0) return 0
    return (usdcAmountNum / reserveNum) * 100
  })()
  const showPriceImpact = priceImpactPct >= 10

  // ── On-chain oracle freshness (feature 9) ───────────────────────────────────
  const rateAgeSecs = onChainRateUpdatedAt && onChainRateUpdatedAt > 0n
    ? Math.floor(Date.now() / 1000) - Number(onChainRateUpdatedAt)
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
    yellow: `Rate aging — updated ${Math.floor((rateAgeSecs ?? 0) / 60)}m ago, updates soon`,
    red:    `Rate stale — ${Math.floor((rateAgeSecs ?? 0) / 60)}m old, minting is blocked`,
    none:   'No oracle rate set on-chain yet',
  }[rateFreshness]

  // ── Spectral strip ───────────────────────────────────────────────────────────
  const spectral = 'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899,#f59e0b,#10b981)'

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-dvh flex flex-col items-center justify-start px-4 py-8 pb-24"
         style={{ background: 'var(--bg-gradient)' }}>

      {/* Header */}
      <header className={`w-full ${topTab === 'portfolio' ? 'max-w-6xl' : 'max-w-md'} flex items-center justify-between mb-8`}>
        <div className="flex items-center gap-3">
          <DotMark />
          <div>
            <h1 className="display text-2xl font-semibold" style={{ color: 'var(--ink)' }}>xReserve</h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>USDC-backed country stablecoins</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: 'var(--ink-2)' }}>
            <span className="size-1.5 rounded-full" style={{ background: '#7ce3a4', boxShadow: '0 0 6px #7ce3a4' }} />
            Arc Testnet
          </span>
          <ConnectKitButton />
        </div>
      </header>

      {/* Main card */}
      <main className={`w-full ${topTab === 'portfolio' ? 'max-w-6xl' : 'max-w-md'} flex flex-col gap-3`}>

        {/* Top-level feature tabs — horizontal scroll on mobile (feature 7) */}
        <div className="overflow-x-auto -mx-1 px-1 pb-1">
          <div className="flex gap-1 p-1 rounded-2xl min-w-max" style={{ background: 'rgba(255,255,255,0.06)' }}>
            {([
              { id: 'trade',     label: 'Mint',      icon: <Coins className="size-3.5" /> },
              { id: 'portfolio', label: 'Portfolio', icon: <PieChart className="size-3.5" /> },
              { id: 'bridge',    label: 'Bridge',    icon: <ArrowLeftRight className="size-3.5" /> },
              { id: 'passkey',   label: 'Passkey',   icon: <Fingerprint className="size-3.5" /> },
              { id: 'balance',   label: 'Balance',   icon: <Layers className="size-3.5" /> },
              { id: 'onramp',    label: 'Buy',       icon: <CreditCard className="size-3.5" /> },
              { id: 'history',   label: 'History',   icon: <History className="size-3.5" /> },
              { id: 'dashboard', label: 'Reserve',   icon: <ShieldCheck className="size-3.5" /> },
            ] as { id: TopTab; label: string; icon: React.ReactNode }[]).map(tt => (
              <button
                key={tt.id}
                onClick={() => setTopTab(tt.id)}
                className="flex flex-col items-center gap-1 rounded-xl py-2 px-3 text-xs font-semibold transition-all whitespace-nowrap"
                style={topTab === tt.id
                  ? { background: 'var(--surface-strong)', color: '#0b0b0c', boxShadow: '0 1px 4px rgba(0,0,0,0.4)' }
                  : { color: 'var(--muted)' }}
              >
                {tt.icon}<span>{tt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Non-trade panels */}
        {topTab === 'portfolio' && <PortfolioPanel />}
        {topTab === 'bridge'    && <BridgePanel />}
        {topTab === 'passkey'   && <PasskeyPanel />}
        {topTab === 'balance'   && <UnifiedBalancePanel />}
        {topTab === 'onramp'    && <OnrampPanel />}
        {topTab === 'history'   && <HistoryPanel />}
        {topTab === 'dashboard' && <DashboardPanel />}

        {/* Trade panel (existing mint/redeem UI) */}
        {topTab === 'trade' && <>

        {/* Tab selector */}
        <div className="flex gap-1 p-1 rounded-2xl" style={{ background: 'rgba(255,255,255,0.06)' }}>
          {(['mint', 'redeem'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => handleTabSwitch(t)}
              className="flex-1 rounded-xl py-2.5 text-sm font-semibold transition-all capitalize"
              style={tab === t
                ? { background: 'var(--surface-strong)', color: '#0b0b0c', boxShadow: '0 1px 4px rgba(0,0,0,0.4)' }
                : { color: 'var(--muted)' }
              }
            >
              {t === 'mint' ? 'Mint' : 'Redeem'}
            </button>
          ))}
        </div>

        {/* Currency selector */}
        <div className="relative">
          <button
            onClick={() => setDropOpen(o => !o)}
            className="w-full flex items-center justify-between px-4 py-3 rounded-2xl"
            style={card}
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">{currency.flag}</span>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>{currency.name}</span>
                  <span className="text-xs font-bold px-1.5 py-0.5 rounded-md"
                        style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent)' }}>
                    {currency.ticker}
                  </span>
                  {/* Freshness dot — feature 9 */}
                  <span
                    className="size-2.5 rounded-full shrink-0"
                    style={{ background: freshDotColor, boxShadow: `0 0 4px ${freshDotColor}` }}
                    title={freshDotTitle}
                  />
                </div>
                <div className="text-xs" style={{ color: 'var(--muted)' }}>
                  {ratesLoading ? 'Loading rate...'
                    : ratesError ? 'Rate unavailable'
                    : fxRate > 0 ? `1 USD = ${fxRate.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${currency.code}`
                    : 'Rate unavailable'}
                </div>
              </div>
            </div>
            <ChevronDown className="size-4" style={{ color: 'var(--subtle)', transform: dropOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
          </button>

          {/* Dropdown */}
          {dropOpen && (
            <div className="absolute top-full mt-2 w-full z-50 overflow-y-auto rounded-2xl py-2 max-h-72"
                 style={{ ...card, background: '#111113', boxShadow: '0 8px 40px rgba(0,0,0,0.6)' }}>
              {CURRENCIES.map(c => (
                <button
                  key={c.code}
                  onClick={() => handleCurrencySelect(c)}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/10 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{c.flag}</span>
                    <div className="text-left">
                      <div className="text-sm font-medium" style={{ color: 'var(--ink)' }}>{c.name}</div>
                      <div className="text-xs" style={{ color: 'var(--subtle)' }}>
                        {c.ticker} · {rates[c.code] ? `1 USD = ${rates[c.code].toLocaleString('en-US', { maximumFractionDigits: 2 })} ${c.code}` : '—'}
                      </div>
                    </div>
                  </div>
                  {c.code === currency.code && <div className="size-2 rounded-full" style={{ background: 'var(--accent)' }} />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Amount input card */}
        <div className="flex flex-col gap-3 p-5" style={card}>
          {/* Spectral strip */}
          <div className="h-0.5 -mx-5 -mt-5 mb-2 rounded-t-3xl" style={{ background: spectral }} />

          {/* Input */}
          <div className="rounded-2xl p-4" style={inner}>
            <input
              inputMode="decimal"
              value={amount}
              onChange={e => {
                const v = e.target.value.replace(/[^0-9.]/g, '')
                if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
              }}
              placeholder="0.00"
              className="display w-full bg-transparent text-5xl font-extralight tabular-nums outline-none placeholder:opacity-25"
              style={{ color: 'var(--ink)' }}
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs font-medium px-2 py-0.5 rounded-lg"
                    style={{ background: 'rgba(255,255,255,0.07)', color: 'var(--muted)' }}>
                {tab === 'mint' ? 'USDC' : currency.ticker}
              </span>
              {tab === 'mint' ? (
                <button
                  onClick={() => usdcBalance && setAmount(formatUnits(usdcBalance, USDC_DECIMALS))}
                  disabled={!usdcBalance}
                  className="text-xs font-semibold disabled:opacity-40 tabular-nums"
                  style={{ color: 'var(--accent-hover)' }}>
                  {usdcBalance !== undefined ? `Balance: ${fmt(usdcBalance, USDC_DECIMALS, 2)} USDC · Max` : 'Balance unavailable'}
                </button>
              ) : (
                <button
                  onClick={() => fxBalance && setAmount(formatUnits(fxBalance, 6))}
                  disabled={!fxBalance}
                  className="text-xs font-semibold disabled:opacity-40 tabular-nums"
                  style={{ color: 'var(--accent-hover)' }}>
                  {fxBalance !== undefined ? `Balance: ${fmt(fxBalance, 6, 2)} ${currency.ticker} · Max` : 'Balance unavailable'}
                </button>
              )}
            </div>
          </div>

          {/* Arrow */}
          <div className="flex justify-center">
            <div className="size-8 rounded-xl flex items-center justify-center"
                 style={{ background: 'rgba(255,255,255,0.07)' }}>
              <ArrowDownUp className="size-4" style={{ color: 'var(--muted)' }} />
            </div>
          </div>

          {/* You receive preview */}
          <div className="rounded-2xl px-4 py-3" style={inner}>
            <div className="flex items-center justify-between">
              <span className="text-xs" style={{ color: 'var(--muted)' }}>You receive</span>
              <span className="text-xs" style={{ color: 'var(--muted)' }}>{tab === 'mint' ? currency.ticker : 'USDC'}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="display text-3xl font-extralight tabular-nums" style={{ color: 'var(--ink)' }}>
                {tab === 'mint'
                  ? (fxOutEstimate > 0 ? fxOutEstimate.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '—')
                  : (usdcOutEstimate > 0 ? usdcOutEstimate.toLocaleString('en-US', { maximumFractionDigits: 6 }) : '—')}
              </span>
              <span className="text-sm font-medium" style={{ color: 'var(--subtle)' }}>
                {tab === 'mint' ? currency.ticker : 'USDC'}
              </span>
            </div>
            {tab === 'mint' && fxRate > 0 && usdcAmountNum > 0 && (
              <div className="text-xs mt-1" style={{ color: 'var(--subtle)' }}>
                {fmtFiat(usdcAmountNum * fxRate, currency.symbol)} {currency.code} at live rate
              </div>
            )}
            {tab === 'redeem' && fxInNum > 0 && fxRate > 0 && usdcOutEstimate > 0 && (
              <div className="text-xs mt-1" style={{ color: 'var(--subtle)' }}>
                ≈ {fmtFiat(usdcOutEstimate * fxRate, currency.symbol)} {currency.code}
              </div>
            )}
          </div>

          {/* Price impact warning — feature 6 */}
          {showPriceImpact && tab === 'mint' && (
            <div className="flex items-start gap-2 rounded-xl px-3 py-2.5"
                 style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.18)' }}>
              <AlertTriangle className="size-4 mt-0.5 shrink-0" style={{ color: '#f59e0b' }} />
              <p className="text-xs" style={{ color: '#fbbf24' }}>
                <strong>Large mint:</strong> your deposit is {priceImpactPct.toFixed(1)}% of this pool.
                You will receive proportionally fewer {currency.ticker} tokens than the oracle rate implies.
              </p>
            </div>
          )}

          {/* Rate freshness warning — shown when stale */}
          {rateFreshness === 'red' && tab === 'mint' && currencyRegistered && (
            <div className="flex items-start gap-2 rounded-xl px-3 py-2.5"
                 style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.18)' }}>
              <Clock className="size-4 mt-0.5 shrink-0" style={{ color: '#ef4444' }} />
              <p className="text-xs" style={{ color: '#fca5a5' }}>
                Oracle rate is stale ({Math.floor((rateAgeSecs ?? 0) / 60)}m old). The first mint of this currency will revert until the oracle pushes a fresh rate.
              </p>
            </div>
          )}

          {/* Currency not registered notice */}
          {isConnected && !wrongChain && !currencyRegistered && (
            <div className="flex items-start gap-2 rounded-xl px-3 py-2.5" style={{ background: 'rgba(186,43,76,0.06)', border: '1px solid rgba(186,43,76,0.15)' }}>
              <Info className="size-4 mt-0.5 shrink-0" style={{ color: 'var(--danger)' }} />
              <p className="text-xs" style={{ color: 'var(--danger)' }}>
                <strong>{currency.ticker}</strong> is not yet registered on-chain by the reserve. Mint will be available once the oracle registers this currency.
              </p>
            </div>
          )}

          {/* Primary CTA */}
          <button
            disabled={btnDisabled}
            onClick={handlePrimary}
            className="w-full rounded-2xl py-3.5 text-sm font-semibold transition-all hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: 'var(--accent)', boxShadow: '0 10px 30px -12px rgba(232,255,31,0.55)' }}
          >
            {btnLabel}
          </button>

          {/* Success receipt — feature 10: deep link to tx + logs */}
          {lastSuccess && lastHash && (
            <div className="flex gap-2">
              <a
                href={buildTxExplorerUrl(CHAIN_ID, lastHash)}
                target="_blank"
                rel="noreferrer"
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-colors hover:opacity-80"
                style={{ background: 'rgba(26,128,71,0.08)', color: 'var(--success)', border: '1px solid rgba(26,128,71,0.15)' }}
              >
                <ExternalLink className="size-3" />
                <span>View Transaction</span>
              </a>
              <a
                href={`${buildTxExplorerUrl(CHAIN_ID, lastHash)}#eventlog`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 px-3 rounded-xl py-2 text-xs font-medium transition-colors hover:opacity-80"
                style={{ background: 'rgba(26,128,71,0.08)', color: 'var(--success)', border: '1px solid rgba(26,128,71,0.15)' }}
              >
                <ExternalLink className="size-3" />
                <span>Event Log</span>
              </a>
            </div>
          )}
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 gap-3">
          <StatTile
            tone="copper"
            icon={<Coins className="size-3.5" />}
            label={`${currency.ticker} supply`}
            value={fxSupply !== undefined ? fmt(fxSupply, 6, 2) : '—'}
          />
          <StatTile
            tone="green"
            icon={<TrendingUp className="size-3.5" />}
            label="USDC reserve"
            value={usdcReserve !== undefined ? fmt(usdcReserve, USDC_DECIMALS, 2) : '—'}
          />
        </div>

        {/* Forex rate bar */}
        <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl" style={card}>
          <div className="flex items-center gap-2">
            <span className="text-base">{currency.flag}</span>
            <span className="text-xs" style={{ color: 'var(--muted)' }}>
              {ratesLoading ? 'Loading rates…'
                : ratesError ? ratesError
                : fxRate > 0 ? `1 USD = ${fxRate.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${currency.code}`
                : 'Rate unavailable'}
            </span>
            {ratesAt && (
              <span className="text-xs" style={{ color: 'var(--subtle)' }}>
                · {ratesAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <button onClick={refreshRates} disabled={ratesLoading} className="disabled:opacity-40">
            <RefreshCw className={`size-3.5 ${ratesLoading ? 'animate-spin' : ''}`} style={{ color: 'var(--subtle)' }} />
          </button>
        </div>

        {/* ── My Portfolio ───────────────────────────────────────────────── */}
        {isConnected && !wrongChain && address && (
          <PortfolioSection
            key={portfolioKey}
            address={address}
            rates={rates}
            onSelectCurrency={handleCurrencySelect}
            onSwitchTab={handleTabSwitch}
          />
        )}

        </> /* end topTab === 'trade' */}

      </main>
    </div>
  )
}
