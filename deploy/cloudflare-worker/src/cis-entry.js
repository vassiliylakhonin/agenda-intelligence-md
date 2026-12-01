import { WorkerEntrypoint } from "cloudflare:workers";
import { counterpartyName } from "./counterparty-lookup.js";
import { matchCounterparty } from "./upstream_snapshot.js";

export { default } from "./index.js";

export class CisSnapshotLookup extends WorkerEntrypoint {
  async lookup(name) {
    const query = counterpartyName({ name });
    if (!query) return null;
    return matchCounterparty(this.env, { name: query });
  }
}
