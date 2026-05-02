/**
 * Text Chunking Service
 * Splits text into manageable chunks with configurable size and overlap.
 * Preserves semantic boundaries (paragraphs, sentences) where possible.
 */

const DEFAULT_CHUNK_SIZE = parseInt(process.env.CHUNK_SIZE) || 1500;
const DEFAULT_CHUNK_OVERLAP = parseInt(process.env.CHUNK_OVERLAP) || 200;

/**
 * Estimate token count (rough approximation: ~4 chars per token)
 */
const estimateTokens = (text) => Math.ceil(text.length / 4);

/**
 * Split text into chunks with overlap, preserving semantic boundaries
 */
export const chunkText = (
  text,
  chunkSize = DEFAULT_CHUNK_SIZE,
  chunkOverlap = DEFAULT_CHUNK_OVERLAP
) => {
  if (!text || text.trim().length === 0) return [];

  // Clean the text
  const cleanedText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Split by paragraphs first
  const paragraphs = cleanedText.split(/\n\s*\n/);

  const chunks = [];
  let currentChunk = '';
  let currentTokens = 0;

  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim();
    if (!trimmedParagraph) continue;

    const paragraphTokens = estimateTokens(trimmedParagraph);

    // If a single paragraph exceeds chunk size, split by sentences
    if (paragraphTokens > chunkSize) {
      // First, save current chunk if exists
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
        currentChunk = '';
        currentTokens = 0;
      }

      // Split long paragraph by sentences
      const sentences = trimmedParagraph.split(/(?<=[.!?])\s+/);
      for (const sentence of sentences) {
        const sentenceTokens = estimateTokens(sentence);

        if (currentTokens + sentenceTokens > chunkSize && currentChunk.trim()) {
          chunks.push(currentChunk.trim());

          // Apply overlap: keep the last portion of the chunk
          const overlapText = getOverlapText(currentChunk, chunkOverlap);
          currentChunk = overlapText ? overlapText + ' ' + sentence : sentence;
          currentTokens = estimateTokens(currentChunk);
        } else {
          currentChunk += (currentChunk ? ' ' : '') + sentence;
          currentTokens += sentenceTokens;
        }
      }
    } else if (currentTokens + paragraphTokens > chunkSize && currentChunk.trim()) {
      // Current chunk is full, save it and start new one with overlap
      chunks.push(currentChunk.trim());

      const overlapText = getOverlapText(currentChunk, chunkOverlap);
      currentChunk = overlapText
        ? overlapText + '\n\n' + trimmedParagraph
        : trimmedParagraph;
      currentTokens = estimateTokens(currentChunk);
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph;
      currentTokens += paragraphTokens;
    }
  }

  // Don't forget the last chunk
  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  // Add metadata to each chunk
  return chunks.map((content, index) => ({
    content,
    index,
    tokenCount: estimateTokens(content),
    charCount: content.length,
  }));
};

/**
 * Extract overlap text from the end of a chunk
 */
function getOverlapText(text, overlapChars) {
  if (!text || overlapChars <= 0) return '';

  const chars = overlapChars * 4; // Convert token-like overlap to chars
  if (text.length <= chars) return text;

  // Try to break at a sentence boundary within the overlap region
  const overlapRegion = text.slice(-chars);
  const sentenceBreak = overlapRegion.search(/(?<=[.!?])\s+/);

  if (sentenceBreak > 0) {
    return overlapRegion.slice(sentenceBreak).trim();
  }

  // Fall back to word boundary
  const wordBreak = overlapRegion.indexOf(' ');
  if (wordBreak > 0) {
    return overlapRegion.slice(wordBreak).trim();
  }

  return overlapRegion;
}

export default { chunkText };
