import winston from 'winston';
import { config } from '../config/config';
import path from 'path';
import fs from 'fs';

// Ensure logs directory exists
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

const logFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.printf(({ timestamp, level, message, stack }) => {
        if (stack) {
            return `${timestamp} [${level.toUpperCase()}]: ${message}\n${stack}`;
        }
        return `${timestamp} [${level.toUpperCase()}]: ${message}`;
    })
);

const transports: winston.transport[] = [
    new winston.transports.Console({
        format: winston.format.combine(
            winston.format.colorize(),
            logFormat
        ),
    }),
];

if (config.logToFile) {
    transports.push(
        new winston.transports.File({
            filename: path.join(logsDir, 'error.log'),
            level: 'error',
            format: logFormat,
        }),
        new winston.transports.File({
            filename: path.join(logsDir, 'combined.log'),
            format: logFormat,
        })
    );
}

export const logger = winston.createLogger({
    level: config.logLevel,
    transports,
});

// Helper functions for structured logging
export function logCycleStart(cycleNumber: number): void {
    logger.info(`\n${'='.repeat(60)}`);
    logger.info(`🔄 Starting Cycle #${cycleNumber}`);
    logger.info(`${'='.repeat(60)}`);
}

export function logCycleEnd(cycleNumber: number, profitLoss: number): void {
    const emoji = profitLoss >= 0 ? '✅' : '❌';
    logger.info(`${emoji} Cycle #${cycleNumber} completed. P&L: ${profitLoss.toFixed(6)} SOL`);
    logger.info(`${'='.repeat(60)}\n`);
}

export function logTokenSelection(tokens: any[]): void {
    logger.info(`📊 Selected ${tokens.length} tokens for trading:`);
    tokens.forEach((token, index) => {
        logger.info(`  ${index + 1}. ${token.tokenSymbol} (${token.tokenAddress.slice(0, 8)}...) - Score: ${token.score.toFixed(2)}`);
    });
}

export function logTrade(type: 'BUY' | 'SELL', token: string, amount: number, price: number, signature?: string): void {
    const emoji = type === 'BUY' ? '💰' : '💸';
    logger.info(`${emoji} ${type}: ${token} - Amount: ${amount.toFixed(6)} SOL, Price: $${price.toFixed(8)}${signature ? ` (${signature.slice(0, 8)}...)` : ''}`);
}

export function logError(context: string, error: any): void {
    logger.error(`❌ Error in ${context}: ${error.message}`, { stack: error.stack });
}
