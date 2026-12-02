/**
 * Comprehensive Automated Clinical Test Suite for CareGuardian
 * Tests entity extraction, DDI rules, multi-drug triple therapy, and 5th-grade translation.
 */

const {
  extractClinicalEntities,
  evaluateInteractions,
  translateToPlainLanguage,
  resolveClinicalAbbreviations,
  extractStructuredClinicalFacts,
  rewriteBilingualCarePlan,
  evaluateClinicalMetrics,
  calibrateConfidenceAndRouting,
  clinicalSamples,
  ddiDatabase
} = require('../lib/clinical-engine.js');

console.log("==================================================================");
console.log(" 🏥 CareGuardian Comprehensive Clinical Engine Verification");
console.log("==================================================================");

let total = 0;
let passed = 0;

function assert(condition, message) {
  total++;
  if (condition) {
    console.log(`[PASS] ${message}`);
    passed++;
  } else {
    console.error(`[FAIL] ${message}`);
  }
}

// 1. Verify Database Load
assert(ddiDatabase.interactions.length >= 25, `DDI Knowledge Base loaded ${ddiDatabase.interactions.length} rules.`);
assert(clinicalSamples.samples.length >= 3, `Clinical Samples loaded ${clinicalSamples.samples.length} case studies.`);

// 2. Test Case 1: Post-STEMI with DES (Triple Bleed Risk & Omeprazole Interaction)
console.log("\n--- Testing Case 1: Post-STEMI with Stent ---");
const case1 = clinicalSamples.samples[0];
const ext1 = extractClinicalEntities(case1.doctor_raw_text);
assert(ext1.total_medications >= 5, `Case 1 extracted ${ext1.total_medications} medications.`);
assert(ext1.medications.some(m => m.name === 'Warfarin'), "Identified Warfarin in discharge orders.");
assert(ext1.medications.some(m => m.name === 'Aspirin'), "Identified Aspirin in discharge orders.");
assert(ext1.medications.some(m => m.name === 'Clopidogrel'), "Identified Clopidogrel in discharge orders.");
assert(ext1.medications.some(m => m.name === 'Omeprazole'), "Identified Omeprazole in discharge orders.");

const eval1 = evaluateInteractions(ext1.medications, ext1.conditions, ext1.allergies);
assert(eval1.critical_count >= 1, `Flagged critical hazard: Found ${eval1.critical_count} critical alerts.`);
assert(eval1.alerts.some(a => a.id === 'DDI-TRIPLE-01'), "Accurately triggered DDI-TRIPLE-01 (Triple Antithrombotic Bleed Hazard).");
assert(eval1.alerts.some(a => a.drugA === 'Clopidogrel' && a.drugB === 'Omeprazole'), "Accurately flagged Clopidogrel + Omeprazole CYP2C19 interaction.");

// 3. Test Plain Language Translation
console.log("\n--- Testing 5th-Grade Plain Language Translation ---");
const trans1 = translateToPlainLanguage(case1.doctor_raw_text, case1.patient);
assert(trans1.key_takeaways.length >= 3, `Generated ${trans1.key_takeaways.length} plain language golden rules.`);
assert(trans1.red_flag_actions["CALL 911 IMMEDIATELY IF"].length >= 3, "Generated emergency 911 red flag triggers.");

// 4. Test Case 2: Geriatric Polypharmacy & Sepsis with CKD
console.log("\n--- Testing Case 2: Geriatric CKD & Polypharmacy ---");
const case2 = clinicalSamples.samples[1];
const ext2 = extractClinicalEntities(case2.doctor_raw_text);
const eval2 = evaluateInteractions(ext2.medications, ext2.conditions, ext2.allergies);
assert(eval2.alerts.some(a => a.id === 'DDI-003'), "Accurately flagged Ciprofloxacin + Warfarin (INR spike).");
assert(eval2.alerts.some(a => a.id === 'DDI-005'), "Accurately flagged Lisinopril + Spironolactone (Hyperkalemia).");
assert(eval2.alerts.some(a => a.id === 'DDI-022'), "Accurately flagged Ibuprofen in Chronic Kidney Disease.");

// 5. Test Case 3: Pulmonology Asthma Exacerbation
console.log("\n--- Testing Case 3: Pulmonology Asthma Contraindication ---");
const case3 = clinicalSamples.samples[2];
const ext3 = extractClinicalEntities(case3.doctor_raw_text);
const eval3 = evaluateInteractions(ext3.medications, ext3.conditions, ext3.allergies);
assert(eval3.alerts.some(a => a.id === 'DDI-021'), "Accurately flagged Propranolol in Asthma (Status Asthmaticus Risk).");
assert(eval3.alerts.some(a => a.id === 'DDI-016'), "Accurately flagged Ciprofloxacin + Prednisone (Tendon Rupture Risk).");

// 6. Test Stage 1: MeDAL Clinical Abbreviation Disambiguation
console.log("\n--- Testing Stage 1: MeDAL Abbreviation Disambiguation ---");
const abbrList = resolveClinicalAbbreviations(case1.doctor_raw_text);
assert(abbrList.length >= 5, `Disambiguated ${abbrList.length} medical abbreviations in Case 1.`);
assert(abbrList.some(a => a.abbr === 'STEMI' && a.expanded_term.includes('Myocardial Infarction')), "Resolved STEMI to Myocardial Infarction.");
assert(abbrList.some(a => a.abbr === 'PO' && a.expanded_term.includes('By Mouth')), "Resolved PO to By Mouth.");

// 7. Test Stage 2: Constrained Bilingual Rewriter (Hindi & Bengali)
console.log("\n--- Testing Stage 2: Constrained Bilingual Rewriter ---");
const facts = extractStructuredClinicalFacts(case1.doctor_raw_text);
assert(facts.medications.length >= 5, `Extracted ${facts.medications.length} structured clinical medications.`);
assert(facts.warnings_red_flags.length >= 3, "Extracted emergency warning red flags.");
assert(facts.negations_and_contraindications.length >= 2, "Extracted strict negations & contraindications.");

const hindiPlan = rewriteBilingualCarePlan(case1.doctor_raw_text, "Hindi");
assert(hindiPlan.simple_indian_language.language === "Hindi", "Generated Hindi (Devanagari) care plan.");
assert(hindiPlan.simple_indian_language.medicines.some(m => m.includes("वारफेरिन") || m.includes("Warfarin")), "Preserved dual transliteration for Warfarin in Hindi.");
assert(hindiPlan.generation_metrics.overall_generation_confidence >= 0.80, `Maintained high generation confidence (${hindiPlan.generation_metrics.overall_generation_confidence}).`);

const bengaliPlan = rewriteBilingualCarePlan(case1.doctor_raw_text, "Bengali");
assert(bengaliPlan.simple_indian_language.language === "Bengali", "Generated Bengali script care plan.");
assert(bengaliPlan.simple_indian_language.medicines.some(m => m.includes("ওয়ারফারিন") || m.includes("Warfarin")), "Preserved dual transliteration for Warfarin in Bengali.");

// 8. Test Stage 3: Live Clinical Evaluation Metrics (Readability, NLI Consistency, Omission Rate)
console.log("\n--- Testing Stage 3: Live Clinical Evaluation Metrics ---");
const metrics1 = evaluateClinicalMetrics(
  case1.doctor_raw_text,
  hindiPlan.simple_english,
  hindiPlan.simple_indian_language,
  hindiPlan.source_facts
);
assert(metrics1.readability.source_fk_grade >= 10.0, `Source readability measured at Grade ${metrics1.readability.source_fk_grade}.`);
assert(metrics1.readability.rewritten_fk_grade <= 6.5, `Rewritten readability targeted Grade ${metrics1.readability.rewritten_fk_grade} (≤ Grade 6.5).`);
assert(metrics1.readability.grade_reduction >= 5.0, `Achieved -${metrics1.readability.grade_reduction} reading grade level reduction.`);
assert(metrics1.factual_consistency.score >= 0.90, `NLI factual consistency verified at ${metrics1.factual_consistency.percentage}%.`);
assert(metrics1.factual_consistency.flagged_count === 0, "Zero hallucinated drug or numerical dosage entities.");
assert(metrics1.instruction_omission.omission_rate === 0.0, "Zero instruction omissions (100% atomic fact preservation).");
assert(metrics1.overall_evaluation.all_passed === true, "All Stage 3 safety & accessibility benchmarks PASSED.");

// 9. Test Stage 4: Confidence Calibrator & Safety Gate
console.log("\n--- Testing Stage 4: Confidence Calibrator & Safety Gate ---");
const calib1 = calibrateConfidenceAndRouting(
  hindiPlan.generation_metrics.overall_generation_confidence,
  abbrList,
  metrics1.factual_consistency,
  metrics1.instruction_omission,
  0.80
);
assert(calib1.overall_confidence >= 0.85, `Overall calibrated confidence achieved ${calib1.overall_percentage}% (≥ 85%).`);
assert(calib1.requires_human_review === false, "High confidence output verified (No escalation needed).");
assert(calib1.hard_cap_applied === false, "Zero omissions (No hard cap triggered).");

// Test Hard Cap Trigger on Omission
const mockOmission = { omission_rate: 7.1, fact_coverage_ratio: 0.929, omitted_items: [{ item: "Warfarin 5mg" }] };
const calibOmit = calibrateConfidenceAndRouting(0.95, abbrList, metrics1.factual_consistency, mockOmission, 0.80);
assert(calibOmit.hard_cap_applied === true, "Hard cap applied when clinical instruction is omitted.");
assert(calibOmit.overall_confidence <= 0.65, `Confidence hard-capped at ${calibOmit.overall_confidence} (≤ 0.65 ceiling).`);
assert(calibOmit.requires_human_review === true, "Escalated to human clinician reviewer.");

console.log("\n------------------------------------------------------------------");
console.log(`Summary: ${passed}/${total} assertions passed (${Math.round((passed/total)*100)}% Success Rate).`);
console.log("==================================================================");

if (passed === total) {
  process.exit(0);
} else {
  process.exit(1);
}
