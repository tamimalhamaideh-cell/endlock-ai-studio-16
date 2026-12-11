import { useState, useCallback } from 'react';

const CREDITS_KEY = 'endlock_credits';
const INITIAL_CREDITS = 100;
const COST_PER_GENERATION = 10;
const REFILL_AMOUNT = 50;

function readStoredCredits(): number {
  try {
    const raw = localStorage.getItem(CREDITS_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
  } catch {
    // storage unavailable
  }
  return INITIAL_CREDITS;
}

export function useCredits() {
  const [credits, setCredits] = useState<number>(readStoredCredits);

  const spendCredits = useCallback((amount: number): boolean => {
    let success = false;
    setCredits(prev => {
      if (prev < amount) return prev;
      const next = prev - amount;
      try {
        localStorage.setItem(CREDITS_KEY, String(next));
      } catch {
        // storage unavailable
      }
      success = true;
      return next;
    });
    return success;
  }, []);

  const refillCredits = useCallback(() => {
    setCredits(prev => {
      const next = prev + REFILL_AMOUNT;
      try {
        localStorage.setItem(CREDITS_KEY, String(next));
      } catch {
        // storage unavailable
      }
      return next;
    });
  }, []);

  return {
    credits,
    spendCredits,
    refillCredits,
    costPerGeneration: COST_PER_GENERATION,
    refillAmount: REFILL_AMOUNT,
  };
}
