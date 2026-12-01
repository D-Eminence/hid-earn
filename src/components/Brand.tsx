export function Brand({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return <img className="health-id-symbol" src="/brand/health-id-symbol.png" alt="Health ID" width={178} height={176} />;
  }
  return (
    <span className="health-id-brand">
      <img src="/brand/health-id-logo.png" alt="Health ID" width={890} height={264} />
      <span className="health-id-subtitle">PARTNER HUB</span>
    </span>
  );
}
