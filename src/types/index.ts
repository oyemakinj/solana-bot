// DexScreener API Types
export interface DexPair {
    chainId: string;
    dexId: string;
    url: string;
    pairAddress: string;
    labels?: string[];
    baseToken: {
        address: string;
        name: string;
        symbol: string;
    };
    quoteToken: {
        address: string;
        name: string;
        symbol: string;
    };
    priceNative: string;
    priceUsd?: string;
    txns: {
        m5?: { buys: number; sells: number };
        h1?: { buys: number; sells: number };
        h6?: { buys: number; sells: number };
        h24?: { buys: number; sells: number };
    };
    volume: {
        m5?: number;
        h1?: number;
        h6?: number;
        h24?: number;
    };
    priceChange: {
        m5?: number;
        h1?: number;
        h6?: number;
        h24?: number;
    };
    liquidity?: {
        usd?: number;
        base?: number;
        quote?: number;
    };
    fdv?: number;
    marketCap?: number;
    pairCreatedAt?: number;
    info?: {
        imageUrl?: string;
        websites?: { url: string }[];
        socials?: { platform: string; handle: string }[];
    };
    boosts?: {
        active?: number;
    };
}

export interface DexScreenerResponse {
    schemaVersion: string;
    pairs: DexPair[];
}

// Token Analysis Types
export interface TokenScore {
    token: DexPair;
    score: number;
    liquidityScore: number;
    volumeScore: number;
    launchTimeScore: number;
}

export interface SelectedToken {
    pair: DexPair;
    score: number;
    tokenAddress: string;
    tokenSymbol: string;
    marketCap: number;
}

// Trade Types
export interface TradeRecord {
    cycleNumber: number;
    timestamp: number;
    tokenAddress: string;
    tokenName: string;
    tokenSymbol: string;
    marketCapAtPurchase: number;
    buyPrice: number;
    buyAmount: number;
    buySignature?: string;
    sellPrice: number;
    sellAmount: number;
    sellSignature?: string;
    profitLoss: number;
    profitLossPercent: number;
    gasFees: number;
}

export interface CyclePerformance {
    cycleNumber: number;
    timestamp: number;
    tokensSelected: SelectedToken[];
    trades: TradeRecord[];
    totalProfitLoss: number;
    totalGasFees: number;
    walletBalanceAfter: number;
}

// Blacklist Types
export interface BlacklistEntry {
    tokenAddress: string;
    addedAt: number;
    expiresAt: number;
}

// Configuration Types
export interface BotConfig {
    rpcUrl: string;
    walletPrivateKey: string;
    minMarketCap: number;
    maxMarketCap: number;
    positionSizePercent: number;
    slippageTolerance: number;
    cycleIntervalMinutes: number;
    sellDelaySeconds: number;
    blacklistDurationMinutes: number;
    weightLiquidity: number;
    weightVolume: number;
    weightLaunchTime: number;
    minWalletBalance: number;
    reserveBalance: number;
    logLevel: string;
    logToFile: boolean;
    dryRun: boolean;
}

// Performance Tracking Types
export interface PerformanceSummary {
    totalCycles: number;
    totalTrades: number;
    winningTrades: number;
    losingTrades: number;
    winRate: number;
    totalProfitLoss: number;
    averageProfitPerCycle: number;
    totalROI: number;
    totalGasFees: number;
    currentBalance: number;
    startingBalance: number;
}
