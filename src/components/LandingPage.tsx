import React from 'react'
import {
  ArrowRight,
  TrendingUp,
  Zap,
  ShieldCheck,
  Coins,
  Globe2,
  Lock,
  ArrowLeftRight,
  Layers,
  ChevronRight,
  ExternalLink,
} from 'lucide-react'
import { HubId } from './HeaderNav'

interface LandingPageProps {
  onSelectHub: (hub: HubId) => void
}

export default function LandingPage({ onSelectHub }: LandingPageProps) {
  return (
    <div className="w-full flex flex-col gap-16 md:gap-24 py-4 md:py-8 max-w-6xl mx-auto">
      {/* ── 1. HERO SECTION ────────────────────────────────────────────── */}
      <section className="relative flex flex-col items-center text-center px-4 pt-6 md:pt-12">
        {/* Network & Badge */}
        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] mb-6">
          <img
            src="/oream_logo.png"
            alt="Oream"
            className="size-4 rounded-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
          <span className="text-xs font-medium text-zinc-300">
            Arc Testnet Native • USDC-Backed Sovereign Currency
          </span>
        </div>

        {/* Main Headline */}
        <h1 className="text-4xl sm:text-6xl md:text-7xl font-extralight tracking-tight text-white max-w-4xl leading-[1.08] mb-6">
          Money without borders. <br />
          <span className="font-semibold text-transparent bg-clip-text bg-gradient-to-r from-white via-zinc-200 to-zinc-400">
            Backed 1:1 by USDC.
          </span>
        </h1>

        {/* Subtitle */}
        <p className="text-base sm:text-lg text-zinc-400 max-w-2xl font-normal leading-relaxed mb-8">
          Oream is a decentralized currency protocol built on Arc. Deposit USDC to mint sovereign country stablecoins
          — bdtX, eurX, arsX, sarX, and 21 more — at live forex rates, or bridge liquidity seamlessly via Circle's CCTP.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <button
            onClick={() => onSelectHub('trade')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-2xl font-semibold text-sm transition-all hover:opacity-90 active:scale-98 shadow-sm"
            style={{ background: 'var(--accent)', color: 'var(--accent-ink, #090a0d)' }}
          >
            <span>Launch Mint App</span>
            <ArrowRight className="size-4" />
          </button>

          <button
            onClick={() => onSelectHub('transfer')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl font-medium text-sm text-white bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.1] transition-all active:scale-98"
          >
            <ArrowLeftRight className="size-4 text-zinc-400" />
            <span>Cross-Chain Bridge</span>
          </button>
        </div>

        {/* Live Metrics Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 w-full mt-14 pt-8 border-t border-white/[0.08]">
          <div className="flex flex-col items-center p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
            <span className="text-2xl sm:text-3xl font-light text-white tabular-nums">25+</span>
            <span className="text-xs text-zinc-400 mt-1 font-medium">Country Currencies</span>
          </div>

          <div className="flex flex-col items-center p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
            <span className="text-2xl sm:text-3xl font-light text-emerald-400 tabular-nums">100%</span>
            <span className="text-xs text-zinc-400 mt-1 font-medium">USDC Collateral Backing</span>
          </div>

          <div className="flex flex-col items-center p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
            <span className="text-2xl sm:text-3xl font-light text-amber-300 tabular-nums">&lt; 1s</span>
            <span className="text-xs text-zinc-400 mt-1 font-medium">Arc Finality</span>
          </div>

          <div className="flex flex-col items-center p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
            <span className="text-2xl sm:text-3xl font-light text-cyan-300 tabular-nums">0%</span>
            <span className="text-xs text-zinc-400 mt-1 font-medium">CCTP Bridge Slippage</span>
          </div>
        </div>
      </section>

      {/* ── 2. PILLARS & ARCHITECTURE ────────────────────────────────────── */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5 px-4">
        {/* Pillar 1 */}
        <div
          onClick={() => onSelectHub('trade')}
          className="p-6 rounded-3xl flex flex-col justify-between gap-6 cursor-pointer group transition-all hover:bg-white/[0.06]"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <div className="flex flex-col gap-3">
            <div className="size-10 rounded-2xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-300">
              <Coins className="size-5" />
            </div>
            <h3 className="text-lg font-semibold text-white group-hover:text-amber-200 transition-colors">
              Multi-Currency Mint
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Mint BDT (bdtX), EUR (eurX), ARS (arsX), and dozens more directly using USDC. Always pro-rata collateralized and redeemable on-demand.
            </p>
          </div>
          <div className="flex items-center text-xs font-semibold text-amber-300 gap-1 mt-2">
            <span>Explore Currencies</span>
            <ChevronRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Pillar 2 */}
        <div
          onClick={() => onSelectHub('transfer')}
          className="p-6 rounded-3xl flex flex-col justify-between gap-6 cursor-pointer group transition-all hover:bg-white/[0.06]"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <div className="flex flex-col gap-3">
            <div className="size-10 rounded-2xl bg-cyan-400/10 border border-cyan-400/20 flex items-center justify-center text-cyan-300">
              <Zap className="size-5" />
            </div>
            <h3 className="text-lg font-semibold text-white group-hover:text-cyan-200 transition-colors">
              Circle CCTP Protocol
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Native burn-and-mint bridge powered by Circle. Transfer USDC between Ethereum Sepolia, Base Sepolia, Arbitrum Sepolia, and Arc Testnet without liquidity pool fees.
            </p>
          </div>
          <div className="flex items-center text-xs font-semibold text-cyan-300 gap-1 mt-2">
            <span>Open Bridge</span>
            <ChevronRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Pillar 3 */}
        <div
          onClick={() => onSelectHub('reserve')}
          className="p-6 rounded-3xl flex flex-col justify-between gap-6 cursor-pointer group transition-all hover:bg-white/[0.06]"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <div className="flex flex-col gap-3">
            <div className="size-10 rounded-2xl bg-emerald-400/10 border border-emerald-400/20 flex items-center justify-center text-emerald-300">
              <ShieldCheck className="size-5" />
            </div>
            <h3 className="text-lg font-semibold text-white group-hover:text-emerald-200 transition-colors">
              Proof of Solvency
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Every token is 100% verifiable on-chain via ArcScan. Total supplies, oracle heartbeat freshness, and reserve vaults are transparent to everyone.
            </p>
          </div>
          <div className="flex items-center text-xs font-semibold text-emerald-300 gap-1 mt-2">
            <span>Inspect Solvency</span>
            <ChevronRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      </section>

      {/* ── 3. FEATURE SPOTLIGHT: HOW IT WORKS ─────────────────────────── */}
      <section
        className="p-8 sm:p-12 rounded-3xl mx-4 flex flex-col gap-8"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <div className="max-w-xl">
          <span className="text-xs font-mono font-medium text-amber-300 uppercase tracking-wider">
            Architecture
          </span>
          <h2 className="text-2xl sm:text-3xl font-light text-white tracking-tight mt-1">
            How Oream powers global stablecoins
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex flex-col gap-2">
            <div className="text-xs font-mono font-bold text-zinc-500">01 / DEPOSIT</div>
            <div className="text-sm font-semibold text-white">Deposit USDC on Arc</div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Connect your wallet or use a passkey-powered Smart Account. Deposit native USDC directly on Arc Testnet.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <div className="text-xs font-mono font-bold text-zinc-500">02 / MINT</div>
            <div className="text-sm font-semibold text-white">Real-Time Forex Conversion</div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Live oracle exchange rates calculate exact local currency outputs. Smart contracts mint standard ERC-20 FxTokens in under a second.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <div className="text-xs font-mono font-bold text-zinc-500">03 / REDEEM</div>
            <div className="text-sm font-semibold text-white">Guaranteed Pro-Rata Solvency</div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Burn any country stablecoin at any time to receive back your proportional share of the USDC reserve pool.
            </p>
          </div>
        </div>
      </section>

      {/* ── 4. CTA BANNER ──────────────────────────────────────────────── */}
      <section className="text-center px-4 py-8 flex flex-col items-center">
        <h2 className="text-3xl sm:text-4xl font-light text-white tracking-tight mb-4">
          Ready to experience frictionless sovereign currencies?
        </h2>
        <p className="text-sm text-zinc-400 max-w-md mb-6">
          Start minting country stablecoins on Arc Testnet with sub-second finality.
        </p>
        <button
          onClick={() => onSelectHub('trade')}
          className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl font-semibold text-sm transition-all hover:opacity-90 active:scale-98 shadow-sm"
          style={{ background: 'var(--accent)', color: 'var(--accent-ink, #090a0d)' }}
        >
          <span>Enter App & Trade</span>
          <ArrowRight className="size-4" />
        </button>
      </section>
    </div>
  )
}
