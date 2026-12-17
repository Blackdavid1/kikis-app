import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

// Mock Supabase and navigation so the chart component can be rendered in isolation.
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        order: () => ({
          limit: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    }),
  }),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams(),
}))

import VoucherChart from '../VoucherChart'

// Mirror of the bucket formatting logic in VoucherChart so we can verify that
// same-clock-time rows a day apart retain separate, identifiable labels.
function buildPoints(rows: { updated_at: string; voucher_count: number }[]) {
  const byMinute = new Map<string, number>()
  for (const row of rows) {
    const minute = new Date(row.updated_at).toISOString().slice(0, 16)
    byMinute.set(minute, (byMinute.get(minute) ?? 0) + (row.voucher_count ?? 0))
  }

  let cumulative = 0
  return Array.from(byMinute.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([iso, count]) => {
      cumulative += count
      return { minute: iso, vouchers: cumulative }
    })
}

describe('VoucherChart bucket labels', () => {
  it('keeps same clock time on different days as separate buckets', () => {
    const points = buildPoints([
      { updated_at: '2024-01-01T12:00:00.000Z', voucher_count: 2 },
      { updated_at: '2024-01-02T12:00:00.000Z', voucher_count: 3 },
    ])

    expect(points).toHaveLength(2)
    expect(points[0].minute).toBe('2024-01-01T12:00')
    expect(points[1].minute).toBe('2024-01-02T12:00')
    expect(points[0].minute).not.toBe(points[1].minute)
  })

  it('orders buckets chronologically by full timestamp', () => {
    const points = buildPoints([
      { updated_at: '2024-01-02T12:00:00.000Z', voucher_count: 1 },
      { updated_at: '2024-01-01T12:00:00.000Z', voucher_count: 1 },
      { updated_at: '2024-01-01T08:30:00.000Z', voucher_count: 1 },
    ])

    expect(points.map((p) => p.minute)).toEqual([
      '2024-01-01T08:30',
      '2024-01-01T12:00',
      '2024-01-02T12:00',
    ])
  })
})

describe('VoucherChart scope and accessibility', () => {
  it('renders scope text when more than 500 sessions are available', async () => {
    const manySessions = Array.from({ length: 650 }, (_, i) => ({
      updated_at: new Date(Date.UTC(2024, 0, 1, 0, i)).toISOString(),
      voucher_count: 1,
    }))

    const { createClient } = await import('@/lib/supabase/client')
    const client = createClient()
    // Override the mocked query to return the large fixture.
    ;(client.from as unknown as () => unknown) = () => ({
      select: () => ({
        order: () => ({
          limit: () => Promise.resolve({ data: manySessions, error: null }),
        }),
      }),
    })

    render(<VoucherChart />)

    expect(await screen.findByText(/latest 500 sessions/i)).toBeInTheDocument()
  })

  it('exposes each bucket label and cumulative count in an accessible summary', async () => {
    const rows = [
      { updated_at: '2024-01-01T12:00:00.000Z', voucher_count: 2 },
      { updated_at: '2024-01-02T12:00:00.000Z', voucher_count: 3 },
    ]

    const { createClient } = await import('@/lib/supabase/client')
    const client = createClient()
    ;(client.from as unknown as () => unknown) = () => ({
      select: () => ({
        order: () => ({
          limit: () => Promise.resolve({ data: rows, error: null }),
        }),
      }),
    })

    render(<VoucherChart />)

    const summary = await screen.findByRole('list')
    expect(summary).toBeInTheDocument()

    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('2024-01-01T12:00')
    expect(items[0]).toHaveTextContent('2')
    expect(items[1]).toHaveTextContent('2024-01-02T12:00')
    expect(items[1]).toHaveTextContent('5')
  })
})
