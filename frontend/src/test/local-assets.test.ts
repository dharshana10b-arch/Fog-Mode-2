import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { IMAGES } from "@/assets/images";

const root = path.resolve(__dirname, "../..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "test" ? [] : sourceFiles(full);
    return /\.(ts|tsx|css)$/.test(name) ? [full] : [];
  });
}

describe("image portability", () => {
  it("ships every scene image as a local file", () => {
    for (const url of Object.values(IMAGES)) {
      expect(existsSync(path.join(root, "public", url)), url).toBe(true);
    }
  });

  it("has no source file that depends on hosted asset links", () => {
    const offenders = sourceFiles(path.join(root, "src")).filter((file) =>
      /__l5e\/|\.asset\.json/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
