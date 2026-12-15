import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getVerifiedAdminUser } from "@/lib/adminAuth";

export const Route = createFileRoute("/.lovable/oauth/consent")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    authorization_id:
      typeof search["authorization_id"] === "string" ? search["authorization_id"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Agentkoppeling goedkeuren | PAMPAS" },
      {
        name: "description",
        content: "Geef een agent toegang tot de openbare PAMPAS-gegevens via je beheerdersaccount.",
      },
      { property: "og:title", content: "Agentkoppeling goedkeuren | PAMPAS" },
      {
        property: "og:description",
        content: "Controleer en keur de koppeling met PAMPAS goed of weiger ze.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("De koppeling mist een autorisation-id.");
    const user = await getVerifiedAdminUser();
    if (!user) {
      const next = location.pathname + location.searchStr;
      throw redirect({ to: "/admin/login", search: { next } });
    }
  },
  loader: async ({ location }) => {
    const authorizationId = new URLSearchParams(location.searchStr).get("authorization_id");
    if (!authorizationId) throw new Error("De koppeling mist een autorisation-id.");
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (error) throw error;
    if (!data) throw new Error("De koppeling kon niet worden geladen.");
    if ("redirect_url" in data) throw redirect({ href: data.redirect_url });
    return data;
  },
  component: ConsentPage,
  errorComponent: ({ error }) => (
    <main className="mx-auto flex min-h-[70vh] max-w-xl items-center px-6 py-16">
      <section className="w-full border border-[var(--rb-rule)] bg-[var(--rb-surface)] p-8">
        <p className="font-rb-mono text-xs uppercase tracking-[0.2em] text-[var(--rb-lime)]">
          Agentkoppeling
        </p>
        <h1 className="mt-3 font-rb-serif text-3xl text-[var(--rb-ink)]">
          De koppeling kon niet worden geladen
        </h1>
        <p className="mt-4 text-sm text-[var(--rb-muted)]" role="alert">
          {error instanceof Error ? error.message : String(error)}
        </p>
      </section>
    </main>
  ),
});

function ConsentPage() {
  const details = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientName = details.client.name || "Deze toepassing";

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    try {
      const { data, error: decisionError } = approve
        ? await supabase.auth.oauth.approveAuthorization(authorization_id, {
            skipBrowserRedirect: true,
          })
        : await supabase.auth.oauth.denyAuthorization(authorization_id, {
            skipBrowserRedirect: true,
          });
      if (decisionError) {
        setBusy(false);
        setError(decisionError.message);
        return;
      }
      const target = data?.redirect_url;
      if (!target) {
        setBusy(false);
        setError("De autorisatieserver gaf geen terugkeeradres terug.");
        return;
      }
      window.location.assign(target);
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : "De koppeling is mislukt. Probeer opnieuw.");
    }
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl items-center px-6 py-16">
      <section className="w-full border border-[var(--rb-rule)] bg-[var(--rb-surface)] p-8">
        <p className="font-rb-mono text-xs uppercase tracking-[0.2em] text-[var(--rb-lime)]">
          Agentkoppeling
        </p>
        <h1 className="mt-3 font-rb-serif text-3xl text-[var(--rb-ink)]">
          {clientName} koppelen aan PAMPAS?
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[var(--rb-muted)]">
          Deze toepassing kan daarna de openbare PAMPAS-baanbeoordelingen en afleveringen namens
          jou opvragen. De koppeling geeft geen schrijftoegang.
        </p>
        {error && (
          <p className="mt-4 text-sm text-[var(--rb-danger)]" role="alert">
            {error}
          </p>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => decide(true)}
            className="bg-[var(--rb-lime)] px-5 py-3 font-rb-mono text-xs uppercase tracking-[0.14em] text-[var(--rb-ground)] disabled:opacity-50"
          >
            {busy ? "Bezig…" : "Koppeling goedkeuren"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => decide(false)}
            className="border border-[var(--rb-rule)] px-5 py-3 font-rb-mono text-xs uppercase tracking-[0.14em] text-[var(--rb-ink)] disabled:opacity-50"
          >
            Weigeren
          </button>
        </div>
      </section>
    </main>
  );
}
