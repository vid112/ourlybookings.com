import { profilePath } from "@/lib/profile-path";
import { Mail, Phone, Send } from "lucide-react";
import Link from "next/link";
import type { DirectoryProfile } from "@/lib/directory";

function WhatsAppIcon({ size }: { size: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.5 11.7a8.5 8.5 0 0 1-12.6 7.4L4 20.2l1.1-3.8a8.5 8.5 0 1 1 15.4-4.7Z" />
      <path d="m9.4 8.2 1.3 2-1 1a7 7 0 0 0 3.1 3.1l1-1 2 1.3c-.3 1.4-1.4 1.7-2.6 1.3a9.5 9.5 0 0 1-5.1-5.1c-.4-1.2-.1-2.3 1.3-2.6Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function telegramHref(value?: string) {
  const contact = value?.trim();
  if (!contact) return;
  const handle = contact.match(/^@?([\w]+)$/)?.[1];
  if (handle) return `https://t.me/${handle}`;

  const url = URL.parse(contact.startsWith("t.me/") ? `https://${contact}` : contact);
  if (url && ["https:", "http:"].includes(url.protocol) && ["t.me", "telegram.me"].includes(url.hostname)
    && !url.username && !url.password && !url.port && url.pathname !== "/") {
    url.protocol = "https:";
    return url.href;
  }
}

export function ProfileContactActions({
  profile,
  compact = false,
}: {
  profile: DirectoryProfile;
  compact?: boolean;
}) {
  const phone = profile.contactPhone?.trim();
  const whatsapp = profile.contactWhatsapp?.trim();
  const whatsappUrl = whatsapp ? URL.parse(whatsapp) : null;
  const whatsappPhone = whatsappUrl?.hostname === "wa.me"
    ? whatsappUrl.pathname.slice(1)
    : whatsappUrl?.hostname === "api.whatsapp.com"
      ? whatsappUrl.searchParams.get("phone")
      : whatsappUrl ? undefined : whatsapp;
  const whatsappDigits = whatsappPhone?.replace(/\D/g, "");
  const email = profile.contactEmail?.trim();
  const links = [
    { label: "Call", href: phone && `tel:${phone}`, icon: Phone, color: "brand-gradient text-white" },
    { label: "WhatsApp", href: whatsappDigits && `https://wa.me/${whatsappDigits}`, icon: WhatsAppIcon, color: "bg-emerald-700 text-white hover:bg-emerald-800", external: true },
    { label: "Telegram", href: telegramHref(profile.contactTelegram), icon: Send, color: "bg-sky-700 text-white hover:bg-sky-800", external: true },
    { label: "Email", href: email && `mailto:${email}`, icon: Mail, color: "border border-[var(--theme-outline)] text-paper hover:bg-surface-2" },
  ];

  const availableLinks = profile.isDemo ? [] : links.filter((link) => link.href);
  if (compact && !availableLinks.length) {
    return <Link href={profilePath(profile)} className="col-span-2 inline-flex min-h-11 items-center justify-center rounded-lg border border-brand/45 px-2.5 text-xs font-bold text-brand hover:bg-brand/10 sm:min-h-0 sm:py-2">View</Link>;
  }

  if (profile.isDemo) return null;

  return availableLinks.map(({ label, href, icon: Icon, color, external }) => {
    const layout = compact
      ? "inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold sm:h-12 sm:w-14 sm:min-h-0 sm:shrink-0 sm:p-0" + (label === "Email" ? " lg:w-[76px]" : " lg:w-[104px]")
      : "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2.5 py-3 font-bold sm:px-6 sm:py-4";
    return (
      <a
        key={label}
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        aria-label={label}
        title={compact ? label : undefined}
        className={`${color} ${layout}`}
      >
        <Icon size={19} aria-hidden="true" />
        {compact ? <span className="sm:hidden">{label}</span> : label}
      </a>
    );
  });
}
