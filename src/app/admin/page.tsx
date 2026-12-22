import { AlertOctagon, Server } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ChipsForm } from "@/components/admin/ChipsForm";
import { InvitePanel } from "@/components/admin/InvitePanel";

export default function AdminConsolePage() {
  return (
    <>
    <SiteHeader />
    <div className="min-h-screen bg-[#050505] text-zinc-100 font-sans selection:bg-rose-500/30 relative overflow-x-hidden flex flex-col items-center px-4 pb-12">
      {/* Background Danger Glow */}
      <div className="fixed top-[-20%] left-1/2 -translate-x-1/2 w-[1200px] h-[800px] bg-rose-900/10 blur-[150px] rounded-full pointer-events-none z-0" />

      <main id="contenu" className="relative z-10 w-full max-w-[1200px] pt-8">
        {/* Header */}
        <div className="mb-12 border-b border-rose-500/20 pb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-500/10 border border-rose-500/30 rounded-full text-[10px] font-mono text-rose-500 uppercase tracking-widest mb-4 shadow-[0_0_15px_rgba(225,29,72,0.1)]">
            <AlertOctagon size={12} /> Root Privilege Active
          </div>
          <h1 className="text-4xl md:text-5xl font-black tracking-tighter uppercase text-white mb-2 drop-shadow-lg">Command Center</h1>
          <p className="text-sm font-mono text-zinc-500 uppercase tracking-widest flex items-center gap-2">
            <Server size={14} /> Server: The Underground Suite
          </p>
        </div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <InvitePanel />
          <ChipsForm />
        </div>
      </main>
    </div>
    </>
  );
}
