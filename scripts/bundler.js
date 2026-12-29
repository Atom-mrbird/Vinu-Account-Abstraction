const { ethers } = require('hardhat');
const { pack128 } = require('./lib');
const q = x => ethers.toQuantity(x);
const margin = x => (BigInt(x) * 120n + 99n) / 100n;

// Deliberately never include the endpoint, payload, or server error text in errors.
async function rpc(url, method, params) {
  let response, payload;
  try {
    response = await fetch(url, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}), signal:AbortSignal.timeout(30000)});
    payload = await response.json();
  } catch { throw Error(`Bundler ${method}: network or JSON error`); }
  if (!response.ok || payload.error || !('result' in payload)) {
    const reason = String(payload.error?.message || 'RPC error').replace(/https?:\/\/[^\s)"']+/g,'[RPC]').replace(/0x[0-9a-fA-F]{64,}/g,'[redacted]').slice(0,300);
    throw Error(`Bundler ${method}: rejected (code ${Number(payload.error?.code || response.status)}): ${reason}`);
  }
  return payload.result;
}
function packed(op) {
  return {sender:op.sender, nonce:BigInt(op.nonce), initCode:'0x', callData:op.callData,
    accountGasLimits:pack128(op.verificationGasLimit,op.callGasLimit), preVerificationGas:BigInt(op.preVerificationGas),
    gasFees:pack128(op.maxPriorityFeePerGas,op.maxFeePerGas),
    paymasterAndData:ethers.solidityPacked(['address','uint128','uint128','bytes'],[op.paymaster,op.paymasterVerificationGasLimit,op.paymasterPostOpGasLimit,op.paymasterData]), signature:op.signature};
}
async function sendBundled({url, ep, account, paymaster, owner, calls}) {
  if (!url || !calls.length) throw Error('Bundler URL and calls are required');
  const network = await ethers.provider.getNetwork();
  const chainId = BigInt(await rpc(url,'eth_chainId',[]));
  if (chainId !== network.chainId) throw Error('Bundler and node chain IDs differ');
  const entrypoint = await ep.getAddress();
  const supported = await rpc(url,'eth_supportedEntryPoints',[]);
  if (!supported.some(a => a.toLowerCase() === entrypoint.toLowerCase())) throw Error('Bundler does not support this EntryPoint');
  const targets = calls.map(c=>c.target), values = calls.map(c=>c.value ?? 0n), data = calls.map(c=>c.data);
  const method = calls.length === 1 ? 'execute' : 'executeBatch';
  const args = calls.length === 1 ? [targets[0], values[0], data[0]] : [targets, values, data];
  const fee = await ethers.provider.getFeeData();
  let tip = fee.maxPriorityFeePerGas ?? ethers.parseUnits('1','gwei');
  let maxFee = fee.maxFeePerGas && fee.maxFeePerGas >= tip ? fee.maxFeePerGas : tip * 2n;
  // Optional provider-specific floor: some bundlers enforce a higher minimum than the chain node.
  // Other providers can reject this method; the standard chain fee remains the fallback.
  try {
    const suggested = (await rpc(url,'pimlico_getUserOperationGasPrice',[])).standard;
    const suggestedTip = margin(suggested.maxPriorityFeePerGas);
    const suggestedFee = margin(suggested.maxFeePerGas);
    if (suggestedTip > tip) tip = suggestedTip;
    if (suggestedFee > maxFee) maxFee = suggestedFee;
    if (tip > maxFee) maxFee = tip;
  } catch { /* optional method is not universally supported */ }
  const op = {sender:await account.getAddress(),nonce:q(await ep.getNonce(await account.getAddress(),0)),
    callData:account.interface.encodeFunctionData(method,args),callGasLimit:q(300000), verificationGasLimit:q(300000),preVerificationGas:q(100000),
    maxFeePerGas:q(maxFee),maxPriorityFeePerGas:q(tip),paymaster:await paymaster.getAddress(),paymasterVerificationGasLimit:q(250000),
    paymasterPostOpGasLimit:q(0),paymasterData:'0x',signature:'0x'+'ff'.repeat(65)};
  const estimate = await rpc(url,'eth_estimateUserOperationGas',[op,entrypoint]);
  for (const field of ['callGasLimit','verificationGasLimit','preVerificationGas','paymasterVerificationGasLimit']) {
    if (estimate[field] == null || BigInt(estimate[field]) <= 0n) throw Error(`Bundler did not estimate ${field}`);
    op[field] = q(margin(estimate[field]));
  }
  const hash = await ep.getUserOpHash(packed(op));
  op.signature = await owner.signMessage(ethers.getBytes(hash));
  const returned = await rpc(url,'eth_sendUserOperation',[op,entrypoint]);
  if (returned.toLowerCase() !== hash.toLowerCase()) throw Error('Bundler returned a different UserOperation hash');
  let receipt;
  for (let i=0; i<36; i++) {
    receipt = await rpc(url,'eth_getUserOperationReceipt',[hash]);
    if (receipt) break;
    await new Promise(resolve=>setTimeout(resolve,5000));
  }
  if (!receipt) throw Error('Bundler receipt timeout');
  if (!receipt.success || receipt.sender.toLowerCase() !== op.sender.toLowerCase() || receipt.paymaster?.toLowerCase() !== op.paymaster.toLowerCase() || !receipt.receipt?.transactionHash) throw Error('Bundled UserOperation failed or receipt mismatched');
  return {hash, op, estimate, receipt};
}
module.exports = { rpc, packed, sendBundled };
