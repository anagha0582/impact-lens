type Props = {
  className?: string;
};

export default function Logo({ className }: Props) {
  return (
    <span className={`brand ${className ?? ""}`}>
      <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="14" cy="14" r="8" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <rect x="20.5" y="19" width="3" height="10" transform="rotate(40 20.5 19)" fill="currentColor" />
      </svg>
      <span className="brand-name">ImpactLens</span>
    </span>
  );
}
