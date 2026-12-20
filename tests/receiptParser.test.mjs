import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptLine, receiptLines, ocrLines, mergeEntries, entriesFromData } from '../receiptParser.js';

test('receiptLine extracts quantities, units and names from noisy lines', () => {
  assert.equal(receiptLine('MILK 500ML 45.00'), '500 ml milk');
  assert.equal(receiptLine('Aashirvaad Atta 5kg ₹475.00'), '5 kg aashirvaad atta');
  assert.equal(receiptLine('2 x 1L Tropicana Orange Juice 240.00'), '2 l tropicana orange juice');
  assert.equal(receiptLine('EGGS 6 PCS 60.00'), '6 eggs');
  assert.equal(receiptLine('Bananas 1 dozen 72.00'), '12 bananas');
  assert.equal(receiptLine('Maggi Noodles 12 x 70g 168.00'), '840 g maggi noodles');
  assert.equal(receiptLine('Milk 1 ltr 2 120.00'), '2 l milk');
  assert.equal(receiptLine('Basmati Rice 1kg 2 @ 45.00 90.00'), '2 kg basmati rice');
  assert.equal(receiptLine('1. Paneer 200 gm 90.00'), '200 g paneer');
  assert.equal(receiptLine('500gm Toor Dal 150'), '500 g toor dal');
  assert.equal(receiptLine('Amul Butter 500 g 275.00 A'), '500 g amul butter');
  assert.equal(receiptLine('Tomato Ketchup 900g 2 180.00'), '1800 g tomato ketchup');
});

test('receiptLine rejects totals, tax, dates, payment lines and junk', () => {
  for (const s of ['TOTAL 1234.00', 'CGST 2.5% 12.50', 'Grand Total 500.00', 'Thank you, visit again!', '12/08/2026 18:30', 'UPI 250.00', 'Cashier: Ramesh', 'GSTIN 29ABCDE1234F1Z5', '1234567890', '   ', '', 'xx', 'MRP Rs. 45.00', 'Card 1234', 'Bill No 987', 'Round Off 0.50']) {
    assert.equal(receiptLine(s), null, JSON.stringify(s));
  }
  assert.equal(receiptLine('Milk 500 ml 45.00'), '500 ml milk');
  assert.equal(receiptLine('Paneer'), '1 paneer');
});

test('receiptLines splits text, drops junk and dedupes consecutive repeats only', () => {
  const text = 'STORE NAME\nMILK 500ML 45.00\nMILK 500ML 45.00\nTOTAL 45.00\nBread 400g 30.00\nBread 400g 30.00\nEggs 6 60.00\n';
  assert.deepEqual(receiptLines(text), ['500 ml milk', '400 g bread', '6 eggs']);
  assert.deepEqual(receiptLines(null), []);
});

test('ocrLines handles lines, blocks and plain text fallbacks', () => {
  assert.equal(ocrLines({ lines: [{ text: 'A', confidence: 91, bbox: { x0: 1 } }] })[0].conf, 91);
  const fromBlocks = ocrLines({ blocks: [{ paragraphs: [{ lines: [{ text: 'B', confidence: 50 }] }] }] });
  assert.equal(fromBlocks[0].text, 'B');
  assert.equal(ocrLines({ text: 'x\ny' }).length, 2);
  assert.deepEqual(ocrLines(null), []);
});

test('mergeEntries dedupes passes and keeps the higher-confidence snapshot', () => {
  let a = 0, b = 0;
  const merged = mergeEntries([
    { line: '500 ml milk', conf: 60, src: { snap: () => (a++, 'low') } },
    { line: '6 eggs', conf: 90 },
    { line: '500  ML  milk', conf: 88, src: { snap: () => (b++, 'high') } }
  ]);
  assert.equal(merged.length, 2);
  const milk = merged.find(x => x.line.includes('milk'));
  assert.equal(milk.conf, 88);
  assert.equal(milk.src.snap(), 'high');
  assert.equal(a, 0);
  assert.deepEqual(mergeEntries(null), []);
});

test('entriesFromData turns OCR lines into receipt entries with snapshots', () => {
  const out = entriesFromData({ lines: [{ text: 'Milk 500ml 45.00', confidence: 81, bbox: { x0: 0, y0: 0, x1: 10, y1: 10 } }, { text: 'TOTAL 45.00', confidence: 99 }] }, () => 'img');
  assert.equal(out.length, 1);
  assert.equal(out[0].line, '500 ml milk');
  assert.equal(out[0].src.snap(), 'img');
  assert.equal(out[0].conf, 81);
});
