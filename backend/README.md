# 🏥 CareGuardian Python SLM Backend

High-performance clinical decision support server powered by **FastAPI**, **PyTorch**, and **Hugging Face Transformers**. Operates exclusively with open weights and deterministic pharmacological knowledge graphs—**zero external closed-source LLM APIs, zero cloud PHI transmission**.

---

## 🧠 Open Models & Knowledge Bases

| Role | Model / Dataset | Hugging Face / Authority | Precision Mode |
| :--- | :--- | :--- | :--- |
| **Primary SLM** | `Qwen/Qwen2.5-3B-Instruct` | Hugging Face Hub | **4-bit NF4** (`BitsAndBytesConfig` on CUDA) / Float32 (CPU) |
| **Clinical NER Encoder** | `d4data/biomedical-ner-all` | Hugging Face Hub | Token Classification (107+ entities) |
| **Context Representation** | `emilyalsentzer/Bio_ClinicalBERT` | PhysioNet / MIMIC-III | Clinical BERT Embeddings |
| **NLI Factual Consistency** | `MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli` | Hugging Face Hub | Natural Language Inference Entailment |
| **Abbreviation Corpus** | MeDAL Dataset | 14.3M Record Corpus | Disambiguation Lexicon |
| **Polypharmacy DDI Shield**| TWOSIDES & FDA MedWatch | Stanford SNAP | Deterministic Interaction Graph (63k pairs) |

---

## 🚀 Quickstart

### 1. Install Dependencies
```bash
pip install -r backend/requirements.txt
```

### 2. Start the Server
```bash
# Development server with hot reload
uvicorn backend.app:app --host 0.0.0.0 --port 8000 --reload
```

Interactive API documentation will be available at:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

---

## 📡 API Endpoints

### 1. `GET /api/health`
Returns system status, active Hugging Face model identifiers, hardware accelerator (`cuda` / `mps` / `cpu`), quantization mode, and safety routing threshold.

**Sample Response:**
```json
{
  "status": "online",
  "service": "CareGuardian Open Biomedical SLM Backend",
  "version": "2.4.0",
  "device": "cpu",
  "quantization_mode": "Full Precision / BFloat16 Fallback (CPU)",
  "models": {
    "slm_bilingual_rewriter": "Qwen/Qwen2.5-3B-Instruct",
    "clinical_ner_encoder": "d4data/biomedical-ner-all",
    "nli_factual_consistency": "MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli"
  },
  "confidence_threshold": 0.80,
  "synthetic_notice": "Uses only open, de-identified, and synthetic data (MeDAL / Safe Harbor)."
}
```

### 2. `POST /api/analyze`
Executes the full 6-stage clinical pipeline on an unstructured discharge note.

**Sample Request:**
```json
{
  "discharge_text": "[SYNTHETIC / DE-IDENTIFIED SAMPLE]\nDISCHARGE SUMMARY\nPATIENT ID: SYN-CASE-001 | AGE: 68\nADMIT DIAGNOSIS: Acute STEMI s/p emergency PCI with drug-eluting stent (DES).\nDISCHARGE MEDICATIONS:\n1. Aspirin 81 mg PO QD indefinitely.\n2. Clopidogrel (Plavix) 75 mg PO QD.\n3. Warfarin (Coumadin) 5 mg PO QD.\n4. Omeprazole (Prilosec) 20 mg PO QD.\n5. Atorvastatin (Lipitor) 80 mg PO QHS.",
  "target_language": "Hindi",
  "confidence_threshold": 0.80
}
```

**Output Structure:**
- `clinical_entities`: Extracted medications, dosages, routes, frequencies, conditions, allergies.
- `abbreviations_disambiguated`: Disambiguated medical acronyms via MeDAL (e.g. STEMI, DES, PCI, PO, QD).
- `ddi_safety_evaluation`: Deterministic alerts from TWOSIDES (Triple antithrombotic hazard, Omeprazole CYP2C19 inhibition).
- `plain_language_care_plan`: Grade-5 English rules and culturally adapted, phonetically preserved Hindi or Bengali instructions.
- `factual_consistency_nli`: DeBERTa-v3 entailment probability and faithfulness scoring.
- `safety_routing`: Overall confidence score and Human-in-the-Loop review triage (`overall_confidence < 0.80` or Critical DDI &rarr; routes to clinical pharmacist).

---

## 🔒 Privacy & HIPAA Safe Harbor
All datasets and case studies used with this backend are synthetic, de-identified, or sourced from open biomedical corpora. Never submit Protected Health Information (PHI) to non-HIPAA-certified environments.
