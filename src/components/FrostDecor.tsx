interface FrostProps {
  active: boolean;
}

/**
 * Photorealistic Antigravity-style hoarfrost + organic snow drift cap
 * for the bottom Floating Capsule Dock.
 */
export function CapsuleFrostDecor({ active }: FrostProps) {
  if (!active) return null;

  return (
    <>
      <svg
        className="capsule-snow-cap"
        viewBox="0 0 1120 18"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="snowCapGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4faff" stopOpacity="0.96" />
            <stop offset="68%" stopColor="#d9ebfc" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#bddaf4" stopOpacity="0.72" />
          </linearGradient>
        </defs>
        <path
          d="M14,18 C24,9 42,5 62,8 C82,11 102,4 128,6 C158,8 178,3 212,7 C246,11 272,4 308,6 C346,8 374,3 410,7 C448,11 476,5 514,7 C552,9 580,3 618,6 C656,9 684,4 722,7 C758,10 788,4 824,7 C860,10 890,4 926,7 C960,10 992,5 1026,8 C1058,10 1090,11 1106,18 Z"
          fill="url(#snowCapGrad)"
        />
      </svg>
      <img
        src="/frost-capsule.png"
        alt=""
        className="capsule-frost-img"
        aria-hidden="true"
        draggable={false}
      />
    </>
  );
}

/**
 * Soft miniature snow cap for buttons, online badge, nav bar, and favorite server pills.
 */
export function MiniSnowCap({
  active,
  variant = "button",
}: FrostProps & { variant?: "button" | "badge" | "nav" | "chip" }) {
  if (!active) return null;

  const classMap = {
    button: "btn-snow-cap",
    badge: "badge-snow-cap",
    nav: "nav-snow-cap",
    chip: "chip-snow-cap",
  };

  return (
    <svg
      className={classMap[variant]}
      viewBox="0 0 240 12"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`miniSnow-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f4faff" stopOpacity="0.95" />
          <stop offset="75%" stopColor="#d8ebfc" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#b9d7f2" stopOpacity="0.62" />
        </linearGradient>
      </defs>
      <path
        d="M8,12 C18,5 36,3 58,6 C82,9 102,2 126,5 C150,8 172,3 196,6 C214,8 224,9 232,12 Z"
        fill={`url(#miniSnow-${variant})`}
      />
    </svg>
  );
}

/**
 * Photorealistic hoarfrost corner texture for compact pills (nav bar, favorite server chips, badge).
 */
export function PillFrostOverlay({ active }: FrostProps) {
  if (!active) return null;
  return (
    <img
      src="/frost-pill.png"
      alt=""
      className="pill-frost-img"
      aria-hidden="true"
      draggable={false}
    />
  );
}
