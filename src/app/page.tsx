import { EyeOff, PlayCircle, Shield, Shuffle } from "lucide-react";
import Link from "next/link";
import { FeatureCard } from "@/components/ui/FeatureCard";
import { Brand } from "@/components/layout/Brand";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

function Navbar() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/5 bg-zinc-950/85 backdrop-blur-xl">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-emerald-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Aller au contenu
      </a>
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 md:px-6">
        <Brand href="/" />
        <nav aria-label="Sections de la page" className="hidden md:block">
          <ul className="flex items-center gap-1 text-sm font-medium text-zinc-400">
            <li><a href="#features" className={`rounded-lg px-3 py-2 transition-colors hover:bg-white/5 hover:text-white ${FOCUS}`}>Fair-play</a></li>
            <li><a href="#legal" className={`rounded-lg px-3 py-2 transition-colors hover:bg-white/5 hover:text-white ${FOCUS}`}>Mentions légales</a></li>
            <li><Link href="/nouveautes" className={`rounded-lg px-3 py-2 transition-colors hover:bg-white/5 hover:text-white ${FOCUS}`}>Nouveautés</Link></li>
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/login" className={`hidden rounded-full px-4 py-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white sm:block ${FOCUS}`}>
            Se connecter
          </Link>
          <Link href="/login" className={`rounded-full border border-emerald-400/50 bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-[0_0_20px_rgba(16,185,129,0.2)] transition-colors hover:bg-emerald-500 ${FOCUS}`}>
            Jouer
          </Link>
        </div>
      </div>
    </header>
  );
}

function LegalFooter() {
  return (
    <footer id="legal" className="relative z-10 bg-zinc-950/80 backdrop-blur-md border-t border-white/5 pt-20 pb-12 mt-24">
      <div className="max-w-[1400px] mx-auto px-6 flex flex-col items-center text-center">
        <h2 className="text-2xl font-black tracking-tighter uppercase italic text-zinc-700 mb-6">
          The High Roller
        </h2>
        <p className="text-sm text-zinc-500 max-w-2xl leading-relaxed mb-12">
          Poker Texas Hold&apos;em entre amis, sur invitation. Les jetons sont fictifs : ils n&apos;ont aucune valeur et ne s&apos;ach&egrave;tent pas.
        </p>

        <div className="p-6 rounded-2xl border border-rose-900/30 bg-rose-950/20 backdrop-blur-sm max-w-2xl w-full flex flex-col items-center gap-4 mb-16">
          <div className="w-14 h-14 bg-zinc-950 rounded-full flex items-center justify-center border border-rose-900/50 text-white font-black text-2xl shadow-[0_0_15px_rgba(225,29,72,0.2)]">
            21+
          </div>
          <div>
            <h4 className="text-xs font-bold text-rose-500 uppercase tracking-widest mb-2">Conformit&eacute; L&eacute;gale Belge</h4>
            <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
              L&apos;acc&egrave;s aux jeux de casino et de poker est <strong>strictement interdit aux moins de 21 ans</strong> par la Commission des jeux de hasard. Jouez avec mod&eacute;ration. En cas de besoin, contactez aide-aux-joueurs.be.
            </p>
          </div>
        </div>

        <div className="w-full pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center text-[10px] text-zinc-600 uppercase tracking-widest gap-4">
          <p>&copy; 2026 Underground Suite. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500/30 relative overflow-x-hidden">
      {/* Background Ambient Glows */}
      <div className="fixed top-[-10%] left-1/2 -translate-x-1/2 w-[800px] md:w-[1200px] h-[600px] bg-emerald-900/15 blur-[120px] rounded-full pointer-events-none z-0" />
      <div className="fixed bottom-[-20%] left-1/2 -translate-x-1/2 w-[600px] md:w-[1000px] h-[600px] bg-blue-900/10 blur-[150px] rounded-full pointer-events-none z-0" />

      <Navbar />

      <main id="contenu" className="relative z-10 pt-16">
        {/* Hero */}
        <section className="pt-32 pb-24 px-6 max-w-[1400px] mx-auto flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full border border-white/10 bg-white/5 backdrop-blur-xl mb-10 shadow-lg">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_10px_#10b981]" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-300">Tables privées · sur invitation</span>
          </div>

          <h2 className="text-5xl md:text-7xl lg:text-[90px] font-black tracking-tighter uppercase mb-8 leading-[0.9] drop-shadow-2xl">
            Le poker <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-500 italic pr-4">
              entre potes
            </span>
          </h2>

          <p className="max-w-2xl text-base md:text-lg text-zinc-400 mb-12 leading-relaxed font-medium">
            Le Texas Hold&apos;em entre amis, de 2 &agrave; 6 joueurs par table. Le serveur m&eacute;lange, distribue et v&eacute;rifie chaque mise.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 w-full sm:w-auto">
            <a href="/login" className="w-full sm:w-auto px-10 py-4 bg-white text-zinc-950 hover:bg-zinc-200 hover:scale-105 text-sm font-black uppercase tracking-widest rounded-full transition-all flex items-center justify-center gap-3 group shadow-[0_0_30px_rgba(255,255,255,0.2)]">
              <PlayCircle size={20} className="group-hover:scale-110 transition-transform" />
              Rejoindre les tables
            </a>
          </div>

          {/* Abstract Table Preview */}
          <div className="mt-24 w-full max-w-4xl relative flex justify-center">
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-zinc-950/50 to-zinc-950 z-10 pointer-events-none" />
            <div className="relative w-full aspect-[2/1] rounded-t-[3rem] border-t border-x border-white/10 bg-zinc-900/40 backdrop-blur-2xl overflow-hidden flex items-center justify-center shadow-[0_-20px_100px_rgba(16,185,129,0.1)]">
              <div className="flex justify-center gap-4 opacity-70 transform -translate-y-4">
                <div className="w-20 h-28 bg-white/90 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] rotate-[-12deg] flex items-center justify-center border border-white/20"><span className="text-3xl font-bold text-zinc-900">A</span></div>
                <div className="w-20 h-28 bg-white/95 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] rotate-[0deg] translate-y-4 flex items-center justify-center border border-white/20"><span className="text-3xl text-rose-600">{"\u2665"}</span></div>
                <div className="w-20 h-28 bg-emerald-500/90 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] rotate-[12deg] flex items-center justify-center border border-emerald-400"><span className="text-3xl font-bold text-white">K</span></div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="py-24 px-6 max-w-[1400px] mx-auto flex flex-col items-center">
          <div className="text-center mb-16 flex flex-col items-center">
            <h2 className="text-3xl md:text-5xl font-black uppercase tracking-tighter mb-6 drop-shadow-lg">
              Un jeu <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">fair-play</span>
            </h2>
            <p className="text-zinc-500 text-sm uppercase tracking-widest font-mono bg-zinc-900/50 px-4 py-2 rounded-lg border border-white/5 inline-block">
              Le serveur fait autorit&eacute;
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-6xl">
            <FeatureCard
              icon={Shuffle}
              title="Mélange sûr"
              description="Chaque main est mélangée par le serveur avec un générateur aléatoire cryptographique, impossible à deviner."
            />
            <FeatureCard
              icon={EyeOff}
              title="Cartes cachées"
              description="Les cartes des autres joueurs ne sont jamais envoyées à ton navigateur avant l'abattage."
            />
            <FeatureCard
              icon={Shield}
              title="Le serveur arbitre"
              description="Le serveur contrôle chaque action et calcule les pots. Un navigateur modifié ne peut pas tricher sur les mises."
            />
          </div>
        </section>
      </main>

      <LegalFooter />
    </div>
  );
}
