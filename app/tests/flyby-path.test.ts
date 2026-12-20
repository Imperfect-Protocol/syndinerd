import { describe, expect, it } from "vitest";
import { FlybyPath, type CameraPose } from "@/render/flyby/flyby-path";

const start: CameraPose = {
  focusX: 10,
  focusY: 20,
  zoom: 1,
  yaw: -Math.PI / 4,
  elevation: (40 * Math.PI) / 180,
};

const path = new FlybyPath({ centerX: 24, centerY: 24, start });

describe("flyby path", () => {
  it("starts and ends on the saved camera pose", () => {
    const first = path.sample(0);
    const last = path.sample(1);
    expect(first).toEqual(start);
    expect(last.focusX).toBeCloseTo(start.focusX);
    expect(last.focusY).toBeCloseTo(start.focusY);
    expect(last.zoom).toBeCloseTo(start.zoom);
    expect(last.elevation).toBeCloseTo(start.elevation);
    expect(last.yaw).toBeCloseTo(start.yaw + Math.PI * 2);
    expect(path.poseAt(FlybyPath.durationMs)).toBeNull();
  });

  it("orbits all the way around while always looking at the claim centre", () => {
    const quarter = path.sample(0.25);
    const half = path.sample(0.5);
    const threeQuarter = path.sample(0.75);
    for (const pose of [quarter, half, threeQuarter]) {
      expect(pose.focusX).toBe(24);
      expect(pose.focusY).toBe(24);
    }
    expect(quarter.yaw - start.yaw).toBeCloseTo(Math.PI / 2);
    expect(half.yaw - start.yaw).toBeCloseTo(Math.PI);
    expect(threeQuarter.yaw - start.yaw).toBeCloseTo((3 * Math.PI) / 2);
  });

  it("rises far on the lobes and swoops close and low at the waist", () => {
    const waist = path.sample(0.25);
    const lobe = path.sample(0.5);
    expect(lobe.zoom).toBeGreaterThan(waist.zoom);
    expect(lobe.elevation).toBeGreaterThan(waist.elevation);
    expect(lobe.elevation).toBeGreaterThan(start.elevation);
    expect(waist.elevation).toBeLessThan(start.elevation);
  });
});
