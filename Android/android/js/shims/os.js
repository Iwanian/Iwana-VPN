const { sync } = require('./native');
let info = null;
const I = () => info || (info = JSON.parse(sync('nativeInfo')));
module.exports = { tmpdir: () => I().cache, release: () => '14', platform: () => 'android', arch: () => 'arm64', homedir: () => I().files };
