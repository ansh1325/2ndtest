import Link from "next/link";
import { ShieldCheck } from "lucide-react";

interface NavbarProps {
  authenticated?: boolean;
  workspaceName?: string;
}

export function Navbar({ authenticated = false, workspaceName }: NavbarProps) {
  return (
    <header className="border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#0F2942] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F2942] text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-base font-bold tracking-tight">ConsentPulse</span>
            <span className="hidden text-xs font-medium text-[#475569] sm:block">Consent &amp; Signal Guard</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1.5 sm:gap-5">
          <Link
            href="/#scanner"
            className="hidden rounded-md px-2.5 py-1.5 text-sm font-medium text-[#334155] hover:text-[#0F2942] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] sm:inline-block"
          >
            Live Scanner
          </Link>
          <Link
            href="/compare/cookiebot-alternative"
            className="hidden rounded-md px-2.5 py-1.5 text-sm font-medium text-[#334155] hover:text-[#0F2942] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] md:inline-block"
          >
            vs. Cookiebot
          </Link>
          <Link
            href="/pricing"
            className="rounded-md px-2.5 py-1.5 text-sm font-medium text-[#334155] hover:text-[#0F2942] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
          >
            Pricing
          </Link>
          {authenticated ? (
            <Link
              href="/dashboard"
              className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173B5E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
            >
              {workspaceName ? "Dashboard" : "Workspace"}
            </Link>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/login"
                className="rounded-md px-2.5 py-2 text-xs font-semibold text-[#0F2942] hover:bg-[#F1F5F9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] sm:px-3 sm:text-sm"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#173B5E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] sm:px-4 sm:text-sm"
              >
                Start Free
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
