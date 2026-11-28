import { describe, expect, it } from 'vitest';
import { buildLocalHeuristicAnalysis } from './fileExtractor';

describe('fileExtractor', () => {
  it('extracts bill amount, dates, category, line items, and action items from text content', () => {
    const sample = [
      'City Power & Light Invoice',
      'Invoice #INV-9042',
      'Date: 2026-11-01',
      'Due Date: 2026-11-28',
      'Electricity usage (420 kWh) $118.50',
      'Service Fee $10.00',
      'Total Amount Due: $128.50',
    ].join('\n');

    const res = buildLocalHeuristicAnalysis('electric-bill.pdf', 'application/pdf', sample);
    expect(res.documentType).toBe('bill');
    expect(res.suggestedTitle).toBe('City Power & Light Invoice');
    expect(res.suggestedAmount).toBe(128.5);
    expect(res.suggestedCategory).toBe('Utilities');
    expect(res.suggestedBillDate).toBe('2026-11-01');
    expect(res.suggestedDueDate).toBe('2026-11-28');
    expect(res.referenceNumber).toBe('INV-9042');
    expect(res.paymentStatus).toBe('unpaid');
    expect(res.lineItems?.length).toBeGreaterThanOrEqual(2);
    expect(res.actionItems?.length).toBeGreaterThanOrEqual(1);
    expect(res.keyPoints.length).toBeGreaterThan(0);
    expect(res.source).toBe('local');
  });
});
