// Imported by next.config.ts, so: relative imports only, no "@/" alias.

/** The address the site launched on, before the custom domain. */
export const LEGACY_HOST = "nfl-values.vercel.app";

type HostRedirect = {
  source: string;
  has: { type: "host"; value: string }[];
  destination: string;
  permanent: boolean;
};

/**
 * Sends every path on the old vercel.app address to the same path on the real domain
 * (308 permanent, so search engines move their index over).
 *
 * Off until NEXT_PUBLIC_SITE_URL names a different host. That ordering matters: if
 * this were on before the domain's DNS worked, the old address would redirect to a
 * site that doesn't load yet.
 *
 * Matches the exact host only, so preview deployments (nfl-values-git-....vercel.app)
 * keep working.
 */
export function legacyHostRedirects(siteUrl: string | undefined): HostRedirect[] {
  if (!siteUrl) return [];
  let target: URL;
  try {
    target = new URL(siteUrl);
  } catch {
    return [];
  }
  if (target.host === LEGACY_HOST) return [];
  return [
    {
      source: "/:path*",
      has: [{ type: "host", value: LEGACY_HOST }],
      destination: `${target.origin}/:path*`,
      permanent: true,
    },
  ];
}
