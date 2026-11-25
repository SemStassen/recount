import { describe, expect, it } from "@effect/vitest";

import { domainEntryPoints } from "./harness/domain-entry-points.ts";

const discoveredDomainSpecifiers = Object.keys(
  import.meta.glob("../../domain/src/*/index.ts")
)
  .map((filePath) => {
    const folder = filePath.split("/").at(-2);

    return `@recount/domain/${folder}`;
  })
  .toSorted();

describe("client bundle module isolation", () => {
  it("checks every capability entry point in @recount/domain", () => {
    expect(Object.keys(domainEntryPoints).toSorted()).toStrictEqual(
      discoveredDomainSpecifiers
    );
  });

  it.each(Object.entries(domainEntryPoints))(
    "%s exports no Operations or Repository services",
    (_specifier, exportedModule) => {
      const leakedNames = Object.keys(exportedModule).filter((name) =>
        /(?:Operations|Repository|Handlers)$/u.test(name)
      );

      expect(leakedNames).toStrictEqual([]);
    }
  );
});
