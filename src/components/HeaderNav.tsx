import React from 'react'
import { ConnectKitButton } from 'connectkit'
import { Globe2, Coins, PieChart, ArrowLeftRight, ShieldCheck } from 'lucide-react'

export type HubId = 'overview' | 'trade' | 'portfolio' | 'transfer' | 'reserve'

export interface HeaderNavProps {
  activeHub: HubId
  onSelectHub: (hub: HubId) => void
}

export function DotMark() {
  const on = new Set(['0,0', '4,0', '1,1', '3,1', '2,2'])
  return (
    <div
      className="grid shrink-0 p-2 rounded-xl"
      aria-hidden="true"
      style={{
        gridTemplateColumns: 'repeat(5, 4px)',
        gridTemplateRows: 'repeat(3, 4px)',
        gap: 3,
        background: 'rgba(255,255,255,0.06)',
        border: '1px solid rgba(255,255,255,0.12)',
      }}
    >
      {Array.from({ length: 15 }, (_, i) => {
        const lit = on.has(`${i % 5},${Math.floor(i / 5)}`)
        return (
          <span
            key={i}
            className="rounded-full"
            style={{
              width: 4,
              height: 4,
              background: lit ? '#E8FF1F' : 'rgba(255,255,255,0.16)',
            }}
          />
        )
      })}
    </div>
  )
}

const NAV_ITEMS: { id: HubId; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <Globe2 className="size-4" /> },
  { id: 'trade', label: 'Trade', icon: <Coins className="size-4" /> },
  { id: 'portfolio', label: 'Portfolio', icon: <PieChart className="size-4" /> },
  { id: 'transfer', label: 'Transfer', icon: <ArrowLeftRight className="size-4" /> },
  { id: 'reserve', label: 'Reserve', icon: <ShieldCheck className="size-4" /> },
]

export default function HeaderNav({ activeHub, onSelectHub }: HeaderNavProps) {
  return (
    <header className="w-full max-w-6xl mx-auto mb-6 flex flex-col gap-3">
      {/* Top Bar: Brand, Desktop Nav, and Wallet Controls */}
      <div className="w-full flex items-center justify-between">
        {/* Left: Brand */}
        <div
          className="flex items-center gap-3 cursor-pointer group"
          onClick={() => onSelectHub('overview')}
        >
          <img
            src="/oream_logo.png"
            alt="Oream"
            className="size-9 rounded-xl object-cover border border-white/10 shrink-0"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="display text-2xl font-bold tracking-tight text-white group-hover:text-amber-200 transition-colors">
                Oream
              </h1>
              <span className="hidden md:inline-flex text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-zinc-400">
                v2.0
              </span>
            </div>
            <p className="text-xs text-zinc-400 hidden sm:block">USDC-backed country stablecoins</p>
          </div>
        </div>

        {/* Center: Uniswap-style Navigation Links (Desktop) */}
        <nav className="hidden md:flex items-center gap-1.5 p-1 rounded-full bg-white/[0.05] border border-white/[0.08] backdrop-blur-md shadow-inner">
          {NAV_ITEMS.map((item) => {
            const isActive = activeHub === item.id
            return (
              <button
                key={item.id}
                onClick={() => onSelectHub(item.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-white/15 text-white font-semibold shadow-sm backdrop-blur-lg border border-white/10'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Right: Network & Wallet */}
        <div className="flex items-center gap-2.5">
          <span
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: 'var(--ink-2, #f4f4f5)',
            }}
          >
            <span
              className="size-2 rounded-full"
              style={{ background: '#7ce3a4' }}
            />
            Arc Testnet
          </span>
          <ConnectKitButton />
        </div>
      </div>

      {/* Mobile Navigation Bar (Sleek Uniswap Pills) */}
      <div className="md:hidden w-full flex items-center justify-center pt-1">
        <nav className="flex items-center gap-1 p-1 rounded-2xl bg-white/[0.06] border border-white/[0.1] backdrop-blur-md w-full justify-between">
          {NAV_ITEMS.map((item) => {
            const isActive = activeHub === item.id
            return (
              <button
                key={item.id}
                onClick={() => onSelectHub(item.id)}
                className={`flex-1 flex flex-col items-center justify-center py-2 px-1 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-white/20 text-white font-semibold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <span className="mb-0.5">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
