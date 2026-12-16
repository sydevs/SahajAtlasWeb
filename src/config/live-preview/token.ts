/**
 * Verifying SahajCloud's live-preview token: the CMS admin opens this widget with a short-lived
 * Ed25519 token on the URL, checked here with a **public** key before any session begins.
 *
 * Gating on a parameter being PRESENT would turn any atlas URL into a denial of service: the
 * session is destructive to an ordinary visitor (`protocol.ts`), and the SPA fallback serves the
 * shell for any path, so `sahajatlas.com/anything?live-preview=x` would qualify.
 *
 * The key is public and committed because a verification key cannot mint — a symmetric secret in a
 * bundle that ships to anyone would BE the signing key. The verify is hand-written because `jose`'s
 * `jwtVerify` costs ~5.75 KiB gzipped, and `live-preview.test.ts` mints the CMS's construction.
 */

/** Ed25519 public key, base64. Not a secret — see the module docblock. */
const VERIFY_KEY = '0Ux5Hp4TiloiW6C/SFgGJEmJGiOLcMS5U52D/TbKKyQ='

function base64UrlDecode(value: string): Uint8Array | null {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')

  try {
    const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, '='))

    return Uint8Array.from(binary, (char) => char.charCodeAt(0))
  } catch {
    return null
  }
}

/**
 * Verifies a token SahajCloud minted for this widget.
 *
 * Deliberately a copy of the CMS's own check rather than a shared import: this
 * repo does not depend on the CMS's source. `live-preview.test.ts` mints with
 * the same construction the minter uses, so a drift on either side fails a test
 * before it breaks live preview.
 *
 * Returns false for every failure — bad shape, bad signature, expired — and
 * never says which. A caller learning WHY its token was refused learns how to
 * forge a better one.
 */
export async function verifyLivePreviewToken(
  token: string,
  verifyKeyBase64: string = VERIFY_KEY,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!verifyKeyBase64) return false

  // A compact JWS: header, payload, signature — and the signature covers
  // `header.payload`, not the payload alone.
  const parts = token.split('.')

  if (parts.length !== 3) return false

  const [header, payload, signature] = parts
  const keyBytes = base64UrlDecode(verifyKeyBase64.replace(/\s/g, ''))
  const signatureBytes = base64UrlDecode(signature)
  const headerBytes = base64UrlDecode(header)
  const payloadBytes = base64UrlDecode(payload)

  if (!keyBytes || !signatureBytes || !headerBytes || !payloadBytes) return false

  // ⚠ The header is attacker-controlled, so it must not be allowed to name the
  // algorithm the verify uses. Pin it before touching the signature.
  try {
    const declared = JSON.parse(new TextDecoder().decode(headerBytes)) as { alg?: unknown }

    if (declared.alg !== 'EdDSA') return false
  } catch {
    return false
  }

  let key: CryptoKey

  try {
    key = await crypto.subtle.importKey('raw', keyBytes as BufferSource, 'Ed25519', false, [
      'verify',
    ])
  } catch {
    return false
  }

  const valid = await crypto.subtle.verify(
    'Ed25519',
    key,
    signatureBytes as BufferSource,
    new TextEncoder().encode(`${header}.${payload}`) as BufferSource,
  )

  if (!valid) return false

  // Parsed only after the signature holds, so nothing downstream ever reads
  // unauthenticated JSON.
  let claims: { exp?: unknown }

  try {
    claims = JSON.parse(new TextDecoder().decode(payloadBytes)) as typeof claims
  } catch {
    return false
  }

  return typeof claims.exp === 'number' && claims.exp > nowSeconds
}
