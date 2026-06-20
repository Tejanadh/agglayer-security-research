// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import "test/base/primary-chain/VaultBridgeTokenTestBase.sol";
import {MockVault} from "test/utils/mocks/MockVault.sol";
import "forge-std/console.sol";

contract VaultLossPoC is VaultBridgeTokenTestBase {
    function setUp() public {
        deployVaultBridgeTokenInfrastructure();
    }

    function test_LiquidityFreezeOnVaultLoss() public {
        // 1. Setup: Deposit 1000 assets
        uint256 depositAmount = 1000 * 10**tokenDecimals;
        deal(underlyingToken, sender, depositAmount);
        
        vm.startPrank(sender);
        IERC20(underlyingToken).approve(address(vbToken), depositAmount);
        vbToken.deposit(depositAmount, sender);
        vm.stopPrank();

        // Check internal state
        uint256 reserved = vbToken.reservedAssets();
        uint256 staked = vbToken.stakedAssets();
        console.log("Initial Reserved:", reserved);
        console.log("Initial Staked:", staked);

        // 2. Simulate a Vault Loss
        // The default slippage is 1% (YIELD_VAULT_ALLOWED_SLIPPAGE = 1e16)
        // We simulate a 2% loss in the vault assets.
        // In MockVault, slippage is added to previewWithdraw and withdraw returns.
        // To simulate a loss in a real vault, convertToAssets(shares) would return less than shares.
        // In this MockVault, we can simulate loss by making it return MORE shares for a given amount of assets, 
        // or just making the solvency check fail.
        
        // Let's look at the solvency check in VaultBridgeToken.sol:
        // Math.mulDiv(originalTotalSupply + originalUncollectedYield - originalReservedAssets, burnedYieldVaultShares, assets) 
        // <= Math.mulDiv(yieldVaultSharesBalanceBefore, 1e18 + $.yieldVaultMaximumSlippagePercentage, 1e18)

        // If the vault share price drops (loss), burnedYieldVaultShares for a given 'assets' increases.
        // We can simulate this by telling the MockVault to have "slippage" that is negative or large.
        // Actually, MockVault's withdraw(amount) returns amount + slippageAmount and previewWithdraw(amount) returns amount + slippageAmount.
        // This means it takes MORE shares to get 'amount' assets. 
        // If slippageAmount > assets * yieldVaultMaximumSlippagePercentage / 1e18, it reverts.

        uint256 lossAmount = (staked * 2) / 100; // 2% loss
        yieldVault.setSlippage(true, lossAmount);
        
        console.log("Simulating 2% loss in vault (slippageAmount = %s)", lossAmount);
        console.log("Allowed slippage: 1%");

        // 3. Attempt to withdraw
        // Since reserved assets are small (10% by default), a large withdrawal will hit the yield vault.
        // reserved = 100, staked = 900.
        // We want to pull 400 assets from the vault.
        uint256 pullFromVault = 400 * 10**tokenDecimals;
        uint256 withdrawAmount = reserved + pullFromVault; 
        
        vm.startPrank(sender);
        // ExcessiveYieldVaultSharesBurned(burnedShares, assets)
        // assets requested from vault = pullFromVault (400)
        // burnedShares = assets + lossAmount (400 + 18) = 418
        vm.expectRevert(abi.encodeWithSignature("ExcessiveYieldVaultSharesBurned(uint256,uint256)", pullFromVault + lossAmount, pullFromVault));
        vbToken.withdraw(withdrawAmount, sender, sender);
        vm.stopPrank();

        console.log("Withdrawal reverted as expected due to strict solvency check.");
        
        // 4. Show that even smaller withdrawals that exceed the reserve fail
        uint256 smallWithdraw = reserved + 1;
        vm.startPrank(sender);
        vm.expectRevert(); // Should revert because it needs to pull 1 unit from vault
        vbToken.withdraw(smallWithdraw, sender, sender);
        vm.stopPrank();
        
        console.log("Funds exceeding the 10%% reserve are now FROZEN.");
    }
}
