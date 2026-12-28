// components/RebelGP/icons.tsx — the seven things a box can hold, and the power mark, drawn as plain signs
import React from "react";
import type { ItemId } from "../../lib/rgpConfig";
const D: Record<ItemId, [string, React.ReactNode]> = {
  slick: ["#ffb82e", <><path d="M12 3c3 4.5 5 7 5 10a5 5 0 0 1-10 0c0-3 2-5.5 5-10z" fill="currentColor" /><path d="M3 20c3-2 6-1.5 9-.5s6 .5 9-.5" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" /></>],
  shell: ["#7dff48", <><circle cx="14.5" cy="12" r="5.8" fill="currentColor" /><path d="M2.5 8h5M1.5 12h5M2.5 16h5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></>],
  wasp: ["#ffd23a", <><path d="M12 9c3 0 4 3 4 5.5S14 21 12 21s-4-4-4-6.5S9 9 12 9z" fill="currentColor" /><path d="M9 13h6M8.8 16.5h6.4" stroke="#1a1206" strokeWidth="1.7" /><path d="M10 10C5 9 2.5 6 3 4c3-1 7 2 8 6M14 10c5-1 7.5-4 7-6-3-1-7 2-8 6" fill="currentColor" opacity=".65" /></>],
  spore: ["#c78bff", <><circle cx="9" cy="10" r="5" fill="currentColor" /><circle cx="15.5" cy="9" r="4" fill="currentColor" opacity=".8" /><circle cx="14" cy="15" r="5" fill="currentColor" opacity=".9" /><circle cx="6.5" cy="16" r="3" fill="currentColor" opacity=".7" /></>],
  nectar: ["#59d8ff", <path d="M13.5 2 5 13.5h5.5L9 22l10-12.5h-6z" fill="currentColor" />],
  shield: ["#8fc8ff", <><path d="M12 2.5 20 5.5v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z" fill="currentColor" /><path d="M12 6v11.5M7.5 10h9" stroke="#0b1a2a" strokeWidth="1.8" /></>],
  wrath: ["#ff4fd0", <><path d="M4 8l4 3.5L12 4l4 7.5L20 8l-1.5 9h-13z" fill="currentColor" /><path d="M6 20.5h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></>],
};
export const ItemIcon = ({ id, size = 34 }: { id: ItemId; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} style={{ color: D[id][0], display: "block" }} aria-hidden>{D[id][1]}</svg>;
export const itemColor = (id: ItemId) => D[id][0];
