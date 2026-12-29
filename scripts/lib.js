const { ethers } = require('hardhat');
const fs = require('fs');
const path = require('path');
const pack128 = (high, low) => ethers.toBeHex((BigInt(high) << 128n) | BigInt(low), 32);
const address = async c => c.getAddress();
async function deploy(entryPointAddress) {
  const [sponsor, owner] = await ethers.getSigners();
  if (!sponsor || !owner || sponsor.address.toLowerCase() === owner.address.toLowerCase()) throw Error('Separate sponsor and account owner signers are required');
  let ep;
  if (entryPointAddress) {
    if ((await ethers.provider.getCode(entryPointAddress)) === '0x') throw Error('EntryPoint address has no code');
    ep = await ethers.getContractAt('EntryPoint', entryPointAddress);
  } else {
    ep = await (await ethers.getContractFactory('EntryPoint')).deploy(); await ep.waitForDeployment();
  }
  const account = await (await ethers.getContractFactory('SimpleAccount')).deploy(await address(ep), owner.address); await account.waitForDeployment();
  const paymaster = await (await ethers.getContractFactory('SponsorPaymaster')).deploy(await address(ep), ethers.parseEther('0.05'), ethers.parseEther('0.1')); await paymaster.waitForDeployment();
  const token = await (await ethers.getContractFactory('TestToken')).deploy(); await token.waitForDeployment();
  await (await paymaster.setAllowedAccount(await address(account), true)).wait();
  await (await paymaster.deposit({ value: ethers.parseEther('0.001') })).wait();
  // Stateful paymasters need a stake for standard bundler validation rules.
  // Individual bundlers may require a higher stake than this test-only default.
  await (await paymaster.addStake(86400, { value: ethers.parseEther('0.001') })).wait();
  await (await token.mint(await address(account), ethers.parseUnits('1000', 18))).wait();
  return { sponsor, owner, ep, account, paymaster, token };
}
async function makeOp({ep, account, paymaster, signer, calls}) {
  const targets = calls.map(c => c.target), values = calls.map(c => c.value ?? 0n), data = calls.map(c => c.data);
  if (!calls.length) throw Error('At least one call is required');
  // Estimate the actual account execution from its authorized owner; keep 25% + fixed safety.
  const method = calls.length === 1 ? 'execute' : 'executeBatch';
  const args = calls.length === 1 ? [targets[0], values[0], data[0]] : [targets, values, data];
  const estimate = await account.connect(signer)[method].estimateGas(...args);
  const callGas = estimate * 125n / 100n + 12000n;
  const callData = account.interface.encodeFunctionData(method, args);
  const fee = await ethers.provider.getFeeData();
  const priority = fee.maxPriorityFeePerGas ?? ethers.parseUnits('1', 'gwei');
  const maxFee = fee.maxFeePerGas && fee.maxFeePerGas >= priority ? fee.maxFeePerGas : priority * 2n;
  const paymasterAndData = ethers.solidityPacked(['address','uint128','uint128'], [await address(paymaster), 100000n, 0n]);
  const op = { sender: await address(account), nonce: await ep.getNonce(await address(account), 0), initCode:'0x', callData,
    accountGasLimits: pack128(150000n, callGas), preVerificationGas: 0n, gasFees: pack128(priority, maxFee), paymasterAndData, signature: '0x' + 'ff'.repeat(65) };
  // Conservative single-op fixed overhead plus exact calldata byte prices, rounded up.
  const encoded = ethers.AbiCoder.defaultAbiCoder().encode(['tuple(address,uint256,bytes,bytes,bytes32,uint256,bytes32,bytes,bytes)'], [Object.values(op)]);
  const bytes = ethers.getBytes(encoded); let calldataCost = 0n;
  for (const b of bytes) calldataCost += b === 0 ? 4n : 16n;
  op.preVerificationGas = 50000n + calldataCost;
  const hash = await ep.getUserOpHash(op);
  op.signature = await signer.signMessage(ethers.getBytes(hash));
  return { op, estimate, callGas, priority, maxFee };
}
async function sendOp({ep, account, paymaster, signer, calls, beneficiary}) {
  const prepared = await makeOp({ep, account, paymaster, signer, calls});
  // The bundler transaction is also estimated by the provider. It does not alter signed limits.
  const txEstimate = await ep.handleOps.estimateGas([prepared.op], beneficiary);
  const tx = await ep.handleOps([prepared.op], beneficiary, {gasLimit: txEstimate * 120n / 100n});
  const receipt = await tx.wait();
  const event = receipt.logs.map(l => { try { return ep.interface.parseLog(l); } catch { return null; } }).find(l => l && l.name === 'UserOperationEvent');
  if (!event || !event.args.success) throw Error(`UserOperation execution failed: ${receipt.hash}`);
  return { ...prepared, txEstimate, receipt, event };
}
function saveDeployment(name, values) { const dir = path.join(process.cwd(), 'deployments'); fs.mkdirSync(dir,{recursive:true}); fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(values,null,2)+'\n'); }
module.exports = {deploy, makeOp, sendOp, address, saveDeployment, pack128};
