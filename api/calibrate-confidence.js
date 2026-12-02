const { calibrateConfidenceAndRouting } = require('../lib/clinical-engine.js');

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
    const tokenConf = parseFloat(body.slm_token_confidence !== undefined ? body.slm_token_confidence : 0.937);
    const abbrs = body.abbreviations || [];
    const fc = body.factual_consistency || {};
    const om = body.instruction_omission || {};
    const threshold = parseFloat(body.confidence_threshold !== undefined ? body.confidence_threshold : 0.80);

    const result = calibrateConfidenceAndRouting(tokenConf, abbrs, fc, om, threshold);
    return sendJson(res, 200, result);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
};
