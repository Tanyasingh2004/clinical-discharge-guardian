# 🏥 CareGuardian — Open Biomedical SLM & Clinical Discharge Safety Guardian

**Live Demo:** [https://clinical-discharge-guardian.vercel.app/](https://clinical-discharge-guardian.vercel.app/)  
**Domain:** Clinical NLP Safety, Biomedical Small Language Models & Universal Accessibility  
**License:** MIT  
**Version:** 2.4.0  

> **Research & Clinical NLP Safety Notice:** CareGuardian is a research demonstration using **only open, de-identified, and synthetic data** (MeDAL corpus & HIPAA Safe Harbor synthetic discharge summaries). **Never enter real patient records or Protected Health Information (PHI).** This tool performs assistive simplification only and is **not** an autonomous medical diagnosis or prescribing system.

---

## 📌 Overview

Hospital discharge summaries are dense, abbreviation-heavy, and prone to post-discharge medication misinterpretation—especially for elderly patients, multilingual Indian-language speakers, and individuals with low health literacy. **CareGuardian** combines open Small Language Models (`Qwen/Qwen2.5-3B-Instruct`, `Bio_ClinicalBERT`, `d4data/biomedical-ner-all`, and `MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`) with deterministic pharmacological graphs (**NIH NLM RxNav**, **TWOSIDES**, and **MeDAL**) across a verifiable 4-stage clinical safety pipeline—with **zero proprietary LLM APIs** and strict Human-in-the-Loop clinician escalation.

---

## 🏗️ 4-Stage Clinical NLP & Safety Pipeline

1. **Stage 1 — Hybrid Clinical Abbreviation Resolver ([backend/abbreviation_resolver.py](backend/abbreviation_resolver.py)):**
   - Designed around the **MeDAL** (14.3M-record Medical Abbreviation Disambiguation) benchmark.
   - Detects uppercase clinical acronyms, Latin dosing codes (`PO`, `QD`, `BID`, `TID`, `QHS`, `PRN`, `OD`, `OS`), and polysemous short forms (`MS`, `PE`, `SOB`, `ASA`, `DM`, `HTN`, `CKD`, `STEMI`).
   - Resolves exact sense from local sentence/clause context (e.g., *Mitral Stenosis* vs. *Multiple Sclerosis* vs. *Morphine Sulfate*; *Once Daily* vs. *Right Eye*) with per-token confidence scores and interactive inline badges.
2. **Stage 2 — Atomic Fact Extraction & Constrained Bilingual Rewriter ([backend/bilingual_rewriter.py](backend/bilingual_rewriter.py)):**
   - Extracts a structured ground-truth clinical fact checklist (`medications`, `warnings_red_flags`, `activity_and_diet_restrictions`, `follow_up_instructions`, `negations_and_contraindications`).
   - Generates **5th–6th grade Simple English** instructions and culturally adapted **Hindi (Devanagari)** and **Bengali (Bengali script)** care plans preserving English drug names alongside transliterated names for medicine-strip matching.
3. **Stage 3 — Live Evaluation Metrics Scorecard ([backend/metrics_evaluator.py](backend/metrics_evaluator.py)):**
   - **Readability (Flesch-Kincaid Grade Level):** Tracks source-to-target simplification (e.g., `Grade 13.4 → Grade 5.4`).
   - **Factual Consistency (NLI Entailment):** Verifies simplified output against source notes via `DeBERTa-v3` entailment and entity/dosage checks, flagging any ungrounded drug or numeric dose.
   - **Instruction Omission Rate:** Cross-checks every atomic clinical fact (including `"Do NOT take"` prohibitions and red flags) against bilingual outputs, surfacing any missed items verbatim.
4. **Stage 4 — Calibrated Confidence Gate & Clinician Reviewer Mode ([backend/confidence_calibrator.py](backend/confidence_calibrator.py)):**
   - Weighted multi-factor certainty calibration:
     - **Token Certainty (30%)** + **Abbreviation Certainty (25%)** + **NLI Factual Consistency (25%)** + **Fact Completeness (20%)**.
   - **Hard-Cap Safety Rule:** If any medication dose, frequency, red-flag warning, or corrupted segment is omitted, `overall_confidence` is hard-capped at **`0.65`**, automatically triggering clinician review regardless of language fluency.
   - Interactive threshold slider (`50%`–`99%`, default `80%`) and **Clinician Reviewer Mode** inspection modal that locks/blurs unverified patient instructions behind a safety overlay until edited and signed off.

---

## 💻 Workspace, Benchmarks & Model Card Views

- **SLM Workspace (`#workspace`):**
  - Immediate plain-text input box (`Doctor's Discharge Notes (Text)`) with **Clear** action and **Optional Multimodal Input** (`Scan / OCR` & `Voice Dictation`) tucked inside a collapsible accordion.
  - **4 Curated Synthetic Demo Presets:**
    1. `Case 1: Standard Cardiology Discharge` (`CASE-01`) — High-confidence clean bilingual rewrite & triple-therapy DDI check.
    2. `Case 2: Ambiguous Abbreviations (MeDAL Edge Case)` (`DEMO-MEDAL-EDGE`) — Polysemy test across `MS`, `OD`, `PE`, and `SOB`.
    3. `Case 3: Dense Polypharmacy & Negations` (`DEMO-NEGATIONS`) — Dynamic extraction & preservation of `"Do NOT take"` contraindications.
    4. `Case 4: Incomplete / Corrupted Note` (`DEMO-CORRUPTED`) — Triggers low confidence / hard cap (`<= 65%`) -> Human Clinician Review escalation.
  - **Pipeline Execution Trace (JSON) Drawer:** Displays exact per-stage latency in milliseconds (`pipeline_trace.stage_latencies_ms`) and expandable raw JSON payload with **Copy JSON**.
  - **Live Backend Connection Status & Fallback ([src/lib/slmApi.ts](src/lib/slmApi.ts)):** Header pill displays `SLM Backend: Connected [Qwen2.5-3B • CUDA]` when reachable via `VITE_SLM_API_URL` / `NEXT_PUBLIC_SLM_API_URL` (`http://localhost:8000` default) or gracefully switches to `Offline / Demo Mode` on Vercel with pre-computed preset outputs, tunnel URL input, and custom-text fallback notice.
- **Evaluation & Benchmarks (`#benchmarks`, [src/components/EvaluationBenchmarks.tsx](src/components/EvaluationBenchmarks.tsx)):**
  - **Section A:** MeDAL Disambiguation Comparison Table (Accuracy %, Parameter Size, Local/Offline Capability, Latency) comparing CareGuardian SLM (`93.6%`, `3B`, `42 ms`) against reference GPT-4 (`89.4%`, `1,850 ms`), LLaMA-3-70B (`87.1%`, `2,400 ms`), and Bio_ClinicalBERT (`78.5%`).
  - **Section B:** 100-Item Rewrite & Calibration Summary (`Grade 13.4 → Grade 5.3`, `98.4%` Factual Consistency, `0.8%` Omission Rate, `95.2% Precision / 100% Recall` at the `0.80` threshold).
  - **Section C:** Interactive 100-Item Test Set Explorer powered by [backend/test_set_100.json](backend/test_set_100.json) (`50` MeDAL items, `40` Discharge Rewrites, `10` Documented Hard Failures) with category filters, text search, and one-click **Load & Run in Workspace**.
- **Printable 1-Page Model Card (`#model-card`, [src/components/ModelCardView.tsx](src/components/ModelCardView.tsx)):**
  - Standard Mitchell et al. Model Card covering open weights/quantization, intended use & clinical warnings, zero-PHI datasets, quantitative metrics, documented failure modes, and dedicated `@media print` 1-page print button.

---

## 🧠 Open Models & Knowledge Bases

| Component | Model / Dataset | Role |
| :--- | :--- | :--- |
| **Primary Bilingual & Disambiguation SLM** | [`Qwen/Qwen2.5-3B-Instruct`](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct) | 4-bit NF4 (`BitsAndBytesConfig` on CUDA) / BFloat16 CPU fallback; abbreviation disambiguation & constrained bilingual rewriting |
| **Biomedical NER Encoder** | [`d4data/biomedical-ner-all`](https://huggingface.co/d4data/biomedical-ner-all) & [`emilyalsentzer/Bio_ClinicalBERT`](https://huggingface.co/emilyalsentzer/Bio_ClinicalBERT) | Entity recognition & clinical discharge representation |
| **NLI Factual Verification** | [`MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli`](https://huggingface.co/MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli) | Sentence-level entailment verification against source notes |
| **Abbreviation & DDI Knowledge** | **MeDAL (14.3M)**, **NIH NLM RxNav**, **Stanford SNAP TWOSIDES** | Polysemous abbreviation lexicon, RxNorm ingredient mapping, & deterministic DDI shield |

---

## 📡 API Endpoints

Both the **Python FastAPI SLM server** ([backend/app.py](backend/app.py)) and the **Vercel Serverless / Node.js API** ([api/](api/), [server.js](server.js)) expose:

- `GET /api/health` — Active model identifiers, hardware accelerator (`cuda`/`mps`/`cpu`), quantization mode, and safety threshold.
- `POST /api/analyze` — End-to-end 4-stage pipeline returning DDI alerts, Stage 1 abbreviations, Stage 2 bilingual care plans, Stage 3 evaluation metrics, Stage 4 calibrated routing, and `pipeline_trace`.
- `POST /api/disambiguate` — Stage 1 MeDAL context-aware clinical abbreviation disambiguation.
- `POST /api/bilingual-rewrite` — Stage 2 structured clinical fact extraction & Hindi/Bengali plain-language rewriting.
- `POST /api/evaluate-metrics` — Stage 3 readability reduction, NLI factual consistency, and instruction omission evaluation.
- `POST /api/calibrate-confidence` — Stage 4 weighted confidence calibration & hard-cap escalation routing.
- `GET /api/benchmarks` — Section A MeDAL benchmark table & Section B 100-item aggregate calibration summary.
- `GET /api/test-set` — Section C 100-item synthetic evaluation dataset (`?category=` and `?q=` filters supported).
- `GET /api/samples` & `POST /api/chat` — Curated synthetic demo cases & patient Q&A companion.

---

## 🚀 Quick Start & Local Development

### 1. Frontend + Node.js / Serverless Engine
```bash
# Start local Node.js web server & clinical API (http://localhost:3000)
node server.js

# Run the full 64-assertion clinical & pipeline verification suite
npm test
```

### 2. Python FastAPI SLM Backend (PyTorch + Hugging Face)
```bash
pip install -r backend/requirements.txt

# Launch FastAPI server (http://localhost:8000, Swagger docs at /docs)
uvicorn backend.app:app --host 0.0.0.0 --port 8000 --reload

# Run all Python Stage 1–4 unit test suites
python -m backend.test_abbreviation_resolver
python -m backend.test_bilingual_rewriter
python -m backend.test_metrics_evaluator
python -m backend.test_confidence_calibrator
```

To point the Vercel frontend (`https://clinical-discharge-guardian.vercel.app/`) to a local/tunnel FastAPI GPU instance, set `VITE_SLM_API_URL` / `NEXT_PUBLIC_SLM_API_URL`, pass `?slm_url=https://your-tunnel-url`, or enter the URL directly in the header **Offline / Demo Mode** connection bar.

---

## 📂 Repository Structure

```text
clinical-discharge-guardian/
├── README.md                          # Project overview, pipeline docs, API reference & quickstart
├── package.json                       # Node scripts (build, start, test)
├── vercel.json                        # Vercel static + Node.js serverless deployment config
├── .vercelignore                      # Excludes local Python backend & weights scripts from Vercel bundle
├── server.js                          # Local Node.js HTTP server & clinical API router
├── index.html / styles.css / app.js   # Primary web app source (synced to public/)
├── public/                            # Vercel static build output (index.html, styles.css, app.js, passport.html)
├── src/
│   ├── lib/slmApi.ts                  # Typed FastAPI SLM client + offline fallback & preset handler
│   └── components/
│       ├── EvaluationBenchmarks.tsx   # Sections A, B, C & 100-Item Interactive Explorer component
│       └── ModelCardView.tsx          # Printable 1-page Mitchell et al. Model Card component
├── api/                               # Vercel Node.js serverless API functions
│   ├── analyze.js                     # Unified Stage 0–4 pipeline + pipeline_trace telemetry
│   ├── benchmarks.js                  # GET /api/benchmarks
│   ├── test-set.js                    # GET /api/test-set
│   ├── disambiguate.js                # POST /api/disambiguate
│   ├── bilingual-rewrite.js           # POST /api/bilingual-rewrite
│   ├── evaluate-metrics.js            # POST /api/evaluate-metrics
│   ├── calibrate-confidence.js        # POST /api/calibrate-confidence
│   ├── chat.js / health.js / samples.js
├── backend/                           # Local PyTorch + Hugging Face FastAPI SLM Server
│   ├── app.py / config.py / pipeline.py
│   ├── abbreviation_resolver.py       # Stage 1 MeDAL disambiguation
│   ├── bilingual_rewriter.py          # Stage 2 fact extraction + Hindi/Bengali SLM rewrite
│   ├── metrics_evaluator.py           # Stage 3 FK readability + DeBERTa NLI + omission rate
│   ├── confidence_calibrator.py       # Stage 4 weighted calibration + 0.65 hard-cap escalation
│   ├── test_set_100.json              # 100-item evaluation dataset (50 MeDAL + 40 Discharge + 10 Failures)
│   ├── test_*.py                      # Python unit test suites for Stages 1–4
│   └── requirements.txt               # FastAPI, PyTorch, Transformers, Accelerate, BitsAndBytes, Textstat
├── lib/clinical-engine.js             # Modular clinical engine shared by Node & Vercel serverless APIs
├── data/
│   ├── test_set_100.json              # Mirror of 100-item evaluation dataset for serverless /api/test-set
│   ├── clinical_samples.json          # Curated synthetic discharge & interview preset cases
│   ├── ddi_knowledge_base.json        # Deterministic DDI & food-drug interaction rules
│   └── rxnorm_cache.json              # RxNorm RxCUI drug mappings
└── scripts/
    └── test_clinical_cases.js         # Automated verification suite (64 assertions)
```

---

## ⚖️ Clinical & Privacy Disclaimer

CareGuardian is an open-source research and accessibility prototype designed to evaluate biomedical Small Language Models for patient comprehension and clinician decision support. All included records are open-access or synthetically constructed following HIPAA Safe Harbor guidelines. **It is not a medical device, does not replace physician/pharmacist review, and must never receive real patient PHI.**
