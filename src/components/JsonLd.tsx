/**
 * Structured data for search engines. dangerouslySetInnerHTML because React would escape the
 * quotes and break the JSON; "<" is escaped so no item name can close the script tag.
 */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
