import { notFound, permanentRedirect } from "next/navigation";
import { getDirectoryProfile } from "@/lib/directory";
import { profilePath } from "@/lib/profile-path";

export default async function LegacyProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const profile = await getDirectoryProfile(slug);
  if (!profile) notFound();
  permanentRedirect(profilePath(profile));
}
