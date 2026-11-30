"""
Automated Test Suite for Stage 3: Live Clinical Evaluation Metrics Evaluator
Tests:
1. Readability: Flesch-Kincaid Grade Level & Grade Reduction
2. Factual Consistency: Sentence-level NLI entailment and anti-hallucination shield
3. Instruction Omission Rate: Verification against Step A atomic fact checklist
"""

import unittest
from backend.bilingual_rewriter import rewrite_bilingual_discharge_summary, extract_structured_clinical_facts
from backend.metrics_evaluator import (
    evaluate_readability_metrics,
    evaluate_factual_consistency,
    evaluate_instruction_omission,
    evaluate_clinical_metrics,
)

SAMPLE_NOTE = """
[SYNTHETIC / DE-IDENTIFIED SAMPLE]
PATIENT ID: SYN-CASE-001 | AGE: 68 | GENDER: Male
ADMISSION DIAGNOSIS: Acute Anterior STEMI, s/p PCI with DES to proximal LAD.
HISTORY: HTN, T2DM, mild CKD (eGFR 48 mL/min, Cr 1.6).

DISCHARGE MEDICATIONS:
1. Aspirin 81 mg PO QD indefinitely.
2. Clopidogrel 75 mg PO QD x 12 months.
3. Warfarin 5 mg PO QD. Target INR 2.0-3.0 for LV thrombus.
4. Metoprolol Succinate 50 mg PO QD.
5. Atorvastatin 80 mg PO QHS.

INSTRUCTIONS & PRECAUTIONS:
- Strict low-sodium, heart-healthy diet. Fluid restriction 1.5L/day.
- No heavy lifting (>10 lbs) for 2 weeks.
- Do NOT take NSAID pain pills (Ibuprofen, Naproxen, Aleve) due to kidney and bleeding risk.
- Do NOT suddenly discontinue blood thinners without cardiology approval.
- Follow up in Cardiology Clinic in 10-14 days. Repeat Cr and eGFR in 1 week.

WARNING SIGNS / RED FLAGS:
- Return to ED immediately for severe chest pain, shortness of breath, sudden sweating, or fainting.
- Report any unusual bleeding, black tarry stools, or large bruises.
"""


class TestMetricsEvaluator(unittest.TestCase):

    def setUp(self):
        self.rewrite_res = rewrite_bilingual_discharge_summary(SAMPLE_NOTE, target_language="Hindi")
        self.source_facts = self.rewrite_res["source_facts"]
        self.simple_en = self.rewrite_res["simple_english"]
        self.simple_ind = self.rewrite_res["simple_indian_language"]

    def test_readability_metrics(self):
        full_rewritten_en = " ".join([
            self.simple_en["summary"],
            " ".join(self.simple_en["medicines"]),
            " ".join(self.simple_en["what_to_avoid"]),
            " ".join(self.simple_en["warning_signs"]),
            " ".join(self.simple_en["follow_up"])
        ])
        readability = evaluate_readability_metrics(SAMPLE_NOTE, full_rewritten_en)
        self.assertGreater(readability["source_fk_grade"], 10.0)
        self.assertLessEqual(readability["rewritten_fk_grade"], 6.5)
        self.assertGreater(readability["grade_reduction"], 5.0)

    def test_factual_consistency_grounded(self):
        fc = evaluate_factual_consistency(SAMPLE_NOTE, self.simple_en)
        self.assertGreaterEqual(fc["score"], 0.90)
        self.assertGreaterEqual(fc["percentage"], 90.0)
        self.assertEqual(fc["status"], "PASSED")
        self.assertEqual(fc["flagged_count"], 0)

    def test_factual_consistency_hallucination_flagged(self):
        # Inject an ungrounded medication not present in the source note
        bad_en = {
            "summary": "Take your medicines every day.",
            "medicines": [
                "**Aspirin (81mg)**: Take once daily.",
                "**Metformin (1000mg)**: Take twice daily for diabetes control."  # Metformin not in discharge meds
            ],
            "what_to_avoid": [],
            "warning_signs": [],
            "follow_up": []
        }
        fc = evaluate_factual_consistency(SAMPLE_NOTE, bad_en)
        self.assertGreater(fc["flagged_count"], 0)
        self.assertTrue(any("metformin" in item["reason"].lower() or "not present" in item["reason"].lower() for item in fc["flagged_sentences"]))
        self.assertLess(fc["flagged_sentences"][0]["entailment_probability"], 0.70)

    def test_instruction_omission_complete(self):
        om = evaluate_instruction_omission(self.source_facts, self.simple_en, self.simple_ind)
        self.assertEqual(om["omission_rate"], 0.0)
        self.assertEqual(om["dropped_count"], 0)
        self.assertEqual(len(om["omitted_items"]), 0)
        self.assertEqual(om["fact_coverage_ratio"], 1.0)

    def test_instruction_omission_dropped_fact(self):
        # Create fact checklist with an extra medication that wasn't included
        facts_with_extra = dict(self.source_facts)
        facts_with_extra["medications"] = list(self.source_facts["medications"]) + [{
            "name": "Digoxin",
            "dose": "0.125mg",
            "frequency": "Daily",
            "route": "Oral",
            "purpose_if_stated": "Heart rate control"
        }]
        om = evaluate_instruction_omission(facts_with_extra, self.simple_en, self.simple_ind)
        self.assertGreater(om["omission_rate"], 0.0)
        self.assertGreater(om["dropped_count"], 0)
        self.assertTrue(any("Digoxin" in item["item"] for item in om["omitted_items"]))

    def test_unified_clinical_metrics(self):
        metrics = evaluate_clinical_metrics(
            source_text=SAMPLE_NOTE,
            simple_english=self.simple_en,
            simple_indian_language=self.simple_ind,
            source_facts=self.source_facts,
        )
        self.assertEqual(metrics["status"], "success")
        self.assertIn("readability", metrics)
        self.assertIn("factual_consistency", metrics)
        self.assertIn("instruction_omission", metrics)
        self.assertIn("overall_evaluation", metrics)
        self.assertTrue(metrics["overall_evaluation"]["all_passed"])


if __name__ == "__main__":
    unittest.main()
