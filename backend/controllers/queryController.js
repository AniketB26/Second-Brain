/**
 * Query Controller
 * Handles RAG-based query processing with streaming support.
 * Manages conversations and chat history.
 */

import Conversation from '../models/Conversation.js';
import { generateQueryEmbedding } from '../services/embeddingService.js';
import { searchVectors } from '../services/vectorStoreService.js';
import {
  generateResponse,
  generateStreamingResponse,
  generateTitle,
} from '../services/llmService.js';

// Simple query cache
const queryCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * POST /api/query
 * Process a query using RAG pipeline
 */
export const processQuery = async (req, res) => {
  try {
    const { query, conversationId, documentFilter, stream = true } = req.body;

    if (!query || query.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a query.',
      });
    }

    const userId = req.user._id;
    const topK = parseInt(process.env.TOP_K_RESULTS) || 5;

    // Check cache for identical queries
    const cacheKey = `${userId}_${query.trim().toLowerCase()}`;
    const cached = queryCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return res.json({
        success: true,
        data: cached.data,
        cached: true,
      });
    }

    // Step 1: Generate query embedding
    const queryEmbedding = await generateQueryEmbedding(query);

    // Step 2: Search vector store for relevant chunks
    const relevantChunks = await searchVectors(
      userId,
      queryEmbedding,
      topK,
      documentFilter
    );

    // Step 3: Get or create conversation
    let conversation;
    if (conversationId) {
      conversation = await Conversation.findOne({
        _id: conversationId,
        userId,
      });
    }

    if (!conversation) {
      conversation = await Conversation.create({
        userId,
        title: 'New Conversation',
        messages: [],
      });
    }

    // Get conversation history for context
    const conversationHistory = conversation.messages.slice(-6);

    // Step 4: Handle streaming vs non-streaming
    if (stream) {
      return handleStreamingResponse(
        req,
        res,
        query,
        relevantChunks,
        conversationHistory,
        conversation
      );
    }

    // Non-streaming response
    const answer = await generateResponse(
      query,
      relevantChunks,
      conversationHistory
    );

    // Build source citations
    const sources = relevantChunks.map((chunk) => ({
      documentId: chunk.documentId,
      documentName: chunk.documentName,
      chunkIndex: chunk.chunkIndex,
      relevanceScore: chunk.score,
      textPreview: chunk.content.substring(0, 200) + '...',
    }));

    // Save messages to conversation
    conversation.messages.push(
      { role: 'user', content: query },
      { role: 'assistant', content: answer, sources }
    );

    // Generate title for new conversations
    if (conversation.messages.length === 2) {
      conversation.title = await generateTitle(query);
    }

    await conversation.save();

    // Cache the result
    const responseData = {
      answer,
      sources,
      conversationId: conversation._id,
      conversationTitle: conversation.title,
    };

    queryCache.set(cacheKey, {
      timestamp: Date.now(),
      data: responseData,
    });

    res.json({
      success: true,
      data: responseData,
    });
  } catch (error) {
    console.error('Query error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process your query. Please try again.',
    });
  }
};

/**
 * Handle streaming response using Server-Sent Events
 */
async function handleStreamingResponse(
  req,
  res,
  query,
  relevantChunks,
  conversationHistory,
  conversation
) {
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  // Send sources first
  const sources = relevantChunks.map((chunk) => ({
    documentId: chunk.documentId,
    documentName: chunk.documentName,
    chunkIndex: chunk.chunkIndex,
    relevanceScore: chunk.score,
    textPreview: chunk.content.substring(0, 200) + '...',
  }));

  res.write(
    `data: ${JSON.stringify({ type: 'sources', sources, conversationId: conversation._id })}\n\n`
  );

  // Stream the response
  let fullResponse = '';

  try {
    const stream = generateStreamingResponse(
      query,
      relevantChunks,
      conversationHistory
    );

    for await (const chunk of stream) {
      fullResponse += chunk;
      res.write(`data: ${JSON.stringify({ type: 'chunk', content: chunk })}\n\n`);
    }

    // Save messages to conversation
    conversation.messages.push(
      { role: 'user', content: query },
      { role: 'assistant', content: fullResponse, sources }
    );

    if (conversation.messages.length === 2) {
      conversation.title = await generateTitle(query);
    }

    await conversation.save();

    // Send completion event
    res.write(
      `data: ${JSON.stringify({
        type: 'done',
        conversationId: conversation._id,
        conversationTitle: conversation.title,
      })}\n\n`
    );
  } catch (error) {
    console.error('Streaming error:', error);
    res.write(
      `data: ${JSON.stringify({ type: 'error', message: 'An error occurred while generating the response.' })}\n\n`
    );
  }

  res.end();
}

/**
 * GET /api/query/conversations
 * List all conversations for the user
 */
export const listConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({
      userId: req.user._id,
      isActive: true,
    })
      .sort({ updatedAt: -1 })
      .select('title messages updatedAt')
      .lean();

    const formatted = conversations.map((conv) => ({
      id: conv._id,
      title: conv.title,
      messageCount: conv.messages.length,
      lastMessage: conv.messages[conv.messages.length - 1]?.content?.substring(0, 100),
      updatedAt: conv.updatedAt,
    }));

    res.json({
      success: true,
      data: { conversations: formatted },
    });
  } catch (error) {
    console.error('List conversations error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve conversations.',
    });
  }
};

/**
 * GET /api/query/conversations/:id
 * Get a specific conversation with all messages
 */
export const getConversation = async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found.',
      });
    }

    res.json({
      success: true,
      data: { conversation },
    });
  } catch (error) {
    console.error('Get conversation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve conversation.',
    });
  }
};

/**
 * DELETE /api/query/conversations/:id
 */
export const deleteConversation = async (req, res) => {
  try {
    const result = await Conversation.deleteOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found.',
      });
    }

    res.json({
      success: true,
      message: 'Conversation deleted.',
    });
  } catch (error) {
    console.error('Delete conversation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete conversation.',
    });
  }
};

export default {
  processQuery,
  listConversations,
  getConversation,
  deleteConversation,
};
