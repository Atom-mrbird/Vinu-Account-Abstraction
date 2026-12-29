const { ethers, network } = require('hardhat');
const { deploy, address, saveDeployment } = require('./lib');
const { rpc } = require('./bundler');
async function main() {
  if (network.name !== 'sepolia' || Number((await ethers.provider.getNetwork()).chainId) !== 11155111) throw Error('This deployment is restricted to Sepolia');
  if (!process.env.PRIVATE_KEY || !process.env.ACCOUNT_OWNER_PRIVATE_KEY || !process.env.SEPOLIA_RPC_URL || !process.env.BUNDLER_RPC_URL || !process.env.ENTRY_POINT_ADDRESS) throw Error('Configure two distinct test signers, RPCs and the v0.7 EntryPoint privately');
  const ep = ethers.getAddress(process.env.ENTRY_POINT_ADDRESS);
  const supported = await rpc(process.env.BUNDLER_RPC_URL,'eth_supportedEntryPoints',[]);
  if (!supported.some(a => a.toLowerCase() === ep.toLowerCase()) || BigInt(await rpc(process.env.BUNDLER_RPC_URL,'eth_chainId',[])) !== 11155111n) throw Error('Bundler does not support the configured Sepolia EntryPoint');
  const [sponsor] = await ethers.getSigners();
  const fee = await ethers.provider.getFeeData();
  if (!fee.maxFeePerGas) throw Error('Sepolia gas price unavailable');
  const reserve = ethers.parseEther('0.002') + fee.maxFeePerGas * 8000000n;
  if (await ethers.provider.getBalance(sponsor.address) < reserve) throw Error('Insufficient Sepolia test ETH for deposit, stake and conservative deployment gas');
  const d = await deploy(ep);
  const values = { chainId: 11155111, sponsor:d.sponsor.address, owner:d.owner.address, entryPoint:await address(d.ep), account:await address(d.account), paymaster:await address(d.paymaster), token:await address(d.token) };
  saveDeployment('sepolia', values); console.log(JSON.stringify(values, null, 2));
}
main().catch(e => { const m=String(e.shortMessage || e.message).replace(/https?:\/\/[^\s)"']+/g,'[RPC]').replace(/0x[0-9a-fA-F]{64}/g,'[redacted]'); console.error('Deployment failed:', m); process.exitCode = 1; });
