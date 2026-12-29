import { env } from "@/lib/env"

type DocsEntry = {
  url?: string
  title?: string
  description?: string
  content?: string
  breadcrumbs?: string[]
}

export async function searchDocs(query: string) {
  if (!env.DOCS_URL) {
    throw new Error("Documentation URL is not configured")
  }

  const response = await fetch(
    `${env.DOCS_URL}/api/search?query=${encodeURIComponent(query)}`
  )
  if (!response.ok) {
    throw new Error(`Docs search failed (${response.status})`)
  }

  const data = (await response.json()) as
    | DocsEntry[]
    | { docs?: { docs?: Record<string, DocsEntry> } }

  if (Array.isArray(data)) {
    return data.slice(0, 8).map((item) => ({
      title: item.title ?? item.breadcrumbs?.at(-1) ?? item.url ?? "",
      url: item.url?.startsWith("http")
        ? item.url
        : `${env.DOCS_URL}${item.url ?? ""}`,
      content: (item.content ?? item.description ?? "").slice(0, 500),
    }))
  }

  const docs = Object.values(data.docs?.docs ?? {})
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 1)

  return docs
    .map((doc) => {
      const title = doc.title ?? doc.breadcrumbs?.at(-1) ?? ""
      const text = [
        title,
        doc.description ?? "",
        doc.content ?? "",
        ...(doc.breadcrumbs ?? []),
      ]
        .join(" ")
        .toLowerCase()
      const score = terms.reduce(
        (sum, term) =>
          sum +
          (title.toLowerCase().includes(term) ? 3 : 0) +
          (text.includes(term) ? 1 : 0),
        0
      )
      return { doc, title, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ doc, title }) => ({
      title,
      url: doc.url?.startsWith("http")
        ? doc.url
        : `${env.DOCS_URL}${doc.url ?? ""}`,
      content: (doc.content ?? doc.description ?? "").slice(0, 500),
    }))
}
