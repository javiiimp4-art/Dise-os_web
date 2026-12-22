export interface VerifiedAuthUser {
  uid: string;
  email?: string;
  email_verified?: boolean;
}

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let cachedJwks: ReturnType<typeof import('jose').createRemoteJWKSet> | null = null;

async function getFirebaseJwks() {
  if (!cachedJwks) {
    const { createRemoteJWKSet } = await import('jose');
    cachedJwks = createRemoteJWKSet(new URL(FIREBASE_JWKS_URL));
  }
  return cachedJwks;
}

export async function verifyFirebaseIdTokenWithKeySet(
  token: string,
  projectId: string,
  keySet: Parameters<typeof import('jose').jwtVerify>[1]
): Promise<VerifiedAuthUser> {
  const cleanToken = typeof token === 'string' ? token.trim() : '';
  const cleanProjectId = typeof projectId === 'string' ? projectId.trim() : '';
  if (!cleanToken || !cleanProjectId) {
    throw new Error('MISSING_TOKEN_OR_PROJECT_ID');
  }

  const { jwtVerify } = await import('jose');
  const { payload } = await jwtVerify(cleanToken, keySet, {
    issuer: `https://securetoken.google.com/${cleanProjectId}`,
    audience: cleanProjectId,
    algorithms: ['RS256'],
  });

  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    throw new Error('INVALID_TOKEN_SUBJECT');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    email_verified: payload.email_verified === true,
  };
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string
): Promise<VerifiedAuthUser> {
  const jwks = await getFirebaseJwks();
  return verifyFirebaseIdTokenWithKeySet(token, projectId, jwks);
}
