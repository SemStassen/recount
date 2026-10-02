# Local work suggestions: decision models versus conventional LLMs

Date: 2026-10-02. Status: design interview in progress; no inference implementation or model choice approved.

## Question

Can a locally running decision model such as Clef produce useful retrospective Project and Activity suggestions, and is it preferable to a conventional local LLM?

## Settled product direction

- Work Suggestions propose bounded intervals of human work with inspectable evidence. They classify against existing Projects and Activities and can leave classifications unknown when evidence is insufficient.
- Suggestions require approval before becoming recorded time. They are distinct from Time Entries.
- A user presses a button to reconstruct a selected whole day, including periods already covered by Time Entries. Automatic background inference is deferred.
- The proposed UI has separate columns for confirmed entries and AI suggestions.
- Accepting suggestions must not silently replace overlapping entries; the user makes an explicit choice. Existing Time Entries may overlap.
- The initial suggested timeline represents primary human work rather than parallel background agent or build execution. Ambiguous or unobserved time need not be assigned.
- Captured work evidence must not leave the device for inference, preserving the existing local Recorded Activity boundary.
- A 16 GB Apple Silicon Mac is the initial evaluation target, not a demonstrated supported configuration. Less capable devices can use Recount without observation features.
- Compare Clef-family models with conventional local LLMs before selecting a model. Open-source availability alone does not establish usable local inference support or hardware fit.
- The MVP uses text evidence, not screenshots. Evidence preparation, interval construction, and classification should remain separable to permit later model or modality changes without an upfront plugin framework.
- Each generation run targets one selected Workspace; work outside that scope remains unknown rather than being forced into its Projects.
- Favor substantial work blocks over preserving every brief switch. Exact segmentation thresholds remain undecided.
- Favor reliable suggestions over complete coverage. Project and Activity may be independently unknown, allowing partial suggestions when only one classification is supported.
- Manual Project descriptions/context are deferred; the initial catalog uses existing names.
- No learning from approvals or corrections in the MVP; runs remain independent.
- A few minutes of end-to-end day processing is acceptable, but substantially longer is not. Provide progress and cancellation; the exact performance acceptance threshold remains to be fixed.
- Unaccepted suggestions remain in memory only. Closing the app discards them; suggestion persistence is deferred.
- Review and acceptance are individual, not bulk. Users can correct proposed intervals and classifications before creating Time Entries.
- Manual annotation of representative local days is acceptable but deferred; the MVP design must not imply that comparative accuracy has already been established.

## Working MVP recommendation — awaiting overall confirmation

Start with a conventional quantized local LLM as the deployment baseline, retaining Clef-flash as a classifier alternative. Keep the classification boundary narrow and domain-shaped rather than exposing provider prompts or APIs to shared UI. This recommendation is based on runtime simplicity and memory headroom, not demonstrated superior accuracy.

1. Read chronological local text observations for a selected day. Establish access through the pinned Screenpipe integration; existing aggregate summaries alone do not establish reliable work boundaries.
2. Prepare bounded candidate blocks using timestamps, capture gaps, and sustained context changes. Keep this preparation independent of the model; do not treat model inference as proof of elapsed human work.
3. Classify candidate blocks against a snapshot of the selected Workspace's Project and Activity catalogs. Include explicit unknown outcomes. Compare models against identical candidates when evaluation becomes available.
4. Decode and validate results locally: valid candidate references, catalog IDs, bounded times, and allowed unknowns. Preserve factual evidence references instead of relying on invented model explanations. Any model-assisted regrouping of blocks is a later experiment, not a settled requirement.
5. Hold suggestions in memory and render them separately from confirmed Time Entries. Accepting one uses the existing authoritative server Time Entry workflow, transferring only explicitly approved work-record fields, not raw observations.

Local model execution should be isolated from the UI's main thread and should not block capture. Exact process ownership and inference transport require a subsequent implementation design; no new client command executor or generic model-plugin framework is implied. Batch processing must expose progress and cancellation and must not silently truncate observations.

Default regeneration behavior can replace unaccepted suggestions after successful generation, preserving the current set on failure or cancellation. This is an incidental implementation default, not a consequential domain decision.

## External evidence

- [Cloudflare announcement](https://blog.cloudflare.com/clef-decision-models/): Clef uses schema-bound scoring rather than autoregressive text generation; Cloudflare reports an Apache-2.0 license, vision support, and classification benchmarks. These are vendor claims, not evidence of accuracy on Recount work histories.
- [Clef API documentation](https://developers.cloudflare.com/workers-ai/models/clef/): Clef is a 27B model with a 65,536-token context window. Inputs include state and predefined typed questions; outputs include probabilities over allowed options. The hosted interface allows up to four embedded images. Hosted API limits do not establish the local runtime's capabilities.
- [TypeSafe Jev announcement](https://typesafe.ai/blog/introducing-system-one-models-and-jev): describes bounded probabilistic decisions without string generation. Its schema-validity guarantee must not be interpreted as a guarantee of correct work attribution.
- Cloudflare describes Clef-flash as based on a 9B backbone. Actual local memory, quantization compatibility, latency, and battery impact remain unverified.

### Local-runtime findings

- The official [Clef-flash model card](https://huggingface.co/Cloudflare/clef-flash) documents PyTorch inference tested on an H200, not a validated Apple Silicon configuration. Published full-precision Flash weights exceed 16 GB before runtime overhead.
- A new [community Clef-flash MLX 4-bit port](https://huggingface.co/mlx-community/clef-flash-4bit) includes the custom decision head and publishes approximately 6.19 GB of weight files. This is a plausible 16 GB experiment, not measured memory fit or official Cloudflare Mac support. Ordinary chat-generation loaders do not execute its decision head.
- The [community Clef MLX 4-bit port](https://huggingface.co/mlx-community/clef-4bit) publishes approximately 16.31 GB of weight files, leaving insufficient practical headroom on the initial 16 GB target.
- The inspected local decision loader defaults to a 16,384-token budget including question schema and may truncate input. Hosted context limits must not be assumed locally; oversized evidence must be rejected or explicitly partitioned rather than silently losing the day's tail.
- [Official Qwen3-4B GGUF](https://huggingface.co/Qwen/Qwen3-4B-GGUF) provides a roughly 2.50 GB Q4_K_M baseline. [llama.cpp](https://github.com/ggml-org/llama.cpp) supports Apple Silicon acceleration and [grammar-constrained structured output](https://github.com/ggml-org/llama.cpp/blob/master/grammars/README.md), subject to JSON Schema subset limitations and application validation.
- File sizes are published artifact sizes, not peak RAM measurements. Neither candidate has been run on target hardware during this interview. Quantization may alter classification quality and probabilities.

Provisional recommendation: compare a conventional 4B quantized LLM baseline with Clef-flash MLX 4-bit on the same prepared work blocks. Do not target Clef 27B initially. A full-day product operation should process bounded evidence batches, not assume one full-day prompt is safe.

## Repository constraints

- Project is the existing domain term; Activity is a reusable kind-of-work classification, distinct from Recorded Activity.
- The currently inspected observation adapter retrieves aggregate activity summaries, not a complete chronological observation stream. Accurate interval reconstruction needs an evidence-access decision independent of model selection.
- Current collection uses visual OCR; audio, keyboard capture, and clipboard capture are disabled. Representable upstream fields are not necessarily collected or requested.
- Raw observations belong to the local OS user, independently of Recount authentication or Workspace ownership. Approval transfers derived work information into Workspace-owned Time Entries; the detailed transfer policy remains to be resolved.
- [ADR-0007](../adr/0007-separate-capture-intent-from-history-availability.md) preserves local tracker ownership. [ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md) gates future client command execution.
- Screenpipe's licensing pin remains binding. No later upstream implementation is authorized by this exploration.

## Evaluation proposal — not yet agreed

Use the same evidence and category catalogs for each model. Measure classification accuracy, abstention behavior, interval boundaries, review burden, processing time, peak memory, and battery/resource impact on target hardware. A conventional LLM baseline should use constrained structured output where supported; probabilities from a decision model still require workload-specific calibration checks.

Separate evidence preparation and segmentation from classification so that model comparisons do not accidentally compare different input pipelines. No implementation boundary is finalized yet.

## Open decisions

- Evidence modalities, chronological access, and interval granularity.
- Workspace scope and category context available locally.
- Treatment of off-screen work, interruptions, idle periods, and insufficient evidence.
- Acceptance/editing behavior, repeated generation, persistence, and evidence retention.
- Local inference runtime feasibility and a labeled evaluation set with success criteria.
- Runtime ownership and transport boundaries for inference and approved Time Entry creation.
