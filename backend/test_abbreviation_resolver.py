"""
Automated Verification Suite for Stage 1: Clinical Abbreviation Resolver
Tests MeDAL contextual disambiguation, character span offsets, and polysemy detection.
"""

from backend.abbreviation_resolver import resolve_clinical_abbreviations

def run_tests():
    print("=" * 65)
    print(" 🏥 MeDAL Abbreviation Resolver Verification Suite")
    print("=" * 65)

    # Test Case 1: Cardiology with Mitral Stenosis and Once Daily dosing
    text1 = """DISCHARGE SUMMARY
ADMIT: Acute STEMI s/p emergency PCI with DES to proximal LAD.
Pt has history of severe MS with mitral valve regurgitation.
MEDICATIONS:
1. Aspirin 81 mg PO OD in the morning.
2. Clopidogrel 75 mg PO QD x 12 months.
3. Warfarin 5 mg PO QHS.
PLAN: Check INR and BMP in 48 hours. Report any severe SOB."""

    res1 = resolve_clinical_abbreviations(text1)
    print(f"[PASS] Extracted {len(res1)} abbreviations from Case 1.")

    # 1. STEMI
    stemi = next((r for r in res1 if r["abbr"] == "STEMI"), None)
    assert stemi is not None, "STEMI not detected"
    assert stemi["expanded_term"] == "ST-Elevation Myocardial Infarction"
    assert stemi["is_ambiguous"] is False
    assert stemi["start"] < stemi["end"]
    print(f"[PASS] STEMI -> '{stemi['expanded_term']}' (Start: {stemi['start']}, End: {stemi['end']})")

    # 2. MS in Cardiac Context
    ms_cardiac = next((r for r in res1 if r["abbr"] == "MS"), None)
    assert ms_cardiac is not None, "MS not detected"
    assert ms_cardiac["expanded_term"] == "Mitral Stenosis", f"Expected Mitral Stenosis, got {ms_cardiac['expanded_term']}"
    assert ms_cardiac["is_ambiguous"] is True
    print(f"[PASS] Cardiac MS -> '{ms_cardiac['expanded_term']}' (Conf: {ms_cardiac['disambiguation_confidence']}, Ambiguous: {ms_cardiac['is_ambiguous']})")

    # 3. OD in Oral Dosing Context
    od_oral = next((r for r in res1 if r["abbr"] == "OD"), None)
    assert od_oral is not None, "OD not detected"
    assert "Once Daily" in od_oral["expanded_term"], f"Expected Once Daily, got {od_oral['expanded_term']}"
    assert od_oral["is_ambiguous"] is True
    print(f"[PASS] Oral OD -> '{od_oral['expanded_term']}' (Plain: '{od_oral['plain_meaning']}')")

    # 4. Latin Dosing (PO, QD, QHS)
    po = next((r for r in res1 if r["abbr"] == "PO"), None)
    assert po is not None and "Per Os" in po["expanded_term"]
    print(f"[PASS] PO -> '{po['expanded_term']}'")

    # Test Case 2: Polysemous Disambiguation Divergence
    # MS in Neurology context vs MS in Analgesic context
    neuro_text = "Patient presenting with relapsing-remitting MS. MRI brain demonstrates acute demyelinating lesions."
    neuro_res = resolve_clinical_abbreviations(neuro_text)
    ms_neuro = next(r for r in neuro_res if r["abbr"] == "MS")
    assert ms_neuro["expanded_term"] == "Multiple Sclerosis", f"Expected Multiple Sclerosis, got {ms_neuro['expanded_term']}"
    print(f"[PASS] Neuro MS -> '{ms_neuro['expanded_term']}' in context '{ms_neuro['context_sentence']}'")

    analgesic_text = "Post-operative thoracotomy pain. Administer MS 4 mg IV push Q4H PRN severe pain."
    analgesic_res = resolve_clinical_abbreviations(analgesic_text)
    ms_analgesic = next(r for r in analgesic_res if r["abbr"] == "MS")
    assert ms_analgesic["expanded_term"] == "Morphine Sulfate", f"Expected Morphine Sulfate, got {ms_analgesic['expanded_term']}"
    print(f"[PASS] Analgesic MS -> '{ms_analgesic['expanded_term']}' in context '{ms_analgesic['context_sentence']}'")

    # Ophthalmology OD vs Once Daily OD
    eye_text = "Ophthalmology clinic note: Instill timolol 0.5% 1 drop in OD for ocular hypertension."
    eye_res = resolve_clinical_abbreviations(eye_text)
    od_eye = next(r for r in eye_res if r["abbr"] == "OD")
    assert "Right Eye" in od_eye["expanded_term"], f"Expected Right Eye, got {od_eye['expanded_term']}"
    print(f"[PASS] Eye OD -> '{od_eye['expanded_term']}'")

    print("=" * 65)
    print(" Summary: All Stage 1 MeDAL Abbreviation Tests Passed (100%)")
    print("=" * 65)

if __name__ == "__main__":
    run_tests()
