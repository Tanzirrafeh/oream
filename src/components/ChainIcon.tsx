import React from 'react'
import { sepolia, baseSepolia, arbitrumSepolia } from 'viem/chains'

export interface ChainIconProps {
  chainId: number
  className?: string
  size?: number
}

export default function ChainIcon({ chainId, className = 'size-4', size = 16 }: ChainIconProps) {
  if (chainId === baseSepolia.id) {
    // Base logo (blue circle with white coin inset)
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className={`shrink-0 ${className}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="12" cy="12" r="12" fill="#0052FF" />
        <path
          d="M12 4.5C7.86 4.5 4.5 7.86 4.5 12C4.5 16.14 7.86 19.5 12 19.5C15.82 19.5 18.97 16.64 19.44 12.96H12.9V11.04H19.44C18.97 7.36 15.82 4.5 12 4.5Z"
          fill="white"
        />
      </svg>
    )
  }

  if (chainId === arbitrumSepolia.id) {
    // Arbitrum logo (blue stylized diamond shield)
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className={`shrink-0 ${className}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="24" height="24" rx="12" fill="#28A0F0" />
        <path
          d="M12.01 4L5 15.65H8.76L12.01 10.37L15.26 15.65H19.02L12.01 4Z"
          fill="white"
        />
        <path
          d="M8.76 15.65L7 18.52H17.02L15.26 15.65H8.76Z"
          fill="#12AAFF"
        />
      </svg>
    )
  }

  if (chainId === sepolia.id) {
    // Ethereum logo (slate/purple diamond)
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className={`shrink-0 ${className}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="24" height="24" rx="12" fill="#627EEA" />
        <path
          d="M12 4L11.85 4.51V15.53L12 15.68L17.14 12.65L12 4Z"
          fill="white"
          fillOpacity="0.85"
        />
        <path
          d="M12 4L6.86 12.65L12 15.68V4Z"
          fill="white"
        />
        <path
          d="M12 16.68L11.91 16.79V20.73L12 21L17.15 13.65L12 16.68Z"
          fill="white"
          fillOpacity="0.85"
        />
        <path
          d="M12 21V16.68L6.86 13.65L12 21Z"
          fill="white"
        />
      </svg>
    )
  }

  // Arc Testnet logo / default
  return (
    <div
      className={`rounded-full flex items-center justify-center font-bold text-[10px] tracking-wider text-black bg-[#E8FF1F] ${className}`}
      style={{ width: size, height: size }}
    >
      ARC
    </div>
  )
}
