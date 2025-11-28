# Solana Trading Bot

An automated trading bot that discovers newly launched Solana tokens via DexScreener API, filters them by market cap, and executes automated buy/sell orders on a 5-minute cycle.

## ⚠️ Risk Warning

**THIS BOT IS EXTREMELY HIGH RISK**

- Trades newly launched tokens with small market caps ($3k-$20k)
- Many new tokens are scams or rug pulls
- You could lose 100% of your invested capital
- Start with very small amounts for testing
- Never invest more than you can afford to lose

## Features

- 🔍 Real-time token discovery via DexScreener API
- 📊 Multi-criteria token ranking (liquidity, volume, launch time)
- 💰 Automated buy/sell execution via Jupiter aggregator
- 🚫 Blacklist management to prevent re-trading
- 📈 Comprehensive performance tracking and logging
- 💾 CSV/JSON export of all trades
- 🛡️ Slippage protection and risk management
- ⏱️ 5-minute trading cycles with 90-second hold periods

## Prerequisites

- Node.js 18+ and npm
- A Solana wallet with SOL for trading
- RPC endpoint (public or paid service like Helius/QuickNode)
- Basic understanding of Solana and trading risks

## Installation

1. Clone or download this project

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file (copy from `.env.example`):
```bash
cp .env.example .env
```

4. Configure your `.env` file:
```env
# REQUIRED: Your wallet private key (base58 encoded)
WALLET_PRIVATE_KEY=your_private_key_here

# RECOMMENDED: Use a paid RPC for better performance
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com

# Trading parameters (adjust as needed)
MIN_MARKET_CAP=3000
MAX_MARKET_CAP=20000
POSITION_SIZE_PERCENT=10
SLIPPAGE_TOLERANCE=8
```

## Configuration

### Trading Parameters

- `MIN_MARKET_CAP` / `MAX_MARKET_CAP`: Market cap filter range in USD
- `POSITION_SIZE_PERCENT`: Percentage of wallet balance per token (default: 10%)
- `SLIPPAGE_TOLERANCE`: Maximum slippage allowed (default: 8%)
- `CYCLE_INTERVAL_MINUTES`: Time between cycles (default: 5 minutes)
- `SELL_DELAY_SECONDS`: Hold time before selling (default: 90 seconds)
- `BLACKLIST_DURATION_MINUTES`: How long to blacklist traded tokens (default: 30 minutes)

### Token Ranking Weights

Adjust how tokens are ranked (must sum to 1.0):

- `WEIGHT_LIQUIDITY`: Weight for liquidity score (default: 0.4)
- `WEIGHT_VOLUME`: Weight for volume score (default: 0.3)
- `WEIGHT_LAUNCH_TIME`: Weight for launch time (newer = higher) (default: 0.3)

### Risk Management

- `MIN_WALLET_BALANCE`: Minimum SOL to keep in wallet (default: 0.05)
- `RESERVE_BALANCE`: SOL reserved for gas fees (default: 0.01)

## Usage

### Build the project:
```bash
npm run build
```

### Start the bot:
```bash
npm start
```

### Development mode (with auto-reload):
```bash
npm run dev
```

### Dry run mode (simulate without real trades):
```bash
npm run test:dry-run
```

## How It Works

### Trading Cycle (Every 5 Minutes)

1. **Fetch** newly launched Solana tokens from DexScreener
2. **Filter** by market cap ($3k-$20k) and data quality
3. **Rank** tokens by liquidity, volume, and launch time
4. **Select** top 3 tokens
5. **Buy** all 3 tokens simultaneously (10% of wallet each)
6. **Wait** 90 seconds
7. **Sell** all positions
8. **Log** performance and P&L
9. **Blacklist** traded tokens for 30 minutes
10. **Idle** until next cycle

## Performance Tracking

The bot automatically tracks and logs:

- Individual trade P&L (SOL and percentage)
- Cycle-by-cycle performance
- Cumulative P&L and ROI
- Win rate and average profit
- Gas fees incurred

### Log Files

All logs are saved in the `logs/` directory:

- `trades.csv` - All trades in CSV format
- `trades.json` - All trades in JSON format
- `performance.json` - Overall performance metrics
- `combined.log` - All bot activity
- `error.log` - Errors only

## Graceful Shutdown

Press `Ctrl+C` to stop the bot. It will:

1. Complete the current cycle
2. Close all open positions
3. Save all logs and performance data
4. Display final summary

## Troubleshooting

### "Insufficient balance" error
- Ensure your wallet has enough SOL
- Check `MIN_WALLET_BALANCE` and `RESERVE_BALANCE` settings
- Reduce `POSITION_SIZE_PERCENT`

### "Failed to get quote" error
- Token may have insufficient liquidity
- Try increasing `SLIPPAGE_TOLERANCE`
- Check if RPC endpoint is working

### "No tokens found" warning
- Normal during low activity periods
- Bot will skip cycle and retry in 5 minutes
- Consider adjusting market cap range

### Rate limiting errors
- The bot has built-in rate limiting
- If using public RPC, consider upgrading to paid service

## Advanced Configuration

### Using a Paid RPC

For better performance and reliability, use a paid RPC service:

```env
# Helius
SOLANA_RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_KEY

# QuickNode
SOLANA_RPC_URL=https://your-endpoint.solana-mainnet.quiknode.pro/YOUR_KEY/

# Alchemy
SOLANA_RPC_URL=https://solana-mainnet.g.alchemy.com/v2/YOUR_KEY
```

### Adjusting Strategy

To be more conservative:
- Increase `MIN_MARKET_CAP` and `MAX_MARKET_CAP`
- Decrease `POSITION_SIZE_PERCENT`
- Increase `WEIGHT_LIQUIDITY` (favor more liquid tokens)

To be more aggressive:
- Decrease market cap range
- Increase `WEIGHT_LAUNCH_TIME` (favor newest tokens)
- Increase `SLIPPAGE_TOLERANCE`

## Security

- **Never share your private key**
- **Never commit `.env` to git**
- Keep your private key secure
- Start with small amounts for testing
- Monitor the bot regularly

## Disclaimer

This software is provided "as is" without warranty of any kind. Trading cryptocurrencies carries significant risk. The developers are not responsible for any financial losses incurred while using this bot. Use at your own risk.

## License

MIT
