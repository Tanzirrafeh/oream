/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
/**
 * PasskeyPanel — Circle Modular Wallets with passkey (WebAuthn) login
 * No MetaMask needed. Gasless transactions via Circle Gas Station.
 */
import { useState, useEffect } from 'react'
import { createPublicClient } from 'viem'
import { arcTestnet } from 'viem/chains'
import {
  createBundlerClient,
  toWebAuthnAccount,
  type P256Credential,
  type SmartAccount,
} from 'viem/account-abstraction'
import {
  WebAuthnMode,
  toCircleSmartAccount,
  toModularTransport,
  toPasskeyTransport,
  toWebAuthnCredential,
  encodeTransfer,
  ContractAddress,
} from '@circle-fin/modular-wallets-core'
import { MODULAR_CLIENT_KEY, MODULAR_CLIENT_URL } from './config'
import { parseUsdc } from '@/onchain-money'
import { Fingerprint, Loader2, Wallet, Send, CheckCircle2, AlertCircle, Copy, Check as CheckIcon } from 'lucide-react'
import { toast } from 'sonner'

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

type Phase = 'idle' | 'registering' | 'logging-in' | 'ready' | 'sending'

const CRED_KEY = 'xreserve_passkey_credential'

export default function PasskeyPanel() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [account, setAccount] = useState<SmartAccount | null>(null)
  const [username, setUsername] = useState('')
  const [recipient, setRecipient] = useState('')
  const [sendAmount, setSendAmount] = useState('')
  const [lastTxHash, setLastTxHash] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isConfigured = !!MODULAR_CLIENT_KEY

  // Restore credential from localStorage on mount
  useEffect(() => {
    const raw = localStorage.getItem(CRED_KEY)
    if (raw && isConfigured) {
      try {
        const credential = JSON.parse(raw) as P256Credential
        void restoreSession(credential)
      } catch { /* ignore */ }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfigured])

  function getTransports() {
    const url = MODULAR_CLIENT_URL
    const key = MODULAR_CLIENT_KEY!
    const passkeyTransport  = toPasskeyTransport(url, key)
    const modularTransport  = toModularTransport(`${url}/arcTestnet`, key)
    return { passkeyTransport, modularTransport }
  }

  async function restoreSession(credential: P256Credential) {
    if (!isConfigured) return
    try {
      const { modularTransport } = getTransports()
      const client = createPublicClient({ chain: arcTestnet, transport: modularTransport })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const acc = await toCircleSmartAccount({ client, owner: toWebAuthnAccount({ credential }) })
      setAccount(acc)
      setPhase('ready')
    } catch { /* credential may be stale */ }
  }

  async function handleRegister() {
    if (!isConfigured || !username.trim()) return
    setError(null)
    setPhase('registering')
    try {
      const { passkeyTransport, modularTransport } = getTransports()
      const credential = await toWebAuthnCredential({ transport: passkeyTransport, mode: WebAuthnMode.Register, username: username.trim() })
      localStorage.setItem(CRED_KEY, JSON.stringify(credential))
      const client = createPublicClient({ chain: arcTestnet, transport: modularTransport })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const acc = await toCircleSmartAccount({ client, owner: toWebAuthnAccount({ credential }) })
      setAccount(acc)
      setPhase('ready')
      toast.success('Passkey wallet created!')
    } catch (err) {
      const msg = (err as Error)?.message ?? String(err)
      setError(msg.includes('NotAllowedError') ? 'Passkey prompt cancelled.' : msg.slice(0, 120))
      setPhase('idle')
    }
  }

  async function handleLogin() {
    if (!isConfigured) return
    setError(null)
    setPhase('logging-in')
    try {
      const { passkeyTransport, modularTransport } = getTransports()
      const credential = await toWebAuthnCredential({ transport: passkeyTransport, mode: WebAuthnMode.Login })
      localStorage.setItem(CRED_KEY, JSON.stringify(credential))
      const client = createPublicClient({ chain: arcTestnet, transport: modularTransport })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const acc = await toCircleSmartAccount({ client, owner: toWebAuthnAccount({ credential }) })
      setAccount(acc)
      setPhase('ready')
      toast.success('Logged in with passkey!')
    } catch (err) {
      const msg = (err as Error)?.message ?? String(err)
      setError(msg.includes('NotAllowedError') ? 'Passkey prompt cancelled.' : msg.slice(0, 120))
      setPhase('idle')
    }
  }

  function handleLogout() {
    localStorage.removeItem(CRED_KEY)
    setAccount(null)
    setPhase('idle')
    setLastTxHash(null)
  }

  async function handleSendUsdc() {
    if (!account || !recipient || !sendAmount) return
    const amountNum = parseFloat(sendAmount)
    if (!isFinite(amountNum) || amountNum <= 0) { toast.error('Invalid amount'); return }
    if (!/^0x[0-9a-fA-F]{40}$/.test(recipient)) { toast.error('Invalid recipient address'); return }

    setError(null)
    setPhase('sending')
    try {
      const { modularTransport } = getTransports()
      const bundlerClient = createBundlerClient({ chain: arcTestnet, transport: modularTransport })
      const callData = encodeTransfer(recipient as `0x${string}`, ContractAddress.ArcTestnet_USDC, parseUsdc(sendAmount))

      const userOpHash = await bundlerClient.sendUserOperation({ account, calls: [callData], paymaster: true })
      const { receipt } = await bundlerClient.waitForUserOperationReceipt({ hash: userOpHash })
      setLastTxHash(receipt.transactionHash)
      toast.success(`Sent ${sendAmount} USDC gaslessly!`)
      setSendAmount('')
      setRecipient('')
    } catch (err) {
      const msg = (err as Error)?.message ?? String(err)
      setError(msg.slice(0, 160))
      toast.error('Transaction failed.')
    } finally {
      setPhase('ready')
    }
  }

  function copyAddress() {
    if (!account?.address) return
    void navigator.clipboard.writeText(account.address)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const shortAddr = account?.address ? `${account.address.slice(0, 6)}…${account.address.slice(-4)}` : ''
  const busy = phase === 'registering' || phase === 'logging-in' || phase === 'sending'

  if (!isConfigured) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-2 rounded-2xl px-4 py-4" style={card}>
          <AlertCircle className="size-5 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <div>
            <p className="text-sm font-semibold mb-1" style={{ color: 'var(--ink)' }}>Console setup needed</p>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              To use passkey wallets, complete the Circle Console setup described in the chat above, then paste your Client Key into <code className="mono">VITE_CLIENT_KEY</code> in <code className="mono">.env</code> and restart the dev server.
            </p>
            <p className="text-xs mt-2 font-medium" style={{ color: 'var(--accent)' }}>
              Allowed Domain &amp; Passkey Domain: <code className="mono text-xs">i949khxt5weptvpsl457x.preview.studio.arc.io</code>
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2 rounded-2xl px-4 py-3"
           style={{ background: 'rgba(99,102,241,0.07)', border: '1px solid rgba(99,102,241,0.18)' }}>
        <Fingerprint className="size-4 mt-0.5 shrink-0" style={{ color: '#6366f1' }} />
        <p className="text-xs" style={{ color: '#a5b4fc' }}>
          No MetaMask needed. Create a passkey wallet with Face ID / fingerprint — gasless transactions via Circle Gas Station.
        </p>
      </div>

      {phase !== 'ready' && phase !== 'sending' ? (
        <div className="flex flex-col gap-3 p-5" style={card}>
          <div className="h-0.5 -mx-5 -mt-5 mb-3 rounded-t-3xl"
               style={{ background: 'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899)' }} />
          <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>Passkey wallet</p>

          {/* Register */}
          <div className="flex flex-col gap-2">
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Username (e.g. alice)"
              className="px-3 py-2.5 rounded-xl text-sm outline-none"
              style={inner}
            />
            <button
              onClick={() => { void handleRegister() }}
              disabled={busy || !username.trim()}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
            >
              {phase === 'registering' ? <><Loader2 className="size-4 animate-spin" />Registering…</> : <><Fingerprint className="size-4" />Create passkey wallet</>}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
            <span className="text-xs" style={{ color: 'var(--subtle)' }}>or</span>
            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
          </div>

          <button
            onClick={() => { void handleLogin() }}
            disabled={busy}
            className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-40"
            style={{ background: 'rgba(255,255,255,0.07)', color: 'var(--ink)' }}
          >
            {phase === 'logging-in' ? <><Loader2 className="size-4 animate-spin" />Logging in…</> : <><Wallet className="size-4" />Login with existing passkey</>}
          </button>

          {error && <p className="text-xs rounded-xl px-3 py-2" style={{ background: 'rgba(186,43,76,0.07)', color: 'var(--danger)' }}>{error}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-5" style={card}>
          <div className="h-0.5 -mx-5 -mt-5 mb-3 rounded-t-3xl"
               style={{ background: 'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899)' }} />

          {/* Wallet address */}
          <div className="flex items-center justify-between px-3 py-2.5 rounded-xl" style={inner}>
            <div>
              <div className="text-xs mb-0.5" style={{ color: 'var(--subtle)' }}>Smart Account (Arc Testnet)</div>
              <div className="mono text-sm font-semibold" style={{ color: 'var(--ink)' }}>{shortAddr}</div>
            </div>
            <div className="flex gap-2">
              <button onClick={copyAddress} className="p-1.5 rounded-lg hover:opacity-70" style={{ background: 'rgba(255,255,255,0.07)' }}>
                {copied ? <CheckIcon className="size-3.5" style={{ color: 'var(--success)' }} /> : <Copy className="size-3.5" style={{ color: 'var(--muted)' }} />}
              </button>
              <button onClick={handleLogout} className="px-2.5 py-1 rounded-lg text-xs" style={{ background: 'rgba(255,255,255,0.07)', color: 'var(--muted)' }}>Log out</button>
            </div>
          </div>

          {/* Send USDC */}
          <div className="flex flex-col gap-2 mt-1">
            <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>Send USDC (gasless)</p>
            <input
              value={recipient}
              onChange={e => setRecipient(e.target.value)}
              placeholder="Recipient address (0x…)"
              className="px-3 py-2.5 rounded-xl text-xs mono outline-none"
              style={inner}
            />
            <input
              inputMode="decimal"
              value={sendAmount}
              onChange={e => { const v = e.target.value.replace(/[^0-9.]/g, ''); if (v === '' || /^\d*\.?\d*$/.test(v)) setSendAmount(v) }}
              placeholder="Amount USDC"
              className="px-3 py-2.5 rounded-xl text-sm outline-none"
              style={inner}
            />
            <button
              onClick={() => { void handleSendUsdc() }}
              disabled={!recipient || !sendAmount || phase === 'sending'}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}
            >
              {phase === 'sending' ? <><Loader2 className="size-4 animate-spin" />Sending…</> : <><Send className="size-4" />Send USDC (gas-free)</>}
            </button>
          </div>

          {lastTxHash && (
            <div className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs" style={{ background: 'rgba(26,128,71,0.08)', color: 'var(--success)' }}>
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span className="mono truncate">{lastTxHash.slice(0, 12)}…{lastTxHash.slice(-8)}</span>
              <a href={`https://explorer.testnet.arc.io/tx/${lastTxHash}`} target="_blank" rel="noreferrer" className="ml-auto hover:opacity-70">View ↗</a>
            </div>
          )}
          {error && <p className="text-xs rounded-xl px-3 py-2" style={{ background: 'rgba(186,43,76,0.07)', color: 'var(--danger)' }}>{error}</p>}
        </div>
      )}
    </div>
  )
}
