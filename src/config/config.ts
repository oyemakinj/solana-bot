import dotenv from 'dotenv';
import { BotConfig } from '../types';

dotenv.config();

function getEnvVar(key: string, defaultValue?: string): string {
    const value = process.env[key];
    if (!value && defaultValue === undefined) {
        throw new Error(`Missing required environment variable: ${key}`);
    }
    return value || defaultValue!;
}

function getEnvNumber(key: string, defaultValue: number): number {
    const value = process.env[key];
    return value ? parseFloat(value) : defaultValue;
}

function getEnvBoolean(key: string, defaultValue: boolean): boolean {
    const value = process.env[key];
    if (!value) return defaultValue;
    return value.toLowerCase() === 'true';
}

export const config: BotConfig = {
    // Solana Configuration
    rpcUrl: getEnvVar('SOLANA_RPC_URL', 'https://api.mainnet-beta.solana.com'),
    walletPrivateKey: getEnvVar('WALLET_PRIVATE_KEY'),

    // Trading Configuration
    minMarketCap: getEnvNumber('MIN_MARKET_CAP', 3000),
    maxMarketCap: getEnvNumber('MAX_MARKET_CAP', 20000),
    positionSizePercent: getEnvNumber('POSITION_SIZE_PERCENT', 10),
    slippageTolerance: getEnvNumber('SLIPPAGE_TOLERANCE', 8),
    cycleIntervalMinutes: getEnvNumber('CYCLE_INTERVAL_MINUTES', 5),
    sellDelaySeconds: getEnvNumber('SELL_DELAY_SECONDS', 90),
    blacklistDurationMinutes: getEnvNumber('BLACKLIST_DURATION_MINUTES', 30),

    // Token Ranking Weights
    weightLiquidity: getEnvNumber('WEIGHT_LIQUIDITY', 0.4),
    weightVolume: getEnvNumber('WEIGHT_VOLUME', 0.3),
    weightLaunchTime: getEnvNumber('WEIGHT_LAUNCH_TIME', 0.3),

    // Risk Management
    minWalletBalance: getEnvNumber('MIN_WALLET_BALANCE', 0.05),
    reserveBalance: getEnvNumber('RESERVE_BALANCE', 0.01),

    // Logging
    logLevel: getEnvVar('LOG_LEVEL', 'info'),
    logToFile: getEnvBoolean('LOG_TO_FILE', true),

    // Dry Run Mode
    dryRun: getEnvBoolean('DRY_RUN', false),
};

// Validate configuration
export function validateConfig(): void {
    const totalWeight = config.weightLiquidity + config.weightVolume + config.weightLaunchTime;
    if (Math.abs(totalWeight - 1.0) > 0.01) {
        throw new Error(
            `Token ranking weights must sum to 1.0 (current: ${totalWeight}). ` +
            `Please adjust WEIGHT_LIQUIDITY, WEIGHT_VOLUME, and WEIGHT_LAUNCH_TIME in .env`
        );
    }

    if (config.positionSizePercent <= 0 || config.positionSizePercent > 100) {
        throw new Error('POSITION_SIZE_PERCENT must be between 0 and 100');
    }

    if (config.slippageTolerance < 0 || config.slippageTolerance > 50) {
        throw new Error('SLIPPAGE_TOLERANCE must be between 0 and 50');
    }

    if (config.minMarketCap >= config.maxMarketCap) {
        throw new Error('MIN_MARKET_CAP must be less than MAX_MARKET_CAP');
    }

    if (config.dryRun) {
        console.warn('⚠️  DRY RUN MODE ENABLED - No real trades will be executed');
    }
}
