import type { WallpaperPreset } from "./types";

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: "mountain-dusk",
    label: "Горная дорога (2C)",
    url: "/wallpapers/mountain-dusk.webp",
  },
  {
    id: "arizona-dusk",
    label: "Трасса Аризоны",
    url: "/wallpapers/arizona-dusk.webp",
  },
  {
    id: "nocturnal-coupe",
    label: "Ночной хайвей",
    url: "/wallpapers/nocturnal-coupe.webp",
  },
  {
    id: "monochrome-city",
    label: "Монохромный город",
    url: "/wallpapers/monochrome-city.webp",
  },
  {
    id: "penthouse-night",
    label: "Ночной проспект",
    url: "/wallpapers/penthouse-night.webp",
  },
  {
    id: "winter-highway",
    label: "Зимняя дорога",
    url: "/wallpapers/winter-highway.webp",
    winterRecommended: true,
  },
  {
    id: "winter-city",
    label: "Зимний город",
    url: "/wallpapers/winter-city.webp",
    winterRecommended: true,
  },
];

export function resolveWallpaperUrl(
  wallpaperId: string,
  customSrc: string | null,
  winterMode: boolean,
  winterWallpaperMode: string,
): string {
  if (winterMode) {
    if (winterWallpaperMode === "winter-highway") {
      return "/wallpapers/winter-highway.webp";
    }
    if (winterWallpaperMode === "winter-city") {
      return "/wallpapers/winter-city.webp";
    }
  }

  if (wallpaperId === "custom" && customSrc) {
    return customSrc;
  }

  const found = WALLPAPER_PRESETS.find((w) => w.id === wallpaperId);
  return found ? found.url : "/wallpapers/mountain-dusk.webp";
}
