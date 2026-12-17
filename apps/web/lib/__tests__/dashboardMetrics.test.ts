import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { toDashboardMetrics, type DashboardStatsRow } from '../dashboardMetrics'

const NULL_ROW: DashboardStatsRow = {
  active_sessions: null,
  open_vouchers: null,
  total_settled: null,
  last_settlement_tx_hash: null,
  last_settlement_at: null,
}

describe('toDashboardMetrics', () => {
  it('maps a normal public_dashboard_stats row', () => {
    const metrics = toDashboardMetrics({
      active_sessions: 55,
      open_vouchers: 55,
      total_settled: '2.5000001',
      last_settlement_tx_hash: 'hash_A',
      last_settlement_at: '2026-09-25T12:00:00.000Z',
    })

    expect(metrics.activeSessions).toBe(55)
    expect(metrics.totalVouchers).toBe(55)
    expect(metrics.totalSettled).toBe('2.5000001')
    expect(metrics.lastSettlement).toEqual({
      settlement_tx_hash: 'hash_A',
      updated_at: '2026-09-25T12:00:00.000Z',
    })
  })

  it('maps a missing row to zeros and no last settlement', () => {
    const metrics = toDashboardMetrics(undefined)

    expect(metrics.activeSessions).toBe(0)
    expect(metrics.totalVouchers).toBe(0)
    expect(metrics.totalSettled).toBe('0')
    expect(metrics.lastSettlement).toBeUndefined()
  })

  it('maps null fields to zeros and no last settlement', () => {
    const metrics = toDashboardMetrics(NULL_ROW)

    expect(metrics.activeSessions).toBe(0)
    expect(metrics.totalVouchers).toBe(0)
    expect(metrics.totalSettled).toBe('0')
    expect(metrics.lastSettlement).toBeUndefined()
  })

  it('keeps 7-decimal total_settled exact through usdcToStroops', () => {
    expect(toDashboardMetrics({ ...NULL_ROW, total_settled: '2.5000001' }).totalSettled).toBe(
      '2.5000001',
    )
    expect(toDashboardMetrics({ ...NULL_ROW, total_settled: '0.0000001' }).totalSettled).toBe(
      '0.0000001',
    )
    expect(toDashboardMetrics({ ...NULL_ROW, total_settled: '0' }).totalSettled).toBe('0')
  })

  it('keeps aggregate totals beyond the safe-integer stroops ceiling exact', () => {
    // 9_007_199_254_740_991 stroops is Number.MAX_SAFE_INTEGER; this total is far beyond it.
    const huge = '900719925474099.1234567'
    const metrics = toDashboardMetrics({ ...NULL_ROW, total_settled: huge })

    expect(metrics.totalSettled).toBe('900719925474099.1234567')
    expect(typeof metrics.totalSettled).toBe('string')
    expect(metrics.totalSettled).not.toBe(String(Number(huge)))
  })

  it('omits the last settlement when only one of hash/timestamp is present', () => {
    expect(
      toDashboardMetrics({ ...NULL_ROW, last_settlement_tx_hash: 'hash_A' }).lastSettlement,
    ).toBeUndefined()
    expect(
      toDashboardMetrics({
        ...NULL_ROW,
        last_settlement_at: '2026-09-25T12:00:00.000Z',
      }).lastSettlement,
    ).toBeUndefined()
  })
})

const mockFrom = vi.fn()

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ from: mockFrom }),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/lib/explorer', () => ({
  getExplorerTxUrl: (hash: string, network: 'public' | 'testnet' = 'public') =>
    `https://stellar.expert/explorer/${network}/tx/${hash}`,
}))

import DashboardMetrics from '@/components/dashboard/DashboardMetrics'

function mockStatsResponse(result: { data: DashboardStatsRow | null; error: unknown }) {
  mockFrom.mockReturnValue({
    select: () => ({
      limit: () => ({
        maybeSingle: () => Promise.resolve(result),
      }),
    }),
  })
}

const SUCCESS_ROW: DashboardStatsRow = {
  active_sessions: 12,
  open_vouchers: 34,
  total_settled: '1.2345678',
  last_settlement_tx_hash: 'a'.repeat(64),
  last_settlement_at: '2026-09-25T12:00:00.000Z',
}

describe('DashboardMetrics', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    mockFrom.mockReset()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('marks metrics stale on a failed refresh and clears stale on recovery', async () => {
    mockStatsResponse({ data: SUCCESS_ROW, error: null })

    render(<DashboardMetrics />)

    await waitFor(() => {
      expect(screen.getByText('12')).toBeTruthy()
    })
    expect(screen.queryByText(/stale/i)).toBeNull()

    // Next poll fails
    mockStatsResponse({ data: null, error: { message: 'boom' } })
    await vi.advanceTimersByTimeAsync(60_000)

    await waitFor(() => {
      expect(screen.getByText(/stale/i)).toBeTruthy()
    })

    // Retry succeeds
    mockStatsResponse({ data: SUCCESS_ROW, error: null })
    await vi.advanceTimersByTimeAsync(60_000)

    await waitFor(() => {
      expect(screen.queryByText(/stale/i)).toBeNull()
    })
  })

  it('links the most recent settlement metric to its transaction on the correct network', async () => {
    const hash = 'b'.repeat(64)
    mockStatsResponse({
      data: { ...SUCCESS_ROW, last_settlement_tx_hash: hash },
      error: null,
    })

    render(<DashboardMetrics />)

    await waitFor(() => {
      const link = screen.getByRole('link', { name: new RegExp(hash.slice(0, 8)) })
      expect(link.getAttribute('href')).toBe(
        `https://stellar.expert/explorer/public/tx/${hash}`,
      )
    })
  })
})
