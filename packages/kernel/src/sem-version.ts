import {
  Order as EffectOrder,
  Schema as S,
  SchemaTransformation,
} from "effect";

const SemVersionPart = S.Int.check(
  S.isGreaterThanOrEqualTo(0),
  S.isLessThanOrEqualTo(999_999_999)
);

const Schema = S.Struct({
  major: SemVersionPart,
  minor: SemVersionPart,
  patch: SemVersionPart,
}).pipe(S.brand("SemVersion"));

export type SemVersion = typeof Schema.Type;

export function make(value: {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}): SemVersion {
  return Schema.make(value);
}

export const FromString = S.String.check(
  S.isPattern(/^(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})$/u)
).pipe(
  S.decodeTo(
    Schema,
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

export function format({ major, minor, patch }: SemVersion): string {
  return `${major}.${minor}.${patch}`;
}

export const Order: EffectOrder.Order<SemVersion> = EffectOrder.mapInput(
  EffectOrder.Tuple([
    EffectOrder.Number,
    EffectOrder.Number,
    EffectOrder.Number,
  ]),
  ({ major, minor, patch }) => [major, minor, patch] as const
);
