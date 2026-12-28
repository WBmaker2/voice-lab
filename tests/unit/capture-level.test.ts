import { describe, expect, it } from "vitest";
import {
  CaptureError,
  LEVEL_BAR_COUNT,
  computeRmsFromBytes,
  levelFromRms,
  mapCaptureError,
} from "../../src/audio/capture";
import {
  buildPngFilename,
  buildWavFilename,
  formatClock,
  formatDuration,
  formatFileStamp,
  sanitizeFileName,
} from "../../src/domain/format";

describe("level meter helpers", () => {
  it("classifies RMS into labelled bars and text categories", () => {
    const silent = levelFromRms(0);
    expect(silent).toMatchObject({ bars: 1, label: "매우 작음", category: "silent", db: -60 });
    const quiet = levelFromRms(0.01);
    expect(quiet.category).toBe("quiet");
    expect(quiet.label).toBe("작음");
    const normal = levelFromRms(0.1);
    expect(normal.category).toBe("normal");
    expect(normal.label).toBe("보통");
    const loud = levelFromRms(0.3);
    expect(loud.category).toBe("loud");
    expect(loud.label).toBe("큼");
    const veryLoud = levelFromRms(0.8);
    expect(veryLoud.category).toBe("very-loud");
    expect(veryLoud.label).toBe("매우 큼");
    expect(veryLoud.bars).toBe(LEVEL_BAR_COUNT);
    for (const rms of [0, 0.001, 0.02, 0.1, 0.3, 0.9, 2, Number.NaN]) {
      const level = levelFromRms(rms);
      expect(level.bars).toBeGreaterThanOrEqual(1);
      expect(level.bars).toBeLessThanOrEqual(LEVEL_BAR_COUNT);
      expect(level.db).toBeGreaterThanOrEqual(-60);
      expect(level.db).toBeLessThanOrEqual(0);
      expect(level.label.length).toBeGreaterThan(0);
    }
  });

  it("computes RMS from time-domain analyser bytes", () => {
    expect(computeRmsFromBytes(new Uint8Array([]))).toBe(0);
    expect(computeRmsFromBytes(new Uint8Array([128, 128, 128, 128]))).toBeCloseTo(0, 6);
    const full = computeRmsFromBytes(new Uint8Array([0, 255]));
    expect(full).toBeCloseTo(1, 2);
    const half = computeRmsFromBytes(new Uint8Array([192, 64]));
    expect(half).toBeCloseTo(0.5, 2);
  });
});

describe("capture error mapping", () => {
  it("turns raw DOMException names into actionable Korean messages", () => {
    const permission = mapCaptureError({ name: "NotAllowedError" });
    expect(permission).toBeInstanceOf(CaptureError);
    expect(permission.code).toBe("permission");
    expect(permission.message).toContain("권한");
    expect(permission.message).toContain("오디오 파일");
    expect(mapCaptureError({ name: "NotFoundError" }).code).toBe("not-found");
    expect(mapCaptureError({ name: "DevicesNotFoundError" }).message).toContain("마이크를 찾을 수 없어요");
    expect(mapCaptureError({ name: "NotReadableError" }).code).toBe("busy");
    expect(mapCaptureError({ name: "WeirdError" }).code).toBe("unknown");
    const already = new CaptureError("empty", "비어 있음");
    expect(mapCaptureError(already)).toBe(already);
  });
});

describe("format helpers", () => {
  it("formats durations and clocks", () => {
    expect(formatDuration(5.2)).toBe("0:05.2");
    expect(formatDuration(0)).toBe("0:00.0");
    expect(formatDuration(59.96)).toBe("1:00.0");
    expect(formatDuration(Number.NaN)).toBe("0:00.0");
    expect(formatClock(3.9)).toBe("0:03");
    expect(formatClock(125)).toBe("2:05");
  });

  it("sanitises file names and strips paths and control characters", () => {
    expect(sanitizeFileName("C:\\Users\\me\\voice note.wav")).toBe("voice note.wav");
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName("/home/user/내 목소리.m4a")).toBe("내 목소리.m4a");
    expect(sanitizeFileName("bad\u0000name\u001f.wav")).toBe("badname.wav");
    expect(sanitizeFileName("   ")).toBe("오디오");
    expect(sanitizeFileName("....")).toBe("오디오");
    expect(sanitizeFileName("a".repeat(200))).toHaveLength(80);
  });

  it("builds timestamped WAV and PNG filenames in local time", () => {
    const date = new Date(2026, 11, 28, 9, 5, 33);
    expect(formatFileStamp(date)).toBe("20261228_0905");
    expect(buildWavFilename("chipmunk", date)).toBe("voice-lab_chipmunk_20261228_0905.wav");
    expect(buildWavFilename("custom", date)).toBe("voice-lab_custom_20261228_0905.wav");
    expect(buildWavFilename("bad name!", date)).toBe("voice-lab_badname_20261228_0905.wav");
    expect(buildPngFilename("robot", date)).toBe("voice-lab_waveform_robot_20261228_0905.png");
  });
});
