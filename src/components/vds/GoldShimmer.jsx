// Gold text with the shared shine sweep. The look and the seamless loop both live in the
// .gold-shine-text class, so nothing here overrides the animation timing or tile size.
export default function GoldShimmer({ children, className = '' }) {
  return <span className={`inline-block gold-shine-text ${className}`}>{children}</span>;
}