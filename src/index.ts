import { cycleManager } from './services/cycleManager';
import { config, validateConfig } from './config/config';
import { logger } from './services/logger';

// Display startup banner
function displayBanner(): void {
    console.log('\n' + '='.repeat(60));
    console.log('🤖  SOLANA TRADING BOT');
    console.log('='.repeat(60));
    console.log('⚠️  HIGH RISK: This bot trades newly launched tokens');
    console.log('⚠️  You could lose 100% of your invested capital');
    console.log('='.repeat(60) + '\n');
}

// Display configuration
function displayConfig(): void {
    logger.info('⚙️  Configuration:');
    logger.info(`  RPC: ${config.rpcUrl}`);
    logger.info(`  Market Cap Range: $${config.minMarketCap} - $${config.maxMarketCap}`);
    logger.info(`  Position Size: ${config.positionSizePercent}% per token`);
    logger.info(`  Slippage Tolerance: ${config.slippageTolerance}%`);
    logger.info(`  Cycle Interval: ${config.cycleIntervalMinutes} minutes`);
    logger.info(`  Sell Delay: ${config.sellDelaySeconds} seconds`);
    logger.info(`  Blacklist Duration: ${config.blacklistDurationMinutes} minutes`);
    logger.info(`  Token Ranking Weights:`);
    logger.info(`    - Liquidity: ${(config.weightLiquidity * 100).toFixed(0)}%`);
    logger.info(`    - Volume: ${(config.weightVolume * 100).toFixed(0)}%`);
    logger.info(`    - Launch Time: ${(config.weightLaunchTime * 100).toFixed(0)}%`);

    if (config.dryRun) {
        logger.warn('  🔸 DRY RUN MODE: No real trades will be executed');
    }

    logger.info('');
}

// Main function
async function main(): Promise<void> {
    try {
        // Display banner
        displayBanner();

        // Validate configuration
        validateConfig();
        displayConfig();

        // Setup graceful shutdown handlers
        process.on('SIGINT', async () => {
            logger.info('\n\n📥 Received SIGINT signal');
            await cycleManager.shutdown();
            process.exit(0);
        });

        process.on('SIGTERM', async () => {
            logger.info('\n\n📥 Received SIGTERM signal');
            await cycleManager.shutdown();
            process.exit(0);
        });

        // Handle uncaught errors
        process.on('uncaughtException', (error) => {
            logger.error('Uncaught Exception:', error);
            process.exit(1);
        });

        process.on('unhandledRejection', (reason, promise) => {
            logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
            process.exit(1);
        });

        // Start the bot
        await cycleManager.start();
    } catch (error) {
        logger.error('Fatal error:', error);
        process.exit(1);
    }
}

// Run the bot
main();
