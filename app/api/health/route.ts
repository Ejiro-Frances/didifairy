import * as Sentry from '@sentry/nextjs'
import { isSupabaseServiceConfigured } from '@/lib/supabase/env'
import { createServiceClient } from '@/lib/supabase/service'

// Must run on every request, never from a cache: this route doubles as the
// daily keep-alive (see vercel.json) and has to really reach the database.
export const dynamic = 'force-dynamic'

// Health check + Supabase keep-alive. Supabase pauses Free-plan projects after
// about a week without database activity. Vercel Cron calls this once a day and
// the one-row read below counts as activity, so the project stays awake.
export async function GET() {
  if (!isSupabaseServiceConfigured) {
    return Response.json({ ok: true, service: 'didifairy', db: 'not_configured' })
  }

  const supabase = createServiceClient()
  const { error } = await supabase.from('products').select('id').limit(1)

  if (error) {
    // A failing keep-alive must not go unnoticed, or the project pauses again.
    console.error('[health] database read failed:', error.message)
    Sentry.captureException(new Error(`Health check database read failed: ${error.message}`))
    return Response.json({ ok: false, service: 'didifairy', db: 'error' }, { status: 503 })
  }

  return Response.json({ ok: true, service: 'didifairy', db: 'ok' })
}
