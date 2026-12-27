"use client";

import { useState } from "react";
import { Check, Copy, Printer } from "lucide-react";

export function ReportActionsClient() {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked in headless mode
    }
  };

  return (
    <div className="print-hidden flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void copyLink()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2942] hover:bg-[#F1F5F9]"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
        {copied ? "Link Copied" : "Copy Report Link"}
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173B5E]"
      >
        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        Print / Export PDF
      </button>
    </div>
  );
}
