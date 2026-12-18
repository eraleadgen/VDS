// A blue rain cloud with drops falling from it — the marker for a day the forecast rules out.
export default function RainCloud({ size = 12, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.8 14.6a4.1 4.1 0 1 1 .7-8.1 5 5 0 0 1 9.6 1.3 3.3 3.3 0 0 1-.5 6.8H6.8Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <line className="hv-rain-1" x1="9.4" y1="17.6" x2="8.6" y2="20.4" />
        <line className="hv-rain-2" x1="13" y1="17.6" x2="12.2" y2="20.4" />
        <line className="hv-rain-3" x1="16.6" y1="17.6" x2="15.8" y2="20.4" />
      </g>
    </svg>
  );
}