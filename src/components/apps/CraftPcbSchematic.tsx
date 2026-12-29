interface CraftPcbSchematicProps {
  stageWidth: number;
  stageHeight: number;
  assetCount: number;
  soundEnabled: boolean;
  compact?: boolean;
}

/**
 * Green-and-gold 16-bit hardware mainboard PCB schematic with
 * custom IC chips (CPU, EHB-64 GPU, 4-CH AUDIO, CHIP RAM) and gold edge pins.
 */
export function CraftPcbSchematic({
  stageWidth,
  stageHeight,
  assetCount,
  soundEnabled,
  compact = false,
}: CraftPcbSchematicProps) {
  return (
    <div className="border-2 border-[#17161C] bg-[#165A2C] p-2.5 shadow-[inset_2px_2px_0_#288246,inset_-2px_-2px_0_#0D381B] select-none">
      {/* PCB Silkscreen & Copper Traces Backdrop */}
      <div
        className="relative border border-[#2B8A4A] bg-[#124D25] p-2.5"
        style={{
          backgroundImage: 'radial-gradient(#2A8A49 1px, transparent 1px)',
          backgroundSize: '8px 8px',
        }}
      >
        <div className="mb-2 flex items-center justify-between font-tracker-mono text-[9.5px] font-bold tracking-wider text-[#9BE6A9]">
          <span>REV 1.4 · PULSAR MAINBOARD</span>
          <span className="text-[#F5C445]">60HZ VBLANK</span>
        </div>

        <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
          {/* PULSAR CPU */}
          <div className="relative border-2 border-[#0B0E11] bg-[#1A1D24] px-2 py-2 shadow-[inset_1px_1px_0_#3A4050]">
            <div className="mb-1 flex justify-between">
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
            </div>
            <div className="font-pixel text-[9px] font-bold text-[#F5C445]">PULSAR CPU</div>
            <div className="mt-0.5 font-tracker-mono text-[10.5px] font-medium text-[#C8D0DF]">
              16-BIT · 60HZ
            </div>
          </div>

          {/* EHB-64 GPU */}
          <div className="relative border-2 border-[#0B0E11] bg-[#1A1D24] px-2 py-2 shadow-[inset_1px_1px_0_#3A4050]">
            <div className="mb-1 flex justify-between">
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
            </div>
            <div className="font-pixel text-[9px] font-bold text-[#66AAEE]">64-COL GPU</div>
            <div className="mt-0.5 font-tracker-mono text-[10.5px] font-medium text-[#C8D0DF]">
              {stageWidth}×{stageHeight}
            </div>
          </div>

          {/* 4-CH AUDIO */}
          <div className="relative border-2 border-[#0B0E11] bg-[#1A1D24] px-2 py-2 shadow-[inset_1px_1px_0_#3A4050]">
            <div className="mb-1 flex justify-between">
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
            </div>
            <div className="font-pixel text-[9px] font-bold text-[#4EDB9B]">4-CH AUDIO</div>
            <div className="mt-0.5 font-tracker-mono text-[10.5px] font-medium text-[#C8D0DF]">
              {soundEnabled ? '4-CH + STEAL' : 'MUTED'}
            </div>
          </div>

          {/* CHIP RAM */}
          <div className="relative border-2 border-[#0B0E11] bg-[#1A1D24] px-2 py-2 shadow-[inset_1px_1px_0_#3A4050]">
            <div className="mb-1 flex justify-between">
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
              <span className="h-1.5 w-1.5 bg-[#D9A732]" />
            </div>
            <div className="font-pixel text-[9px] font-bold text-[#FF9C54]">512 KB CHIP RAM</div>
            <div className="mt-0.5 font-tracker-mono text-[10.5px] font-medium text-[#C8D0DF]">
              {assetCount}/48 SLOTS
            </div>
          </div>
        </div>
      </div>

      {/* Gold Cartridge Edge-Connector Fingers */}
      <div className="mt-2 flex items-center gap-[3px] px-1" aria-hidden="true">
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            className={`h-[8px] flex-1 ${
              i === 14 ? 'bg-transparent' : 'bg-[#D9A732] border-b-2 border-[#8A6412]'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
