/** Bentuk email untuk dibandingkan. Titik dan `+` di Gmail sengaja tidak dihapus. */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/**
 * Google hanya menjamin pemilik email untuk Gmail dan akun Workspace (`hd` terisi). Untuk email
 * pihak ketiga, `email_verified` hanya berarti pernah diperiksa saat akun Google-nya dibuat;
 * pemiliknya bisa sudah berganti. `@googlemail.com` tidak disebut di panduannya, jadi tidak dijamin.
 * https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
 */
export const isGoogleAuthoritative = (email: string, hostedDomain: string | null): boolean =>
  normalizeEmail(email).endsWith("@gmail.com") || Boolean(hostedDomain?.trim());
