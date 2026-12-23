import Link from "next/link";
import { breadcrumbData, type Crumb } from "@/lib/seo";
import { siteUrl } from "@/lib/site";
import { JsonLd } from "./JsonLd";

/** "Home > NFLU values > Moon", and the same trail as structured data, so the two can't differ. */
export function Breadcrumbs({ trail }: { trail: Crumb[] }) {
  const crumbs = [{ name: "Home", path: "/" }, ...trail];
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-muted">
        {crumbs.map((c, i) => (
          <li key={c.path} className="flex items-center gap-x-2">
            {i > 0 && <span aria-hidden="true">&rsaquo;</span>}
            {i < crumbs.length - 1 ? (
              <Link href={c.path} className="inline-flex min-h-11 items-center underline">
                {c.name}
              </Link>
            ) : (
              <span aria-current="page">{c.name}</span>
            )}
          </li>
        ))}
      </ol>
      <JsonLd data={breadcrumbData(siteUrl(), crumbs)} />
    </nav>
  );
}
