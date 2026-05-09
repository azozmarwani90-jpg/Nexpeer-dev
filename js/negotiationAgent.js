const DEFAULT_STEPS = [0.75, 0.8, 0.85, 0.9, 0.95];

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeHistory(history) {
  if (!history) return [];
  if (Array.isArray(history)) {
    return history
      .map(item => {
        if (typeof item === 'string') return item;
        if (!item || typeof item !== 'object') return '';
        return [
          item.role,
          item.type,
          item.status,
          item.message,
          item.content,
          item.text,
          item.amount,
          item.price,
          item.counter,
        ].filter(v => v != null && v !== '').join(' ');
      })
      .filter(Boolean);
  }
  return String(history).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function extractAmounts(text) {
  const matches = String(text).match(/(?:sar|rs|ريال)?\s*\d[\d,]*(?:\.\d+)?/gi) || [];
  return matches
    .map(match => Number(match.replace(/[^\d.]/g, '')))
    .filter(Number.isFinite);
}

function findLastSellerCounter(historyItems) {
  for (let i = historyItems.length - 1; i >= 0; i -= 1) {
    const text = historyItems[i];
    const looksLikeCounter = /counter|instead|can do|lowest|final|meet|offer|price|sar|ريال/i.test(text);
    const amounts = extractAmounts(text);
    if (looksLikeCounter && amounts.length) return amounts[amounts.length - 1];
  }
  return null;
}

function countAttempts(historyItems) {
  const explicitBuyerOffers = historyItems.filter(text => /buyer|i offered|my offer|offered|offer sent/i.test(text)).length;
  return explicitBuyerOffers || historyItems.length;
}

function sellerRejected(historyItems) {
  const last = historyItems[historyItems.length - 1] || '';
  return /reject|decline|no\b|too low|higher|increase|can't|cannot|not enough/i.test(last);
}

function roundOffer(amount) {
  if (amount >= 1000) return Math.round(amount / 10) * 10;
  if (amount >= 100) return Math.round(amount / 5) * 5;
  return Math.round(amount);
}

export function createNegotiationOffer({
  productPrice,
  maxBudget,
  sellerResponsesHistory = [],
  maxAttempts = 5,
} = {}) {
  const price = toNumber(productPrice);
  const budget = toNumber(maxBudget);

  if (!price || price <= 0) {
    return { offer: null, message: 'Enter a valid product price first.', stopped: true };
  }
  if (!budget || budget <= 0) {
    return { offer: null, message: 'Enter your max budget before generating an offer.', stopped: true };
  }

  const cap = Math.min(price, budget);
  const historyItems = normalizeHistory(sellerResponsesHistory);
  const attempts = Math.min(countAttempts(historyItems), maxAttempts);
  const lastCounter = findLastSellerCounter(historyItems);

  if (lastCounter != null) {
    if (lastCounter > budget) {
      return {
        offer: null,
        message: `The seller's counter is above your max budget of SAR ${roundOffer(budget).toLocaleString('en-US')}. It is better to stop here.`,
        stopped: true,
      };
    }

    return {
      offer: roundOffer(Math.min(lastCounter, cap)),
      message: 'I can accept this amount if it works for you.',
      stopped: false,
    };
  }

  if (attempts >= maxAttempts) {
    return {
      offer: null,
      message: 'You have reached the negotiation limit. It is better to stop here.',
      stopped: true,
    };
  }

  const stepIndex = Math.min(attempts, DEFAULT_STEPS.length - 1);
  let offer = roundOffer(price * DEFAULT_STEPS[stepIndex]);
  offer = Math.min(offer, cap);

  if (attempts > 0 && sellerRejected(historyItems) && offer >= budget) {
    return {
      offer: null,
      message: `I would stop here because the next reasonable offer reaches your max budget of SAR ${roundOffer(budget).toLocaleString('en-US')}.`,
      stopped: true,
    };
  }

  return {
    offer: roundOffer(offer),
    message: attempts === 0
      ? 'I can offer this amount considering the condition.'
      : 'I can increase my offer to this amount, but this is still within my budget.',
    stopped: false,
  };
}

if (typeof window !== 'undefined') {
  window.NegotiationAgent = { createNegotiationOffer };
}
