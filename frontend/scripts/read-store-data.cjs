const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

module.exports = function readStoreData() {
  const sourcePath = path.resolve(__dirname, '../src/data/storeData.js');
  const source = fs.readFileSync(sourcePath, 'utf8')
    .replace(/\bexport\s+(?=(?:const|function|class)\s)/g, '');
  const context = {};
  vm.runInNewContext(
    `${source}\nglobalThis.__storeData = { products, collections };`,
    context,
    { filename: sourcePath }
  );
  return context.__storeData;
};
