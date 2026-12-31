"use client";

import { profilePath } from "@/lib/profile-path";
import { AdvertiserWorkspaceAccount } from "./advertiser-workspace";
import { ConfirmationModal } from "./confirmation-modal";
import { ConfirmAction, PostTrash } from "./post-trash";

import { useSearchParams } from "next/navigation";

import Image from "next/image";
import { PhotoCropEditor } from "./photo-crop-editor";
import Link from "next/link";
import { redirect, useRouter } from "next/navigation";
import {
  BadgeIndianRupee,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  Crown,
  Eye,
  EyeOff,
  ArrowRight,
  Bell,
  CalendarDays,
  CircleCheck,
  Clock3,
  FileText,
  Layers,
  BarChart3,
  Search,
  Trash2,
  XCircle,
  MapPin,
  Pencil,
  Rocket,
  PlusCircle,
  QrCode,
  Sparkles,
  Upload,
  ImagePlus,
  Info,
  Save,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fetchIndiaLocations, IndiaAccountLocation, SearchableLocation } from "@/components/india-location-fields";
import { TurnstileWidget } from "@/components/turnstile-widget";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
function adMediaUrl(url: string) {
  if (!/^https?:\/\/localhost(?::\d+)?\/api\/v1\//.test(apiUrl)) return url;
  const match = url.match(/\/api\/v1\/public\/media\/([^/?#]+)(\?[^#]*)?/);
  return match ? `/api/ad-media/${match[1]}${match[2] || ""}` : url;
}
function AdPhoto({ src, alt, className, width, height }: { src: string; alt: string; className: string; width: number; height: number }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed) return <div className={`${className} grid place-items-center bg-black/20 p-2 text-center text-xs text-muted`}>Photo unavailable</div>;
  return <img src={adMediaUrl(src)} alt={alt} width={width} height={height} className={className}
    onError={() => setFailed(true)} />;
}
const supportWhatsapp = process.env.NEXT_PUBLIC_WHATSAPP?.replace(/\D/g, "");
const supportTelegram = process.env.NEXT_PUBLIC_TELEGRAM;
const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
const defaultPaymentQrUrl = process.env.NEXT_PUBLIC_PAYMENT_QR_URL || "/images/payment-qr.jpeg";
const defaultPaymentUpiId = process.env.NEXT_PUBLIC_PAYMENT_UPI_ID || "7317097363@pthdfc";
const defaultPaymentAccountName = process.env.NEXT_PUBLIC_PAYMENT_ACCOUNT_NAME || "Abhishek Kumar Pandey";

type User = { id: string; email: string; displayName?: string; roles: string[] };
type Area = { id: string; name: string; slug: string };
type City = { id: string; name: string; slug: string; areas: Area[] };
type State = { id: string; name: string; slug: string; code?: string; cities?: City[]; country?: Country };
type Country = { id: string; name: string; code: string; slug: string; states: State[] };
type Category = { id: string; name: string; slug: string; description?: string; imageUrl?: string };
type Service = { id: string; name: string; slug: string };
type DashboardData = {
  user: {
    id: string;
    displayName: string;
    email: string;
    mobile?: string;
    city?: { id: string; name: string; stateId: string } | null;
    emailVerifiedAt?: string;
    mobileVerifiedAt?: string;
    credits: number;
    createdAt: string;
  };
  counts: { active: number; expired: number; unpublished: number };
};
type Ad = {
  id: string;
  slug?: string;
  views?: number;
  promotionEndsAt?: string | null;
  createdAt?: string;
  publishedAt?: string | null;
  adTitle?: string;
  subcategory?: string;
  profileType?: "INDIVIDUAL" | "AGENCY";
  contactVisibility?: "PUBLIC" | "HIDDEN";
  displayName: string;
  age: number;
  gender?: string;
  ethnicity?: string;
  languages: string[];
  shortIntro: string;
  fullBio: string;
  nationality?: string;
  eyeColor?: string;
  hairColor?: string;
  weightKg?: number;
  heightCm?: number;
  bodyType?: string;
  bust?: string;
  attentionTo?: string;
  placeOfService?: string;
  availability?: string;
  availabilitySlots: string[];
  pricingNotes?: string;
  contactPhone?: string;
  contactWhatsapp?: string;
  contactTelegram?: string;
  contactEmail?: string;
  status: string;
  moderationStatus: string;
  paymentStatus: string;
  promotionPlan?: "PRIME" | "VIP" | "HIGHLIGHT";
  promotionAmount: number;
  promotionDurationDays: number;
  promotionWindow?: string;
  paymentProofMediaId?: string;
  paymentProofUrl?: string;
  paymentReference?: string;
  paymentSubmittedAt?: string;
  paymentVerifiedAt?: string;
  moderationMessage?: string;
  categories: { category: Category }[];
  services: { service: Service }[];
  locations: { city: City & { state: State & { country: Country } }; area?: Area }[];
  media: { mediaId: string; role: string; media: { secureUrl: string; altText: string; resourceType: string } }[];
};
type PlanId = "PRIME" | "VIP" | "HIGHLIGHT";
type PromotionPlan = { amount: number; durationDays: number; window: string };
const planCards = [
  { id: "PRIME", name: "Prime", icon: Sparkles },
  { id: "VIP", name: "VIP", icon: Crown },
  { id: "HIGHLIGHT", name: "Highlight", icon: BadgeIndianRupee },
] as const;
type AdOptions = { promotion?: {
  plans: Record<PlanId, PromotionPlan>;
  payment: { qrUrl: string; upiId: string; accountName: string };
}; countries: Country[]; categories: Category[]; subcategories?: (Category & { parentId: string })[]; services: Service[] };

const apiTimeoutMessage =
  "Backend response nahi de raha. Please kuch seconds baad dobara try karein.";

let advertiserRefresh: Promise<boolean> | undefined;

async function api<T>(path: string, options?: RequestInit, timeoutMs = 15_000, retry = true): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = options?.signal;
  const abortFromCaller = () => controller.abort();
  externalSignal?.addEventListener("abort", abortFromCaller, { once: true });

  let response: Response;
  let payload: (T & { message?: string | string[] }) | null;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      ...options,
      signal: controller.signal,
      credentials: "include",
      headers:
        options?.body instanceof FormData
          ? options.headers
          : { "content-type": "application/json", ...options?.headers },
    });
    payload = await response.json().catch(() => {
      if (controller.signal.aborted) throw new Error(apiTimeoutMessage);
      return null;
    }) as (T & { message?: string | string[] }) | null;
  } catch {
    if (controller.signal.aborted) throw new Error(apiTimeoutMessage);
    throw new Error("Backend API se connection nahi ho pa raha. Please dobara try karein.");
  } finally {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abortFromCaller);
  }
  if (response.status === 401 && retry && (path === "/auth/me" || path.startsWith("/advertiser/"))) {
    advertiserRefresh ??= fetch(`${apiUrl}/auth/refresh`, { method: "POST", credentials: "include" })
      .then((result) => result.ok).catch(() => false).finally(() => { advertiserRefresh = undefined; });
    if (await advertiserRefresh) return api<T>(path, options, timeoutMs, false);
  }
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join(", ") : payload?.message;
    if (response.status === 429) {
      const seconds = Number(response.headers.get("retry-after"));
      throw new Error(message && !message.includes("ThrottlerException")
        ? message
        : seconds > 0
          ? `Please wait ${seconds} seconds before trying again.`
          : "Too many login attempts. Please wait 5 minutes before trying again.");
    }
    if (response.status >= 500 && !message) {
      throw new Error("Backend service temporarily unavailable hai. Please dobara try karein.");
    }
    throw new Error(message || `Request failed (${response.status})`);
  }
  return payload as T;
}

export function AdvertiserPortal({ dashboard = false }: { dashboard?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = dashboard ? null : searchParams.get("edit");
  const [user, setUser] = useState<User | null>(null);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [ready, setReady] = useState(false);
  const [options, setOptions] = useState<AdOptions>({
    countries: [],
    categories: [],
    services: [],
  });
  const [ads, setAds] = useState<Ad[]>([]);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [optionsReady, setOptionsReady] = useState(false);
  const [busy, setBusy] = useState(false);
  // Keep an unsuccessfully submitted draft so a retry does not create duplicate ads.
  const pendingAdId = useRef<string | null>(null);

  const setWorkspaceAccount = useContext(AdvertiserWorkspaceAccount);
  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
    setAds([]);
    setDashboardData(null);
    window.dispatchEvent(new Event("ourly-advertiser-auth-change"));
  }, []);

  useEffect(() => {
    if (!setWorkspaceAccount) return;
    setWorkspaceAccount(user ? {
      name: dashboardData?.user.displayName || user.displayName || user.email.split("@")[0] || "Advertiser",
      verified: Boolean(dashboardData?.user.emailVerifiedAt),
      logout,
    } : null);
    return () => setWorkspaceAccount(null);
  }, [dashboardData, logout, setWorkspaceAccount, user]);

  const refreshAccount = async () => {
    const [nextAds, nextDashboard] = await Promise.all([
      api<Ad[]>("/advertiser/ads"),
      api<DashboardData>("/advertiser/dashboard"),
    ]);
    setAds(nextAds);
    setDashboardData(nextDashboard);
  };

  useEffect(() => {
    let active = true;

    if (!dashboard) void api<AdOptions>("/public/ad-options?locations=states", undefined, 30_000)
      .then((adOptions) => {
        if (!active) return;
        setOptions(adOptions);
        setOptionsReady(true);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : "API is unavailable");
        setOptionsReady(true);
      });

    void api<{ user: User }>("/auth/me", undefined, 5_000)
      .catch(() => null)
      .then((session) => {
        if (!active) return;
        setUser(session?.user ?? null);
        setReady(true);
        if (session) void refreshAccount().catch((error: unknown) => {
          if (active) setLoadError(error instanceof Error ? error.message : "Could not load dashboard");
        });
      });

    return () => {
      active = false;
    };
  }, [dashboard]);

  if (!ready) return <Panel>Loading advertiser account…</Panel>;
  if (user && loadError) {
    return (
      <Panel>
        <h2 className="text-2xl font-bold">Advertiser service unavailable</h2>
        <p className="mt-3 leading-7 text-muted">Backend API connection failed: {loadError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="brand-gradient mt-6 rounded-xl px-6 py-3 font-bold"
        >
          Retry
        </button>
      </Panel>
    );
  }
  if (!user) {
    if (!dashboard) redirect("/login");
    return (
      <AuthPanel
        onAuthenticated={(next) => {
          setUser(next);
          void refreshAccount();
        }}
      />
    );
  }


  async function trashPosts(targets: Ad[]) {
    const moved = new Set<string>();
    for (const ad of targets) {
      try {
        await api("/advertiser/ads/" + encodeURIComponent(ad.id), { method: "DELETE" });
        moved.add(ad.id);
      } catch (error) {
        if (targets.length === 1) throw error;
      }
    }
    if (moved.size) {
      setAds((current) => current.filter((ad) => !moved.has(ad.id)));
      window.dispatchEvent(new Event("ourly-trash-change"));
      await refreshAccount().catch(() => undefined);
    }
    if (moved.size !== targets.length) {
      throw new Error(moved.size + " of " + targets.length + " posts moved to Trash. Try again for the remaining posts.");
    }
    setMessage(moved.size === 1 ? "Advertisement moved to Trash." : moved.size + " posts moved to Trash.");
  }

  if (dashboard) {
    return (
      <Dashboard
        data={dashboardData}
        ads={ads}
        message={message}
        onLocationSaved={refreshAccount}
        onEdit={(ad) => router.push(`/post-ad?edit=${encodeURIComponent(ad.id)}`)}
        onDelete={async (ad) => { await trashPosts([ad]); }}
        onDeleteMany={trashPosts}
        onLogout={logout}
      />
    );
  }

  if (!optionsReady || (editId && !dashboardData)) return <Panel>Preparing your ad form...</Panel>;
  const editing = editId ? ads.find((ad) => ad.id === editId) ?? null : null;
  if (editId && !editing) return <Panel>Advertisement was not found in your account. <Link href="/account?view=posts" className="text-brand underline">Back to My Posts</Link></Panel>;

  return (
    <AdForm
      key={editing?.id ?? "new"}
      options={options}
      existing={editing}
      busy={busy}
      message={message}
      onCancel={editing ? () => router.push("/account?view=posts") : undefined}
      onSubmit={async (formElement, turnstileToken, photos, photoOrder, coverId, videoFile, saveDraft) => {
        setBusy(true);
        setMessage("");
        try {
          const form = new FormData(formElement);
          const optionalNumber = (name: string) => {
            const value = String(form.get(name) ?? "").trim();
            return value ? Number(value) : undefined;
          };
          const optionalText = (name: string) => String(form.get(name) ?? "").trim() || undefined;
          const body = {
            adTitle: optionalText("adTitle"),
            subcategory: form.has("subcategory") ? String(form.get("subcategory")) : undefined,
            profileType: String(form.get("profileType")),
            contactVisibility: String(form.get("contactVisibility")),
            displayName: String(form.get("displayName")),
            age: Number(form.get("age")),
            cityId: String(form.get("cityId")),
            areaId: optionalText("areaId"),
            categoryId: String(form.get("categoryId")),
            serviceIds: form.getAll("serviceIds").map(String),
            availabilitySlots: form.getAll("availabilitySlots").map(String),
            languages: form.getAll("languages").map(String),
            shortIntro: String(form.get("shortIntro")),
            fullBio: String(form.get("fullBio")),
            gender: optionalText("gender"),
            ethnicity: optionalText("ethnicity"),
            nationality: optionalText("nationality"),
            eyeColor: optionalText("eyeColor"),
            hairColor: optionalText("hairColor"),
            weightKg: optionalNumber("weightKg"),
            heightCm: optionalNumber("heightCm"),
            bodyType: optionalText("bodyType"),
            bust: optionalText("bust"),
            attentionTo: optionalText("attentionTo"),
            placeOfService: optionalText("placeOfService"),
            availability: optionalText("availability"),
            pricingNotes: optionalText("pricingNotes"),
            contactPhone: optionalText("contactPhone"),
            contactWhatsapp: optionalText("contactWhatsapp"),
            contactTelegram: optionalText("contactTelegram"),
            contactEmail: optionalText("contactEmail"),
          };
          const promotionPlan = String(form.get("promotionPlan")) as PlanId;
          const quotedAmount = options.promotion?.plans[promotionPlan]?.amount;
          if (!saveDraft && !quotedAmount) throw new Error("Promotion plans could not be loaded. Refresh and try again.");
          const paymentProofFile = form.get("paymentProof");
          const hasNewProof = paymentProofFile instanceof File && paymentProofFile.size > 0;
          if (!saveDraft && !hasNewProof && (!editing?.paymentProofMediaId
            || (editing.paymentStatus === "PAID" && editing.promotionPlan !== promotionPlan))) {
            throw new Error("Upload a payment screenshot for the selected promotion plan.");
          }
          const draftId = editing?.id ?? pendingAdId.current;
          const ad = draftId
            ? await api<Ad>(`/advertiser/ads/${draftId}`, {
                method: "PATCH",
                body: JSON.stringify(body),
              })
            : await api<Ad>("/advertiser/ads", { method: "POST", body: JSON.stringify(body) });
          pendingAdId.current = ad.id;
          const uploaded = new Map<string, string>();
          for (const [index, photo] of photos.entries()) {
            setMessage(`Uploading photo ${index + 1} of ${photos.length}`);
            const mediaId = await uploadImage(ad.id, photo.file, body.displayName);
            uploaded.set(photo.id, mediaId);
          }
          const orderedIds = photoOrder.map((id) => uploaded.get(id) ?? id);
          if (orderedIds.length) await api(`/advertiser/ads/${ad.id}/media/order`, {
            method: "PATCH", body: JSON.stringify({ mediaIds: orderedIds, coverMediaId: uploaded.get(coverId) ?? coverId }),
          });
          if (videoFile) {
            setMessage("Uploading video");
            const videoBody = new FormData();
            videoBody.set("file", videoFile);
            await api(`/advertiser/ads/${ad.id}/video/upload`, { method: "POST", body: videoBody }, 90_000);
          }
          if (saveDraft) {
            pendingAdId.current = null;
            await refreshAccount();
            router.push("/account?view=posts");
            return;
          }
          let paymentProofMediaId = editing?.paymentProofMediaId;
          if (hasNewProof) {
            setMessage("Uploading payment screenshot");
            const proof = await uploadPaymentProof(ad.id, paymentProofFile);
            paymentProofMediaId = proof.id;
          }
          if (!paymentProofMediaId)
            throw new Error("Payment screenshot upload karna required hai.");
          const submitOptions = {
            method: "POST",
            body: JSON.stringify({
              turnstileToken: turnstileToken || undefined,
              promotionPlan,
              quotedAmount,
              mediaConsentConfirmed: form.get("mediaConsentConfirmed") === "on",
              paymentProofMediaId,
              paymentReference: optionalText("paymentReference"),
            }),
          } satisfies RequestInit;
          try {
            await api(`/advertiser/ads/${ad.id}/submit`, submitOptions, 30_000);
          } catch (firstError) {
            // The final update is idempotent. Retry once because production database cold starts
            // can briefly fail after the larger media upload has completed.
            await api(`/advertiser/ads/${ad.id}/submit`, submitOptions, 30_000).catch(() => {
              throw firstError;
            });
          }
          pendingAdId.current = null;
          await refreshAccount();
          setMessage("Advertisement submitted for admin review.");
          router.push("/account?view=posts");
          formElement.reset();
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "Submission failed");
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

const requestTrash = (path: string, method?: string) => api(path, { method });

function DashboardOverview({ data, ads, message, onEdit, onDelete }: {
  data: DashboardData;
  ads: Ad[];
  message: string;
  onEdit: (ad: Ad) => void;
  onDelete: (ad: Ad) => Promise<void>;
}) {
  const viewCountsReady = ads.every((ad) => typeof ad.views === "number");
  const metrics = [
    { label: "Total Posts", value: ads.length, Icon: Layers, tone: "red" },
    { label: "Active Posts", value: data.counts.active, Icon: CircleCheck, tone: "green" },
    { label: "Archived Posts", value: data.counts.expired, Icon: Clock3, tone: "amber" },
    { label: "Total Views", value: viewCountsReady ? ads.reduce((total, ad) => total + (ad.views ?? 0), 0) : null, Icon: Eye, tone: "purple" },
    { label: "Unpublished Posts", value: data.counts.unpublished, Icon: FileText, tone: "red" },
  ];
  const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });

  return (
    <div className="advertiser-overview">
      <section className="advertiser-welcome" aria-label="Welcome">
        <div>
          <p>Welcome back,</p>
          <h1>{data.user.displayName}</h1>
          <p>Manage your ads, boost visibility and grow responses.</p>
        </div>
      </section>
      {message && <LightNotice>{message}</LightNotice>}
      <dl className="advertiser-metrics">
        {metrics.map(({ label, value, Icon, tone }) => (
          <div key={label} className="advertiser-metric">
            <span data-tone={tone} aria-hidden="true"><Icon size={22} /></span>
            <div><dd>{value === null ? "—" : value.toLocaleString("en-IN")}</dd><dt>{label}</dt></div>
          </div>
        ))}
      </dl>
      <section className="advertiser-quick" aria-labelledby="advertiser-quick-title">
        <h2 id="advertiser-quick-title">Quick Actions</h2>
        <div>
          <Link href="/post-ad" className="advertiser-quick-primary"><PlusCircle size={24} /><span><strong>Add New Post</strong><small>Create a new advertisement</small></span></Link>
          <Link href="/account?view=promote"><Rocket size={24} /><span><strong>Promote Post</strong><small>Boost visibility for a listing</small></span></Link>
          <button type="button" onClick={() => window.dispatchEvent(new Event("ourly:open-advertiser-notifications"))}>
            <Bell size={24} /><span><strong>Notifications</strong><small>View account and post updates</small></span>
          </button>
        </div>
      </section>
      <section className="advertiser-recent" aria-labelledby="advertiser-recent-title">
        <header>
          <h2 id="advertiser-recent-title">Recent Posts</h2>
          <Link href="/account?view=posts">View All Posts <ArrowRight size={15} /></Link>
        </header>
        {ads.length ? <div className="advertiser-table-scroll">
          <table>
            <thead><tr>
              <th scope="col">#</th><th scope="col">Post Title</th><th scope="col">Category</th>
              <th scope="col">Status</th><th scope="col">Views</th><th scope="col">Promotion Ends</th><th scope="col">Actions</th>
            </tr></thead>
            <tbody>
              {ads.slice(0, 5).map((ad, index) => {
                const photo = ad.media.find((item) => item.role === "COVER" && item.media.resourceType === "IMAGE")
                  ?? ad.media.find((item) => item.media.resourceType === "IMAGE");
                const city = ad.locations[0]?.city;
                const status = ad.status === "PUBLISHED" ? "Active" : ad.moderationStatus === "PENDING" ? "In Review" : ad.status;
                const title = ad.adTitle || ad.displayName;
                return <tr key={ad.id}>
                  <td>{index + 1}</td>
                  <th scope="row">
                    <div className="advertiser-row-title">
                      {photo ? <AdPhoto src={photo.media.secureUrl} alt="" width={46} height={40} className="advertiser-row-photo" /> :
                        <span className="advertiser-row-photo advertiser-row-placeholder"><FileText size={17} /></span>}
                      <div><strong>{title}</strong>{city && <small><MapPin size={13} />{city.name}{city.state?.code ? ", " + city.state.code : ""}</small>}</div>
                    </div>
                  </th>
                  <td>{ad.categories[0]?.category.name ? <span className="advertiser-category-pill">{ad.categories[0].category.name}</span> : "—"}</td>
                  <td><span className="advertiser-status-pill" data-status={ad.status.toLowerCase()}>{status === ad.status ? status.charAt(0) + status.slice(1).toLowerCase() : status}</span></td>
                  <td><span className="advertiser-row-meta"><Eye size={15} />{ad.views?.toLocaleString("en-IN") ?? "—"}</span></td>
                  <td>{ad.promotionEndsAt ? <span className="advertiser-row-meta"><CalendarDays size={15} />{dateFormat.format(new Date(ad.promotionEndsAt))}</span> : "—"}</td>
                  <td><div className="advertiser-row-actions">
                    <button type="button" onClick={() => onEdit(ad)} title="Edit post" aria-label={"Edit " + title}><Pencil size={16} /></button>
                    {ad.status === "PUBLISHED" && ad.slug && <Link href={profilePath({ slug: ad.slug, id: ad.id })} title="View live post" aria-label={"View live post " + title}><Eye size={16} /></Link>}
                    <ConfirmAction label="Move to Trash" question={"Move " + title + " to Trash for 30 days?"} action={() => onDelete(ad)} />
                  </div></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div> : <p className="advertiser-recent-empty">No posts yet. <Link href="/post-ad">Create your first post</Link>.</p>}
      </section>
    </div>
  );
}

const myPostFilters = [
  { id: "all", label: "All Posts", metric: "Total Posts", Icon: Layers },
  { id: "active", label: "Active", metric: "Active Posts", Icon: CircleCheck },
  { id: "pending", label: "Pending", metric: "Pending Review", Icon: Clock3 },
  { id: "rejected", label: "Rejected", metric: "Rejected", Icon: XCircle },
  { id: "archived", label: "Archived", metric: "Archived", Icon: CalendarDays },
] as const;

type MyPostFilter = typeof myPostFilters[number]["id"];

function myPostStatus(ad: Ad) {
  if (ad.status === "PUBLISHED") return { id: "active", label: "Active" } as const;
  if (ad.status === "ARCHIVED") return { id: "archived", label: "Archived" } as const;
  if (ad.moderationStatus === "REJECTED") return { id: "rejected", label: "Rejected" } as const;
  if (ad.moderationStatus === "PENDING") return { id: "pending", label: "Pending" } as const;
  if (ad.moderationStatus === "CHANGES_REQUESTED") return { id: "changes", label: "Changes requested" } as const;
  if (ad.status === "SCHEDULED") return { id: "scheduled", label: "Scheduled" } as const;
  return { id: "draft", label: "Draft" } as const;
}

function MyPosts({ ads, message, onEdit, onDeleteMany }: {
  ads: Ad[];
  message: string;
  onEdit: (ad: Ad) => void;
  onDeleteMany: (ads: Ad[]) => Promise<void>;
}) {
  const [filter, setFilter] = useState<MyPostFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [toTrash, setToTrash] = useState<Ad[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<{ ad: Ad; kind: "preview" | "stats" }>();
  const detailDialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const pageSize = 8;
  const counts = { all: ads.length, active: 0, pending: 0, rejected: 0, archived: 0 };
  for (const ad of ads) {
    const id = myPostStatus(ad).id;
    if (id === "active" || id === "pending" || id === "rejected" || id === "archived") counts[id]++;
  }
  const query = search.trim().toLowerCase();
  const filtered = ads.filter((ad) => (filter === "all" || myPostStatus(ad).id === filter) &&
    [ad.adTitle, ad.displayName, ad.locations[0]?.city.name, ad.categories[0]?.category.name]
      .some((value) => value?.toLowerCase().includes(query)));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selected = ads.filter((ad) => selection.includes(ad.id));
  const pageSelected = rows.length > 0 && rows.every((ad) => selection.includes(ad.id));
  const formatDate = (value?: string | null) => value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(value)) : null;

  function resetView() {
    setPage(1);
    setSelection([]);
    setError("");
  }

  function showDetail(ad: Ad, kind: "preview" | "stats") {
    setDetail({ ad, kind });
    detailDialog.current?.showModal();
  }

  async function confirmTrash() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onDeleteMany(toTrash);
      setSelection((ids) => ids.filter((id) => !toTrash.some((ad) => ad.id === id)));
      setBulkAction("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not move posts to Trash.");
    } finally {
      setToTrash([]);
      setBusy(false);
      lock.current = false;
    }
  }

  return (
    <div className="my-posts">
      <header className="my-posts-heading">
        <div className="my-posts-heading-copy">
          <Layers size={38} aria-hidden="true" />
          <div><h1>My Posts</h1><p>Manage all your posted ads in one place.</p></div>
        </div>
        <Link href="/post-ad" className="my-posts-primary"><PlusCircle size={20} />Add New Post</Link>
      </header>
      {message && <LightNotice>{message}</LightNotice>}
      {error && <p className="my-posts-error" role="alert">{error}</p>}
      <dl className="my-posts-metrics">
        {myPostFilters.map(({ id, metric, Icon }) => (
          <div key={id} className="my-posts-metric" data-kind={id}>
            <span aria-hidden="true"><Icon size={23} /></span>
            <div><dt>{metric}</dt><dd>{counts[id]}</dd></div>
          </div>
        ))}
      </dl>
      <div className="my-posts-tools">
        <nav aria-label="Post status filters" className="my-posts-filters">
          {myPostFilters.map(({ id, label }) => (
            <button type="button" key={id} aria-pressed={filter === id} onClick={() => { setFilter(id); resetView(); }}>
              {label} ({counts[id]})
            </button>
          ))}
        </nav>
        <label className="my-posts-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" aria-label="Search your posts" placeholder="Search your posts..." value={search}
            onChange={(event) => { setSearch(event.target.value); resetView(); }} />
        </label>
      </div>

      <div className="my-posts-table-wrap">
        <table>
          <thead><tr>
            <th scope="col"><input type="checkbox" aria-label="Select all posts on this page" checked={pageSelected} disabled={!rows.length || busy}
              onChange={() => setSelection((ids) => pageSelected ? ids.filter((id) => !rows.some((ad) => ad.id === id))
                : [...new Set([...ids, ...rows.map((ad) => ad.id)])])} /></th>
            {["Post Details", "Category", "Status", "Views", "Posted On", "Promotion Ends", "Actions"].map((label) => <th key={label} scope="col">{label}</th>)}
          </tr></thead>
          <tbody>
            {rows.map((ad) => {
              const title = ad.adTitle || ad.displayName;
              const status = myPostStatus(ad);
              const photo = ad.media.find((item) => item.role === "COVER" && item.media.resourceType === "IMAGE")
                ?? ad.media.find((item) => item.media.resourceType === "IMAGE");
              const city = ad.locations[0]?.city;
              return (
                <tr key={ad.id}>
                  <td><input type="checkbox" aria-label={"Select " + title} checked={selection.includes(ad.id)} disabled={busy}
                    onChange={(event) => setSelection((ids) => event.target.checked ? [...ids, ad.id] : ids.filter((id) => id !== ad.id))} /></td>
                  <th scope="row">
                    <button type="button" className="my-posts-entry" onClick={() => showDetail(ad, "preview")} aria-label={"Preview " + title}>
                      {photo ? <AdPhoto src={photo.media.secureUrl} alt="" width={64} height={48} className="my-posts-thumbnail" /> :
                        <span className="my-posts-thumbnail my-posts-placeholder"><FileText size={20} /></span>}
                      <span><strong>{ad.promotionPlan && <Crown size={14} aria-label="Promoted" />}{title}</strong>
                        {city && <small><MapPin size={14} />{city.name}{city.state?.code ? ", " + city.state.code : ""}</small>}</span>
                    </button>
                  </th>
                  <td>{ad.categories[0]?.category.name ? <span className="my-posts-category">{ad.categories[0].category.name}</span> : <>&mdash;</>}</td>
                  <td><span className="my-posts-status" data-kind={status.id}>{status.label}</span></td>
                  <td><span className="my-posts-inline"><Eye size={15} />{ad.views?.toLocaleString("en-IN") ?? "—"}</span></td>
                  <td>{formatDate(ad.publishedAt ?? ad.createdAt) ?? "—"}</td>
                  <td>{formatDate(ad.promotionEndsAt) ?? "—"}</td>
                  <td><div className="my-posts-actions">
                    <button type="button" onClick={() => onEdit(ad)} aria-label={"Edit " + title}><Pencil size={15} />Edit</button>
                    <button type="button" onClick={() => showDetail(ad, "stats")} aria-label={"Stats for " + title}><BarChart3 size={15} />Stats</button>
                    <button type="button" className="my-posts-delete" disabled={busy} onClick={() => { setError(""); setToTrash([ad]); }}
                      title="Move to Trash" aria-label={"Move " + title + " to Trash"}><Trash2 size={16} /></button>
                  </div></td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={8} className="my-posts-empty">{ads.length ? "No posts match this filter." : "No posts yet. Create your first advertisement."}</td></tr>}
          </tbody>
        </table>
      </div>

      <footer className="my-posts-footer">
        <form onSubmit={(event) => {
          event.preventDefault();
          if (bulkAction === "trash" && selected.length) {
            setError("");
            setToTrash(selected);
          }
        }}>
          <label htmlFor="post-bulk-action">Bulk Action</label>
          <select id="post-bulk-action" value={bulkAction} onChange={(event) => setBulkAction(event.target.value)}>
            <option value="">Select Action</option><option value="trash">Move to Trash</option>
          </select>
          <button className="my-posts-primary" disabled={!bulkAction || !selected.length || busy}>Apply</button>
          {selected.length > 0 && <span role="status">{selected.length} selected</span>}
        </form>
        {totalPages > 1 && <nav aria-label="My Posts pages" className="my-posts-pagination">
          <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="Previous page"><ChevronLeft size={17} /></button>
          <span>Page {currentPage} of {totalPages}</span>
          <button type="button" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} aria-label="Next page"><ChevronRight size={17} /></button>
        </nav>}
      </footer>

      <ConfirmationModal open={Boolean(toTrash.length)} title="Move to Trash?"
        message={toTrash.length === 1 ? "This post will be moved to Trash for 30 days." : "Move the " + toTrash.length + " selected posts to Trash for 30 days?"}
        confirmLabel="Move to Trash" pending={busy} onCancel={() => setToTrash([])} onConfirm={() => void confirmTrash()} />
      <dialog ref={detailDialog} aria-labelledby="my-post-detail-title" onClose={() => setDetail(undefined)}
        className="m-auto max-h-[85vh] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border border-[var(--theme-outline)] bg-surface p-5 text-paper backdrop:bg-black/60">
        {detail && <>
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-sm text-muted">{detail.kind === "stats" ? "Post Stats" : "Post Preview"}</p>
              <h2 id="my-post-detail-title" className="text-xl font-bold">{detail.ad.adTitle || detail.ad.displayName}</h2></div>
            <button type="button" className="light-outline-button" onClick={() => detailDialog.current?.close()}>Close</button>
          </div>
          {detail.kind === "stats" ? <dl className="mt-4 space-y-2">
            <div><dt className="text-sm text-muted">Views</dt><dd className="text-2xl font-bold">{detail.ad.views?.toLocaleString("en-IN") ?? "—"}</dd></div>
            <div><dt className="text-sm text-muted">Status</dt><dd>{myPostStatus(detail.ad).label}</dd></div>
            <div><dt className="text-sm text-muted">Payment</dt><dd>{detail.ad.paymentStatus}</dd></div>
            {detail.ad.moderationMessage && <div><dt className="text-sm text-muted">Admin note</dt><dd>{detail.ad.moderationMessage}</dd></div>}
          </dl> : <>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {detail.ad.media.map((item) => item.media.resourceType === "IMAGE" ? (
                <AdPhoto key={item.mediaId} src={item.media.secureUrl} alt={item.media.altText} width={240} height={280} className="aspect-[4/3] w-full rounded-lg object-cover" />
              ) : item.media.resourceType === "VIDEO" ? (
                <video key={item.mediaId} src={adMediaUrl(item.media.secureUrl)} controls preload="none" className="col-span-2 max-h-56 w-full rounded-lg" />
              ) : null)}
            </div>
            <p className="mt-4 whitespace-pre-wrap text-muted">{detail.ad.fullBio || detail.ad.shortIntro}</p>
          </>}
        </>}
      </dialog>
    </div>
  );
}

function Dashboard({
  data,
  ads,
  message,
  onEdit,
  onLocationSaved,
  onDelete,
  onDeleteMany,
  onLogout,
}: {
  data: DashboardData | null;
  ads: Ad[];
  message: string;
  onEdit: (ad: Ad) => void;
  onLocationSaved: () => Promise<void>;
  onDelete: (ad: Ad) => Promise<void>;
  onDeleteMany: (ads: Ad[]) => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const search = useSearchParams();
  const view = search.get("view") || "dashboard";
  const previewDialog = useRef<HTMLDialogElement>(null);
  const [previewAd, setPreviewAd] = useState<Ad | null>(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [locationBusy, setLocationBusy] = useState(false);
  if (!data) return <Panel>Loading dashboard…</Panel>;
  if (view === "trash") return <PostTrash endpoint="/advertiser/posts/trash" request={requestTrash} onRestored={() => void onLocationSaved()} />;
  if (view === "dashboard") return <DashboardOverview data={data} ads={ads} message={message} onEdit={onEdit} onDelete={onDelete} />;
  if (view === "posts") return <MyPosts ads={ads} message={message} onEdit={onEdit} onDeleteMany={onDeleteMany} />;
  const joined = new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
    new Date(data.user.createdAt),
  );
  return (
    <div className="overflow-hidden rounded-[28px] bg-surface text-paper shadow-2xl">
      <div className="border-b border-[var(--theme-outline)] bg-surface px-6 py-7 sm:px-8">
        <h2 className="font-display text-4xl font-bold">{view === "profile" ? "Profile" : view === "settings" ? "Settings" : view === "promote" ? "Promote Post" : "Dashboard"}</h2>
        <p className="mt-3">Welcome {data.user.displayName}</p>
      </div>
      <div className="p-5 sm:p-8">
        <div className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>Note:</strong> Every advert remains private until admin approval. Draft and review
          status is always visible below.
        </div>
        {message ? <LightNotice>{message}</LightNotice> : null}
        <div className={"mt-5 grid gap-5 lg:grid-cols-3 " + (view === "promote" ? "hidden" : "")}>
          <DashboardCard title="Profile" icon={<CircleUserRound size={20} />}>
            <div className="py-4 text-center">
              <p className="text-xl font-bold">{data.user.displayName}</p>
              <p className="mt-2 text-sm text-muted">{data.user.email}</p>
              <span className="mt-3 inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                Email verified
              </span>
              <p className="mt-2 text-xs text-muted">
                Mobile: {data.user.mobileVerifiedAt ? "Verified" : "Verification available later"}
              </p>
              <div className="mt-5 rounded-xl border border-[var(--theme-outline)] bg-[var(--theme-background)] p-4 text-sm">
                Registered: {joined}<br />Available points: {data.user.credits}
              </div>
            </div>
            <ConfirmAction label="Logout" question="Log out of your account?" action={onLogout} />
          </DashboardCard>
        </div>

        {view === "profile" && (
          <form className="mt-6 space-y-4 rounded-xl border border-[var(--theme-outline)] p-5" onSubmit={async (event) => {
            event.preventDefault();
            const cityId = new FormData(event.currentTarget).get("cityId");
            if (!cityId) { setLocationMessage("Choose an active city."); return; }
            setLocationBusy(true);
            try {
              await api("/advertiser/location", { method: "PATCH", body: JSON.stringify({ cityId }) });
              await onLocationSaved();
              setLocationMessage("Location saved.");
            } catch (error) {
              setLocationMessage(error instanceof Error ? error.message : "Could not save location.");
            } finally {
              setLocationBusy(false);
            }
          }}>
            <IndiaAccountLocation key={data.user.city?.id} existing={data.user.city} fieldClass={lightFieldClass} />
            <button className="rust-button" disabled={locationBusy}>Save location</button>
            <p role="status" className="text-sm text-muted">{locationMessage}</p>
          </form>
        )}
        {view === "settings" ? <div className="mt-6 rounded-xl border border-[var(--theme-outline)] p-5">
          <h3 className="text-xl font-bold">Account security</h3>
          <p className="mt-2 text-muted">Email verification is required each time you sign in. To reset your password, sign out and choose Forgot Password on the login page.</p>
        </div> : null}
        {view === "promote" ? <p className="mt-5 rounded-xl border border-[var(--theme-outline)] p-4">Open an editable post to choose your promotion plan and upload payment proof. Promotion starts after admin approval.</p> : null}
        <section className={view === "profile" || view === "settings" ? "hidden" : "mt-8"}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-2xl font-bold">Your advertisements</h3>
            <span className="text-sm text-muted">{ads.length} total</span>
          </div>
          <div className="mt-4 space-y-3">
            {ads.length ? (
              ads.map((ad) => (
                <article
                  key={ad.id}
                  className="flex flex-wrap gap-4 rounded-2xl border border-[var(--theme-outline)] bg-surface p-4"
                >
                  {ad.media.find((item) => item.media.resourceType === "IMAGE") ? (
                    <AdPhoto
                      src={adMediaUrl(ad.media.find((item) => item.media.resourceType === "IMAGE")!.media.secureUrl)}
                      alt={ad.media.find((item) => item.media.resourceType === "IMAGE")!.media.altText}
                      width={84}
                      height={104}
                      className="h-26 w-21 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="h-26 w-21 rounded-xl bg-[var(--theme-background)]" />
                  )}
                  <div className="min-w-[220px] flex-1">
                    <h4 className="font-bold">{ad.adTitle || ad.displayName}</h4>
                    <p className="mt-1 text-sm text-muted">
                      {ad.locations[0]?.city.name} · {ad.categories[0]?.category.name}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                      <LightTag>{ad.moderationStatus}</LightTag>
                      <LightTag>{ad.status}</LightTag>
                      <LightTag>Payment: {ad.paymentStatus}</LightTag>
                      {ad.promotionPlan ? (
                        <LightTag>
                          {ad.promotionPlan} · ₹{ad.promotionAmount} / {ad.promotionDurationDays}{" "}
                          days
                        </LightTag>
                      ) : null}
                    </div>
                    {ad.moderationMessage ? (
                      <p className="mt-3 rounded-xl bg-[var(--theme-background)] p-3 text-sm text-muted">
                        Admin: {ad.moderationMessage}
                      </p>
                    ) : null}
                    {ad.moderationStatus === "REJECTED" || ad.paymentStatus === "PENDING" ? (
                      <SupportLinks />
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2 self-start">
                    <button type="button" onClick={() => onEdit(ad)} className="light-outline-button">
                      Edit
                    </button>
                    <button type="button" onClick={() => {
                      setPreviewAd(ad);
                      previewDialog.current?.showModal();
                    }} className="light-outline-button">
                      Preview
                    </button>
                    <ConfirmAction label="Move to Trash" question={`Move ${ad.displayName} to Trash for 30 days?`} action={() => onDelete(ad)} />
                  </div>
                </article>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--theme-outline)] bg-surface p-8 text-center text-muted">
                No advertisements yet. Create your first listing.
              </div>
            )}
          </div>
          <dialog
            ref={previewDialog}
            aria-labelledby="ad-preview-title"
            onClose={() => setPreviewAd(null)}
            className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-[var(--theme-outline)] bg-surface p-5 text-paper backdrop:bg-black/60 sm:p-8"
          >
            {previewAd && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-muted">Post preview</p>
                    <h3 id="ad-preview-title" className="text-2xl font-bold">{previewAd.adTitle || previewAd.displayName}</h3>
                  </div>
                  <button type="button" className="light-outline-button" onClick={() => previewDialog.current?.close()}>
                    Close
                  </button>
                </div>
                <p className="mt-2 text-sm text-muted">
                  {[previewAd.locations[0]?.city.name, previewAd.categories[0]?.category.name].filter(Boolean).join(" ? ")}
                </p>
                {previewAd.media.some((item) => item.media.resourceType === "IMAGE") && (
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {previewAd.media.filter((item) => item.media.resourceType === "IMAGE").map((item) => (
                      <AdPhoto key={item.mediaId} src={item.media.secureUrl} alt={item.media.altText}
                        width={280} height={350} className="aspect-[4/5] w-full rounded-xl object-cover" />
                    ))}
                  </div>
                )}
                {previewAd.media.filter((item) => item.media.resourceType === "VIDEO").map((item) => (
                  <video key={item.mediaId} src={adMediaUrl(item.media.secureUrl)} controls preload="none" className="mt-5 max-h-72 w-full rounded-xl" />
                ))}
                <p className="mt-5 whitespace-pre-wrap font-semibold">{previewAd.shortIntro}</p>
                <p className="mt-3 whitespace-pre-wrap text-muted">{previewAd.fullBio}</p>
              </>
            )}
          </dialog>
        </section>
      </div>
    </div>
  );
}

function DashboardCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <article className="rounded-2xl border border-[var(--theme-outline)] bg-surface p-6 text-paper shadow-lg shadow-black/10">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">{title}</h3>
        <span className="grid size-10 place-items-center rounded-xl bg-[var(--theme-active)] text-[#b64131]">
          {icon}
        </span>
      </div>
      <div className="mt-4">{children}</div>
    </article>
  );
}

async function uploadMedia(adId: string, file: File, altText: string, kind = "image") {
  const body = new FormData();
  body.set("file", file);
  body.set("altText", altText);
  body.set("kind", kind);
  return api<{ id: string }>(`/advertiser/ads/${adId}/media/upload`, { method: "POST", body }, 45_000);
}

async function uploadImage(adId: string, file: File, altText: string) {
  const media = await uploadMedia(adId, file, `${altText} advertisement image`);
  await api(`/advertiser/ads/${adId}/media`, {
    method: "POST",
    body: JSON.stringify({ mediaId: media.id }),
  });
  return media.id;
}

async function uploadPaymentProof(adId: string, file: File) {
  return uploadMedia(adId, file, "Promotion payment screenshot", "payment");
}

type LoginChallenge = { email: string; challenge: string; resendAfterSeconds: number };

export function AdvertiserAuthPage({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const authPanel = (
    <AuthPanel
      initialView={mode}
      standalone
      onAuthenticated={() => router.replace("/post-ad")}
      onRegistered={() => router.replace("/login")}
    />
  );

  return (
    <div className="site-container advertiser-login-page">
      {mode === "login" ? (
        <div className="advertiser-login-layout">
          {authPanel}
          <div className="advertiser-login-photo">
            <Image
              src="/login/warmly-lit-portrait.png"
              alt="Warmly lit portrait of an adult woman"
              fill
              priority
              sizes="(min-width: 1024px) 44vw, 100vw"
              className="object-cover object-center"
            />
          </div>
        </div>
      ) : (
        <div className="advertiser-login-layout advertiser-signup-layout">
          <div className="advertiser-login-photo advertiser-signup-photo">
            <Image
              src="/images/signup-lavender-portrait.png"
              alt="Portrait of an adult woman in lavender activewear"
              fill
              priority
              sizes="(min-width: 1024px) 48vw, 100vw"
              className="object-cover object-top"
            />
          </div>
          {authPanel}
        </div>
      )}
    </div>
  );
}

function AuthPanel({
  onAuthenticated,
  initialView = "login",
  standalone = false,
  onRegistered,
}: {
  onAuthenticated: (user: User) => void;
  initialView?: "login" | "register";
  standalone?: boolean;
  onRegistered?: () => void;
}) {
  const [view, setView] = useState<"login" | "register" | "verify" | "forgot" | "reset" | "login-code">(initialView);
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  function showLoginCode(result: LoginChallenge) {
    setEmail(result.email);
    setChallenge(result.challenge);
    setDigits(Array(6).fill(""));
    setCountdown(result.resendAfterSeconds);
    setView("login-code");
  }
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");

  useEffect(() => {
    if (!countdown) return;
    const timer = window.setInterval(() => setCountdown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const switchView = (next: typeof view) => {
    setView(next);
    setMessage("");
    setSuccess("");
    setTurnstileToken("");
  };
  const title =
    view === "login"
      ? "Advertiser Login"
      : view === "register"
        ? "Free Sign Up"
        : (view === "verify" || view === "login-code")
          ? "Verify Your Email"
          : view === "forgot"
            ? "Forgot Password"
            : "Reset Password";
  const subtitle =
    view === "login"
      ? "Log in to post and manage your ads."
      : view === "register"
        ? "Create a secure advertiser account to publish and manage listings"
        : (view === "verify" || view === "login-code")
          ? `Enter the 6-digit OTP sent to ${maskEmail(email)}`
          : "Recover access using your registered email address";

  return (
    <div className="advertiser-auth mx-auto max-w-3xl overflow-hidden rounded-[28px] border shadow-xl">
      <div className="advertiser-auth-heading border-b px-6 py-10 text-center">
        <h2 className="font-display text-4xl font-bold">{title}</h2>
        <p className="mt-3 text-[color:var(--auth-muted)]">{subtitle}</p>
      </div>
      <div className="mx-auto max-w-xl p-5 sm:p-9">
        <div className="advertiser-auth-form rounded-2xl border p-6 shadow-sm sm:p-8">
          {success ? (
            <p className="mb-5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-4 text-center text-sm text-[color:var(--auth-success)]">
              {success}
            </p>
          ) : null}

          {view === "login" ? (
            <form
              className="grid gap-5"
              onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setMessage("");
                const form = new FormData(event.currentTarget);
                const loginEmail = String(form.get("email"));
                setEmail(loginEmail);
                try {
                  const result = await api<{ user: User }>("/auth/login", {
                    method: "POST",
                    body: JSON.stringify({
                      email: loginEmail,
                      password: form.get("password"),
                      turnstileToken: turnstileToken || undefined,
                    }),
                  });
                  onAuthenticated(result.user);
                  window.dispatchEvent(new Event("ourly-advertiser-auth-change"));
                } catch (error) {
                  const text = error instanceof Error ? error.message : "Login failed";
                  setMessage(text);
                  if (text.toLowerCase().includes("verification")) setView("verify");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LightInput
                name="email"
                label="Email ID"
                type="email"
                required
                placeholder="Enter your email"
                autoComplete="username"
                defaultValue={email}
              />
              <label>
                <LightLabel>Password</LightLabel>
                <div className="relative">
                  <input
                    name="password"
                    autoComplete="current-password"
                    type={showPassword ? "text" : "password"}
                    minLength={10}
                    required
                    placeholder="Enter your password"
                    className={`${lightFieldClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>
              <TurnstileWidget action="advertiser_login" theme="dark" onToken={setTurnstileToken} />
              <label className="flex items-center gap-2 text-sm text-[color:var(--auth-muted)]">
                <input type="checkbox" className="accent-[var(--auth-link)]" /> Remember me
              </label>
              <button disabled={busy} className="advertiser-auth-submit min-h-12 disabled:opacity-60">
                {busy ? "Please wait…" : "Login"}
              </button>
              <button
                type="button"
                onClick={() => switchView("forgot")}
                className="text-sm font-semibold text-[color:var(--auth-link)]"
              >
                Forgot Password?
              </button>
              <p className="text-center text-sm text-[color:var(--auth-muted)]">
                New here?{" "}
                {standalone ? (
                  <Link href="/signup" className="font-bold text-[color:var(--auth-link)] underline">
                    Free Sign Up
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchView("register")}
                    className="font-bold text-[color:var(--auth-link)] underline"
                  >
                    Free Sign Up
                  </button>
                )}
              </p>
            </form>
          ) : null}

          {view === "register" ? (
            <form
              className="grid gap-5 sm:grid-cols-2"
              onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setMessage("");
                const form = new FormData(event.currentTarget);
                const password = String(form.get("password"));
                const confirmPassword = String(form.get("confirmPassword"));
                const registerEmail = String(form.get("email")).trim();
                const [firstName = "", ...remainingNames] = String(form.get("fullName")).trim().split(/\s+/);
                const lastName = remainingNames.join(" ");
                if (firstName.length < 2 || firstName.length > 80 || !lastName || lastName.length > 80) {
                  setMessage("Enter your first and last name in the Full Name field.");
                  setBusy(false);
                  return;
                }
                if (password !== confirmPassword) {
                  setMessage("Passwords do not match");
                  setBusy(false);
                  return;
                }
                try {
                  await api("/auth/register", {
                    method: "POST",
                    body: JSON.stringify({
                      firstName,
                      lastName,
                      email: registerEmail,
                      cityId: String(form.get("cityId") ?? "") || undefined,
                      mobile: String(form.get("mobile")).trim(),
                      password,
                      termsAccepted: form.get("termsAccepted") === "true",
                      turnstileToken: turnstileToken || undefined,
                    }),
                  });
                  setEmail(registerEmail);
                  setCountdown(600);
                  setView("verify");
                  setSuccess("OTP sent. Please check your inbox and spam folder.");
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : "Registration failed");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LightInput
                name="fullName"
                label="Full Name"
                autoComplete="name"
                placeholder="First and last name"
                maxLength={161}
                required
              />
              <LightInput name="email" label="Email ID" type="email" autoComplete="email" required />
              <LightInput
                name="mobile"
                label="Phone Number"
                type="tel"
                autoComplete="tel"
                minLength={8}
                maxLength={21}
                placeholder="Include country code if applicable"
                required
              />
              <LightInput
                name="password"
                autoComplete="new-password"
                label="Password"
                type="password"
                minLength={10}
                required
              />
              <LightInput
                name="confirmPassword"
                autoComplete="new-password"
                label="Confirm Password"
                type="password"
                minLength={10}
                required
              />
              <div className="sm:col-span-2"><IndiaAccountLocation fieldClass={lightFieldClass} /></div>
              <div className="sm:col-span-2">
                <TurnstileWidget
                  action="advertiser_register"
                  theme="dark"
                  onToken={setTurnstileToken}
                />
              </div>
              <label className="flex gap-3 text-sm leading-6 text-[color:var(--auth-muted)] sm:col-span-2">
                <input
                  type="checkbox"
                  name="termsAccepted"
                  value="true"
                  required
                  className="mt-1 size-4 accent-[var(--auth-link)]"
                />
                <span>
                  I am 18+ and agree to the Terms, Privacy Policy and lawful-content rules.
                </span>
              </label>
              <button
                disabled={busy}
                className="advertiser-auth-submit min-h-12 sm:col-span-2 disabled:opacity-60"
              >
                {busy ? "Sending OTP…" : "Create Account"}
              </button>
            </form>
          ) : null}

          {view === "login-code" ? (
            <form className="grid gap-5" onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setMessage("");
              try {
                const result = await api<{ user: User }>("/auth/login/verify", {
                  method: "POST", body: JSON.stringify({ challenge, code: digits.join("") }),
                });
                onAuthenticated(result.user);
                window.dispatchEvent(new Event("ourly-advertiser-auth-change"));
              } catch (error) {
                setMessage(error instanceof Error ? error.message : "Verification failed");
              } finally {
                setBusy(false);
              }
            }}>
              <div className="otp-digit-group" role="group" aria-label="Six-digit email code">
                {digits.map((digit, index) => (
                  <input key={index} data-login-digit={index} aria-label={`Digit ${index + 1}`}
                    className="otp-digit-input" type="text" placeholder="0" value={digit} inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"} required disabled={busy}
                    onChange={(event) => {
                      const value = event.target.value.replace(/\D/g, "");
                      if (value.length === 6) {
                        setDigits(value.split(""));
                        document.querySelector<HTMLInputElement>('[data-login-digit="5"]')?.focus();
                        return;
                      }
                      setDigits((current) => current.map((item, at) => at === index ? value.slice(-1) : item));
                      if (value && index < 5) document.querySelector<HTMLInputElement>(`[data-login-digit="${index + 1}"]`)?.focus();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Backspace" && !digit && index > 0)
                        document.querySelector<HTMLInputElement>(`[data-login-digit="${index - 1}"]`)?.focus();
                    }}
                    onPaste={(event) => {
                      const value = event.clipboardData.getData("text").replace(/\D/g, "");
                      if (value.length !== 6) return;
                      event.preventDefault();
                      setDigits(value.split(""));
                      document.querySelector<HTMLInputElement>('[data-login-digit="5"]')?.focus();
                    }} />
                ))}
              </div>
              <button disabled={busy || digits.join("").length !== 6} className="advertiser-auth-submit min-h-12 disabled:opacity-60">
                {busy ? "Please wait" : "Verify and Continue"}
              </button>
              <div className="flex flex-wrap justify-between gap-3 text-sm">
                <button type="button" disabled={busy} onClick={() => switchView("login")}>Change email</button>
                <button type="button" disabled={busy || countdown > 0} className="disabled:opacity-50" onClick={async () => {
                  setBusy(true);
                  setMessage("");
                  try {
                    const result = await api<LoginChallenge>("/auth/login/resend", {
                      method: "POST", body: JSON.stringify({ challenge }),
                    });
                    showLoginCode(result);
                    setSuccess("A new code was sent.");
                  } catch (error) {
                    setMessage(error instanceof Error ? error.message : "Could not resend code");
                  } finally {
                    setBusy(false);
                  }
                }}>{countdown > 0 ? `Resend in ${countdown}s` : "Resend code"}</button>
              </div>
            </form>
          ) : null}

          {view === "verify" ? (
            <form
              className="grid gap-5"
              onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setMessage("");
                const form = new FormData(event.currentTarget);
                try {
                  await api("/auth/verify-otp", {
                    method: "POST",
                    body: JSON.stringify({
                      email,
                      code: form.get("code"),
                      purpose: "REGISTRATION",
                    }),
                  });
                  if (onRegistered) {
                    onRegistered();
                    return;
                  }
                  setView("login");
                  setSuccess(
                    "Account created successfully! Your email has been verified. Please login.",
                  );
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : "OTP verification failed");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div className="rounded-xl border border-[var(--auth-border)] bg-[var(--auth-subtle)] p-5 text-center">
                <p className="text-sm text-[color:var(--auth-muted)]">OTP expires in</p>
                <p className="mt-2 text-2xl font-bold text-[color:var(--auth-link)]">
                  {formatCountdown(countdown)}
                </p>
              </div>
              <LightInput
                name="code"
                label="Enter OTP"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                required
                placeholder="Enter 6-digit OTP"
              />
              <p className="rounded-xl border border-sky-400/30 bg-sky-400/10 p-4 text-xs leading-5 text-[color:var(--auth-info)]">
                Email verification is required before login. Mobile verification will be added later
                without changing your account.
              </p>
              <button disabled={busy} className="advertiser-auth-submit min-h-12 disabled:opacity-60">
                {busy ? "Verifying…" : "Verify OTP"}
              </button>
              <button
                type="button"
                disabled={countdown > 540 || busy}
                onClick={async () => {
                  setBusy(true);
                  setMessage("");
                  try {
                    await api("/auth/resend-otp", {
                      method: "POST",
                      body: JSON.stringify({ email, purpose: "REGISTRATION" }),
                    });
                    setCountdown(600);
                    setSuccess("A new OTP has been sent.");
                  } catch (error) {
                    setMessage(error instanceof Error ? error.message : "Could not resend OTP");
                  } finally {
                    setBusy(false);
                  }
                }}
                className="mx-auto rounded-xl border border-[var(--auth-border)] bg-[var(--auth-subtle)] px-5 py-2.5 text-sm font-semibold text-[color:var(--auth-link)] disabled:opacity-40"
              >
                {countdown > 540 ? `Resend in ${countdown - 540}s` : "Resend OTP"}
              </button>
            </form>
          ) : null}

          {view === "forgot" ? (
            <form
              className="grid gap-5"
              onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setMessage("");
                const form = new FormData(event.currentTarget);
                const resetEmail = String(form.get("email"));
                try {
                  await api("/auth/forgot-password", {
                    method: "POST",
                    body: JSON.stringify({ email: resetEmail }),
                  });
                  setEmail(resetEmail);
                  setCountdown(600);
                  setView("reset");
                  setSuccess("If the account exists, a reset OTP has been sent.");
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : "Request failed");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LightInput name="email" label="Registered Email" type="email" required />
              <button disabled={busy} className="advertiser-auth-submit min-h-12">
                {busy ? "Sending…" : "Send Password Reset OTP"}
              </button>
            </form>
          ) : null}

          {view === "reset" ? (
            <form
              className="grid gap-5"
              onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setMessage("");
                const form = new FormData(event.currentTarget);
                const password = String(form.get("password"));
                if (password !== String(form.get("confirmPassword"))) {
                  setMessage("Passwords do not match");
                  setBusy(false);
                  return;
                }
                try {
                  await api("/auth/reset-password", {
                    method: "POST",
                    body: JSON.stringify({
                      email,
                      code: form.get("code"),
                      purpose: "PASSWORD_RESET",
                      password,
                    }),
                  });
                  setView("login");
                  setSuccess("Password reset successful. You can now login.");
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : "Password reset failed");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LightInput
                name="code"
                label="6-digit Reset OTP"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
              />
              <LightInput
                name="password"
                label="New Password"
                type="password"
                minLength={10}
                required
              />
              <LightInput
                name="confirmPassword"
                autoComplete="new-password"
                label="Confirm New Password"
                type="password"
                minLength={10}
                required
              />
              <button disabled={busy} className="advertiser-auth-submit min-h-12">
                {busy ? "Resetting…" : "Reset Password"}
              </button>
            </form>
          ) : null}

          {message ? <LightNotice>{message}</LightNotice> : null}
          {standalone && initialView === "register" ? (
            <Link href="/login" className="mt-6 block text-center text-sm font-semibold text-[color:var(--auth-link)]">
              Already registered? Login
            </Link>
          ) : view === "register" ? (
            <button
              className="mt-6 w-full text-center text-sm font-semibold text-[color:var(--auth-link)]"
              onClick={() => switchView("login")}
            >
              Already registered? Login
            </button>
          ) : view !== "login" ? (
            <button
              className="mt-6 w-full text-center text-sm font-semibold text-[color:var(--auth-link)]"
              onClick={() => switchView("login")}
            >
              Back to login
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

type SelectedPhoto = { id: string; file: File; url: string };

function AdForm({
  options,
  existing,
  busy,
  message,
  onSubmit,
  onCancel,
}: {
  options: AdOptions;
  existing: Ad | null;
  busy: boolean;
  message: string;
  onSubmit: (form: HTMLFormElement, turnstileToken: string, photos: SelectedPhoto[], photoOrder: string[], coverId: string, videoFile: File | null, saveDraft: boolean) => void;
  onCancel?: () => void;
}) {
  const existingStateId = existing?.locations[0]?.city.state.id;
  const existingCityId = existing?.locations[0]?.city.id;
  const existingAreaId = existing?.locations[0]?.area?.id;
  const availableStates = options.countries.find((country) => country.code === "IN")?.states ?? [];
  const [stateId, setStateId] = useState(availableStates.some((state) => state.id === existingStateId) ? existingStateId! : "");
  const stateCode = availableStates.find((state) => state.id === stateId)?.code;
  const [cities, setCities] = useState<City[]>([]);
  const [cityId, setCityId] = useState(stateId ? existingCityId ?? "" : "");
  const [cityStatus, setCityStatus] = useState(stateCode ? "Loading cities?" : "");
  const [cityRetry, setCityRetry] = useState(0);
  useEffect(() => {
    if (!stateCode) return;
    const controller = new AbortController();
    fetchIndiaLocations<City>(`cities/${encodeURIComponent(stateCode)}`, controller.signal)
      .then((result) => {
        setCities(result);
        setCityId((previous) => result.some((city) => city.id === previous) ? previous : "");
        setCityStatus(result.length ? "" : "No active cities in this state.");
      })
      .catch(() => {
        if (!controller.signal.aborted) setCityStatus("Could not load cities.");
      });
    return () => controller.abort();
  }, [stateCode, cityRetry]);
  const [categoryId, setCategoryId] = useState(existing?.categories[0]?.category.id ?? "");
  const [subcategory, setSubcategory] = useState(existing?.subcategory ?? "");
  const subcategories = (options.subcategories ?? []).filter((item) => item.parentId === categoryId);
  const selectedSubcategory = subcategories.some((item) => item.name === subcategory) ? subcategory : "";
  const [requestedCity, setRequestedCity] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [areaId, setAreaId] = useState(existingAreaId ?? "");
  const areas = cities.find((city) => city.id === cityId)?.areas ?? [];
  const existingPhotos = existing?.media.filter((item) => item.role !== "VIDEO") ?? [];
  const existingVideo = existing?.media.find((item) => item.role === "VIDEO");
  const [selectedPhotos, setSelectedPhotos] = useState<SelectedPhoto[]>([]);
  const [removedSavedPhotoIds, setRemovedSavedPhotoIds] = useState<string[]>([]);
  const [removingPhotoId, setRemovingPhotoId] = useState<string | null>(null);
  const [photoOrder, setPhotoOrder] = useState<string[]>(existingPhotos.map((item) => item.mediaId));
  const [coverId, setCoverId] = useState(existingPhotos.find((item) => item.role === "PRIMARY")?.mediaId ?? existingPhotos[0]?.mediaId ?? "");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState("");
  const [cropId, setCropId] = useState<string | null>(null);
  const [paymentPreview, setPaymentPreview] = useState(existing?.paymentProofUrl ? adMediaUrl(existing.paymentProofUrl) : "");
  const [formMessage, setFormMessage] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [previewTitle, setPreviewTitle] = useState(existing?.adTitle ?? "");
  const [previewPrice, setPreviewPrice] = useState(existing?.pricingNotes ?? "");
  const [descriptionLength, setDescriptionLength] = useState(existing?.fullBio?.length ?? 0);
  const [selectedPlan, setSelectedPlan] = useState<"PRIME" | "VIP" | "HIGHLIGHT">(
    existing?.promotionPlan ?? "PRIME",
  );
  const planSettings = options.promotion?.plans;
  const paymentQrUrl = options.promotion?.payment.qrUrl || defaultPaymentQrUrl;
  const paymentUpiId = options.promotion?.payment.upiId || defaultPaymentUpiId;
  const paymentAccountName = options.promotion?.payment.accountName || defaultPaymentAccountName;
  const formatPrice = (amount: number) => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 0,
  }).format(amount);
  const formRef = useRef<HTMLFormElement>(null);
  const coverPhoto = selectedPhotos.find((photo) => photo.id === coverId)?.url;
  const savedCover = existingPhotos.find((photo) => photo.mediaId === coverId && !removedSavedPhotoIds.includes(photo.mediaId));
  const previewPhoto = coverPhoto ?? (savedCover ? adMediaUrl(savedCover.media.secureUrl) : "");
  const previewCity = cities.find((city) => city.id === cityId)?.name;

  const addPhotos = (files: File[]) => {
    if (files.length + photoOrder.length > 10) {
      setFormMessage("Maximum 10 photos upload kar sakte hain.");
      return;
    }
    if (files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setFormMessage("Each photo must be JPG, PNG or WebP and 5 MB or smaller.");
      return;
    }
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) }));
    setSelectedPhotos((current) => [...current, ...added]);
    setPhotoOrder((current) => [...current, ...added.map((photo) => photo.id)]);
    if (!coverId && added[0]) setCoverId(added[0].id);
    setFormMessage("");
  };

  const movePhoto = (id: string, direction: -1 | 1) => {
    setPhotoOrder((current) => {
      const index = current.indexOf(id);
      const next = index + direction;
      if (index < 0 || next < 0 || next >= current.length) return current;
      const copy = [...current];
      [copy[index], copy[next]] = [copy[next]!, copy[index]!];
      return copy;
    });
  };

  const validateStep = (section: 1 | 2 | 3 | 4) => {
    const form = formRef.current;
    if (!form) return false;
    const issue = section === 2 && !cities.some((city) => city.id === cityId)
      ? "Choose an active city before continuing."
      : section === 1 && !form.querySelector('input[name="languages"]:checked')
      ? "Select at least one language."
      : section === 2 && (form.elements.namedItem("contactVisibility") as HTMLSelectElement | null)?.value === "PUBLIC" &&
        !["contactPhone", "contactWhatsapp", "contactTelegram", "contactEmail"].some((name) =>
          (form.elements.namedItem(name) as HTMLInputElement | null)?.value.trim())
        ? "Add at least one public contact method, or choose to hide contact details."
        : section === 3 && !photoOrder.length ? "Upload at least one photo." : "";
    const fields = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      `[data-wizard-step="${section}"] input, [data-wizard-step="${section}"] select, [data-wizard-step="${section}"] textarea`,
    ));
    const invalid = fields.find((field) => !field.checkValidity());
    if (!issue && !invalid) return true;
    setReviewing(section === 4);
    const details = (invalid ?? (section === 1 ? form.querySelector('input[name="languages"]') : null))?.closest("details");
    if (details) details.open = true;
    setFormMessage(issue || "Please complete the required fields in this section.");
    requestAnimationFrame(() => {
      invalid?.scrollIntoView({ behavior: "smooth", block: "center" });
      invalid?.reportValidity();
    });
    return false;
  };

  const openReview = () => {
    for (const section of [1, 2, 3] as const) if (!validateStep(section)) return;
    setFormMessage("");
    setReviewing(true);
    formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const saveAsDraft = () => {
    if (!formRef.current || !validateStep(1) || !validateStep(2)) return;
    if ((photoOrder.length || videoFile) && !validateStep(3)) return;
    onSubmit(formRef.current, turnstileToken, selectedPhotos, photoOrder, coverId, videoFile, true);
  };

  const selectedServices = useMemo(
    () => new Set(existing?.services.map((item) => item.service.id) ?? []),
    [existing],
  );
  const selectedAvailability = useMemo(
    () => new Set(existing?.availabilitySlots ?? []),
    [existing],
  );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        if (!reviewing) {
          openReview();
          return;
        }
        for (const section of [1, 2, 3, 4] as const) if (!validateStep(section)) return;
        onSubmit(event.currentTarget, turnstileToken, selectedPhotos, photoOrder, coverId, videoFile, false);
      }}
      className="advertiser-auth post-ad-composer"
    >
      <header className="post-ad-heading">
        <div className="flex items-center gap-3">
          <span className="post-ad-heading-icon"><PlusCircle size={26} /></span>
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight">{existing ? "Edit Post" : "Add New Post"}</h1>
            <p className="text-sm text-muted">Create your listing and reach more people</p>
          </div>
        </div>
        <nav aria-label="Post sections" className="post-ad-progress">
          <button type="button" aria-current={!reviewing ? "step" : undefined} onClick={() => setReviewing(false)}><span>1</span>Post Details</button>
          <button type="button" onClick={() => { setReviewing(false); requestAnimationFrame(() => document.getElementById("post-ad-media")?.scrollIntoView({ block: "start", behavior: "smooth" })); }}><span>2</span>Media</button>
          <a href="#post-ad-plan"><span>3</span>Plan</a>
          <button type="button" aria-current={reviewing ? "step" : undefined} onClick={openReview}><span>4</span>Review</button>
        </nav>
      </header>
      <div className="post-ad-main min-w-0">
        <div className="post-ad-card" hidden={reviewing}>
        {existing?.status === "PUBLISHED" && (
          <p className="advertiser-form-warning mt-2 rounded-lg border px-3 py-2 text-sm leading-5">
            Saving changes takes this post offline until an admin approves the update.
          </p>
        )}
        {(!options.categories.length || !options.countries.length) && (
          <p className="advertiser-form-warning mt-2 rounded-lg border px-3 py-2 text-sm leading-5">
            Categories or locations are not configured yet. An admin needs to publish them before an ad can be submitted.
          </p>
        )}
        <div data-wizard-step="1" className="space-y-4">
          <FormSection title="Basic Information" icon={FileText}>
            <LightInput
              name="adTitle"
              label="Post Title *"
              value={previewTitle}
              onChange={(event) => setPreviewTitle(event.target.value)}
              minLength={5}
              maxLength={100}
              required
              placeholder="e.g. Premium independent listing in Mumbai"
              wrapperClass="sm:col-span-2"
            />
            <label>
              <LightLabel>Category *</LightLabel>
              <select
                name="categoryId"
                className={lightFieldClass}
                value={categoryId}
                onChange={(event) => { setCategoryId(event.target.value); setSubcategory(""); }}
                required
              >
                <option value="">Select Category</option>
                {options.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <LightLabel>Subcategory</LightLabel>
              <select name="subcategory" className={lightFieldClass} value={selectedSubcategory}
                onChange={(event) => setSubcategory(event.target.value)}>
                <option value="">{!categoryId ? "Select a category first" : subcategories.length ? "Select Subcategory" : "No subcategories available"}</option>
                {subcategories.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
              </select>
            </label>
            <label>
              <LightLabel>Profile Type *</LightLabel>
              <select name="profileType" className={lightFieldClass} defaultValue={existing?.profileType ?? "INDIVIDUAL"} required>
                <option value="INDIVIDUAL">Individual</option>
                <option value="AGENCY">Agency</option>
              </select>
            </label>
            <LightTextArea
              name="fullBio"
              label="Description *"
              defaultValue={existing?.fullBio}
              minLength={50}
              maxLength={10000}
              rows={4}
              onChange={(event) => setDescriptionLength(event.target.value.length)}
              required
              wrapperClass="sm:col-span-2"
              placeholder="Describe your advertisement, availability, boundaries and relevant details"
            />
            <p className="-mt-2 text-right text-xs text-muted sm:col-span-2">{descriptionLength} / 10,000</p>
            <LightInput
              name="pricingNotes"
              label="Price (Optional)"
              value={previewPrice}
              onChange={(event) => setPreviewPrice(event.target.value)}
              placeholder="e.g. 2,000"
              wrapperClass="sm:col-span-2"
            />
          </FormSection>

          <details className="post-ad-more">
            <summary>Profile, languages and availability</summary>
          <FormSection title="Ad Details">
            <LightInput
              name="displayName"
              label="Display Name *"
              defaultValue={existing?.displayName}
              minLength={2}
              maxLength={100}
              required
            />
            <div className="sm:col-span-2">
              <LightLabel>Languages * (select all that apply)</LightLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {["English", "Hindi", "Bengali", "Tamil", "Telugu", "Marathi", "Gujarati", "Punjabi", "Kannada", "Malayalam", "Urdu", "Arabic", "French", "Spanish", ...((existing?.languages ?? []).filter((language) => !["English", "Hindi", "Bengali", "Tamil", "Telugu", "Marathi", "Gujarati", "Punjabi", "Kannada", "Malayalam", "Urdu", "Arabic", "French", "Spanish"].includes(language)))].map((language) => (
                  <ChipCheckbox key={language} name="languages" value={language} defaultChecked={existing?.languages.includes(language)} />
                ))}
              </div>
            </div>
            <LightTextArea
              name="shortIntro"
              label="Short Introduction *"
              defaultValue={existing?.shortIntro}
              minLength={20}
              maxLength={500}
              rows={3}
              required
              wrapperClass="sm:col-span-2"
            />
          </FormSection>

          <FormSection title="Personal Details">
            <label>
              <LightLabel>Gender</LightLabel>
              <select
                name="gender"
                className={lightFieldClass}
                defaultValue={existing?.gender ?? ""}
              >
                <option value="">Select Gender</option>
                <option>Woman</option>
                <option>Man</option>
                <option>Trans Woman</option>
                <option>Trans Man</option>
                <option>Non-binary</option>
              </select>
            </label>
            <LightInput
              name="age"
              label="Age *"
              type="number"
              min={18}
              max={99}
              defaultValue={existing?.age}
              required
            />
            <LightInput
              name="nationality"
              label="Nationality"
              defaultValue={existing?.nationality}
            />
            <LightInput name="ethnicity" label="Ethnicity" defaultValue={existing?.ethnicity} />
            <LightInput name="eyeColor" label="Eye Color" defaultValue={existing?.eyeColor} />
            <LightInput name="hairColor" label="Hair Color" defaultValue={existing?.hairColor} />
            <LightInput
              name="weightKg"
              label="Weight (kg)"
              type="number"
              min={25}
              max={300}
              defaultValue={existing?.weightKg}
            />
            <LightInput
              name="heightCm"
              label="Height (cm)"
              type="number"
              min={100}
              max={250}
              defaultValue={existing?.heightCm}
            />
            <label>
              <LightLabel>Body Type</LightLabel>
              <select
                name="bodyType"
                className={lightFieldClass}
                defaultValue={existing?.bodyType ?? ""}
              >
                <option value="">Select Body Type</option>
                <option>Slim</option>
                <option>Athletic</option>
                <option>Average</option>
                <option>Curvy</option>
                <option>Plus Size</option>
              </select>
            </label>
            <LightInput
              name="bust"
              label="Bust"
              defaultValue={existing?.bust}
              placeholder="Optional"
            />
            <label>
              <LightLabel>Attention To</LightLabel>
              <select
                name="attentionTo"
                className={lightFieldClass}
                defaultValue={existing?.attentionTo ?? ""}
              >
                <option value="">Select</option>
                <option>Men</option>
                <option>Women</option>
                <option>Couples</option>
                <option>Everyone</option>
              </select>
            </label>
            <label className="sm:col-span-2">
              <LightLabel>Place of Service</LightLabel>
              <select
                name="placeOfService"
                className={lightFieldClass}
                defaultValue={existing?.placeOfService ?? ""}
              >
                <option value="">Select</option>
                <option>Incalls</option>
                <option>Outcalls</option>
                <option>Incalls and Outcalls</option>
                <option>Online</option>
              </select>
            </label>
          </FormSection>

          <FormSection title="Availability">
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {["Morning", "Afternoon", "Evening", "Night", "Overnight", "24 Hours"].map((slot) => (
                <ChipCheckbox
                  key={slot}
                  name="availabilitySlots"
                  value={slot}
                  defaultChecked={selectedAvailability.has(slot)}
                />
              ))}
            </div>
            <LightInput
              name="availability"
              label="Availability Notes"
              defaultValue={existing?.availability}
              wrapperClass="sm:col-span-2"
              placeholder="Add schedule, notice period or special timing"
            />
          </FormSection>

          <FormSection title="Services Included">
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {options.services.map((service) => (
                <ChipCheckbox
                  key={service.id}
                  name="serviceIds"
                  value={service.id}
                  label={service.name}
                  defaultChecked={selectedServices.has(service.id)}
                />
              ))}
            </div>
          </FormSection>

          </details>
        </div>

        <div data-wizard-step="2" className="space-y-4">
          <FormSection title="Location">
            <label>
              <LightLabel>Country</LightLabel>
              <input value="India" readOnly className={lightFieldClass} />
            </label>
            <div>
              <LightLabel>State / Union territory *</LightLabel>
              <SearchableLocation label="Search state" className={lightFieldClass} value={stateId} required
                options={availableStates.map(({ id, name }) => ({ value: id, label: name }))}
                onChange={(next) => { setStateId(next); setCities([]); setCityId(""); setAreaId(""); setRequestMessage(""); setCityStatus(next ? "Loading cities?" : ""); }} />
            </div>
            <div>
              <LightLabel>City *</LightLabel>
              <SearchableLocation key={`${stateId}-${cities.length}`} label="Search city" name={cityId === "other" ? undefined : "cityId"}
                className={lightFieldClass} value={cityId} required disabled={!stateId || cityStatus === "Loading cities?" || cityStatus.startsWith("Could")}
                options={[...cities.map(({ id, name }) => ({ value: id, label: name })), { value: "other", label: "Other City" }]}
                onChange={(next) => { setCityId(next); setAreaId(""); setRequestMessage(""); }} />
              {cityStatus && <p role="status" className="mt-2 text-sm text-muted">{cityStatus}</p>}
              {cityStatus.startsWith("Could") && <button type="button" className="text-sm underline" onClick={() => {
                setCityStatus("Loading cities?"); setCityRetry((value) => value + 1);
              }}>Retry cities</button>}
              {cityId === "other" && (
                <div className="mt-3 space-y-2">
                  <input aria-label="Missing city name" placeholder="Enter your city" className={lightFieldClass}
                    maxLength={100} value={requestedCity} onChange={(event) => setRequestedCity(event.target.value)} />
                  <button type="button" className="rust-button" disabled={requestBusy || requestedCity.trim().length < 2}
                    onClick={async () => {
                      setRequestBusy(true);
                      try {
                        await api("/advertiser/locations/requests", { method: "POST",
                          body: JSON.stringify({ stateId, name: requestedCity }) });
                        setRequestMessage("City sent for approval. It will appear once an admin enables it.");
                        setRequestedCity("");
                      } catch (error) {
                        setRequestMessage(error instanceof Error ? error.message : "Could not request the city.");
                      } finally {
                        setRequestBusy(false);
                      }
                    }}>Request city</button>
                  <p role="status" className="text-sm text-muted">{requestMessage}</p>
                </div>
              )}
            </div>
            <label>
              <LightLabel>Area</LightLabel>
              <select name="areaId" className={lightFieldClass} value={areaId} onChange={(event) => setAreaId(event.target.value)}>
                <option value="">All Areas</option>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
          </FormSection>

          <FormSection title="Contact">
            <LightInput
              name="contactPhone"
              label="Phone Number"
              type="tel"
              defaultValue={existing?.contactPhone}
            />
            <LightInput
              name="contactWhatsapp"
              label="WhatsApp Number"
              type="tel"
              defaultValue={existing?.contactWhatsapp}
            />
            <LightInput
              name="contactTelegram"
              label="Telegram Username / Link"
              defaultValue={existing?.contactTelegram}
            />
            <LightInput
              name="contactEmail"
              label="Public Contact Email"
              type="email"
              defaultValue={existing?.contactEmail}
            />
            <p className="text-xs leading-5 text-muted sm:col-span-2">
              At least one contact method is required. Only entered contact details appear publicly.
            </p>
            <label className="sm:col-span-2">
              <LightLabel>Contact Visibility *</LightLabel>
              <select name="contactVisibility" className={lightFieldClass} defaultValue={existing?.contactVisibility ?? "PUBLIC"} required>
                <option value="PUBLIC">Show entered contact details publicly</option>
                <option value="HIDDEN">Hide contact details publicly</option>
              </select>
            </label>
          </FormSection>

        </div>

        <div data-wizard-step="3" id="post-ad-media" className="scroll-mt-28 space-y-4">
          <FormSection title="Photos & Videos" icon={ImagePlus}>
            <div className="post-ad-media-grid sm:col-span-2">
              <label onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); addPhotos(Array.from(event.dataTransfer.files)); }}
                className="advertiser-dropzone block cursor-pointer rounded-xl border border-dashed p-4 text-center transition">
                <Upload className="mx-auto" size={30} aria-hidden="true" />
                <span className="mt-2 block font-bold">Upload Photos</span><span className="block text-xs text-muted">or drag and drop</span>
                <span className="mt-1 block text-xs text-muted">JPG, PNG or WebP; up to 5 MB each; 1 to 10 photos</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
                  onChange={(event) => { addPhotos(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
              </label>
            {photoOrder.length > 0 && (
              <div className="post-ad-thumbnails">
                {photoOrder.map((id, index) => {
                  const saved = existingPhotos.find((item) => item.mediaId === id && !removedSavedPhotoIds.includes(id));
                  const selected = selectedPhotos.find((item) => item.id === id);
                  const url = saved?.media.secureUrl ? adMediaUrl(saved.media.secureUrl) : selected?.url;
                  if (!url) return null;
                  return <div key={id} className="rounded-xl border border-[var(--auth-border)] bg-[var(--auth-panel)] p-2">
                    <AdPhoto src={url} alt={saved?.media.altText ?? "Photo preview"} width={180} height={225} className="aspect-[4/5] w-full rounded-lg object-cover" />
                    <label className="mt-2 flex items-center gap-1 text-xs text-paper">
                      <input type="radio" name="coverPhoto" checked={coverId === id} onChange={() => setCoverId(id)} className="accent-[var(--theme-red)]" /> Cover photo
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1">
                      <button type="button" disabled={index === 0} onClick={() => movePhoto(id, -1)} className="rounded border border-brand/35 px-2 py-1 text-xs disabled:opacity-40" aria-label="Move photo earlier">?</button>
                      <button type="button" disabled={index === photoOrder.length - 1} onClick={() => movePhoto(id, 1)} className="rounded border border-brand/35 px-2 py-1 text-xs disabled:opacity-40" aria-label="Move photo later">?</button>
                      {selected && <button type="button" onClick={() => setCropId(id)} className="rounded border border-brand/35 px-2 py-1 text-xs">Crop</button>}
                      {selected && <button type="button" onClick={() => { URL.revokeObjectURL(selected.url); setSelectedPhotos((current) => current.filter((photo) => photo.id !== id)); setPhotoOrder((current) => current.filter((photoId) => photoId !== id)); if (coverId === id) setCoverId(photoOrder.find((photoId) => photoId !== id) ?? ""); }} className="rounded border border-brand/35 px-2 py-1 text-xs">Remove</button>}
                      {saved && existing && <button type="button" disabled={removingPhotoId !== null || busy} onClick={async () => {
                        setRemovingPhotoId(id);
                        setFormMessage("");
                        try {
                          await api(`/advertiser/ads/${existing.id}/media/${id}`, { method: "DELETE" });
                          setRemovedSavedPhotoIds((current) => [...current, id]);
                          setPhotoOrder((current) => current.filter((photoId) => photoId !== id));
                          if (coverId === id) setCoverId(photoOrder.find((photoId) => photoId !== id) ?? "");
                        } catch (error) {
                          setFormMessage(error instanceof Error ? error.message : "Photo remove nahi ho payi.");
                        } finally {
                          setRemovingPhotoId(null);
                        }
                      }} className="rounded border border-brand/35 px-2 py-1 text-xs disabled:opacity-40">{removingPhotoId === id ? "Removing…" : "Remove"}</button>}
                    </div>
                  </div>;
                })}
              </div>
            )}
            </div>
            <div className="sm:col-span-2">
              <LightLabel>Video (optional, MP4 or WebM, max 50 MB)</LightLabel>
              {existingVideo && <p className="mt-2 text-xs text-muted">A video is already attached to this ad.</p>}
              <input type="file" accept="video/mp4,video/webm" disabled={Boolean(existingVideo)} className={lightFieldClass}
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  if (file && (file.size > 50 * 1024 * 1024 || !["video/mp4", "video/webm"].includes(file.type))) {
                    setFormMessage("Select an MP4 or WebM video up to 50 MB."); event.target.value = ""; return;
                  }
                  if (videoPreview) URL.revokeObjectURL(videoPreview);
                  setVideoFile(file);
                  setVideoPreview(file ? URL.createObjectURL(file) : "");
                }} />
              {(videoPreview || existingVideo) && <video src={videoPreview || (existingVideo ? adMediaUrl(existingVideo.media.secureUrl) : "")} controls className="mt-3 max-h-64 w-full rounded-xl" />}
            </div>
            <p className="text-xs leading-5 text-muted sm:col-span-2">Photos are compressed and stored in Cloudflare R2. All media is subject to admin moderation.</p>
          </FormSection>

          <h2 className="flex items-center gap-2 text-lg font-extrabold"><ShieldCheck size={21} className="text-brand" /> Verification &amp; Consent</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="adultConfirmed" required className="size-4 accent-[var(--theme-red)]" /> I confirm I am 18 years or older.</label>
          <label className="advertiser-consent-box flex gap-3 rounded-xl border p-4 text-sm leading-6">
            <input type="checkbox" name="mediaConsentConfirmed" required className="mt-1 size-4 accent-[#b64131]" />
            <span>
              I confirm I am an independent adult service provider, or I am authorized to post on
              their behalf. I agree to the Terms, Content Policy and Advertiser Guidelines and
              confirm I own or license every photo and video.
            </span>
          </label>
        </div>
        </div>

        {!reviewing && <>
          {formMessage && <LightNotice>{formMessage}</LightNotice>}
          {message && <LightNotice>{message}</LightNotice>}
          <div className="post-ad-card post-ad-actions">
            {(!existing || existing.status === "DRAFT") && <button type="button" onClick={saveAsDraft} disabled={busy} className={darkOutlineButtonClass}><Save size={18} /> Save as Draft</button>}
            {onCancel && <button type="button" onClick={onCancel} className={darkOutlineButtonClass}>Cancel</button>}
            <button type="button" onClick={openReview} disabled={busy} className="rust-button flex min-h-11 items-center justify-center gap-2 px-5">Review &amp; Continue <ArrowRight size={18} /></button>
          </div>
        </>}

        <div data-wizard-step="4" hidden={!reviewing} className="space-y-4">
          <section className="post-ad-card">
            <h2 className="text-xl font-extrabold">Review and submit</h2>
            <p className="mt-2 text-sm text-muted">{previewTitle} ? {previewCity} ? {photoOrder.length} {photoOrder.length === 1 ? "photo" : "photos"}</p>
          </section>
          <section className="advertiser-payment-panel grid gap-5 rounded-3xl border p-5 shadow-lg sm:p-7 md:grid-cols-[260px_1fr]">
            <div className="advertiser-dropzone flex min-h-64 items-center justify-center rounded-2xl border border-dashed p-4 text-center">
              {paymentQrUrl ? (
                // QR URL is merchant-configured and may be hosted outside Next.js image domains.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={paymentQrUrl}
                  alt={`${paymentAccountName} payment QR code`}
                  className="mx-auto aspect-square w-full max-w-56 rounded-xl bg-white object-contain p-2 shadow-md"
                />
              ) : (
                <div>
                  <QrCode className="mx-auto text-[#b64131]" size={82} strokeWidth={1.4} />
                  <p className="mt-3 text-sm font-bold text-[color:var(--auth-text)]">Merchant QR awaiting setup</p>
                  <p className="mt-2 text-xs leading-5 text-muted">
                    Admin must configure the real payment QR before accepting a payment.
                  </p>
                </div>
              )}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">
                Step 3 · Pay and upload proof
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold">
                Pay {selectedPlan.toLowerCase()} plan
              </h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                Scan the QR, complete payment, then upload a clear screenshot. Admin verifies the
                payment first and publishes the ad only after content approval.
              </p>
              <div className="advertiser-info-box mt-4 rounded-xl border p-4 text-sm">
                <p>
                  <strong>Account:</strong> {paymentAccountName}
                </p>
                {paymentUpiId ? (
                  <p className="mt-1">
                    <strong>UPI ID:</strong> {paymentUpiId}
                  </p>
                ) : null}
              </div>
              <label className="advertiser-dropzone mt-5 block cursor-pointer rounded-2xl border border-dashed p-5 text-center transition">
                <Upload className="mx-auto text-brand" size={28} />
                <span className="mt-2 block font-bold text-brand">
                  Upload payment screenshot *
                </span>
                <span className="mt-1 block text-xs text-muted">
                  PNG, JPG or WEBP · max 8 MB
                </span>
                <input
                  name="paymentProof"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required={!existing?.paymentProofMediaId}
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    if (file.size > 5 * 1024 * 1024) {
                      event.target.value = "";
                      setPaymentPreview(existing?.paymentProofUrl ?? "");
                      setFormMessage("Payment screenshot must be 5 MB or smaller.");
                      return;
                    }
                    setFormMessage("");
                    setPaymentPreview(URL.createObjectURL(file));
                  }}
                />
              </label>
              {paymentPreview ? (
                // Object URLs and existing payment proof URLs are temporary review previews.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={paymentPreview}
                  alt="Selected payment screenshot preview"
                  className="mt-4 max-h-48 w-full rounded-xl border border-[#d64f7b]/35 bg-black/30 object-contain p-2"
                />
              ) : null}
              <label className="mt-5 block">
                <LightLabel>Payment reference / UTR (optional)</LightLabel>
                <input
                  name="paymentReference"
                  maxLength={100}
                  defaultValue={existing?.paymentReference}
                  className={lightFieldClass}
                  placeholder="Enter UTR or transaction reference"
                />
              </label>
            </div>
          </section>

          <TurnstileWidget action="advertiser_submit" theme="dark" onToken={setTurnstileToken} />
          {formMessage ? <LightNotice>{formMessage}</LightNotice> : null}
          {message ? <LightNotice>{message}</LightNotice> : null}
          <div className="flex flex-wrap justify-between gap-3 border-t border-[#d64f7b]/25 pt-6">
            <button type="button" onClick={() => setReviewing(false)} className={darkOutlineButtonClass}>
              <ChevronLeft size={18} /> Back
            </button>
            <button disabled={busy} className="rust-button min-h-12 px-8 disabled:opacity-60">
              {busy ? "Uploading and submitting…" : "Submit Payment & Ad"}
            </button>
            {onCancel ? (
              <button type="button" onClick={onCancel} className={darkOutlineButtonClass}>
                Cancel
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <aside className="post-ad-aside min-w-0" aria-label="Listing guidance and preview">
        <section className="post-ad-card post-ad-guidelines">
          <h2><Info size={22} /> Post Guidelines</h2>
          <ul>
            {["Use clear and recent photos.", "Write a genuine and detailed description.", "Provide accurate location and availability.", "Follow our content and legal policies."].map((line) =>
              <li key={line}><Check size={17} />{line}</li>)}
          </ul>
        </section>
        <section className="post-ad-card">
          <h2><Eye size={22} /> Post Preview</h2>
          <div className="post-ad-preview">
            {previewPhoto ? <AdPhoto src={previewPhoto} alt="Selected cover photo" width={380} height={280} className="h-[clamp(190px,24vw,280px)] w-full bg-[var(--theme-background)] object-contain" />
              : <div className="post-ad-preview-empty"><ImagePlus size={28} /> Upload a photo to preview your post</div>}
            <div className="space-y-1 p-3">
              <p className="break-words text-sm font-bold">{previewTitle.trim() || "Your Post Title"}</p>
              <div className="flex flex-wrap justify-between gap-1 text-sm">
                <span className="flex items-center gap-1 text-muted"><MapPin size={15} className="text-brand" />{previewCity || "Select a city"}</span>
                {previewPrice.trim() && <strong className="break-all text-brand">{/^\d[\d,.]*$/.test(previewPrice.trim()) ? "?" : ""}{previewPrice.trim()}</strong>}
              </div>
            </div>
          </div>
        </section>
        <section id="post-ad-plan" className="post-ad-card scroll-mt-28">
          <h2><Layers size={22} /> Choose Promotion Plan</h2>
          {!planSettings ? <p role="status" className="text-sm text-muted">Promotion plans are unavailable.</p> : planCards.map((plan) => {
            const terms = planSettings[plan.id];
            const Icon = plan.icon;
            return <label key={plan.id} className={"post-ad-plan-option" + (selectedPlan === plan.id ? " is-active" : "")}>
              <input type="radio" name="promotionPlan" value={plan.id} checked={selectedPlan === plan.id}
                onChange={() => setSelectedPlan(plan.id)} className="size-4 shrink-0 accent-[var(--theme-red)]" />
              <span className="min-w-0">
                <strong className="flex items-center gap-1"><Icon size={16} className="text-brand" />{plan.name}</strong>
                <small className="text-muted">{terms.window}</small>
              </span>
              <span className="post-ad-price">{formatPrice(terms.amount)} / {terms.durationDays}d</span>
            </label>;
          })}
        </section>
      </aside>
      {cropId && selectedPhotos.find((photo) => photo.id === cropId) && (
        <PhotoCropEditor key={cropId} file={selectedPhotos.find((photo) => photo.id === cropId)!.file}
          url={selectedPhotos.find((photo) => photo.id === cropId)!.url} onCancel={() => setCropId(null)}
          onApply={(file) => {
            const photo = selectedPhotos.find((item) => item.id === cropId);
            if (!photo) return;
            const url = URL.createObjectURL(file);
            setSelectedPhotos((current) => current.map((item) => item.id === cropId ? { ...item, file, url } : item));
            URL.revokeObjectURL(photo.url);
            setCropId(null);
          }} />
      )}
    </form>
  );
}

function FormSection({ title, icon: Icon, children }: { title: string; icon?: typeof FileText; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-5 border-t border-[#d64f7b]/25 pt-6 sm:grid-cols-2">
      <legend className="mb-3 flex w-full items-center gap-2 text-lg font-extrabold">
        {Icon && <Icon size={21} className="text-brand" />}{title}
      </legend>
      {children}
    </fieldset>
  );
}

function ChipCheckbox({
  name,
  value,
  label = value,
  defaultChecked,
}: {
  name: string;
  value: string;
  label?: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="relative inline-flex cursor-pointer">
      <input
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="peer absolute inset-0 size-full cursor-pointer opacity-0"
      />
      <span className="advertiser-choice-chip inline-flex rounded-full border px-4 py-2 text-sm transition">
        {label}
      </span>
    </label>
  );
}

function SupportLinks() {
  return (
    <div className="mt-3 flex flex-wrap gap-3 text-sm font-bold">
      {supportWhatsapp ? (
        <a
          className="text-emerald-700"
          target="_blank"
          rel="noreferrer"
          href={`https://wa.me/${supportWhatsapp}`}
        >
          WhatsApp support
        </a>
      ) : null}
      {supportTelegram ? (
        <a
          className="text-sky-700"
          target="_blank"
          rel="noreferrer"
          href={
            supportTelegram.startsWith("http")
              ? supportTelegram
              : `https://t.me/${supportTelegram.replace(/^@/, "")}`
          }
        >
          Telegram support
        </a>
      ) : null}
      {supportEmail ? (
        <a className="text-[#b64131]" href={`mailto:${supportEmail}`}>
          Email support
        </a>
      ) : null}
    </div>
  );
}

function maskEmail(email: string) {
  const [localPart, domain] = email.split("@");
  if (!domain) return email;
  const name = localPart ?? "";
  return `${name.slice(0, 2)}${"*".repeat(Math.max(3, name.length - 2))}@${domain}`;
}
function formatCountdown(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
const darkOutlineButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--auth-border)] bg-[var(--auth-panel)] px-4 py-2.5 font-bold text-[color:var(--auth-text)] transition hover:bg-[var(--auth-subtle)]";
const lightFieldClass =
  "advertiser-form-field min-h-12 w-full rounded-xl border px-4 outline-none transition focus:border-[var(--theme-red)] focus:ring-2 focus:ring-[var(--theme-red)]/20";
function LightLabel({ children }: { children: React.ReactNode }) {
  return <span className="mb-2 block text-sm font-bold text-[color:var(--auth-text)]">{children}</span>;
}
function LightInput({
  label,
  wrapperClass = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; wrapperClass?: string }) {
  return (
    <label className={wrapperClass}>
      <LightLabel>{label}</LightLabel>
      <input {...props} className={lightFieldClass} />
    </label>
  );
}
function LightTextArea({
  label,
  wrapperClass = "",
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; wrapperClass?: string }) {
  return (
    <label className={wrapperClass}>
      <LightLabel>{label}</LightLabel>
      <textarea {...props} className={`${lightFieldClass} py-3`} />
    </label>
  );
}
function LightNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      {children}
    </p>
  );
}
function LightTag({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-[var(--theme-active)] px-3 py-1 text-paper">{children}</span>;
}
function Panel({ children }: { children: React.ReactNode }) {
  return <div className="surface-border rounded-[24px] bg-surface p-6 sm:p-8">{children}</div>;
}
