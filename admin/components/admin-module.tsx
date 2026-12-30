"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { FormEvent, useState, useTransition } from "react";
import { CheckCircle2, ChevronDown, CircleMinus, Folder, GitFork, Layers, Pencil, RotateCcw, Save, Search, Trash2 } from "lucide-react";
import { ConfirmAction } from "./post-trash";
import { BlogStudio } from "./blog-studio";
import { ConfirmationModal } from "./confirmation-modal";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export function paymentProofUrl(storedUrl?: string) {
  if (!storedUrl) return undefined;

  // Protected media needs the admin session from the API used by this workspace.
  const url = URL.parse(storedUrl, "http://localhost");
  const media = url?.pathname.match(/^\/api\/v1\/public\/media\/([^/]+)$/);
  if (media?.[1]) return apiUrl.replace(/\/$/, "") + "/public/media/" + media[1];
  return url && /^https?:$/.test(url.protocol) ? storedUrl : undefined;
}

type ModuleName =
  | "profiles"
  | "users"
  | "categories"
  | "blog"
  | "media"
  | "locations"
  | "seo"
  | "leads"
  | "analytics"
  | "settings";
type City = {
  id: string;
  name: string;
  slug: string;
  isPublished: boolean;
  source?: string;
  requestedAt?: string;
  _count: { profiles: number; users: number };
};
type State = { id: string; name: string; slug: string; type?: string; isPublished: boolean; cities: City[] };
export type Profile = {
  id: string;
  ownerId?: string | null;
  displayName: string;
  adTitle?: string;
  shortIntro?: string;
  fullBio?: string;
  slug: string;
  age: number;
  status: string;
  verificationStatus: string;
  moderationStatus: string;
  paymentStatus: string;
  promotionPlan?: "PRIME" | "VIP" | "HIGHLIGHT";
  promotionAmount: number;
  promotionDurationDays: number;
  promotionWindow?: string;
  paymentProofUrl?: string;
  paymentReference?: string;
  paymentSubmittedAt?: string;
  paymentVerifiedAt?: string;
  adminPriority: number;
  moderationMessage?: string;
  owner?: { email: string; displayName: string };
  updatedAt: string;
  locations: { city: { name: string; state: { name: string } } }[];
  media: { media: { secureUrl: string; altText: string; resourceType: string } }[];
};
type Media = {
  id: string;
  secureUrl: string;
  altText: string;
  title?: string;
  folder: string;
  usageStatus: string;
  description?: string;
  _count: { profiles: number };
};
type Lead = {
  id: string;
  name: string;
  message: string;
  status: string;
  phone?: string;
  email?: string;
  createdAt: string;
};
type Report = {
  id: string;
  reason: string;
  details: string;
  status: string;
  reportedUrl: string;
  priority: number;
};
type Setting = { id: string; key: string; value: unknown; isPublic: boolean };
type SeoData = {
  metadata: {
    id: string;
    entityType: string;
    entityId: string;
    seoTitle: string;
    metaDescription: string;
  }[];
  missingAlt: { id: string; secureUrl: string; altText: string }[];
  redirects: { id: string; sourcePath: string; targetPath: string; statusCode: number }[];
};
type Analytics = {
  since: string;
  total: number;
  byType: { type: string; _count: { _all: number } }[];
};
type AdvertiserUser = {
  id: string;
  displayName: string;
  email: string;
  mobile?: string;
  emailVerifiedAt?: string;
  mobileVerifiedAt?: string;
  accountStatus: string;
  isActive: boolean;
  credits: number;
  lastLoginAt?: string;
  createdAt: string;
  roles: { role: { name: string } }[];
  profiles: {
    id: string;
    displayName: string;
    slug: string;
    status: string;
    moderationStatus: string;
    paymentStatus: string;
    createdAt: string;
  }[];
};
type BlogRow = {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: { body?: string } | string;
  authorName: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  seo?: { seoTitle: string; metaDescription: string; focusKeyword?: string } | null;
};

let sessionRefresh: Promise<boolean> | undefined;

export async function adminFetch(path: string, options: RequestInit) {
  const init = { ...options, credentials: "include" as const };
  const response = await fetch(`${apiUrl}${path}`, init);
  if (response.status !== 401) return response;
  sessionRefresh ??= fetch(`${apiUrl}/auth/admin/refresh`, { method: "POST", credentials: "include" })
    .then((result) => result.ok).finally(() => { sessionRefresh = undefined; });
  if (await sessionRefresh) return fetch(`${apiUrl}${path}`, init);
  window.location.assign("/login");
  return response;
}

export async function request(path: string, method = "GET", body?: unknown) {
  const response = await adminFetch(path, {
    method,
    credentials: "include",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = (await response.json().catch(() => null)) as { message?: string } | null;
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join(", ") : payload?.message;
    throw new Error(message || `Request failed (${response.status})`);
  }
  return payload;
}

export function useAction() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const run = (work: () => Promise<unknown>, success: string) => {
    setMessage("");
    startTransition(async () => {
      try {
        await work();
        setMessage(success);
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Action failed");
      }
    });
  };
  return { pending, message, run };
}

function Notice({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p className="mt-4 rounded-xl border border-white/12 bg-surface-2 px-4 py-3 text-sm">
      {message}
    </p>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-8 rounded-[18px] border border-dashed border-white/15 p-8 text-muted">
      {children}
    </div>
  );
}

function ProfilesModule({ data }: { data: unknown }) {
  const router = useRouter();
  const payload = (data ?? {}) as { profiles?: Profile[]; locations?: State[] };
  const query = useSearchParams();
  const status = query.get("status");
  const createOnly = query.get("view") === "new";
  const manageOnly = query.get("view") === "manage";
  const profiles = (payload.profiles ?? []).filter((profile) =>
    status === "pending" ? profile.moderationStatus === "PENDING" :
    status === "changes" ? profile.moderationStatus === "CHANGES_REQUESTED" : true);
  const states = payload.locations ?? [];
  const { pending, message, run } = useAction();
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const intro = String(form.get("shortIntro") ?? "");
    run(
      () =>
        request("/admin/profiles", "POST", {
          displayName: form.get("displayName"),
          slug: form.get("slug"),
          age: Number(form.get("age")),
          languages: String(form.get("languages") ?? "")
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          shortIntro: intro,
          fullBio: String(form.get("fullBio") ?? ""),
          cityId: form.get("cityId") || undefined,
        }),
      "Draft profile created.",
    );
  }
  return (
    <div className={"mt-8 grid gap-8 " + (createOnly ? "max-w-xl" : manageOnly ? "" : "xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.7fr)]")}>
      {!createOnly && <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{profiles.length} profiles</h2>
          <span className="text-sm text-muted">Published records appear on the public site</span>
        </div>
        <div className="space-y-3">
          {profiles.map((profile) => (
            <article
              key={profile.id}
              id={"post-" + profile.id}
              className="flex flex-wrap items-center gap-4 rounded-[18px] border border-white/12 bg-surface p-4"
            >
              {manageOnly && <form className="grid w-full gap-3 rounded-xl border border-[var(--theme-outline)] p-4" onSubmit={(event) => {
                event.preventDefault();
                const values = new FormData(event.currentTarget);
                run(() => request("/admin/profiles/" + encodeURIComponent(profile.id), "PATCH", {
                  displayName: String(values.get("displayName")),
                  adTitle: String(values.get("adTitle")).trim(),
                  shortIntro: String(values.get("shortIntro")),
                  fullBio: String(values.get("fullBio")),
                }), "Post details saved.");
              }}>
                <h2 className="font-bold">Edit post details</h2>
                <label className="grid gap-1 text-sm">Display name<input className="rounded-lg border border-[var(--theme-outline)] bg-surface-2 p-2" name="displayName" minLength={2} maxLength={100} required defaultValue={profile.displayName} /></label>
                <label className="grid gap-1 text-sm">Post title<input className="rounded-lg border border-[var(--theme-outline)] bg-surface-2 p-2" name="adTitle" maxLength={100} defaultValue={profile.adTitle} /></label>
                <label className="grid gap-1 text-sm">Short introduction<textarea className="rounded-lg border border-[var(--theme-outline)] bg-surface-2 p-2" name="shortIntro" minLength={20} maxLength={500} required defaultValue={profile.shortIntro} /></label>
                <label className="grid gap-1 text-sm">Description<textarea className="rounded-lg border border-[var(--theme-outline)] bg-surface-2 p-2" name="fullBio" minLength={50} maxLength={10000} rows={4} required defaultValue={profile.fullBio} /></label>
                <button className="justify-self-start rounded-lg bg-brand px-4 py-2 font-bold text-white" disabled={pending}>Save Changes</button>
              </form>}
              {profile.media.find((item) => item.media.resourceType === "IMAGE") ? (
                // Source URLs are stored as authorized provenance records by the importer.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.media.find((item) => item.media.resourceType === "IMAGE")!.media.secureUrl}
                  loading="lazy"
                  alt={profile.media.find((item) => item.media.resourceType === "IMAGE")!.media.altText}
                  className="h-20 w-16 rounded-xl object-cover"
                />
              ) : (
                <div className="h-20 w-16 rounded-xl bg-surface-2" />
              )}
              <div className="min-w-[200px] flex-1">
                <h3 className="font-bold">
                  {profile.displayName}, {profile.age}
                </h3>
                <p className="mt-1 text-sm text-muted">
                  {profile.locations[0]
                    ? `${profile.locations[0].city.name}, ${profile.locations[0].city.state.name}`
                    : "No primary city"}
                </p>
                {profile.owner ? (
                  <p className="mt-1 text-xs text-muted">Advertiser: {profile.owner.email}</p>
                ) : null}
                {profile.media.filter((item) => item.media.resourceType === "VIDEO").map((item) => (
                  <video key={item.media.secureUrl} src={item.media.secureUrl} controls preload="metadata" className="mt-3 max-h-52 w-full max-w-sm rounded-xl bg-black" aria-label={`${profile.displayName} video for moderation`} />
                ))}
                <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold">
                  <span className="rounded-full bg-white/8 px-2.5 py-1">{profile.status}</span>
                  <span className="rounded-full bg-white/8 px-2.5 py-1">
                    {profile.verificationStatus}
                  </span>
                  <span className="rounded-full bg-white/8 px-2.5 py-1">
                    {profile.moderationStatus}
                  </span>
                  <span className="rounded-full bg-white/8 px-2.5 py-1">
                    Payment: {profile.paymentStatus}
                  </span>
                  <span className="rounded-full bg-white/8 px-2.5 py-1">
                    {profile.promotionPlan ?? "No plan"} · ₹{profile.promotionAmount} · Priority{" "}
                    {profile.adminPriority}
                  </span>
                </div>
                <label className="mt-3 inline-flex cursor-pointer rounded-lg border border-white/15 px-3 py-2 text-sm text-brand">
                  Replace profile image
                  <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file) return;
                      run(async () => {
                        const body = new FormData();
                        body.set("file", file);
                        const response = await adminFetch(`/admin/profiles/${profile.id}/image`, { method: "POST", body });
                        if (!response.ok) {
                          const payload = await response.json().catch(() => null) as { message?: string } | null;
                          throw new Error(payload?.message || "Profile image upload failed.");
                        }
                      }, "Profile image updated.");
                    }} />
                </label>
                {profile.promotionPlan ? (
                  <div className="mt-3 rounded-xl border border-white/10 bg-surface-2 p-3 text-xs leading-5 text-muted">
                    <p>
                      <strong className="text-white">Promotion:</strong>{" "}
                      {profile.promotionDurationDays} days ·{" "}
                      {profile.promotionWindow ?? "Daily 6 PM–3 PM"}
                    </p>
                    {profile.paymentReference ? <p>Reference: {profile.paymentReference}</p> : null}
                    {profile.paymentProofUrl ? (
                      <a
                        href={paymentProofUrl(profile.paymentProofUrl)}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-3 font-bold text-brand"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={paymentProofUrl(profile.paymentProofUrl)}
                          alt="Advertiser payment screenshot"
                          className="h-16 w-20 rounded-lg bg-white object-contain"
                        />
                        Open payment proof
                      </a>
                    ) : (
                      <p className="mt-1 text-amber-200">Payment proof missing</p>
                    )}
                  </div>
                ) : null}
                {profile.moderationMessage ? (
                  <p className="mt-2 text-xs text-muted">Message: {profile.moderationMessage}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {profile.ownerId && <Link
                  href={{ pathname: "/notifications", query: { post: profile.id } }}
                  className="rounded-lg border border-white/15 px-3 py-2 text-sm font-bold">
                  Send notification
                </Link>}
                {profile.promotionPlan &&
                profile.paymentStatus === "PENDING" &&
                profile.paymentProofUrl ? (
                  <>
                    <button
                      disabled={pending}
                      onClick={() =>
                        run(
                          () =>
                            request(`/admin/profiles/${profile.id}/payment`, "POST", {
                              status: "PAID",
                              message:
                                "Payment verified. Advertisement is ready for content approval.",
                            }),
                          "Payment verified.",
                        )
                      }
                      className="rounded-lg bg-sky-600 px-3 py-2 text-sm font-bold disabled:opacity-50"
                    >
                      Verify payment
                    </button>
                    <button
                      disabled={pending}
                      onClick={() => {
                        const reason = window.prompt(
                          "Reason payment could not be verified",
                          "Payment proof could not be verified. Upload a clear, valid screenshot.",
                        );
                        if (reason)
                          run(
                            () =>
                              request(`/admin/profiles/${profile.id}/payment`, "POST", {
                                status: "FAILED",
                                message: reason,
                              }),
                            "Payment marked as failed.",
                          );
                      }}
                      className="rounded-lg border border-red-400/50 px-3 py-2 text-sm font-bold text-red-200 disabled:opacity-50"
                    >
                      Payment failed
                    </button>
                  </>
                ) : null}
                {profile.moderationStatus === "PENDING" ||
                profile.moderationStatus === "CHANGES_REQUESTED" ||
                profile.moderationStatus === "REJECTED" ? (
                  <button
                    disabled={
                      pending || Boolean(profile.promotionPlan && profile.paymentStatus !== "PAID")
                    }
                    onClick={() =>
                      run(
                        () =>
                          request(`/admin/profiles/${profile.id}/moderate`, "POST", {
                            decision: "APPROVED",
                            message: "Approved and published",
                          }),
                        "Advertisement approved and published.",
                      )
                    }
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold disabled:opacity-50"
                  >
                    Approve & publish
                  </button>
                ) : null}
                {profile.moderationStatus === "PENDING" ? (
                  <button
                    disabled={pending}
                    onClick={() => {
                      const reason = window.prompt(
                        "Rejection/payment message for advertiser",
                        "Your payment is pending. Contact support by WhatsApp, Telegram or email.",
                      );
                      if (reason)
                        run(
                          () =>
                            request(`/admin/profiles/${profile.id}/moderate`, "POST", {
                              decision: "REJECTED",
                              paymentStatus: "PENDING",
                              message: reason,
                            }),
                          "Advertisement rejected and advertiser notified.",
                        );
                    }}
                    className="rounded-lg border border-amber-400/40 px-3 py-2 text-sm font-bold text-amber-200 disabled:opacity-50"
                  >
                    Reject
                  </button>
                ) : null}
                <button
                  disabled={pending}
                  onClick={() => {
                    const amount = window.prompt(
                      "Promotion amount in INR",
                      String(profile.promotionAmount),
                    );
                    if (amount === null) return;
                    const priority = window.prompt(
                      "Admin priority (higher appears first)",
                      String(profile.adminPriority),
                    );
                    if (priority === null) return;
                    run(
                      () =>
                        request(`/admin/profiles/${profile.id}/rank`, "PATCH", {
                          promotionAmount: Number(amount),
                          adminPriority: Number(priority),
                        }),
                      "Ranking updated.",
                    );
                  }}
                  className="rounded-lg border border-white/15 px-3 py-2 text-sm font-bold disabled:opacity-50"
                >
                  Rank
                </button>
                {profile.status !== "PUBLISHED" && !profile.promotionPlan ? (
                  <ConfirmAction label="Publish" question={`Publish ${profile.displayName} on the public website?`}
                    action={async () => {
                      await request(`/admin/profiles/${profile.id}/publish`, "POST");
                      router.refresh();
                    }} />
                ) : null}
                <ConfirmAction label="Move to Trash" question={`Move ${profile.displayName} to Trash for 30 days?`}
                  action={async () => {
                    await request(`/admin/profiles/${profile.id}`, "DELETE");
                    window.dispatchEvent(new Event("ourly-trash-change"));
                    router.refresh();
                  }} />
                {profile.status !== "ARCHIVED" ? (
                  <ConfirmAction label="Archive" question={`Remove ${profile.displayName} from public listings?`}
                    action={async () => {
                      await request(`/admin/profiles/${profile.id}`, "PATCH", { status: "ARCHIVED" });
                      router.refresh();
                    }} />
                ) : null}
              </div>
            </article>
          ))}
          {manageOnly && <Notice message={message} />}
          {!profiles.length ? (
            <Empty>No profiles yet. Create a draft or run the authorized importer.</Empty>
          ) : null}
        </div>
      </section>}
      {!manageOnly && <aside id="create-post" className="h-fit rounded-[20px] border border-white/12 bg-surface p-5">
        <h2 className="text-xl font-bold">Create draft</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Publication stays blocked until verification, consent, media and location checks pass.
        </p>
        <form onSubmit={create} className="mt-5 space-y-3">
          <input
            required
            minLength={2}
            name="displayName"
            placeholder="Display name"
            className="min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3"
          />
          <input
            required
            minLength={3}
            name="slug"
            placeholder="profile-slug"
            className="min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3"
          />
          <input
            required
            min={18}
            max={99}
            type="number"
            name="age"
            placeholder="Age"
            className="min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3"
          />
          <input
            required
            name="languages"
            placeholder="Hindi, English"
            className="min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3"
          />
          <select
            name="cityId"
            className="min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3"
          >
            <option value="">Choose primary city</option>
            {states.flatMap((state) =>
              state.cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}, {state.name}
                </option>
              )),
            )}
          </select>
          <textarea
            required
            minLength={20}
            maxLength={500}
            name="shortIntro"
            placeholder="Short introduction"
            className="min-h-24 w-full rounded-xl border border-white/12 bg-surface-2 p-3"
          />
          <textarea
            required
            minLength={50}
            maxLength={10000}
            name="fullBio"
            placeholder="Full profile details"
            className="min-h-32 w-full rounded-xl border border-white/12 bg-surface-2 p-3"
          />
          <button
            disabled={pending}
            className="min-h-11 w-full rounded-xl bg-brand font-bold disabled:opacity-50"
          >
            {pending ? "Saving…" : "Create profile"}
          </button>
        </form>
        <Notice message={message} />
      </aside>}
    </div>
  );
}

function MediaCard({ media }: { media: Media }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [altText, setAltText] = useState(media.altText);
  const [title, setTitle] = useState(media.title ?? "");
  const { pending, message, run } = useAction();
  return (
    <article className="overflow-hidden rounded-[18px] border border-white/12 bg-surface">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={media.secureUrl}
        loading="lazy"
        alt={media.altText}
        className="aspect-[4/3] w-full bg-surface-2 object-cover"
      />
      <div className="p-4">
        <div className="mb-3 flex justify-between gap-3 text-xs font-bold text-muted">
          <span>{media.folder}</span>
          <span>{media._count.profiles} usage(s)</span>
        </div>
        <label className="text-xs font-bold text-muted">Alternative text</label>
        <input
          value={altText}
          onChange={(event) => setAltText(event.target.value)}
          className="mt-1 min-h-10 w-full rounded-lg border border-white/12 bg-surface-2 px-3"
        />
        <label className="mt-3 block text-xs font-bold text-muted">Title</label>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="mt-1 min-h-10 w-full rounded-lg border border-white/12 bg-surface-2 px-3"
        />
        <button
          disabled={pending || altText.trim().length < 3}
          onClick={() =>
            run(
              () => request(`/admin/media/${media.id}`, "PATCH", { altText, title }),
              "Media metadata saved.",
            )
          }
          className="mt-4 min-h-10 w-full rounded-lg bg-brand text-sm font-bold disabled:opacity-50"
        >
          Save metadata
        </button>
        {media.folder === "banners" ? (
          <button type="button" disabled={pending} className="mt-2 min-h-10 w-full rounded-lg border border-white/15 text-sm"
            onClick={() => run(() => request("/admin/settings/home-banner", "PUT",
              { value: { imageUrl: media.secureUrl }, isPublic: true }), "Homepage banner updated.")}>
            Use as homepage banner
          </button>
        ) : null}
        <button type="button" disabled={pending || media._count.profiles > 0}
          className="mt-2 min-h-10 w-full rounded-lg border border-white/15 text-sm text-brand disabled:opacity-50"
          onClick={() => setConfirmDelete(true)}>
          Delete image
        </button>
        <ConfirmationModal open={confirmDelete} title="Delete image?"
          message={`Are you sure you want to delete ${media.altText || media.title || "this image"}?`}
          confirmLabel="Delete image" pending={pending} onCancel={() => setConfirmDelete(false)}
          onConfirm={() => { setConfirmDelete(false); run(() => request(`/admin/media/${media.id}`, "DELETE"), "Image deleted."); }} />
        <Notice message={message} />
      </div>
    </article>
  );
}

function MediaModule({ data }: { data: unknown }) {
  const media = Array.isArray(data) ? (data as Media[]) : [];
  const { pending, message, run } = useAction();
  return (
    <section className="mt-10">
      <div className="mb-5 flex items-end justify-between">
        <h2 className="text-xl font-bold">{media.length} media assets</h2>
        <p className="text-sm text-muted">Source and usage metadata are retained</p>
      </div>
      <form className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-white/10 bg-surface p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const files = form.getAll("file").filter((file): file is File => file instanceof File && file.size > 0);
          run(async () => {
            for (const file of files) {
              const body = new FormData();
              body.set("file", file);
              body.set("altText", String(form.get("altText")));
              body.set("kind", String(form.get("kind")));
              const response = await adminFetch("/admin/media/upload", { method: "POST", body });
              if (!response.ok) {
                const payload = await response.json().catch(() => null) as { message?: string } | null;
                throw new Error(payload?.message || `Upload failed (${response.status})`);
              }
            }
          }, "Images uploaded.");
        }}>
        <label className="grid gap-1 text-sm">Images
          <input name="file" type="file" accept="image/jpeg,image/png,image/webp" multiple required />
        </label>
        <label className="grid gap-1 text-sm">Alt text
          <input name="altText" className="rounded border border-white/10 bg-surface-2 p-2" required />
        </label>
        <label className="grid gap-1 text-sm">Use
          <select name="kind" className="rounded border border-white/10 bg-surface-2 p-2">
            <option value="image">Private admin media</option>
            <option value="banner">Public banner</option>
          </select>
        </label>
        <button className="rounded bg-brand px-4 py-2 text-white" disabled={pending}>
          {pending ? "Uploading" : "Upload images"}
        </button>
        <p role="status" className="w-full text-sm text-muted">{message}</p>
      </form>
      {media.length ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {media.map((item) => (
            <MediaCard key={item.id} media={item} />
          ))}
        </div>
      ) : (
        <Empty>
          No media assets yet. The source importer adds authorized images automatically.
        </Empty>
      )}
    </section>
  );
}

function LocationsModule({ data }: { data: unknown }) {
  const states = Array.isArray(data) ? data as State[] : [];
  const { pending, message, run } = useAction();
  const [tab, setTab] = useState<"states" | "cities">("cities");
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<City | null>(null);
  const query = search.trim().toLocaleLowerCase();
  const isCity = tab === "cities";
  const cityCount = states.reduce((total, state) => total + state.cities.length, 0);
  const rows = isCity
    ? states.flatMap((state) => state.cities.map((city) => ({ state, city, name: city.name })))
        .sort((left, right) => left.name.localeCompare(right.name) || left.state.name.localeCompare(right.state.name))
    : states.map((state) => ({ state, city: null, name: state.name }));
  const filtered = rows.filter(({ state, city, name }) => {
    const active = state.isPublished && (city?.isPublished ?? true);
    return (!isCity || !stateFilter || state.id === stateFilter)
      && (!query || name.toLocaleLowerCase().includes(query) || state.name.toLocaleLowerCase().includes(query))
      && (status === "all" || (status === "active" && active)
        || (status === "inactive" && !active) || (status === "requested" && Boolean(city?.requestedAt)));
  });
  const perPage = 12;
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const current = Math.min(page, pages);
  const start = (current - 1) * perPage;
  const field = "min-h-11 w-full min-w-0 rounded-lg border border-[var(--theme-outline)] bg-surface px-3 text-sm";
  const action = "inline-flex min-h-10 items-center rounded-lg border px-2.5 text-xs font-semibold sm:px-3 sm:text-sm disabled:opacity-50";

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => request("/admin/locations/cities", "POST", {
      stateId: form.get("stateId"), name: form.get("name"), isPublished: true,
    }), "City created.");
  }

  return (
    <section className="mt-6 min-w-0 space-y-5 sm:mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--theme-outline)]">
        <div className="flex gap-1" aria-label="Location view">
          {(["states", "cities"] as const).map((view) => (
            <button key={view} type="button" aria-pressed={tab === view}
              className={`min-h-12 border-b-2 px-4 text-sm font-bold capitalize sm:px-6 sm:text-base ${tab === view ? "border-brand text-brand" : "border-transparent text-muted"}`}
              onClick={() => { setTab(view); setSearch(""); setStatus("all"); setPage(1); setEditing(null); }}>
              {view === "states" ? "States" : "Cities"}
            </button>
          ))}
        </div>
        <span className="pb-3 text-xs text-muted sm:text-sm">{states.length} regions ? {cityCount.toLocaleString()} cities</span>
      </div>

      <div className={`grid gap-3 ${isCity ? "sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]" : "sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"}`}>
        <input type="search" aria-label={isCity ? "Search cities" : "Search states"} placeholder={isCity ? "Search cities or states" : "Search states and territories"}
          value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className={field} />
        {isCity && (
          <select aria-label="Filter by state" value={stateFilter} onChange={(event) => { setStateFilter(event.target.value); setPage(1); }} className={field}>
            <option value="">All states</option>
            {states.map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}
          </select>
        )}
        <select aria-label="Filter by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className={field}>
          <option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
          {isCity && <option value="requested">Pending requests</option>}
        </select>
      </div>

      <div aria-live="polite"><Notice message={message} /></div>
      <div className="overflow-hidden rounded-xl border border-[var(--theme-outline)] bg-surface">
        <table className="w-full text-left text-xs sm:text-sm" style={{ minWidth: 0 }}>
          <thead>
            <tr><th scope="col">{isCity ? "City" : "State / territory"}</th>
              {isCity && <th scope="col" className="hidden sm:table-cell">State</th>}
              <th scope="col">Status</th><th scope="col">Action</th></tr>
          </thead>
          <tbody>
            {filtered.slice(start, start + perPage).map(({ state, city, name }) => {
              const active = state.isPublished && (city?.isPublished ?? true);
              const enabled = city?.isPublished ?? state.isPublished;
              const badge = city?.requestedAt ? "Pending" : active ? "Active" : "Inactive";
              const colors = badge === "Pending" ? "bg-amber-100 text-amber-950" : active ? "bg-emerald-100 text-emerald-950" : "bg-slate-200 text-slate-800";
              const count = city?._count ?? state.cities.reduce((sum, item) => ({
                profiles: sum.profiles + item._count.profiles, users: sum.users + (item._count.users ?? 0),
              }), { profiles: 0, users: 0 });
              return (
                <tr key={city?.id ?? state.id}>
                  <td className="break-words">
                    <p className="font-semibold">{name}</p>
                    {city && <p className="text-xs text-muted sm:hidden">{state.name}</p>}
                    {!city && <p className="text-xs text-muted">{state.type} ? {state.cities.length} cities</p>}
                    <p className="mt-0.5 text-xs text-muted">{count.profiles} posts ? {count.users ?? 0} users</p>
                  </td>
                  {city && <td className="hidden text-muted sm:table-cell">{state.name}</td>}
                  <td>
                    <span className={`inline-flex rounded-md px-2 py-1 font-semibold ${colors}`}>{badge}</span>
                    {city && enabled && !state.isPublished && <p className="mt-1 text-xs text-muted">State inactive</p>}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={pending}
                        className={`${action} ${enabled ? "border-[var(--theme-outline)]" : "border-brand/60 text-brand"}`}
                        onClick={() => run(() => request(city ? `/admin/locations/cities/${city.id}` : `/admin/locations/states/${state.id}`, "PATCH", {
                          isPublished: !enabled,
                        }), city?.requestedAt ? "City approved." : enabled ? "Location deactivated." : "Location activated.")}>
                        {city?.requestedAt ? "Approve" : enabled ? "Deactivate" : "Activate"}
                      </button>
                      {city?.source === "CUSTOM" && <button type="button" className={`${action} border-[var(--theme-outline)]`} onClick={() => setEditing(city)}>Edit</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!filtered.length && <tr><td colSpan={isCity ? 4 : 3} className="text-center text-muted">No matching {tab}.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted">{filtered.length ? `Showing ${start + 1}?${Math.min(start + perPage, filtered.length)} of ${filtered.length.toLocaleString()} ${tab}` : `0 ${tab}`}</p>
        {pages > 1 && (
          <nav aria-label="Locations pagination" className="flex items-center gap-2">
            <button type="button" className={`${action} border-[var(--theme-outline)]`} disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
            <span className="whitespace-nowrap text-muted">{current} / {pages}</span>
            <button type="button" className={`${action} border-[var(--theme-outline)]`} disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
          </nav>
        )}
      </div>

      {editing && (
        <form key={editing.id} className="space-y-3 rounded-xl border border-[var(--theme-outline)] bg-surface p-4" onSubmit={(event) => {
          event.preventDefault();
          const name = new FormData(event.currentTarget).get("name");
          run(() => request(`/admin/locations/cities/${editing.id}`, "PATCH", { name }), "City updated.");
        }}>
          <h2 className="font-bold">Edit city</h2>
          <input name="name" aria-label="City name" required minLength={2} maxLength={100} defaultValue={editing.name} className={field} />
          <div className="flex gap-2">
            <button disabled={pending} className={`${action} border-brand text-brand`}>Save city</button>
            <button type="button" className={`${action} border-[var(--theme-outline)]`} onClick={() => setEditing(null)}>Close</button>
          </div>
        </form>
      )}

      {isCity && (
        <details className="rounded-xl border border-[var(--theme-outline)] bg-surface p-4">
          <summary className="cursor-pointer font-bold">Add city</summary>
          <form id="add-location" onSubmit={create} className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <select required name="stateId" aria-label="Choose state" className={field}>
              <option value="">Choose state</option>
              {states.map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}
            </select>
            <input required minLength={2} maxLength={100} name="name" aria-label="New city name" placeholder="City name" className={field} />
            <button disabled={pending} className="min-h-11 rounded-lg bg-brand px-4 font-bold text-white disabled:opacity-50">Add and publish</button>
          </form>
        </details>
      )}
    </section>
  );
}

function SeoModule({ data }: { data: unknown }) {
  const seo = (data ?? { metadata: [], missingAlt: [], redirects: [] }) as SeoData;
  return (
    <div className="mt-10 space-y-8">
      <Link href="/pages" className="inline-flex min-h-11 items-center rounded-lg bg-brand px-4 font-semibold text-white">Manage page SEO</Link>
      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Metadata records" value={seo.metadata.length} />
        <Metric label="Missing alt text" value={seo.missingAlt.length} />
        <Metric label="Redirects" value={seo.redirects.length} />
      </div>
      <section>
        <h2 className="mb-4 text-xl font-bold">Recent metadata</h2>
        {seo.metadata.length ? (
          <div className="overflow-x-auto rounded-[18px] border border-white/12">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="p-4">Entity</th>
                  <th className="p-4">SEO title</th>
                  <th className="p-4">Description</th>
                </tr>
              </thead>
              <tbody>
                {seo.metadata.map((item) => (
                  <tr key={item.id} className="border-t border-white/10">
                    <td className="p-4 font-bold">{item.entityType}</td>
                    <td className="p-4">{item.seoTitle}</td>
                    <td className="max-w-xl p-4 text-muted">{item.metaDescription}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Imported profiles automatically create SEO metadata.</Empty>
        )}
      </section>
    </div>
  );
}

function LeadsModule({ data }: { data: unknown }) {
  const payload = (data ?? {}) as { leads?: Lead[]; reports?: Report[] };
  const { pending, message, run } = useAction();
  return (
    <div className="mt-10 grid gap-8 xl:grid-cols-2">
      <section>
        <h2 className="mb-4 text-xl font-bold">Enquiries ({payload.leads?.length ?? 0})</h2>
        <div className="space-y-3">
          {payload.leads?.map((lead) => (
            <article key={lead.id} className="rounded-[18px] border border-white/12 bg-surface p-5">
              <div className="flex justify-between gap-3">
                <h3 className="font-bold">{lead.name}</h3>
                <select
                  disabled={pending}
                  value={lead.status}
                  onChange={(event) =>
                    run(
                      () =>
                        request(`/admin/leads/${lead.id}`, "PATCH", { status: event.target.value }),
                      "Lead status updated.",
                    )
                  }
                  className="rounded-lg border border-white/12 bg-surface-2 px-2 text-sm"
                >
                  {["NEW", "CONTACTED", "QUALIFIED", "CLOSED", "SPAM"].map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </div>
              <p className="mt-3 text-sm leading-6 text-muted">{lead.message}</p>
            </article>
          ))}
          {!payload.leads?.length ? <Empty>No enquiries.</Empty> : null}
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-xl font-bold">Safety reports ({payload.reports?.length ?? 0})</h2>
        <div className="space-y-3">
          {payload.reports?.map((report) => (
            <article
              key={report.id}
              className="rounded-[18px] border border-white/12 bg-surface p-5"
            >
              <div className="flex justify-between gap-3">
                <h3 className="font-bold">{report.reason}</h3>
                <select
                  disabled={pending}
                  value={report.status}
                  onChange={(event) =>
                    run(
                      () =>
                        request(`/admin/content-reports/${report.id}`, "PATCH", {
                          status: event.target.value,
                        }),
                      "Report status updated.",
                    )
                  }
                  className="rounded-lg border border-white/12 bg-surface-2 px-2 text-sm"
                >
                  {["OPEN", "TRIAGED", "ACTIONED", "DISMISSED"].map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </div>
              <p className="mt-3 text-sm leading-6 text-muted">{report.details}</p>
            </article>
          ))}
          {!payload.reports?.length ? <Empty>No open reports.</Empty> : null}
        </div>
      </section>
      <Notice message={message} />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[18px] border border-white/12 bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-3xl font-bold">{value}</p>
    </div>
  );
}

function AnalyticsModule({ data }: { data: unknown }) {
  const analytics = (data ?? { total: 0, byType: [] }) as Analytics;
  return (
    <section className="mt-10">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Events · 30 days" value={analytics.total} />
        {analytics.byType.slice(0, 7).map((item) => (
          <Metric key={item.type} label={item.type.replaceAll("_", " ")} value={item._count._all} />
        ))}
      </div>
      {!analytics.total ? <Empty>No analytics events recorded yet.</Empty> : null}
    </section>
  );
}

function SettingEditor({ setting }: { setting: Setting }) {
  const [value, setValue] = useState(JSON.stringify(setting.value, null, 2));
  const [isPublic, setIsPublic] = useState(setting.isPublic);
  const { pending, message, run } = useAction();
  return (
    <article className="rounded-[18px] border border-white/12 bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">{setting.key}</h2>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(event) => setIsPublic(event.target.checked)}
          />{" "}
          Public
        </label>
      </div>
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="mt-4 min-h-40 w-full rounded-xl border border-white/12 bg-surface-2 p-3 font-mono text-sm"
      />
      <button
        disabled={pending}
        onClick={() =>
          run(
            async () =>
              request(`/admin/settings/${setting.key}`, "PUT", {
                value: JSON.parse(value) as unknown,
                isPublic,
              }),
            "Setting saved.",
          )
        }
        className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-bold disabled:opacity-50"
      >
        Save setting
      </button>
      <Notice message={message} />
    </article>
  );
}

function SettingsModule({ data }: { data: unknown }) {
  const settings = Array.isArray(data) ? (data as Setting[]) : [];
  return (
    <section className="mt-10">
      {settings.length ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {settings.map((setting) => (
            <SettingEditor key={setting.id} setting={setting} />
          ))}
        </div>
      ) : (
        <Empty>No settings found. Run the database seed once.</Empty>
      )}
    </section>
  );
}

function UsersModule({ data }: { data: unknown }) {
  const users = Array.isArray(data) ? (data as AdvertiserUser[]) : [];
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const filtered = users.filter((user) =>
    (!status || user.accountStatus === status) &&
    [user.displayName, user.email, user.mobile || ""].join(" ").toLowerCase().includes(search.toLowerCase()));
  const rows = filtered.slice((page - 1) * 10, page * 10);
  const stats = [
    ["Registered users", users.length],
    ["Email verified", users.filter((user) => user.emailVerifiedAt).length],
    ["Pending verification", users.filter((user) => !user.emailVerifiedAt).length],
    ["Blocked users", users.filter((user) => user.accountStatus === "BLOCKED").length],
  ] as const;
  return <section className="mt-6">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(([label, value]) => <article key={label} className="rounded-xl border border-white/10 bg-surface p-5">
        <p className="text-sm text-muted">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p>
      </article>)}
    </div>
    <div className="my-5 flex flex-wrap gap-3 rounded-xl border border-white/10 bg-surface p-4">
      <input aria-label="Search users" value={search} placeholder="Search by name, email or phone"
        onChange={(event) => { setSearch(event.target.value); setPage(1); }}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-white/10 bg-surface-2 px-3" />
      <select aria-label="Account status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}
        className="rounded-lg border border-white/10 bg-surface-2 px-3">
        <option value="">All statuses</option><option value="ACTIVE">Active</option>
        <option value="UNVERIFIED">Unverified</option><option value="BLOCKED">Blocked</option>
      </select>
    </div>
    <div className="overflow-x-auto rounded-xl border border-white/10 bg-surface">
      <table className="w-full text-left text-sm"><thead><tr>
        <th>User</th><th>Email</th><th>Roles</th><th>Status</th><th>Verification</th><th>Registered</th><th>Posts</th><th>Last login</th>
      </tr></thead><tbody>
        {rows.map((user) => <tr key={user.id}>
          <td><strong>{user.displayName}</strong><p className="text-xs text-muted">{user.mobile}</p></td>
          <td>{user.email}</td><td>{user.roles.map(({ role }) => role.name).join(", ")}</td>
          <td>{user.accountStatus}</td><td>{user.emailVerifiedAt ? "Email verified" : "Pending"}</td>
          <td>{new Date(user.createdAt).toLocaleDateString()}</td><td>{user.profiles.length}</td>
          <td>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Never"}</td>
        </tr>)}
      </tbody></table>
      {!rows.length ? <p className="p-6 text-center text-muted">No matching users.</p> : null}
    </div>
    <div className="mt-4 flex items-center justify-between gap-3 text-sm">
      <p>{filtered.length} matching users</p><div className="flex items-center gap-3">
        <button disabled={page === 1} onClick={() => setPage(page - 1)} className="rounded border border-white/15 px-3 py-2 disabled:opacity-40">Previous</button>
        <span>Page {page}</span>
        <button disabled={page * 10 >= filtered.length} onClick={() => setPage(page + 1)} className="rounded border border-white/15 px-3 py-2 disabled:opacity-40">Next</button>
      </div>
    </div>
  </section>;
}

type CategoryItem = { id: string; name: string; slug: string; isPublished: boolean; parentId?: string | null };

function CategoriesModule({ data, view, initialParent }: { data: unknown; view?: string; initialParent?: string }) {
  const categories = Array.isArray(data) ? (data as CategoryItem[]) : [];
  const parents = categories.filter((category) => !category.parentId);
  const { pending, message, run } = useAction();
  const [editingId, setEditingId] = useState<string>();
  const subcategories = categories.filter((category) => category.parentId);
  const parentNames = new Map(parents.map((category) => [category.id, category.name]));
  const defaultParent = initialParent && parentNames.has(initialParent) ? initialParent : "";
  const [parentId, setParentId] = useState(defaultParent);
  const [editForm, setEditForm] = useState(false);
  const subForm = editingId ? Boolean(parentId) : view === "new-subcategory";
  const showForm = editForm || view === "new" || view === "new-subcategory";
  const subList = view === "subcategories" || view === "new-subcategory";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [manualSlug, setManualSlug] = useState(false);
  const [active, setActive] = useState(true);
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<CategoryItem>();
  const query = search.trim().toLowerCase();
  const matches = (category: CategoryItem) =>
    category.name.toLowerCase().includes(query) || category.slug.toLowerCase().includes(query);
  const field = "mt-2 min-h-11 w-full rounded-lg border border-[var(--theme-outline)] bg-surface-2 px-3";

  const reset = () => {
    setEditingId(undefined);
    setParentId(defaultParent);
    setEditForm(false);
    setName("");
    setSlug("");
    setManualSlug(false);
    setActive(true);
  };

  const groups = parents.flatMap((parent, index) => {
    const children = categories.filter((category) => category.parentId === parent.id);
    const visibleChildren = matches(parent) ? children : children.filter(matches);
    if (!matches(parent) && !visibleChildren.length) return [];
    return [{ parent, children, visibleChildren, index }];
  });
  const filteredSubcategories = subcategories.filter(matches);
  const pageCount = Math.max(1, Math.ceil(filteredSubcategories.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const activeCount = categories.filter((category) => category.isPublished).length;
  const tabClass = (selected: boolean) => "inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--theme-outline)] px-3 py-2.5 text-sm font-bold " +
    (selected ? "bg-red-700 text-white" : "bg-surface-2 hover:bg-brand/10");

  const stats = [
    { label: "Total Categories", count: parents.length, Icon: Folder, color: "bg-brand/10 text-brand" },
    { label: "Total Subcategories", count: subcategories.length, Icon: GitFork, color: "bg-violet-500/15 text-violet-700 [[data-theme=dark]_&]:text-violet-300" },
    { label: "Active Items", count: activeCount, Icon: CheckCircle2, color: "bg-emerald-500/15 text-emerald-700 [[data-theme=dark]_&]:text-emerald-300" },
    { label: "Inactive Items", count: categories.length - activeCount, Icon: CircleMinus, color: "bg-brand/10 text-brand" },
  ];

  function edit(category: CategoryItem) {
    setEditForm(true);
    setEditingId(category.id);
    setParentId(category.parentId ?? "");
    setName(category.name);
    setSlug(category.slug);
    setManualSlug(true);
    setActive(category.isPublished);
    requestAnimationFrame(() => document.getElementById("category-name")?.focus());
  }

  return (
    <section id="category-list" className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-muted">
        <Link href="/dashboard">Dashboard</Link><span aria-hidden="true">?</span><span>Categories</span>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-start gap-3">
          <Layers className="mt-1 shrink-0 text-brand" size={36} />
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{showForm ? "Categories & Subcategories" : subList ? "All Subcategories" : "All Categories"}</h1>
            <p className="mt-1 text-sm text-muted">Create, manage and organize categories and subcategories for Post Ad.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/categories?view=new" className={tabClass(true)}><Folder size={18} />Add Category</Link>
          <Link href={showForm ? "/categories?view=new-subcategory" : "/categories?view=subcategories"} className={tabClass(showForm)}><GitFork size={18} />{showForm ? "Add Subcategory" : "Manage Subcategories"}</Link>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(({ label, count, Icon, color }) => (
            <div key={label} className="flex items-center gap-3 rounded-xl border border-[var(--theme-outline)] bg-surface p-3 shadow-sm">
              <Icon size={38} className={"shrink-0 rounded-lg p-2 " + color} />
              <div><dt className="text-xs text-muted">{label}</dt><dd className="text-xl font-bold">{count}</dd></div>
            </div>
          ))}
      </dl>
      <Notice message={message} />
      <div className={"grid items-start gap-4 " + (showForm ? "xl:grid-cols-[minmax(270px,0.85fr)_minmax(0,2fr)]" : "")}>
        {showForm && <form id="category-form" className="scroll-mt-24 overflow-hidden rounded-xl border border-[var(--theme-outline)] bg-surface shadow-sm"
          onSubmit={(event) => {
            event.preventDefault();
            run(async () => {
              const path = editingId ? "/admin/categories/" + editingId : "/admin/categories";
              await request(path, editingId ? "PATCH" : "POST", {
                name: name.trim(), slug: slug.trim(), isPublished: active, ...(!editingId && subForm ? { parentId } : {}),
              });
              reset();
            }, editingId ? "Category saved." : parentId ? "Subcategory added." : "Category added.");
          }}>
          <h2 className="bg-red-700 px-5 py-4 text-lg font-bold text-white">
            {editingId ? (subForm ? "Edit Subcategory" : "Edit Category") : (subForm ? "Add New Subcategory" : "Add New Category")}
          </h2>
          <div className="space-y-4 p-5">
            {!editingId && <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1">
              <Link href="/categories?view=new" className={tabClass(!subForm)}>Category</Link>
              <Link href="/categories?view=new-subcategory" className={tabClass(subForm)}>Subcategory</Link>
            </div>}
            <label className="block text-sm font-bold">
              {subForm ? "Subcategory Name" : "Category Name"} <span className="text-brand">*</span>
              <input id="category-name" required minLength={2} maxLength={100} value={name} className={field} placeholder={subForm ? "Enter subcategory name" : "Enter category name"}
                onChange={(event) => {
                  const value = event.target.value;
                  setName(value);
                  if (!manualSlug) setSlug(value.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "")
                    .replace(/[^a-z0-9]+/g, "-").slice(0, 100).replace(/^-+|-+$/g, ""));
                }} />
            </label>
            <label className="block text-sm font-bold">
              Slug <span className="text-brand">*</span>
              <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} value={slug} className={field} placeholder={subForm ? "subcategory-slug" : "category-slug"}
                onChange={(event) => { setManualSlug(true); setSlug(event.target.value); }} />
              <span className="mt-2 block text-xs font-normal text-muted">URL-friendly name, e.g. category-name</span>
            </label>
            {subForm && <label className="block text-sm font-bold">
              Parent Category <span className="text-brand">*</span>
              <select required value={parentId} disabled={Boolean(editingId)} className={field} onChange={(event) => setParentId(event.target.value)}>
                <option value="">Select parent category</option>
                {parents.map((parent) => <option key={parent.id} value={parent.id}>{parent.name}</option>)}
              </select>
            </label>}
            <fieldset>
              <legend className="text-sm font-bold">Status</legend>
              <div className="mt-2 flex flex-wrap gap-5 text-sm">
                <label className="flex items-center gap-2"><input type="radio" name="category-status" checked={active} onChange={() => setActive(true)} className="accent-red-700" />Active</label>
                <label className="flex items-center gap-2"><input type="radio" name="category-status" checked={!active} onChange={() => setActive(false)} className="accent-red-700" />Inactive</label>
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-2 border-t border-[var(--theme-outline)] pt-4">
              <button disabled={pending} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-700 px-3 py-3 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50">
                <Save size={17} />{editingId ? "Save Changes" : subForm ? "Save Subcategory" : "Save Category"}
              </button>
              <button type="button" className={tabClass(false)} onClick={reset} disabled={pending}>
                <RotateCcw size={16} />{editingId ? "Cancel" : "Reset"}
              </button>
            </div>
          </div>
        </form>}
        <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--theme-outline)] bg-surface shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <nav aria-label="Category lists" className="flex flex-wrap gap-2">
              <Link href={showForm ? "/categories?view=new" : "/categories"} aria-current={!subList ? "page" : undefined} className={tabClass(!subList)}><Folder size={17} />All Categories ({parents.length})</Link>
              <Link href={showForm ? "/categories?view=new-subcategory" : "/categories?view=subcategories"} aria-current={subList ? "page" : undefined} className={tabClass(subList)}><GitFork size={17} />All Subcategories ({subcategories.length})</Link>
            </nav>
            <label className="flex items-center gap-2 rounded-lg border border-[var(--theme-outline)] bg-surface-2 px-3 text-muted">
              <Search size={17} />
              <input type="search" aria-label="Search categories" placeholder="Search name or slug?" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="min-h-10 max-w-full bg-transparent text-sm text-paper" />
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[590px] text-left text-sm">
              <thead className="bg-surface-2"><tr>{["#", subList ? "Subcategory Name" : "Category Name", "Slug", showForm && !subList ? "Type" : "Parent Category", "Status", "Actions"].map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
              <tbody>
                {(subList
                  ? filteredSubcategories.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((category, index) => ({
                    category, index: (currentPage - 1) * pageSize + index + 1, childCount: 0, expanded: false,
                  }))
                  : groups.flatMap(({ parent, children, visibleChildren, index }) => {
                    const expanded = Boolean(query) || !collapsed.includes(parent.id);
                    return [parent, ...(expanded ? visibleChildren : [])].map((category) => ({
                      category, index: category.parentId ? null : index + 1, childCount: children.length, expanded,
                    }));
                  })).map(({ category, index, childCount, expanded }) => (
                    <tr key={category.id}>
                      <td>{index}</td>
                      <td>
                        {subList ? <span className="flex items-center gap-2 font-semibold"><GitFork size={17} className="shrink-0 text-violet-600 [[data-theme=dark]_&]:text-violet-300" />{category.name}</span> : category.parentId ? <span className="ml-2 border-l border-[var(--theme-outline)] pl-3 text-muted">{category.name}</span> : (
                          <div className="flex items-center gap-2 font-bold">
                            <Folder size={18} className="shrink-0 text-brand" />{category.name}
                            {childCount > 0 && !query && <button type="button" className="rounded p-1 hover:bg-surface-2" aria-label={"Toggle subcategories for " + category.name} aria-expanded={expanded}
                              onClick={() => setCollapsed((ids) => expanded ? [...ids, category.id] : ids.filter((id) => id !== category.id))}>
                              <ChevronDown size={15} className={expanded ? "" : "-rotate-90"} />
                            </button>}
                          </div>
                        )}
                      </td>
                      <td className="break-all text-muted">{category.slug}</td>
                      <td>{showForm && !subList ? <span className={"whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold " + (category.parentId ? "bg-violet-500/15 text-violet-700 [[data-theme=dark]_&]:text-violet-300" : "bg-brand/10 text-brand")}>{category.parentId ? "Subcategory" : "Category"}</span> : category.parentId ? <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-semibold text-brand">{parentNames.get(category.parentId) ?? "?"}</span> : "?"}</td>
                      <td><span className={"whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold " + (category.isPublished ? "bg-emerald-500/15 text-emerald-700 [[data-theme=dark]_&]:text-emerald-300" : "bg-surface-2 text-muted")}>{category.isPublished ? "? Active" : "Inactive"}</span></td>
                      <td>
                        <div className="flex items-center gap-1">
                          <button type="button" disabled={pending} onClick={() => edit(category)} title="Edit" aria-label={"Edit " + category.name} className="rounded p-1.5 hover:bg-surface-2"><Pencil size={16} /></button>
                          {!category.parentId && <Link href={"/categories?view=new-subcategory&parent=" + encodeURIComponent(category.id)} title="Add subcategory" aria-label={"Add subcategory to " + category.name} className="inline-flex items-center gap-1 whitespace-nowrap rounded p-1.5 hover:bg-surface-2">
                            <GitFork size={16} />{!showForm && <span className="text-xs">Subcategories ({childCount})</span>}
                          </Link>}
                          <button type="button" disabled={pending} onClick={() => setDeleting(category)} title="Delete" aria-label={"Delete " + category.name} className="rounded p-1.5 text-brand hover:bg-surface-2"><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                ))}
              </tbody>
            </table>
            {!(subList ? filteredSubcategories.length : groups.length) && <p className="p-5 text-center text-sm text-muted">{query ? "No matching categories." : "No categories yet."}</p>}
          </div>
          {subList && filteredSubcategories.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
            <label className="flex items-center gap-2">Show
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="rounded-lg border border-[var(--theme-outline)] bg-surface-2 px-2 py-1">
                {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
              </select> entries
            </label>
            <div className="flex items-center gap-2">
              <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="rounded border border-[var(--theme-outline)] px-3 py-1.5 disabled:opacity-40">Previous</button>
              <span>Page {currentPage} of {pageCount}</span>
              <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} className="rounded border border-[var(--theme-outline)] px-3 py-1.5 disabled:opacity-40">Next</button>
            </div>
          </div>}
        </div>
      </div>
      <ConfirmationModal open={Boolean(deleting)} title="Delete category?"
        message={`Remove ${deleting?.name ?? "this category"} from the category list? Any subcategories will also be removed. Existing posts will be kept.`}
        confirmLabel="Delete" pending={pending} onCancel={() => setDeleting(undefined)}
        onConfirm={() => {
          if (!deleting) return;
          const id = deleting.id;
          setDeleting(undefined);
          run(async () => {
            await request("/admin/categories/" + id, "DELETE");
            if (editingId === id) reset();
          }, "Category deleted.");
        }} />
    </section>
  );
}

const emptyBlog: BlogRow = {
  title: "",
  slug: "",
  excerpt: "",
  content: { body: "" },
  authorName: "Ourly Bookings",
  status: "DRAFT",
};

function BlogEditor({ post }: { post: BlogRow }) {
  const [title, setTitle] = useState(post.title);
  const [slug, setSlug] = useState(post.slug);
  const [excerpt, setExcerpt] = useState(post.excerpt);
  const [content, setContent] = useState(typeof post.content === "string" ? post.content : post.content.body ?? "");
  const [authorName, setAuthorName] = useState(post.authorName);
  const [status, setStatus] = useState(post.status);
  const [seoTitle, setSeoTitle] = useState(post.seo?.seoTitle ?? post.title);
  const [metaDescription, setMetaDescription] = useState(post.seo?.metaDescription ?? post.excerpt);
  const [focusKeyword, setFocusKeyword] = useState(post.seo?.focusKeyword ?? "");
  const { pending, message, run } = useAction();
  const payload = { title, slug, excerpt, content, authorName, status, seoTitle, metaDescription, focusKeyword: focusKeyword || undefined };
  return (
    <article className="rounded-[18px] border border-white/12 bg-surface p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-bold">Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3" /></label>
        <label className="text-sm font-bold">Slug<input value={slug} onChange={(e) => setSlug(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3" /></label>
        <label className="text-sm font-bold sm:col-span-2">Excerpt<textarea value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className="mt-2 min-h-24 w-full rounded-xl border border-white/12 bg-surface-2 p-3" /></label>
        <label className="text-sm font-bold sm:col-span-2">Article content<textarea value={content} onChange={(e) => setContent(e.target.value)} className="mt-2 min-h-64 w-full rounded-xl border border-white/12 bg-surface-2 p-3" /></label>
        <label className="text-sm font-bold">Author<input value={authorName} onChange={(e) => setAuthorName(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3" /></label>
        <label className="text-sm font-bold">Status<select value={status} onChange={(e) => setStatus(e.target.value as BlogRow["status"])} className="mt-2 min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3"><option>DRAFT</option><option>PUBLISHED</option><option>ARCHIVED</option></select></label>
        <label className="text-sm font-bold sm:col-span-2">SEO title<input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3" /></label>
        <label className="text-sm font-bold sm:col-span-2">Meta description<textarea value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} className="mt-2 min-h-24 w-full rounded-xl border border-white/12 bg-surface-2 p-3" /></label>
        <label className="text-sm font-bold sm:col-span-2">Focus keyword<input value={focusKeyword} onChange={(e) => setFocusKeyword(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/12 bg-surface-2 px-3" /></label>
      </div>
      <button disabled={pending} onClick={() => run(() => request(post.id ? `/admin/blog/${post.id}` : "/admin/blog", post.id ? "PATCH" : "POST", payload), post.id ? "Blog post saved." : "Blog post created.")} className="mt-5 rounded-xl bg-brand px-5 py-2.5 font-bold disabled:opacity-50">{post.id ? "Save blog & SEO" : "Create blog post"}</button>
      <Notice message={message} />
    </article>
  );
}

function BlogModule({ data, view, selectedId }: { data: unknown; view?: string; selectedId?: string }) {
  const posts = Array.isArray(data) ? (data as BlogRow[]) : [];
  return <BlogStudio key={`${view ?? "all"}:${selectedId ?? ""}`} posts={posts} view={view} selectedId={selectedId} />;
}

export function AdminModule({ module, initialData, blogView, blogId, categoryView, categoryParent }: { module: ModuleName; initialData: unknown; blogView?: string; blogId?: string; categoryView?: string; categoryParent?: string }) {
  if (initialData === null)
    return (
      <Empty>
        The API did not respond. Confirm PostgreSQL and the API on port 4000 are running, then
        reload.
      </Empty>
    );
  if (module === "profiles") return <ProfilesModule data={initialData} />;
  if (module === "users") return <UsersModule data={initialData} />;
  if (module === "categories") return <CategoriesModule key={(categoryView ?? "") + ":" + (categoryParent ?? "")} data={initialData} view={categoryView} initialParent={categoryParent} />;
  if (module === "blog") return <BlogModule data={initialData} view={blogView} selectedId={blogId} />;
  if (module === "media") return <MediaModule data={initialData} />;
  if (module === "locations") return <LocationsModule data={initialData} />;
  if (module === "seo") return <SeoModule data={initialData} />;
  if (module === "leads") return <LeadsModule data={initialData} />;
  if (module === "analytics") return <AnalyticsModule data={initialData} />;
  return <SettingsModule data={initialData} />;
}
