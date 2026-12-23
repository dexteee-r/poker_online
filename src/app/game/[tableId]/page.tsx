"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Activity, Info, LogOut } from "lucide-react";
import { PlayingCard } from "@/components/poker/PlayingCard";
import { PlayerSeat, type SeatPosition } from "@/components/poker/PlayerSeat";
import { BetControls } from "@/components/poker/BetControls";
import { ChipStack } from "@/components/poker/ChipStack";
import { AllInBanner, TurnBanner, WinCelebration, WinVideo } from "@/components/fx/FxEffects";
import { usePreloadFxVideos } from "@/lib/fx/video-store";
import { SoundControls } from "@/components/fx/SoundControls";
import { Brand } from "@/components/layout/Brand";
import { allInPlayers, winningRank, winTier } from "@/lib/fx/game-events";
import { useBackgroundMusic } from "@/lib/fx/sound-player";
import { useChipFlights } from "@/hooks/useChipFlights";
import { useGameSounds } from "@/hooks/useGameSounds";
import { GameOverPanel } from "@/components/poker/GameOverPanel";
import { HandGuide } from "@/components/poker/HandGuide";
import { HandHistory } from "@/components/poker/HandHistory";
import { SUIT_SYMBOLS } from "@/components/poker/MiniCard";
import { Dialog } from "@/components/ui/Dialog";
import { JoinRejected } from "@/components/poker/JoinRejected";
import { WaitingRoom } from "@/components/poker/WaitingRoom";
import { SeatNotices } from "@/components/poker/SeatNotices";
import { MinigamePanel } from "@/components/minigame/MinigamePanel";
import { getBetToMatch, getRaiseLimits } from "@/lib/poker/bets";
import { HAND_LABELS } from "@/lib/poker/hand-labels";
import { currentHandRank } from "@/lib/poker/current-hand";
import { usePokerGame } from "@/hooks/usePokerGame";
import type { Card, Player } from "@/lib/types/game";

const NAV_BUTTON =
  "flex h-9 items-center gap-2 px-2.5 md:px-3.5 bg-zinc-900/80 border border-white/5 rounded-full text-xs font-bold text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

function toDisplayCard(card: Card) {
  return { suit: SUIT_SYMBOLS[card.suit], rank: card.rank };
}

// Places des adversaires selon leur nombre, dans le sens du jeu en partant de la gauche du joueur.
const OPPONENT_POSITIONS: Record<number, SeatPosition[]> = {
  1: ["top"],
  2: ["top-left", "top-right"],
  3: ["top-left", "top", "top-right"],
  4: ["left", "top-left", "top-right", "right"],
  5: ["left", "top-left", "top", "top-right", "right"],
};
const cardKey = (card: Card) => `${card.rank}${card.suit}`;

export default function GameTablePage() {
  const { tableId } = useParams<{ tableId: string }>();
  const router = useRouter();
  const {
    gameState, isConnected, gameOver, rejection, handResult, error, startGame, playAgain, fold, check, call, raise,
    minigameResult, startMinigameRun, sendMinigameScore, rebuy, notices,
  } = usePokerGame(tableId);

  const [userId, setUserId] = useState<string | null>(null);
  const [betSize, setBetSize] = useState(0);
  const [openDialog, setOpenDialog] = useState<"hands" | "history" | null>(null);
  const [minigameOpen, setMinigameOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((body) => {
        if (body.success) setUserId(body.data.id);
        else router.push("/login");
      })
      .catch(() => router.push("/login"));
  }, [router]);

  // Réinitialise le slider de mise à chaque nouveau tour de mise (ajustement pendant
  // le rendu plutôt qu'un effet, pour éviter un rendu en cascade — cf. doc React).
  const betResetKey = gameState ? `${gameState.phase}:${gameState.minimumRaise}` : null;
  const [lastBetResetKey, setLastBetResetKey] = useState<string | null>(null);
  if (gameState && betResetKey !== lastBetResetKey) {
    setLastBetResetKey(betResetKey);
    setBetSize(gameState.minimumRaise);
  }

  // Sons et musique : appelés avant tout « return » anticipé, comme tous les hooks.
  const heroSeat = gameState && userId ? gameState.players.findIndex((p) => p.id === userId) : -1;
  const isBetting = gameState?.stage === "playing" && gameState.phase !== "waiting" && gameState.phase !== "showdown";
  // Change à chaque décision du joueur : l'historique avance toujours entre deux de ses tours.
  const myTurnKey =
    isBetting && heroSeat >= 0 && gameState.currentPlayerIndex === heroSeat ? `${gameState.phase}:${gameState.history.length}` : null;
  useGameSounds(gameState, handResult, myTurnKey);
  // Jetons qui volent : mises vers le pot en fin de tour, pot vers le gagnant en fin de main.
  useChipFlights({
    handKey: JSON.stringify(gameState?.history[0] ?? null),
    bets: Object.fromEntries((gameState?.players ?? []).map((p) => [p.id, p.currentBet])),
    winners: gameState?.phase === "showdown" && handResult ? handResult.winners.map(({ playerId, amountWon }) => ({ playerId, amountWon })) : null,
  });
  useBackgroundMusic();
  usePreloadFxVideos();

  function handleLeave() {
    router.push("/lobby");
  }

  if (rejection) return <JoinRejected reason={rejection} />;
  if (gameOver && userId) return <GameOverPanel outcome={gameOver} userId={userId} onPlayAgain={playAgain} />;

  if (!isConnected || !gameState || !userId) {
    return (
      <main className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center font-sans">
        <p className="text-zinc-500 uppercase tracking-widest text-sm animate-pulse">
          {error ? error : "Connexion à la table..."}
        </p>
      </main>
    );
  }

  if (gameState.stage !== "playing") {
    return (
      <>
        <WaitingRoom gameState={gameState} userId={userId} error={error} onStart={startGame} onLeave={handleLeave} />
        <SeatNotices notices={notices} />
      </>
    );
  }

  const heroIndex = gameState.players.findIndex((p) => p.id === userId);
  const hero = heroIndex >= 0 ? gameState.players[heroIndex] : null;
  // Les joueurs assis après moi d'abord, pour que le tour de parole suive la table.
  const opponents = [...gameState.players.slice(heroIndex + 1), ...gameState.players.slice(0, Math.max(heroIndex, 0))];
  const isBettingPhase = gameState.phase !== "waiting" && gameState.phase !== "showdown";
  const isMyTurn = isBettingPhase && gameState.currentPlayerIndex === heroIndex;

  const highestBet = getBetToMatch(gameState);
  const callAmount = hero ? Math.min(hero.chips, highestBet - hero.currentBet) : 0;
  const raiseLimits = hero ? getRaiseLimits(hero, gameState) : null;
  const livePot = gameState.pot + gameState.players.reduce((sum, p) => sum + p.currentBet, 0);

  const myHandRank = hero ? currentHandRank(hero.hand, gameState.communityCards) : null;
  const showdown = gameState.phase === "showdown" ? handResult : null;
  const revealed = showdown?.revealedHands ?? [];
  // Les 5 cartes de chaque main gagnante. Vide si tout le monde s'est couché.
  const winningCards = new Set(showdown?.winners.flatMap((w) => w.hand?.bestCards.map(cardKey) ?? []));

  // Dernier tapis de la main, pour le bandeau « Tapis ! ». La clé change à chaque nouveau tapis.
  const allInIndex = gameState.history.findLastIndex((e) => allInPlayers([e]).length > 0);
  const allInEvent = allInIndex >= 0 ? gameState.history[allInIndex] : null;
  const allInName = allInEvent && "playerId" in allInEvent ? gameState.players.find((p) => p.id === allInEvent.playerId)?.name : undefined;
  const handKey = JSON.stringify(gameState.history[0] ?? null);

  const topWinner = showdown?.winners.reduce((a, b) => (b.amountWon > a.amountWon ? b : a));
  const nameOf = (id: string) => gameState.players.find((p) => p.id === id)?.name ?? "?";
  // Pot partagé : tous les gagnants sont annoncés.
  const winTitle =
    showdown && showdown.winners.length > 1
      ? `Partage : ${showdown.winners.map((w) => nameOf(w.playerId)).join(" et ")}`
      : topWinner && `${nameOf(topWinner.playerId)} gagne ${topWinner.amountWon.toLocaleString("fr-FR")}`;
  const topRank = showdown ? winningRank(showdown) : null;

  function toShownCard(card: Card) {
    return { ...toDisplayCard(card), dimmed: winningCards.size > 0 && !winningCards.has(cardKey(card)) };
  }

  function seatProps(player: Player) {
    const shown = revealed.find((r) => r.playerId === player.id);
    const cards = shown?.cards ?? player.hand;
    return {
      stack: player.chips,
      active: isBettingPhase && gameState?.players[gameState.currentPlayerIndex]?.id === player.id,
      // Un joueur peut parler deux fois de suite d'une rue à l'autre : la phase distingue ses deux tours.
      turn: gameState?.turn && { ...gameState.turn, id: `${gameState.phase}:${gameState.turn.endsInMs}` },
      isOut: player.status === "folded" || player.status === "eliminated",
      handLabel: shown && HAND_LABELS[shown.hand.rank],
      amountWon: showdown?.winners.find((w) => w.playerId === player.id)?.amountWon,
      bet: player.currentBet,
      cards: cards.length > 0 ? cards.map(toShownCard) : undefined,
    };
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-2 md:p-6 flex flex-col gap-4 md:gap-6 font-sans selection:bg-emerald-500/30 overflow-hidden relative">
      {/* Background Ambient Glow */}
      <div className="absolute top-1/2 left-1/3 w-[800px] h-[800px] bg-emerald-900/10 blur-[150px] rounded-full pointer-events-none transform -translate-x-1/2 -translate-y-1/2" />

      {/* Barre de la table. Au-dessus de la zone de jeu : le menu du son s'ouvre par-dessus les colonnes. */}
      <header className="relative z-30 mx-auto flex w-full max-w-[1700px] items-center gap-3 md:gap-6">
        <span className="hidden sm:block"><Brand /></span>
        <h1 className="sr-only">Table {gameState.id}</h1>
        <p className="flex items-center gap-3 rounded-full border border-white/5 bg-zinc-900/60 px-3 py-1.5 font-mono text-[11px] md:text-xs text-zinc-400">
          <span className="hidden max-w-[140px] truncate font-sans font-bold text-zinc-200 md:inline">{gameState.id}</span>
          <span className="hidden h-3 w-px bg-white/10 md:inline" aria-hidden />
          <span>Blindes {gameState.smallBlind}/{gameState.bigBlind}</span>
          <span className="h-3 w-px bg-white/10" aria-hidden />
          <span>Pot <span className="font-bold text-emerald-400">{livePot.toLocaleString("fr-FR")}</span></span>
        </p>
        <div role="toolbar" aria-label="Outils de la table" className="ml-auto flex items-center gap-2">
          <button onClick={() => setOpenDialog("history")} aria-haspopup="dialog" aria-label="Historique de la main" title="Historique de la main" className={`lg:hidden ${NAV_BUTTON}`}>
            <Activity size={14} aria-hidden />
            <span className="hidden md:inline">Historique</span>
          </button>
          <button onClick={() => setOpenDialog("hands")} aria-haspopup="dialog" aria-label="Les combinaisons" title="Les combinaisons" className={`xl:hidden ${NAV_BUTTON}`}>
            <Info size={14} aria-hidden />
            <span className="hidden md:inline">Combinaisons</span>
          </button>
          <SoundControls buttonClassName={NAV_BUTTON} />
          <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" aria-hidden />
          <button onClick={handleLeave} aria-label="Quitter la table" title="Quitter la table" className={`${NAV_BUTTON} !text-rose-300 hover:!bg-rose-500/10 hover:!text-rose-200`}>
            <LogOut size={14} aria-hidden />
            <span className="hidden md:inline">Quitter</span>
          </button>
        </div>
      </header>

      {openDialog && (
        <Dialog
          title={openDialog === "hands" ? "Les combinaisons" : "Historique de la main"}
          notice={isMyTurn ? "C'est à toi de jouer." : undefined}
          onClose={() => setOpenDialog(null)}
        >
          {openDialog === "hands" ? <HandGuide current={myHandRank} /> : <HandHistory events={gameState.history} players={gameState.players} />}
        </Dialog>
      )}

      {/* Main Game Area */}
      <div className="relative flex-1 max-w-[1700px] mx-auto w-full flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_16rem_22rem] gap-6 z-10 h-full">
        {/* The Table */}
        <div className="relative bg-gradient-to-br from-emerald-950/40 to-zinc-950/80 rounded-[3rem] md:rounded-[4rem] border border-emerald-500/10 shadow-[inset_0_0_100px_rgba(16,185,129,0.03)] flex items-center justify-center min-h-[460px] flex-1 backdrop-blur-sm">
          {/* Vidéo de victoire : sous le tableau et les sièges, qui restent lisibles par-dessus. */}
          {showdown && topWinner && (
            <WinVideo animationName={topRank ?? "victoire"} seed={`${handKey}:${showdown.winners.map((w) => w.playerId).join()}`} />
          )}

          {/* Community Cards */}
          <div className="relative z-10 flex flex-col items-center gap-3">
            {/* Le pot des tours précédents. Les mises du tour en cours sont devant chaque joueur. */}
            <div key={gameState.pot} data-chip-anchor="pot" className="motion-safe:animate-fx-bump">
              <ChipStack amount={gameState.pot} label="Pot" />
            </div>
            <div className="flex gap-1.5 md:gap-3">
              {gameState.communityCards.map((card, i) => (
                <PlayingCard key={i} {...toShownCard(card)} delay={i * 150} />
              ))}
            </div>
            {/* À l'écran, le gain s'affiche sur la place du gagnant. Ici, la version pour lecteur d'écran. */}
            <p role="status" className="sr-only">
              {showdown?.winners
                .map((w) => `${gameState.players.find((p) => p.id === w.playerId)?.name ?? "?"} remporte ${w.amountWon}`)
                .join(", ")}
            </p>
          </div>

          {allInName && allInIndex >= 0 && !showdown && <AllInBanner name={allInName} seed={`${handKey}:${allInIndex}`} />}
          {myTurnKey && <TurnBanner seed={myTurnKey} />}
          {showdown && topWinner && (
            <WinCelebration
              tier={winTier(topRank)}
              animationName={topRank ?? "victoire"}
              title={winTitle || ""}
              subtitle={topRank ? HAND_LABELS[topRank] : "Les autres se sont couchés"}
              seed={`${handKey}:${showdown.winners.map((w) => w.playerId).join()}`}
            />
          )}

          {/* Players */}
          {hero && (
            <PlayerSeat
              position="bottom"
              isUser
              name={`You (${hero.name})`}
              playerId={hero.id}
              {...seatProps(hero)}
            />
          )}
          {opponents.map((p, i) => (
            <PlayerSeat key={p.id} playerId={p.id} position={OPPONENT_POSITIONS[opponents.length][i]} name={p.name} {...seatProps(p)} />
          ))}
        </div>

        {/* Colonnes de droite : l'historique de la main, puis les combinaisons (sur grand écran) */}
        <aside className="hidden lg:flex flex-col gap-4 bg-zinc-900/40 backdrop-blur-xl rounded-3xl border border-white/5 p-5 shadow-2xl">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase text-zinc-500 mb-2 pb-2 border-b border-white/5">
            <Activity size={14} className="text-emerald-500" />
            Historique de la main
          </div>
          {/* En absolu : une longue main défile dans la colonne au lieu d'agrandir la table. */}
          <div className="relative flex-1">
            <div className="absolute inset-0">
              <HandHistory events={gameState.history} players={gameState.players} />
            </div>
          </div>
        </aside>
        <section
          aria-labelledby="hand-guide-title"
          className="hidden xl:flex flex-col gap-2 bg-zinc-900/40 backdrop-blur-xl rounded-3xl border border-white/5 p-5 shadow-2xl"
        >
          <h2 id="hand-guide-title" className="flex items-center gap-2 text-[10px] font-mono uppercase text-zinc-500 pb-2 border-b border-white/5">
            <Info size={14} className="text-emerald-500" />
            Les combinaisons
          </h2>
          <div className="relative flex-1">
            <div className="absolute inset-0 overflow-y-auto pr-1">
              <HandGuide current={myHandRank} />
            </div>
          </div>
        </section>
      </div>

      <SeatNotices notices={notices} />

      {error && (
        <p role="alert" className="max-w-[1700px] mx-auto w-full text-center text-rose-400 text-sm z-20">
          {error}
        </p>
      )}

      {gameState.rebuy ? (
        <div className="flex flex-col items-center gap-2 text-center text-sm text-zinc-400 z-20 sm:flex-row sm:justify-center">
          Tu n&apos;as plus de jetons. Gagne-en au mini-jeu pour revenir dans la partie.
          <button
            onClick={() => setMinigameOpen(true)}
            className="rounded-full bg-amber-500 px-4 py-2 text-xs font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-400"
          >
            Jouer au mini-jeu
          </button>
        </div>
      ) : (
        hero?.status === "eliminated" &&
        hero.chips === 0 && (
          <p className="text-center text-zinc-400 text-sm z-20">
            Tu n&apos;as plus de jetons. Tu restes spectateur jusqu&apos;à la fin de la partie, tu pourras recharger ensuite.
          </p>
        )
      )}

      {/* Le rachat fait disparaître l'offre, donc le mini-jeu se ferme tout seul. */}
      {minigameOpen && gameState.rebuy && (
        <MinigamePanel
          offer={gameState.rebuy}
          result={minigameResult}
          onStart={startMinigameRun}
          onEnd={sendMinigameScore}
          onRebuy={rebuy}
          onClose={() => setMinigameOpen(false)}
          error={error}
        />
      )}

      {/* Action Bar : toujours en place, pour que la table ne change pas de taille entre deux mains */}
      {hero && hero.status !== "eliminated" && (
        <div inert={!isMyTurn} className={isMyTurn ? "" : "opacity-40 pointer-events-none"}>
          <BetControls
            betSize={betSize}
            onBetSizeChange={setBetSize}
            pot={livePot}
            highestBet={highestBet}
            raiseLimits={raiseLimits}
            step={gameState.smallBlind}
            callAmount={callAmount}
            onFold={fold}
            onCall={() => (callAmount > 0 ? call() : check())}
            onRaise={raise}
          />
        </div>
      )}
    </main>
  );
}
