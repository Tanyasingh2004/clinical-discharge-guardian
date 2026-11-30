"""
CareGuardian Backend Configuration
Defines open biomedical Small Language Models (SLMs), quantization strategies,
inference devices, confidence thresholds, and CORS policies.
"""

import os
from typing import List, Optional

# -------------------------------------------------------------------------
# Open Small Language Models (Hugging Face IDs)
# -------------------------------------------------------------------------
# Primary SLM for abbreviation disambiguation & constrained bilingual rewriting
SLM_MODEL_ID: str = os.getenv("SLM_MODEL_ID", "Qwen/Qwen2.5-3B-Instruct")

# Clinical Named Entity Recognition & verification encoder
NER_MODEL_ID: str = os.getenv("NER_MODEL_ID", "d4data/biomedical-ner-all")

# Secondary Clinical Encoder alternative (MIMIC-III clinical note representation)
CLINICAL_BERT_MODEL_ID: str = os.getenv("CLINICAL_BERT_MODEL_ID", "emilyalsentzer/Bio_ClinicalBERT")

# Natural Language Inference (NLI) model for factual consistency & hallucination check
NLI_MODEL_ID: str = os.getenv("NLI_MODEL_ID", "MoritzLaurer/DeBERTa-v3-base-mnli-fever-anli")

# -------------------------------------------------------------------------
# Safety Routing & Decision Thresholds
# -------------------------------------------------------------------------
# Actions scoring below this threshold require human-in-the-loop clinical review
CONFIDENCE_THRESHOLD: float = float(os.getenv("CONFIDENCE_THRESHOLD", "0.80"))

# Target plain-language readability grade level (Flesch-Kincaid)
TARGET_GRADE_LEVEL: float = float(os.getenv("TARGET_GRADE_LEVEL", "5.0"))

# -------------------------------------------------------------------------
# CORS & Network Configuration
# -------------------------------------------------------------------------
ALLOWED_ORIGINS: List[str] = [
    "http://localhost:3000",
    "http://localhost:5000",
    "http://localhost:8000",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5000",
    "http://127.0.0.1:8000",
    "https://clinical-discharge-guardian.vercel.app",
]

ALLOWED_ORIGIN_REGEX: str = r"https:\/\/.*\.vercel\.app"

# -------------------------------------------------------------------------
# Hardware & Quantization Optimization
# -------------------------------------------------------------------------
def get_device() -> str:
    """
    Detect available hardware accelerator:
    Prioritizes CUDA -> Apple MPS -> CPU.
    """
    try:
        import torch
        if torch.cuda.is_available():
            return "cuda"
        if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
            return "mps"
    except ImportError:
        pass
    return "cpu"


def get_quantization_config():
    """
    Returns 4-bit BitsAndBytesConfig when CUDA is available,
    allowing Qwen-2.5-3B to run within ~2.8 GB VRAM.
    Returns None on CPU or Apple MPS where standard float32/bfloat16 is used.
    """
    device = get_device()
    if device != "cuda":
        return None

    try:
        import torch
        from transformers import BitsAndBytesConfig
        return BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_use_double_quant=True,
            bnb_4bit_compute_dtype=torch.float16,
        )
    except Exception as e:
        print(f"[Config] BitsAndBytesConfig unavailable: {e}. Falling back to default precision.")
        return None


def get_quantization_mode() -> str:
    """Human-readable description of current quantization mode."""
    device = get_device()
    if device == "cuda":
        cfg = get_quantization_config()
        if cfg is not None:
            return "4-bit NF4 (BitsAndBytes GPU Quantization)"
        return "16-bit Float16 (CUDA Native)"
    if device == "mps":
        return "16-bit Float16 / BFloat16 (Apple Silicon MPS)"
    return "Full Precision / BFloat16 Fallback (CPU)"
