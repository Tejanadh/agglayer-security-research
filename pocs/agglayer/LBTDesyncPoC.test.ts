import { expect } from 'chai';
import { ethers, upgrades } from 'hardhat';
import { mtBridgeUtils, MTBridge } from '@0xpolygonhermez/zkevm-commonjs';
import { AgglayerBridgeL2, AgglayerGERL2 } from '../typechain-types';

const { getLeafValue } = mtBridgeUtils;

describe('LBT Desync PoC', () => {
    let bridge: AgglayerBridgeL2;
    let ger: AgglayerGERL2;
    let deployer: any;
    let bridgeManager: any;
    let emergencyPauser: any;
    let globalExitRootRemover: any;
    let unpauser: any;
    let proxiedTokensManager: any;

    before(async () => {
        [deployer, bridgeManager, emergencyPauser, globalExitRootRemover, unpauser, proxiedTokensManager] = await ethers.getSigners();

        const BridgeFactory = await ethers.getContractFactory('AgglayerBridgeL2');
        bridge = (await upgrades.deployProxy(BridgeFactory, [], {
            initializer: false,
            unsafeAllow: ['constructor', 'missing-initializer', 'missing-initializer-call'],
        })) as unknown as AgglayerBridgeL2;

        const GERFactory = await ethers.getContractFactory('AgglayerGERL2');
        ger = (await upgrades.deployProxy(
            GERFactory,
            [],
            {
                initializer: false,
                constructorArgs: [bridge.target],
                unsafeAllow: ['constructor', 'missing-initializer', 'state-variable-immutable'],
            },
        )) as unknown as AgglayerGERL2;

        await bridge.initialize(
            100,
            ethers.ZeroAddress,
            0,
            ger.target,
            ethers.ZeroAddress,
            "0x",
            bridgeManager.address,
            ethers.ZeroAddress,
            false,
            emergencyPauser.address,
            unpauser.address,
            proxiedTokensManager.address
        );

        await ger.initialize(unpauser.address, globalExitRootRemover.address);
    });

    it('PoC: backwardLET permanently burns Local Balance Tree capacity', async () => {
        const originNetwork = 0; // Mainnet
        const tokenAddress = ethers.ZeroAddress; // ETH
        const amount = ethers.parseEther("100");

        await bridge.connect(emergencyPauser).activateEmergencyState();
        await bridge.connect(globalExitRootRemover).setLocalBalanceTree(
            [originNetwork], [tokenAddress], [ethers.parseEther("1000")]
        );
        await bridge.connect(unpauser).deactivateEmergencyState();

        const tokenHash = ethers.solidityPackedKeccak256(["uint32", "address"], [originNetwork, tokenAddress]);
        const initialLbt = await bridge.localBalanceTree(tokenHash);
        expect(initialLbt).to.equal(ethers.parseEther("1000"));

        const destinationNetwork = 1;
        const metadata = "0x";

        // bridgeMessage uses networkID as originNetwork and msg.sender as originAddress
        const leafValue = getLeafValue(
            1, // LEAF_TYPE_MESSAGE
            100, // networkID set in initialize()
            deployer.address, // msg.sender
            destinationNetwork,
            ethers.ZeroAddress,
            amount,
            ethers.keccak256(metadata),
        );

        await bridge.bridgeMessage(
            destinationNetwork, ethers.ZeroAddress, true, metadata, { value: amount }
        );

        const afterBridgeLbt = await bridge.localBalanceTree(tokenHash);
        expect(afterBridgeLbt).to.equal(ethers.parseEther("900"));
        expect(await bridge.depositCount()).to.equal(1n);

        // Verify our leaf matches the contract's Merkle tree
        const tree = new MTBridge(32);
        tree.add(leafValue);
        expect(await bridge.getRoot()).to.equal(tree.getRoot());

        await bridge.connect(emergencyPauser).activateEmergencyState();

        const proof = tree.getProofTreeByIndex(0);
        const emptyFrontier = Array(32).fill(ethers.ZeroHash);

        await bridge.connect(globalExitRootRemover).backwardLET(
            0, emptyFrontier as [string, ...string[]], leafValue, proof
        );

        expect(await bridge.depositCount()).to.equal(0n);

        const finalLbt = await bridge.localBalanceTree(tokenHash);
        // Bug confirmed: LBT is still 900
        expect(finalLbt).to.equal(ethers.parseEther("900")); 
    });
});
