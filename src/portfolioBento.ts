/**
 * Maps the live on-chain PortfolioData to the props the Finance Bento UI expects.
 * Everything here is derived from real balances, pool reserves and mint/redeem events.
 * No sample numbers: when something has no data it is left empty or flat.
 */
import { formatUnits } from 'viem'
import type { PortfolioData } from './usePortfolioData'
import { currencyByCode } from './currencies'

const toUsdc = (n: bigint) => Number(formatUnits(n, 6))

const money = (n: number) =>
  `$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export interface BentoBundle {
  data: {
    history: { date: string; fiat: number; stocks: number; crypto: number }[]
    payments: { name: string; date: string; amount: number }[]
    goals: { name: string; progress: number; target: number }[]
    cashflow: { months: string[]; income: number[][]; spending: number[][] }
    crypto: { name: string; symbol: string; share: number; change: string; ohlc: number[][] }[]
    stocks: { days: string[]; values: number[] }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  config: Record<string, any>
  subtitle: string
}

const BUCKETS = 6

export function buildBento(p: PortfolioData): BentoBundle {
  const now = p.fetchedAt
  const top = p.holdings.slice(0, 2)
  const topCodes = top.map(h => h.currency.code)
  const slotOf = (code: string) => {
    const i = topCodes.indexOf(code)
    return i === -1 ? 2 : i
  }

  // Live value per slot: your top two holdings and everything else
  const live = [0, 0, 0]
  for (const h of p.holdings) live[slotOf(h.currency.code)] += h.valueUsdc

  // History: cumulative net deposits per slot at each event, ending at today's redeemable value
  const events = [...p.activity].sort((a, b) => a.ts - b.ts)
  const run = [0, 0, 0]
  const pts: { ts: number; v: number[] }[] = []
  for (const e of events) {
    run[slotOf(e.code)] += (e.type === 'mint' ? 1 : -1) * toUsdc(e.usdc)
    const v = run.map(x => Math.max(0, x))
    if (v[0] + v[1] + v[2] > 0) pts.push({ ts: e.ts, v })
  }
  pts.push({ ts: now, v: live })
  if (pts.length < 2) pts.unshift({ ts: pts[0].ts - 3600, v: pts[0].v })
  const history = pts.map(x => ({
    date: new Date(x.ts * 1000).toISOString(),
    fiat: x.v[0], stocks: x.v[1], crypto: x.v[2],
  }))

  // Recent activity
  const recent = [...p.activity].sort((a, b) => b.ts - a.ts).slice(0, 3)
  const payments = recent.map(e => ({
    name: `${e.type === 'mint' ? 'Mint' : 'Redeem'} ${currencyByCode(e.code)?.ticker ?? e.code}`,
    date: new Date(e.ts * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    amount: toUsdc(e.usdc),
  }))

  // Your share of each of your top pools
  const goals = top.map(h => ({
    name: h.currency.ticker,
    progress: h.poolSupply > 0 ? Math.min(1, h.units / h.poolSupply) : 0,
    target: h.poolReserveUsdc,
  }))

  // Deposits vs withdrawals across the activity window
  const t0 = events.length ? events[0].ts : now - 3600
  const span = Math.max(1, now - t0)
  const dep = new Array<number>(BUCKETS).fill(0)
  const wd = new Array<number>(BUCKETS).fill(0)
  for (const e of events) {
    const i = Math.min(BUCKETS - 1, Math.floor(((e.ts - t0) / span) * BUCKETS))
    if (e.type === 'mint') dep[i] += toUsdc(e.usdc)
    else wd[i] += toUsdc(e.usdc)
  }
  const bucketLabel = (i: number) => {
    const d = new Date((t0 + ((i + 0.5) / BUCKETS) * span) * 1000)
    return span < 2 * 86400
      ? d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }
  const months = Array.from({ length: BUCKETS }, (_, i) => bucketLabel(i))

  // Volume per day for the last five days
  const dayMs = 86400
  const days: string[] = []
  const values = new Array<number>(5).fill(0)
  for (let k = 0; k < 5; k++) {
    const dayStart = now - (4 - k) * dayMs
    days.push(new Date(dayStart * 1000).toLocaleDateString('en-US', { weekday: 'short' }))
  }
  for (const e of events) {
    const back = Math.floor((now - e.ts) / dayMs)
    if (back >= 0 && back < 5) values[4 - back] += toUsdc(e.usdc)
  }
  const volumeTotal = values.reduce((a, b) => a + b, 0)

  // Holdings list (top 3)
  const crypto = p.holdings.slice(0, 3).map(h => ({
    name: h.currency.name,
    symbol: h.currency.ticker,
    share: h.share,
    change: `${h.units.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${h.currency.ticker}`,
    ohlc: [] as number[][],
  }))

  // Return vs deposits
  const net = p.netDepositedUsdc
  const pnl = p.totalValueUsdc - net
  const pct = net > 0 ? (pnl / net) * 100 : 0
  const walletShare = p.walletUsdc + p.totalValueUsdc > 0 ? p.walletUsdc / (p.walletUsdc + p.totalValueUsdc) : 0
  const lead = p.holdings[0]

  const config = {
    dec: 2,
    periods: ['All'],
    currencies: ['USD'],
    rangeLabel: 'since your first mint',
    labels: {
      net: 'Portfolio value',
      fiat: top[0]?.currency.ticker ?? 'No holdings',
      stocks: top[1]?.currency.ticker ?? '·',
      crypto: 'Others',
    },
    alloc: {
      chip: `${p.holdings.length} token${p.holdings.length === 1 ? '' : 's'}`,
      center: lead ? Math.round(lead.share * 100) : 0,
      caption: lead ? `in ${lead.currency.ticker}` : 'no holdings',
    },
    ret: {
      title: 'Value vs deposited',
      pct,
      chip: net > 0 ? `${pnl >= 0 ? '+' : '−'}${money(pnl)}` : '—',
      caption: net > 0 ? `vs ${money(net)} net deposited` : 'No net deposits yet',
    },
    cash: {
      title: 'Wallet USDC',
      sub: 'on Arc Testnet',
      value: p.walletUsdc,
      frac: walletShare,
      right: `${p.holdings.length} token${p.holdings.length === 1 ? '' : 's'}`,
      end: '100%',
    },
    payTitle: 'Recent activity',
    goalsTitle: 'Your pool share',
    goalsSide: `${goals.length} pool${goals.length === 1 ? '' : 's'}`,
    flow: {
      title: 'Deposits vs withdrawals',
      sub: `Deposited <span class="mono" style="color:#E8FF1F">${money(p.depositedUsdc)}</span> · withdrawn ${money(p.withdrawnUsdc)}`,
      a: 'Deposits', b: 'Withdrawals', unit: 1, suffix: '',
    },
    holdings: {
      title: 'Top holdings',
      right: 'redeemable',
      total: p.totalValueUsdc,
      delta: '',
      dlabel: ' USDC value',
      rowSuffix: 'held',
    },
    volume: {
      title: 'Your daily volume',
      total: volumeTotal,
      delta: '',
      dlabel: 'last 5 days',
      unit: 1,
      tip: 'Volume',
    },
  }

  const subtitle = `Redeemable USDC · updated ${new Date(now * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`

  return {
    data: {
      history,
      payments,
      goals,
      cashflow: { months, income: [dep], spending: [wd] },
      crypto,
      stocks: { days, values },
    },
    config,
    subtitle,
  }
}
