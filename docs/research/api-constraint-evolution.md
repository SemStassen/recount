# API constraint evolution: requests, historical entities, and drafts

Researched 2026-09-15 against the official sources below. Provider policies are reported separately from design deductions; no prior research is used as evidence.

## Findings from documented policies

### Google AIPs

- **Compatibility includes accepted inputs and observable behavior.** AIP-180 requires old clients to work against newer servers within the same major version. It explicitly explains that making resource-name formats more restrictive breaks previously successful requests. **Deduction:** raising `minLength` or lowering `maxLength` so that previously valid requests fail is likewise a compatibility change; the AIP does not provide a generic min/max migration recipe. [G1]
- **Relaxing length limits is not automatically safe either.** AIP-180 says APIs **should** treat expected string upper-bound increases as incompatible. Its rationale is concrete: clients may store returned values in fixed-length database columns or depend on URL limits. This is broader than input acceptance alone. [G1]
- **Non-empty can be a resource invariant.** AIP-203 distinguishes `REQUIRED` on a request from `REQUIRED` on a user-supplied resource field. For the latter, “the resource is only valid if a ‘truthy’ value is stored”; empty strings are not truthy. An update may omit that field when it is also absent from the update mask, meaning no change. Adding `REQUIRED` to a previously optional field is incompatible. The annotation documents behavior; it does not itself implement validation. [G2]

### Microsoft Azure REST guidelines (data plane)

- **Specify constraints explicitly:** minimum length, maximum length, legal characters, and comparison rules. PUT/PATCH processing rejects field names or values not known/valid to the requested `api-version` with HTTP 400. The error example includes `PasswordTooShort` and `minLength: 6`; it illustrates validation reporting, not a policy for changing password requirements. [A1, sections “JSON,” “Create / Update / Replace Processing Rules,” and “Handling Errors”]
- **Version selection is not blanket permission to break clients.** Every operation requires `api-version`, but the guidelines also require existing workloads to keep working and adoption of a new service version without code changes. Breaking-change exceptions require approval, communication, and a deprecation period. Thus “just bump the version and tighten the limit” is not Azure’s general policy. [A1, “API Versioning”]
- **Read/write round trips matter.** Azure prescribes the same JSON schema for GET responses and PUT/POST requests/responses, with a PATCH request containing the same fields but no required fields. Its stated purpose includes passing a response back as a request. **Deduction:** returning historical values that a subsequent replacement rejects needs an explicit compatibility solution; separate validators alone do not preserve this contract. These are wire-schema guidelines, not instructions for internal domain classes. [A1, “Resource Schema & Field Mutability”]

### Stripe: supported claims and concrete lifecycle examples

- The API version controls request parameters, response properties, and webhook behavior. Requests can select a version using `Stripe-Version`; major releases can contain breaking changes, whereas monthly releases contain only backward-compatible changes. This documents versioned API behavior, **not** a general promise that every validation limit is frozen. [S1, S2]
- Stripe explicitly considers changes to the length/format of **opaque strings**, including object IDs, backward-compatible, and tells clients to accommodate IDs up to 255 characters. This is a specific contrast with Google’s string-length guidance, not permission to tighten arbitrary user-input limits. [S2]
- **Historical representation example:** resources inside retrieved events reflect the account’s default API version when the event occurred. That concerns event payload versions; it does not establish grandfathering of historical entity field constraints. [S2]
- **Draft example:** invoices start as `draft`; finalization changes them to `open`, ensures an invoice number is present, and makes certain properties immutable. Payment cannot be collected before finalization. This supports state-dependent completeness and mutability, not a claim that draft invoices permit arbitrary empty fields. [S3]

## Design implications (synthesis, not provider mandates)

| Concept | Question it answers | Consequence |
| --- | --- | --- |
| Request policy | What may this operation/version accept now? | A create/rename policy can be stricter than the set of historical values, but tightening an existing public contract still requires compatibility handling. |
| Entity invariant | What must hold for every entity represented by this type/state? | Include genuine non-empty and structural rules. If supported historical entities violate a proposed rule, migrate them or represent their legacy state explicitly before treating it as universal. |
| Draft state | What incomplete work is meaningful to retain? | Allow incompleteness deliberately for that state and enforce completion at the transition. A UI editing buffer need not be a persisted domain entity. |

**Illustrative policy:** historical titles may have length 1–200 while a new create/rename contract permits 3–100. A two-character title can remain a valid historical entity without being a valid new title. Decide explicitly whether an unrelated patch preserves it, whether resubmitting the unchanged title is accepted, and how GET→PUT behaves. Merge sparse updates before checking whole-entity invariants; check operation-specific admission rules according to the documented update semantics. This is a design option, not a policy verified for all three providers.

**Should the domain allow empty strings?** Only if empty has a legitimate meaning in the represented state. Public API evolution does not require universally permissive domain entities: Google provides a direct non-empty invariant example. Conversely, draft incompleteness, absence, explicit clearing, and legacy values are different meanings and should not be collapsed into `""` by default.

**Evidence boundary:** the reviewed sources do not prescribe a universal algorithm for “stricter new writes, grandfathered historical lengths,” nor establish Stripe’s internal persistence validators or a specific Stripe min/max tightening migration. API version, entity/schema version, and lifecycle state must not be treated as interchangeable.

## Official sources

- [G1] Google AIP-180, Backwards compatibility: https://google.aip.dev/180 (especially “Changing string length,” “Changing resource names,” and “Semantic changes”).
- [G2] Google AIP-203, Field behavior documentation: https://google.aip.dev/203 (especially “Required” and “Backwards compatibility”).
- [A1] Microsoft Azure REST API Guidelines: https://github.com/microsoft/api-guidelines/blob/vNext/azure/Guidelines.md (especially `#json-specify-string-constraints`, `#resource-schema--field-mutability`, and `#api-versioning`).
- [S1] Stripe API versioning: https://docs.stripe.com/api/versioning
- [S2] Stripe API upgrades: https://docs.stripe.com/upgrades
- [S3] Stripe invoice status transitions and finalization: https://docs.stripe.com/invoicing/integration/workflow-transitions
