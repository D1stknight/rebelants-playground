// The round pictures a player can wear (public/avatars): the eleven warriors and the Queen, photographed from the games' own 3D figures.
export const AVATARS: { id: string; name: string }[] = [
  { id: "samurai", name: "Samurai" }, { id: "ronin", name: "Ronin" }, { id: "shogun", name: "Shogun" }, { id: "ashigaru", name: "Ashigaru" }, { id: "bushi", name: "Bushi" }, { id: "kenshi", name: "Kenshi" },
  { id: "warrior", name: "Warrior" }, { id: "yamabushi", name: "Yamabushi" }, { id: "sohei", name: "Sohei" }, { id: "wokou", name: "Wokou" }, { id: "buke", name: "Buke" }, { id: "queen", name: "The Queen" },
];
export const isAvatar = (v: unknown): v is string => typeof v === "string" && AVATARS.some((a) => a.id === v);
export const avatarUrl = (id: string) => `/avatars/${id}.webp`;
/** nobody is without a face: until a player picks one, the id decides (always the same ant for the same player) */
export function ownAnt(pid: string) { let h = 0; for (const c of String(pid || "guest")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVATARS[h % (AVATARS.length - 1)].id; }
