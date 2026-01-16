/**
 * OAuth helper functions for ATProto authentication
 */

/**
 * Generate PKCE code verifier and challenge
 */
export async function generatePKCE(): Promise<{
  codeVerifier: string
  codeChallenge: string
}> {
  // Generate 32 random bytes for code verifier
  const randomBytes = new Uint8Array(32)
  crypto.getRandomValues(randomBytes)
  const codeVerifier = base64UrlEncode(randomBytes)

  // Generate code challenge (SHA-256 hash of verifier)
  const encoder = new TextEncoder()
  const data = encoder.encode(codeVerifier)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const codeChallenge = base64UrlEncode(new Uint8Array(hashBuffer))

  return { codeVerifier, codeChallenge }
}

/**
 * Resolve a handle to a DID
 */
export async function resolveHandle(handle: string): Promise<string> {
  // If already a DID, return as-is
  if (handle.startsWith('did:')) {
    return handle
  }

  // Remove @ prefix if present
  const cleanHandle = handle.replace(/^@/, '')

  const response = await fetch(
    `https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(cleanHandle)}`
  )

  if (!response.ok) {
    throw new Error(`Failed to resolve handle: ${cleanHandle}`)
  }

  const data = (await response.json()) as { did: string }
  return data.did
}

/**
 * Get the PDS URL from a DID document
 */
export async function getPdsUrl(did: string): Promise<string> {
  const didDoc = await fetchDidDocument(did)

  // Find the atproto_pds service
  const service = didDoc.service?.find(
    (s: { id: string; type: string }) =>
      s.id === '#atproto_pds' || s.type === 'AtprotoPersonalDataServer'
  )

  if (!service?.serviceEndpoint) {
    throw new Error('No PDS service found in DID document')
  }

  return service.serviceEndpoint as string
}

interface DidDocument {
  id: string
  service?: Array<{
    id: string
    type: string
    serviceEndpoint: string | Record<string, unknown>
  }>
  alsoKnownAs?: string[]
}

/**
 * Fetch a DID document
 */
async function fetchDidDocument(did: string): Promise<DidDocument> {
  if (did.startsWith('did:plc:')) {
    const response = await fetch(`https://plc.directory/${did}`)
    if (!response.ok) {
      throw new Error(`Failed to fetch DID document for ${did}`)
    }
    return response.json() as Promise<DidDocument>
  }

  if (did.startsWith('did:web:')) {
    // did:web:example.com -> https://example.com/.well-known/did.json
    const domain = did.slice(8).replace(/%3A/g, ':')
    const response = await fetch(`https://${domain}/.well-known/did.json`)
    if (!response.ok) {
      throw new Error(`Failed to fetch DID document for ${did}`)
    }
    return response.json() as Promise<DidDocument>
  }

  throw new Error(`Unsupported DID method: ${did}`)
}

interface AuthServerMetadata {
  issuer: string
  authorization_endpoint: string
  token_endpoint: string
  pushed_authorization_request_endpoint?: string
  dpop_signing_alg_values_supported?: string[]
}

/**
 * Fetch the authorization server metadata from a PDS
 */
export async function getAuthServerMetadata(
  pdsUrl: string
): Promise<AuthServerMetadata> {
  // First get the resource server metadata to find the auth server
  const resourceResponse = await fetch(
    `${pdsUrl}/.well-known/oauth-protected-resource`
  )
  if (!resourceResponse.ok) {
    throw new Error('Failed to fetch oauth-protected-resource')
  }

  const resourceMeta = (await resourceResponse.json()) as {
    authorization_servers: string[]
  }
  const authServerUrl = resourceMeta.authorization_servers[0]

  if (!authServerUrl) {
    throw new Error('No authorization server found')
  }

  // Fetch the auth server metadata
  const authResponse = await fetch(
    `${authServerUrl}/.well-known/oauth-authorization-server`
  )
  if (!authResponse.ok) {
    throw new Error('Failed to fetch oauth-authorization-server metadata')
  }

  return authResponse.json() as Promise<AuthServerMetadata>
}

/**
 * Get the handle from a DID document (from alsoKnownAs)
 */
export async function getHandleFromDid(did: string): Promise<string | null> {
  try {
    const didDoc = await fetchDidDocument(did)
    const handleUri = didDoc.alsoKnownAs?.find((aka) => aka.startsWith('at://'))
    if (handleUri) {
      return handleUri.slice(5) // Remove 'at://' prefix
    }
    return null
  } catch {
    return null
  }
}

/**
 * Base64url encode without padding
 */
function base64UrlEncode(data: Uint8Array): string {
  const base64 = btoa(String.fromCharCode(...data))
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
