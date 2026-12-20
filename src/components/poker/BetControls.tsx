"use client";

import { ActionButton } from "./ActionButton";
import { clampRaise, getPotRaise, type RaiseLimits } from "@/lib/poker/bets";

interface BetControlsProps {
  betSize: number;
  onBetSizeChange: (value: number) => void;
  pot: number;
  highestBet: number;
  raiseLimits: RaiseLimits | null; // null : relancer n'est pas possible, il reste suivre ou se coucher
  step: number;
  callAmount: number;
  onFold: () => void;
  onCall: () => void;
  onRaise: (amount: number) => void;
}

const BET_PRESETS = [
  { label: "1/4", potShare: 0.25 },
  { label: "1/2", potShare: 0.5 },
  { label: "Pot", potShare: 1 },
  { label: "Max", potShare: Infinity },
];

export function BetControls({
  betSize,
  onBetSizeChange,
  pot,
  highestBet,
  raiseLimits,
  step,
  callAmount,
  onFold,
  onCall,
  onRaise,
}: BetControlsProps) {
  const raiseTo = raiseLimits ? clampRaise(betSize, raiseLimits) : 0;
  const isAllIn = raiseTo === raiseLimits?.max;

  function handleSlider(value: number, { max }: RaiseLimits) {
    // Le curseur avance par pas : son dernier cran doit atteindre le tapis exact.
    onBetSizeChange(value + step > max ? max : value);
  }

  return (
    <footer className="max-w-[1400px] mx-auto w-full flex flex-col md:flex-row gap-4 md:gap-6 z-20 pb-4 h-auto md:h-32">
      {/* Fold / Call */}
      <div className="flex w-full md:w-1/3 gap-3">
        <ActionButton variant="danger" onClick={onFold}>
          <span>Fold</span>
        </ActionButton>
        <ActionButton variant="neutral" onClick={onCall}>
          <span>{callAmount > 0 ? "Call" : "Check"}</span>
          {callAmount > 0 && <span className="text-[10px] text-blue-300/70 font-mono">${callAmount}</span>}
        </ActionButton>
      </div>

      {/* Bet Sizing + Raise */}
      {raiseLimits && <div className="w-full md:w-2/3 bg-zinc-900/60 backdrop-blur-2xl border border-white/10 rounded-2xl p-4 md:p-5 shadow-2xl flex flex-col md:flex-row gap-6">
        {/* Slider */}
        <div className="flex-1 flex flex-col justify-center">
          <div className="flex justify-between items-center mb-4 md:mb-2">
            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest hidden md:block">Bet Sizing</label>
            <div className="flex gap-2 w-full md:w-auto">
              {BET_PRESETS.map(({ label, potShare }) => (
                <button
                  key={label}
                  onClick={() => onBetSizeChange(getPotRaise(potShare, pot, callAmount, highestBet, raiseLimits))}
                  className="flex-1 md:flex-none px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded border border-white/5 text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white transition-colors"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <input
            type="range"
            aria-label="Montant de la relance"
            min={raiseLimits.min}
            max={raiseLimits.max}
            step={step}
            value={raiseTo}
            onChange={(e) => handleSlider(Number(e.target.value), raiseLimits)}
            className="w-full accent-emerald-500 h-1.5 bg-zinc-800 rounded-full appearance-none cursor-pointer"
          />
        </div>

        {/* Raise Button */}
        <div className="w-full md:w-48 flex-shrink-0 flex">
          <ActionButton variant="primary" onClick={() => onRaise(raiseTo)}>
            <span>{isAllIn ? "All-in" : "Raise To"}</span>
            <span className="text-sm font-mono text-emerald-100">${raiseTo.toLocaleString()}</span>
          </ActionButton>
        </div>
      </div>}
    </footer>
  );
}
