import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { retrieveRagChunks } from '../services/embeddingService.js';
import { GEMINI_MODELS, hasGeminiKey } from '../services/geminiClient.js';

const RagState = Annotation.Root({
  question: Annotation(),
  postId: Annotation(),
  chunks: Annotation(),
  answer: Annotation(),
  sources: Annotation(),
});

async function retrieveNode(state) {
  const chunks = await retrieveRagChunks(state.question, state.postId || null, 5);
  const uniqueSources = [];
  const seen = new Set();
  for (const c of chunks) {
    if (!seen.has(c.post_id)) {
      seen.add(c.post_id);
      uniqueSources.push({ id: c.post_id, title: c.title, slug: c.slug });
    }
  }
  return { chunks, sources: uniqueSources };
}

async function answerNode(state) {
  if (!hasGeminiKey()) {
    return {
      answer:
        'RAG search needs `GEMINI_API_KEY` configured in `server/.env` to generate vector embeddings and synthesize answers.',
    };
  }

  if (!state.chunks || state.chunks.length === 0) {
    return {
      answer:
        'I could not find indexed content matching your question yet. Try publishing or re-saving posts after setting `GEMINI_API_KEY` so their embeddings are stored in Neon pgvector.',
    };
  }

  const contextBlock = state.chunks
    .map((c, i) => `[Source ${i + 1}: ${c.title}]\n${c.chunk_text}`)
    .join('\n\n---\n\n');

  const model = new ChatGoogleGenerativeAI({
    model: GEMINI_MODELS.text,
    apiKey: process.env.GEMINI_API_KEY,
    temperature: 0.3,
  });

  const res = await model.invoke(
    `You are BBlog AI Assistant. Answer the user's question concisely using ONLY the provided blog excerpts. Cite source titles naturally when helpful.

Context:
${contextBlock}

Question: ${state.question}`
  );

  return { answer: typeof res.content === 'string' ? res.content : String(res.content) };
}

const ragWorkflow = new StateGraph(RagState)
  .addNode('retrieve', retrieveNode)
  .addNode('synthesize', answerNode)
  .addEdge(START, 'retrieve')
  .addEdge('retrieve', 'synthesize')
  .addEdge('synthesize', END)
  .compile();

export async function runRagChat({ question, postId = null }) {
  const result = await ragWorkflow.invoke({ question, postId, chunks: [], answer: '', sources: [] });
  return { answer: result.answer, sources: result.sources };
}
