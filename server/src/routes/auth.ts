import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Env, Session, PendingSession } from "../types";
import { generateDPopKeyPair, createDPopProof } from "../lib/dpop";
import {
	generatePKCE,
	resolveHandle,
	getPdsUrl,
	getAuthServerMetadata,
	getHandleFromDid,
} from "../lib/oauth";

const auth = new Hono<{ Bindings: Env }>();

const SESSION_TTL = 60 * 60 * 24 * 14; // 14 days in seconds
const PENDING_SESSION_TTL = 60 * 10; // 10 minutes in seconds

/**
 * OAuth client metadata endpoint
 * This URL is used as the client_id for OAuth
 */
auth.get("/client-metadata.json", (c) => {
	const apiUrl = c.env.API_URL;

	return c.json({
		client_id: `${apiUrl}/auth/client-metadata.json`,
		client_name: "record.build",
		client_uri: apiUrl, // Must have same origin as client_id
		redirect_uris: [`${apiUrl}/auth/callback`],
		scope: "atproto transition:generic",
		grant_types: ["authorization_code", "refresh_token"],
		response_types: ["code"],
		token_endpoint_auth_method: "none",
		application_type: "web",
		dpop_bound_access_tokens: true,
	});
});

/**
 * Login endpoint - initiates OAuth flow
 */
auth.get("/login", async (c) => {
	const handle = c.req.query("handle");
	const returnUrl = c.req.query("returnUrl") || "/";

	if (!handle) {
		return c.json({ error: "Handle is required" }, 400);
	}

	try {
		// Resolve handle to DID
		const did = await resolveHandle(handle);

		// Get PDS URL from DID document
		const pdsUrl = await getPdsUrl(did);

		// Get auth server metadata
		const authMeta = await getAuthServerMetadata(pdsUrl);

		// Generate PKCE
		const { codeVerifier, codeChallenge } = await generatePKCE();

		// Generate DPoP key pair
		const { privateKey, publicKey } = await generateDPopKeyPair();

		// Generate state
		const state = crypto.randomUUID();

		// Create session ID
		const sessionId = crypto.randomUUID();

		// Store pending session
		const pendingSession: PendingSession = {
			codeVerifier,
			dpopPrivateKey: privateKey,
			dpopPublicKey: publicKey,
			pdsUrl,
			state,
			returnUrl,
		};

		await c.env.RECORD_SESSIONS.put(
			`pending:${sessionId}`,
			JSON.stringify(pendingSession),
			{ expirationTtl: PENDING_SESSION_TTL },
		);

		// Also store state -> sessionId mapping for callback lookup
		await c.env.RECORD_SESSIONS.put(`state:${state}`, sessionId, {
			expirationTtl: PENDING_SESSION_TTL,
		});

		// Build authorization URL
		const authUrl = new URL(authMeta.authorization_endpoint);
		authUrl.searchParams.set(
			"client_id",
			`${c.env.API_URL}/auth/client-metadata.json`,
		);
		authUrl.searchParams.set("response_type", "code");
		authUrl.searchParams.set("redirect_uri", `${c.env.API_URL}/auth/callback`);
		authUrl.searchParams.set("scope", "atproto transition:generic");
		authUrl.searchParams.set("state", state);
		authUrl.searchParams.set("code_challenge", codeChallenge);
		authUrl.searchParams.set("code_challenge_method", "S256");

		// Redirect to authorization server
		return c.redirect(authUrl.toString());
	} catch (error) {
		console.error("Login error:", error);
		return c.json(
			{ error: error instanceof Error ? error.message : "Login failed" },
			500,
		);
	}
});

/**
 * OAuth callback endpoint
 */
auth.get("/callback", async (c) => {
	const code = c.req.query("code");
	const state = c.req.query("state");
	const error = c.req.query("error");
	const errorDescription = c.req.query("error_description");

	if (error) {
		return c.redirect(
			`${c.env.CLIENT_URL}/?error=${encodeURIComponent(errorDescription || error)}`,
		);
	}

	if (!code || !state) {
		return c.redirect(`${c.env.CLIENT_URL}/?error=missing_params`);
	}

	try {
		// Look up session ID from state
		const sessionId = await c.env.RECORD_SESSIONS.get(`state:${state}`);
		if (!sessionId) {
			return c.redirect(`${c.env.CLIENT_URL}/?error=invalid_state`);
		}

		// Get pending session
		const pendingSessionStr = await c.env.RECORD_SESSIONS.get(
			`pending:${sessionId}`,
		);
		if (!pendingSessionStr) {
			return c.redirect(`${c.env.CLIENT_URL}/?error=session_expired`);
		}

		const pendingSession: PendingSession = JSON.parse(pendingSessionStr);

		// Get auth server metadata
		const authMeta = await getAuthServerMetadata(pendingSession.pdsUrl);

		// Exchange code for tokens
		const tokenResult = await exchangeCodeForTokens(
			authMeta.token_endpoint,
			code,
			pendingSession,
			c.env.API_URL,
		);

		// Get handle from DID
		const handle = await getHandleFromDid(tokenResult.sub);

		// Create session
		const session: Session = {
			did: tokenResult.sub,
			accessToken: tokenResult.access_token,
			refreshToken: tokenResult.refresh_token,
			dpopPrivateKey: pendingSession.dpopPrivateKey,
			dpopPublicKey: pendingSession.dpopPublicKey,
			dpopNonce: tokenResult.dpopNonce,
			pdsUrl: pendingSession.pdsUrl,
			expiresAt: Date.now() + tokenResult.expires_in * 1000,
			handle: handle || undefined,
		};

		// Store session
		await c.env.RECORD_SESSIONS.put(
			`session:${sessionId}`,
			JSON.stringify(session),
			{
				expirationTtl: SESSION_TTL,
			},
		);

		// Clean up pending session and state
		await c.env.RECORD_SESSIONS.delete(`pending:${sessionId}`);
		await c.env.RECORD_SESSIONS.delete(`state:${state}`);

		// Set session cookie
		setCookie(c, "session_id", sessionId, {
			httpOnly: true,
			secure: true,
			sameSite: "Lax",
			path: "/",
			maxAge: SESSION_TTL,
		});

		// Redirect to return URL
		return c.redirect(`${c.env.CLIENT_URL}${pendingSession.returnUrl || "/"}`);
	} catch (error) {
		console.error("Callback error:", error);
		return c.redirect(
			`${c.env.CLIENT_URL}/?error=${encodeURIComponent(error instanceof Error ? error.message : "callback_failed")}`,
		);
	}
});

interface TokenResponse {
	access_token: string;
	refresh_token: string;
	token_type: string;
	expires_in: number;
	sub: string;
	dpopNonce: string;
}

/**
 * Exchange authorization code for tokens
 */
async function exchangeCodeForTokens(
	tokenEndpoint: string,
	code: string,
	pendingSession: PendingSession,
	apiUrl: string,
): Promise<TokenResponse> {
	let dpopNonce: string | undefined;

	// First request might fail with dpop-nonce requirement
	for (let attempt = 0; attempt < 2; attempt++) {
		const dpopProof = await createDPopProof(
			pendingSession.dpopPrivateKey,
			pendingSession.dpopPublicKey,
			"POST",
			tokenEndpoint,
			dpopNonce,
		);

		const response = await fetch(tokenEndpoint, {
			method: "POST",
			headers: {
				"Content-Type": "application/x-www-form-urlencoded",
				DPoP: dpopProof,
			},
			body: new URLSearchParams({
				grant_type: "authorization_code",
				code,
				redirect_uri: `${apiUrl}/auth/callback`,
				client_id: `${apiUrl}/auth/client-metadata.json`,
				code_verifier: pendingSession.codeVerifier,
			}).toString(),
		});

		// Check for DPoP nonce requirement
		const newNonce = response.headers.get("dpop-nonce");
		if (newNonce) {
			dpopNonce = newNonce;
		}

		if (response.status === 400) {
			const errorBody = (await response.json()) as { error?: string };
			if (errorBody.error === "use_dpop_nonce" && newNonce) {
				// Retry with nonce
				continue;
			}
			throw new Error(`Token exchange failed: ${JSON.stringify(errorBody)}`);
		}

		if (!response.ok) {
			const errorText = await response.text();
			throw new Error(`Token exchange failed: ${errorText}`);
		}

		const tokens = (await response.json()) as Omit<TokenResponse, "dpopNonce">;
		return {
			...tokens,
			dpopNonce: dpopNonce || "",
		};
	}

	throw new Error("Token exchange failed after retries");
}

/**
 * Status endpoint - check if user is authenticated
 */
auth.get("/status", async (c) => {
	const sessionId = getCookie(c, "session_id");

	if (!sessionId) {
		return c.json({ authenticated: false });
	}

	const sessionStr = await c.env.RECORD_SESSIONS.get(`session:${sessionId}`);
	if (!sessionStr) {
		// Clear invalid cookie
		deleteCookie(c, "session_id");
		return c.json({ authenticated: false });
	}

	const session: Session = JSON.parse(sessionStr);

	// Check if token is expired or about to expire (5 min buffer)
	if (session.expiresAt < Date.now() + 5 * 60 * 1000) {
		// Attempt to refresh token
		try {
			const refreshedSession = await refreshAccessToken(session, c.env);
			await c.env.RECORD_SESSIONS.put(
				`session:${sessionId}`,
				JSON.stringify(refreshedSession),
				{ expirationTtl: SESSION_TTL },
			);

			return c.json({
				authenticated: true,
				did: refreshedSession.did,
				handle: refreshedSession.handle,
			});
		} catch (error) {
			console.error("Token refresh failed:", error);
			// Clear session on refresh failure
			await c.env.RECORD_SESSIONS.delete(`session:${sessionId}`);
			deleteCookie(c, "session_id");
			return c.json({ authenticated: false });
		}
	}

	return c.json({
		authenticated: true,
		did: session.did,
		handle: session.handle,
	});
});

/**
 * Refresh access token
 */
async function refreshAccessToken(
	session: Session,
	env: Env,
): Promise<Session> {
	const authMeta = await getAuthServerMetadata(session.pdsUrl);
	let dpopNonce = session.dpopNonce;

	for (let attempt = 0; attempt < 2; attempt++) {
		const dpopProof = await createDPopProof(
			session.dpopPrivateKey,
			session.dpopPublicKey,
			"POST",
			authMeta.token_endpoint,
			dpopNonce,
		);

		const response = await fetch(authMeta.token_endpoint, {
			method: "POST",
			headers: {
				"Content-Type": "application/x-www-form-urlencoded",
				DPoP: dpopProof,
			},
			body: new URLSearchParams({
				grant_type: "refresh_token",
				refresh_token: session.refreshToken,
				client_id: `${env.API_URL}/auth/client-metadata.json`,
			}).toString(),
		});

		const newNonce = response.headers.get("dpop-nonce");
		if (newNonce) {
			dpopNonce = newNonce;
		}

		if (response.status === 400) {
			const errorBody = (await response.json()) as { error?: string };
			if (errorBody.error === "use_dpop_nonce" && newNonce) {
				continue;
			}
			throw new Error(`Token refresh failed: ${JSON.stringify(errorBody)}`);
		}

		if (!response.ok) {
			throw new Error(`Token refresh failed: ${response.status}`);
		}

		const tokens = (await response.json()) as {
			access_token: string;
			refresh_token: string;
			expires_in: number;
		};

		return {
			...session,
			accessToken: tokens.access_token,
			refreshToken: tokens.refresh_token,
			dpopNonce: dpopNonce || session.dpopNonce,
			expiresAt: Date.now() + tokens.expires_in * 1000,
		};
	}

	throw new Error("Token refresh failed after retries");
}

/**
 * Logout endpoint
 */
auth.post("/logout", async (c) => {
	const sessionId = getCookie(c, "session_id");

	if (sessionId) {
		await c.env.RECORD_SESSIONS.delete(`session:${sessionId}`);
		deleteCookie(c, "session_id");
	}

	return c.json({ success: true });
});

export default auth;
