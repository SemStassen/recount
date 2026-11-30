import {
  Predicate,
  Schema,
  SchemaAST,
  SchemaGetter,
  SchemaTransformation,
} from "effect";

const redactedSecret = "<redacted>";

const redactedTransformation = new SchemaTransformation.Transformation(
  SchemaGetter.forbidden(() => "Cannot decode a redacted secret"),
  SchemaGetter.transform(() => redactedSecret)
);

const makeRedactedLink = (context: SchemaAST.Context | undefined) =>
  new SchemaAST.Link(
    new SchemaAST.Literal(
      redactedSecret,
      undefined,
      undefined,
      undefined,
      context === undefined
        ? undefined
        : new SchemaAST.Context(
            context.isOptional,
            context.isMutable,
            undefined,
            context.annotations
          )
    ),
    redactedTransformation
  );

const isRedactedDeclaration = (ast: SchemaAST.Declaration): boolean => {
  const representation = ast.annotations?.representation;

  return (
    Predicate.isReadonlyObject(representation) &&
    "id" in representation &&
    representation.id === "effect/schema/Redacted"
  );
};

const redactEncoding = (
  encoding: SchemaAST.Encoding | undefined,
  seen: WeakMap<SchemaAST.AST, SchemaAST.AST>
): SchemaAST.Encoding | undefined => {
  if (encoding === undefined) {
    return undefined;
  }

  const [first, ...rest] = encoding;

  const mapLink = (link: SchemaAST.Link): SchemaAST.Link => {
    const to = redactAst(link.to, seen);

    return to === link.to ? link : new SchemaAST.Link(to, link.transformation);
  };

  const nextFirst = mapLink(first);
  const nextRest = SchemaAST.mapOrSame(rest, mapLink);

  if (nextFirst === first && nextRest === rest) {
    return encoding;
  }

  return [nextFirst, ...nextRest];
};

const redactAst = (
  ast: SchemaAST.AST,
  seen: WeakMap<SchemaAST.AST, SchemaAST.AST>
): SchemaAST.AST => {
  const cached = seen.get(ast);

  if (cached !== undefined) {
    return cached;
  }

  let result: SchemaAST.AST = ast;

  if (SchemaAST.isDeclaration(ast)) {
    if (isRedactedDeclaration(ast)) {
      result = new SchemaAST.Declaration(
        ast.typeParameters,
        ast.run,
        ast.annotations,
        ast.checks,
        [makeRedactedLink(ast.context)],
        ast.context
      );
    } else {
      const encoding = redactEncoding(ast.encoding, seen);

      if (encoding !== ast.encoding) {
        result = new SchemaAST.Declaration(
          ast.typeParameters,
          ast.run,
          ast.annotations,
          ast.checks,
          encoding,
          ast.context,
          ast.encodingChecks,
          ast.encodingRun
        );
      }
    }
  } else if (SchemaAST.isObjects(ast)) {
    const propertySignatures = SchemaAST.mapOrSame(
      ast.propertySignatures,
      (ps) => {
        const type = redactAst(ps.type, seen);

        return type === ps.type
          ? ps
          : new SchemaAST.PropertySignature(ps.name, type);
      }
    );

    const indexSignatures = SchemaAST.mapOrSame(ast.indexSignatures, (is) => {
      const type = redactAst(is.type, seen);

      return type === is.type
        ? is
        : new SchemaAST.IndexSignature(is.parameter, type);
    });

    const encoding = redactEncoding(ast.encoding, seen);

    if (
      propertySignatures !== ast.propertySignatures ||
      indexSignatures !== ast.indexSignatures ||
      encoding !== ast.encoding
    ) {
      result = new SchemaAST.Objects(
        propertySignatures,
        indexSignatures,
        ast.annotations,
        ast.checks,
        encoding,
        ast.context,
        ast.encodingChecks
      );
    }
  } else if (SchemaAST.isArrays(ast)) {
    const elements = SchemaAST.mapOrSame(ast.elements, (element) =>
      redactAst(element, seen)
    );

    const rest = SchemaAST.mapOrSame(ast.rest, (element) =>
      redactAst(element, seen)
    );

    const encoding = redactEncoding(ast.encoding, seen);

    if (
      elements !== ast.elements ||
      rest !== ast.rest ||
      encoding !== ast.encoding
    ) {
      result = new SchemaAST.Arrays(
        ast.isMutable,
        elements,
        rest,
        ast.annotations,
        ast.checks,
        encoding,
        ast.context,
        ast.encodingChecks
      );
    }
  } else if (SchemaAST.isUnion(ast)) {
    const types = SchemaAST.mapOrSame(ast.types, (member) =>
      redactAst(member, seen)
    );

    const encoding = redactEncoding(ast.encoding, seen);

    if (types !== ast.types || encoding !== ast.encoding) {
      result = new SchemaAST.Union(
        types,
        ast.options,
        ast.annotations,
        ast.checks,
        encoding,
        ast.context,
        ast.encodingChecks
      );
    }
  } else if (SchemaAST.isSuspend(ast)) {
    const encoding = redactEncoding(ast.encoding, seen);

    result = new SchemaAST.Suspend(
      () => redactAst(ast.thunk(), seen),
      ast.annotations,
      ast.checks,
      encoding,
      ast.context
    );
  }

  seen.set(ast, result);

  return result;
};

/**
 * Derives a JSON encoder from `schema` that writes `"<redacted>"` for every `Schema.Redacted` or
 * `Schema.RedactedFromValue` node in the schema AST without unwrapping its plaintext.
 */
export const toRedactedJsonCodec = <S extends Schema.Top>(
  schema: S
): Schema.Codec<S["Type"], Schema.Json> =>
  Schema.make<Schema.Codec<S["Type"], Schema.Json>>(
    redactAst(Schema.toCodecJson(schema).ast, new WeakMap())
  );
