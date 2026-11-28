#!/usr/bin/env bun
/**
 * oracle-bot.ts — xReserve oracle rate-push bot
 *
 * Fetches live USD forex rates from open.er-api.com (frankfurter.app fallback)
 * and calls XReserveFactory.setRates() on Arc Testnet every 30 minutes.
 *
 * Usage:
 *   ORACLE_PRIVATE_KEY=0x... bun run scripts/oracle-bot.ts
 *
 * Optional env:
 *   INTERVAL_SECONDS=1800   (default: 1800 = 30 min)
 *   DRY_RUN=true            (fetch + log only, no tx)
 *
 * The private key must belong to the wallet set as `oracle` on the factory.
 * Factory owner is 0x5B12Ce46C7194aD57d143bC22847224047b1Ef42 and was set as
 * oracle at deploy time — use that wallet's key for a self-hosted setup.
 */

import { createWalletClient, createPublicClient, http, parseAbi } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { arcTestnet } from 'viem/chains'

// ── Config ────────────────────────────────────────────────────────────────────
const FACTORY = '0x69c025a6d12262620a132d6fb482c72d521a5385' as const
const RPC      = 'https://rpc.testnet.arc.io'
const INTERVAL = Number(process.env.INTERVAL_SECONDS ?? 1800) * 1000
const DRY_RUN  = process.env.DRY_RUN === 'true'

const CURRENCIES = [
  'BDT','EUR','GBP','INR','JPY','ARS','SAR','ZWL','NGN','PKR',
  'CAD','AUD','CHF','BRL','CNY','MXN','AED','ZAR','KRW','TRY',
  'SGD','IDR','PHP','SEK','THB',
]

const FACTORY_ABI = parseAbi([
  'function setRates(string[] calldata codes, uint256[] calldata rates) external',
  'function tokens(string calldata code) external view returns (address)',
  'function rates(string calldata code) external view returns (uint256)',
])

// ── Forex fetch ───────────────────────────────────────────────────────────────
async function fetchRates(): Promise<Record<string, number>> {
  try {
    const res  = await fetch('https://open.er-api.com/v6/latest/USD')
    const json = await res.json() as { rates?: Record<string, number> }
    if (json.rates) return json.rates
  } catch { /* fall through */ }

  // Frankfurter fallback
  const res  = await fetch('https://api.frankfurter.app/latest?from=USD')
  const json = await res.json() as { rates?: Record<string, number> }
  if (json.rates) return { ...json.rates, USD: 1 }

  throw new Error('Both forex APIs failed')
}

// ── Main loop ─────────────────────────────────────────────────────────────────
async function pushRates() {
  const key = process.env.ORACLE_PRIVATE_KEY as `0x${string}` | undefined
  if (!key && !DRY_RUN) {
    console.error('ERROR: ORACLE_PRIVATE_KEY env var is required (set DRY_RUN=true to skip tx)')
    process.exit(1)
  }

  console.log(`[oracle-bot] Starting — interval=${INTERVAL/1000}s dry_run=${DRY_RUN}`)

  const publicClient = createPublicClient({ chain: arcTestnet, transport: http(RPC) })
  const walletClient = key
    ? createWalletClient({ account: privateKeyToAccount(key), chain: arcTestnet, transport: http(RPC) })
    : null

  async function tick() {
    const ts = new Date().toISOString()
    console.log(`\n[oracle-bot] ${ts} — fetching rates…`)

    let forex: Record<string, number>
    try {
      forex = await fetchRates()
      console.log(`[oracle-bot] Forex OK — sample BDT=${forex['BDT']?.toFixed(4)} EUR=${forex['EUR']?.toFixed(6)}`)
    } catch (e) {
      console.error(`[oracle-bot] Forex fetch failed: ${String(e)}`)
      return
    }

    // Filter to currencies that are registered on-chain
    const registered: string[] = []
    for (const code of CURRENCIES) {
      const addr = await publicClient.readContract({
        address: FACTORY, abi: FACTORY_ABI, functionName: 'tokens', args: [code],
      })
      if (addr !== '0x0000000000000000000000000000000000000000') {
        registered.push(code)
      }
    }

    if (registered.length === 0) {
      console.log('[oracle-bot] No currencies registered on-chain yet — skipping')
      return
    }

    // Build rate array: rate is fiat units per 1 USDC, scaled by 1e6
    // Contract: fxAmount = (usdcAmount * rate) / 1e6
    // So rate = fxRate * 1e6 (where fxRate = units of local currency per 1 USD)
    const codes: string[]   = []
    const rateVals: bigint[] = []
    for (const code of registered) {
      const fxRate = forex[code]
      if (!fxRate || fxRate <= 0) {
        console.warn(`[oracle-bot] No rate for ${code} — skipping`)
        continue
      }
      codes.push(code)
      // Scale: rate stored as (fiat_per_usd * 1e6), integer
      rateVals.push(BigInt(Math.round(fxRate * 1e6)))
      console.log(`  ${code}: ${fxRate.toFixed(4)} → on-chain ${Math.round(fxRate * 1e6)}`)
    }

    if (DRY_RUN) {
      console.log('[oracle-bot] DRY_RUN=true — skipping transaction')
      return
    }

    if (!walletClient) return

    try {
      const hash = await walletClient.writeContract({
        address: FACTORY,
        abi: FACTORY_ABI,
        functionName: 'setRates',
        args: [codes, rateVals],
      })
      console.log(`[oracle-bot] setRates tx submitted: ${hash}`)
      const receipt = await publicClient.waitForTransactionReceipt({ hash })
      console.log(`[oracle-bot] Confirmed in block ${receipt.blockNumber} — status: ${receipt.status}`)
    } catch (e) {
      console.error(`[oracle-bot] TX failed: ${String(e)}`)
    }
  }

  // Run immediately, then on interval
  await tick()
  setInterval(() => { void tick() }, INTERVAL)
}

void pushRates()
