export interface WallpaperPreset {
  id: string;
  label: string;
  url: string;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  { id: "mountain-dusk", label: "Горная дорога", url: "/wallpapers/mountain-dusk.webp" },
  { id: "pine-ridge", label: "Хвойный хребет", url: "/wallpapers/pine-ridge.webp" },
  { id: "basalt-cliffs", label: "Базальтовые скалы", url: "/wallpapers/basalt-cliffs.webp" },
  { id: "alpine-lake", label: "Ночное озеро", url: "/wallpapers/alpine-lake.webp" },
  { id: "forest-road", label: "Лесная дорога", url: "/wallpapers/forest-road.webp" },
  { id: "torii-mist", label: "Тории в тумане", url: "/wallpapers/torii-mist.webp" },
  { id: "mount-fuji", label: "Силуэт Фудзи", url: "/wallpapers/mount-fuji.webp" },
  { id: "zen-lantern", label: "Дзен-фонарь", url: "/wallpapers/zen-lantern.webp" },
  { id: "katana-black", label: "Катана во тьме", url: "/wallpapers/katana-black.webp" },
  { id: "samurai-black", label: "Силуэт самурая", url: "/wallpapers/samurai-black.webp" },
];

export function resolveWallpaperUrl(wallpaperId: string): string {
  const found = WALLPAPER_PRESETS.find((w) => w.id === wallpaperId);
  return found ? found.url : "/wallpapers/mountain-dusk.webp";
}
