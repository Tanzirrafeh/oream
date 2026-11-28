/**
 * Shared constants for the xReserve factory and its 25 supported currencies.
 */
import { keccak256, toBytes } from 'viem'
import { arcTestnet } from 'viem/chains'

export const CHAIN_ID = arcTestnet.id
export const FACTORY_ADDRESS = '0x69c025a6d12262620a132d6fb482c72d521a5385' as const
export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000' as const

export interface CurrencyInfo {
  code: string
  name: string
  flag: string
  ticker: string
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'BDT', name: 'Bangladeshi Taka',   flag: '🇧🇩', ticker: 'bdtX' },
  { code: 'EUR', name: 'Euro',               flag: '🇪🇺', ticker: 'eurX' },
  { code: 'GBP', name: 'British Pound',      flag: '🇬🇧', ticker: 'gbpX' },
  { code: 'INR', name: 'Indian Rupee',       flag: '🇮🇳', ticker: 'inrX' },
  { code: 'JPY', name: 'Japanese Yen',       flag: '🇯🇵', ticker: 'jpyX' },
  { code: 'ARS', name: 'Argentine Peso',     flag: '🇦🇷', ticker: 'arsX' },
  { code: 'SAR', name: 'Saudi Riyal',        flag: '🇸🇦', ticker: 'sarX' },
  { code: 'ZWL', name: 'Zimbabwean Dollar',  flag: '🇿🇼', ticker: 'zwlX' },
  { code: 'NGN', name: 'Nigerian Naira',     flag: '🇳🇬', ticker: 'ngnX' },
  { code: 'PKR', name: 'Pakistani Rupee',    flag: '🇵🇰', ticker: 'pkrX' },
  { code: 'CAD', name: 'Canadian Dollar',    flag: '🇨🇦', ticker: 'cadX' },
  { code: 'AUD', name: 'Australian Dollar',  flag: '🇦🇺', ticker: 'audX' },
  { code: 'CHF', name: 'Swiss Franc',        flag: '🇨🇭', ticker: 'chfX' },
  { code: 'BRL', name: 'Brazilian Real',     flag: '🇧🇷', ticker: 'brlX' },
  { code: 'CNY', name: 'Chinese Yuan',       flag: '🇨🇳', ticker: 'cnyX' },
  { code: 'MXN', name: 'Mexican Peso',       flag: '🇲🇽', ticker: 'mxnX' },
  { code: 'AED', name: 'UAE Dirham',         flag: '🇦🇪', ticker: 'aedX' },
  { code: 'ZAR', name: 'South African Rand', flag: '🇿🇦', ticker: 'zarX' },
  { code: 'KRW', name: 'South Korean Won',   flag: '🇰🇷', ticker: 'krwX' },
  { code: 'TRY', name: 'Turkish Lira',       flag: '🇹🇷', ticker: 'tryX' },
  { code: 'SGD', name: 'Singapore Dollar',   flag: '🇸🇬', ticker: 'sgdX' },
  { code: 'IDR', name: 'Indonesian Rupiah',  flag: '🇮🇩', ticker: 'idrX' },
  { code: 'PHP', name: 'Philippine Peso',    flag: '🇵🇭', ticker: 'phpX' },
  { code: 'SEK', name: 'Swedish Krona',      flag: '🇸🇪', ticker: 'sekX' },
  { code: 'THB', name: 'Thai Baht',          flag: '🇹🇭', ticker: 'thbX' },
]

// The factory events declare `string indexed code`, so logs carry only the keccak256
// hash of the code. This lookup turns a topic hash back into the currency code.
const HASH_TO_CODE: Record<string, string> = Object.fromEntries(
  CURRENCIES.map(c => [keccak256(toBytes(c.code)).toLowerCase(), c.code]),
)

/** Resolve an indexed-string topic (hash) or a plain string to a currency code. */
export function resolveCode(value: string): string {
  return HASH_TO_CODE[value.toLowerCase()] ?? value
}

export function currencyByCode(code: string): CurrencyInfo | undefined {
  return CURRENCIES.find(c => c.code === code)
}
