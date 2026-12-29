const { ethers } = require('hardhat');
const fs = require('fs');
const solc = require('solc');

// Public Sepolia creation and funding transactions. No signing or transactions occur.
const creationTxs = {
  SimpleAccount: '0xd77b0dd55f11aff750e84adc520c13fd300c6f2a6041fb057a5924cf8e4aee73',
  SponsorPaymaster: '0x9aade371a91e320b1ede17d8f60568c28b965105043814c157cf1a74b56ce560',
  TestToken: '0x124c6cb5de2db41adcbdfa502f1b56125bb1c86ac7e520f9706171d1e7a03571'
};
const fundingTx = '0xb63c6a319a19a27d52210943eeccc7444b01abe38ccb8d117c64a72d14e27ca5';
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
async function main() {
  const evidence = JSON.parse(fs.readFileSync('evidence/sepolia.json'));
  const jobs = JSON.parse(fs.readFileSync('verification/contracts.json'));
  if ((await ethers.provider.getNetwork()).chainId !== 11155111n || evidence.chainId !== 11155111) throw Error('Sepolia required');
  const expectedNames = Object.keys(creationTxs).sort();
  if (JSON.stringify(jobs.map(job => job.name).sort()) !== JSON.stringify(expectedNames)) throw Error('Verification contract list mismatch');
  for (const job of jobs) {
    if (!creationTxs[job.name] || job.compilerVersion !== solc.version()) throw Error(`Compiler/version mismatch: ${job.name}`);
    const input = fs.readFileSync(job.input, 'utf8');
    const output = JSON.parse(solc.compile(input));
    const errors = (output.errors || []).filter(e => e.severity === 'error');
    if (errors.length) throw Error(`Compilation failed: ${job.name}`);
    const [source, name] = job.fullyQualifiedName.split(':');
    const compiled = output.contracts[source][name].evm.bytecode.object;
    const [tx, receipt, code] = await Promise.all([
      ethers.provider.getTransaction(creationTxs[job.name]),
      ethers.provider.getTransactionReceipt(creationTxs[job.name]),
      ethers.provider.getCode(job.contractAddress)
    ]);
    const minimalInput = fs.readFileSync(`verification/minimized/${job.name}.json`, 'utf8');
    const minimalOutput = JSON.parse(solc.compile(minimalInput));
    if ((minimalOutput.errors || []).some(e => e.severity === 'error')) throw Error(`Minimal compilation failed: ${job.name}`);
    const minimalCompiled = minimalOutput.contracts[source][name].evm.bytecode.object;
    if (minimalCompiled !== compiled) throw Error(`Minimal source creation bytecode mismatch: ${job.name}`);
    const expected = '0x' + compiled + job.constructorArguments.replace(/^0x/, '');
    if (!tx || !receipt || receipt.status !== 1 || tx.to !== null || !same(tx.from, evidence.sponsor) ||
        !same(receipt.contractAddress, job.contractAddress) || !same(tx.data, expected) || code === '0x') {
      throw Error(`Creation bytecode, arguments, address, or creator mismatch: ${job.name}`);
    }
    console.log(`${job.name}: full and minimal source creation input and constructor match ${creationTxs[job.name]}`);
  }
  const [deposit, depositReceipt] = await Promise.all([
    ethers.provider.getTransaction(fundingTx), ethers.provider.getTransactionReceipt(fundingTx)
  ]);
  const ep = await ethers.getContractAt('EntryPoint', evidence.entryPoint);
  const paymaster = await ethers.getContractAt('SponsorPaymaster', evidence.paymaster);
  const account = await ethers.getContractAt('SimpleAccount', evidence.account);
  const token = await ethers.getContractAt('TestToken', evidence.token);
  const event = depositReceipt?.logs.map(log => {
    try { return same(log.address, evidence.entryPoint) ? ep.interface.parseLog(log) : null; } catch { return null; }
  }).find(log => log?.name === 'Deposited' && same(log.args.account, evidence.paymaster));
  if (!deposit || depositReceipt?.status !== 1 || !same(deposit.from, evidence.sponsor) ||
      !same(deposit.to, evidence.paymaster) || deposit.value !== ethers.parseEther('0.001') ||
      deposit.data !== paymaster.interface.encodeFunctionData('deposit') || !event || event.args.totalDeposit !== ethers.parseEther('0.001')) {
    throw Error('Sponsor funding transaction or EntryPoint deposit event mismatch');
  }
  if (!same(await account.owner(), evidence.owner) || !same(await account.entryPoint(), evidence.entryPoint) ||
      !same(await paymaster.owner(), evidence.sponsor) || !same(await paymaster.entryPoint(), evidence.entryPoint) ||
      !same(await token.owner(), evidence.sponsor)) throw Error('Deployed owner or EntryPoint mismatch');
  console.log(`Sponsor funded paymaster deposit with 0.001 Sepolia ETH: ${fundingTx}`);
  console.log('Owner and EntryPoint getters match the published evidence.');
  console.log('These checks do not publish sources or constitute Etherscan verification.');
}
main().catch(e => { console.error('Deployment validation failed:', String(e.shortMessage || e.message).replace(/https?:\/\/[^\s)"']+/g, '[RPC]')); process.exitCode = 1; });
