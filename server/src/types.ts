export interface Env {
	// KV Namespaces
	RECORD_SESSIONS: KVNamespace;

	// Environment Variables
	CLIENT_URL: string;
	API_URL: string;
}

export interface Session {
	did: string;
	accessToken: string;
	refreshToken: string;
	dpopPrivateKey: JsonWebKey;
	dpopPublicKey: JsonWebKey;
	dpopNonce: string;
	pdsUrl: string;
	expiresAt: number;
	handle?: string;
}

export interface PendingSession {
	codeVerifier: string;
	dpopPrivateKey: JsonWebKey;
	dpopPublicKey: JsonWebKey;
	pdsUrl: string;
	state: string;
	returnUrl?: string;
}
