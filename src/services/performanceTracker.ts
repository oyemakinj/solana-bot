import fs from 'fs';
import path from 'path';
import { createObjectCsvWriter } from 'csv-writer';
import { TradeRecord, CyclePerformance, PerformanceSummary } from '../types';
import { logger } from './logger';

const LOGS_DIR = path.join(process.cwd(), 'logs');
const TRADES_CSV = path.join(LOGS_DIR, 'trades.csv');
const TRADES_JSON = path.join(LOGS_DIR, 'trades.json');
const PERFORMANCE_JSON = path.join(LOGS_DIR, 'performance.json');

export class PerformanceTracker {
    private cycles: CyclePerformance[] = [];
    private startingBalance: number = 0;

    constructor() {
        this.ensureLogsDirectory();
        this.loadExistingData();
    }

    /**
     * Ensure logs directory exists
     */
    private ensureLogsDirectory(): void {
        if (!fs.existsSync(LOGS_DIR)) {
            fs.mkdirSync(LOGS_DIR, { recursive: true });
        }
    }

    /**
     * Load existing performance data
     */
    private loadExistingData(): void {
        try {
            if (fs.existsSync(PERFORMANCE_JSON)) {
                const data = fs.readFileSync(PERFORMANCE_JSON, 'utf-8');
                const parsed = JSON.parse(data);
                this.cycles = parsed.cycles || [];
                this.startingBalance = parsed.startingBalance || 0;
            }
        } catch (error) {
            logger.warn('Could not load existing performance data, starting fresh');
        }
    }

    /**
     * Set starting balance
     */
    setStartingBalance(balance: number): void {
        if (this.startingBalance === 0) {
            this.startingBalance = balance;
        }
    }

    /**
     * Record a completed cycle
     */
    recordCycle(cycle: CyclePerformance): void {
        this.cycles.push(cycle);
        this.saveToFiles();
    }

    /**
     * Save performance data to files
     */
    private saveToFiles(): void {
        try {
            // Save to JSON
            const performanceData = {
                startingBalance: this.startingBalance,
                cycles: this.cycles,
                summary: this.getSummary(),
            };
            fs.writeFileSync(PERFORMANCE_JSON, JSON.stringify(performanceData, null, 2));

            // Save trades to JSON
            const allTrades = this.cycles.flatMap(c => c.trades);
            fs.writeFileSync(TRADES_JSON, JSON.stringify(allTrades, null, 2));

            // Save trades to CSV
            this.saveToCSV(allTrades);
        } catch (error) {
            logger.error('Failed to save performance data', error);
        }
    }

    /**
     * Save trades to CSV
     */
    private async saveToCSV(trades: TradeRecord[]): Promise<void> {
        try {
            const csvWriter = createObjectCsvWriter({
                path: TRADES_CSV,
                header: [
                    { id: 'cycleNumber', title: 'Cycle' },
                    { id: 'timestamp', title: 'Timestamp' },
                    { id: 'tokenSymbol', title: 'Token' },
                    { id: 'tokenAddress', title: 'Address' },
                    { id: 'marketCapAtPurchase', title: 'Market Cap' },
                    { id: 'buyPrice', title: 'Buy Price' },
                    { id: 'buyAmount', title: 'Buy Amount (SOL)' },
                    { id: 'buySignature', title: 'Buy Signature' },
                    { id: 'sellPrice', title: 'Sell Price' },
                    { id: 'sellAmount', title: 'Sell Amount (SOL)' },
                    { id: 'sellSignature', title: 'Sell Signature' },
                    { id: 'profitLoss', title: 'P&L (SOL)' },
                    { id: 'profitLossPercent', title: 'P&L (%)' },
                    { id: 'gasFees', title: 'Gas Fees (SOL)' },
                ],
            });

            await csvWriter.writeRecords(trades);
        } catch (error) {
            logger.error('Failed to save CSV', error);
        }
    }

    /**
     * Get performance summary
     */
    getSummary(): PerformanceSummary {
        const allTrades = this.cycles.flatMap(c => c.trades);
        const winningTrades = allTrades.filter(t => t.profitLoss > 0).length;
        const losingTrades = allTrades.filter(t => t.profitLoss < 0).length;
        const totalProfitLoss = allTrades.reduce((sum, t) => sum + t.profitLoss, 0);
        const totalGasFees = allTrades.reduce((sum, t) => sum + t.gasFees, 0);

        const currentBalance = this.cycles.length > 0
            ? this.cycles[this.cycles.length - 1].walletBalanceAfter
            : this.startingBalance;

        const totalROI = this.startingBalance > 0
            ? ((currentBalance - this.startingBalance) / this.startingBalance) * 100
            : 0;

        return {
            totalCycles: this.cycles.length,
            totalTrades: allTrades.length,
            winningTrades,
            losingTrades,
            winRate: allTrades.length > 0 ? (winningTrades / allTrades.length) * 100 : 0,
            totalProfitLoss,
            averageProfitPerCycle: this.cycles.length > 0 ? totalProfitLoss / this.cycles.length : 0,
            totalROI,
            totalGasFees,
            currentBalance,
            startingBalance: this.startingBalance,
        };
    }

    /**
     * Display real-time summary
     */
    displaySummary(): void {
        const summary = this.getSummary();

        logger.info('\n' + '='.repeat(60));
        logger.info('📈 PERFORMANCE SUMMARY');
        logger.info('='.repeat(60));
        logger.info(`Total Cycles: ${summary.totalCycles}`);
        logger.info(`Total Trades: ${summary.totalTrades}`);
        logger.info(`Win Rate: ${summary.winRate.toFixed(2)}% (${summary.winningTrades}W / ${summary.losingTrades}L)`);
        logger.info(`Total P&L: ${summary.totalProfitLoss.toFixed(6)} SOL`);
        logger.info(`Average P&L per Cycle: ${summary.averageProfitPerCycle.toFixed(6)} SOL`);
        logger.info(`Total ROI: ${summary.totalROI.toFixed(2)}%`);
        logger.info(`Total Gas Fees: ${summary.totalGasFees.toFixed(6)} SOL`);
        logger.info(`Starting Balance: ${summary.startingBalance.toFixed(6)} SOL`);
        logger.info(`Current Balance: ${summary.currentBalance.toFixed(6)} SOL`);
        logger.info('='.repeat(60) + '\n');
    }

    /**
     * Export summary to console
     */
    logCycleSummary(cycle: CyclePerformance): void {
        logger.info('\n📊 Cycle Summary:');
        logger.info(`  Tokens Traded: ${cycle.trades.length}`);
        logger.info(`  Total P&L: ${cycle.totalProfitLoss.toFixed(6)} SOL`);
        logger.info(`  Total Gas Fees: ${cycle.totalGasFees.toFixed(6)} SOL`);
        logger.info(`  Wallet Balance: ${cycle.walletBalanceAfter.toFixed(6)} SOL`);

        cycle.trades.forEach((trade, index) => {
            const emoji = trade.profitLoss >= 0 ? '✅' : '❌';
            logger.info(`  ${emoji} ${trade.tokenSymbol}: ${trade.profitLoss.toFixed(6)} SOL (${trade.profitLossPercent.toFixed(2)}%)`);
        });
    }
}

// Export singleton instance
export const performanceTracker = new PerformanceTracker();
