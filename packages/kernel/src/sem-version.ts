import { Order, Schema, SchemaTransformation } from "effect";

const SemVersionPart = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(0),
  Schema.isLessThanOrEqualTo(999_999_999)
);

export const SemVersion = Schema.Struct({
  major: SemVersionPart,
  minor: SemVersionPart,
  patch: SemVersionPart,
}).pipe(Schema.brand("SemVersion"));

export type SemVersion = typeof SemVersion.Type;

export function formatSemVersion({ major, minor, patch }: SemVersion): string {
  return `${major}.${minor}.${patch}`;
}

export const SemVersionFromString = Schema.String.check(
  Schema.isPattern(
    /^(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})$/u
  )
).pipe(
  Schema.decodeTo(
    SemVersion,
    SchemaTransformation.transform({
      decode: (value) => {
        const [major, minor, patch] = value.split(".");

        return {
          major: Number(major),
          minor: Number(minor),
          patch: Number(patch),
        };
      },
      encode: ({ major, minor, patch }) => `${major}.${minor}.${patch}`,
    })
  )
);

export const semVersionOrder: Order.Order<SemVersion> = Order.mapInput(
  Order.Tuple([Order.Number, Order.Number, Order.Number]),
  ({ major, minor, patch }) => [major, minor, patch] as const
);
