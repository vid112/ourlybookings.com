export function profilePath({ slug, id }: { slug: string; id: string }) {
  return `/profile/${encodeURIComponent(slug)}-${encodeURIComponent(id)}`;
}
