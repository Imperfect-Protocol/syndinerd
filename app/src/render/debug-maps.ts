/** Debug map name -> index carried in frame.extras.w by the /show command.
 *  Any other name is encoded as 100 + hash(name) % 9000 so the shader can
 *  give it its own generated colour. */
export const DEBUG_MAPS: Record<string, number> = {
  composite: 0,
  indexmap: 1,
  watermap: 2,
  buildingsmap: 3,
  roadsmap: 4,
  heightmap: 5,
  serverheightmap: 6,
  clientheightmap: 7,
  lightmap: 8,
  radiosity: 9,
};

export function debugIndexFor(name: string): number {
  const key = name.trim().toLowerCase();
  const known = DEBUG_MAPS[key];
  if (known !== undefined) return known;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return 100 + (h % 9000);
}
