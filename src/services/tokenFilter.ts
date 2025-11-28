import { DexPair, TokenScore, SelectedToken } from '../types';
import { config } from '../config/config';
import { blacklistManager } from './blacklist';
import { logger } from './logger';

export class TokenFilter {
    /**
     * Filter tokens by market cap range
     */
    filterByMarketCap(pairs: DexPair[]): DexPair[] {
        return pairs.filter(pair => {
            const marketCap = pair.marketCap || pair.fdv || 0;
            return marketCap >= config.minMarketCap && marketCap <= config.maxMarketCap;
        });
    }

    /**
     * Filter out blacklisted tokens
     */
    filterByBlacklist(pairs: DexPair[]): DexPair[] {
        return pairs.filter(pair => {
            const tokenAddress = pair.baseToken.address;
            return !blacklistManager.isBlacklisted(tokenAddress);
        });
    }

    /**
     * Filter out tokens with insufficient data
     */
    filterByDataQuality(pairs: DexPair[]): DexPair[] {
        return pairs.filter(pair => {
            // Must have liquidity data
            if (!pair.liquidity?.usd || pair.liquidity.usd <= 0) return false;

            // Must have volume data
            if (!pair.volume?.h24 || pair.volume.h24 <= 0) return false;

            // Must have price
            if (!pair.priceUsd) return false;

            // Must have creation time
            if (!pair.pairCreatedAt) return false;

            return true;
        });
    }

    /**
     * Rank tokens based on configured criteria
     */
    rankTokens(pairs: DexPair[]): TokenScore[] {
        if (pairs.length === 0) return [];

        // Calculate max values for normalization
        const maxLiquidity = Math.max(...pairs.map(p => p.liquidity?.usd || 0));
        const maxVolume = Math.max(...pairs.map(p => p.volume?.h24 || 0));
        const maxCreatedAt = Math.max(...pairs.map(p => p.pairCreatedAt || 0));

        const scores: TokenScore[] = pairs.map(pair => {
            // Normalize scores to 0-1 range
            const liquidityScore = (pair.liquidity?.usd || 0) / maxLiquidity;
            const volumeScore = (pair.volume?.h24 || 0) / maxVolume;

            // For launch time, newer = higher score
            const launchTimeScore = (pair.pairCreatedAt || 0) / maxCreatedAt;

            // Calculate weighted total score
            const score =
                liquidityScore * config.weightLiquidity +
                volumeScore * config.weightVolume +
                launchTimeScore * config.weightLaunchTime;

            return {
                token: pair,
                score,
                liquidityScore,
                volumeScore,
                launchTimeScore,
            };
        });

        // Sort by score descending
        scores.sort((a, b) => b.score - a.score);

        return scores;
    }

    /**
     * Select top N tokens for trading
     */
    selectTopTokens(rankedTokens: TokenScore[], count: number = 3): SelectedToken[] {
        const topTokens = rankedTokens.slice(0, count);

        return topTokens.map(({ token, score }) => ({
            pair: token,
            score,
            tokenAddress: token.baseToken.address,
            tokenSymbol: token.baseToken.symbol,
            marketCap: token.marketCap || token.fdv || 0,
        }));
    }

    /**
     * Main filtering pipeline
     */
    filterAndRankTokens(pairs: DexPair[]): SelectedToken[] {
        logger.info(`🔍 Starting token filtering with ${pairs.length} pairs`);

        // Step 1: Filter by market cap
        const marketCapFiltered = this.filterByMarketCap(pairs);
        logger.info(`  ✓ Market cap filter: ${marketCapFiltered.length} tokens ($${config.minMarketCap}-$${config.maxMarketCap})`);

        // Step 2: Filter by data quality
        const qualityFiltered = this.filterByDataQuality(marketCapFiltered);
        logger.info(`  ✓ Data quality filter: ${qualityFiltered.length} tokens`);

        // Step 3: Filter by blacklist
        const blacklistFiltered = this.filterByBlacklist(qualityFiltered);
        logger.info(`  ✓ Blacklist filter: ${blacklistFiltered.length} tokens (${blacklistManager.getSize()} blacklisted)`);

        if (blacklistFiltered.length === 0) {
            logger.warn('⚠️  No tokens passed all filters');
            return [];
        }

        // Step 4: Rank tokens
        const rankedTokens = this.rankTokens(blacklistFiltered);
        logger.info(`  ✓ Ranked ${rankedTokens.length} tokens`);

        // Step 5: Select top 3
        const selectedTokens = this.selectTopTokens(rankedTokens, 3);
        logger.info(`  ✓ Selected top ${selectedTokens.length} tokens for trading`);

        return selectedTokens;
    }
}

// Export singleton instance
export const tokenFilter = new TokenFilter();
