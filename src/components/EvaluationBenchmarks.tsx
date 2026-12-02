import React, { useEffect, useMemo, useState } from 'react';

export type BenchmarkCategory =
  | 'All'
  | 'MeDAL Abbreviations'
  | 'Discharge Rewrites'
  | 'Documented Failures';

export interface ExpectedAbbreviation {
  abbr: string;
  expanded_term: string;
}

export interface GroundTruthFacts {
  medications: string[];
  negations: string[];
  warnings: string[];
  follow_up: string[];
}

export interface TestSetItem {
  id: string;
  category: Exclude<BenchmarkCategory, 'All'>;
  sub_domain: string;
  target_language: 'Hindi' | 'Bengali';
  input_text: string;
  expected_abbreviations: ExpectedAbbreviation[];
  ground_truth_facts: GroundTruthFacts;
  known_failure_mode: string | null;
  expected_routing: 'VERIFIED' | 'ESCALATED_HUMAN_REVIEW';
}

export interface MedalBenchmarkRow {
  model: string;
  role: string;
  is_ours: boolean;
  accuracy_pct: number;
  parameter_size: string;
  local_offline: string;
  inference_latency_ms: number;
}

export interface BenchmarksApiResponse {
  status: string;
  dataset_name: string;
  total_items: number;
  medal_benchmark_table: MedalBenchmarkRow[];
  calibration_and_rewrite_summary: {
    confidence_threshold: number;
    mean_readability_reduction: {
      source_fk_grade: number;
      rewritten_fk_grade: number;
      grade_reduction: number;
    };
    mean_factual_consistency_pct: number;
    instruction_omission_rate_pct: number;
    fact_preservation_pct: number;
    human_review_routing: {
      precision_pct: number;
      recall_pct: number;
      threshold: number;
      documented_failure_cases_caught: number;
      documented_failure_cases_total: number;
    };
    dataset_breakdown: {
      medal_abbreviations: number;
      discharge_rewrites: number;
      documented_failures: number;
    };
  };
}

export interface EvaluationBenchmarksProps {
  apiBaseUrl?: string;
  onLoadInWorkspace?: (item: TestSetItem) => void;
}

const CATEGORIES: BenchmarkCategory[] = [
  'All',
  'MeDAL Abbreviations',
  'Discharge Rewrites',
  'Documented Failures',
];

export const EvaluationBenchmarks: React.FC<EvaluationBenchmarksProps> = ({
  apiBaseUrl = '',
  onLoadInWorkspace,
}) => {
  const [benchmarks, setBenchmarks] = useState<BenchmarksApiResponse | null>(null);
  const [testItems, setTestItems] = useState<TestSetItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<BenchmarkCategory>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadAll() {
      try {
        setLoading(true);
        const [benchRes, testSetRes] = await Promise.all([
          fetch(`${apiBaseUrl}/api/benchmarks`),
          fetch(`${apiBaseUrl}/api/test-set`),
        ]);
        if (!benchRes.ok || !testSetRes.ok) {
          throw new Error('Failed to load evaluation benchmarks or test set');
        }
        const benchJson: BenchmarksApiResponse = await benchRes.json();
        const testJson = await testSetRes.json();
        if (mounted) {
          setBenchmarks(benchJson);
          setTestItems(testJson.items || []);
          setError(null);
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Unknown error');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadAll();
    return () => {
      mounted = false;
    };
  }, [apiBaseUrl]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return testItems.filter((item) => {
      if (activeCategory !== 'All' && item.category !== activeCategory) return false;
      if (!q) return true;
      const haystack = `${item.id} ${item.category} ${item.sub_domain} ${item.input_text} ${item.known_failure_mode || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [testItems, activeCategory, searchQuery]);

  const handleLoadAndRun = (item: TestSetItem) => {
    if (onLoadInWorkspace) {
      onLoadInWorkspace(item);
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('careguardian:load-test-item', { detail: item })
      );
    }
  };

  if (loading) {
    return (
      <section className="benchmarks-section" aria-busy="true">
        <p>Loading 100-item clinical benchmark suite...</p>
      </section>
    );
  }

  if (error || !benchmarks) {
    return (
      <section className="benchmarks-section" role="alert">
        <p>Unable to load Evaluation &amp; Benchmarks: {error || 'Missing payload'}</p>
      </section>
    );
  }

  const summary = benchmarks.calibration_and_rewrite_summary;

  return (
    <section className="benchmarks-section" id="benchmarks" aria-label="Evaluation & Benchmarks">
      <div className="section-header-centered">
        <span className="section-tag">100-Item Open &amp; Synthetic Clinical Benchmark</span>
        <h2 className="section-title-lg">Evaluation &amp; Benchmarks</h2>
        <p className="section-subtitle">
          Empirical comparison on MeDAL abbreviation disambiguation, Grade-5 bilingual readability reduction, NLI factual grounding, and calibrated clinician escalation at threshold {summary.confidence_threshold.toFixed(2)}.
        </p>
      </div>

      {/* SECTION A: MeDAL Abbreviation Disambiguation Benchmark Table */}
      <div className="benchmark-table-wrapper">
        <h3>Section A: MeDAL Abbreviation Disambiguation Benchmark</h3>
        <table className="benchmark-table">
          <thead>
            <tr>
              <th>Model Architecture</th>
              <th>Accuracy (%)</th>
              <th>Parameter Size</th>
              <th>Local / Offline Capability</th>
              <th>Inference Latency</th>
            </tr>
          </thead>
          <tbody>
            {benchmarks.medal_benchmark_table.map((row) => (
              <tr key={row.model} className={row.is_ours ? 'row-careguardian' : ''}>
                <td>
                  <strong>{row.model}</strong>
                  <div className="benchmark-sub">{row.role}</div>
                </td>
                <td>{row.accuracy_pct.toFixed(1)}%</td>
                <td>{row.parameter_size}</td>
                <td>{row.local_offline}</td>
                <td>{row.inference_latency_ms} ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* SECTION B: 100-Item Discharge Rewrite & Calibration Summary */}
      <div className="calibration-summary-panel">
        <h3>Section B: 100-Item Discharge Rewrite &amp; Calibration Summary</h3>
        <div className="benchmark-ribbon">
          <div className="benchmark-card highlight">
            <div className="benchmark-metric">
              -{summary.mean_readability_reduction.grade_reduction} FK Grades
            </div>
            <div className="benchmark-label">Mean Readability Reduction</div>
            <div className="benchmark-sub">
              Grade {summary.mean_readability_reduction.source_fk_grade} &rarr; Grade{' '}
              {summary.mean_readability_reduction.rewritten_fk_grade}
            </div>
          </div>
          <div className="benchmark-card highlight">
            <div className="benchmark-metric">{summary.mean_factual_consistency_pct}%</div>
            <div className="benchmark-label">Mean Factual Consistency</div>
            <div className="benchmark-sub">DeBERTa-v3 NLI entailment + dosage verification</div>
          </div>
          <div className="benchmark-card">
            <div className="benchmark-metric">{summary.instruction_omission_rate_pct}%</div>
            <div className="benchmark-label">Instruction Omission Rate</div>
            <div className="benchmark-sub">{summary.fact_preservation_pct}% atomic fact retention</div>
          </div>
          <div className="benchmark-card">
            <div className="benchmark-metric">
              P {summary.human_review_routing.precision_pct}% / R {summary.human_review_routing.recall_pct}%
            </div>
            <div className="benchmark-label">Human-Review Routing @ {summary.confidence_threshold.toFixed(2)}</div>
            <div className="benchmark-sub">
              {summary.human_review_routing.documented_failure_cases_caught}/
              {summary.human_review_routing.documented_failure_cases_total} documented failures escalated
            </div>
          </div>
        </div>
      </div>

      {/* SECTION C: Interactive 100-Item Test Set Explorer */}
      <div className="test-explorer-wrapper">
        <div className="explorer-header">
          <div>
            <h3>Section C: Interactive 100-Item Test Set Explorer</h3>
            <p className="benchmark-sub">
              Showing {filteredItems.length} of {testItems.length} synthetic clinical test cases
            </p>
          </div>
          <input
            type="search"
            className="explorer-search-input"
            placeholder="Filter by ID, abbreviation, failure mode, or clinical text..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Filter 100-item clinical test set"
          />
        </div>

        <div className="explorer-filter-tabs" role="tablist">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat}
              className={`explorer-filter-btn ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="explorer-table-scroll">
          <table className="benchmark-table explorer-table">
            <thead>
              <tr>
                <th>ID &amp; Category</th>
                <th>Clinical Input Text</th>
                <th>Expected Abbreviations / Ground Truth Facts</th>
                <th>Failure Mode / Routing</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.id}</strong>
                    <div className="benchmark-sub">{item.category}</div>
                    <div className="benchmark-sub">{item.sub_domain}</div>
                  </td>
                  <td className="explorer-input-cell">{item.input_text}</td>
                  <td>
                    {item.expected_abbreviations.map((a) => (
                      <div key={`${item.id}-${a.abbr}`}>
                        <code>{a.abbr}</code> &rarr; {a.expanded_term}
                      </div>
                    ))}
                    {item.ground_truth_facts.medications.length > 0 && (
                      <div className="benchmark-sub">
                        Meds: {item.ground_truth_facts.medications.join(', ')}
                      </div>
                    )}
                    {item.ground_truth_facts.negations.length > 0 && (
                      <div className="benchmark-sub">
                        Negations: {item.ground_truth_facts.negations.join('; ')}
                      </div>
                    )}
                  </td>
                  <td>
                    {item.known_failure_mode ? (
                      <span className="badge-danger">{item.known_failure_mode}</span>
                    ) : (
                      <span className="badge-winner">{item.expected_routing}</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-load-run-item"
                      onClick={() => handleLoadAndRun(item)}
                    >
                      Load &amp; Run in Workspace
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};

export default EvaluationBenchmarks;
