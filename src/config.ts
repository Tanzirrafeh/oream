/**
 * wagmi configuration
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig } from 'wagmi'
import { mainnet, sepolia, baseSepolia, arbitrumSepolia } from 'wagmi/chains'
import { arcTestnet } from 'viem/chains'
import { injected } from 'wagmi/connectors'
import { registerChain } from './tracing'

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(arcTestnet.id, arcTestnet.rpcUrls.default.http[0])

export const config = createConfig({
  chains: [arcTestnet, mainnet, sepolia, baseSepolia, arbitrumSepolia],
  connectors: [injected()],
  transports: {
    [arcTestnet.id]:     http(),
    [mainnet.id]:        http(), // ENS resolution uses mainnet
    [sepolia.id]:        http(),
    [baseSepolia.id]:    http(),
    [arbitrumSepolia.id]: http(),
  },
})

// Modular Wallets (Passkey) — client-side env vars
export const MODULAR_CLIENT_KEY = import.meta.env.VITE_CLIENT_KEY as string | undefined
export const MODULAR_CLIENT_URL = (import.meta.env.VITE_CLIENT_URL as string | undefined)
  ?? 'https://modular-sdk.circle.com/v1/rpc/w3s/buidl'
