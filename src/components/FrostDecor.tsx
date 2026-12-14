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
 * Organic snow drift cap + subtle hoarfrost rim for full glass panels
 * (Servers, Mods, Settings) and Saved Logins popover.
 */
export function PanelFrostDecor({
  active,
  variant = "panel",
}: FrostProps & { variant?: "panel" | "popover" }) {
  if (!active) return null;

  const isPopover = variant === "popover";

  return (
    <>
      <svg
        className={isPopover ? "popover-snow-cap" : "panel-snow-cap"}
        viewBox={isPopover ? "0 0 360 14" : "0 0 1120 16"}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`panelSnow-${variant}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4faff" stopOpacity="0.95" />
            <stop offset="70%" stopColor="#d9ebfc" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#bddaf4" stopOpacity="0.68" />
          </linearGradient>
        </defs>
        {isPopover ? (
          <path
            d="M10,14 C22,6 44,4 72,7 C100,10 124,3 158,6 C192,9 224,3 258,6 C292,9 322,4 350,14 Z"
            fill={`url(#panelSnow-${variant})`}
          />
        ) : (
          <path
            d="M16,16 C28,8 50,4 76,7 C104,10 132,3 166,6 C202,9 236,3 276,6 C318,9 354,4 396,7 C440,10 478,3 520,6 C562,9 598,3 640,6 C684,9 722,4 764,7 C806,10 844,3 886,6 C928,9 966,4 1008,7 C1046,10 1084,9 1104,16 Z"
            fill={`url(#panelSnow-${variant})`}
          />
        )}
      </svg>
      <div className="panel-frost-clip" aria-hidden="true">
        <img
          src={isPopover ? "/frost-pill.png" : "/frost-capsule.png"}
          alt=""
          className={isPopover ? "popover-frost-img" : "panel-frost-img"}
          draggable={false}
        />
      </div>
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
