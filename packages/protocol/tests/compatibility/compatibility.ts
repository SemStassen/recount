import { Schema } from "effect";

import type { Surface, SurfaceDocument, SurfaceNode } from "./surface.ts";

interface Side {
  readonly node: SurfaceNode;
  readonly definitions: SurfaceDocument["definitions"];
}

const at = (side: Side, node: SurfaceNode): Side => ({
  node,
  definitions: side.definitions,
});

/** Follows `#/$defs/<name>`; the name is a JSON pointer token. */
const dereference = (side: Side): Side => {
  if (side.node.$ref === undefined) {
    return side;
  }

  const name = decodeURIComponent(side.node.$ref.replace("#/$defs/", ""))
    .replaceAll("~1", "/")
    .replaceAll("~0", "~");

  return at(side, side.definitions[name] ?? {});
};

const isTypeList = Schema.is(Schema.Array(Schema.String));

const types = (node: SurfaceNode): ReadonlyArray<string> => {
  if (node.type === undefined) {
    return [];
  }

  return isTypeList(node.type) ? node.type : [node.type];
};

const acceptsType = (wide: SurfaceNode, narrow: SurfaceNode) => {
  if (wide.type === undefined) {
    return true;
  }

  const wideTypes = types(wide);

  return (
    narrow.type !== undefined &&
    types(narrow).every(
      (type) =>
        wideTypes.includes(type) ||
        (type === "integer" && wideTypes.includes("number"))
    )
  );
};

const acceptsEnum = (wide: SurfaceNode, narrow: SurfaceNode) =>
  wide.enum === undefined ||
  (narrow.enum !== undefined &&
    narrow.enum.every((value) => wide.enum?.includes(value) === true));

/** A bound on `wide` holds for every `narrow` value only when `narrow` is bound at least as tightly. */
const acceptsBounds = (wide: SurfaceNode, narrow: SurfaceNode) =>
  (wide.pattern === undefined || narrow.pattern === wide.pattern) &&
  (wide.format === undefined || narrow.format === wide.format) &&
  (wide.minLength === undefined ||
    (narrow.minLength ?? -1) >= wide.minLength) &&
  (wide.minimum === undefined ||
    (narrow.minimum ?? -Infinity) >= wide.minimum) &&
  (wide.maximum === undefined || (narrow.maximum ?? Infinity) <= wide.maximum);

const acceptsItems = (wide: Side, narrow: Side) =>
  wide.node.items === undefined ||
  (narrow.node.items !== undefined &&
    accepts(at(wide, wide.node.items), at(narrow, narrow.node.items)));

/**
 * Every key `wide` requires must be one `narrow` always sends. Every property `narrow` sends must
 * be accepted by `wide`, or ignored by it. A property that `narrow` does not declare is not sent.
 */
const acceptsObject = (wide: Side, narrow: Side) => {
  const narrowRequired = narrow.node.required ?? [];

  if (
    !(wide.node.required ?? []).every((key) => narrowRequired.includes(key))
  ) {
    return false;
  }

  const wideProperties = wide.node.properties ?? {};

  return Object.entries(narrow.node.properties ?? {}).every(
    ([key, narrowProperty]) => {
      const wideProperty = wideProperties[key];

      return wideProperty === undefined
        ? wide.node.additionalProperties !== false
        : accepts(at(wide, wideProperty), at(narrow, narrowProperty));
    }
  );
};

/**
 * Whether every value that `narrow` describes is also a value that `wide` describes. A client
 * built for one side keeps working when the other side moves this way.
 */
const accepts = (wideSide: Side, narrowSide: Side): boolean => {
  const wide = dereference(wideSide);
  const narrow = dereference(narrowSide);

  if (narrow.node.anyOf !== undefined) {
    return narrow.node.anyOf.every((branch) =>
      accepts(wide, at(narrow, branch))
    );
  }

  if (wide.node.anyOf !== undefined) {
    return wide.node.anyOf.some((branch) => accepts(at(wide, branch), narrow));
  }

  return (
    acceptsType(wide.node, narrow.node) &&
    acceptsEnum(wide.node, narrow.node) &&
    acceptsBounds(wide.node, narrow.node) &&
    acceptsItems(wide, narrow) &&
    acceptsObject(wide, narrow)
  );
};

const side = (document: SurfaceDocument): Side => ({
  node: document.schema,
  definitions: document.definitions,
});

const sameMiddlewares = (
  left: ReadonlyArray<string>,
  right: ReadonlyArray<string>
) => left.length === right.length && left.every((key, i) => key === right[i]);

/**
 * What a client built for `released` can no longer do against `current`. A payload must still be
 * accepted as the released client sends it. A success or error must still decode with the schema
 * the released client has.
 */
export const incompatibilities = (
  released: Surface,
  current: Surface
): ReadonlyArray<string> =>
  Object.entries(released.rpcs).flatMap(([tag, releasedRpc]) => {
    const currentRpc = current.rpcs[tag];

    if (currentRpc === undefined) {
      return [`${tag}: removed`];
    }

    return [
      ...(sameMiddlewares(releasedRpc.middlewares, currentRpc.middlewares)
        ? []
        : [`${tag}: middlewares changed`]),
      ...(accepts(side(currentRpc.payload), side(releasedRpc.payload))
        ? []
        : [`${tag}: payload no longer accepts what a released client sends`]),
      ...(accepts(side(releasedRpc.success), side(currentRpc.success))
        ? []
        : [
            `${tag}: success no longer decodes with a released client's schema`,
          ]),
      ...(accepts(side(releasedRpc.error), side(currentRpc.error))
        ? []
        : [`${tag}: error no longer decodes with a released client's schema`]),
    ];
  });
