import React from 'react'
import { ConnectKitButton } from 'connectkit'
import {
  ArrowRight,
  ArrowLeftRight,
  Repeat,
  PiggyBank,
  CircleDollarSign,
  Layers,
  LayoutDashboard,
} from 'lucide-react'
import type { HubId } from './HeaderNav'

export interface LandingPageProps {
  onSelectHub: (hub: HubId) => void
}

const FEATURES = [
  {
    title: 'Cross-Chain Bridge',
    description:
      'Move native USDC across Ethereum, Base, Arbitrum, Sui, and Arc via Circle CCTP and AnyRoute with zero liquidity pool fees.',
    icon: ArrowLeftRight,
  },
  {
    title: 'Swap & Routing',
    description:
      'Execute instant on-chain swaps and optimal cross-chain routing with transparent quotes and sub-second settlement on Arc.',
    icon: Repeat,
  },
  {
    title: 'Earn & Borrow',
    description:
      'Deploy idle USDC into Morpho vaults to earn sustainable on-chain yield or borrow against your collateral.',
    icon: PiggyBank,
  },
  {
    title: 'Circle Wallet',
    description:
      'Sign in with email using developer-controlled smart wallets with per-account safeguards and instant withdrawals.',
    icon: CircleDollarSign,
  },
  {
    title: 'Unified Gateway',
    description:
      'Manage and route your cross-chain USDC balances from a single unified interface without manual network switching.',
    icon: Layers,
  },
  {
    title: 'Dashboard & AI Copilot',
    description:
      'Track real-time balances, transaction history, and get guided execution insights from the built-in AI Copilot.',
    icon: LayoutDashboard,
  },
]

const STEPS = [
  {
    step: '01',
    title: 'Connect',
    description:
      'Connect your browser wallet or sign in with your email via Circle Wallet in seconds.',
  },
  {
    step: '02',
    title: 'Bridge & Swap',
    description:
      'Route USDC from Ethereum, Base, Arbitrum, or Sui onto Arc with native CCTP finality.',
  },
  {
    step: '03',
    title: 'Earn & Manage',
    description:
      'Put your USDC to work in Morpho vaults and monitor every position from your dashboard.',
  },
]

export default function LandingPage({ onSelectHub: _onSelectHub }: LandingPageProps) {
  const openApp = () => {
    window.location.href = '/flowfi/index.html'
  }

  return (
    <div className="w-full flex flex-col gap-20 pb-16">
      {/* Hero */}
      <section className="pt-8 sm:pt-12 flex flex-col items-center text-center px-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-xs font-medium text-zinc-300 mb-6">
          <span>Arc Mainnet &amp; Cross-Chain USDC</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-semibold tracking-tight text-white max-w-3xl leading-[1.1] mb-5">
          Where cross-chain USDC becomes productive on Arc.
        </h1>

        <p className="text-base sm:text-lg text-zinc-400 max-w-2xl leading-relaxed mb-8">
          Oream unifies Circle CCTP bridging, instant swaps, Morpho yield vaults, and Circle Wallet
          into one fast, non-custodial interface.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
          <button
            onClick={openApp}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl font-semibold text-sm transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)', color: 'var(--accent-ink, #090a0d)' }}
          >
            <span>Launch App</span>
            <ArrowRight className="size-4" />
          </button>

          <ConnectKitButton />
        </div>

        {/* Key Metrics */}
        <div className="w-full max-w-3xl grid grid-cols-3 gap-4 mt-14 pt-8 border-t border-white/10">
          <div className="flex flex-col items-center">
            <span className="text-xl sm:text-2xl font-semibold text-white font-mono">1:1</span>
            <span className="text-xs text-zinc-400 mt-1">Native USDC Settlement</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-xl sm:text-2xl font-semibold text-white font-mono">&lt; 1s</span>
            <span className="text-xs text-zinc-400 mt-1">Arc Finality</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-xl sm:text-2xl font-semibold text-white font-mono">5+</span>
            <span className="text-xs text-zinc-400 mt-1">Connected Networks</span>
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section className="px-4 max-w-5xl mx-auto w-full">
        <div className="mb-8">
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Everything you need for USDC
          </h2>
          <p className="text-sm text-zinc-400 mt-2">
            Built for speed, capital efficiency, and seamless cross-chain execution.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <div
                key={feature.title}
                className="p-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-white/20 transition-colors flex flex-col gap-3"
              >
                <div className="size-10 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-amber-300">
                  <Icon className="size-5" />
                </div>
                <h3 className="text-base font-semibold text-white">{feature.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{feature.description}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Architecture / How It Works */}
      <section className="px-4 max-w-5xl mx-auto w-full">
        <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/10">
          <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight mb-6">
            How Oream works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {STEPS.map((item) => (
              <div key={item.step} className="flex flex-col gap-2">
                <span className="text-xs font-mono text-amber-300">{item.step}</span>
                <h3 className="text-base font-semibold text-white">{item.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="px-4 text-center flex flex-col items-center">
        <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-3">
          Start using Oream today
        </h2>
        <p className="text-sm text-zinc-400 max-w-md mb-6">
          Bridge, swap, and earn on Arc with sub-second finality.
        </p>
        <button
          onClick={openApp}
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-semibold text-sm transition-opacity hover:opacity-90"
          style={{ background: 'var(--accent)', color: 'var(--accent-ink, #090a0d)' }}
        >
          <span>Launch Oream App</span>
          <ArrowRight className="size-4" />
        </button>
      </section>
    </div>
  )
}
