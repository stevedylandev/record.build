import { getCookie } from 'hono/cookie'
import type { Context } from 'hono'
import type { Env, Session } from '../types'
import { createDPopProof } from './dpop'
import { getAuthServerMetadata } from './oauth'

const SESSION_TTL = 60 * 60 * 24 * 14 // 14 days

/**
 * Get the current session from the request
 * Returns null if not authenticated
 */
export async function getSession(c: Context<{ Bindings: Env }>): Promise<Session | null> {
  const sessionId = getCookie(c, 'session_id')
  if (!sessionId) {
    return null
  }

  const sessionStr = await c.env.RECORD_SESSIONS.get(`session:${sessionId}`)
  if (!sessionStr) {
    return null
  }

  return JSON.parse(sessionStr) as Session
}

/**
 * Require authentication - returns session or throws
 */
export async function requireSession(c: Context<{ Bindings: Env }>): Promise<Session> {
  const session = await getSession(c)
  if (!session) {
    throw new Error('Unauthorized')
  }
  return session
}

/**
 * Update session in KV (e.g., after token refresh or nonce update)
 */
export async function updateSession(
  c: Context<{ Bindings: Env }>,
  session: Session
): Promise<void> {
  const sessionId = getCookie(c, 'session_id')
  if (!sessionId) {
    throw new Error('No session ID')
  }

  await c.env.RECORD_SESSIONS.put(`session:${sessionId}`, JSON.stringify(session), {
    expirationTtl: SESSION_TTL,
  })
}

interface PdsRequestOptions {
  method: 'GET' | 'POST'
  path: string
  body?: unknown
  contentType?: string
  rawBody?: ArrayBuffer | Uint8Array
}

interface PdsResponse<T> {
  data: T
  session: Session // Updated session with new nonce
}

/**
 * Make an authenticated request to the user's PDS
 * Handles DPoP proofs and nonce challenges automatically
 */
export async function pdsRequest<T>(
  c: Context<{ Bindings: Env }>,
  session: Session,
  options: PdsRequestOptions
): Promise<PdsResponse<T>> {
  const url = `${session.pdsUrl}${options.path}`
  let dpopNonce = session.dpopNonce
  let updatedSession = { ...session }

  for (let attempt = 0; attempt < 2; attempt++) {
    const dpopProof = await createDPopProof(
      session.dpopPrivateKey,
      session.dpopPublicKey,
      options.method,
      url,
      dpopNonce,
      session.accessToken
    )

    const headers: Record<string, string> = {
      Authorization: `DPoP ${session.accessToken}`,
      DPoP: dpopProof,
    }

    let body: BodyInit | undefined
    if (options.rawBody) {
      headers['Content-Type'] = options.contentType || 'application/octet-stream'
      body = options.rawBody
    } else if (options.body) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(options.body)
    }

    const response = await fetch(url, {
      method: options.method,
      headers,
      body,
    })

    // Update nonce from response
    const newNonce = response.headers.get('dpop-nonce')
    if (newNonce) {
      dpopNonce = newNonce
      updatedSession = { ...updatedSession, dpopNonce: newNonce }
    }

    // Handle nonce challenge
    if (response.status === 401) {
      const wwwAuth = response.headers.get('www-authenticate')
      if (wwwAuth?.includes('use_dpop_nonce') && newNonce) {
        continue // Retry with new nonce
      }
    }

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`PDS request failed: ${response.status} ${errorText}`)
    }

    const data = (await response.json()) as T

    // Save updated session with new nonce
    await updateSession(c, updatedSession)

    return { data, session: updatedSession }
  }

  throw new Error('PDS request failed after retries')
}

/**
 * Refresh access token if needed (within 5 min of expiry)
 */
export async function ensureFreshToken(
  c: Context<{ Bindings: Env }>,
  session: Session
): Promise<Session> {
  // Check if token needs refresh (5 min buffer)
  if (session.expiresAt > Date.now() + 5 * 60 * 1000) {
    return session
  }

  // Refresh the token
  const authMeta = await getAuthServerMetadata(session.pdsUrl)
  let dpopNonce = session.dpopNonce

  for (let attempt = 0; attempt < 2; attempt++) {
    const dpopProof = await createDPopProof(
      session.dpopPrivateKey,
      session.dpopPublicKey,
      'POST',
      authMeta.token_endpoint,
      dpopNonce
    )

    const response = await fetch(authMeta.token_endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        DPoP: dpopProof,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
        client_id: `${c.env.API_URL}/auth/client-metadata.json`,
      }).toString(),
    })

    const newNonce = response.headers.get('dpop-nonce')
    if (newNonce) {
      dpopNonce = newNonce
    }

    if (response.status === 400) {
      const errorBody = (await response.json()) as { error?: string }
      if (errorBody.error === 'use_dpop_nonce' && newNonce) {
        continue
      }
      throw new Error(`Token refresh failed: ${JSON.stringify(errorBody)}`)
    }

    if (!response.ok) {
      throw new Error(`Token refresh failed: ${response.status}`)
    }

    const tokens = (await response.json()) as {
      access_token: string
      refresh_token: string
      expires_in: number
    }

    const refreshedSession: Session = {
      ...session,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      dpopNonce: dpopNonce || session.dpopNonce,
      expiresAt: Date.now() + tokens.expires_in * 1000,
    }

    await updateSession(c, refreshedSession)
    return refreshedSession
  }

  throw new Error('Token refresh failed after retries')
}
