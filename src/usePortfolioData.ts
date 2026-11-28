/**
 * usePortfolioData: live on-chain portfolio for the connected wallet.
 * Balances, supplies and reserves come from batched contract reads; activity comes
 * from the explorer API. Nothing here is mocked.
 */
import { useCallback, useEffect, useState } from 'react'
import { usePublicClient } from 'wagmi'
import { erc20Abi, formatUnits } from 'viem'
import { getUsdc } from '@/onchain-facts'
import {
  CHAIN_ID, CURRENCIES, FACTORY_ADDRESS, ZERO_ADDRESS,
  type CurrencyInfo,
} from './currencies'
import { fetchFactoryEvents, type FactoryEvent } from './explorerApi'

const FACTORY_ABI = [
  { name: 'tokens',      type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'address' }] },
  { name: 'usdcReserve', type: 'function', stateMutability: 'view', inputs: [{ name: 'code', type: 'string' }], outputs: [{ type: 'uint256' }] },
] as const

const USDC_ADDRESS = (getUsdc(CHAIN_ID)?.address ?? '0x3600000000000000000000000000000000000000') as `0x${string}`

export interface Holding {
  currency: CurrencyInfo
  token: `0x${string}`
  /** fxToken units held (6 decimals applied) */
  units: number
  /** USDC you would get back by redeeming everything today */
  valueUsdc: number
  /** share of the portfolio's redeemable value, 0-1 */
  share: number
  poolReserveUsdc: number
  poolSupply: number
}

export interface SeriesPoint { ts: number; net: number }

export interface PortfolioData {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  /** set when contract reads worked but the activity feed did not */
  activityError: string | null
  registeredCount: number
  holdings: Holding[]
  totalValueUsdc: number
  walletUsdc: number
  depositedUsdc: number
  withdrawnUsdc: number
  /** deposited minus withdrawn through mint/redeem on this wallet */
  netDepositedUsdc: number
  activity: FactoryEvent[]
  /** cumulative net deposits over time, oldest first */
  series: SeriesPoint[]
  /** unix seconds when the data was fetched; used as "now" for the chart and relative times */
  fetchedAt: number
}

const EMPTY: PortfolioData = {
  status: 'idle', error: null, activityError: null, registeredCount: 0, holdings: [],
  totalValueUsdc: 0, walletUsdc: 0, depositedUsdc: 0, withdrawnUsdc: 0, netDepositedUsdc: 0,
  activity: [], series: [], fetchedAt: 0,
}

const toUsdc = (n: bigint) => Number(formatUnits(n, 6))

export function usePortfolioData(address: `0x${string}` | undefined) {
  const client = usePublicClient({ chainId: CHAIN_ID })
  const [data, setData] = useState<PortfolioData>(EMPTY)
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    if (!address || !client) return
    let cancelled = false

    async function run(wallet: `0x${string}`) {
      setData(prev => ({ ...prev, status: 'loading', error: null }))
      try {
        // Stage 1: token address and USDC reserve for every currency
        const [tokenRes, reserveRes] = await Promise.all([
          client!.multicall({
            allowFailure: true,
            contracts: CURRENCIES.map(c => ({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'tokens' as const, args: [c.code] as const })),
          }),
          client!.multicall({
            allowFailure: true,
            contracts: CURRENCIES.map(c => ({ address: FACTORY_ADDRESS, abi: FACTORY_ABI, functionName: 'usdcReserve' as const, args: [c.code] as const })),
          }),
        ])

        const registered = CURRENCIES.map((currency, i) => {
          const t = tokenRes[i]
          const token = t.status === 'success' ? t.result : ZERO_ADDRESS
          const r = reserveRes[i]
          return { currency, token, reserve: r.status === 'success' ? r.result : 0n }
        }).filter(x => x.token !== ZERO_ADDRESS)

        // Stage 2: wallet balance and total supply of each registered token, plus wallet USDC
        const [balRes, supplyRes, usdcBal] = await Promise.all([
          client!.multicall({
            allowFailure: true,
            contracts: registered.map(x => ({ address: x.token, abi: erc20Abi, functionName: 'balanceOf' as const, args: [wallet] as const })),
          }),
          client!.multicall({
            allowFailure: true,
            contracts: registered.map(x => ({ address: x.token, abi: erc20Abi, functionName: 'totalSupply' as const })),
          }),
          client!.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [wallet] }),
        ])

        const raw = registered.map((x, i) => {
          const b = balRes[i]
          const s = supplyRes[i]
          const balance = b.status === 'success' ? b.result : 0n
          const supply = s.status === 'success' ? s.result : 0n
          // Same pro-rata maths as the contract's redeem()
          const value = supply > 0n ? (balance * x.reserve) / supply : 0n
          return { ...x, balance, supply, value }
        }).filter(x => x.balance > 0n)

        const totalValueUsdc = raw.reduce((sum, x) => sum + toUsdc(x.value), 0)
        const holdings: Holding[] = raw
          .map(x => ({
            currency: x.currency,
            token: x.token,
            units: toUsdc(x.balance),
            valueUsdc: toUsdc(x.value),
            share: totalValueUsdc > 0 ? toUsdc(x.value) / totalValueUsdc : 0,
            poolReserveUsdc: toUsdc(x.reserve),
            poolSupply: toUsdc(x.supply),
          }))
          .sort((a, b) => b.valueUsdc - a.valueUsdc)

        // Activity feed: failure here must not hide the balances above
        let activity: FactoryEvent[] = []
        let activityError: string | null = null
        try {
          activity = await fetchFactoryEvents(wallet)
        } catch {
          activityError = 'Could not load mint/redeem history from the explorer.'
        }

        const depositedUsdc = activity.filter(e => e.type === 'mint').reduce((s, e) => s + toUsdc(e.usdc), 0)
        const withdrawnUsdc = activity.filter(e => e.type === 'redeem').reduce((s, e) => s + toUsdc(e.usdc), 0)

        let running = 0
        const series: SeriesPoint[] = [...activity]
          .sort((a, b) => a.ts - b.ts)
          .map(e => {
            running += (e.type === 'mint' ? 1 : -1) * toUsdc(e.usdc)
            return { ts: e.ts, net: running }
          })

        if (cancelled) return
        setData({
          status: 'ready', error: null, activityError,
          registeredCount: registered.length,
          holdings, totalValueUsdc,
          walletUsdc: toUsdc(usdcBal),
          depositedUsdc, withdrawnUsdc,
          netDepositedUsdc: depositedUsdc - withdrawnUsdc,
          activity, series,
          fetchedAt: Math.floor(Date.now() / 1000),
        })
      } catch (e) {
        if (cancelled) return
        console.error(e)
        setData(prev => ({ ...prev, status: 'error', error: 'Could not read on-chain data. Try refreshing.' }))
      }
    }

    // Deferred so no state is set synchronously inside the effect body
    const timer = setTimeout(() => { void run(address) }, 0)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [address, client, tick])

  return { data, refresh }
}
