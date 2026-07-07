import type { Schema } from "effect";
import { Model, VariantSchema } from "effect/unstable/schema";

const {
  Class,
  Field,
  FieldExcept,
  FieldOnly,
  Struct,
  Union,
  extract,
  fieldEvolve,
} = VariantSchema.make({
  variants: ["entity", "create", "patch", "draft"],
  defaultVariant: "entity",
});

const UuidV7Create = <const B extends string>(
  schema: Schema.brand<Schema.String, B>
) =>
  Field({
    entity: schema,
    create: Model.UuidV7WithGenerate(schema),
  });

export const EntitySchema = {
  Class,
  extract,
  Field,
  fieldEvolve,
  FieldExcept,
  FieldOnly,
  Struct,
  Union,
  UuidV7Create,
} as const;
