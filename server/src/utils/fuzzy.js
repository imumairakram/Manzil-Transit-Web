const { normalize } = require('./normalize');

function phoneticNormalize(str) {
  return normalize(str)
    .replace(/v/g, 'w')
    .replace(/ph/g, 'f')
    .replace(/q/g, 'k')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/(.)\1+/g, '$1');
}

function damerauLevenshtein(a, b, maxDist = 2) {
  const m = a.length;
  const n = b.length;
  if (a === b) return 0;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return dp[m][n];
}

function maxAllowedDistance(len) {
  if (len <= 2) return 0;
  if (len <= 4) return 1;
  return 2;
}

function computeFuzzyDistance(query, candidate) {
  const qNorm = normalize(query);
  const cNorm = normalize(candidate);
  if (qNorm.length < 3 || !cNorm) return null;

  const limit = maxAllowedDistance(qNorm.length);
  if (limit === 0) return null;

  const qPhon = phoneticNormalize(query);
  const cPhon = phoneticNormalize(candidate);
  if (qPhon === cPhon) return 0.25;

  const rawFull = damerauLevenshtein(qNorm, cNorm, limit);
  const phonFull = damerauLevenshtein(qPhon, cPhon, limit);
  let best = Math.min(rawFull, phonFull + 0.25);

  const qTokens = qNorm.split(' ').filter(Boolean);
  const cTokens = cNorm.split(' ').filter(Boolean);

  if (qTokens.length === 1 && cTokens.length > 1) {
    for (let i = 0; i < cTokens.length; i++) {
      const tok = cTokens[i];
      if (tok.length < 3) continue;
      const tokLimit = maxAllowedDistance(Math.min(qNorm.length, tok.length));
      if (tokLimit === 0) continue;
      const dRaw = damerauLevenshtein(qNorm, tok, tokLimit);
      const dPhon = damerauLevenshtein(qPhon, phoneticNormalize(tok), tokLimit);
      const d = Math.min(dRaw, dPhon + 0.25);
      if (d <= tokLimit) {
        best = Math.min(best, d + (i === 0 ? 0.4 : 0.7));
      }
    }
  } else if (qTokens.length > 1 && cTokens.length >= qTokens.length) {
    for (let start = 0; start <= cTokens.length - qTokens.length; start++) {
      let totalDist = 0;
      let ok = true;
      for (let k = 0; k < qTokens.length; k++) {
        const qt = qTokens[k];
        const ct = cTokens[start + k];
        const tLim = qt.length <= 2 ? 0 : qt.length <= 4 ? 1 : 2;
        const dRaw = damerauLevenshtein(qt, ct, tLim);
        const dPhon = damerauLevenshtein(phoneticNormalize(qt), phoneticNormalize(ct), tLim);
        const d = Math.min(dRaw, dPhon + 0.25);
        if (d > tLim) {
          ok = false;
          break;
        }
        totalDist += d;
      }
      if (ok && totalDist <= limit + 0.5) {
        best = Math.min(best, totalDist + (start === 0 ? 0.1 : 0.4));
      }
    }
  }

  return best <= limit + 0.5 ? best : null;
}

module.exports = {
  phoneticNormalize,
  damerauLevenshtein,
  computeFuzzyDistance
};
