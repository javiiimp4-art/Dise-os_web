import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { verifyFirebaseIdTokenWithKeySet } from './auth.js';

test('verifyFirebaseIdTokenWithKeySet accepts a valid RS256 Firebase token and rejects invalid ones', async () => {
  const projectId = 'test-firebase-project';
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const pubJwk = await exportJWK(publicKey);
  pubJwk.kid = 'kid-1';
  pubJwk.alg = 'RS256';
  const keySet = createLocalJWKSet({ keys: [pubJwk] });

  const validToken = await new SignJWT({
    email: 'admin@example.com',
    email_verified: true,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'kid-1' })
    .setIssuer(`https://securetoken.google.com/${projectId}`)
    .setAudience(projectId)
    .setSubject('uid-123')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(privateKey);

  const user = await verifyFirebaseIdTokenWithKeySet(validToken, projectId, keySet);
  assert.deepEqual(user, {
    uid: 'uid-123',
    email: 'admin@example.com',
    email_verified: true,
  });

  // Wrong audience must fail
  const wrongAud = await new SignJWT({ email: 'admin@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'kid-1' })
    .setIssuer(`https://securetoken.google.com/${projectId}`)
    .setAudience('other-project')
    .setSubject('uid-123')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(privateKey);
  await assert.rejects(() => verifyFirebaseIdTokenWithKeySet(wrongAud, projectId, keySet));

  // Wrong issuer must fail
  const wrongIss = await new SignJWT({ email: 'admin@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'kid-1' })
    .setIssuer('https://evil.example.com')
    .setAudience(projectId)
    .setSubject('uid-123')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(privateKey);
  await assert.rejects(() => verifyFirebaseIdTokenWithKeySet(wrongIss, projectId, keySet));

  // Expired token must fail
  const expired = await new SignJWT({ email: 'admin@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'kid-1' })
    .setIssuer(`https://securetoken.google.com/${projectId}`)
    .setAudience(projectId)
    .setSubject('uid-123')
    .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
    .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(privateKey);
  await assert.rejects(() => verifyFirebaseIdTokenWithKeySet(expired, projectId, keySet));

  // Empty / malformed tokens must fail
  await assert.rejects(() => verifyFirebaseIdTokenWithKeySet('', projectId, keySet));
  await assert.rejects(() => verifyFirebaseIdTokenWithKeySet('not-a-jwt', projectId, keySet));
});
