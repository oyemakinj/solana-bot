import fs from 'fs';
import path from 'path';
import { BlacklistEntry } from '../types';
import { config } from '../config/config';
import { logger } from './logger';

const BLACKLIST_FILE = path.join(process.cwd(), 'blacklist.json');

export class BlacklistManager {
    private blacklist: Map<string, BlacklistEntry> = new Map();
    private isModified: boolean = false;

    constructor() {
        this.load();
    }

    /**
     * Load blacklist from file
     */
    private load(): void {
        try {
            if (fs.existsSync(BLACKLIST_FILE)) {
                const data = fs.readFileSync(BLACKLIST_FILE, 'utf-8');
                const entries: BlacklistEntry[] = JSON.parse(data);

                entries.forEach(entry => {
                    this.blacklist.set(entry.tokenAddress, entry);
                });

                logger.info(`📋 Loaded ${this.blacklist.size} tokens from blacklist`);

                // Clean up expired entries on load
                this.cleanupExpired();
            }
        } catch (error) {
            logger.warn('Failed to load blacklist, starting with empty blacklist');
            this.blacklist.clear();
        }
    }

    /**
     * Save blacklist to file
     */
    private save(): void {
        try {
            const entries = Array.from(this.blacklist.values());
            fs.writeFileSync(BLACKLIST_FILE, JSON.stringify(entries, null, 2), 'utf-8');
            this.isModified = false;
        } catch (error) {
            logger.error('Failed to save blacklist', error);
        }
    }

    /**
     * Add token to blacklist
     */
    addToBlacklist(tokenAddress: string): void {
        const now = Date.now();
        const expiresAt = now + (config.blacklistDurationMinutes * 60 * 1000);

        const entry: BlacklistEntry = {
            tokenAddress,
            addedAt: now,
            expiresAt,
        };

        this.blacklist.set(tokenAddress, entry);
        this.isModified = true;

        logger.debug(`🚫 Added ${tokenAddress.slice(0, 8)}... to blacklist (expires in ${config.blacklistDurationMinutes} minutes)`);
    }

    /**
     * Check if token is blacklisted
     */
    isBlacklisted(tokenAddress: string): boolean {
        const entry = this.blacklist.get(tokenAddress);

        if (!entry) return false;

        // Check if expired
        if (Date.now() > entry.expiresAt) {
            this.blacklist.delete(tokenAddress);
            this.isModified = true;
            return false;
        }

        return true;
    }

    /**
     * Remove expired entries from blacklist
     */
    cleanupExpired(): void {
        const now = Date.now();
        let removedCount = 0;

        for (const [address, entry] of this.blacklist.entries()) {
            if (now > entry.expiresAt) {
                this.blacklist.delete(address);
                removedCount++;
                this.isModified = true;
            }
        }

        if (removedCount > 0) {
            logger.info(`🧹 Cleaned up ${removedCount} expired blacklist entries`);
        }
    }

    /**
     * Get current blacklist size
     */
    getSize(): number {
        return this.blacklist.size;
    }

    /**
     * Persist changes to disk if modified
     */
    persist(): void {
        if (this.isModified) {
            this.save();
        }
    }

    /**
     * Clear all entries (for testing)
     */
    clear(): void {
        this.blacklist.clear();
        this.isModified = true;
        this.save();
    }
}

// Export singleton instance
export const blacklistManager = new BlacklistManager();
