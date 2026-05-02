/**
 * Embedding Service
 * Generates vector embeddings using OpenAI or HuggingFace models.
 * Supports batching for efficient processing.
 */

import OpenAI from 'openai';

let openaiClient = null;

const getOpenAIClient = () => {
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }
  return openaiClient;
};

/**
 * Generate embeddings for an array of text chunks
 * Uses batching to avoid rate limits
 */
export const generateEmbeddings = async (texts, batchSize = 20) => {
  const provider = process.env.EMBEDDING_PROVIDER || 'openai';

  switch (provider) {
    case 'openai':
      return generateOpenAIEmbeddings(texts, batchSize);
    case 'huggingface':
      return generateHuggingFaceEmbeddings(texts, batchSize);
    default:
      throw new Error(`Unsupported embedding provider: ${provider}`);
  }
};

/**
 * Generate embeddings using OpenAI's API
 */
async function generateOpenAIEmbeddings(texts, batchSize) {
  const client = getOpenAIClient();
  const model = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';
  const allEmbeddings = [];

  // Process in batches
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);

    try {
      const response = await client.embeddings.create({
        model,
        input: batch,
      });

      const embeddings = response.data
        .sort((a, b) => a.index - b.index)
        .map((item) => item.embedding);

      allEmbeddings.push(...embeddings);
    } catch (error) {
      console.error(`Embedding batch error (${i}-${i + batchSize}):`, error.message);
      throw new Error(`Failed to generate embeddings: ${error.message}`);
    }

    // Small delay between batches to respect rate limits
    if (i + batchSize < texts.length) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  return allEmbeddings;
}

/**
 * Generate embeddings using HuggingFace Inference API
 * Uses the sentence-transformers/all-MiniLM-L6-v2 model by default
 */
async function generateHuggingFaceEmbeddings(texts, batchSize) {
  const model = process.env.EMBEDDING_MODEL || 'sentence-transformers/all-MiniLM-L6-v2';
  const apiKey = process.env.HUGGINGFACE_API_KEY;

  if (!apiKey) {
    throw new Error('HUGGINGFACE_API_KEY is required for HuggingFace embeddings');
  }

  const allEmbeddings = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);

    try {
      const response = await fetch(
        `https://api-inference.huggingface.co/pipeline/feature-extraction/${model}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            inputs: batch,
            options: { wait_for_model: true },
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`HuggingFace API error: ${response.statusText}`);
      }

      const embeddings = await response.json();
      allEmbeddings.push(...embeddings);
    } catch (error) {
      console.error(`HF Embedding batch error:`, error.message);
      throw new Error(`Failed to generate embeddings: ${error.message}`);
    }

    if (i + batchSize < texts.length) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  return allEmbeddings;
}

/**
 * Generate a single embedding for a query string
 */
export const generateQueryEmbedding = async (query) => {
  const embeddings = await generateEmbeddings([query]);
  return embeddings[0];
};

/**
 * Get the dimension of embeddings for the current model
 */
export const getEmbeddingDimension = () => {
  const provider = process.env.EMBEDDING_PROVIDER || 'openai';
  const model = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';

  const dimensions = {
    'text-embedding-3-small': 1536,
    'text-embedding-3-large': 3072,
    'text-embedding-ada-002': 1536,
    'sentence-transformers/all-MiniLM-L6-v2': 384,
    'sentence-transformers/all-mpnet-base-v2': 768,
  };

  return dimensions[model] || 1536;
};

export default { generateEmbeddings, generateQueryEmbedding, getEmbeddingDimension };
