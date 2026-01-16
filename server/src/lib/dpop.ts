/**
 * DPoP (Demonstration of Proof-of-Possession) utilities for ATProto OAuth
 * Uses Web Crypto API for ES256 key generation and JWT signing
 */

export interface DPopKeyPair {
  privateKey: JsonWebKey
  publicKey: JsonWebKey
}

/**
 * Generate an ES256 key pair for DPoP proofs
 */
export async function generateDPopKeyPair(): Promise<DPopKeyPair> {
  const keyPair = (await crypto.subtle.generateKey(
    {
      name: 'ECDSA',
      namedCurve: 'P-256',
    },
    true, // extractable
    ['sign', 'verify']
  )) as CryptoKeyPair

  const privateKey = (await crypto.subtle.exportKey(
    'jwk',
    keyPair.privateKey
  )) as JsonWebKey
  const publicKey = (await crypto.subtle.exportKey(
    'jwk',
    keyPair.publicKey
  )) as JsonWebKey

  return { privateKey, publicKey }
}

/**
 * Create a DPoP proof JWT
 */
export async function createDPopProof(
  privateKey: JsonWebKey,
  publicKey: JsonWebKey,
  httpMethod: string,
  httpUri: string,
  nonce?: string,
  accessToken?: string
): Promise<string> {
  const header = {
    alg: 'ES256',
    typ: 'dpop+jwt',
    jwk: {
      kty: publicKey.kty,
      crv: publicKey.crv,
      x: publicKey.x,
      y: publicKey.y,
    },
  }

  const payload: Record<string, unknown> = {
    jti: crypto.randomUUID(),
    htm: httpMethod,
    htu: httpUri,
    iat: Math.floor(Date.now() / 1000),
  }

  if (nonce) {
    payload.nonce = nonce
  }

  // If access token provided, include its hash (ath claim)
  if (accessToken) {
    payload.ath = await hashAccessToken(accessToken)
  }

  return signJwt(header, payload, privateKey)
}

/**
 * Hash access token for ath claim (SHA-256, base64url encoded)
 */
async function hashAccessToken(token: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(token)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return base64UrlEncode(new Uint8Array(hashBuffer))
}

/**
 * Sign a JWT using ES256
 */
async function signJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKeyJwk: JsonWebKey
): Promise<string> {
  const encodedHeader = base64UrlEncode(
    new TextEncoder().encode(JSON.stringify(header))
  )
  const encodedPayload = base64UrlEncode(
    new TextEncoder().encode(JSON.stringify(payload))
  )

  const signingInput = `${encodedHeader}.${encodedPayload}`

  const privateKey = await crypto.subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  )

  const signatureBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    new TextEncoder().encode(signingInput)
  )

  // Convert from DER format to raw r||s format for JWT
  const signature = derToRaw(new Uint8Array(signatureBuffer))
  const encodedSignature = base64UrlEncode(signature)

  return `${signingInput}.${encodedSignature}`
}

/**
 * Convert DER-encoded ECDSA signature to raw r||s format
 * Web Crypto returns DER format, but JWT needs raw format
 */
function derToRaw(der: Uint8Array): Uint8Array {
  // Check if already in raw format (64 bytes for P-256)
  if (der.length === 64) {
    return der
  }

  // DER format: 0x30 [total-length] 0x02 [r-length] [r] 0x02 [s-length] [s]
  let offset = 2 // Skip 0x30 and total length

  // Parse r
  if (der[offset] !== 0x02) throw new Error('Invalid DER signature')
  offset++
  const rLength = der[offset]
  if (rLength === undefined) throw new Error('Invalid DER signature: missing r length')
  offset++
  const rBytes = Array.from(der.slice(offset, offset + rLength))
  offset += rLength

  // Parse s
  if (der[offset] !== 0x02) throw new Error('Invalid DER signature')
  offset++
  const sLength = der[offset]
  if (sLength === undefined) throw new Error('Invalid DER signature: missing s length')
  offset++
  const sBytes = Array.from(der.slice(offset, offset + sLength))

  // Remove leading zeros and pad to 32 bytes
  const r = padTo32Bytes(trimLeadingZeros(rBytes))
  const s = padTo32Bytes(trimLeadingZeros(sBytes))

  const raw = new Uint8Array(64)
  raw.set(r, 0)
  raw.set(s, 32)
  return raw
}

function trimLeadingZeros(arr: number[]): number[] {
  let i = 0
  while (i < arr.length - 1 && arr[i] === 0) i++
  return arr.slice(i)
}

function padTo32Bytes(arr: number[]): Uint8Array {
  if (arr.length === 32) return new Uint8Array(arr)
  if (arr.length > 32) return new Uint8Array(arr.slice(arr.length - 32))
  const padded = new Uint8Array(32)
  padded.set(arr, 32 - arr.length)
  return padded
}

/**
 * Base64url encode without padding
 */
function base64UrlEncode(data: Uint8Array): string {
  const base64 = btoa(String.fromCharCode(...data))
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
