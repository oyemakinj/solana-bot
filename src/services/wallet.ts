import { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { config } from '../config/config';
import { logger, logError } from './logger';
import bs58 from 'bs58';

export class WalletService {
    private connection: Connection;
    private wallet: Keypair;
    public publicKey: PublicKey;

    constructor() {
        // Initialize connection to Solana
        this.connection = new Connection(config.rpcUrl, 'confirmed');

        // Initialize wallet from private key
        try {
            const privateKeyBytes = bs58.decode(config.walletPrivateKey);
            this.wallet = Keypair.fromSecretKey(privateKeyBytes);
            this.publicKey = this.wallet.publicKey;

            logger.info(`💼 Wallet initialized: ${this.publicKey.toBase58()}`);
        } catch (error) {
            logError('Wallet initialization', error);
            throw new Error('Failed to initialize wallet. Check your WALLET_PRIVATE_KEY in .env');
        }
    }

    /**
     * Get current SOL balance
     */
    async getBalance(): Promise<number> {
        try {
            const balance = await this.connection.getBalance(this.publicKey);
            return balance / LAMPORTS_PER_SOL;
        } catch (error) {
            logError('Get balance', error);
            return 0;
        }
    }

    /**
     * Calculate position size based on wallet balance
     */
    async calculatePositionSize(): Promise<number> {
        const balance = await this.getBalance();
        const availableBalance = balance - config.reserveBalance;

        if (availableBalance <= 0) {
            logger.warn('⚠️  Insufficient balance after reserve');
            return 0;
        }

        const positionSize = (availableBalance * config.positionSizePercent) / 100;
        return positionSize;
    }

    /**
     * Verify sufficient balance before trading
     */
    async verifyBalance(requiredAmount: number): Promise<boolean> {
        const balance = await this.getBalance();
        const availableBalance = balance - config.reserveBalance;

        if (availableBalance < requiredAmount) {
            logger.warn(`⚠️  Insufficient balance. Required: ${requiredAmount} SOL, Available: ${availableBalance} SOL`);
            return false;
        }

        return true;
    }

    /**
     * Get wallet keypair (for signing transactions)
     */
    getKeypair(): Keypair {
        return this.wallet;
    }

    /**
     * Get connection instance
     */
    getConnection(): Connection {
        return this.connection;
    }

    /**
     * Display wallet info
     */
    async displayInfo(): Promise<void> {
        const balance = await this.getBalance();
        logger.info(`💰 Wallet Balance: ${balance.toFixed(6)} SOL`);
        logger.info(`🔒 Reserved Balance: ${config.reserveBalance} SOL`);
        logger.info(`📊 Position Size: ${config.positionSizePercent}% per token`);

        const positionSize = await this.calculatePositionSize();
        logger.info(`💵 Calculated Position Size: ${positionSize.toFixed(6)} SOL per token`);
    }
}

// Export singleton instance
export const walletService = new WalletService();
