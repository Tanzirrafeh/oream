/**
 * Reads the factory's Minted / Redeemed events from the ArcScan (Blockscout) API.
 *
 * The public RPC rejects eth_getLogs ranges larger than about 1,000 blocks (roughly
 * 8 minutes on Arc), so scanning history over RPC is not practical from the browser.
 * The explorer API returns decoded logs with pagination and allows browser requests.
 */
import { requireChain } from '@/onchain-facts'
import { CHAIN_ID, FACTORY_ADDRESS, resolveCode } from './currencies'

export interface FactoryEvent {
  type: 'mint' | 'redeem'
  code: string
  /** USDC in (mint) or USDC out (redeem), 6 decimals */
  usdc: bigint
  /** fxToken out (mint) or fxToken in (redeem), 6 decimals */
  fx: bigint
  /** unix seconds */
  ts: number
  txHash: string
}

interface DecodedParam { name: string; value: string }
interface LogItem {
  block_timestamp?: string
  transaction_hash?: string
  decoded?: { method_call?: string; parameters?: DecodedParam[] } | null
}
interface LogsPage {
  items?: LogItem[]
  next_page_params?: Record<string, string | number> | null
}

function param(params: DecodedParam[], name: string): string | undefined {
  return params.find(p => p.name === name)?.value
}

function toBigInt(v: string | undefined): bigint {
  try { return v ? BigInt(v) : 0n } catch { return 0n }
}

/**
 * Fetch up to `maxPages` pages (50 logs each) of factory logs, newest first, and keep
 * the Minted / Redeemed events that belong to `user`.
 */
export async function fetchFactoryEvents(user: string, maxPages = 20): Promise<FactoryEvent[]> {
  const base = `${requireChain(CHAIN_ID).explorerBase}/api/v2/addresses/${FACTORY_ADDRESS}/logs`
  const wallet = user.toLowerCase()
  const out: FactoryEvent[] = []
  let next: Record<string, string | number> | null = {}

  for (let page = 0; page < maxPages && next; page++) {
    const query = new URLSearchParams(Object.entries(next).map(([k, v]) => [k, String(v)])).toString()
    const res = await fetch(query ? `${base}?${query}` : base)
    if (!res.ok) throw new Error(`Explorer API ${res.status}`)
    const json = (await res.json()) as LogsPage

    for (const item of json.items ?? []) {
      const method = item.decoded?.method_call?.split('(')[0]
      if (method !== 'Minted' && method !== 'Redeemed') continue
      const params = item.decoded?.parameters ?? []
      if ((param(params, 'user') ?? '').toLowerCase() !== wallet) continue

      const isMint = method === 'Minted'
      out.push({
        type: isMint ? 'mint' : 'redeem',
        code: resolveCode(param(params, 'code') ?? '?'),
        usdc: toBigInt(param(params, isMint ? 'usdcIn' : 'usdcOut')),
        fx: toBigInt(param(params, isMint ? 'fxOut' : 'fxIn')),
        ts: item.block_timestamp ? Math.floor(Date.parse(item.block_timestamp) / 1000) : 0,
        txHash: item.transaction_hash ?? '',
      })
    }
    next = json.next_page_params ?? null
  }
  return out
}
