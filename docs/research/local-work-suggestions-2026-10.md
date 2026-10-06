# Local work suggestions: model selection and evaluation

**Date:** October 2, 2026; status corrected October 6. **Question:** Can an on-device decision model or conventional language model use local text evidence to propose useful Project/Activity classifications?

**Status:** Apple Foundation Models was selected for the initial Mac MVP, and an experimental implementation now exists. Comparative accuracy, target-hardware performance, and distribution readiness remain unverified. This note retains model-selection evidence and evaluation proposals, not a pending implementation checklist. Current ownership and behavior live in [the architecture guide](../module-and-runtime-architecture.md#local-work-suggestions) and [desktop guide](../../apps/desktop/README.md#local-work-suggestions-experimental-mac-mvp); terms live in [CONTEXT.md](../../CONTEXT.md).

## Selected approach and constraints

- Use Apple's **on-device** Foundation Models language model first. The selection favors OS-managed deployment, not demonstrated superior accuracy. Qwen/llama.cpp and Clef-flash are later comparison candidates, not initial dependencies.
- Prepare bounded text-evidence candidates independently of classification. Evidence, proposed work intervals, and accepted Time Entries have different semantics; a model's classification does not prove continuous human work.
- Classify against existing Project/Activity catalogs, allowing either classification to remain unknown. Do not invent categories or force work outside the selected Workspace into its catalog.
- Generate on demand; the review UI defaults to a selected day. Suggestions remain ephemeral and require individual review/editing before ordinary Time Entry creation. Automatic background inference, bulk acceptance, persistence, and learning from corrections are deferred.
- Captured evidence stays on-device. Approval sends only edited Time Entry fields through the existing server workflow; evidence references, captured text, and model outputs do not accompany it. Private Cloud Compute and hosted inference are not fallbacks.
- The initial evaluation target is a 16 GB Apple Silicon Mac, not a demonstrated supported configuration. macOS/model eligibility and readiness must be checked. Recount remains usable without observation features.

The former phased implementation plan is retired: it described work now implemented and requirements not all fulfilled. In particular, Workspace suggestion isolation, generation-error feedback, post-approval removal, and suggestion draft-switching fixes were explicitly deferred. Progress is exposed by the host capability but not consumed by the UI. Native process lifetime/cancellation, packaging, and inference quality still need real-device verification. These limitations are not resolved by this documentation cleanup.

## Model evidence

### Apple Foundation Models — selected baseline

[Foundation Models](https://developer.apple.com/documentation/foundationmodels) exposes the on-device Apple Intelligence language model through [SystemLanguageModel](https://developer.apple.com/documentation/foundationmodels/systemlanguagemodel), available from macOS 26. It is separate from Vision OCR. Device, region, settings, and model readiness constrain availability.

[Guided generation](https://developer.apple.com/documentation/foundationmodels/generating-swift-data-structures-with-guided-generation) supports typed outputs and dynamic allowed values, fitting a Workspace catalog. [Context guidance](https://developer.apple.com/documentation/foundationmodels/managing-the-context-window) documents a 4,096-token on-device session budget. Compact evidence, instructions, output schemas, and results all consume context; do not assume a full-day prompt fits or allow silent truncation.

The OS manages model assets and updates, avoiding a separate application weight bundle but limiting application-level model-version pinning. Recount still needs a native Swift integration. Only the on-device path meets the agreed privacy boundary; OS-managed deployment is not evidence of acceptable latency or attribution accuracy.

### Clef and Clef-flash — decision-model challengers

- [Cloudflare's announcement](https://blog.cloudflare.com/clef-decision-models/) describes schema-bound scoring rather than autoregressive text generation, an Apache-2.0 license, vision support, and classification benchmarks. These are vendor claims, not Recount-workload results.
- [Hosted Clef documentation](https://developers.cloudflare.com/workers-ai/models/clef/) describes a 27B model, 65,536-token context, typed questions, probabilities over allowed options, and up to four images. Hosted limits do not establish local-loader capabilities.
- [TypeSafe's Jev announcement](https://typesafe.ai/blog/introducing-system-one-models-and-jev) describes bounded probabilistic decisions. Schema-valid output does not guarantee correct work attribution.
- The [official Clef-flash model card](https://huggingface.co/Cloudflare/clef-flash) documents PyTorch inference on an H200, not validated Apple Silicon support. Its 9B backbone's full-precision weights exceed 16 GB before overhead.
- A [community Clef-flash MLX 4-bit port](https://huggingface.co/mlx-community/clef-flash-4bit) includes the custom decision head and publishes roughly 6.19 GB of weight files. Ordinary chat loaders do not execute that head. This is a plausible experiment, not measured hardware fit or official Mac support.
- The [community Clef MLX 4-bit port](https://huggingface.co/mlx-community/clef-4bit) publishes roughly 16.31 GB of weights, leaving insufficient practical headroom on the initial target.
- The inspected local decision loader defaulted to a 16,384-token budget including question schemas and could truncate input. Hosted context must not be assumed locally; loader behavior needs review before any adoption.

Artifact sizes are not peak RAM. Quantization can alter accuracy and probability calibration. No candidate was evaluated on representative Recount histories during this research.

### Conventional local LLM — independent comparison baseline

[Official Qwen3-4B GGUF](https://huggingface.co/Qwen/Qwen3-4B-GGUF) offers a roughly 2.50 GB Q4_K_M artifact. [llama.cpp](https://github.com/ggml-org/llama.cpp) supports Apple Silicon acceleration and [grammar-constrained structured output](https://github.com/ggml-org/llama.cpp/blob/master/grammars/README.md), subject to JSON Schema subset limitations and application validation. This is a packaging/feasibility candidate, not a measured classification winner.

## Evaluation proposal

Use identical local evidence snapshots, prepared candidates, and category catalogs for all adapters. Otherwise a model comparison accidentally compares different segmentation pipelines.

| Measure | Question |
| --- | --- |
| Project/Activity accuracy | Are supported classifications correct, including independently unknown fields? |
| Abstention and false attribution | Does the model leave insufficient evidence unknown rather than force complete coverage? |
| Boundaries and gaps | Do proposed intervals avoid treating observation gaps or background execution as continuous human work? |
| Review burden | How much correction is needed before an honest day is accepted? |
| Resource cost | What are cold startup, full-workload latency, peak memory, and battery/capture impact? |
| Robustness | Are malformed outputs, catalog IDs, candidate references, and token limits handled locally without data loss or egress? |

Manual annotation is acceptable but deferred; without labels, report feasibility rather than comparative accuracy. A few minutes for day reconstruction was considered acceptable, but a numerical acceptance gate remains undecided. An LLM's self-reported confidence is not calibrated probability; decision-model probabilities also need workload-specific calibration.

If comparing Clef-flash later, audit/pin its custom loader and avoid executing unreviewed remote model code. Use the existing narrow classification boundary, not a generic plugin framework. More evidence modalities, segmentation thresholds, category context, and model-assisted regrouping remain experiments rather than requirements.

## Evidence and policy limits

This was documentation/model-card research, not an inference benchmark or privacy audit. Remote model cards and docs can change. [ADR-0007](../adr/0007-separate-capture-intent-from-history-availability.md) owns local recorder lifetime; [ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md) still gates client command execution. The Screenpipe licensing pin remains binding, and paused-history access remains separately deferred. Neither this research nor its consolidation authorizes new dependencies, cloud fallbacks, or reopening deferred UI work.
