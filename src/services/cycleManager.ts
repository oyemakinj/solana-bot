import { dexScreenerAPI } from '../api/dexscreener';
import { tokenFilter } from './tokenFilter';
import { walletService } from './wallet';
import { traderService } from './trader';
import { blacklistManager } from './blacklist';
import { performanceTracker } from './performanceTracker';
import { config } from '../config/config';
import { logger, logCycleStart, logCycleEnd, logTokenSelection, logError } from './logger';
import { SelectedToken, TradeRecord, CyclePerformance } from '../types';

export class CycleManager {
    private cycleNumber: number = 0;
    private isRunning: boolean = false;
    private intervalId: NodeJS.Timeout | null = null;
    private isShuttingDown: boolean = false;

    /**
     * Start the trading bot
     */
    async start(): Promise<void> {
        if (this.isRunning) {
            logger.warn('Bot is already running');
            return;
        }

        this.isRunning = true;
        logger.info('🚀 Starting Solana Trading Bot...\n');

        // Display initial wallet info
        await walletService.displayInfo();

        // Set starting balance for performance tracking
        const startingBalance = await walletService.getBalance();
        performanceTracker.setStartingBalance(startingBalance);

        // Run first cycle immediately
        await this.runCycle();

        // Schedule subsequent cycles
        const intervalMs = config.cycleIntervalMinutes * 60 * 1000;
        logger.info(`\n⏰ Scheduling cycles every ${config.cycleIntervalMinutes} minutes\n`);

        this.intervalId = setInterval(async () => {
            if (!this.isShuttingDown) {
                await this.runCycle();
            }
        }, intervalMs);
    }

    /**
     * Run a single trading cycle
     */
    async runCycle(): Promise<void> {
        this.cycleNumber++;
        logCycleStart(this.cycleNumber);

        try {
            // Step 1: Fetch newly launched tokens
            logger.info('📡 Fetching newly launched tokens...');
            const newTokens = await dexScreenerAPI.fetchNewlyLaunchedTokens(60);

            if (newTokens.length === 0) {
                logger.warn('⚠️  No new tokens found. Skipping cycle.');
                return;
            }

            // Step 2: Filter and rank tokens
            const selectedTokens = tokenFilter.filterAndRankTokens(newTokens);

            if (selectedTokens.length === 0) {
                logger.warn('⚠️  No tokens passed filters. Skipping cycle.');
                return;
            }

            logTokenSelection(selectedTokens);

            // Step 3: Verify wallet balance
            const positionSize = await walletService.calculatePositionSize();
            const requiredBalance = positionSize * selectedTokens.length;

            const hasBalance = await walletService.verifyBalance(requiredBalance);
            if (!hasBalance) {
                logger.warn('⚠️  Insufficient balance. Skipping cycle.');
                return;
            }

            // Step 4: Execute buy orders
            const buyResults = await traderService.executeBuyOrders(selectedTokens, positionSize);

            // Step 5: Execute sell orders after delay
            const sellResults = await traderService.executeSellOrders(
                selectedTokens,
                buyResults,
                config.sellDelaySeconds
            );

            // Step 6: Calculate P&L and record performance
            const trades = this.calculateTrades(selectedTokens, buyResults, sellResults);
            const totalProfitLoss = trades.reduce((sum, t) => sum + t.profitLoss, 0);
            const totalGasFees = trades.reduce((sum, t) => sum + t.gasFees, 0);
            const walletBalanceAfter = await walletService.getBalance();

            const cyclePerformance: CyclePerformance = {
                cycleNumber: this.cycleNumber,
                timestamp: Date.now(),
                tokensSelected: selectedTokens,
                trades,
                totalProfitLoss,
                totalGasFees,
                walletBalanceAfter,
            };

            performanceTracker.recordCycle(cyclePerformance);
            performanceTracker.logCycleSummary(cyclePerformance);

            // Step 7: Add traded tokens to blacklist
            selectedTokens.forEach(token => {
                blacklistManager.addToBlacklist(token.tokenAddress);
            });
            blacklistManager.persist();

            // Step 8: Cleanup expired blacklist entries
            blacklistManager.cleanupExpired();

            logCycleEnd(this.cycleNumber, totalProfitLoss);

            // Display overall performance summary every 5 cycles
            if (this.cycleNumber % 5 === 0) {
                performanceTracker.displaySummary();
            }
        } catch (error) {
            logError(`Cycle #${this.cycleNumber}`, error);
            logger.warn('⚠️  Cycle failed, will retry in next interval');
        }
    }

    /**
     * Calculate trade records from buy/sell results
     */
    private calculateTrades(
        tokens: SelectedToken[],
        buyResults: Map<string, any>,
        sellResults: Map<string, any>
    ): TradeRecord[] {
        const trades: TradeRecord[] = [];

        for (const token of tokens) {
            const buyResult = buyResults.get(token.tokenAddress);
            const sellResult = sellResults.get(token.tokenAddress);

            if (!buyResult || !buyResult.success) {
                // Buy failed, skip this token
                continue;
            }

            const buyAmount = buyResult.amount;
            const buyPrice = buyResult.price;
            const sellAmount = sellResult?.success ? sellResult.amount : 0;
            const sellPrice = sellResult?.success ? sellResult.price : buyPrice;

            const profitLoss = sellAmount - buyAmount;
            const profitLossPercent = buyAmount > 0 ? (profitLoss / buyAmount) * 100 : 0;
            const gasFees = buyResult.gasFee + (sellResult?.gasFee || 0);

            const trade: TradeRecord = {
                cycleNumber: this.cycleNumber,
                timestamp: Date.now(),
                tokenAddress: token.tokenAddress,
                tokenName: token.pair.baseToken.name,
                tokenSymbol: token.tokenSymbol,
                marketCapAtPurchase: token.marketCap,
                buyPrice,
                buyAmount,
                buySignature: buyResult.signature,
                sellPrice,
                sellAmount,
                sellSignature: sellResult?.signature,
                profitLoss,
                profitLossPercent,
                gasFees,
            };

            trades.push(trade);
        }

        return trades;
    }

    /**
     * Gracefully shutdown the bot
     */
    async shutdown(): Promise<void> {
        if (this.isShuttingDown) {
            return;
        }

        this.isShuttingDown = true;
        logger.info('\n🛑 Shutting down gracefully...');

        // Stop scheduling new cycles
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }

        // Wait a moment for current cycle to complete
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Save final state
        blacklistManager.persist();
        performanceTracker.displaySummary();

        logger.info('✅ Shutdown complete');
        this.isRunning = false;
    }
}

// Export singleton instance
export const cycleManager = new CycleManager();
