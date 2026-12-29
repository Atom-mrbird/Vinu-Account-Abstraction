const { expect } = require('chai');
const { ethers } = require('hardhat');
const http = require('node:http');
const { deploy, makeOp, sendOp } = require('../scripts/lib');
const {sendBundled, packed} = require('../scripts/bundler');
async function rejects(fn, message) { let error; try { await fn(); } catch (e) { error=e; } expect(error, 'expected failure').to.exist; if (message) expect(String(error)).to.include(message); }
describe('ERC-4337 sponsorship', function () {
  let d, sponsor, owner, other, b, c, calls;
  beforeEach(async function () {
    d = await deploy(); [sponsor, owner, other, b, c] = await ethers.getSigners();
    calls = [b,c].map(w => ({target:d.token.target,data:d.token.interface.encodeFunctionData('transfer',[w.address,ethers.parseEther('10')])}));
  });
  it('sponsors two transfers in one UserOperation with independent owner and sponsor', async function () {
    expect(owner.address).not.to.equal(sponsor.address);
    const old = await d.ep.balanceOf(d.paymaster.target), accountEth = await ethers.provider.getBalance(d.account.target);
    const r = await sendOp({...d,signer:owner,calls,beneficiary:sponsor.address});
    expect(await d.token.balanceOf(b.address)).to.equal(ethers.parseEther('10'));
    expect(await d.token.balanceOf(c.address)).to.equal(ethers.parseEther('10'));
    expect(old - await d.ep.balanceOf(d.paymaster.target)).to.equal(r.event.args.actualGasCost);
    expect(await ethers.provider.getBalance(d.account.target)).to.equal(accountEth);
    expect(r.event.args.paymaster).to.equal(d.paymaster.target);
    expect(r.event.args.success).to.equal(true);
    expect(r.callGas > r.estimate).to.equal(true);
  });
  it('sponsors a single transfer through execute', async function () {
    const result = await sendOp({...d,signer:owner,calls:[calls[0]],beneficiary:sponsor.address});
    expect(d.account.interface.parseTransaction({data:result.op.callData}).name).to.equal('execute');
    expect(await d.token.balanceOf(b.address)).to.equal(ethers.parseEther('10'));
    expect(result.event.args.success).to.equal(true);
  });
  it('rejects unauthorized execution and paymaster administration', async function () {
    await rejects(() => d.account.connect(other).execute(d.token.target,0,'0x'), 'unauthorized');
    await rejects(() => d.paymaster.connect(other).setAllowedAccount(other.address,true));
    await rejects(() => d.paymaster.connect(other).withdrawTo(other.address,1));
    await rejects(() => d.paymaster.connect(other).setBudget(1));
  });
  it('rejects a different signer', async function () {
    const {op} = await makeOp({...d,signer:owner,calls});
    op.signature = await other.signMessage(ethers.getBytes(await d.ep.getUserOpHash(op)));
    await rejects(() => d.ep.handleOps([op], sponsor.address), 'AA24');
  });
  it('rejects replay and an unapproved account', async function () {
    const {op} = await makeOp({...d,signer:owner,calls});
    await (await d.ep.handleOps([op],sponsor.address)).wait();
    await rejects(() => d.ep.handleOps([op],sponsor.address), 'AA25');
    await (await d.paymaster.setAllowedAccount(d.account.target,false)).wait();
    const fresh = await makeOp({...d,signer:owner,calls});
    await rejects(() => d.ep.handleOps([fresh.op],sponsor.address), 'AA33');
  });
  it('rejects insufficient deposit and per-operation cost above the cap', async function () {
    await (await d.paymaster.setMaxCostPerOp(1)).wait();
    let fresh = await makeOp({...d,signer:owner,calls});
    await rejects(() => d.ep.handleOps([fresh.op],sponsor.address), 'AA33');
    await (await d.paymaster.setMaxCostPerOp(ethers.parseEther('0.05'))).wait();
    await (await d.paymaster.withdrawTo(sponsor.address,await d.ep.balanceOf(d.paymaster.target))).wait();
    fresh = await makeOp({...d,signer:owner,calls});
    await rejects(() => d.ep.handleOps([fresh.op],sponsor.address), 'AA31');
  });
  it('enforces cumulative conservative spending budget', async function () {
    await sendOp({...d,signer:owner,calls,beneficiary:sponsor.address});
    const reserved = await d.paymaster.reserved(); expect(reserved>0n).to.equal(true);
    await (await d.paymaster.setBudget(reserved)).wait();
    const fresh = await makeOp({...d,signer:owner,calls});
    await rejects(()=>d.ep.handleOps([fresh.op],sponsor.address),'AA33');
    await rejects(()=>d.paymaster.setBudget(reserved-1n),'below reserved');
    expect(await d.paymaster.reserved()).to.equal(reserved);
  });
  it('rejects invalid batch lengths', async function () { await rejects(() => d.account.connect(owner).executeBatch([b.address],[],['0x']), 'invalid batch'); });
  it('rolls back a failed batch while charging and reserving sponsor gas', async function () {
    const bad = [calls[0],{target:d.token.target,data:d.token.interface.encodeFunctionData('transfer',[c.address,ethers.parseEther('2000')])}];
    const {op} = await makeOp({...d,signer:owner,calls});
    op.callData = d.account.interface.encodeFunctionData('executeBatch',[bad.map(x=>x.target),[0,0],bad.map(x=>x.data)]);
    op.signature = await owner.signMessage(ethers.getBytes(await d.ep.getUserOpHash(op)));
    const before = await d.ep.balanceOf(d.paymaster.target);
    const receipt = await (await d.ep.handleOps([op],sponsor.address)).wait();
    const ev = receipt.logs.map(l=>{try{return d.ep.interface.parseLog(l)}catch{return null}}).find(x=>x?.name==='UserOperationEvent');
    expect(ev.args.success).to.equal(false); expect(await d.token.balanceOf(b.address)).to.equal(0n);
    expect((await d.ep.balanceOf(d.paymaster.target)) < before).to.equal(true);
    expect(await d.paymaster.reserved()>0n).to.equal(true);
  });
  it('uses standard bundler RPC fields and signs the estimated limits (mock RPC)', async function () {
    let sent, opReceipt; const methods=[];
    const server = http.createServer(async (req,res)=>{
      try {
        let body=''; for await(const chunk of req) body+=chunk;
        const {id,method,params}=JSON.parse(body); methods.push(method); let result;
        if(method==='eth_chainId') result=ethers.toQuantity((await ethers.provider.getNetwork()).chainId);
        else if(method==='eth_supportedEntryPoints') result=[d.ep.target];
        else if(method==='pimlico_getUserOperationGasPrice') result={standard:{maxFeePerGas:'0x1',maxPriorityFeePerGas:'0x1'}};
        else if(method==='eth_estimateUserOperationGas') result={callGasLimit:'0x30d40',verificationGasLimit:'0x30d40',preVerificationGas:'0x11170',paymasterVerificationGasLimit:'0x30d40'};
        else if(method==='eth_sendUserOperation') {
          sent=params[0]; const p=packed(sent); const hash=await d.ep.getUserOpHash(p);
          const tx=await (await d.ep.handleOps([p],sponsor.address)).wait();
          const ev=tx.logs.map(l=>{try{return d.ep.interface.parseLog(l)}catch{return null}}).find(x=>x?.name==='UserOperationEvent');
          opReceipt={success:ev.args.success,sender:sent.sender,paymaster:sent.paymaster,actualGasCost:ethers.toQuantity(ev.args.actualGasCost),receipt:{transactionHash:tx.hash}}; result=hash;
        } else if(method==='eth_getUserOperationReceipt') result=opReceipt;
        else throw Error('unexpected method');
        res.end(JSON.stringify({jsonrpc:'2.0',id,result}));
      } catch(e) {res.end(JSON.stringify({jsonrpc:'2.0',id:1,error:{code:-32000,message:'mock failure'}}));}
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    try {
      const r=await sendBundled({url:`http://127.0.0.1:${server.address().port}`,...d,calls});
      expect(methods).to.deep.equal(['eth_chainId','eth_supportedEntryPoints','pimlico_getUserOperationGasPrice','eth_estimateUserOperationGas','eth_sendUserOperation','eth_getUserOperationReceipt']);
      expect(BigInt(sent.callGasLimit)).to.equal(240000n); expect(r.receipt.success).to.equal(true);
      expect(await d.token.balanceOf(b.address)).to.equal(ethers.parseEther('10'));
    } finally { await new Promise(resolve=>server.close(resolve)); }
  });
});
