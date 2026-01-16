# record.build Implementation Plan

ATProto record creation app with OAuth authentication and dynamic form generation from lexicon schemas.

## Status

| Phase | Description | Status |
|-------|-------------|--------|
| 1 | Server Infrastructure (CF Workers + KV) | COMPLETE |
| 2 | OAuth Implementation | COMPLETE |
| 3 | Record Creation API | COMPLETE |
| 4 | Lexicon Schemas | COMPLETE |
| 5 | Client Implementation | COMPLETE |
| 6 | UI Polish | COMPLETE |

## Overview

- **OAuth**: ATProto OAuth with DPoP authentication
- **Supported Lexicons**: `app.bsky.feed.post`, `site.standard.document`
- **Server**: Hono on Cloudflare Workers with KV for sessions
- **Client**: Vite + React + TailwindCSS + shadcn/ui

---

## Phase 1: Server Infrastructure (Cloudflare Workers + KV)

### 1.1 Update server for Cloudflare Workers compatibility

- [x] Add `wrangler.toml` configuration
- [x] Add `@cloudflare/workers-types` dependency
- [x] Update `server/package.json` with CF scripts
- [x] Create KV namespace bindings for sessions
- [x] Update Hono types to use CF `Env` interface

**Files to create/modify:**
- `server/wrangler.toml` (new)
- `server/package.json`
- `server/src/index.ts`
- `server/src/types.ts` (new) - CF environment types

### 1.2 Environment bindings

```typescript
interface Env {
  SESSIONS: KVNamespace;      // Session storage
  CLIENT_URL: string;         // Frontend URL
  API_URL: string;            // Backend URL (for OAuth client_id)
}
```

---

## Phase 2: OAuth Implementation

### 2.1 OAuth Client Metadata Endpoint

**Route:** `GET /auth/client-metadata.json`

Returns OAuth client configuration for ATProto authorization servers.

```json
{
  "client_id": "${API_URL}/auth/client-metadata.json",
  "client_name": "record.build",
  "client_uri": "${CLIENT_URL}",
  "redirect_uris": ["${API_URL}/auth/callback"],
  "scope": "atproto transition:generic",
  "grant_types": ["authorization_code", "refresh_token"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "none",
  "application_type": "web",
  "dpop_bound_access_tokens": true
}
```

**Note:** Using `transition:generic` scope allows writing to any collection.

### 2.2 Login Flow

**Route:** `GET /auth/login?handle={handle}`

Steps:
1. Accept handle or DID from query param
2. Resolve handle to DID via `https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle`
3. Fetch DID document from `plc.directory` (did:plc) or `.well-known/did.json` (did:web)
4. Extract PDS URL from `#atproto_pds` service
5. Fetch PDS authorization server metadata
6. Generate:
   - Session ID (crypto.randomUUID)
   - Code verifier + challenge (PKCE)
   - DPoP key pair (ES256)
   - State parameter
7. Store in KV: `session:{id}` -> `{codeVerifier, dpopKeyPair, pdsUrl, state, returnUrl}`
8. Redirect to authorization endpoint with params

### 2.3 Callback Handler

**Route:** `GET /auth/callback?code={code}&state={state}&iss={iss}`

Steps:
1. Extract state, find session in KV
2. Exchange code for tokens at PDS token endpoint (with DPoP proof)
3. Handle DPoP nonce challenge (retry if 400 with `dpop-nonce` header)
4. Store session: `session:{id}` -> `{did, accessToken, refreshToken, dpopKeyPair, dpopNonce, pdsUrl, expiresAt}`
5. Set secure HTTP-only cookie with session ID
6. Redirect to `${CLIENT_URL}/`

### 2.4 Status Endpoint

**Route:** `GET /auth/status`

Steps:
1. Read session ID from cookie
2. Look up session in KV
3. Check token expiration, refresh if needed
4. Return `{ authenticated: boolean, did?: string, handle?: string }`

### 2.5 Logout Endpoint

**Route:** `POST /auth/logout`

Steps:
1. Delete session from KV
2. Clear cookie
3. Return success

**Files to create:**
- `server/src/routes/auth.ts`
- `server/src/lib/dpop.ts` - DPoP proof generation utilities
- `server/src/lib/oauth.ts` - OAuth helper functions

---

## Phase 3: Record Creation API

### 3.1 Create Record Endpoint

**Route:** `POST /records/create`

**Request Body:**
```typescript
{
  collection: "app.bsky.feed.post" | "site.standard.document";
  record: Record<string, unknown>;
  rkey?: string;  // Optional record key
}
```

Steps:
1. Validate session from cookie
2. Refresh token if needed
3. Generate DPoP proof for PDS request
4. Call `com.atproto.repo.createRecord` on user's PDS
5. Handle DPoP nonce challenge
6. Return `{ uri: string, cid: string }`

**Files to create:**
- `server/src/routes/records.ts`

---

## Phase 4: Lexicon Schemas (Hardcoded)

### 4.1 Schema Definitions

Store both lexicon schemas for client-side form generation.

**`app.bsky.feed.post` schema (simplified for form):**
```typescript
{
  id: "app.bsky.feed.post",
  description: "A Bluesky post/status update",
  fields: {
    text: { type: "string", required: true, maxLength: 3000, maxGraphemes: 300 },
    createdAt: { type: "datetime", required: true, auto: true },
    langs: { type: "array", items: "string", maxItems: 3 },
    tags: { type: "array", items: "string", maxItems: 8 },
    // Note: embed, facets, reply, labels are complex - defer to Phase 5+
  }
}
```

**`site.standard.document` schema (simplified for form):**
```typescript
{
  id: "site.standard.document",
  description: "A published article, blog post, or other content",
  fields: {
    title: { type: "string", required: true, maxLength: 1280, maxGraphemes: 128 },
    publishedAt: { type: "datetime", required: true },
    site: { type: "uri", required: true },
    path: { type: "string" },
    description: { type: "string", maxLength: 3000, maxGraphemes: 300 },
    content: { type: "string" },  // Open union, simplified to string for MVP
    tags: { type: "array", items: "string" },
    updatedAt: { type: "datetime" },
  }
}
```

**Files to create:**
- `shared/src/lexicons/index.ts`
- `shared/src/lexicons/app.bsky.feed.post.ts`
- `shared/src/lexicons/site.standard.document.ts`

---

## Phase 5: Client Implementation

### 5.1 Auth Context & Components

**AuthContext:**
- Check `/auth/status` on mount
- Store: `{ authenticated, did, handle, loading }`
- Expose: `login(handle)`, `logout()`, `refresh()`

**Components:**
- `AuthProvider` - Context wrapper
- `LoginForm` - Handle input + submit
- `AuthStatus` - Show logged-in state, logout button

### 5.2 Lexicon Selection

**Components:**
- `LexiconSelector` - Dropdown/cards to choose between post and document
- Route: `/create/:lexicon`

### 5.3 Dynamic Form Generation

**Form Field Components:**
- `StringField` - Text input with maxLength validation
- `TextAreaField` - Multi-line text for content/description
- `DateTimeField` - Date/time picker (auto-fill option for createdAt)
- `ArrayField` - Add/remove items for tags, langs
- `UriField` - URL input with validation

**Form Generator:**
```typescript
function generateForm(schema: LexiconSchema): FormConfig {
  // Map schema fields to form components
  // Apply validation rules from schema
  // Handle required vs optional
}
```

**Components:**
- `RecordForm` - Main form component
- `FormField` - Generic field wrapper
- Field-specific components as above

### 5.4 Record Submission

- Validate form against schema
- Add `$type` field automatically
- POST to `/records/create`
- Show success with record URI/CID
- Error handling for validation, auth, network issues

### 5.5 Routes

```
/                 - Home, show login if not authenticated
/create           - Lexicon selector
/create/post      - Post creation form
/create/document  - Document creation form
```

**Files to create:**
- `client/src/context/AuthContext.tsx`
- `client/src/components/auth/LoginForm.tsx`
- `client/src/components/auth/AuthStatus.tsx`
- `client/src/components/lexicons/LexiconSelector.tsx`
- `client/src/components/forms/RecordForm.tsx`
- `client/src/components/forms/fields/*.tsx` (multiple field components)
- `client/src/pages/Home.tsx`
- `client/src/pages/CreateRecord.tsx`

---

## Phase 6: UI Polish with shadcn/ui

### 6.1 Additional shadcn components needed

```bash
bunx --bun shadcn@latest add card select input textarea label form toast alert
```

### 6.2 Components to style
- Login form with card layout
- Lexicon selector with cards
- Form with proper labels, validation states
- Toast notifications for success/error
- Loading states

---

## Implementation Order

1. **Phase 1**: Server infrastructure (CF Workers + KV setup)
2. **Phase 2.1-2.3**: Core OAuth flow (metadata, login, callback)
3. **Phase 5.1**: Client auth context + login UI
4. **Phase 2.4-2.5**: Status + logout endpoints
5. **Phase 4**: Lexicon schema definitions
6. **Phase 3**: Record creation API
7. **Phase 5.2-5.4**: Client forms and submission
8. **Phase 6**: UI polish

---

## Dependencies to Add

### Server (`server/package.json`)
```json
{
  "dependencies": {
    "hono": "^4.10.8",
    "shared": "workspace:*"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.x",
    "wrangler": "^4.x"
  }
}
```

### Client (already has most, may need)
```bash
bunx --bun shadcn@latest add card select input textarea label form toast alert
```

---

## Environment Variables / Secrets

### Cloudflare Workers (wrangler.toml + secrets)
- `CLIENT_URL` - Frontend URL (e.g., `https://record.build`)
- `API_URL` - Worker URL (e.g., `https://api.record.build`)

### KV Namespaces
- `SESSIONS` - Session storage with 14-day TTL

### Local Development
- Use `wrangler dev` for server
- Set up local `.dev.vars` for secrets
- Client uses Vite proxy or CORS for local API

---

## Security Considerations

- HTTP-only cookies for session IDs
- DPoP bound tokens (prevents token theft)
- PKCE for authorization code flow
- CORS restricted to CLIENT_URL
- Session TTL with refresh token rotation
- Input validation against lexicon schemas

---

## Future Enhancements (Out of Scope for MVP)

- Rich text editing with facet support (mentions, links, hashtags)
- Image/video upload for embeds
- Reply threading for posts
- More lexicon types
- Record editing (putRecord)
- Record deletion
- Viewing user's existing records
