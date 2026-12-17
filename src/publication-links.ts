import {
  doiLink,
  safeArticleUrl,
  type ResearchItem,
  type ResearchRecord,
  type ResearchReference,
} from "./research";

export interface PublicationLink {
  label: string;
  url: string;
  detail?: string;
  verified?: boolean;
}

// Construct destinations locally. No requests, redirects or bibliography lookups.
export function publicationLinks(
  item: ResearchItem,
  record: ResearchRecord,
  references: ResearchReference[],
) {
  const citation = record.citation.trim() || item.displayCitation;
  const parts = [
    record.paperTitle.trim() || item.titleAsIndexed || citation.trim(),
  ];
  for (const value of [
    record.authors || item.authorsAsIndexed ||
      (item.titleAsIndexed
        ? citation.replace(/\s*\(\d{4}[a-z]?\).*$/, "")
        : ""),
    record.year || item.yearAsIndexed ||
      (item.titleAsIndexed
        ? (citation.match(/\((\d{4}[a-z]?)\)/)?.[1] ?? "")
        : ""),
  ]) {
    const part = value.trim();
    if (
      part &&
      !parts.join(" ").toLocaleLowerCase().includes(part.toLocaleLowerCase())
    )
      parts.push(part);
  }
  const query = parts.join(" ").replace(/\s+/g, " ").trim();
  const searches: PublicationLink[] = [
    {
      label: "PubMed",
      url: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(query)}`,
    },
    {
      label: "Semantic Scholar",
      url: `https://www.semanticscholar.org/search?q=${encodeURIComponent(query)}&sort=relevance`,
    },
    {
      label: "Crossref",
      url: `https://search.crossref.org/?q=${encodeURIComponent(query)}`,
    },
  ];
  const dois = new Map<string, PublicationLink>();
  const addDOI = (value: string, verified: boolean, source: string) => {
    const url = doiLink(value);
    if (!url) return;
    const key = url.toLocaleLowerCase();
    if (dois.has(key) && (!verified || dois.get(key)!.verified)) return;
    dois.set(key, {
      label: "Open DOI",
      url,
      verified,
      detail: `${verified ? "Verified" : source} · ${value.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")}`,
    });
  };
  addDOI(
    record.doi,
    record.verification === "verified_by_user",
    "Your DOI · unverified",
  );
  // An assigned paper can have a DOI even when it has no lecture occurrence.
  if (item.doiVerified || !references.length)
    addDOI(item.doiUrl || item.doiAsPrinted || "", !!item.doiVerified, "As supplied · unverified");
  for (const ref of references) {
    const verified =
      ["verified", "verified_by_user", "independently_verified"].includes(
        ref.bibliographicVerification,
      ) ||
      (record.verification === "verified_by_user" && !record.doi.trim());
    addDOI(
      ref.doiAsPrinted || ref.doiUrl || "",
      verified,
      "As supplied · unverified",
    );
  }
  return {
    citation,
    query,
    links: [...dois.values()]
      .filter((d) => d.verified)
      .concat(
        [...dois.values()].filter((d) => !d.verified),
        searches,
      ),
  };
}

// Called only by a trusted click (including keyboard activation) on a menu item.
// Keeping URLs off anchors also avoids browser link speculation/preloading.
export function openPublication(
  url: string,
  event: Pick<Event, "isTrusted">,
  open = window.open.bind(window),
) {
  const safe = safeArticleUrl(url);
  if (!event.isTrusted || !safe) return false;
  open(safe, "_blank", "noopener,noreferrer");
  return true;
}
