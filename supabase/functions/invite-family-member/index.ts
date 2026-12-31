import { createClient } from 'npm:@supabase/supabase-js@2.120.1'

const dbUrl = Deno.env.get('SUPABASE_URL') ?? ''
const publicKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const appUrl = Deno.env.get('FITOGETHER_APP_URL')
const allowedOrigin = appUrl ? new URL(appUrl).origin : null
const auth = { persistSession: false, autoRefreshToken: false }

Deno.serve(async (request: Request) => {
  const headers = {
    'Access-Control-Allow-Origin': allowedOrigin ?? 'null',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
  }
  const respond = (status: number, message: string) => Response.json({ message }, { status, headers })

  if (!appUrl || !dbUrl || !publicKey || !serviceKey) return respond(503, 'Invitations unavailable')
  const origin = request.headers.get('origin')
  if (origin && origin !== allowedOrigin) return respond(403, 'Forbidden')
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return respond(405, 'Method not allowed')
  const bearer = request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
  if (!bearer) return respond(401, 'Sign in first')

  try {
    const caller = createClient(dbUrl, publicKey, { auth, global: { headers: { Authorization: `Bearer ${bearer}` } } })
    const { data: { user } } = await caller.auth.getUser(bearer)
    if (!user) return respond(401, 'Sign in first')
    const { data: allowed } = await caller.rpc('can_invite_fitogether')
    if (allowed !== true) return respond(403, 'Forbidden')

    const payload = await request.json().catch(() => null)
    if (payload?.action === 'suspend' || payload?.action === 'restore') {
      const target = typeof payload.accountId === 'string' ? payload.accountId : ''
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(target)) return respond(400, 'Invalid account')
      const { data: manageable } = await caller.rpc('can_manage_fitogether_account', { target_id: target })
      if (manageable !== true) return respond(403, 'Forbidden')
      const admin = createClient(dbUrl, serviceKey, { auth })
      const { error } = await admin.auth.admin.updateUserById(target, {
        ban_duration: payload.action === 'suspend' ? '876000h' : 'none',
      })
      return error ? respond(502, 'Could not update account') : respond(200, 'Account updated')
    }
    if (payload?.action && payload.action !== 'invite') return respond(400, 'Unknown action')
    const email = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : ''
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond(400, 'Enter a valid email')

    const admin = createClient(dbUrl, serviceKey, { auth })
    const invited = admin.from('fitogether_account_invitations')
    const requestId = crypto.randomUUID()
    // Reserve before sending so a link can be used immediately. Uniqueness prevents concurrent sends.
    const { data: reserved, error: reserveError } = await admin.rpc('reserve_fitogether_invitation', {
      target_email: email, inviter: user.id, delivery_id: requestId,
    })
    if (reserveError) return respond(503, 'Invitations unavailable')
    if (reserved !== true) return respond(409, 'Invitation unavailable')

    const { data: delivery, error: sendError } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: appUrl })
    if (sendError) {
      // Keep the reservation if the provider may already have sent the email.
      if (sendError.status && sendError.status >= 400 && sendError.status < 500) {
        await invited.delete().eq('request_id', requestId).is('claimed_by', null)
      }
      return respond(502, 'Invitation could not be sent')
    }
    if (!delivery.user) return respond(502, 'Invitation unavailable')
    const { error: linkError } = await invited.update({ invited_user_id: delivery.user.id }).eq('request_id', requestId)
    if (linkError) return respond(503, 'Invitation unavailable')
    return respond(200, 'Invitation sent')
  } catch {
    return respond(503, 'Invitations unavailable')
  }
})
