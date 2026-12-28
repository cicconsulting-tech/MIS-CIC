import { ButtonLink } from "@/components/atoms/Button";

type Props = {
  /** Alamat yang memulai login di server. Harus pemuatan penuh, bukan navigasi di dalam aplikasi. */
  href: string;
};

export function GoogleSignInButton({ href }: Props) {
  return (
    <ButtonLink href={href} size="lg" variant="secondary" className="w-full gap-3 shadow-sm">
      <GoogleMark /> Masuk dengan Google
    </ButtonLink>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-6 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M43.6 20.5H42V20H24v8h11.3A12 12 0 1 1 32 15.1l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.4-.4-3.5Z"
      />
      <path
        fill="#34A853"
        d="M24 44c5.4 0 10.2-2 13.8-5.5L31.6 33A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44Z"
      />
      <path fill="#FBBC05" d="M12.7 28a12 12 0 0 1 0-8l-6.5-5a20 20 0 0 0 0 18Z" />
      <path
        fill="#EA4335"
        d="M24 12c3 0 5.8 1.1 8 3.1l5.7-5.7A20 20 0 0 0 6.2 15l6.5 5A12 12 0 0 1 24 12Z"
      />
    </svg>
  );
}
