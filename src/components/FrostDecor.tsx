interface FrostProps {
  active: boolean;
}

/**
 * Soft organic snow drift resting cleanly along the top edge of the Floating Capsule Dock,
 * plus delicate icy rime/frost crystal filaments tucked inside the left and right corners.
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
            <stop offset="0%" stopColor="#f2f9ff" stopOpacity="0.96" />
            <stop offset="68%" stopColor="#d8eafc" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#b9d7f2" stopOpacity="0.72" />
          </linearGradient>
        </defs>
        <path
          d="M14,18 C22,10 38,5 58,8 C78,11 94,4 118,6 C146,8 164,3 196,7 C226,11 248,4 282,6 C318,8 342,3 376,7 C412,11 438,5 474,7 C510,9 536,3 572,6 C608,9 634,4 670,7 C706,10 732,4 768,7 C802,10 830,4 864,7 C898,10 924,4 958,7 C990,10 1018,5 1048,8 C1074,10 1094,12 1106,18 Z"
          fill="url(#snowCapGrad)"
        />
      </svg>

      <svg
        className="capsule-frost-corners"
        viewBox="0 0 1120 84"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="frostFadeL" cx="0%" cy="50%" r="100%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.30" />
            <stop offset="55%" stopColor="#bae6fd" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="frostFadeR" cx="100%" cy="50%" r="100%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#bae6fd" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="130" height="84" fill="url(#frostFadeL)" />
        <rect x="990" y="0" width="130" height="84" fill="url(#frostFadeR)" />
        {/* Delicate left frost filaments */}
        <g stroke="#e0f2fe" strokeOpacity="0.36" strokeWidth="0.9" fill="none">
          <path d="M2,12 L24,24 M12,4 L22,22 M4,68 L28,54 M10,80 L34,62 M2,40 L18,44" />
          <path d="M18,21 L28,15 M24,57 L36,68 M14,43 L22,50" />
        </g>
        {/* Delicate right frost filaments */}
        <g stroke="#e0f2fe" strokeOpacity="0.40" strokeWidth="0.9" fill="none">
          <path d="M1118,10 L1086,28 M1102,4 L1088,24 M1118,70 L1088,52 M1106,80 L1076,60 M1118,38 L1094,42" />
          <path d="M1094,24 L1078,14 M1094,56 L1080,68 M1100,41 L1088,49" />
        </g>
        {/* Subtle frost micro-crystals near edges */}
        <g fill="#f0f9ff" fillOpacity="0.5">
          <circle cx="14" cy="18" r="1.1" />
          <circle cx="29" cy="34" r="0.9" />
          <circle cx="18" cy="64" r="1.2" />
          <circle cx="44" cy="72" r="0.8" />
          <circle cx="1104" cy="16" r="1.2" />
          <circle cx="1084" cy="30" r="0.9" />
          <circle cx="1098" cy="58" r="1.1" />
          <circle cx="1068" cy="70" r="0.9" />
          <circle cx="1054" cy="18" r="0.8" />
        </g>
      </svg>
    </>
  );
}

/**
 * Miniature snow cap + frost glint on the primary launch button in winter mode.
 */
export function ButtonSnowCap({ active }: FrostProps) {
  if (!active) return null;

  return (
    <svg
      className="btn-snow-cap"
      viewBox="0 0 200 10"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M8,10 C18,4 34,2 54,5 C74,8 92,2 114,4 C136,6 154,2 172,5 C182,6 188,8 192,10 Z"
        fill="#eff8ff"
        fillOpacity="0.94"
      />
    </svg>
  );
}
