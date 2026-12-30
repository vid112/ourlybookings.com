import { adminApi } from "@/lib/api";
import { NotificationComposer, type Recipient } from "./notification-composer";

export default async function NotificationsPage({ searchParams }: {
  searchParams: Promise<{ post?: string }>;
}) {
  const { post } = await searchParams;
  if (typeof post !== "string" || !post) return <NotificationComposer key="manual" />;

  const owner = await adminApi<Recipient>(`/admin/profiles/${encodeURIComponent(post)}/notification-recipient`);
  if (!owner) return <p role="alert">Could not load the post owner.</p>;

  return <NotificationComposer key={post} owner={owner} postId={post} />;
}
