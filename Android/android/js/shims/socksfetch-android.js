const { coded } = require('./native');
module.exports = { socksFetch: () => Promise.reject(coded('not_supported_android')) };
