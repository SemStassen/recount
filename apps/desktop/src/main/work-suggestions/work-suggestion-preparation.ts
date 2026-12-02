import type { TimeRange } from "@recount/kernel";
import { Array as EffectArray, DateTime, Order } from "effect";

import type { WorkEvidence } from "../recorder/recording-engine.ts";

/** Provisional conservative thresholds, not measured product guarantees. */
export const preparationLimits = {
  gap: 120_000,
  switch: 120_000,
  minimum: 60_000,
  maximum: 30 * 60_000,
  displaySkew: 1000,
};

export interface EvidenceSnapshot {
  readonly range: TimeRange;
  readonly observations: ReadonlyArray<WorkEvidence>;
}

export interface Candidate {
  readonly id: string;
  readonly interval: TimeRange;
  readonly evidence: ReadonlyArray<WorkEvidence>;
}

const context = (e: WorkEvidence) => JSON.stringify([e.app, e.window, e.url]);

function ambiguousObservations(observations: ReadonlyArray<WorkEvidence>) {
  const focused = observations.filter(
    (observation) => observation.focused === true
  );

  const ambiguous = new Set<string>();

  for (const [index, current] of focused.entries()) {
    for (let next = index + 1; next < focused.length; next += 1) {
      const other = focused[next];

      if (
        other === undefined ||
        other.timestamp - current.timestamp > preparationLimits.displaySkew
      ) {
        break;
      }

      const isSimultaneous =
        current.display !== other.display ||
        current.timestamp === other.timestamp;

      if (isSimultaneous && context(current) !== context(other)) {
        ambiguous.add(current.id);
        ambiguous.add(other.id);
      }
    }
  }

  return ambiguous;
}

export function prepareCandidates(snapshot: EvidenceSnapshot) {
  const observations = EffectArray.sort(
    snapshot.observations,
    Order.combine(
      Order.mapInput(
        Order.Number,
        (evidence: WorkEvidence) => evidence.timestamp
      ),
      Order.mapInput(Order.String, (evidence: WorkEvidence) => evidence.id)
    )
  );

  const candidates: Array<Candidate> = [];
  const ambiguous = ambiguousObservations(observations);

  let block: Array<WorkEvidence> = [];
  let pending: Array<WorkEvidence> = [];

  const flush = () => {
    const [first] = block;
    const last = block.at(-1);

    if (
      first &&
      last &&
      last.timestamp - first.timestamp >= preparationLimits.minimum
    ) {
      candidates.push({
        id: first.id,
        interval: {
          start: DateTime.makeUnsafe(first.timestamp),
          end: DateTime.makeUnsafe(last.timestamp),
        },
        evidence: block,
      });
    }

    block = [];
  };

  const drain = () => {
    block.push(...pending);
    pending = [];
  };

  for (const observation of observations) {
    if (ambiguous.has(observation.id)) {
      drain();
      flush();
      continue;
    }

    const previous = pending.at(-1) ?? block.at(-1);

    // Visibility and missing focus are not proof of primary human attention.
    if (observation.focused !== true) {
      continue;
    }

    if (
      previous &&
      (observation.timestamp - previous.timestamp > preparationLimits.gap ||
        observation.timestamp - (block[0]?.timestamp ?? previous.timestamp) >=
          preparationLimits.maximum)
    ) {
      drain();
      flush();
    }

    if (!block[0] || context(observation) === context(block[0])) {
      drain();
      block.push(observation);
    } else {
      if (pending[0] && context(pending[0]) !== context(observation)) {
        drain();
      }

      pending.push(observation);

      if (
        pending[0] &&
        observation.timestamp - pending[0].timestamp >= preparationLimits.switch
      ) {
        flush();
        block = pending;
        pending = [];
      }
    }
  }

  drain();
  flush();

  return { candidates };
}

export function compactEvidence(candidate: Candidate) {
  const seen = new Set<string>();

  const unique = candidate.evidence.filter((observation) => {
    const key = JSON.stringify([
      observation.app,
      observation.window,
      observation.url,
      observation.text,
    ]);

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);

    return true;
  });

  const samples = [
    ...new Set([0, Math.floor(unique.length / 2), unique.length - 1]),
  ].flatMap((index) => (unique[index] ? [unique[index]] : []));

  return JSON.stringify({
    observations: candidate.evidence.length,
    distinctObservations: unique.length,
    sampling:
      "First/middle/last distinct facts; OCR excerpts only, not complete coverage.",
    // A named table avoids repeating field labels and opaque frame IDs in model context.
    // Full evidence identities and timestamps remain attached to the review suggestion.
    columns: [
      "secondsFromBlockStart",
      "app",
      "window",
      "url",
      "text",
      "excerpted",
    ],
    samples: samples.map((e) => [
      (e.timestamp - candidate.interval.start.epochMilliseconds) / 1000,
      e.app,
      e.window,
      e.url,
      e.text.slice(0, 400),
      e.text.length > 400,
    ]),
  });
}
