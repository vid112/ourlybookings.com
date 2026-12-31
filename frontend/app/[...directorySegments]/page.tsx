import { notFound } from "next/navigation";
import { DirectoryLanding, directoryMetadata } from "@/components/directory-landing";
import { getDirectoryRoute } from "@/lib/directory-routes";

type Props = { params: Promise<{ directorySegments: string[] }> };

async function resolve({ params }: Props) {
  const { directorySegments } = await params;
  const route = await getDirectoryRoute(`/${directorySegments.join("/")}`);
  if (!route) notFound();
  return route;
}

export async function generateMetadata(props: Props) {
  return directoryMetadata(await resolve(props));
}

export default async function Page(props: Props) {
  return <DirectoryLanding route={await resolve(props)} />;
}
