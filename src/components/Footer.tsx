import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-[#E2E8F0] bg-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-sm font-bold text-[#0F2942]">ConsentPulse</p>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              Flat-rate Google Consent Mode v2 monitoring, pre-consent pixel leak detection, and zero subpage surprises.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Compare</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/compare/cookiebot-alternative" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  Cookiebot Alternative
                </Link>
              </li>
              <li>
                <Link href="/compare/onetrust-alternative" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  OneTrust Alternative
                </Link>
              </li>
              <li>
                <Link href="/compare/cookieyes-alternative" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  CookieYes Alternative
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Free Diagnostic Tools</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/tools/consent-mode-v2-checker" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  Consent Mode v2 Checker
                </Link>
              </li>
              <li>
                <Link href="/tools/pre-consent-tracker-scanner" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  Pre-Consent Tracker Scanner
                </Link>
              </li>
              <li>
                <Link href="/tools/gpc-compliance-checker" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  GPC (.well-known/gpc.json) Audit
                </Link>
              </li>
              <li>
                <Link href="/integrations" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  WordPress &amp; CI Integrations
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">Solutions By Team</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/for/ppc-agencies" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  For PPC &amp; Ad Agencies
                </Link>
              </li>
              <li>
                <Link href="/for/wordpress-agencies" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  For WordPress Agencies
                </Link>
              </li>
              <li>
                <Link href="/for/shopify-plus-brands" className="text-[#334155] hover:text-[#0F2942] hover:underline">
                  For Shopify &amp; E-Commerce
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-[#E2E8F0] pt-6 text-xs text-[#475569] sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} ConsentPulse. Built for Tier-1 privacy &amp; ad-signal reliability.</p>
          <p>30-Day Unconditional Conversion-Recovery Guarantee &bull; Zero Per-Subpage Billing</p>
        </div>
      </div>
    </footer>
  );
}
