// One-command end-to-end demo. The default network is an ephemeral Hardhat chain.
// Sepolia is explicitly opt-in and sends transactions using only isolated test accounts.
require('dotenv').config();
const { spawnSync } = require('node:child_process');
const { ethers } = require('ethers');
const hardhat = require.resolve('hardhat/internal/cli/cli');
function run(script, network) {
  const args = [hardhat, 'run', script];
  if (network) args.push('--network', network);
  const child = spawnSync(process.execPath, args, { stdio: 'inherit', env: process.env });
  if (child.error || child.status !== 0) throw Error(`Demo step failed: ${script}`);
}
async function preflightSepolia() {
  const required = ['SEPOLIA_RPC_URL', 'BUNDLER_RPC_URL', 'ENTRY_POINT_ADDRESS', 'PRIVATE_KEY', 'ACCOUNT_OWNER_PRIVATE_KEY', 'RECIPIENT_ADDRESS'];
  if (required.some(k => !process.env[k])) throw Error('Configure isolated Sepolia test accounts, RPC URLs, EntryPoint and recipient in .env');
  let sponsor, owner, recipient, ep;
  try {
    sponsor = new ethers.Wallet(process.env.PRIVATE_KEY).address;
    owner = new ethers.Wallet(process.env.ACCOUNT_OWNER_PRIVATE_KEY).address;
    recipient = ethers.getAddress(process.env.RECIPIENT_ADDRESS);
    ep = ethers.getAddress(process.env.ENTRY_POINT_ADDRESS);
  } catch { throw Error('Invalid Sepolia test account configuration'); }
  if (new Set([sponsor.toLowerCase(), owner.toLowerCase(), recipient.toLowerCase()]).size !== 3 || recipient === ethers.ZeroAddress || ep === ethers.ZeroAddress) throw Error('Sponsor, owner, and nonzero recipient must be distinct');
  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL);
  const bundler = new ethers.JsonRpcProvider(process.env.BUNDLER_RPC_URL);
  try {
    const [net, recipientCode, epCode, bundlerChain, supported] = await Promise.all([
      provider.getNetwork(), provider.getCode(recipient), provider.getCode(ep),
      bundler.send('eth_chainId', []), bundler.send('eth_supportedEntryPoints', [])
    ]);
    if (net.chainId !== 11155111n || BigInt(bundlerChain) !== 11155111n || recipientCode !== '0x' || epCode === '0x' ||
        !Array.isArray(supported) || !supported.some(x => typeof x === 'string' && x.toLowerCase() === ep.toLowerCase())) throw Error('invalid network or addresses');
  } catch { throw Error('Sepolia preflight failed: check RPC networks, bundler EntryPoint support, and public addresses'); }
  finally { provider.destroy(); bundler.destroy(); }
}
async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--sepolia')) throw Error('Use no argument for local, or --sepolia for a new Sepolia test deployment');
  if (args[0] === '--sepolia') {
    await preflightSepolia();
    console.log('Sepolia test network selected: deploying, funding and sending test transactions.');
    run('scripts/deploy.js', 'sepolia');
    run('scripts/demo.js', 'sepolia');
  } else {
    console.log('Using an ephemeral local Hardhat network; no public-chain transaction will be sent.');
    run('scripts/demo.js');
  }
}
main().catch(e => { console.error('Demo failed:', e.message); process.exitCode = 1; });
