import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { GlassCard } from "@/components/ui/GlassCard";
import { CHANGELOG, CURRENT_VERSION } from "@/lib/changelog";

export const metadata: Metadata = { title: "Nouveautés — The High Roller" };

const formatDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Version du site et changements de chaque version, la plus récente en haut. */
export default function ChangelogPage() {
  return (
    <>
    <SiteHeader />
    <main id="contenu" className="min-h-screen bg-zinc-950 text-zinc-100 font-sans">
      <div className="max-w-[720px] mx-auto w-full px-6 pt-8 pb-16 flex flex-col gap-6">
        <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">Nouveautés</h1>
        <p className="text-sm text-zinc-400 px-1">
          Version actuelle : <span className="font-mono font-bold text-emerald-400">{CURRENT_VERSION}</span>
        </p>

        {CHANGELOG.map((release, i) => (
          <GlassCard key={release.version}>
            <article className="relative flex flex-col gap-3">
              <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-lg font-black text-white">
                  <span className="font-mono text-emerald-400">{release.version}</span> · {release.title}
                </h2>
                <time dateTime={release.date} className="text-xs text-zinc-500">
                  {formatDate(release.date)}
                  {i === 0 && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-400">actuelle</span>}
                </time>
              </header>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-zinc-300 marker:text-zinc-600">
                {release.changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            </article>
          </GlassCard>
        ))}
      </div>
    </main>
    </>
  );
}
