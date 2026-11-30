const {
  rewriteBilingualCarePlan,
  evaluateClinicalMetrics
} = require('../lib/clinical-engine.js');

function sendJson(res, statusCode, data) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (typeof res.status === 'function') {
    res.status(statusCode);
  } else {
    res.statusCode = statusCode;
  }

  if (typeof res.json === 'function') {
    res.json(data);
  } else {
    res.end(JSON.stringify(data));
  }
}

async function getBody(req) {
  if (req.body) {
    if (typeof req.body === 'string') {
      try { return JSON.parse(req.body); } catch (e) { return {}; }
    }
    return req.body;
  }
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); } catch (e) { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (typeof res.status === 'function') res.status(200);
    else res.statusCode = 200;
    return res.end();
  }

  try {
    const body = await getBody(req);
    const sourceText = body.source_text || body.text || body.discharge_text || '';
    const targetLang = body.target_language || 'Hindi';

    let simpleEn = body.simple_english;
    let simpleInd = body.simple_indian_language;
    let sourceFacts = body.source_facts;

    if (!simpleEn || !sourceFacts) {
      const rewriter = rewriteBilingualCarePlan(sourceText, targetLang);
      simpleEn = rewriter.simple_english;
      simpleInd = rewriter.simple_indian_language;
      sourceFacts = rewriter.source_facts;
    }

    const metrics = evaluateClinicalMetrics(sourceText, simpleEn, simpleInd, sourceFacts);
    return sendJson(res, 200, metrics);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
};
