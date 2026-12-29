const { ethers } = require('hardhat');
const fs = require('fs');
async function main() {
  const recorded=JSON.parse(fs.readFileSync(process.env.EVIDENCE_FILE || 'evidence/sepolia.json'));
  const d=recorded;
  const demo={...recorded,estimate:recorded.bundlerEstimate};
  if (d.chainId!==11155111 || Number((await ethers.provider.getNetwork()).chainId)!==11155111) throw Error('Sepolia chain mismatch');
  const tx=await ethers.provider.getTransactionReceipt(demo.transactionHash);
  if (!tx || tx.status!==1 || tx.to.toLowerCase()!==d.entryPoint.toLowerCase()) throw Error('Missing/failed EntryPoint transaction');
  const ep=await ethers.getContractAt('EntryPoint',d.entryPoint);
  const token=await ethers.getContractAt('TestToken',d.token);
  const logs=tx.logs.map(l=>{try{return {address:l.address,event:ep.interface.parseLog(l)}}catch{return null}}).filter(Boolean);
  const ev=logs.find(l=>l.address.toLowerCase()===d.entryPoint.toLowerCase() && l.event?.name==='UserOperationEvent' && l.event.args.userOpHash.toLowerCase()===demo.userOpHash.toLowerCase())?.event;
  if (!ev || !ev.args.success || ev.args.sender.toLowerCase()!==d.account.toLowerCase() || ev.args.paymaster.toLowerCase()!==d.paymaster.toLowerCase()) throw Error('UserOperationEvent mismatch');
  const transfers=tx.logs.filter(l=>l.address.toLowerCase()===d.token.toLowerCase()).map(l=>{try{return token.interface.parseLog(l)}catch{return null}}).filter(e=>e?.name==='Transfer');
  if (transfers.length!==2 || transfers.some(e=>e.args.from.toLowerCase()!==d.account.toLowerCase() || e.args.to.toLowerCase()!==demo.recipient.toLowerCase() || e.args.value!==ethers.parseEther('10'))) throw Error('Transfer logs mismatch');
  const before=tx.blockNumber-1, after=tx.blockNumber;
  const [depBefore,depAfter,ethBefore,ethAfter,tokenBefore,tokenAfter]=await Promise.all([
    ep.balanceOf(d.paymaster,{blockTag:before}),ep.balanceOf(d.paymaster,{blockTag:after}),
    ethers.provider.getBalance(d.account,before),ethers.provider.getBalance(d.account,after),
    token.balanceOf(demo.recipient,{blockTag:before}),token.balanceOf(demo.recipient,{blockTag:after})]);
  if(depBefore-depAfter!==ev.args.actualGasCost || ethBefore!==ethAfter || tokenAfter-tokenBefore!==ethers.parseEther('20')) throw Error('Historical balance mismatch');
  const proof={chainId:d.chainId,blockNumber:tx.blockNumber,transactionHash:tx.hash,userOpHash:ev.args.userOpHash,entryPoint:d.entryPoint,account:d.account,owner:d.owner,sponsor:d.sponsor,paymaster:d.paymaster,token:d.token,recipient:demo.recipient,transfers:transfers.map(e=>({from:e.args.from,to:e.args.to,valueWei:e.args.value.toString()})),actualGasCostWei:ev.args.actualGasCost.toString(),depositBeforeWei:depBefore.toString(),depositAfterWei:depAfter.toString(),accountEthBeforeWei:ethBefore.toString(),accountEthAfterWei:ethAfter.toString(),recipientBeforeWei:tokenBefore.toString(),recipientAfterWei:tokenAfter.toString(),bundlerEstimate:demo.estimate};
  for (const key of ['blockNumber','actualGasCostWei','depositBeforeWei','depositAfterWei','accountEthBeforeWei','accountEthAfterWei','recipientBeforeWei','recipientAfterWei']) {
    if (String(proof[key]) !== String(recorded[key])) throw Error(`Recorded evidence mismatch: ${key}`);
  }
  console.log(JSON.stringify(proof,null,2));
}
main().catch(e=>{const m=String(e.shortMessage||e.message).replace(/https?:\/\/[^\s)"']+/g,'[RPC]');console.error('Evidence validation failed:',m);process.exitCode=1});
