const healthHandler = require('./health');
const samplesHandler = require('./samples');
const analyzeHandler = require('./analyze');
const chatHandler = require('./chat');
const disambiguateHandler = require('./disambiguate');

module.exports = (req, res) => {
  const url = req.url || '';
  if (url.includes('/health')) return healthHandler(req, res);
  if (url.includes('/samples')) return samplesHandler(req, res);
  if (url.includes('/analyze')) return analyzeHandler(req, res);
  if (url.includes('/chat')) return chatHandler(req, res);
  if (url.includes('/disambiguate')) return disambiguateHandler(req, res);

  return healthHandler(req, res);
};
