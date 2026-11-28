import { describe, expect, it } from 'vitest';
import { buildLocalHeuristicAnalysis } from './fileExtractor';

describe('fileExtractor', () => {
  it('extracts bill amount, dates, category, and title from text content', () => {
    const sample = [
      'City Power & Light Invoice',
      'Date: 2026-11-01',
      'Due Date: 2026-11-28',
      'Electricity usage: 420 kWh',
      'Total Amount Due: $128.50',
    ].join('\n');

    const res = buildLocalHeuristicAnalysis('electric-bill.pdf', 'application/pdf', sample);
    expect(res.documentType).toBe('bill');
    expect(res.suggestedTitle).toBe('City Power & Light Invoice');
    expect(res.suggestedAmount).toBe(128.5);
    expect(res.suggestedCategory).toBe('Utilities');
    expect(res.suggestedBillDate).toBe('2026-11-01');
    expect(res.suggestedDueDate).toBe('2026-11-28');
    expect(res.keyPoints.length).toBeGreaterThan(0);
    expect(res.source).toBe('local');
  });
});
