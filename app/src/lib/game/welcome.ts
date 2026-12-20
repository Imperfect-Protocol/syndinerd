import { ASSETS, FISH_PRICE, STARTING_CREDITS } from "@/lib/economy/god";
import type { ChatMessage } from "@/components/chat-console";

/** The opening God message shown in a fresh chat console. */
export const WELCOME: ChatMessage = {
  role: "god",
  text:
    `I am the Artificial God of an endless coast. The land runs on forever — drag to wander, hold Ctrl and drag to rotate/tilt, scroll to zoom; the bright 48×48 plot is wherever you are looking.\n\n` +
    `Raising the Town Hall costs **1,000 credits** of your **${STARTING_CREDITS.toLocaleString("en-US")}**. ` +
    `Say \`build town hall\` and point at the ground: hover to preview the footprint, then click to found it. ` +
    `Every work rises the same way — \`build a house\` and click the map, or name an exact spot: \`build a house at 5,5\` (1,1 is the plot's north-east corner; the first number counts west from the east edge, the second south from the north edge). ` +
    `Buildings face the nearest road, and the preview shows the plaza and road they will claim. ` +
    `Raise houses, docks, boats, markets and car parks — and advance the days until the town turns a profit. ` +
    `The economy in one line: every settler buys a fish a day for ${FISH_PRICE} credits, and a supplied market sells up to ${ASSETS.market.sells} a day. ` +
    `Impatient? Say \`build a random town\`. Ask \`what can I build?\` for the full catalogue.`,
};
