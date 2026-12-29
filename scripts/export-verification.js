const { artifacts, ethers } = require('hardhat');
const fs = require('fs');
async function main() {
  const source = process.env.DEPLOYMENT_FILE || (fs.existsSync('deployments/sepolia.json') ? 'deployments/sepolia.json' : 'evidence/sepolia.json');
  const v = JSON.parse(fs.readFileSync(source));
  if (v.chainId !== 11155111) throw Error('Expected Sepolia deployment');
  fs.mkdirSync('verification',{recursive:true});
  const abi = ethers.AbiCoder.defaultAbiCoder();
  const jobs = [
    ['SimpleAccount','contracts/SimpleAccount.sol:SimpleAccount',v.account,abi.encode(['address','address'],[v.entryPoint,v.owner])],
    ['SponsorPaymaster','contracts/SponsorPaymaster.sol:SponsorPaymaster',v.paymaster,abi.encode(['address','uint256','uint256'],[v.entryPoint,ethers.parseEther('0.05'),ethers.parseEther('0.1')])],
    ['TestToken','contracts/TestToken.sol:TestToken',v.token,'0x']
  ];
  const summary=[];
  for(const [name,fqn,contractAddress,args] of jobs){
    const info=await artifacts.getBuildInfo(fqn); if(!info)throw Error(`Missing build info for ${name}`);
    const input=`verification/${name}.standard-input.json`;
    fs.writeFileSync(input,JSON.stringify(info.input,null,2)+'\n');
    summary.push({name,contractAddress,fullyQualifiedName:fqn,compilerVersion:info.solcLongVersion,input,constructorArguments:args});
  }
  fs.writeFileSync('verification/contracts.json',JSON.stringify(summary,null,2)+'\n');
  console.log('Prepared compiler input and public constructor parameters; verification is NOT complete.');
}
main().catch(e=>{console.error('Verification export failed:',e.message);process.exitCode=1});
