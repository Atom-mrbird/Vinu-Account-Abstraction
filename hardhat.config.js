require('@nomicfoundation/hardhat-ethers');
require('dotenv').config();
const { subtask } = require('hardhat/config');
const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } = require('hardhat/builtin-tasks/task-names');
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(async ({ solcVersion }, _, runSuper) => {
  if (solcVersion === '0.8.23') return { compilerPath: require.resolve('solc/soljson.js'), isSolcJs: true, version: solcVersion, longVersion: require('solc').version() };
  return runSuper();
});
const keys = [process.env.PRIVATE_KEY, process.env.ACCOUNT_OWNER_PRIVATE_KEY].filter(Boolean);
module.exports = { solidity: { version: '0.8.23', settings: { optimizer: { enabled: true, runs: 200 }, viaIR: true } }, networks: {
  sepolia: { url: process.env.SEPOLIA_RPC_URL || 'http://127.0.0.1:8545', accounts: keys, chainId: 11155111 },
  localBundler: { url: 'http://127.0.0.1:18545', chainId: 31337, accounts: { mnemonic: 'test test test test test test test test test test test junk' } }
}, mocha: { timeout: 120000 } };
