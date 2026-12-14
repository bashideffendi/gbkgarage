import { jsonLdString } from "@/lib/seo";

export function JsonLd({ data }: { data: unknown }) {
  // JSON-LD dari server; `<` sudah di-escape oleh jsonLdString.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />;
}
