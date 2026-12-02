"""
CareGuardian Stage 4: Confidence Calibrator & Human Review Escalation Engine
Computes a mathematically grounded, calibrated overall confidence score (0.0 to 1.0)
and determines whether an output requires human clinician escalation.

Weights:
- slm_token_confidence (30%): Calibrated sequence probability from SLM token log-probs
- abbreviation_confidence (25%): Disambiguation certainty across all clinical abbreviations
- factual_consistency (25%): NLI entailment score (hard penalty for ungrounded drugs/doses)
- completeness_score (20%): 1.0 - omission_rate

Hard Cap Rule:
If ANY medication dose, frequency, or red-flag warning is omitted, cap overall_confidence
at 0.65 so that it automatically triggers clinician review.
"""

from typing import Dict, List, Any, Optional, Tuple
from backend.config import CONFIDENCE_THRESHOLD

W_TOKEN = 0.30
W_ABBREVIATION = 0.25
W_FACTUAL = 0.25
W_COMPLETENESS = 0.20

HARD_CAP_OMISSION_CEILING = 0.65


def compute_abbreviation_certainty(
    abbreviations: List[Dict[str, Any]]
) -> Tuple[float, Optional[Dict[str, Any]]]:
    """
    Computes abbreviation disambiguation certainty across all detected clinical abbreviations.
    Combines mean and minimum confidence (penalizing if even a single polysemous abbreviation is uncertain).
    """
    if not abbreviations:
        return 1.0, None

    confidences = []
    lowest_item = None
    min_conf = 1.0

    for a in abbreviations:
        conf = float(a.get("disambiguation_confidence", 0.85))
        confidences.append(conf)
        if conf < min_conf:
            min_conf = conf
            lowest_item = a

    mean_conf = sum(confidences) / len(confidences)
    # Blend: 60% mean + 40% minimum certainty
    blended = 0.60 * mean_conf + 0.40 * min_conf
    return round(max(0.0, min(1.0, blended)), 3), lowest_item


def calibrate_confidence_and_routing(
    slm_token_confidence: float,
    abbreviations: List[Dict[str, Any]],
    factual_consistency_metrics: Dict[str, Any],
    instruction_omission_metrics: Dict[str, Any],
    confidence_threshold: float = CONFIDENCE_THRESHOLD,
) -> Dict[str, Any]:
    """
    Computes calibrated overall confidence and clinician escalation decision:
    1. Weighted component score calculation
    2. Hard cap enforcement for dropped critical instructions
    3. Escalation reasoning generation
    """
    escalation_reasons: List[str] = []
    threshold = float(confidence_threshold)

    # 1. Component 1: SLM Token Confidence (30%)
    token_score = max(0.0, min(1.0, float(slm_token_confidence)))
    if token_score < 0.80:
        escalation_reasons.append(
            f"SLM token generation certainty is low ({round(token_score * 100, 1)}%), indicating elevated sequence entropy."
        )

    # 2. Component 2: Abbreviation Disambiguation Certainty (25%)
    abbr_score, lowest_abbr = compute_abbreviation_certainty(abbreviations)
    if lowest_abbr and lowest_abbr.get("disambiguation_confidence", 1.0) < 0.75:
        abbr_term = lowest_abbr.get("abbr", "Unknown")
        abbr_conf = lowest_abbr.get("disambiguation_confidence", 0.0)
        escalation_reasons.append(
            f"Ambiguous clinical abbreviation '{abbr_term}' had low context certainty ({round(abbr_conf, 2)})."
        )

    # 3. Component 3: Factual Consistency Score (25%)
    raw_factual_score = float(factual_consistency_metrics.get("score", 1.0))
    flagged_sentences = factual_consistency_metrics.get("flagged_sentences", [])
    flagged_count = len(flagged_sentences)

    # Apply penalty if any sentence has ungrounded drugs or dosages
    if flagged_count > 0:
        factual_score = max(0.20, raw_factual_score - (flagged_count * 0.15))
        escalation_reasons.append(
            f"{flagged_count} sentence(s) failed NLI factual grounding verification (potential hallucination/addition)."
        )
    else:
        factual_score = raw_factual_score
    factual_score = max(0.0, min(1.0, factual_score))

    # 4. Component 4: Fact Completeness Score (20%)
    omission_rate = float(instruction_omission_metrics.get("omission_rate", 0.0))
    coverage_ratio = float(instruction_omission_metrics.get("fact_coverage_ratio", 1.0 - (omission_rate / 100.0)))
    completeness_score = max(0.0, min(1.0, coverage_ratio))
    omitted_items = instruction_omission_metrics.get("omitted_items", [])

    # Calculate weighted raw score
    raw_confidence = (
        W_TOKEN * token_score +
        W_ABBREVIATION * abbr_score +
        W_FACTUAL * factual_score +
        W_COMPLETENESS * completeness_score
    )

    # Hard Cap Evaluation:
    # If ANY medication dose, frequency, or red-flag warning is omitted, cap at 0.65
    hard_cap_applied = False
    if len(omitted_items) > 0 or omission_rate > 0.0:
        hard_cap_applied = True
        omitted_summary = ", ".join([f"'{item.get('item', 'Item')}'" for item in omitted_items[:2]])
        escalation_reasons.append(
            f"Critical clinical instruction(s) omitted ({omitted_summary}). Confidence hard-capped at {HARD_CAP_OMISSION_CEILING}."
        )

    # Determine final overall confidence
    if hard_cap_applied:
        overall_confidence = round(min(raw_confidence, HARD_CAP_OMISSION_CEILING), 3)
    else:
        overall_confidence = round(max(0.0, min(1.0, raw_confidence)), 3)

    # Check whether human review is required
    requires_human_review = (
        overall_confidence < threshold or
        hard_cap_applied or
        flagged_count > 0
    )

    if requires_human_review and not escalation_reasons:
        escalation_reasons.append(
            f"Overall calibrated confidence ({round(overall_confidence * 100, 1)}%) is below the {round(threshold * 100, 1)}% safety threshold."
        )

    status = "ESCALATED_HUMAN_REVIEW" if requires_human_review else "VERIFIED_HIGH_CONFIDENCE"

    return {
        "status": status,
        "overall_confidence": overall_confidence,
        "overall_percentage": round(overall_confidence * 100, 1),
        "confidence_threshold": threshold,
        "threshold_percentage": round(threshold * 100, 1),
        "requires_human_review": requires_human_review,
        "hard_cap_applied": hard_cap_applied,
        "escalation_reasons": escalation_reasons,
        "component_scores": {
            "token_certainty": round(token_score, 3),
            "abbreviation_certainty": round(abbr_score, 3),
            "factual_consistency": round(factual_score, 3),
            "fact_completeness": round(completeness_score, 3),
        },
        "component_percentages": {
            "token_certainty": round(token_score * 100, 1),
            "abbreviation_certainty": round(abbr_score * 100, 1),
            "factual_consistency": round(factual_score * 100, 1),
            "fact_completeness": round(completeness_score * 100, 1),
        },
        "calibration_weights": {
            "token_certainty": W_TOKEN,
            "abbreviation_certainty": W_ABBREVIATION,
            "factual_consistency": W_FACTUAL,
            "fact_completeness": W_COMPLETENESS,
        },
    }
