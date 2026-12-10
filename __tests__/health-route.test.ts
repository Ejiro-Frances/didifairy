// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Controls what the mocked Supabase layer reports in each test.
const state = vi.hoisted(() => ({
  configured: true,
  result: { error: null as { message: string } | null },
  reads: [] as string[],
}))

vi.mock('@/lib/supabase/env', () => ({
  get isSupabaseServiceConfigured() {
    return state.configured
  },
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({
    from: (table: string) => ({
      select: (columns: string) => ({
        limit: async (count: number) => {
          state.reads.push(`${table}.${columns} limit ${count}`)
          return state.result
        },
      }),
    }),
  }),
}))

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))

import * as Sentry from '@sentry/nextjs'
import { GET } from '@/app/api/health/route'

describe('GET /api/health', () => {
  beforeEach(() => {
    state.configured = true
    state.result = { error: null }
    state.reads = []
    vi.mocked(Sentry.captureException).mockClear()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('reads one row from the database so Supabase sees activity', async () => {
    const response = await GET()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, service: 'didifairy', db: 'ok' })
    expect(state.reads).toEqual(['products.id limit 1'])
  })

  it('answers 503 and reports the error when the database read fails', async () => {
    state.result = { error: { message: 'TypeError: fetch failed' } }

    const response = await GET()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ ok: false, service: 'didifairy', db: 'error' })
    expect(Sentry.captureException).toHaveBeenCalledTimes(1)
  })

  it('stays healthy without touching the database when Supabase is not configured', async () => {
    state.configured = false

    const response = await GET()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, service: 'didifairy', db: 'not_configured' })
    expect(state.reads).toEqual([])
  })
})
