const { getBenchmarksSummary } = require('../lib/clinical-engine.js');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    if (typeof res.status === 'function') res.status(200);
    else res.statusCode = 200;
    return res.end();
  }

  const data = getBenchmarksSummary();
  if (typeof res.status === 'function') res.status(200);
  else res.statusCode = 200;

  if (typeof res.json === 'function') {
    return res.json(data);
  }
  return res.end(JSON.stringify(data));
};
