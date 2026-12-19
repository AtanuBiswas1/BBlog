import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { GEMINI_MODELS, hasGeminiKey } from '../services/geminiClient.js';

const ModerationState = Annotation.Root({
  text: Annotation(),
  status: Annotation(), // 'approved' | 'pending' | 'rejected'
  reason: Annotation(),
});

async function ruleCheckNode(state) {
  const lower = state.text.toLowerCase();
  const spamSignals = ['buy followers', 'free crypto', 'viagra', 'casino', 'click here to win'];
  if (spamSignals.some((s) => lower.includes(s))) {
    return { status: 'rejected', reason: 'Detected promotional spam keywords' };
  }
  return { status: 'needs_ai', reason: '' };
}

async function aiModerationNode(state) {
  if (!hasGeminiKey()) {
    return { status: 'approved', reason: '' };
  }

  try {
    const model = new ChatGoogleGenerativeAI({
      model: GEMINI_MODELS.fast,
      apiKey: process.env.GEMINI_API_KEY,
      temperature: 0,
    });
    const res = await model.invoke(
      `Classify this blog comment for safety and spam.
Return ONLY valid JSON: {"status": "approved" | "pending" | "rejected", "reason": "short reason"}.
- "approved": constructive, normal, or mild disagreement
- "pending": borderline rude or suspicious link
- "rejected": hate speech, harassment, explicit abuse, or obvious spam

Comment: "${state.text.replace(/"/g, '\\"')}"`
    );
    const raw = (typeof res.content === 'string' ? res.content : String(res.content))
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(raw);
    if (['approved', 'pending', 'rejected'].includes(parsed.status)) {
      return { status: parsed.status, reason: parsed.reason || '' };
    }
  } catch {
    // Fail open on transient AI parsing errors
  }
  return { status: 'approved', reason: '' };
}

function routeAfterRules(state) {
  return state.status === 'rejected' ? END : 'ai_moderation';
}

const moderationWorkflow = new StateGraph(ModerationState)
  .addNode('rule_check', ruleCheckNode)
  .addNode('ai_moderation', aiModerationNode)
  .addEdge(START, 'rule_check')
  .addConditionalEdges('rule_check', routeAfterRules)
  .addEdge('ai_moderation', END)
  .compile();

export async function moderateCommentWithGraph(text) {
  const result = await moderationWorkflow.invoke({ text, status: 'approved', reason: '' });
  return { status: result.status, reason: result.reason };
}
