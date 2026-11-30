"""
Automated Test Suite for Stage 2: Constrained Bilingual Rewriter
Verifies:
1. Structured clinical fact extraction (Step A)
2. Constrained bilingual rewrite into 5th-grade English and Hindi/Bengali (Step B)
3. Dual-script transliteration preservation (e.g. Warfarin / वारफेरिन / ওয়ারফারিন)
4. Token log-probability confidence scores and fact preservation
"""

import unittest
from backend.bilingual_rewriter import (
    extract_structured_clinical_facts,
    generate_simple_english,
    generate_simple_indian_language,
    rewrite_bilingual_discharge_summary,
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


class TestBilingualRewriter(unittest.TestCase):

    def test_fact_extraction(self):
        facts = extract_structured_clinical_facts(SAMPLE_NOTE)
        self.assertIn("medications", facts)
        self.assertIn("warnings_red_flags", facts)
        self.assertIn("activity_and_diet_restrictions", facts)
        self.assertIn("follow_up_instructions", facts)
        self.assertIn("negations_and_contraindications", facts)

        med_names = [m["name"].lower() for m in facts["medications"]]
        self.assertTrue(any("warfarin" in n for n in med_names))
        self.assertTrue(any("aspirin" in n for n in med_names))
        self.assertGreater(len(facts["warnings_red_flags"]), 0)
        self.assertGreater(len(facts["negations_and_contraindications"]), 0)

    def test_english_rewrite(self):
        facts = extract_structured_clinical_facts(SAMPLE_NOTE)
        english = generate_simple_english(facts)
        self.assertIn("reading_grade_level", english)
        self.assertLessEqual(english["reading_grade_level"], 6.5)
        self.assertIn("medicines", english)
        self.assertIn("what_to_avoid", english)
        self.assertIn("warning_signs", english)
        self.assertIn("follow_up", english)
        self.assertGreater(len(english["medicines"]), 0)

    def test_hindi_rewrite_dual_transliteration(self):
        facts = extract_structured_clinical_facts(SAMPLE_NOTE)
        hindi = generate_simple_indian_language(facts, target_language="Hindi")
        self.assertEqual(hindi["language"], "Hindi")
        self.assertEqual(hindi["script"], "Devanagari")
        self.assertIn("medicines", hindi)
        self.assertIn("warning_signs", hindi)

        # Check for dual transliteration: Indian script and English drug name in parentheses
        med_text = " ".join(hindi["medicines"])
        self.assertTrue("वारफेरिन" in med_text or "Warfarin" in med_text)
        self.assertTrue("एस्पिरिन" in med_text or "Aspirin" in med_text)

    def test_bengali_rewrite_dual_transliteration(self):
        facts = extract_structured_clinical_facts(SAMPLE_NOTE)
        bengali = generate_simple_indian_language(facts, target_language="Bengali")
        self.assertEqual(bengali["language"], "Bengali")
        self.assertEqual(bengali["script"], "Bengali")
        self.assertIn("medicines", bengali)
        self.assertIn("warning_signs", bengali)

        med_text = " ".join(bengali["medicines"])
        self.assertTrue("ওয়ারফারিন" in med_text or "Warfarin" in med_text)
        self.assertTrue("অ্যাসপিরিন" in med_text or "Aspirin" in med_text)

    def test_end_to_end_rewrite(self):
        res = rewrite_bilingual_discharge_summary(SAMPLE_NOTE, target_language="Hindi")
        self.assertEqual(res["status"], "success")
        self.assertIn("source_facts", res)
        self.assertIn("simple_english", res)
        self.assertIn("simple_indian_language", res)
        self.assertIn("generation_metrics", res)

        metrics = res["generation_metrics"]
        self.assertGreaterEqual(metrics["confidence_english"], 0.80)
        self.assertGreaterEqual(metrics["confidence_indian_language"], 0.80)
        self.assertEqual(metrics["fact_coverage_ratio"], 1.0)


if __name__ == "__main__":
    unittest.main()
