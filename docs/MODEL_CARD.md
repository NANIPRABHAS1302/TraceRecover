# Model Card: TraceRecover Reliability & 4-Bit QLoRA Recovery Policy

## 1. Model & System Details
- **System:** TraceRecover (`v1.0.0`) — 5-layer evidence-grounded self-healing framework (`Plan → Execute → Recover → Verify → Decide`).
- **Components:**
  - **Deterministic Verification & Recovery Core:** AST/schema tool executor, root-cause step localizer, bounded recovery engine (`RETRY`, `ARGUMENT_REPAIR`, `TOOL_SWITCH`, `REPLAN`; `max_retries=1`, `max_total_attempts=4`), entity-scoped NLI verifier (DeBERTa-v3 NLI with deterministic offline fallback), and 4-signal calibrated abstention policy (`ANSWER` / `WARN` / `ABSTAIN`).
  - **Standalone 4-Bit QLoRA Recovery Policy Adapter (`finetuning/train_qlora_policy.py`):** Targets `Qwen/Qwen2.5-7B-Instruct` using 4-bit NF4 quantization (`r = 16`, `lora_alpha = 32`, `lora_dropout = 0.05`, cosine LR `2e-4`, `3` epochs, `7` projection modules; `40,370,176` trainable parameters / `0.5273%` verified in CPU `--dry-run`).
- **Owner:** Pyadhindi Lakshmi Narasimha Reddy (`NANIPRABHAS1302`)
- **License:** MIT

## 2. Intended Use & Out-of-Scope Uses
- **Intended Use:** Research, benchmarking, and production-hardening of tool-augmented LLM agents that require strict claim grounding, bounded fault recovery, and zero-hallucination abstention on missing/contradictory tool observations.
- **Out-of-Scope Uses:** High-stakes autonomous medical, legal, or safety-critical actuation without human-in-the-loop review; unbounded open-internet browsing without sandboxing.

## 3. Evaluation Dataset & Split Integrity
- **Flagship Benchmark (`dataset_version = 2.0`, `seed = 42`):** `100` multi-hop tasks (`70` answerable + `30` abstention-required) evaluated across `0%`, `20%`, and `40%` injected tool fault regimes (`n = 300` paired runs).
- **QLoRA Fine-Tuning Telemetry (`data/tracerecover_step_level_telemetry.csv`):** Strict 80/20 task-grouped split (`seed = 42`, `0` task overlap): `934` training examples (`80` tasks) and `235` validation examples (`20` tasks).
- **Calibration Cross-Fitting:** 5-fold group-by-`task_id` out-of-fold evaluation preventing task leakage.

## 4. Verified Performance Metrics
Source: `results/phase8-run-20261123T183333634001Z/` and CI pytest (`217 passed, 4 skipped`).

| Fault Regime | Baseline ReAct Success | TraceRecover Success | Baseline Hallucination | TraceRecover Hallucination | Validated Self-Healing |
| :---: | :---: | :---: | :---: | :---: | :---: |
| `0%` | `86.0%` | **`100.0%`** | `13.1%` | **`0.0%`** | — *(clean regime)* |
| `20%` | `58.0%` | **`89.0%`** | `40.4%` | **`0.0%`** | **`52.4%`** (`22/42`) |
| `40%` | `40.0%` | **`79.0%`** | `57.6%` | **`0.0%`** | **`50.7%`** (`35/69`) |

- **Statistical Significance (`n = 300`):** Paired exact two-sided McNemar `p = 1.03 × 10⁻²⁵` (`+84` net TraceRecover wins, `0` regressions).
- **Calibration:** Pooled Brier Score = `0.165`, 10-bin ECE = `0.212`, 5-fold OOF strict selective accuracy = `99.4%` (`178/179`), `abstain_recall = 100.0%`.

## 5. Limitations & Risk Mitigations
- **Synthetic vs. Live Tool Faults:** Primary benchmark faults are deterministically injected across 4 controlled tool adapters; open-world API schema drift may exhibit longer-tail failure modes.
- **QLoRA GPU Training Status:** The QLoRA pipeline is CPU dry-run validated (`40.37M` LoRA params) and dataset-verified; full multi-epoch CUDA weights are intentionally excluded from Git and require a GPU runtime.
- **Conservatism Trade-Off:** Hard safety gates prioritize `0.0%` hallucination over coverage, increasing `ABSTAIN` rates under severe (`40%`) cascading tool failures.
