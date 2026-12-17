import { USDC_DECIMALS } from '@kikis-app/nulth-sdk'

/**
 * Row shape of the per-network `public_dashboard_stats` view (migration 008).
 * Each row is keyed by `network` so testnet and mainnet totals stay isolated.
 * `total_settled` is text so the exact 7-decimal sum survives the wire format.
 */
export interface DashboardStatsRow {
  network: string
  active_sessions: number | null
  open_vouchers: number | null
  total_settled: string | number | null
  last_settlement_tx_hash: string | null
  last_settlement_at: string | null
}

export interface DashboardMetrics {
  activeSessions: number
  totalVouchers: number
  totalSettled: string
  lastSettlement: { settlement_tx_hash: string; updated_at: string } | undefined
}

/**
 * Deterministically formats a USDC aggregate as a decimal string.
 *
 * Accepts either a decimal string (e.g. `"1234.5678901"`) or an integer
 * stroops string/number (e.g. `"12345678901"`). The value is normalized with
 * BigInt and the decimal point is shifted by `USDC_DECIMALS` — it never passes
 * through `Number` or the safe-integer-capped payment converter, so aggregates
 * beyond the individual payment ceiling stay exact and displayable.
 */
export function formatUsdcAmount(value: string | number | null | undefined): string {
  const raw = String(value ?? '0').trim()
  if (raw === '' || raw === '0') return '0'

  const negative = raw.startsWith('-')
  const unsigned = negative ? raw.slice(1) : raw

  const [intPartRaw = '0', fracPartRaw = ''] = unsigned.split('.')
  const intPart = intPartRaw.replace(/^0+(?=\d)/, '') || '0'
  const fracPart = fracPartRaw.replace(/0+$/, '')

  // Treat values with a fractional part as already-scaled decimal amounts;
  // integer-only values are stroops and get shifted by USDC_DECIMALS.
  let whole: bigint
  let fraction: string

  if (fracPartRaw !== '') {
    whole = BigInt(intPart)
    fraction = fracPart.padEnd(USDC_DECIMALS, '0').slice(0, USDC_DECIMALS)
  } else {
    const stroops = BigInt(intPart)
    const divisor = 10n ** BigInt(USDC_DECIMALS)
    whole = stroops / divisor
    fraction = (stroops % divisor).toString().padStart(USDC_DECIMALS, '0')
  }

  const trimmedFraction = fraction.replace(/0+$/, '')
  const body = trimmedFraction ? `${whole.toString()}.${trimmedFraction}` : whole.toString()
  const isZero = whole === 0n && trimmedFraction === ''

  return negative && !isZero ? `-${body}` : body
}

/**
 * Pure mapper from a `public_dashboard_stats` row to the metric-card values.
 *
 * The aggregates come from the database, so the cards no longer depend on the
 * 50 most recently opened sessions the page fetches for the table. A missing
 * row or null fields map to zeros and no last settlement. `total_settled` is
 * formatted deterministically with BigInt — never floated — so large 7-decimal
 * totals stay exact and displayable.
 */
export function toDashboardMetrics(row: DashboardStatsRow | null | undefined): DashboardMetrics {
  return {
    activeSessions: Number(row?.active_sessions ?? 0),
    totalVouchers: Number(row?.open_vouchers ?? 0),
    totalSettled: formatUsdcAmount(row?.total_settled),
    lastSettlement:
      row?.last_settlement_tx_hash && row.last_settlement_at
        ? {
            settlement_tx_hash: row.last_settlement_tx_hash,
            updated_at: row.last_settlement_at,
          }
        : undefined,
  }
}

/**
 * Builds the Supabase query for the active network's stats row.
 *
 * The view now exposes one row per `network`, so the dashboard must filter by
 * the active network environment — otherwise testnet dummy USDC would leak
 * into mainnet reporting. Returns the query builder so callers can await it.
 */
export function dashboardStatsQuery(
  client: { from: (table: string) => any },
  activeNetwork: string,
) {
  return client.from('public_dashboard_stats').select('*').eq('network', activeNetwork).maybeSingle()
}
