"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface AuthFormClientProps {
  mode: "login" | "signup";
  initialUrl?: string;
}

export function AuthFormClient({ mode, initialUrl = "" }: AuthFormClientProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? { name, workspaceName: workspaceName || undefined, email, password }
          : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      const nextTarget =
        mode === "signup" && initialUrl
          ? `/dashboard?url=${encodeURIComponent(initialUrl)}`
          : "/dashboard";
      router.push(nextTarget);
      router.refresh();
    } catch {
      setError("Network error while authenticating.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-bold text-[#0F2942]">
        {mode === "signup" ? "Start your 14-day free trial" : "Sign in to ConsentPulse"}
      </h1>
      <p className="mt-1.5 text-sm text-[#475569]">
        {mode === "signup"
          ? "Monitor up to 5 domains free for 14 days with zero credit card, then pick a flat plan to continue."
          : "Access your monitored domains, scan history, and compliance ledger."}
      </p>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {mode === "signup" && (
          <>
            <div>
              <label htmlFor="auth-name" className="block text-sm font-semibold text-[#0F172A]">
                Full name
              </label>
              <input
                id="auth-name"
                name="name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-2 focus:outline-[#0F766E]"
              />
            </div>
            <div>
              <label htmlFor="auth-workspace" className="block text-sm font-semibold text-[#0F172A]">
                Agency or company name (optional)
              </label>
              <input
                id="auth-workspace"
                name="workspaceName"
                type="text"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="Northstar Digital"
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-2 focus:outline-[#0F766E]"
              />
            </div>
          </>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-sm font-semibold text-[#0F172A]">
            Work email
          </label>
          <input
            id="auth-email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="founder@agency.com"
            className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-2 focus:outline-[#0F766E]"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-sm font-semibold text-[#0F172A]">
            Password
          </label>
          <input
            id="auth-password"
            name="password"
            type="password"
            required
            minLength={mode === "signup" ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "signup" ? "Minimum 8 characters" : "Your password"}
            className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:bg-white focus:outline-2 focus:outline-[#0F766E]"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173B5E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] disabled:opacity-60"
        >
          {loading ? "Processing..." : mode === "signup" ? "Create Workspace" : "Sign In"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-[#475569]">
        {mode === "signup" ? (
          <>
            Already have a workspace?{" "}
            <Link href="/login" className="font-semibold text-[#0F766E] hover:underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            Need an account?{" "}
            <Link href="/signup" className="font-semibold text-[#0F766E] hover:underline">
              Start free
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
