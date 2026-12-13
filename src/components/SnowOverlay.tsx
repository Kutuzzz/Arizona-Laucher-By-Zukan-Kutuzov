import type { CSSProperties } from "react";

interface SnowOverlayProps {
  active: boolean;
  snowEnabled: boolean;
}

const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: ((i * 37 + 11) % 98) + 1,
  size: i % 3 === 0 ? 3 : i % 2 === 0 ? 2 : 1.5,
  opacity: i % 3 === 0 ? 0.52 : i % 2 === 0 ? 0.34 : 0.22,
  duration: 11 + (i % 7) * 2.1,
  delay: -((i * 1.7) % 14),
  drift: (i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 8),
}));

export function SnowOverlay({ active, snowEnabled }: SnowOverlayProps) {
  if (!active) return null;

  return (
    <div className="winter-layer" aria-hidden="true">
      <div className="winter-top-frost" />
      <div className="winter-edge-glow" />
      {snowEnabled &&
        FLAKES.map((f) => {
          const style = {
            left: `${f.left}%`,
            width: `${f.size}px`,
            height: `${f.size}px`,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            "--drift": `${f.drift}px`,
          } as CSSProperties;
          return <span key={f.id} className="snow-flake" style={style} />;
        })}
    </div>
  );
}
