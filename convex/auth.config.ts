/**
 * Convex JWT authentication configuration.
 *
 * Convex uses this file to verify JWT tokens that Clerk issues when a user
 * signs in. Every request that carries a Clerk token is checked here before
 * ctx.auth.getUserIdentity() can return a non-null identity.
 *
 * How Convex validates a Clerk token:
 *   1. Clerk signs the JWT with its private key and sets the "iss" (issuer)
 *      claim to your Clerk Frontend API domain.
 *   2. Convex reads `domain` below, fetches
 *      {domain}/.well-known/openid-configuration, and retrieves the public
 *      JWKS endpoint to verify the signature.
 *   3. Convex checks that the JWT "aud" (audience) claim matches
 *      `applicationID`. For Clerk's default Convex integration the audience
 *      is always the string "convex".
 *
 * ------------------------------------------------------------------
 * Where to find your domain value
 * ------------------------------------------------------------------
 * 1. Open the Clerk Dashboard → your application.
 * 2. Go to  Configure → JWT Templates  (or  Domains  if using a custom domain).
 * 3. Copy the "Issuer" URL — it looks like:
 *      https://<your-clerk-subdomain>.clerk.accounts.dev   (development)
 *      https://clerk.<your-custom-domain>.com              (production)
 * 4. Paste it as the CLERK_JWT_ISSUER_DOMAIN value in your .env.local file:
 *      CLERK_JWT_ISSUER_DOMAIN=https://your-subdomain.clerk.accounts.dev
 * ------------------------------------------------------------------
 */
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN as string,
      applicationID: "convex",
    },
  ],
};
