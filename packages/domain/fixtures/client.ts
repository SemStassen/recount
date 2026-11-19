import { ClientId, generateUuid } from "@recount/kernel";

import { Client, ClientName } from "#client";

export type ClientFixtureInput = Partial<Omit<Client, "name">> & {
  readonly name?: string;
};

/** A Client, with defaults for everything a test or seed does not set. */
export const makeClientFixture = ({
  name = "Test client",
  ...client
}: ClientFixtureInput = {}) =>
  Client.make({
    id: ClientId.make(generateUuid()),
    name: ClientName.make(name),
    ...client,
  });
