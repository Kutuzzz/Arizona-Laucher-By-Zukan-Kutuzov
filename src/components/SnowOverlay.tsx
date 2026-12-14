import type { CSSProperties } from "react";

interface SnowOverlayProps {
  active: boolean;
}

/**
 * Gentle, understated falling snow (only 18 small flakes, slow drift, GPU transform only).
 */
const FLAKES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: ((i * 53 + 9) % 94) + 3,
  size: i % 4 === 0 ? 2.8 : i % 2 === 0 ? 2 : 1.5,
  opacity: i % 4 === 0 ? 0.44 : i % 2 === 0 ? 0.3 : 0.2,
  duration: 13 + (i % 6) * 2.4,
  delay: -((i * 2.1) % 16),
  drift: (i % 2 === 0 ? 1 : -1) * (12 + (i % 4) * 7),
}));

export function SnowOverlay({ active }: SnowOverlayProps) {
  if (!active) return null;

  return (
    <div className="winter-layer" aria-hidden="true">
      <div className="winter-top-frost" />
      <div className="winter-edge-glow" />
      {FLAKES.map((f) => {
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
