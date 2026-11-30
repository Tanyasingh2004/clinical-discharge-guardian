/**
 * CareGuardian - Pure Clinical Decision Support & Interaction Engine
 * Modular, zero-dependency, serverless-ready engine
 */

const path = require('path');
const fs = require('fs');

// Load Data with multiple fallback strategies for serverless environments
let ddiDatabase = { interactions: [] };
let clinicalSamples = { samples: [] };
let rxNormCache = { drugs: {} };

try {
  ddiDatabase = require('../data/ddi_knowledge_base.json');
} catch (e) {
  try {
    const raw = fs.readFileSync(path.join(__dirname, '..', 'data', 'ddi_knowledge_base.json'), 'utf8');
    ddiDatabase = JSON.parse(raw);
  } catch (err) {
    console.error('[Engine] Failed to load ddi_knowledge_base.json', err.message);
  }
}

try {
  clinicalSamples = require('../data/clinical_samples.json');
} catch (e) {
  try {
    const raw = fs.readFileSync(path.join(__dirname, '..', 'data', 'clinical_samples.json'), 'utf8');
    clinicalSamples = JSON.parse(raw);
  } catch (err) {
    console.error('[Engine] Failed to load clinical_samples.json', err.message);
  }
}

try {
  rxNormCache = require('../data/rxnorm_cache.json');
} catch (e) {
  try {
    const raw = fs.readFileSync(path.join(__dirname, '..', 'data', 'rxnorm_cache.json'), 'utf8');
    rxNormCache = JSON.parse(raw);
  } catch (err) {
    console.error('[Engine] Failed to load rxnorm_cache.json', err.message);
  }
}

// Medical Jargon Translation Map (Medical to 5th-Grade Plain Language)
const JARGON_MAP = {
  "s/p": "after having had",
  "stemi": "a severe heart attack (ST-elevation myocardial infarction)",
  "nstemi": "a heart attack",
  "pci": "heart stent placement procedure",
  "des": "drug-coated heart stent",
  "cabg": "heart artery bypass surgery",
  "lad": "main front heart artery",
  "lvef": "heart pumping strength score",
  "qd": "once every day",
  "bid": "two times a day (about every 12 hours)",
  "tid": "three times a day (with meals)",
  "qid": "four times a day",
  "qhs": "at bedtime",
  "po": "by mouth (swallow)",
  "prn": "only when needed",
  "dyspepsia": "heartburn / stomach indigestion",
  "dyspnea": "shortness of breath or trouble breathing",
  "edema": "swelling in your legs, ankles, or feet",
  "angioedema": "dangerous swelling of your lips, tongue, or throat",
  "syncope": "passing out or fainting",
  "hematuria": "blood in your urine",
  "anuria": "not making any urine",
  "hypokalemia": "low blood potassium",
  "hyperkalemia": "dangerously high blood potassium",
  "rhabdomyolysis": "severe muscle tissue breakdown",
  "pancytopenia": "dangerously low blood cells",
  "ambulate": "walk around",
  "npo": "nothing to eat or drink",
  "titrate": "gradually adjust the dose",
  "contraindicated": "strictly forbidden / dangerous to take together",
  "f/u": "follow-up doctor appointment",
  "bmp": "kidney and electrolyte blood test (Basic Metabolic Panel)",
  "cbc": "complete blood count test",
  "inr": "blood thinness test score",
  "egfr": "kidney filtering rate score",
  "diaphoresis": "cold drenching sweats",
  "retrosternal": "behind your breastbone / chest"
};

// Known Food & Condition Warnings
const FOOD_RESTRICTIONS = {
  "atorvastatin": "DO NOT consume grapefruit or grapefruit juice (can cause severe muscle and kidney damage).",
  "simvastatin": "DO NOT consume grapefruit or grapefruit juice.",
  "warfarin": "Keep green leafy vegetables (spinach, kale, broccoli) consistent each day. Avoid large fluctuations.",
  "ciprofloxacin": "Avoid milk, yogurt, and calcium-fortified juices within 2 hours before or after taking.",
  "levothyroxine": "Take on an empty stomach with plain water. Wait at least 4 hours before taking calcium, iron, or multivitamins.",
  "metronidazole": "STRICTLY AVOID ALL ALCOHOL during treatment and for 72 hours after (causes violent vomiting).",
  "lisinopril": "Avoid potassium-based salt substitutes or potassium supplements without doctor approval.",
  "spironolactone": "Avoid potassium-based salt substitutes.",
  "metformin": "Drink plenty of water. Avoid excessive alcohol intake."
};

function canonicalDrugName(name) {
  const map = {
    "coumadin": "Warfarin",
    "plavix": "Clopidogrel",
    "lipitor": "Atorvastatin",
    "zocor": "Simvastatin",
    "prinivil": "Lisinopril",
    "zestril": "Lisinopril",
    "cozaar": "Losartan",
    "lopressor": "Metoprolol",
    "toprol-xl": "Metoprolol",
    "inderal": "Propranolol",
    "aldactone": "Spironolactone",
    "cipro": "Ciprofloxacin",
    "advil": "Ibuprofen",
    "motrin": "Ibuprofen",
    "prilosec": "Omeprazole",
    "synthroid": "Levothyroxine",
    "glucophage": "Metformin",
    "viagra": "Sildenafil",
    "revatio": "Sildenafil",
    "nitrostat": "Nitroglycerin",
    "zoloft": "Sertraline",
    "zofran": "Ondansetron",
    "lasix": "Furosemide"
  };
  const lower = name.toLowerCase();
  if (map[lower]) return map[lower];
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function extractClinicalEntities(rawText) {
  const text = rawText || '';
  const lines = text.split('\n');
  const medications = [];
  const recognizedDrugs = new Set();

  const knownDrugs = Object.keys(rxNormCache.drugs || {});
  const allDrugNames = Array.from(new Set([
    ...knownDrugs,
    "warfarin", "coumadin", "aspirin", "clopidogrel", "plavix", "atorvastatin",
    "lipitor", "simvastatin", "lisinopril", "losartan", "metoprolol", "propranolol",
    "spironolactone", "ciprofloxacin", "cipro", "ibuprofen", "advil", "motrin",
    "omeprazole", "prilosec", "levothyroxine", "synthroid", "prednisone", "metformin",
    "sildenafil", "viagra", "nitroglycerin", "amiodarone", "digoxin", "lithium",
    "methotrexate", "amoxicillin", "tramadol", "sertraline", "zoloft", "ondansetron",
    "zofran", "pantoprazole", "furosemide", "lasix", "gabapentin", "doxycycline"
  ]));

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    for (const drugName of allDrugNames) {
      const reg = new RegExp(`\\b${drugName}\\b`, 'i');
      if (reg.test(trimmed)) {
        const canonical = canonicalDrugName(drugName);
        if (!recognizedDrugs.has(canonical.toLowerCase())) {
          recognizedDrugs.add(canonical.toLowerCase());

          const doseMatch = trimmed.match(/(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|units?|puffs?))/i);
          const dosage = doseMatch ? doseMatch[1] : "Standard prescribed dose";

          const routeMatch = trimmed.match(/\b(PO|by mouth|sublingual|SL|topical|inhaled|IV|SC)\b/i);
          const route = routeMatch ? routeMatch[1].toUpperCase() : "PO (By mouth)";

          let frequency = "Once daily";
          let scheduleTime = ["🌅 Morning"];

          if (/\bBID\b|twice\s+a\s+day/i.test(trimmed)) {
            frequency = "Twice a day (every 12 hours)";
            scheduleTime = ["🌅 Morning (8 AM)", "🌆 Evening (8 PM)"];
          } else if (/\bTID\b|three\s+times/i.test(trimmed)) {
            frequency = "Three times a day (with meals)";
            scheduleTime = ["🌅 Morning (8 AM)", "☀️ Lunch (1 PM)", "🌆 Dinner (7 PM)"];
          } else if (/\bQID\b|four\s+times/i.test(trimmed)) {
            frequency = "Four times a day";
            scheduleTime = ["🌅 Morning", "☀️ Midday", "🌆 Evening", "🌙 Bedtime"];
          } else if (/\bQHS\b|bedtime|at\s+night/i.test(trimmed)) {
            frequency = "At bedtime";
            scheduleTime = ["🌙 Bedtime (10 PM)"];
          } else if (/\bPRN\b|as\s+needed/i.test(trimmed)) {
            frequency = "As needed only for symptoms";
            scheduleTime = ["⚠️ As Needed"];
          } else if (/\bQD\b|daily|once\s+daily/i.test(trimmed)) {
            frequency = "Once daily";
            scheduleTime = ["🌅 Morning (8 AM)"];
          }

          if (canonical.toLowerCase() === 'warfarin') {
            scheduleTime = ["🌆 Evening (6 PM - Consistent timing)"];
          } else if (canonical.toLowerCase() === 'atorvastatin' || canonical.toLowerCase() === 'simvastatin') {
            scheduleTime = ["🌙 Bedtime (Statins work best at night)"];
          } else if (canonical.toLowerCase() === 'levothyroxine') {
            scheduleTime = ["🌅 First thing in Morning (Empty stomach, 60 mins before breakfast)"];
          } else if (canonical.toLowerCase() === 'omeprazole') {
            scheduleTime = ["🌅 Morning (30-60 mins before first meal)"];
          }

          const rxInfo = (rxNormCache.drugs && rxNormCache.drugs[canonical.toLowerCase()]) || {};
          const foodAdvice = FOOD_RESTRICTIONS[canonical.toLowerCase()] || rxInfo.take_with || "Take with water as directed.";

          medications.push({
            name: canonical,
            raw_line: trimmed,
            dosage: dosage,
            route: route,
            frequency: frequency,
            schedule_times: scheduleTime,
            rxcui: rxInfo.rxcui || "N/A",
            drug_class: rxInfo.class || "Therapeutic Agent",
            food_guidance: foodAdvice
          });
        }
      }
    }
  }

  const allergies = [];
  const allergyMatch = text.match(/ALLERG(?:IES|Y):\s*([^\n\r]+)/i);
  if (allergyMatch) {
    const rawAllergy = allergyMatch[1];
    rawAllergy.split(/[,;]/).forEach(a => {
      const clean = a.trim();
      if (clean && !clean.toLowerCase().includes('none') && !clean.toLowerCase().includes('nkda')) {
        allergies.push(clean);
      }
    });
  }

  const conditions = [];
  const diagMatch = text.match(/(?:ADMIT DIAGNOSIS|PRIMARY ADMIT|DIAGNOSIS|HISTORY):\s*([^\n\r]+)/i);
  if (diagMatch) {
    conditions.push(diagMatch[1].trim());
  }

  const conditionKeywords = [
    { name: "Asthma", regex: /\basthma\b/i },
    { name: "Chronic Kidney Disease (CKD)", regex: /\b(?:ckd|kidney disease|renal impairment|creatinine)\b/i },
    { name: "Heart Failure", regex: /\b(?:heart failure|chf|lvef < 40)\b/i },
    { name: "Diabetes", regex: /\b(?:diabetes|diabetic|dka)\b/i },
    { name: "Hypertension", regex: /\b(?:hypertension|htn|high blood pressure)\b/i },
    { name: "Peptic Ulcer", regex: /\b(?:ulcer|pud|gastritis)\b/i },
    { name: "Atrial Fibrillation", regex: /\b(?:atrial fibrillation|afib|a-fib)\b/i }
  ];

  for (const cond of conditionKeywords) {
    if (cond.regex.test(text) && !conditions.some(c => c.toLowerCase().includes(cond.name.toLowerCase()))) {
      conditions.push(cond.name);
    }
  }

  return {
    medications,
    allergies,
    conditions,
    total_medications: medications.length
  };
}

function evaluateInteractions(medications, conditions = [], allergies = []) {
  const detectedInteractions = [];
  const medNames = (medications || []).map(m => m.name.toLowerCase());
  const rules = (ddiDatabase && ddiDatabase.interactions) || [];

  for (let i = 0; i < medNames.length; i++) {
    for (let j = i + 1; j < medNames.length; j++) {
      const medA = medNames[i];
      const medB = medNames[j];

      for (const rule of rules) {
        if (rule.category === 'Drug-Drug') {
          const ruleA = rule.drugA.toLowerCase();
          const ruleB = rule.drugB.toLowerCase();

          if ((ruleA === medA && ruleB === medB) || (ruleA === medB && ruleB === medA)) {
            detectedInteractions.push({
              ...rule,
              match_type: "Drug-Drug Pair",
              involved: [medA, medB]
            });
          }
        }
      }
    }
  }

  const hasWarfarin = medNames.includes('warfarin');
  const hasAspirin = medNames.includes('aspirin');
  const hasClopidogrel = medNames.includes('clopidogrel');

  if (hasWarfarin && hasAspirin && hasClopidogrel) {
    detectedInteractions.unshift({
      id: "DDI-TRIPLE-01",
      drugA: "Warfarin + Aspirin + Clopidogrel",
      drugB: "Triple Antithrombotic Therapy",
      severity: "CRITICAL",
      category: "Multi-Drug High Bleed Hazard",
      clinical_effect: "Synergistic suppression of primary hemostasis and secondary coagulation cascade; 300-500% increase in major bleeding episodes.",
      plain_language: "EMERGENCY SAFETY ALERT: You are prescribed THREE strong blood thinners together (Warfarin, Aspirin, and Clopidogrel). This triple combination carries an extreme danger of life-threatening internal stomach bleeding or brain hemorrhage. If this combination was not explicitly reviewed with you today, call your doctor immediately before taking them.",
      action_required: "Verify with cardiologist if 'triple therapy' is strictly required or if aspirin should be dropped (standard modern ESC/ACC guidelines recommend double therapy).",
      red_flag_symptoms: ["Black tar-like bowel movements", "Vomiting blood or dark grains", "Severe sudden headache", "Coughing up blood"],
      match_type: "Triple Therapy Hazard",
      involved: ["Warfarin", "Aspirin", "Clopidogrel"]
    });
  }

  for (const med of medNames) {
    for (const rule of rules) {
      if (rule.category === 'Drug-Food' || rule.category === 'Drug-Food/Mineral') {
        if (rule.drugA.toLowerCase() === med) {
          detectedInteractions.push({
            ...rule,
            match_type: "Drug-Food Advisory",
            involved: [med, rule.drugB]
          });
        }
      }
    }
  }

  const condString = (conditions || []).join(' ').toLowerCase();
  for (const med of medNames) {
    for (const rule of rules) {
      if (rule.category === 'Drug-Condition') {
        if (rule.drugA.toLowerCase() === med) {
          const condKeyword = rule.drugB.toLowerCase().split(' ')[0];
          if (condString.includes(condKeyword)) {
            detectedInteractions.push({
              ...rule,
              match_type: "Drug-Condition Contraindication",
              involved: [med, rule.drugB]
            });
          }
        }
      }
    }
  }

  let overallRisk = "LOW (Safe Standard Care)";
  const criticalCount = detectedInteractions.filter(d => d.severity === 'CRITICAL').length;
  const highCount = detectedInteractions.filter(d => d.severity === 'HIGH').length;

  if (criticalCount > 0) {
    overallRisk = "CRITICAL (Immediate Prescriber Intervention Required)";
  } else if (highCount > 0) {
    overallRisk = "HIGH (Clinical Action & Monitoring Required)";
  } else if (detectedInteractions.length > 0) {
    overallRisk = "MODERATE (Dietary & Timing Adjustments Needed)";
  }

  return {
    overall_risk: overallRisk,
    critical_count: criticalCount,
    high_count: highCount,
    total_alerts: detectedInteractions.length,
    alerts: detectedInteractions
  };
}

function translateToPlainLanguage(doctorText, patientInfo = {}) {
  let plain = doctorText || '';

  for (const [jargon, explanation] of Object.entries(JARGON_MAP)) {
    const reg = new RegExp(`\\b${jargon}\\b`, 'gi');
    plain = plain.replace(reg, explanation);
  }

  const patientName = patientInfo.name || "Patient";

  return {
    patient_salutation: `Hello ${patientName}, here is your easy-to-understand care plan to keep you safe at home.`,
    reading_level: "5th-Grade Reading Level (CEFR A2/B1 - Low Health Literacy Accessible)",
    key_takeaways: [
      "Take your medications at the exact times shown in your visual schedule below.",
      "Never start any over-the-counter pain pills (like Advil or Aleve) without calling your doctor first.",
      "Check your body daily for warning signs like sudden shortness of breath, severe dizziness, or unusual bleeding."
    ],
    red_flag_actions: {
      "CALL 911 IMMEDIATELY IF": [
        "Sudden chest tightness, heavy crushing pressure, or pain spreading to your arm/jaw.",
        "Sudden weakness, face drooping, or trouble speaking.",
        "Throwing up blood or bowel movements that look like black sticky tar.",
        "Swelling in your lips, tongue, or throat making it hard to breathe."
      ],
      "CALL YOUR CLINIC WITHIN 24 HOURS IF": [
        "Unexplained dark brown urine or severe muscle soreness.",
        "Weight gain of more than 3 pounds in 2 days or swelling in your ankles.",
        "Dizziness when you stand up.",
        "A rash, hives, or mild fever."
      ]
    }
  };
}

// -------------------------------------------------------------------------
// MeDAL Clinical Abbreviation Disambiguation Engine (Stage 1)
// -------------------------------------------------------------------------
const AMBIGUOUS_ABBREVIATIONS = {
  "MS": [
    {
      expanded_term: "Mitral Stenosis",
      plain_meaning: "Narrowing of the heart's mitral valve opening",
      keywords: ["mitral", "valve", "stenosis", "murmur", "rheumatic", "echo", "cardiac", "heart", "stemi", "pci", "des"]
    },
    {
      expanded_term: "Multiple Sclerosis",
      plain_meaning: "Chronic autoimmune nerve disease of brain & spinal cord",
      keywords: ["neurology", "mri", "myelin", "optic", "neuritis", "relapse", "brain", "spinal", "numbness", "spasticity"]
    },
    {
      expanded_term: "Morphine Sulfate",
      plain_meaning: "Strong opioid prescription pain reliever",
      keywords: ["dose", "mg", "pain", "analgesic", "opioid", "iv", "po", "prn", "q4h", "push", "infusion"]
    }
  ],
  "PE": [
    {
      expanded_term: "Pulmonary Embolism",
      plain_meaning: "Sudden dangerous blood clot inside the lungs",
      keywords: ["clot", "chest pain", "dyspnea", "sob", "d-dimer", "cta", "heparin", "anticoagulation", "thrombus"]
    },
    {
      expanded_term: "Physical Examination",
      plain_meaning: "Routine head-to-toe doctor's physical checkup",
      keywords: ["vitals", "exam", "lungs", "heart", "abdomen", "clear", "heent", "extremities", "normal", "alert"]
    },
    {
      expanded_term: "Pleural Effusion",
      plain_meaning: "Excess abnormal fluid buildup around the lung lining",
      keywords: ["fluid", "thoracentesis", "lung base", "dullness", "x-ray", "drainage"]
    }
  ],
  "OD": [
    {
      expanded_term: "Once Daily (Omni Die)",
      plain_meaning: "Take medicine once every day at the same time",
      keywords: ["po", "mg", "tablet", "oral", "daily", "pill", "morning", "dose", "aspirin", "atorvastatin", "lisinopril", "warfarin"]
    },
    {
      expanded_term: "Right Eye (Oculus Dexter)",
      plain_meaning: "Right eye only",
      keywords: ["eye", "drops", "vision", "ophthalmology", "pupil", "cornea", "retina", "gtt", "glaucoma"]
    },
    {
      expanded_term: "Overdose",
      plain_meaning: "Accidental or toxic ingestion of excess drug",
      keywords: ["toxicity", "ingestion", "poison", "naloxone", "tox", "suicide"]
    }
  ],
  "OS": [
    {
      expanded_term: "Left Eye (Oculus Sinister)",
      plain_meaning: "Left eye only",
      keywords: ["eye", "drops", "vision", "ophthalmology", "pupil", "cornea", "retina", "gtt"]
    },
    {
      expanded_term: "Overall Survival",
      plain_meaning: "Total duration of survival following medical treatment",
      keywords: ["cancer", "oncology", "chemo", "tumor", "survival", "trial"]
    }
  ],
  "ASA": [
    {
      expanded_term: "Aspirin (Acetylsalicylic Acid)",
      plain_meaning: "Aspirin antiplatelet pill used to prevent blood clots",
      keywords: ["81", "325", "mg", "po", "qd", "clopidogrel", "stemi", "stent", "blood thinner", "antiplatelet", "cardiac"]
    },
    {
      expanded_term: "ASA Physical Status Classification",
      plain_meaning: "Anesthesia surgical fitness risk score",
      keywords: ["anesthesia", "surgery", "pre-op", "operative", "score", "class", "fitness"]
    }
  ],
  "DM": [
    {
      expanded_term: "Diabetes Mellitus",
      plain_meaning: "Blood sugar disorder requiring diet and insulin or pills",
      keywords: ["type 2", "type 1", "glucose", "a1c", "insulin", "metformin", "hyperglycemia", "sugar"]
    },
    {
      expanded_term: "Dermatomyositis",
      plain_meaning: "Inflammatory muscle and skin disorder",
      keywords: ["rash", "heliotrope", "gottron", "weakness", "muscle", "biopsy", "myositis"]
    }
  ],
  "SOB": [
    {
      expanded_term: "Shortness of Breath",
      plain_meaning: "Difficulty breathing or feeling like you cannot catch air",
      keywords: ["dyspnea", "breathing", "respiratory", "asthma", "oxygen", "lungs", "bipap", "wheeze"]
    },
    {
      expanded_term: "Side of Bed",
      plain_meaning: "Physical therapy position sitting at edge of hospital bed",
      keywords: ["dangling", "sitting", "transfer", "ambulation", "physical therapy", "pt"]
    }
  ]
};

const STANDARD_CLINICAL_LEXICON = {
  "PO": { expanded_term: "Per Os (By Mouth)", plain_meaning: "Swallow by mouth with water" },
  "QD": { expanded_term: "Quaque Die (Once Daily)", plain_meaning: "Take 1 time each day at the same time" },
  "BID": { expanded_term: "Bis In Die (Twice Daily)", plain_meaning: "Take 2 times a day (morning and evening)" },
  "TID": { expanded_term: "Ter In Die (Three Times Daily)", plain_meaning: "Take 3 times a day" },
  "QID": { expanded_term: "Quater In Die (Four Times Daily)", plain_meaning: "Take 4 times a day" },
  "QHS": { expanded_term: "Quaque Hora Somni (At Bedtime)", plain_meaning: "Take every night right before going to sleep" },
  "PRN": { expanded_term: "Pro Re Nata (As Needed)", plain_meaning: "Take only when you have symptoms" },
  "IV": { expanded_term: "Intravenous", plain_meaning: "Given directly through a vein" },
  "IM": { expanded_term: "Intramuscular", plain_meaning: "Injection given into the muscle" },
  "STEMI": { expanded_term: "ST-Elevation Myocardial Infarction", plain_meaning: "Severe emergency heart attack from completely blocked artery" },
  "NSTEMI": { expanded_term: "Non-ST-Elevation Myocardial Infarction", plain_meaning: "Acute heart attack caused by partially blocked artery" },
  "PCI": { expanded_term: "Percutaneous Coronary Intervention", plain_meaning: "Artery-opening angioplasty and stent procedure" },
  "DES": { expanded_term: "Drug-Eluting Stent", plain_meaning: "Small medicated mesh tube permanently placed inside heart artery" },
  "LAD": { expanded_term: "Left Anterior Descending Artery", plain_meaning: "Major front blood vessel supplying heart muscle" },
  "CABG": { expanded_term: "Coronary Artery Bypass Graft", plain_meaning: "Open-heart bypass surgery" },
  "LVEF": { expanded_term: "Left Ventricular Ejection Fraction", plain_meaning: "Percentage of blood your heart pumps out with each beat" },
  "CHF": { expanded_term: "Congestive Heart Failure", plain_meaning: "Weakened heart pumping condition" },
  "HTN": { expanded_term: "Hypertension", plain_meaning: "High blood pressure" },
  "DAPT": { expanded_term: "Dual Antiplatelet Therapy", plain_meaning: "Two blood-thinner pills taken together to prevent stent clots" },
  "AFIB": { expanded_term: "Atrial Fibrillation", plain_meaning: "Irregular and rapid heart rhythm in top heart chambers" },
  "CKD": { expanded_term: "Chronic Kidney Disease", plain_meaning: "Long-term reduced kidney filter function" },
  "eGFR": { expanded_term: "Estimated Glomerular Filtration Rate", plain_meaning: "Blood test measuring how well kidneys filter waste" },
  "Cr": { expanded_term: "Serum Creatinine", plain_meaning: "Kidney waste product measured in blood" },
  "INR": { expanded_term: "International Normalized Ratio", plain_meaning: "Blood clotting test for blood thinners" },
  "BMP": { expanded_term: "Basic Metabolic Panel", plain_meaning: "Routine blood test for kidney health & salts" },
  "UTI": { expanded_term: "Urinary Tract Infection", plain_meaning: "Bacterial infection in the bladder or kidneys" },
  "BiPAP": { expanded_term: "Bilevel Positive Airway Pressure", plain_meaning: "Nighttime breathing mask machine" },
  "NSAID": { expanded_term: "Non-Steroidal Anti-Inflammatory Drug", plain_meaning: "Pain pills like Advil or Aleve that can hurt kidneys" },
  "GERD": { expanded_term: "Gastroesophageal Reflux Disease", plain_meaning: "Acid reflux or frequent heartburn" },
  "AERD": { expanded_term: "Aspirin-Exacerbated Respiratory Disease", plain_meaning: "Severe asthma triggered by aspirin (Samter's Triad)" }
};

const ABBR_REGEX = /\b(STEMI|NSTEMI|PCI|DES|LAD|CABG|LVEF|CHF|HTN|DAPT|AFIB|CKD|eGFR|UTI|BiPAP|NSAID|GERD|AERD|BMP|INR|Cr|MS|PE|OD|OS|ASA|DM|SOB|PO|QD|BID|TID|QID|QHS|PRN|IV|IM)\b/gi;

function resolveClinicalAbbreviations(text = '') {
  if (!text) return [];
  const results = [];
  const seenSpans = new Set();
  let match;

  while ((match = ABBR_REGEX.exec(text)) !== null) {
    const abbr = match[0];
    const upper = abbr.toUpperCase();
    const start = match.index;
    const end = start + abbr.length;
    const spanKey = `${start}-${end}`;

    if (seenSpans.has(spanKey)) continue;
    seenSpans.add(spanKey);

    // Extract surrounding sentence
    const leftBound = Math.max(0, start - 100);
    const rightBound = Math.min(text.length, end + 100);
    const before = text.slice(leftBound, start);
    const after = text.slice(end, rightBound);
    const lastBreak = Math.max(before.lastIndexOf('.'), before.lastIndexOf('\n'));
    const nextBreak = Math.min(...[after.indexOf('.'), after.indexOf('\n')].filter(i => i !== -1), after.length);
    const sentenceStart = lastBreak !== -1 ? leftBound + lastBreak + 1 : leftBound;
    const sentenceEnd = end + nextBreak;
    const contextSentence = text.slice(sentenceStart, sentenceEnd).trim() || abbr;
    const contextLower = (contextSentence + " " + text.slice(0, 300)).toLowerCase();

    let expanded = upper;
    let plain = "Medical abbreviation";
    let conf = 0.95;
    let ambiguous = false;

    if (AMBIGUOUS_ABBREVIATIONS[upper]) {
      ambiguous = true;
      const candidates = AMBIGUOUS_ABBREVIATIONS[upper];
      let bestMatch = candidates[0];
      let bestScore = -1;

      candidates.forEach(cand => {
        let score = 0;
        cand.keywords.forEach(kw => {
          if (contextLower.includes(kw)) score++;
        });
        if (score > bestScore) {
          bestScore = score;
          bestMatch = cand;
        }
      });

      expanded = bestMatch.expanded_term;
      plain = bestMatch.plain_meaning;
      conf = bestScore > 0 ? 0.94 : 0.78;
    } else if (STANDARD_CLINICAL_LEXICON[upper]) {
      const info = STANDARD_CLINICAL_LEXICON[upper];
      expanded = info.expanded_term;
      plain = info.plain_meaning;
      conf = 0.98;
    }

    results.push({
      abbr,
      start,
      end,
      context_sentence: contextSentence,
      expanded_term: expanded,
      plain_meaning: plain,
      disambiguation_confidence: conf,
      is_ambiguous: ambiguous
    });
  }

  results.sort((a, b) => a.start - b.start);
  return results;
}

module.exports = {
  extractClinicalEntities,
  evaluateInteractions,
  translateToPlainLanguage,
  resolveClinicalAbbreviations,
  canonicalDrugName,
  JARGON_MAP,
  FOOD_RESTRICTIONS,
  ddiDatabase,
  clinicalSamples,
  rxNormCache
};
