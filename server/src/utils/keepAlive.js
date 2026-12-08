const INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

function startKeepAlive() {
    // Render sets RENDER_EXTERNAL_URL automatically; KEEP_ALIVE_URL overrides it.
    const base = process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL;
    if (process.env.NODE_ENV !== 'production' || !base) return;

    const url = `${base.replace(/\/$/, '')}/api/v1/health`;

    const ping = async () => {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
            console.log(`[keep-alive] ${res.status}`);
        } catch (err) {
            console.warn('[keep-alive] failed:', err.message);
        }
    };

    const timer = setInterval(ping, INTERVAL_MS);
    timer.unref(); // does not block graceful shutdown
}

module.exports = { startKeepAlive };