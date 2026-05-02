/**
 * Vector Store Service (FAISS-compatible Local Implementation)
 *
 * Implements a local vector store using flat L2/cosine similarity search.
 * Per-user isolated indices for multi-user support.
 * Persists to disk as JSON for durability.
 *
 * Can be replaced with faiss-node or Pinecone for production use.
 */

import fs from 'fs/promises';
import path from 'path';

const VECTOR_STORE_DIR = process.env.VECTOR_STORE_DIR || './vector-store';

// In-memory cache of user indices
const indexCache = new Map();

/**
 * Vector Store class - per-user isolated index
 */
class VectorIndex {
  constructor(userId) {
    this.userId = userId;
    this.vectors = []; // Array of { id, documentId, chunkIndex, embedding, content }
    this.dirty = false;
  }

  /**
   * Add vectors to the index
   */
  addVectors(entries) {
    for (const entry of entries) {
      // Remove existing entry with same id to prevent duplicates
      this.vectors = this.vectors.filter((v) => v.id !== entry.id);
      this.vectors.push({
        id: entry.id,
        documentId: entry.documentId,
        chunkIndex: entry.chunkIndex,
        embedding: entry.embedding,
        content: entry.content,
        documentName: entry.documentName,
      });
    }
    this.dirty = true;
  }

  /**
   * Search for top-k most similar vectors using cosine similarity
   */
  search(queryEmbedding, topK = 5, documentFilter = null) {
    let candidates = this.vectors;

    // Optional: filter by document IDs
    if (documentFilter && documentFilter.length > 0) {
      candidates = candidates.filter((v) =>
        documentFilter.includes(v.documentId)
      );
    }

    if (candidates.length === 0) return [];

    // Calculate cosine similarity for each vector
    const scored = candidates.map((vector) => ({
      ...vector,
      score: cosineSimilarity(queryEmbedding, vector.embedding),
    }));

    // Sort by similarity (highest first) and return top-k
    scored.sort((a, b) => b.score - a.score);

    return scored.slice(0, topK).map((item) => ({
      id: item.id,
      documentId: item.documentId,
      documentName: item.documentName,
      chunkIndex: item.chunkIndex,
      content: item.content,
      score: item.score,
    }));
  }

  /**
   * Remove all vectors for a specific document
   */
  removeByDocumentId(documentId) {
    const before = this.vectors.length;
    this.vectors = this.vectors.filter((v) => v.documentId !== documentId);
    this.dirty = true;
    return before - this.vectors.length;
  }

  /**
   * Get the count of vectors for a specific document
   */
  getDocumentChunkCount(documentId) {
    return this.vectors.filter((v) => v.documentId === documentId).length;
  }

  /**
   * Get total vector count
   */
  get size() {
    return this.vectors.length;
  }
}

/**
 * Cosine similarity between two vectors
 */
function cosineSimilarity(a, b) {
  if (a.length !== b.length) {
    throw new Error(`Vector dimension mismatch: ${a.length} vs ${b.length}`);
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  normA = Math.sqrt(normA);
  normB = Math.sqrt(normB);

  if (normA === 0 || normB === 0) return 0;

  return dotProduct / (normA * normB);
}

/**
 * Get or create a vector index for a user
 */
export const getIndex = async (userId) => {
  const userIdStr = userId.toString();

  if (indexCache.has(userIdStr)) {
    return indexCache.get(userIdStr);
  }

  // Try to load from disk
  const index = new VectorIndex(userIdStr);
  const indexPath = getIndexPath(userIdStr);

  try {
    const data = await fs.readFile(indexPath, 'utf-8');
    const parsed = JSON.parse(data);
    index.vectors = parsed.vectors || [];
    console.log(
      `📂 Loaded vector index for user ${userIdStr}: ${index.vectors.length} vectors`
    );
  } catch (error) {
    // Index doesn't exist yet, start fresh
    console.log(`🆕 Created new vector index for user ${userIdStr}`);
  }

  indexCache.set(userIdStr, index);
  return index;
};

/**
 * Save index to disk
 */
export const saveIndex = async (userId) => {
  const userIdStr = userId.toString();
  const index = indexCache.get(userIdStr);

  if (!index || !index.dirty) return;

  const indexPath = getIndexPath(userIdStr);

  // Ensure directory exists
  await fs.mkdir(path.dirname(indexPath), { recursive: true });

  // Save to disk
  const data = JSON.stringify(
    {
      userId: userIdStr,
      vectorCount: index.vectors.length,
      updatedAt: new Date().toISOString(),
      vectors: index.vectors,
    },
    null,
    0 // No indentation for smaller files
  );

  await fs.writeFile(indexPath, data, 'utf-8');
  index.dirty = false;
  console.log(`💾 Saved vector index for user ${userIdStr}: ${index.vectors.length} vectors`);
};

/**
 * Add document embeddings to user's index
 */
export const addDocumentEmbeddings = async (
  userId,
  documentId,
  documentName,
  chunks,
  embeddings
) => {
  const index = await getIndex(userId);

  const entries = chunks.map((chunk, i) => ({
    id: `${documentId}_chunk_${chunk.index}`,
    documentId: documentId.toString(),
    documentName,
    chunkIndex: chunk.index,
    embedding: embeddings[i],
    content: chunk.content,
  }));

  index.addVectors(entries);
  await saveIndex(userId);

  return entries.length;
};

/**
 * Search user's vector index
 */
export const searchVectors = async (
  userId,
  queryEmbedding,
  topK = 5,
  documentFilter = null
) => {
  const index = await getIndex(userId);
  return index.search(queryEmbedding, topK, documentFilter);
};

/**
 * Remove document vectors from user's index
 */
export const removeDocumentVectors = async (userId, documentId) => {
  const index = await getIndex(userId);
  const removed = index.removeByDocumentId(documentId.toString());
  await saveIndex(userId);
  return removed;
};

/**
 * Get stats for a user's vector store
 */
export const getStats = async (userId) => {
  const index = await getIndex(userId);
  return {
    totalVectors: index.size,
    userId: userId.toString(),
  };
};

/**
 * Get the file path for a user's index
 */
function getIndexPath(userId) {
  return path.join(VECTOR_STORE_DIR, `${userId}.json`);
}

export default {
  getIndex,
  saveIndex,
  addDocumentEmbeddings,
  searchVectors,
  removeDocumentVectors,
  getStats,
};
