import React, { useState, useEffect } from 'react'
import {
  ShieldCheck,
  Zap,
  ExternalLink,
  Droplets,
  Clock,
  Lock,
  CreditCard,
  CheckCircle2,
  HelpCircle,
  Activity,
  Fuel,
} from 'lucide-react'
import { sepolia, baseSepolia, arbitrumSepolia } from 'viem/chains'
import ChainIcon from './ChainIcon'

export interface TransferIntelligencePanelProps {
  subTab: 'bridge' | 'onramp' | 'passkey'
}

interface BridgeRecord {
  id: string
  amount: string
  fromChain: string
  toChain: string
  timestamp: number
  txHash?: string
}

const cardStyle: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)',
  background: 'rgba(255,255,255,0.05)',
  backdropFilter: 'blur(20px) saturate(180%)',
  WebkitBackdropFilter: 'blur(20px) saturate(180%)',
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: '24px',
}

const innerCardStyle: React.CSSProperties = {
  background: 'rgba(0,0,0,0.25)',
  border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: '16px',
}

function loadSavedHistory(): BridgeRecord[] {
  try {
    const saved = localStorage.getItem('xreserve_bridge_history')
    if (saved) {
      const parsed: unknown = JSON.parse(saved)
      if (Array.isArray(parsed)) {
        return parsed as BridgeRecord[]
      }
    }
  } catch {
    // ignore
  }
  return []
}

export default function TransferIntelligencePanel({ subTab }: TransferIntelligencePanelProps) {
  const [history, setHistory] = useState<BridgeRecord[]>(loadSavedHistory)

  // Listen for live bridge completion events dispatched from BridgePanel
  useEffect(() => {
    const handleUpdate = () => {
      setHistory(loadSavedHistory())
    }
    window.addEventListener('xreserve-bridge-history-update', handleUpdate)
    return () => {
      window.removeEventListener('xreserve-bridge-history-update', handleUpdate)
    }
  }, [])

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* ─────────────────── 1. BRIDGE CONTEXT ─────────────────── */}
      {subTab === 'bridge' && (
        <>
          {/* CCTP Protocol Guarantee */}
          <div className="p-5 flex flex-col gap-3" style={cardStyle}>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Circle CCTP Protocol</h3>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Circle's <strong>Cross-Chain Transfer Protocol (CCTP)</strong> burns native USDC on the source chain
              and mints identical native USDC directly on Arc Testnet.
            </p>
            <div className="grid grid-cols-2 gap-2.5 mt-1">
              <div className="p-3 flex flex-col gap-1" style={innerCardStyle}>
                <span className="text-[11px] font-medium text-zinc-400">Security Model</span>
                <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="size-3" /> Native 1:1 Mint
                </span>
              </div>
              <div className="p-3 flex flex-col gap-1" style={innerCardStyle}>
                <span className="text-[11px] font-medium text-zinc-400">Bridge Slippage</span>
                <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="size-3" /> 0.00% Guaranteed
                </span>
              </div>
            </div>
          </div>

          {/* Network Finality Matrix with Vector Icons */}
          <div className="p-5 flex flex-col gap-3.5" style={cardStyle}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="size-4 text-amber-300" />
                <h3 className="text-sm font-semibold text-white">Route Speed & Status</h3>
              </div>
              <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" /> All Systems Live
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between p-3 rounded-xl" style={innerCardStyle}>
                <div className="flex items-center gap-2.5">
                  <ChainIcon chainId={baseSepolia.id} size={20} />
                  <div>
                    <div className="text-xs font-semibold text-white">Base Sepolia</div>
                    <div className="text-[11px] text-zinc-400">Fast attestation</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono font-medium text-amber-300">~1–2 min</div>
                  <div className="text-[10px] text-emerald-400">Optimistic finality</div>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl" style={innerCardStyle}>
                <div className="flex items-center gap-2.5">
                  <ChainIcon chainId={arbitrumSepolia.id} size={20} />
                  <div>
                    <div className="text-xs font-semibold text-white">Arbitrum Sepolia</div>
                    <div className="text-[11px] text-zinc-400">Fast attestation</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono font-medium text-amber-300">~1–2 min</div>
                  <div className="text-[10px] text-emerald-400">Optimistic finality</div>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl" style={innerCardStyle}>
                <div className="flex items-center gap-2.5">
                  <ChainIcon chainId={sepolia.id} size={20} />
                  <div>
                    <div className="text-xs font-semibold text-white">Ethereum Sepolia</div>
                    <div className="text-[11px] text-zinc-400">PoS Casper finality</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono font-medium text-zinc-300">~12–15 min</div>
                  <div className="text-[10px] text-zinc-400">L1 epoch check</div>
                </div>
              </div>
            </div>
          </div>

          {/* Testnet Faucets & Developer Resources */}
          <div className="p-5 flex flex-col gap-3" style={cardStyle}>
            <div className="flex items-center gap-2">
              <Droplets className="size-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">Need Testnet Funds?</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href="https://faucet.circle.com/"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] transition-colors group"
              >
                <div>
                  <div className="text-xs font-medium text-white group-hover:text-cyan-300 transition-colors">
                    Circle USDC Faucet
                  </div>
                  <div className="text-[10px] text-zinc-400">Sepolia / Base / Arb USDC</div>
                </div>
                <ExternalLink className="size-3 text-zinc-500 group-hover:text-cyan-300 transition-colors" />
              </a>

              <a
                href="https://cloud.google.com/application/web3/faucet/ethereum/sepolia"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] transition-colors group"
              >
                <div>
                  <div className="text-xs font-medium text-white group-hover:text-cyan-300 transition-colors">
                    Sepolia ETH Gas
                  </div>
                  <div className="text-[10px] text-zinc-400">Free gas for transactions</div>
                </div>
                <ExternalLink className="size-3 text-zinc-500 group-hover:text-cyan-300 transition-colors" />
              </a>

              <a
                href="https://explorer.testnet.arc.io"
                target="_blank"
                rel="noreferrer"
                className="sm:col-span-2 flex items-center justify-between p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] transition-colors group"
              >
                <div>
                  <div className="text-xs font-medium text-white group-hover:text-cyan-300 transition-colors">
                    Arc Testnet Explorer
                  </div>
                  <div className="text-[10px] text-zinc-400">Inspect blocks, contracts & transactions</div>
                </div>
                <ExternalLink className="size-3 text-zinc-500 group-hover:text-cyan-300 transition-colors" />
              </a>
            </div>
          </div>

          {/* Recent Bridge History (Live Updates) */}
          {history.length > 0 && (
            <div className="p-5 flex flex-col gap-3" style={cardStyle}>
              <div className="flex items-center gap-2">
                <Activity className="size-4 text-zinc-400" />
                <h3 className="text-sm font-semibold text-white">Recent Bridge History</h3>
              </div>
              <div className="flex flex-col gap-2 max-h-48 overflow-y-auto custom-scrollbar">
                {history.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between p-2.5 rounded-xl" style={innerCardStyle}>
                    <div>
                      <div className="text-xs font-semibold text-white">{tx.amount} USDC</div>
                      <div className="text-[10px] text-zinc-400">
                        {tx.fromChain} → {tx.toChain}
                      </div>
                    </div>
                    <span className="text-[11px] text-emerald-400 font-medium">Completed</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* ─────────────────── 2. ONRAMP CONTEXT ─────────────────── */}
      {subTab === 'onramp' && (
        <>
          <div className="p-5 flex flex-col gap-3" style={cardStyle}>
            <div className="flex items-center gap-2">
              <CreditCard className="size-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Direct Fiat Onramp</h3>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Purchase digital dollars with traditional payment methods. Funds are directly settled on-chain without
              requiring an exchange intermediary.
            </p>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <div className="p-3 flex flex-col gap-1" style={innerCardStyle}>
                <span className="text-[11px] text-zinc-400">Supported Methods</span>
                <span className="text-xs font-semibold text-white">Debit, Apple/Google Pay, Bank</span>
              </div>
              <div className="p-3 flex flex-col gap-1" style={innerCardStyle}>
                <span className="text-[11px] text-zinc-400">Purchase Limits</span>
                <span className="text-xs font-semibold text-emerald-300">$1 – $10,000 USD</span>
              </div>
            </div>
          </div>

          <div className="p-5 flex flex-col gap-3" style={cardStyle}>
            <div className="flex items-center gap-2">
              <HelpCircle className="size-4 text-amber-300" />
              <h3 className="text-sm font-semibold text-white">Testnet Simulation</h3>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              In testnet mode, onramps run in a sandbox environment. No real funds or credit card charges are
              processed. You receive testnet USDC for development and testing.
            </p>
          </div>
        </>
      )}

      {/* ─────────────────── 3. PASSKEY CONTEXT ─────────────────── */}
      {subTab === 'passkey' && (
        <>
          <div className="p-5 flex flex-col gap-3" style={cardStyle}>
            <div className="flex items-center gap-2">
              <Lock className="size-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Smart Account Security</h3>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Powered by <strong>ERC-4337 Account Abstraction</strong> and WebAuthn. Use your device's biometric
              hardware (FaceID, TouchID, Windows Hello) as your cryptographic private key.
            </p>
            <div className="flex flex-col gap-2 mt-1">
              <div className="p-3 flex items-center justify-between" style={innerCardStyle}>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-3.5 text-emerald-400" />
                  <span className="text-xs text-white">No Seed Phrases Required</span>
                </div>
                <CheckCircle2 className="size-3.5 text-emerald-400" />
              </div>
              <div className="p-3 flex items-center justify-between" style={innerCardStyle}>
                <div className="flex items-center gap-2">
                  <Fuel className="size-3.5 text-amber-300" />
                  <span className="text-xs text-white">Gas Sponsored (Circle Paymaster)</span>
                </div>
                <CheckCircle2 className="size-3.5 text-emerald-400" />
              </div>
            </div>
          </div>

          <div className="p-5 flex flex-col gap-3" style={cardStyle}>
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-zinc-400" />
              <h3 className="text-sm font-semibold text-white">Biometric Device Credentials</h3>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Keys are generated inside your device's Secure Enclave / TPM and never leave your hardware. Phishing-proof
              signatures authenticate all on-chain transactions.
            </p>
          </div>
        </>
      )}
    </div>
  )
}
