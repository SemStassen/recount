import { ClientId, generateUuid } from "@recount/kernel";

import { Client, ClientName } from "#client";

export type ClientSeedInput = Partial<Omit<Client, "name">> & {
  readonly name?: string;
};

/** A Client, with defaults for everything a test or seed does not set. */
export const makeClientSeed = ({
  name = "Test client",
  ...client
}: ClientSeedInput = {}) =>
  Client.make({
    id: ClientId.make(generateUuid()),
    name: ClientName.make(name),
    ...client,
  });
