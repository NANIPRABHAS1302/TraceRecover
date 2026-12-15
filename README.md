# TraceRecover

**Evidence-grounded self-healing and uncertainty-aware reliability framework for tool-augmented LLM agents — separating committed observations from discarded tool faults to reach 100% / 89% / 79% task success with 0.0% hallucination.**

[![CI](https://github.com/NANIPRABHAS1302/TraceRecover/actions/workflows/ci.yml/badge.svg)](https://github.com/NANIPRABHAS1302/TraceRecover/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/NANIPRABHAS1302/TraceRecover?color=E11D48&label=release)](https://github.com/NANIPRABHAS1302/TraceRecover/releases/tag/v1.0.0)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](requirements.txt)
[![Hallucination Gate](https://img.shields.io/badge/Hallucination-0.0%25%20(p%3D1.03e--25)-16A34A)](#results--benchmarks)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[**Interactive Case Study ↗**](https://naniprabhas1302.github.io/projects/tracerecover/) · [**Trace Lab ↗**](https://naniprabhas1302.github.io/labs/tracerecover/) · [**Model Card**](docs/MODEL_CARD.md)

---

## Verified Benchmark Visual

*Retina benchmark plot (`results/phase8-run-20261123T183333634001Z/plots/png/task_success.png`) comparing Baseline ReAct vs. TraceRecover across `0%`, `20%`, and `40%` injected tool faults (`n = 300` paired runs, `seed = 42`).*

<p align="center">
  <img src="results/phase8-run-20261123T183333634001Z/plots/png/task_success.png" width="49%" alt="TraceRecover vs Baseline ReAct task success across 0%, 20%, and 40% injected tool faults" />
  <img src="results/phase8-run-20261123T183333634001Z/plots/png/hallucination_rate.png" width="49%" alt="TraceRecover 0% hallucination rate vs Baseline ReAct across fault regimes" />
</p>

---

<!-- ARCHITECTURE:START -->
## System Architecture

<p align="center"><img src="docs/architecture.svg" width="100%" alt="TraceRecover 5-Layer Self-Healing System Architecture" /></p>

<details>
<summary><strong>Developer Deep-Dive: 5-Layer Pipeline, Data Contracts &amp; Mermaid Spec</strong></summary>

### Five-Layer Reliability Pipeline (`Plan → Execute → Recover → Verify → Decide`)

| Layer | Core Modules | Input → Output | Failure / Fallback |
| :--- | :--- | :--- | :--- |
| **1. Plan** | `agent/planner.py`, `config.py` (`LLMClient`) | User query → Multi-step tool plan (`local`, `gemini`, `openai`, `anthropic`) | Automatic `404`/`429`/`503`/timeout failover across Gemini models and graceful web synthesis (`WARN`). |
| **2. Execute** | `agent/react_agent.py`, `tools/executor.py`, `trace/trace_logger.py` | Typed tool call → AST/schema-validated execution (`calculator`, `python_exec`, `search`, `mock_api`) | Isolates timeouts, bad args, and tool crashes into `discarded` JSONL provenance steps. |
| **3. Recover** | `tools/failure_injector.py`, `healing/detector.py`, `healing/localizer.py`, `healing/recovery.py` | Fault signal + trace → Root-cause localization + bounded healing (`RETRY`, `ARGUMENT_REPAIR`, `TOOL_SWITCH`, `REPLAN`; `max_retries=1`, `max_total_attempts=4`) | Exhausted healing budget escalates directly to conservative `ABSTAIN` branch. |
| **4. Verify** | `grounding/claim_extractor.py`, `grounding/evidence_checker.py`, `grounding/nli_verifier.py` | Atomic factual claims + committed evidence → Entity-scoped NLI verdict (DeBERTa-v3 NLI + deterministic offline fallback) | Any contradiction or zero supporting claims triggers hard safety gate. |
| **5. Decide** | `uncertainty/estimator.py`, `uncertainty/calibrator.py`, `uncertainty/abstention.py` | 4-signal trace reliability (`grounding`, `tool_success`, `recovery_reliability`, `self_consistency`) → `ANSWER` (`U < 0.15`), `WARN` (`0.15 <= U < 0.55`), or `ABSTAIN` (`U >= 0.55`) | Unverified claims or contradictions always route to auditable `ABSTAIN` JSONL payload. |

### Mermaid Specification (`docs/architecture.mmd`)

```mermaid
flowchart LR
  subgraph client["Client & Planning"]
    fastapi_ui["FastAPI / Uvicorn Dashboard<br/>[FastAPI · Uvicorn]<br/>POST /api/run · Live Demo UI"]
    planner["Planner & Failover Router<br/>[agent/planner.py]<br/>Gemini 503 failover + local"]
  end
  subgraph execution["Execution & Faults"]
    runner["Open-Ended Runner & Faults<br/>[open_ended_runner.py]<br/>Fault Injection Harness"]
  end
  subgraph recovery["QLoRA Recovery"]
    qlora_synth[("4-bit QLoRA Synthesizer<br/>[Qwen2.5-7B-Instruct]<br/>934 train / 235 val")]
  end
  subgraph decision["Verification & Decision"]
    verifier{"Deterministic Verifier<br/>[verifier.py]<br/>217 CI tests passing"}
    decision_gate[("Decision Gate (ANSWER / WARN)<br/>[Calibration Gate]<br/>ANSWER / WARN · 0% Hallucination")]
    abstain_branch["Crimson ABSTAIN / Fault Branch<br/>[Evidence Gate]<br/>Unverified -> Safe ABSTAIN"]
  end
  fastapi_ui -->|"HTTP/JSON"| planner
  planner -->|"Trace Context"| runner
  runner -.->|"Fault Signal"| qlora_synth
  qlora_synth -->|"Recovered Plan"| verifier
  verifier -->|"Verified Verdict"| decision_gate
  verifier -.->|"Fault Signal"| abstain_branch
```

</details>
<!-- ARCHITECTURE:END -->

---

## Results &amp; Benchmarks

Verified from `results/phase8-run-20261123T183333634001Z/` (`dataset_version = 2.0`, `100` multi-hop tasks: `70` answerable + `30` abstention-required, `n = 300` paired runs, `seed = 42`) and GitHub Actions CI (`217 passed, 4 skipped in 15.25s`).

| Fault Rate | Baseline ReAct Success | **TraceRecover Success** | Baseline Hallucination | **TraceRecover Hallucination** | **Validated Self-Healing** |
| :---: | :---: | :---: | :---: | :---: | :---: |
| **0%** | `86.0%` | **`100.0%`** | `13.1%` | **`0.0%`** | `—` *(clean regime)* |
| **20%** | `58.0%` | **`89.0%`** | `40.4%` | **`0.0%`** | **`52.4%`** (`22/42`) |
| **40%** | `40.0%` | **`79.0%`** | `57.6%` | **`0.0%`** | **`50.7%`** (`35/69`) |

- **Statistical Significance (`n = 300`):** Paired exact two-sided McNemar **`p = 1.03 × 10⁻²⁵`** (`+84` net TraceRecover wins, **`0` regressions**).
- **Calibration &amp; Zero-Leakage Cross-Fitting:** Pooled Brier Score = **`0.165`** · 10-bin ECE = **`0.212`** · 5-fold group-by-`task_id` OOF strict selective accuracy = **`99.4%`** (`178/179`, `abstain_recall = 100.0%`).
- **Component Ablations (`0% / 20% / 40%` success):** `without_grounding` (`90% / 79% / 70%`, `11.1–14.9%` hallucination), `without_uncertainty` (`80% / 69% / 57%`, `20.0–43.0%` hallucination), `without_localization` (`100% / 73% / 53%`, `0.0%` recovery).
- **4-Bit QLoRA Recovery Extension (`finetuning/`):** Task-grouped 80/20 split (`934` train / `235` val examples, `0` task overlap) targeting `Qwen/Qwen2.5-7B-Instruct` (`r = 16`, `lora_alpha = 32`, `40,370,176` trainable LoRA params / `0.5273%`, CPU `--dry-run` verified).

---

## Quick Start (3 Commands)

```bash
# 1. Create virtual environment & install dependencies (works 100% offline with LLM_PROVIDER=local)
python -m venv venv && venv/bin/pip install -r requirements.txt  # Windows: venv\Scripts\pip install -r requirements.txt

# 2. Launch the 6-page FastAPI Material Design 3 dashboard (or via Docker: docker compose up --build)
LLM_PROVIDER=local uvicorn web_dashboard:app --host 127.0.0.1 --port 8000

# 3. Reproduce the flagship 100-task benchmark & run the CI test suite
python -m eval.run_all --seed 42 && python -m pytest -v --ignore=tests/test_browser_e2e.py --ignore=tests/test_phase3_browser_e2e.py --ignore=tests/test_phase5_connect_hub_e2e.py --ignore=tests/test_phase6_dashboard_e2e.py --ignore=tests/test_phase7_1_dashboard_e2e.py --ignore=tests/test_phase7_2_dashboard_e2e.py --ignore=tests/test_phase7_workspace_e2e.py --ignore=tests/test_phase8_3_final_user_journey_e2e.py
```

Open **`http://127.0.0.1:8000`** for **Overview**, **Live Demo** (4 deterministic presets + optional `.env` keys), **Results &amp; Charts**, **Datasets**, **Execution Logs**, and **Research Report**.

---

## Design Decisions &amp; Trade-offs

- **Strict `committed` vs. `discarded` Trace Provenance Separation:** Failed or unhealed tool outputs are quarantined in `TraceLogger` so the verifier and answer synthesizer can never cite corrupted intermediate tool state. *Trade-off:* Slightly larger JSONL trace payloads and stricter step state transitions.
- **Bounded 4-Action Recovery Budget (`max_retries=1`, `max_total_attempts=4`):** Caps cascading retry storms while still recovering `52.4%` (`20%` fault) and `50.7%` (`40%` fault) of injected failures deterministically. *Trade-off:* Rejects open-ended retry loops that might occasionally succeed on flaky endpoints.
- **Hard Safety Gates Before Calibration Thresholds (`ANSWER` / `WARN` / `ABSTAIN`):** Any contradiction or missing supporting claim forces immediate `ABSTAIN`, driving hallucination to **`0.0%`** across all 300 paired runs. *Trade-off:* Conservative coverage under `40%` cascading faults (`79.0%` success vs. higher-risk guessing).
- **Decoupled Standalone 4-Bit QLoRA Policy (`finetuning/`):** Keeps learned policy distillation (`Qwen2.5-7B-Instruct`, `934` train / `235` val task-grouped) strictly isolated from the deterministic production core so CI stays fast and reproducible on CPU. *Trade-off:* Full multi-epoch QLoRA training requires an external CUDA GPU runtime.
- **FastAPI + Multi-Provider Failover Router (`config.py`):** Automatic `404`/`429`/`503`/timeout failover across fast Gemini models and deterministic local fallback keeps live demos resilient. *Trade-off:* Degraded web-synthesis fallback emits `WARN` instead of `ANSWER`.

---

## Limitations &amp; Future Work

- **Controlled Tool Surface:** Flagship benchmarks inject deterministic faults across 4 controlled tool types (`calculator`, `python_exec`, `search`, `mock_api`); open-world API schema drift needs broader connector evaluation.
- **GPU Adapter Training:** QLoRA weights (`*.safetensors`, `adapters/`) are intentionally gitignored; run `finetuning/train_qlora_policy.py` on CUDA (T4/A100) to benchmark fine-tuned macro-F1 against the deterministic heuristic policy.
- **Legacy Browser E2E Tests:** 8 older multi-tab Playwright E2E scripts (referencing the deprecated 13-tab UI) are excluded in `ci.yml` and scheduled for migration to the streamlined 6-page Material Design 3 UI.

---

## Documentation &amp; License

- **Model Card:** [docs/MODEL_CARD.md](docs/MODEL_CARD.md)
- **Research &amp; Handoff Docs:** [docs/FINAL_PROJECT_REPORT.md](docs/FINAL_PROJECT_REPORT.md) · [CITATION.cff](CITATION.cff)
- **License:** Released under the [MIT License](LICENSE).
