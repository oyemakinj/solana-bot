import { createJupiterApiClient, QuoteResponse, SwapResponse } from '@jup-ag/api';
import { Connection, VersionedTransaction, TransactionMessage, PublicKey } from '@solana/web3.js';
import { config } from '../config/config';
import { walletService } from './wallet';
import { logger, logTrade, logError } from './logger';
import { SelectedToken } from '../types';

const NATIVE_SOL_MINT = 'So11111111111111111111111111111111111111112';

interface TradeResult {
    success: boolean;
    signature?: string;
    amount: number;
    price: number;
    gasFee: number;
    error?: string;
}

export class TraderService {
    private jupiterApi: ReturnType<typeof createJupiterApiClient>;
    private connection: Connection;

    constructor() {
        this.jupiterApi = createJupiterApiClient();
        this.connection = walletService.getConnection();
    }

    /**
     * Execute a buy order (SOL -> Token)
     */
    async executeBuy(token: SelectedToken, amountInSol: number): Promise<TradeResult> {
        try {
            if (config.dryRun) {
                logger.info(`[DRY RUN] Would buy ${token.tokenSymbol} with ${amountInSol.toFixed(6)} SOL`);
                return {
                    success: true,
                    amount: amountInSol,
                    price: parseFloat(token.pair.priceUsd || '0'),
                    gasFee: 0.000005, // Simulated gas fee
                };
            }

            const amountInLamports = Math.floor(amountInSol * 1_000_000_000);

            // Get quote from Jupiter
            logger.info(`📊 Getting quote for ${token.tokenSymbol}...`);
            const quote = await this.getQuote(
                NATIVE_SOL_MINT,
                token.tokenAddress,
                amountInLamports
            );

            if (!quote) {
                throw new Error('Failed to get quote from Jupiter');
            }

            // Execute swap
            logger.info(`💰 Executing buy for ${token.tokenSymbol}...`);
            const signature = await this.executeSwap(quote);

            const price = parseFloat(token.pair.priceUsd || '0');
            logTrade('BUY', token.tokenSymbol, amountInSol, price, signature);

            return {
                success: true,
                signature,
                amount: amountInSol,
                price,
                gasFee: 0.000005, // Approximate gas fee
            };
        } catch (error: any) {
            logError(`Buy ${token.tokenSymbol}`, error);
            return {
                success: false,
                amount: 0,
                price: 0,
                gasFee: 0,
                error: error.message,
            };
        }
    }

    /**
     * Execute a sell order (Token -> SOL)
     */
    async executeSell(token: SelectedToken, tokenAmount: number): Promise<TradeResult> {
        try {
            if (config.dryRun) {
                logger.info(`[DRY RUN] Would sell ${token.tokenSymbol}`);
                return {
                    success: true,
                    amount: tokenAmount,
                    price: parseFloat(token.pair.priceUsd || '0'),
                    gasFee: 0.000005,
                };
            }

            // Get token balance
            const balance = await this.getTokenBalance(token.tokenAddress);

            if (balance === 0) {
                throw new Error('No token balance to sell');
            }

            // Use actual balance instead of estimated amount
            const amountToSell = Math.floor(balance);

            // Get quote from Jupiter
            logger.info(`📊 Getting quote to sell ${token.tokenSymbol}...`);
            const quote = await this.getQuote(
                token.tokenAddress,
                NATIVE_SOL_MINT,
                amountToSell
            );

            if (!quote) {
                throw new Error('Failed to get quote from Jupiter');
            }

            // Execute swap
            logger.info(`💸 Executing sell for ${token.tokenSymbol}...`);
            const signature = await this.executeSwap(quote);

            const price = parseFloat(token.pair.priceUsd || '0');
            const amountInSol = parseInt(quote.outAmount) / 1_000_000_000;

            logTrade('SELL', token.tokenSymbol, amountInSol, price, signature);

            return {
                success: true,
                signature,
                amount: amountInSol,
                price,
                gasFee: 0.000005,
            };
        } catch (error: any) {
            logError(`Sell ${token.tokenSymbol}`, error);
            return {
                success: false,
                amount: 0,
                price: 0,
                gasFee: 0,
                error: error.message,
            };
        }
    }

    /**
     * Get quote from Jupiter
     */
    private async getQuote(
        inputMint: string,
        outputMint: string,
        amount: number
    ): Promise<QuoteResponse | null> {
        try {
            const quote = await this.jupiterApi.quoteGet({
                inputMint,
                outputMint,
                amount,
                slippageBps: config.slippageTolerance * 100, // Convert percentage to basis points
                onlyDirectRoutes: false,
                asLegacyTransaction: false,
            });

            return quote;
        } catch (error) {
            logError('Get Jupiter quote', error);
            return null;
        }
    }

    /**
     * Execute swap transaction
     */
    private async executeSwap(quote: QuoteResponse): Promise<string> {
        try {
            // Get swap transaction
            const swapResult = await this.jupiterApi.swapPost({
                swapRequest: {
                    quoteResponse: quote,
                    userPublicKey: walletService.publicKey.toBase58(),
                    wrapAndUnwrapSol: true,
                    dynamicComputeUnitLimit: true,
                },
            });


            // Deserialize transaction
            const swapTransactionBuf = Buffer.from(swapResult.swapTransaction, 'base64');
            const transaction = VersionedTransaction.deserialize(swapTransactionBuf);

            // Sign transaction
            transaction.sign([walletService.getKeypair()]);

            // Send transaction
            const signature = await this.connection.sendRawTransaction(
                transaction.serialize(),
                {
                    skipPreflight: false,
                    maxRetries: 3,
                }
            );

            // Confirm transaction
            const latestBlockhash = await this.connection.getLatestBlockhash();
            await this.connection.confirmTransaction(
                {
                    signature,
                    blockhash: latestBlockhash.blockhash,
                    lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
                },
                'confirmed'
            );

            return signature;
        } catch (error) {
            logError('Execute swap', error);
            throw error;
        }
    }

    /**
     * Get token balance for a specific token
     */
    private async getTokenBalance(tokenMint: string): Promise<number> {
        try {
            const tokenAccounts = await this.connection.getParsedTokenAccountsByOwner(
                walletService.publicKey,
                { mint: new PublicKey(tokenMint) }
            );

            if (tokenAccounts.value.length === 0) {
                return 0;
            }

            const balance = tokenAccounts.value[0].account.data.parsed.info.tokenAmount.amount;
            return parseInt(balance);
        } catch (error) {
            logError('Get token balance', error);
            return 0;
        }
    }

    /**
     * Execute buy orders for multiple tokens simultaneously
     */
    async executeBuyOrders(tokens: SelectedToken[], positionSize: number): Promise<Map<string, TradeResult>> {
        const results = new Map<string, TradeResult>();

        logger.info(`\n💰 Executing buy orders for ${tokens.length} tokens...`);

        // Execute all buys in parallel
        const buyPromises = tokens.map(async (token) => {
            const result = await this.executeBuy(token, positionSize);
            results.set(token.tokenAddress, result);
            return result;
        });

        await Promise.all(buyPromises);

        const successCount = Array.from(results.values()).filter(r => r.success).length;
        logger.info(`✅ Buy orders completed: ${successCount}/${tokens.length} successful`);

        return results;
    }

    /**
     * Execute sell orders for multiple tokens after delay
     */
    async executeSellOrders(
        tokens: SelectedToken[],
        buyResults: Map<string, TradeResult>,
        delaySeconds: number
    ): Promise<Map<string, TradeResult>> {
        const results = new Map<string, TradeResult>();

        // Wait for the specified delay
        logger.info(`\n⏳ Waiting ${delaySeconds} seconds before selling...`);
        await this.sleep(delaySeconds * 1000);

        logger.info(`\n💸 Executing sell orders for ${tokens.length} tokens...`);

        // Only sell tokens that were successfully bought
        const tokensToSell = tokens.filter(token => {
            const buyResult = buyResults.get(token.tokenAddress);
            return buyResult && buyResult.success;
        });

        // Execute all sells in parallel
        const sellPromises = tokensToSell.map(async (token) => {
            const buyResult = buyResults.get(token.tokenAddress)!;
            const result = await this.executeSell(token, buyResult.amount);
            results.set(token.tokenAddress, result);
            return result;
        });

        await Promise.all(sellPromises);

        const successCount = Array.from(results.values()).filter(r => r.success).length;
        logger.info(`✅ Sell orders completed: ${successCount}/${tokensToSell.length} successful`);

        return results;
    }

    /**
     * Helper: Sleep for specified milliseconds
     */
    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Export singleton instance
export const traderService = new TraderService();
