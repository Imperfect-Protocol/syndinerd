import { STAGE } from "imperfect-graphics";
import type { GpuDevice, WgpuBindGroupLayout } from "imperfect-graphics";

export interface MaterialLayouts {
  layout: WgpuBindGroupLayout;
  featureLayout: WgpuBindGroupLayout;
}

/** Group-1 bind-group layouts shared by ground, box and wedge clumps. */
export class MaterialLayoutFactory {
  static create(dev: GpuDevice["device"]): MaterialLayouts {
    const layout = dev.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: STAGE.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
        { binding: 1, visibility: STAGE.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
        { binding: 2, visibility: STAGE.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
        { binding: 3, visibility: STAGE.FRAGMENT, sampler: { type: "filtering" } },
        { binding: 4, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
        { binding: 5, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
        { binding: 6, visibility: STAGE.VERTEX | STAGE.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 7, visibility: STAGE.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
        { binding: 8, visibility: STAGE.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 9, visibility: STAGE.FRAGMENT, texture: { sampleType: "float" } },
      ],
    });
    const featureLayout = dev.createBindGroupLayout({
      entries: [
        { binding: 10, visibility: STAGE.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
        { binding: 11, visibility: STAGE.FRAGMENT, sampler: { type: "non-filtering" } },
      ],
    });
    return { layout, featureLayout };
  }
}
