/**
 * LLM Service
 * Configurable LLM integration supporting Groq (Llama 3.3 70B) and OpenAI GPT.
 * Supports both streaming and non-streaming responses.
 */

import Groq from 'groq-sdk';
import OpenAI from 'openai';

let groqClient = null;
let openaiClient = null;

const getGroqClient = () => {
  if (!groqClient) {
    groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return groqClient;
};

const getOpenAIClient = () => {
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
};

/**
 * Build the RAG system prompt
 */
const buildSystemPrompt = () => {
  return `You are "Second Brain", an AI knowledge assistant. Your job is to answer the user's questions STRICTLY based on the provided context from their personal knowledge base.

RULES:
1. Only use information from the provided context to answer questions.
2. If the context doesn't contain relevant information, say: "I couldn't find relevant information in your knowledge base for this question."
3. Always cite which document(s) your answer is based on.
4. Be concise, accurate, and helpful.
5. If the context partially answers the question, provide what you can and note what's missing.
6. Never make up information that isn't in the context.
7. Format your responses in clean markdown when appropriate.`;
};

/**
 * Build the user prompt with context
 */
const buildUserPrompt = (query, contextChunks) => {
  if (!contextChunks || contextChunks.length === 0) {
    return `Question: ${query}\n\nNo relevant context was found in the knowledge base.`;
  }

  const contextText = contextChunks
    .map(
      (chunk, i) =>
        `--- Source ${i + 1}: "${chunk.documentName}" (Relevance: ${(chunk.score * 100).toFixed(1)}%) ---\n${chunk.content}`
    )
    .join('\n\n');

  return `Context from knowledge base:\n\n${contextText}\n\n---\n\nQuestion: ${query}`;
};

/**
 * Generate a response using the configured LLM
 */
export const generateResponse = async (
  query,
  contextChunks,
  conversationHistory = []
) => {
  const provider = process.env.LLM_PROVIDER || 'groq';

  const messages = [
    { role: 'system', content: buildSystemPrompt() },
    ...conversationHistory.slice(-6).map((msg) => ({
      role: msg.role,
      content: msg.content,
    })),
    { role: 'user', content: buildUserPrompt(query, contextChunks) },
  ];

  switch (provider) {
    case 'groq':
      return generateGroqResponse(messages);
    case 'openai':
      return generateOpenAIResponse(messages);
    default:
      throw new Error(`Unsupported LLM provider: ${provider}`);
  }
};

/**
 * Generate streaming response
 */
export const generateStreamingResponse = async function* (
  query,
  contextChunks,
  conversationHistory = []
) {
  const provider = process.env.LLM_PROVIDER || 'groq';

  const messages = [
    { role: 'system', content: buildSystemPrompt() },
    ...conversationHistory.slice(-6).map((msg) => ({
      role: msg.role,
      content: msg.content,
    })),
    { role: 'user', content: buildUserPrompt(query, contextChunks) },
  ];

  switch (provider) {
    case 'groq':
      yield* streamGroqResponse(messages);
      break;
    case 'openai':
      yield* streamOpenAIResponse(messages);
      break;
    default:
      throw new Error(`Unsupported LLM provider: ${provider}`);
  }
};

/**
 * Groq (Llama 3.3 70B) response
 */
async function generateGroqResponse(messages) {
  const client = getGroqClient();
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

  const completion = await client.chat.completions.create({
    model,
    messages,
    temperature: 0.3,
    max_tokens: 2048,
    top_p: 0.9,
  });

  return completion.choices[0]?.message?.content || '';
}

/**
 * OpenAI GPT response
 */
async function generateOpenAIResponse(messages) {
  const client = getOpenAIClient();
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const completion = await client.chat.completions.create({
    model,
    messages,
    temperature: 0.3,
    max_tokens: 2048,
  });

  return completion.choices[0]?.message?.content || '';
}

/**
 * Groq streaming response
 */
async function* streamGroqResponse(messages) {
  const client = getGroqClient();
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

  const stream = await client.chat.completions.create({
    model,
    messages,
    temperature: 0.3,
    max_tokens: 2048,
    stream: true,
  });

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) yield delta;
  }
}

/**
 * OpenAI streaming response
 */
async function* streamOpenAIResponse(messages) {
  const client = getOpenAIClient();
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const stream = await client.chat.completions.create({
    model,
    messages,
    temperature: 0.3,
    max_tokens: 2048,
    stream: true,
  });

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) yield delta;
  }
}

/**
 * Generate a conversation title from the first message
 */
export const generateTitle = async (firstMessage) => {
  try {
    const provider = process.env.LLM_PROVIDER || 'groq';
    const messages = [
      {
        role: 'system',
        content:
          'Generate a concise 3-6 word title for this conversation based on the user\'s first message. Return ONLY the title, no quotes or extra text.',
      },
      { role: 'user', content: firstMessage },
    ];

    if (provider === 'groq') {
      return await generateGroqResponse(messages);
    } else {
      return await generateOpenAIResponse(messages);
    }
  } catch {
    return 'New Conversation';
  }
};

export default {
  generateResponse,
  generateStreamingResponse,
  generateTitle,
};
