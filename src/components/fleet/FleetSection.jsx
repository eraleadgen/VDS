// One shared frame for every fleet panel, so the portal reads as a single considered document:
// a numbered eyebrow, a gold hairline on the top edge, and generous room inside.
export default function FleetSection({ index, title, note, right, tone = 'plain', className = '', children }) {
  const gold = tone === 'gold';
  return (
    <section
      className={`relative flex h-full flex-col overflow-hidden border p-5 sm:p-7 ${
        gold
          ? 'border-cdlc-gold/35 bg-gradient-to-b from-cdlc-gold/[0.07] via-cdlc-gold/[0.02] to-transparent'
          : 'border-white/10 bg-white/[0.015]'
      } ${className}`}
    >
      <span
        aria-hidden
        className={`absolute inset-x-0 top-0 h-px ${
          gold
            ? 'bg-gradient-to-r from-cdlc-gold/80 via-cdlc-gold/30 to-transparent'
            : 'bg-gradient-to-r from-white/25 via-white/10 to-transparent'
        }`}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {index && (
            <p className="font-mono-tech text-[8px] uppercase tracking-[0.32em] text-cdlc-gold/70">
              {index}
            </p>
          )}
          <h2 className="mt-1.5 truncate font-grotesk text-[13.5px] font-semibold uppercase tracking-[0.16em] text-white">
            {title}
          </h2>
          {note && <p className="mt-1.5 text-[12px] leading-relaxed text-white/40">{note}</p>}
        </div>
        {right}
      </div>

      <div className="mt-5 min-h-0 flex-1">{children}</div>
    </section>
  );
}