const { ethers, network } = require('hardhat');
const fs = require('fs');
const { deploy, sendOp, address } = require('./lib');
const { sendBundled } = require('./bundler');
async function main() {
  let d, recipient, bundlerURL;
  if (network.name === 'sepolia') {
    if (!process.env.PRIVATE_KEY || !process.env.ACCOUNT_OWNER_PRIVATE_KEY || !process.env.SEPOLIA_RPC_URL || !process.env.BUNDLER_RPC_URL || !process.env.RECIPIENT_ADDRESS) throw Error('Privately configure two test signers, RPCs, and recipient address');
    const v = JSON.parse(fs.readFileSync(process.env.DEPLOYMENT_FILE || 'deployments/sepolia.json'));
    if (v.chainId !== 11155111 || Number((await ethers.provider.getNetwork()).chainId) !== 11155111) throw Error('Only Sepolia is supported');
    const [sponsor, owner] = await ethers.getSigners();
    if (!owner || sponsor.address.toLowerCase() !== v.sponsor.toLowerCase() || owner.address.toLowerCase() !== v.owner.toLowerCase()) throw Error('Configured signers differ from deployment');
    d = {sponsor, owner, ep:await ethers.getContractAt('EntryPoint',v.entryPoint), account:await ethers.getContractAt('SimpleAccount',v.account), paymaster:await ethers.getContractAt('SponsorPaymaster',v.paymaster), token:await ethers.getContractAt('TestToken',v.token)};
    recipient = ethers.getAddress(process.env.RECIPIENT_ADDRESS); bundlerURL = process.env.BUNDLER_RPC_URL;
    if (recipient === ethers.ZeroAddress || await ethers.provider.getCode(recipient) !== '0x') throw Error('Recipient must be a nonzero EOA');
    if ([sponsor.address,owner.address,await address(d.account)].some(a=>a.toLowerCase()===recipient.toLowerCase())) throw Error('Recipient must be distinct');
  } else if (network.name === 'localBundler') {
    d = await deploy('0x0000000071727De22E5E9d8BAf0edAc6f37da032');
    recipient = (await ethers.getSigners())[2].address; bundlerURL = 'http://127.0.0.1:14337';
  } else if (network.name === 'hardhat' || network.name === 'localhost') {
    d = await deploy(); recipient = (await ethers.getSigners())[2].address;
  } else throw Error('Only local or Sepolia networks are supported');
  const amount = ethers.parseUnits('10',18), accountAddress = await address(d.account);
  const beforeDeposit = await d.ep.balanceOf(await address(d.paymaster));
  const beforeAccountEth = await ethers.provider.getBalance(accountAddress);
  const beforeTokens = await d.token.balanceOf(recipient);
  const calls = [1,2].map(()=>({target:d.token.target,data:d.token.interface.encodeFunctionData('transfer',[recipient,amount])}));
  let result;
  if (bundlerURL) {
    const r = await sendBundled({url:bundlerURL,...d,calls});
    result = {transactionHash:r.receipt.receipt.transactionHash,userOpHash:r.hash,actualGasCost:r.receipt.actualGasCost,estimate:r.estimate};
  } else {
    const r = await sendOp({...d,signer:d.owner,calls,beneficiary:d.sponsor.address});
    result = {transactionHash:r.receipt.hash,userOpHash:r.event.args.userOpHash,actualGasCost:r.event.args.actualGasCost.toString(),executionEstimate:r.estimate.toString(),callLimit:r.callGas.toString()};
  }
  const receipt = await ethers.provider.getTransactionReceipt(result.transactionHash);
  if (!receipt || receipt.status !== 1 || receipt.to.toLowerCase() !== (await address(d.ep)).toLowerCase()) throw Error('Missing or failed EntryPoint receipt');
  const event = receipt.logs.filter(log => log.address.toLowerCase() === d.ep.target.toLowerCase()).map(log => {
    try { return d.ep.interface.parseLog(log); } catch { return null; }
  }).find(log => log?.name === 'UserOperationEvent' && log.args.userOpHash.toLowerCase() === result.userOpHash.toLowerCase());
  if (!event || !event.args.success || event.args.sender.toLowerCase() !== accountAddress.toLowerCase() || event.args.paymaster.toLowerCase() !== d.paymaster.target.toLowerCase()) throw Error('UserOperation receipt event mismatch');
  const afterDeposit = await d.ep.balanceOf(await address(d.paymaster));
  const afterAccountEth = await ethers.provider.getBalance(accountAddress);
  const charge = beforeDeposit - afterDeposit;
  if (await d.token.balanceOf(recipient) !== beforeTokens+2n*amount || charge <= 0n || beforeAccountEth !== afterAccountEth) throw Error('Postcondition failed');
  if (!bundlerURL && charge !== event.args.actualGasCost) throw Error('Local paymaster charge does not match receipt');
  // Concurrent UserOperations may affect a real network's observed deposit delta.
  console.log(JSON.stringify({network:network.name,success:true,account:accountAddress,owner:d.owner.address,recipient,token:d.token.target,paymaster:d.paymaster.target,entryPoint:d.ep.target,sponsor:d.sponsor.address,...result,actualGasCost:event.args.actualGasCost.toString(),sponsorDepositBefore:beforeDeposit.toString(),sponsorDepositAfter:afterDeposit.toString(),depositDeltaWei:charge.toString(),reserved: String(await d.paymaster.reserved()),accountEthBefore:beforeAccountEth.toString(),accountEthAfter:afterAccountEth.toString()},null,2));
}
main().catch(e => { const m=String(e.shortMessage || e.message).replace(/https?:\/\/[^\s)"']+/g,'[RPC]').replace(/0x[0-9a-fA-F]{64}/g,'[redacted]'); console.error('Demo failed:', m); process.exitCode = 1; });
