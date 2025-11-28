import axios, { AxiosInstance } from 'axios';
import { DexScreenerResponse, DexPair } from '../types';
import { logger, logError } from '../services/logger';

const BASE_URL = 'https://api.dexscreener.com';
const RATE_LIMIT_DELAY = 250; // 250ms between requests to stay under 300/min

export class DexScreenerAPI {
    private axiosInstance: AxiosInstance;
    private lastRequestTime: number = 0;

    constructor() {
        this.axiosInstance = axios.create({
            baseURL: BASE_URL,
            timeout: 10000,
            headers: {
                'Accept': 'application/json',
            },
        });
    }

    /**
     * Rate limiting: ensure we don't exceed API limits
     */
    private async rateLimit(): Promise<void> {
        const now = Date.now();
        const timeSinceLastRequest = now - this.lastRequestTime;

        if (timeSinceLastRequest < RATE_LIMIT_DELAY) {
            const delay = RATE_LIMIT_DELAY - timeSinceLastRequest;
            await new Promise(resolve => setTimeout(resolve, delay));
        }

        this.lastRequestTime = Date.now();
    }

    /**
     * Retry logic with exponential backoff
     */
    private async retryRequest<T>(
        requestFn: () => Promise<T>,
        maxRetries: number = 3,
        context: string = 'API request'
    ): Promise<T> {
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                await this.rateLimit();
                return await requestFn();
            } catch (error: any) {
                const isLastAttempt = attempt === maxRetries;

                if (isLastAttempt) {
                    logError(context, error);
                    throw error;
                }

                const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
                logger.warn(`${context} failed (attempt ${attempt}/${maxRetries}). Retrying in ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }

        throw new Error(`${context} failed after ${maxRetries} attempts`);
    }

    /**
     * Search for Solana pairs/tokens
     * We'll search for recent tokens and filter by creation time
     */
    async searchTokens(query: string = 'SOL'): Promise<DexPair[]> {
        return this.retryRequest(async () => {
            const response = await this.axiosInstance.get<DexScreenerResponse>(
                `/latest/dex/search`,
                { params: { q: query } }
            );

            if (!response.data || !response.data.pairs) {
                logger.warn('No pairs returned from DexScreener search');
                return [];
            }

            // Filter for Solana pairs only
            const solanaPairs = response.data.pairs.filter(pair => pair.chainId === 'solana');
            logger.info(`📡 Fetched ${solanaPairs.length} Solana pairs from DexScreener`);

            return solanaPairs;
        }, 3, 'DexScreener search');
    }

    /**
     * Get token pairs by token addresses
     */
    async getTokensByAddresses(tokenAddresses: string[]): Promise<DexPair[]> {
        if (tokenAddresses.length === 0) return [];

        // API supports up to 30 addresses at once
        const chunks = this.chunkArray(tokenAddresses, 30);
        const allPairs: DexPair[] = [];

        for (const chunk of chunks) {
            const pairs = await this.retryRequest(async () => {
                const addresses = chunk.join(',');
                const response = await this.axiosInstance.get<DexScreenerResponse>(
                    `/tokens/v1/solana/${addresses}`
                );

                return response.data?.pairs || [];
            }, 3, `Get tokens by addresses`);

            allPairs.push(...pairs);
        }

        return allPairs;
    }

    /**
     * Get pools for a specific token address
     */
    async getTokenPools(tokenAddress: string): Promise<DexPair[]> {
        return this.retryRequest(async () => {
            const response = await this.axiosInstance.get<DexScreenerResponse>(
                `/token-pairs/v1/solana/${tokenAddress}`
            );

            return response.data?.pairs || [];
        }, 3, `Get token pools for ${tokenAddress}`);
    }

    /**
     * Fetch newly launched tokens by searching and filtering by creation time
     * This is our main method for discovering new tokens
     */
    async fetchNewlyLaunchedTokens(maxAgeMinutes: number = 60): Promise<DexPair[]> {
        try {
            // Search for Solana tokens (we can try different search terms)
            const searchTerms = ['SOL', 'Solana', 'new'];
            const allPairs: DexPair[] = [];

            for (const term of searchTerms) {
                const pairs = await this.searchTokens(term);
                allPairs.push(...pairs);
            }

            // Remove duplicates based on pairAddress
            const uniquePairs = this.removeDuplicatePairs(allPairs);

            // Filter by creation time (only recently created pairs)
            const cutoffTime = Date.now() / 1000 - (maxAgeMinutes * 60);
            const newPairs = uniquePairs.filter(pair => {
                if (!pair.pairCreatedAt) return false;
                return pair.pairCreatedAt >= cutoffTime;
            });

            logger.info(`🆕 Found ${newPairs.length} newly launched tokens (within ${maxAgeMinutes} minutes)`);

            return newPairs;
        } catch (error) {
            logError('Fetching newly launched tokens', error);
            return [];
        }
    }

    /**
     * Helper: Remove duplicate pairs
     */
    private removeDuplicatePairs(pairs: DexPair[]): DexPair[] {
        const seen = new Set<string>();
        return pairs.filter(pair => {
            if (seen.has(pair.pairAddress)) return false;
            seen.add(pair.pairAddress);
            return true;
        });
    }

    /**
     * Helper: Split array into chunks
     */
    private chunkArray<T>(array: T[], size: number): T[][] {
        const chunks: T[][] = [];
        for (let i = 0; i < array.length; i += size) {
            chunks.push(array.slice(i, i + size));
        }
        return chunks;
    }
}

// Export singleton instance
export const dexScreenerAPI = new DexScreenerAPI();
