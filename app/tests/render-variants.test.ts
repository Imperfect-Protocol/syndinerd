import { describe, expect, it } from "vitest";
import { wgslMaterial } from "imperfect-graphics";
import { terrainWgsl } from "@/render/terrain-wgsl";

describe("compile-time render variants", () => {
  it("omits disabled material stages instead of branching on flags", () => {
    const off = wgslMaterial({
      lightmap: false, radiosity: false, textures: false, kernelSize: 5,
    });
    expect(off).not.toContain("materialDirectAt");
    expect(off).not.toContain("materialRadioAt");
    expect(off).not.toContain("materialSamplePbr");
    expect(off).not.toContain("frame.features");

    const lightOnly = wgslMaterial({
      lightmap: true, radiosity: false, textures: false, kernelSize: 1,
    });
    expect(lightOnly).toContain("materialDirectAt");
    expect(lightOnly).not.toContain("materialRadioAt");
    expect(lightOnly).not.toContain("materialSamplePbr");
  });

  it("unrolls kernels and emits only non-zero taps", () => {
    const k1 = wgslMaterial({
      lightmap: true, radiosity: false, textures: false, kernelSize: 1,
    });
    const k3 = wgslMaterial({
      lightmap: true, radiosity: false, textures: false, kernelSize: 3,
    });
    const k5 = wgslMaterial({
      lightmap: true, radiosity: false, textures: false, kernelSize: 5,
    });
    expect(k1).not.toContain("sum = sum +");
    expect((k3.match(/sum = sum \+/g) ?? []).length).toBe(9);
    expect((k5.match(/sum = sum \+/g) ?? []).length).toBe(13);
    expect(k5).not.toContain("for (");
  });

  it("selects the relief or flat terrain vertex law at compile time", () => {
    const relief = terrainWgsl(true);
    const flat = terrainWgsl(false);
    expect(relief).toContain("fieldHeight(p) - SEA, 0.0) * RELIEF");
    expect(flat).not.toContain("fieldHeight(p) - SEA, 0.0) * RELIEF");
    expect(flat).toContain("return 0.0;");
    expect(relief).not.toContain("frame.features");
    expect(flat).not.toContain("frame.features");
  });
});
