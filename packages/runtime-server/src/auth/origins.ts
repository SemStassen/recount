import { HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";

export const HttpOrigin = HttpUrlString.check(
  Schema.makeFilter((value) => URL.parse(value)?.origin === value, {
    message: "Expected an HTTP(S) origin without a path or trailing slash",
  })
);
