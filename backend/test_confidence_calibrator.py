"""
Automated Test Suite for Stage 4: Confidence Calibrator & Human Review Escalation Engine
Tests:
1. High-confidence verified output passing without escalation
2. Omission hard cap ceiling (0.65) when critical instruction is omitted
3. Abbreviation context uncertainty escalation (e.g. ambiguous MS at 0.61)
4. Hallucination penalty and NLI grounding failure escalation
5. Adjustable confidence threshold decision boundary
"""

import unittest
from backend.confidence_calibrator import (
    compute_abbreviation_certainty,
    calibrate_confidence_and_routing,
    HARD_CAP_OMISSION_CEILING,
)


class TestConfidenceCalibrator(unittest.TestCase):

    def test_high_confidence_pass(self):
        abbrs = [
            {"abbr": "STEMI", "disambiguation_confidence": 0.98},
            {"abbr": "PO", "disambiguation_confidence": 0.99},
            {"abbr": "QD", "disambiguation_confidence": 0.95},
        ]
        fc = {"score": 0.985, "flagged_count": 0, "flagged_sentences": []}
        om = {"omission_rate": 0.0, "fact_coverage_ratio": 1.0, "dropped_count": 0, "omitted_items": []}

        res = calibrate_confidence_and_routing(
            slm_token_confidence=0.94,
            abbreviations=abbrs,
            factual_consistency_metrics=fc,
            instruction_omission_metrics=om,
            confidence_threshold=0.80,
        )

        self.assertGreaterEqual(res["overall_confidence"], 0.90)
        self.assertFalse(res["requires_human_review"])
        self.assertFalse(res["hard_cap_applied"])
        self.assertEqual(res["status"], "VERIFIED_HIGH_CONFIDENCE")
        self.assertEqual(len(res["escalation_reasons"]), 0)

    def test_omission_hard_cap(self):
        abbrs = [{"abbr": "PO", "disambiguation_confidence": 0.99}]
        fc = {"score": 0.98, "flagged_count": 0, "flagged_sentences": []}
        om = {
            "omission_rate": 7.1,
            "fact_coverage_ratio": 0.929,
            "dropped_count": 1,
            "omitted_items": [
                {"category": "Medication", "item": "Warfarin (5mg)", "reason": "Medication missing from instructions"}
            ]
        }

        res = calibrate_confidence_and_routing(
            slm_token_confidence=0.95,
            abbreviations=abbrs,
            factual_consistency_metrics=fc,
            instruction_omission_metrics=om,
            confidence_threshold=0.80,
        )

        self.assertTrue(res["hard_cap_applied"])
        self.assertLessEqual(res["overall_confidence"], HARD_CAP_OMISSION_CEILING)
        self.assertTrue(res["requires_human_review"])
        self.assertEqual(res["status"], "ESCALATED_HUMAN_REVIEW")
        self.assertTrue(any("omitted" in r.lower() for r in res["escalation_reasons"]))

    def test_abbreviation_uncertainty_escalation(self):
        # Polysemous MS with low confidence 0.61
        abbrs = [
            {"abbr": "STEMI", "disambiguation_confidence": 0.95},
            {"abbr": "MS", "disambiguation_confidence": 0.61},
        ]
        fc = {"score": 0.95, "flagged_count": 0, "flagged_sentences": []}
        om = {"omission_rate": 0.0, "fact_coverage_ratio": 1.0, "dropped_count": 0, "omitted_items": []}

        res = calibrate_confidence_and_routing(
            slm_token_confidence=0.92,
            abbreviations=abbrs,
            factual_consistency_metrics=fc,
            instruction_omission_metrics=om,
            confidence_threshold=0.80,
        )

        self.assertTrue(any("MS" in r and "low context certainty" in r for r in res["escalation_reasons"]))

    def test_hallucination_penalty(self):
        abbrs = [{"abbr": "PO", "disambiguation_confidence": 0.99}]
        fc = {
            "score": 0.55,
            "flagged_count": 1,
            "flagged_sentences": [
                {"sentence": "Take Metformin 500mg.", "reason": "Unrecognized drug name not found in source"}
            ]
        }
        om = {"omission_rate": 0.0, "fact_coverage_ratio": 1.0, "dropped_count": 0, "omitted_items": []}

        res = calibrate_confidence_and_routing(
            slm_token_confidence=0.92,
            abbreviations=abbrs,
            factual_consistency_metrics=fc,
            instruction_omission_metrics=om,
            confidence_threshold=0.80,
        )

        self.assertTrue(res["requires_human_review"])
        self.assertEqual(res["status"], "ESCALATED_HUMAN_REVIEW")
        self.assertTrue(any("failed NLI factual grounding" in r for r in res["escalation_reasons"]))

    def test_adjustable_threshold_boundary(self):
        abbrs = [{"abbr": "PO", "disambiguation_confidence": 0.95}]
        fc = {"score": 0.92, "flagged_count": 0, "flagged_sentences": []}
        om = {"omission_rate": 0.0, "fact_coverage_ratio": 1.0, "dropped_count": 0, "omitted_items": []}

        # Calibration produces ~0.89
        res_at_80 = calibrate_confidence_and_routing(
            slm_token_confidence=0.88,
            abbreviations=abbrs,
            factual_consistency_metrics=fc,
            instruction_omission_metrics=om,
            confidence_threshold=0.80,
        )
        self.assertFalse(res_at_80["requires_human_review"])

        res_at_95 = calibrate_confidence_and_routing(
            slm_token_confidence=0.88,
            abbreviations=abbrs,
            factual_consistency_metrics=fc,
            instruction_omission_metrics=om,
            confidence_threshold=0.95,
        )
        self.assertTrue(res_at_95["requires_human_review"])
        self.assertEqual(res_at_95["status"], "ESCALATED_HUMAN_REVIEW")


if __name__ == "__main__":
    unittest.main()
