import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify, estimateReadingTime, extractPreviewHtml, chunkText } from '../src/utils/text.js';
import { moderateCommentWithGraph } from '../src/agents/moderationGraph.js';
import { streamCoWriterGraph } from '../src/agents/coWriterGraph.js';

test('slugify formats titles cleanly', () => {
  assert.equal(slugify('Hello World! Neon + pgvector 2.0'), 'hello-world-neon-pgvector-20');
});

test('estimateReadingTime calculates minimum 1 minute', () => {
  assert.equal(estimateReadingTime('<p>Short post</p>'), 1);
  const longText = Array(450).fill('word').join(' ');
  assert.equal(estimateReadingTime(longText), 3);
});

test('extractPreviewHtml truncates long paywalled articles', () => {
  const html = `<p>${'A'.repeat(400)}</p><p>${'B'.repeat(400)}</p>`;
  const preview = extractPreviewHtml(html, 500);
  assert.ok(preview.includes('AAA'));
  assert.ok(!preview.includes('BBB'));
});

test('chunkText splits long articles with overlap', () => {
  const chunks = chunkText('x'.repeat(1500), 800, 100);
  assert.ok(chunks.length >= 2);
});

test('LangGraph moderation rejects promotional spam', async () => {
  const res = await moderateCommentWithGraph('Buy followers now for cheap');
  assert.equal(res.status, 'rejected');
});

test('LangGraph CoWriter streams all 4 workflow stages', async () => {
  const steps = [];
  for await (const evt of streamCoWriterGraph({ topic: 'Test Architecture' })) {
    steps.push(evt.step);
  }
  assert.deepEqual(steps, ['outline', 'draft', 'polish', 'seo_metadata']);
});
