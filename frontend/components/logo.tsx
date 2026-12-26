import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" aria-label="Ourly Bookings home" className="inline-flex shrink-0 items-center">
      <Image src="/brand/ourly-dark.png" alt="" width={185} height={62} className="ourly-logo-dark h-auto w-[165px] sm:w-[185px]" />
      <Image src="/brand/ourly-light.png" alt="" width={185} height={62} className="ourly-logo-light h-auto w-[165px] sm:w-[185px]" />
    </Link>
  );
}
