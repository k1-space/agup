import { describe, it, expect } from "bun:test";
import {
  mergeJsonSettings,
  type JsonFootprint,
} from "../../src/lib/json-merge";

describe("mergeJsonSettings", () => {
  it("merges canonical keys into an empty target", () => {
    const source = JSON.stringify({
      general: { preferredEditor: "neovim" },
      ui: { theme: "Dark" },
    });
    const result = mergeJsonSettings(source, "");

    expect(JSON.parse(result.content)).toEqual({
      general: { preferredEditor: "neovim" },
      ui: { theme: "Dark" },
    });
  });

  it("preserves unmanaged keys in the target", () => {
    const existing = JSON.stringify({
      auth: { token: "secret123" },
      ide: { hasSeenNudge: true },
      ui: { fontSize: 14 },
    });
    const source = JSON.stringify({
      ui: { theme: "GitHub Light Colorblind" },
      general: { vimMode: true },
    });

    const result = mergeJsonSettings(source, existing);
    const parsed = JSON.parse(result.content);

    expect(parsed.auth).toEqual({ token: "secret123" });
    expect(parsed.ide).toEqual({ hasSeenNudge: true });
    expect(parsed.ui).toEqual({
      fontSize: 14,
      theme: "GitHub Light Colorblind",
    });
    expect(parsed.general).toEqual({ vimMode: true });
  });

  it("updates existing managed values when changed in source", () => {
    const existing = JSON.stringify({
      general: { preferredEditor: "nano" },
    });
    const source = JSON.stringify({
      general: { preferredEditor: "neovim" },
    });

    const result = mergeJsonSettings(source, existing);
    expect(JSON.parse(result.content).general.preferredEditor).toBe("neovim");
  });

  it("deletes a managed key when removed from source based on previous footprint", () => {
    const existing = JSON.stringify({
      auth: { token: "abc" },
      ui: { theme: "Dark", fontSize: 16 },
    });
    // Source no longer has ui.theme:
    const source = JSON.stringify({
      ui: { fontSize: 16 },
    });
    const previousFootprint: JsonFootprint = {
      paths: ["ui.theme", "ui.fontSize"],
    };

    const result = mergeJsonSettings(source, existing, previousFootprint);
    const parsed = JSON.parse(result.content);

    expect(parsed.auth).toEqual({ token: "abc" });
    expect(parsed.ui.fontSize).toBe(16);
    expect(parsed.ui.theme).toBeUndefined();
  });

  it("throws ParseError on invalid source JSON", () => {
    expect(() => mergeJsonSettings("{ invalid json", "{}")).toThrow();
  });

  it("throws ParseError on invalid existing JSON", () => {
    expect(() => mergeJsonSettings("{}", "{ bad json")).toThrow();
  });
});
