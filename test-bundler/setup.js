// Anvil's publicly known development mnemonic: never use on a real network.
const { HDNodeWallet } = require('ethers');
const fs = require('fs');
const words = 'test test test test test test test test test test test junk';
const key = n => HDNodeWallet.fromPhrase(words, undefined, `m/44'/60'/0'/0/${n}`).privateKey;
fs.writeFileSync(__dirname+'/alto-config.json', JSON.stringify({
  'network-name':'local','log-environment':'production',
  'entrypoints':'0x0000000071727De22E5E9d8BAf0edAc6f37da032',
  'api-version':'v1,v2','rpc-url':'http://anvil:8545','min-balance':'0',
  'utility-private-key':key(8),'executor-private-keys':key(9),
  'max-block-range':10000,'safe-mode':false,'port':4337,'log-level':'error',
  'public-client-log-level':'error','wallet-client-log-level':'error','polling-interval':500
}),{mode:0o600});
console.log('Local-only bundler config generated');
