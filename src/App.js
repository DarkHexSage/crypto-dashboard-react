import React, { useState, useEffect, useCallback } from 'react';
import './App.css';

const API_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true';
const REFRESH_MS = 30000;

const COINS = [
  { key: 'BTC', id: 'bitcoin', name: 'Bitcoin', color: 'btc' },
  { key: 'ETH', id: 'ethereum', name: 'Ethereum', color: 'eth' },
  { key: 'SOL', id: 'solana', name: 'Solana', color: 'sol' },
];

const LOGOS = {
  BTC: 'https://cryptologos.cc/logos/bitcoin-btc-logo.svg',
  ETH: 'https://cryptologos.cc/logos/ethereum-eth-logo.svg',
  SOL: 'https://cryptologos.cc/logos/solana-sol-logo.svg',
};

const formatCurrency = (value) =>
  typeof value === 'number'
    ? new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value)
    : '—';

const formatPercent = (value) =>
  typeof value === 'number' ? Math.abs(value).toFixed(2) + '%' : '—';

// Defined outside App so React doesn't remount every card (and reload its logo)
// on each 30-second refresh.
function PriceCard({ name, symbol, price, change, color, isConnected }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const hasChange = typeof change === 'number';
  const up = hasChange && change >= 0;

  return (
    <div className={`price-card ${color}`}>
      <div className="card-header">
        <div className="crypto-name">
          <h2>{name}</h2>
          <span className="crypto-symbol">{symbol}</span>
        </div>
        <div className="icon">
          {logoFailed ? (
            <span style={{ fontWeight: 700, fontSize: 18 }}>{symbol}</span>
          ) : (
            <img
              src={LOGOS[symbol]}
              alt={`${name} logo`}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
            />
          )}
        </div>
      </div>

      <div className="price">{formatCurrency(price)}</div>

      <div className={`change ${up ? 'positive' : 'negative'}`}>
        <span className="change-symbol">{hasChange ? (up ? '↑' : '↓') : ''}</span>
        <span>{formatPercent(change)}</span>
      </div>

      <div className="divider"></div>

      <div className="stats">
        <div className="stat">
          <div className="stat-label">24h Change</div>
          <div className="stat-value">{formatPercent(change)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Status</div>
          <div className="stat-value" style={{ color: isConnected ? '#10b981' : '#ef4444' }}>
            {isConnected ? 'Live' : 'Offline'}
          </div>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [cryptoData, setCryptoData] = useState({
    BTC: { price: null, change: null },
    ETH: { price: null, change: null },
    SOL: { price: null, change: null },
    lastUpdate: null,
  });
  const [isConnected, setIsConnected] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const fetchPrices = useCallback(async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(API_URL, { signal: controller.signal });
      if (response.status === 429) {
        throw new Error('Rate limited by CoinGecko, retrying shortly');
      }
      if (!response.ok) {
        throw new Error(`CoinGecko returned HTTP ${response.status}`);
      }
      const data = await response.json();

      const next = { lastUpdate: new Date().toLocaleString() };
      for (const coin of COINS) {
        const entry = data?.[coin.id];
        if (!entry || typeof entry.usd !== 'number') {
          throw new Error('Unexpected response from CoinGecko');
        }
        next[coin.key] = { price: entry.usd, change: entry.usd_24h_change };
      }

      setCryptoData(next);
      setIsConnected(true);
      setStatusNote('');
    } catch (error) {
      setIsConnected(false);
      setStatusNote(error.name === 'AbortError' ? 'Request timed out, retrying' : error.message);
    } finally {
      clearTimeout(timeout);
    }
  }, []);

  useEffect(() => {
    fetchPrices();
    // Refresh every 30 seconds, but only while the tab is visible
    // (saves the free API quota and the visitor's battery).
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchPrices();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchPrices();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchPrices]);

  return (
    <div className="container">
      <div className="header">
        <h1>MARKET MONITOR</h1>
        <p>Cryptocurrency Price Tracking Dashboard</p>
        <div className="last-update">
          <span className={`refresh-dot ${!isConnected ? 'offline' : ''}`}></span>
          Last Updated: <span>{cryptoData.lastUpdate || 'Connecting...'}</span>
        </div>
      </div>

      <div className="refresh-indicator">
        <span className={`refresh-dot ${!isConnected ? 'offline' : ''}`}></span>
        <span className={`status-text ${isConnected ? 'live' : 'offline'}`}>
          {isConnected
            ? 'Live data | Updates every 30 seconds'
            : `Not live | ${statusNote || 'Waiting for connection...'}`}
        </span>
      </div>

      <div className="dashboard">
        {COINS.map((coin) => (
          <PriceCard
            key={coin.key}
            name={coin.name}
            symbol={coin.key}
            price={cryptoData[coin.key].price}
            change={cryptoData[coin.key].change}
            color={coin.color}
            isConnected={isConnected}
          />
        ))}
      </div>

      <div className="footer">
        <p>Prices refresh every 30 seconds while this tab is open.</p>
        <p>
          Data provided by{' '}
          <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>
            CoinGecko
          </a>
          . Not financial advice.
        </p>
      </div>
    </div>
  );
}

export default App;
