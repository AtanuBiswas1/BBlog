import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { GEMINI_MODELS, hasGeminiKey } from '../services/geminiClient.js';

const CoWriterState = Annotation.Root({
  topic: Annotation(),
  audience: Annotation(),
  tone: Annotation(),
  outlineText: Annotation(),
  draftHtml: Annotation(),
  polishedHtml: Annotation(),
  seo: Annotation(),
});

function getModel(temperature = 0.6) {
  return new ChatGoogleGenerativeAI({
    model: GEMINI_MODELS.text,
    apiKey: process.env.GEMINI_API_KEY,
    temperature,
  });
}

async function outlineNode(state) {
  const model = getModel(0.5);
  const res = await model.invoke(
    `Create a clear 4-section blog outline for the topic: "${state.topic}".
Target audience: ${state.audience || 'developers and tech readers'}.
Tone: ${state.tone || 'practical and engaging'}.
Return concise bullet points only.`
  );
  return { outlineText: typeof res.content === 'string' ? res.content : JSON.stringify(res.content) };
}

async function draftNode(state) {
  const model = getModel(0.7);
  const res = await model.invoke(
    `Write a well-structured blog post in clean semantic HTML (use <h2>, <h3>, <p>, <ul>, <li>, <pre><code>, <strong>; do NOT include <html> or <body> tags).
Topic: "${state.topic}"
Tone: ${state.tone || 'practical and engaging'}
Outline:
${state.outlineText}`
  );
  const raw = typeof res.content === 'string' ? res.content : String(res.content);
  return { draftHtml: raw.replace(/^```html\s*/i, '').replace(/```$/i, '').trim() };
}

async function polishNode(state) {
  const model = getModel(0.3);
  const res = await model.invoke(
    `You are an expert tech editor. Improve clarity, flow, and readability of this HTML article while keeping all valid HTML tags intact. Return ONLY the improved HTML:
${state.draftHtml}`
  );
  const raw = typeof res.content === 'string' ? res.content : String(res.content);
  return { polishedHtml: raw.replace(/^```html\s*/i, '').replace(/```$/i, '').trim() };
}

async function seoNode(state) {
  const model = getModel(0.2);
  const res = await model.invoke(
    `Based on this article, return ONLY a valid JSON object (no markdown fences) with keys:
"title" (catchy SEO title under 75 chars),
"excerpt" (engaging 1-2 sentence summary under 170 chars),
"tags" (array of 3-5 short tag strings).

Article:
${state.polishedHtml.slice(0, 2500)}`
  );
  const raw = (typeof res.content === 'string' ? res.content : String(res.content))
    .replace(/^```json\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return { seo: JSON.parse(raw) };
  } catch {
    return {
      seo: {
        title: state.topic.slice(0, 75),
        excerpt: `Deep dive into ${state.topic}.`,
        tags: ['Tech', 'Guide'],
      },
    };
  }
}

const workflow = new StateGraph(CoWriterState)
  .addNode('outline', outlineNode)
  .addNode('draft', draftNode)
  .addNode('polish', polishNode)
  .addNode('seo_metadata', seoNode)
  .addEdge(START, 'outline')
  .addEdge('outline', 'draft')
  .addEdge('draft', 'polish')
  .addEdge('polish', 'seo_metadata')
  .addEdge('seo_metadata', END)
  .compile();

export async function* streamCoWriterGraph({ topic, audience, tone }) {
  if (!hasGeminiKey()) {
    yield { step: 'outline', data: { outline: `• Introduction to ${topic}\n• Core Concepts\n• Practical Implementation\n• Key Takeaways` } };
    yield {
      step: 'draft',
      data: {
        draftHtml: `<h2>Introduction to ${topic}</h2><p>Configure <code>GEMINI_API_KEY</code> in <code>server/.env</code> to stream live LangGraph + Gemini generations.</p>`,
      },
    };
    yield {
      step: 'polish',
      data: {
        polishedHtml: `<h2>Introduction to ${topic}</h2><p>This is a local preview draft. Add your <strong>GEMINI_API_KEY</strong> in <code>server/.env</code> to unlock full LangGraph multi-agent writing.</p>`,
      },
    };
    yield {
      step: 'seo_metadata',
      data: {
        seo: {
          title: topic,
          excerpt: `A practical walkthrough of ${topic}.`,
          tags: ['Guide', 'BBlog'],
        },
      },
    };
    return;
  }

  const stream = await workflow.stream(
    { topic, audience: audience || 'developers', tone: tone || 'insightful' },
    { streamMode: 'updates' }
  );

  for await (const chunk of stream) {
    const [step, data] = Object.entries(chunk)[0];
    if (step === 'outline') {
      yield { step, data: { outline: data.outlineText } };
    } else {
      yield { step, data };
    }
  }
}
