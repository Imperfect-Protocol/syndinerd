import { hash01v } from "imperfect-graphics";

/** Periodic value noise for the variation texture (the renderer's own
 *  vnoise scheme, fed by the library's hash01v). */
export class NoiseTexture {
  static data(): Uint8Array {
    const data = new Uint8Array(256 * 256 * 4);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const o = (y * 256 + x) * 4;
        data[o] = Math.round(255 * NoiseTexture.vnoise(x / 256, y / 256, 8, 7));
        data[o + 1] = Math.round(255 * NoiseTexture.vnoise(x / 256, y / 256, 32, 11));
        data[o + 2] = Math.round(255 * hash01v(x, y, 13));
        data[o + 3] = 255;
      }
    }
    return data;
  }

  private static vnoise(u: number, v: number, freq: number, salt: number): number {
    const gx = u * freq;
    const gy = v * freq;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = NoiseTexture.smooth(gx - x0);
    const fy = NoiseTexture.smooth(gy - y0);
    const n00 = hash01v(NoiseTexture.wrap(x0, freq), NoiseTexture.wrap(y0, freq), salt);
    const n10 = hash01v(NoiseTexture.wrap(x0 + 1, freq), NoiseTexture.wrap(y0, freq), salt);
    const n01 = hash01v(NoiseTexture.wrap(x0, freq), NoiseTexture.wrap(y0 + 1, freq), salt);
    const n11 = hash01v(NoiseTexture.wrap(x0 + 1, freq), NoiseTexture.wrap(y0 + 1, freq), salt);
    const a = n00 + (n10 - n00) * fx;
    const b = n01 + (n11 - n01) * fx;
    return a + (b - a) * fy;
  }

  private static smooth(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private static wrap(i: number, freq: number): number {
    return i - Math.floor(i / freq) * freq;
  }
}
