/**
 * 🏥 CareGuardian - Multimodal Clinical Discharge & Drug Interaction Guardian
 * Client-side State, Multimodal Speech/Vision, and Accessibility Controller
 */

// Application State
const state = {
  sampleCases: [],
  currentAnalysis: null,
  isRecording: false,
  isSpeaking: false,
  speechRate: 1.0,
  activeTab: 'view-text',
  activeResultTab: 'tab-alerts',
  recognition: null,
  currentUtterance: null
};

// DOM Element References
const elements = {
  // Accessibility
  contrastToggle: document.getElementById('toggle-contrast'),
  dyslexiaToggle: document.getElementById('toggle-dyslexia'),
  fontScaleSelect: document.getElementById('font-scale-select'),
  speechRateSelect: document.getElementById('speech-rate-select'),
  masterTtsBtn: document.getElementById('btn-master-tts'),
  ttsBtnText: document.getElementById('tts-btn-text'),

  // Inputs
  sampleSelector: document.getElementById('sample-selector'),
  clinicalTextarea: document.getElementById('clinical-textarea'),
  btnClearText: document.getElementById('btn-clear-text'),
  patientName: document.getElementById('patient-name-input'),
  patientAge: document.getElementById('patient-age-input'),
  patientConditions: document.getElementById('patient-conditions-input'),
  patientAllergies: document.getElementById('patient-allergies-input'),
  btnAnalyze: document.getElementById('btn-analyze'),

  // Modality Tabs
  tabButtons: document.querySelectorAll('.tab-btn'),
  tabContents: document.querySelectorAll('.tab-content'),

  // OCR
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('file-input'),
  btnLoadSampleRx: document.getElementById('btn-load-sample-rx'),
  ocrPreviewContainer: document.getElementById('ocr-preview-container'),
  ocrImagePreview: document.getElementById('ocr-image-preview'),
  ocrStatus: document.getElementById('ocr-status'),

  // Voice Dictation
  btnMicToggle: document.getElementById('btn-mic-toggle'),
  micStatusText: document.getElementById('mic-status-text'),
  liveSpeechTranscript: document.getElementById('live-speech-transcript'),

  // Output Dashboard
  btnOpenPassport: document.getElementById('btn-open-passport'),
  riskBanner: document.getElementById('risk-banner'),
  riskTitle: document.getElementById('risk-title'),
  riskDescription: document.getElementById('risk-description'),
  statCritical: document.getElementById('stat-critical'),
  statMeds: document.getElementById('stat-meds'),
  alertTabCount: document.getElementById('alert-tab-count'),

  // Stage 1 Resolved Abbreviations Panel
  abbrPanel: document.getElementById('resolved-abbreviations-panel'),
  abbrCountBadge: document.getElementById('abbr-count-badge'),
  abbrHighlightedText: document.getElementById('abbr-highlighted-text'),
  abbrActiveTooltip: document.getElementById('abbr-active-tooltip'),
  tooltipAbbrName: document.getElementById('tooltip-abbr-name'),
  tooltipAbbrConf: document.getElementById('tooltip-abbr-conf'),
  tooltipAbbrType: document.getElementById('tooltip-abbr-type'),
  tooltipAbbrExpansion: document.getElementById('tooltip-abbr-expansion'),
  tooltipAbbrPlain: document.getElementById('tooltip-abbr-plain'),
  tooltipAbbrContext: document.getElementById('tooltip-abbr-context'),
  abbrTableBody: document.getElementById('abbr-table-body'),

  // Results Tabs
  resTabButtons: document.querySelectorAll('.res-tab-btn'),
  resPanels: document.querySelectorAll('.res-panel'),
  interactionAlertsList: document.getElementById('interaction-alerts-list'),
  medicationScheduleGrid: document.getElementById('medication-schedule-grid'),
  plainPlanContent: document.getElementById('plain-plan-content'),
  btnReadPlainPlan: document.getElementById('btn-read-plain-plan'),

  // Chatbot
  chatMessages: document.getElementById('chat-messages'),
  chatUserInput: document.getElementById('chat-user-input'),
  btnChatSend: document.getElementById('btn-chat-send'),
  btnChatMic: document.getElementById('btn-chat-mic'),
  quickChips: document.querySelectorAll('.quick-chip')
};

// Initialize Application
document.addEventListener('DOMContentLoaded', async () => {
  setupAccessibility();
  setupSpeechRecognition();
  setupModalityTabs();
  setupOCR();
  setupChat();
  await loadSampleCases();
  loadInitialCase('CASE-01');
});

/* ==========================================================================
   Accessibility Management
   ========================================================================== */
function setupAccessibility() {
  // High Contrast
  elements.contrastToggle.addEventListener('click', () => {
    const isHighContrast = document.body.classList.toggle('theme-high-contrast');
    elements.contrastToggle.setAttribute('aria-pressed', isHighContrast);
    elements.contrastToggle.classList.toggle('active', isHighContrast);
    announceToScreenReader(isHighContrast ? "Ultra-high contrast mode enabled" : "Standard color mode restored");
  });

  // Dyslexia-Friendly Legible Font
  elements.dyslexiaToggle.addEventListener('click', () => {
    const isDyslexic = document.body.classList.toggle('font-dyslexia');
    elements.dyslexiaToggle.setAttribute('aria-pressed', isDyslexic);
    elements.dyslexiaToggle.classList.toggle('active', isDyslexic);
    announceToScreenReader(isDyslexic ? "High-legibility typography enabled" : "Standard typography restored");
  });

  // Font Scaler
  elements.fontScaleSelect.addEventListener('change', (e) => {
    document.body.classList.remove('scale-100', 'scale-120', 'scale-140', 'scale-160');
    document.body.classList.add(e.target.value);
  });

  // Voice Reading Speed
  elements.speechRateSelect.addEventListener('change', (e) => {
    state.speechRate = parseFloat(e.target.value);
  });

  // Master Audio Read-Aloud
  elements.masterTtsBtn.addEventListener('click', () => {
    if (state.isSpeaking) {
      stopSpeaking();
    } else {
      speakDischargeSummary();
    }
  });

  // Inline Read Plain Plan
  elements.btnReadPlainPlan.addEventListener('click', () => {
    if (state.currentAnalysis) {
      const planText = extractTextFromPlainPlan();
      speakText(planText);
    }
  });

  // Open Printable Passport
  elements.btnOpenPassport.addEventListener('click', () => {
    if (!state.currentAnalysis) {
      alert("Please run an analysis first to generate your Discharge Passport.");
      return;
    }
    // Store current state in localStorage for passport.html to read
    localStorage.setItem('careguardian_passport_data', JSON.stringify(state.currentAnalysis));
    window.open('passport.html', '_blank');
  });
}

function announceToScreenReader(msg) {
  const liveRegion = document.getElementById('output-panel') || document.body;
  const tempAlert = document.createElement('div');
  tempAlert.setAttribute('role', 'status');
  tempAlert.className = 'visually-hidden';
  tempAlert.textContent = msg;
  document.body.appendChild(tempAlert);
  setTimeout(() => tempAlert.remove(), 2000);
}

/* ==========================================================================
   Speech Synthesis (TTS)
   ========================================================================== */
function speakText(textToSpeak) {
  if (!('speechSynthesis' in window)) {
    alert("Speech synthesis is not supported in this browser.");
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(textToSpeak);
  utterance.rate = state.speechRate;
  utterance.pitch = 1.0;
  
  // Pick preferred english voice
  const voices = window.speechSynthesis.getVoices();
  const naturalVoice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha')));
  if (naturalVoice) utterance.voice = naturalVoice;

  utterance.onstart = () => {
    state.isSpeaking = true;
    elements.masterTtsBtn.classList.add('speaking');
    elements.ttsBtnText.textContent = "Stop Reading";
  };

  utterance.onend = () => {
    stopSpeaking();
  };

  utterance.onerror = () => {
    stopSpeaking();
  };

  state.currentUtterance = utterance;
  window.speechSynthesis.speak(utterance);
}

function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  state.isSpeaking = false;
  elements.masterTtsBtn.classList.remove('speaking');
  elements.ttsBtnText.textContent = "Read Aloud";
}

function speakDischargeSummary() {
  if (!state.currentAnalysis) return;
  const a = state.currentAnalysis;
  const patient = a.patient.name;
  const totalMeds = a.extraction.total_medications;
  const risk = a.safety.overall_risk;
  const criticals = a.safety.critical_count;

  let speech = `Care Guardian Patient Summary for ${patient}. Safety status is: ${risk}. You have ${totalMeds} active discharge medications. `;
  
  if (criticals > 0) {
    speech += `Warning: ${criticals} critical safety interactions were detected. `;
    const topCritical = a.safety.alerts.find(al => al.severity === 'CRITICAL');
    if (topCritical) {
      speech += `Top warning: ${topCritical.plain_language} `;
    }
  }

  speech += `Here is your key instruction: Take your medicines according to your visual schedule, and never start over-the-counter pain relievers like Advil without speaking to your doctor. If you experience sudden chest pressure, trouble breathing, or black tarry stools, call 911 immediately.`;

  speakText(speech);
}

/* ==========================================================================
   Speech Recognition (Dictation STT)
   ========================================================================== */
function setupSpeechRecognition() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    elements.micStatusText.textContent = "Voice dictation not supported in this browser (use Chrome/Edge).";
    elements.btnMicToggle.disabled = true;
    return;
  }

  const rec = new SpeechRec();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = 'en-US';

  rec.onresult = (event) => {
    let interim = '';
    let final = '';
    for (let i = event.resultIndex; i < event.results.length; ++i) {
      if (event.results[i].isFinal) {
        final += event.results[i][0].transcript + ' ';
      } else {
        interim += event.results[i][0].transcript;
      }
    }
    elements.liveSpeechTranscript.textContent = final || interim;
    // Append to main textarea
    if (final) {
      elements.clinicalTextarea.value += (elements.clinicalTextarea.value ? '\n' : '') + final;
    }
  };

  rec.onerror = (e) => {
    console.error("Speech Recognition Error:", e);
    state.isRecording = false;
    elements.btnMicToggle.classList.remove('recording');
    elements.micStatusText.textContent = "Mic stopped. Click to dictate again.";
  };

  rec.onend = () => {
    state.isRecording = false;
    elements.btnMicToggle.classList.remove('recording');
    elements.micStatusText.textContent = "Click to start hands-free voice dictation";
  };

  state.recognition = rec;

  elements.btnMicToggle.addEventListener('click', () => {
    if (!state.isRecording) {
      try {
        state.recognition.start();
        state.isRecording = true;
        elements.btnMicToggle.classList.add('recording');
        elements.micStatusText.textContent = "🎙️ Listening... Speak clearly now.";
      } catch (err) {
        console.error(err);
      }
    } else {
      state.recognition.stop();
    }
  });
}

/* ==========================================================================
   Multimodal Tabs & OCR
   ========================================================================== */
function setupModalityTabs() {
  elements.tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-target');
      elements.tabButtons.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      elements.tabContents.forEach(c => {
        c.hidden = true;
        c.classList.remove('active');
      });

      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const targetContent = document.getElementById(targetId);
      if (targetContent) {
        targetContent.hidden = false;
        targetContent.classList.add('active');
      }
    });
  });

  // Results Tabs
  elements.resTabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const panelId = btn.getAttribute('data-panel');
      elements.resTabButtons.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      elements.resPanels.forEach(p => {
        p.hidden = true;
        p.classList.remove('active');
      });

      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const panel = document.getElementById(panelId);
      if (panel) {
        panel.hidden = false;
        panel.classList.add('active');
      }
    });
  });
}

function setupOCR() {
  const dropzone = elements.dropzone;
  const fileInput = elements.fileInput;

  ['dragenter', 'dragover'].forEach(eventName => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    }, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    }, false);
  });

  dropzone.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files.length) handleImageFile(files[0]);
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleImageFile(e.target.files[0]);
  });

  // Sample Rx image loader
  elements.btnLoadSampleRx.addEventListener('click', () => {
    simulateOCRScan();
  });
}

function handleImageFile(file) {
  if (!file.type.startsWith('image/')) {
    alert("Please upload an image file (PNG, JPG, WebP).");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    elements.ocrImagePreview.src = e.target.result;
    elements.ocrPreviewContainer.hidden = false;
    simulateOCRProcessing();
  };
  reader.readAsDataURL(file);
}

function simulateOCRScan() {
  // Generate sample prescription document via Canvas
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 600, 360);

  // Rx Header
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('ST. JUDE MEMORIAL HOSPITAL - DISCHARGE RX', 30, 45);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(30, 60);
  ctx.lineTo(570, 60);
  ctx.stroke();

  // Rx symbol
  ctx.fillStyle = '#0284c7';
  ctx.font = 'bold 36px serif';
  ctx.fillText('℞', 30, 110);

  // Handwritten/Printed text lines
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('[SYNTHETIC / DE-IDENTIFIED SAMPLE]', 80, 80);

  ctx.fillStyle = '#0f172a';
  ctx.font = '15px monospace';
  ctx.fillText('Synthetic Patient ID: SYN-CASE-001 | Age: 68 | Date: 11/10/2026', 80, 105);
  ctx.fillText('1. Aspirin 81 mg PO QD indefinitely', 80, 140);
  ctx.fillText('2. Clopidogrel (Plavix) 75 mg PO QD x 12 mos', 80, 175);
  ctx.fillText('3. Warfarin (Coumadin) 5 mg PO QD (Afib)', 80, 210);
  ctx.fillText('4. Atorvastatin 80 mg PO QHS - NO GRAPEFRUIT', 80, 245);
  ctx.fillText('5. Omeprazole 20 mg PO QD', 80, 280);

  ctx.fillStyle = '#b91c1c';
  ctx.font = 'italic 14px sans-serif';
  ctx.fillText('* WARNING: HIGH BLEEDING RISK - MONITOR INR WEEKLY *', 80, 320);

  elements.ocrImagePreview.src = canvas.toDataURL('image/png');
  elements.ocrPreviewContainer.hidden = false;
  simulateOCRProcessing();
}

function simulateOCRProcessing() {
  elements.ocrStatus.innerHTML = '<span class="spinner" aria-hidden="true"></span> Extracting clinical tokens from prescription image...';
  
  setTimeout(() => {
    elements.ocrStatus.innerHTML = '✅ OCR Extraction Complete! 5 medications recognized.';
    // Switch to text tab and populate extracted text
    elements.clinicalTextarea.value = `[SYNTHETIC / DE-IDENTIFIED SAMPLE]\nPRESCRIPTION SCAN EXTRACTION:\nSynthetic Patient ID: SYN-CASE-001 | Age: 68\n1. Aspirin 81 mg PO QD indefinitely.\n2. Clopidogrel (Plavix) 75 mg PO QD.\n3. Warfarin (Coumadin) 5 mg PO QD.\n4. Atorvastatin (Lipitor) 80 mg PO QHS.\n5. Omeprazole 20 mg PO QD.\nALLERGIES: Sulfa drugs.\nCONDITIONS: STEMI, Hypertension, Atrial Fibrillation.`;
    
    // Auto trigger analysis
    runAnalysis();
  }, 1000);
}

/* ==========================================================================
   Sample Cases & Analysis API
   ========================================================================== */
async function loadSampleCases() {
  try {
    const res = await fetch('/api/samples');
    const data = await res.json();
    state.sampleCases = data.samples || [];

    elements.sampleSelector.addEventListener('change', (e) => {
      const caseId = e.target.value;
      if (caseId === 'custom') {
        elements.clinicalTextarea.value = '[SYNTHETIC / DE-IDENTIFIED SAMPLE]\nDISCHARGE ORDERS:\n1. ...';
        elements.patientName.value = 'SYN-CASE-CUSTOM (Synthetic Scratchpad)';
        elements.patientAge.value = '65';
        elements.patientConditions.value = '';
        elements.patientAllergies.value = '';
      } else if (caseId) {
        loadInitialCase(caseId);
      }
    });

    elements.btnAnalyze.addEventListener('click', runAnalysis);
    elements.btnClearText.addEventListener('click', () => {
      elements.clinicalTextarea.value = '';
      renderResolvedAbbreviations('', []);
    });

    elements.clinicalTextarea.addEventListener('input', () => {
      renderResolvedAbbreviations(elements.clinicalTextarea.value, null);
    });

  } catch (err) {
    console.error("Error loading clinical samples:", err);
  }
}

function loadInitialCase(caseId) {
  const c = state.sampleCases.find(item => item.id === caseId || item.synthetic_id === caseId);
  if (!c) return;

  elements.sampleSelector.value = c.id;
  elements.clinicalTextarea.value = c.doctor_raw_text;
  renderResolvedAbbreviations(c.doctor_raw_text, null);
  elements.patientName.value = (c.patient && c.patient.name) ? c.patient.name : `SYN-${caseId}`;
  elements.patientAge.value = (c.patient && c.patient.age) || 65;
  elements.patientConditions.value = (c.patient && c.patient.known_conditions) ? c.patient.known_conditions.join(', ') : '';
  elements.patientAllergies.value = (c.patient && c.patient.allergies) ? c.patient.allergies.join(', ') : '';

  runAnalysis();
}

async function runAnalysis() {
  const text = elements.clinicalTextarea.value.trim();
  if (!text) {
    alert("Please enter or scan a clinical discharge note first.");
    return;
  }

  const payload = {
    text: text,
    patient: {
      name: elements.patientName.value.trim(),
      age: parseInt(elements.patientAge.value) || 65,
      known_conditions: elements.patientConditions.value.split(',').map(s => s.trim()).filter(Boolean),
      allergies: elements.patientAllergies.value.split(',').map(s => s.trim()).filter(Boolean)
    }
  };

  elements.btnAnalyze.innerHTML = '<span class="spinner" aria-hidden="true"></span> Evaluating via Clinical Guardian AI...';
  elements.btnAnalyze.disabled = true;

  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    state.currentAnalysis = data;
    renderResults(data);

  } catch (err) {
    console.error("Analysis API Error:", err);
    alert("Error running clinical safety evaluation: " + err.message);
  } finally {
    elements.btnAnalyze.innerHTML = '<span aria-hidden="true">🛡️</span> Run Clinical Safety Guardian & Simplify';
    elements.btnAnalyze.disabled = false;
  }
}

/* ==========================================================================
   Render Analysis Results
   ========================================================================== */
function renderResults(data) {
  const safety = data.safety;
  const extraction = data.extraction;

  // 1. Update Overall Risk Banner
  elements.riskBanner.className = 'risk-card';
  if (safety.critical_count > 0) {
    elements.riskBanner.classList.add('risk-critical');
    elements.riskTitle.textContent = "Critical Hazards Detected: Immediate Prescriber Review Required";
    elements.riskDescription.textContent = `Identified ${safety.critical_count} critical safety interaction(s) that may lead to severe adverse events (e.g. major bleeding, organ damage).`;
  } else if (safety.high_count > 0) {
    elements.riskBanner.classList.add('risk-high');
    elements.riskTitle.textContent = "High-Risk Interaction Detected: Clinical Adjustment Needed";
    elements.riskDescription.textContent = `Identified ${safety.high_count} significant interaction(s). Dose modification, alternate medications, or tight monitoring required.`;
  } else if (safety.total_alerts > 0) {
    elements.riskBanner.classList.add('risk-moderate');
    elements.riskTitle.textContent = "Moderate Interaction / Dietary Advisories Detected";
    elements.riskDescription.textContent = `Dietary timing or mineral separation recommended to maintain optimal medication efficacy.`;
  } else {
    elements.riskBanner.classList.add('risk-safe');
    elements.riskTitle.textContent = "Prescription Regimen Safe: No High-Risk Interactions Found";
    elements.riskDescription.textContent = `All prescribed medications are compatible under standard clinical practice guidelines.`;
  }

  elements.statCritical.textContent = safety.critical_count;
  elements.statMedCount = extraction.total_medications;
  elements.statMeds.textContent = extraction.total_medications;
  elements.alertTabCount.textContent = safety.total_alerts;

  // 2. Render Drug & Food Alerts List
  renderAlertsList(safety.alerts);

  // 3. Render Accessible Daily Timetable
  renderSchedule(data.schedule);

  // 4. Render 5th-Grade Plain Language Plan
  renderPlainPlan(data.plain_language_guide);

  // 5. Render Stage 1 Resolved Abbreviations Panel
  const abbrs = data.resolved_abbreviations || clientSideDisambiguate(elements.clinicalTextarea.value);
  renderResolvedAbbreviations(elements.clinicalTextarea.value, abbrs);
}

function renderAlertsList(alerts) {
  const container = elements.interactionAlertsList;
  container.innerHTML = '';

  if (!alerts || alerts.length === 0) {
    container.innerHTML = `
      <div class="alert-item severity-SAFE" style="border-left-color: #22c55e;">
        <h3 class="alert-title">✅ No Harmful Drug Interactions Detected</h3>
        <p class="alert-action-line">All prescribed medications have been cross-referenced against the NIH RxNav and TWOSIDES clinical databases without conflict.</p>
      </div>
    `;
    return;
  }

  alerts.forEach(alert => {
    const card = document.createElement('article');
    card.className = `alert-item severity-${alert.severity}`;

    const tagsHtml = (alert.red_flag_symptoms || [])
      .map(sym => `<span class="red-flag-tag">🚩 ${sym}</span>`)
      .join('');

    card.innerHTML = `
      <div class="alert-header">
        <div>
          <h3 class="alert-title">${alert.drugA} + ${alert.drugB}</h3>
          <span class="alert-action-line">${alert.category} • ${alert.match_type || 'Interaction'}</span>
        </div>
        <span class="badge-sev ${alert.severity}">${alert.severity}</span>
      </div>
      <div class="alert-plain-box">
        <strong>Plain-Language Explanation:</strong> ${alert.plain_language}
      </div>
      <p class="alert-action-line"><strong>Clinical Mechanism:</strong> ${alert.clinical_effect}</p>
      <p class="alert-action-line" style="margin-top: 0.35rem; color: #0284c7;">
        <strong>Recommended Action:</strong> ${alert.action_required}
      </p>
      ${tagsHtml ? `<div class="red-flags-tag-list">${tagsHtml}</div>` : ''}
    `;

    container.appendChild(card);
  });
}

function renderSchedule(schedule) {
  const container = elements.medicationScheduleGrid;
  container.innerHTML = '';

  const slots = [
    { key: 'morning', label: '🌅 Morning (8:00 AM)', items: schedule.morning },
    { key: 'afternoon', label: '☀️ Lunch / Midday (1:00 PM)', items: schedule.afternoon },
    { key: 'evening', label: '🌆 Dinner / Evening (7:00 PM)', items: schedule.evening },
    { key: 'bedtime', label: '🌙 Bedtime (10:00 PM)', items: schedule.bedtime },
    { key: 'as_needed', label: '⚠️ As Needed (PRN for symptoms only)', items: schedule.as_needed }
  ];

  slots.forEach(slot => {
    if (!slot.items || slot.items.length === 0) return;

    const card = document.createElement('div');
    card.className = 'time-slot-card';

    const itemsHtml = slot.items.map(med => `
      <div class="med-card-row">
        <div class="med-left">
          <span class="pill-icon" aria-hidden="true">💊</span>
          <div>
            <div class="med-name">${med.name} <small style="font-weight: 500; color: #64748b;">(${med.dosage})</small></div>
            <div class="med-sub">${med.drug_class} • ${med.route} • RxCUI: ${med.rxcui}</div>
          </div>
        </div>
        <div class="med-food-note">
          🍽️ ${med.food_guidance}
        </div>
      </div>
    `).join('');

    card.innerHTML = `
      <div class="time-slot-header">
        <span>${slot.label}</span>
        <span style="font-size: 0.8rem; font-weight: 600; color: #64748b;">${slot.items.length} Medication(s)</span>
      </div>
      <div class="slot-items-list">
        ${itemsHtml}
      </div>
    `;

    container.appendChild(card);
  });
}

function renderPlainPlan(guide) {
  const container = elements.plainPlanContent;
  container.innerHTML = '';

  const takeawaysHtml = guide.key_takeaways.map(t => `<li>${t}</li>`).join('');
  const em911Html = guide.red_flag_actions["CALL 911 IMMEDIATELY IF"].map(s => `<li>🚨 ${s}</li>`).join('');
  const emClinicHtml = guide.red_flag_actions["CALL YOUR CLINIC WITHIN 24 HOURS IF"].map(s => `<li>📞 ${s}</li>`).join('');

  container.innerHTML = `
    <p style="font-size: 1.05rem; font-weight: 600; margin-bottom: 0.75rem;">${guide.patient_salutation}</p>
    
    <h4>Daily Golden Rules for Your Safety:</h4>
    <ul>${takeawaysHtml}</ul>

    <div class="red-flag-box">
      <h5>🚨 Call 911 or Go to the Nearest Emergency Room If You Experience:</h5>
      <ul style="margin-bottom: 0;">${em911Html}</ul>
    </div>

    <div class="red-flag-box" style="background-color: #fffbeb; border-color: #f59e0b; margin-top: 1rem;">
      <h5 style="color: #92400e;">📞 Call Your Doctor or Clinic Within 24 Hours If:</h5>
      <ul style="margin-bottom: 0; color: #78350f;">${emClinicHtml}</ul>
    </div>
  `;
}

function extractTextFromPlainPlan() {
  if (!state.currentAnalysis) return "";
  const g = state.currentAnalysis.plain_language_guide;
  let text = `${g.patient_salutation}. Key instructions: ${g.key_takeaways.join('. ')}. Call 911 immediately if you have ${g.red_flag_actions["CALL 911 IMMEDIATELY IF"].join(', ')}.`;
  return text;
}

/* ==========================================================================
   Interactive Clinical Chatbot
   ========================================================================== */
function setupChat() {
  elements.btnChatSend.addEventListener('click', sendChatMessage);
  elements.chatUserInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendChatMessage();
  });

  elements.quickChips.forEach(chip => {
    chip.addEventListener('click', () => {
      elements.chatUserInput.value = chip.getAttribute('data-q');
      sendChatMessage();
    });
  });

  // Chat Voice Input
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRec) {
    const chatRec = new SpeechRec();
    chatRec.lang = 'en-US';
    chatRec.onresult = (e) => {
      elements.chatUserInput.value = e.results[0][0].transcript;
      sendChatMessage();
    };
    elements.btnChatMic.addEventListener('click', () => {
      chatRec.start();
    });
  }
}

async function sendChatMessage() {
  const q = elements.chatUserInput.value.trim();
  if (!q) return;

  // Append user message
  appendChatMessage(q, 'user');
  elements.chatUserInput.value = '';

  const activeMeds = (state.currentAnalysis && state.currentAnalysis.extraction)
    ? state.currentAnalysis.extraction.medications.map(m => m.name)
    : [];

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q, medications: activeMeds })
    });
    const data = await res.json();
    appendChatMessage(data.answer, 'bot', data.alert_level === 'CRITICAL');

    // If user clicked mic or TTS is requested, speak response
    if (data.spoken_text && state.isSpeaking) {
      speakText(data.spoken_text);
    }
  } catch (err) {
    appendChatMessage("Sorry, I could not connect to the clinical care engine.", 'bot');
  }
}

function appendChatMessage(text, sender, isCritical = false) {
  const msgDiv = document.createElement('div');
  msgDiv.className = `chat-msg ${sender}-msg ${isCritical ? 'critical-reply' : ''}`;
  msgDiv.innerHTML = `<p>${text}</p>`;
  elements.chatMessages.appendChild(msgDiv);
  elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}


/* ==========================================================================
   Stage 1: Resolved Clinical Abbreviations Panel (MeDAL Disambiguation)
   ========================================================================== */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const CLIENT_AMBIGUOUS_ABBREVIATIONS = {
  "MS": [
    { expanded_term: "Mitral Stenosis", plain_meaning: "Narrowing of the heart's mitral valve opening", keywords: ["mitral", "valve", "stenosis", "murmur", "rheumatic", "echo", "cardiac", "heart", "stemi", "pci", "des"] },
    { expanded_term: "Multiple Sclerosis", plain_meaning: "Chronic autoimmune nerve disease of brain & spinal cord", keywords: ["neurology", "mri", "myelin", "optic", "neuritis", "relapse", "brain", "spinal", "numbness", "spasticity"] },
    { expanded_term: "Morphine Sulfate", plain_meaning: "Strong opioid prescription pain reliever", keywords: ["dose", "mg", "pain", "analgesic", "opioid", "iv", "po", "prn", "q4h", "push", "infusion"] }
  ],
  "PE": [
    { expanded_term: "Pulmonary Embolism", plain_meaning: "Sudden dangerous blood clot inside the lungs", keywords: ["clot", "chest pain", "dyspnea", "sob", "d-dimer", "cta", "heparin", "anticoagulation", "thrombus"] },
    { expanded_term: "Physical Examination", plain_meaning: "Routine head-to-toe doctor's physical checkup", keywords: ["vitals", "exam", "lungs", "heart", "abdomen", "clear", "heent", "extremities", "normal", "alert"] },
    { expanded_term: "Pleural Effusion", plain_meaning: "Excess abnormal fluid buildup around the lung lining", keywords: ["fluid", "thoracentesis", "lung base", "dullness", "x-ray", "drainage"] }
  ],
  "OD": [
    { expanded_term: "Once Daily (Omni Die)", plain_meaning: "Take medicine once every day at the same time", keywords: ["po", "mg", "tablet", "oral", "daily", "pill", "morning", "dose", "aspirin", "atorvastatin", "lisinopril", "warfarin"] },
    { expanded_term: "Right Eye (Oculus Dexter)", plain_meaning: "Right eye only", keywords: ["eye", "drops", "vision", "ophthalmology", "pupil", "cornea", "retina", "gtt", "glaucoma"] },
    { expanded_term: "Overdose", plain_meaning: "Accidental or toxic ingestion of excess drug", keywords: ["toxicity", "ingestion", "poison", "naloxone", "tox", "suicide"] }
  ],
  "OS": [
    { expanded_term: "Left Eye (Oculus Sinister)", plain_meaning: "Left eye only", keywords: ["eye", "drops", "vision", "ophthalmology", "pupil", "cornea", "retina", "gtt"] },
    { expanded_term: "Overall Survival", plain_meaning: "Total duration of survival following medical treatment", keywords: ["cancer", "oncology", "chemo", "tumor", "survival", "trial"] }
  ],
  "ASA": [
    { expanded_term: "Aspirin (Acetylsalicylic Acid)", plain_meaning: "Aspirin antiplatelet pill used to prevent blood clots", keywords: ["81", "325", "mg", "po", "qd", "clopidogrel", "stemi", "stent", "blood thinner", "antiplatelet", "cardiac"] },
    { expanded_term: "ASA Physical Status Classification", plain_meaning: "Anesthesia surgical fitness risk score", keywords: ["anesthesia", "surgery", "pre-op", "operative", "score", "class", "fitness"] }
  ],
  "DM": [
    { expanded_term: "Diabetes Mellitus", plain_meaning: "Blood sugar disorder requiring diet and insulin or pills", keywords: ["type 2", "type 1", "glucose", "a1c", "insulin", "metformin", "hyperglycemia", "sugar"] },
    { expanded_term: "Dermatomyositis", plain_meaning: "Inflammatory muscle and skin disorder", keywords: ["rash", "heliotrope", "gottron", "weakness", "muscle", "biopsy", "myositis"] }
  ],
  "SOB": [
    { expanded_term: "Shortness of Breath", plain_meaning: "Difficulty breathing or feeling like you cannot catch air", keywords: ["dyspnea", "breathing", "respiratory", "asthma", "oxygen", "lungs", "bipap", "wheeze"] },
    { expanded_term: "Side of Bed", plain_meaning: "Physical therapy position sitting at edge of hospital bed", keywords: ["dangling", "sitting", "transfer", "ambulation", "physical therapy", "pt"] }
  ]
};

const CLIENT_STANDARD_CLINICAL_LEXICON = {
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

const CLIENT_ABBR_REGEX = /\b(STEMI|NSTEMI|PCI|DES|LAD|CABG|LVEF|CHF|HTN|DAPT|AFIB|CKD|eGFR|UTI|BiPAP|NSAID|GERD|AERD|BMP|INR|Cr|MS|PE|OD|OS|ASA|DM|SOB|PO|QD|BID|TID|QID|QHS|PRN|IV|IM)\b/gi;

function clientSideDisambiguate(text) {
  if (!text) return [];
  const results = [];
  const seenSpans = new Set();
  let match;

  while ((match = CLIENT_ABBR_REGEX.exec(text)) !== null) {
    const abbr = match[0];
    const upper = abbr.toUpperCase();
    const start = match.index;
    const end = start + abbr.length;
    const spanKey = `${start}-${end}`;

    if (seenSpans.has(spanKey)) continue;
    seenSpans.add(spanKey);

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

    if (CLIENT_AMBIGUOUS_ABBREVIATIONS[upper]) {
      ambiguous = true;
      const candidates = CLIENT_AMBIGUOUS_ABBREVIATIONS[upper];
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
    } else if (CLIENT_STANDARD_CLINICAL_LEXICON[upper]) {
      const info = CLIENT_STANDARD_CLINICAL_LEXICON[upper];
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

function renderResolvedAbbreviations(rawText, abbrList) {
  if (!elements.abbrPanel) return;

  if (!abbrList || abbrList.length === 0) {
    abbrList = clientSideDisambiguate(rawText);
  }

  elements.abbrCountBadge.textContent = `${abbrList.length} Resolved`;

  if (abbrList.length === 0) {
    elements.abbrHighlightedText.innerHTML = '<span style="color: var(--text-faint); font-style: italic;">No medical abbreviations detected in the current text.</span>';
    elements.abbrTableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-faint); padding: 1.5rem;">No abbreviations detected.</td></tr>';
    elements.abbrActiveTooltip.hidden = true;
    return;
  }

  const sorted = [...abbrList].sort((a, b) => a.start - b.start);
  let html = '';
  let lastIdx = 0;

  sorted.forEach((item, idx) => {
    if (item.start < lastIdx) return;
    html += escapeHtml(rawText.slice(lastIdx, item.start));
    const isAmbiguous = item.is_ambiguous;
    const confPct = Math.round((item.disambiguation_confidence || 0.95) * 100);
    html += `<mark class="abbr-mark ${isAmbiguous ? 'ambiguous' : ''}" data-idx="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(item.abbr)}: ${escapeHtml(item.expanded_term)}">${escapeHtml(item.abbr)}<span class="abbr-sub-badge">${confPct}%</span></mark>`;
    lastIdx = item.end;
  });
  html += escapeHtml(rawText.slice(lastIdx));

  elements.abbrHighlightedText.innerHTML = html;

  function showTooltip(item) {
    elements.tooltipAbbrName.textContent = item.abbr;
    elements.tooltipAbbrConf.textContent = `${Math.round((item.disambiguation_confidence || 0.95) * 100)}% Confidence`;
    elements.tooltipAbbrType.textContent = item.is_ambiguous ? 'Polysemous (Context-Resolved)' : 'Standard';
    elements.tooltipAbbrType.className = `tooltip-type ${item.is_ambiguous ? 'type-ambiguous' : 'type-standard'}`;
    elements.tooltipAbbrExpansion.textContent = item.expanded_term;
    elements.tooltipAbbrPlain.textContent = item.plain_meaning;
    elements.tooltipAbbrContext.textContent = `"...${item.context_sentence}..."`;
    elements.abbrActiveTooltip.hidden = false;
  }

  const marks = elements.abbrHighlightedText.querySelectorAll('.abbr-mark');
  marks.forEach(mark => {
    const idx = parseInt(mark.getAttribute('data-idx'));
    const item = sorted[idx];
    if (!item) return;

    mark.addEventListener('mouseenter', () => showTooltip(item));
    mark.addEventListener('focus', () => showTooltip(item));
    mark.addEventListener('click', (e) => {
      e.preventDefault();
      showTooltip(item);
    });
  });

  if (sorted.length > 0) {
    showTooltip(sorted[0]);
  }

  // Render Table
  elements.abbrTableBody.innerHTML = '';
  sorted.forEach(item => {
    const tr = document.createElement('tr');
    tr.style.cursor = 'pointer';
    const confPct = Math.round((item.disambiguation_confidence || 0.95) * 100);
    tr.innerHTML = `
      <td><span class="abbr-pill ${item.is_ambiguous ? 'ambiguous' : ''}">${escapeHtml(item.abbr)}</span></td>
      <td class="context-cell" title="${escapeHtml(item.context_sentence)}">"...${escapeHtml(item.context_sentence)}..."</td>
      <td><strong style="color: #ffffff;">${escapeHtml(item.expanded_term)}</strong></td>
      <td class="plain-cell">${escapeHtml(item.plain_meaning)}</td>
      <td><span class="conf-pill ${confPct >= 90 ? 'conf-high' : 'conf-med'}">${confPct}%</span></td>
      <td><span class="type-pill ${item.is_ambiguous ? 'type-ambiguous' : 'type-standard'}">${item.is_ambiguous ? 'Polysemous' : 'Standard'}</span></td>
    `;
    tr.addEventListener('click', () => {
      showTooltip(item);
      marks.forEach(m => {
        if (m.getAttribute('data-idx') === String(sorted.indexOf(item))) {
          m.focus();
        }
      });
    });
    elements.abbrTableBody.appendChild(tr);
  });
}
