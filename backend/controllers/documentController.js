/**
 * Document Controller
 * Handles document upload, processing, listing, and deletion.
 * Orchestrates the full pipeline: upload → extract → chunk → embed → store.
 */

import Document from '../models/Document.js';
import { extractText, deleteFile } from '../services/fileProcessingService.js';
import { chunkText } from '../services/chunkingService.js';
import { generateEmbeddings } from '../services/embeddingService.js';
import {
  addDocumentEmbeddings,
  removeDocumentVectors,
  getStats,
} from '../services/vectorStoreService.js';
import { getFileType } from '../middleware/upload.js';

/**
 * POST /api/documents/upload
 * Upload and process one or more documents
 */
export const uploadDocuments = async (req, res) => {
  const uploadedDocs = [];
  const errors = [];

  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No files uploaded.',
      });
    }

    // Process each file
    for (const file of req.files) {
      try {
        const fileType = getFileType(file.originalname);

        // Create document record
        const doc = await Document.create({
          userId: req.user._id,
          fileName: file.filename,
          originalName: file.originalname,
          fileType,
          fileSize: file.size,
          filePath: file.path,
          status: 'processing',
        });

        // Process in background (don't block response)
        processDocument(doc, req.user._id).catch((error) => {
          console.error(`Failed to process document ${doc._id}:`, error);
        });

        uploadedDocs.push({
          id: doc._id,
          fileName: doc.originalName,
          fileType: doc.fileType,
          fileSize: doc.fileSize,
          status: doc.status,
        });
      } catch (error) {
        errors.push({
          fileName: file.originalname,
          error: error.message,
        });
      }
    }

    res.status(201).json({
      success: true,
      message: `${uploadedDocs.length} file(s) uploaded and processing started.`,
      data: {
        documents: uploadedDocs,
        errors: errors.length > 0 ? errors : undefined,
      },
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload documents.',
    });
  }
};

/**
 * Process a single document: extract text → chunk → embed → store
 */
async function processDocument(doc, userId) {
  try {
    console.log(`📄 Processing: ${doc.originalName}`);

    // Step 1: Extract text
    const { text, metadata } = await extractText(doc.filePath, doc.fileType);

    if (!text || text.trim().length === 0) {
      doc.status = 'error';
      doc.errorMessage = 'No text content could be extracted from this file.';
      await doc.save();
      return;
    }

    // Step 2: Chunk text
    const chunks = chunkText(text);
    console.log(`  📝 Created ${chunks.length} chunks`);

    if (chunks.length === 0) {
      doc.status = 'error';
      doc.errorMessage = 'File content is too short to process.';
      await doc.save();
      return;
    }

    // Step 3: Generate embeddings
    const chunkTexts = chunks.map((c) => c.content);
    const embeddings = await generateEmbeddings(chunkTexts);
    console.log(`  🧮 Generated ${embeddings.length} embeddings`);

    // Step 4: Store in vector store
    const stored = await addDocumentEmbeddings(
      userId,
      doc._id,
      doc.originalName,
      chunks,
      embeddings
    );
    console.log(`  💾 Stored ${stored} vectors`);

    // Step 5: Update document record
    doc.chunkCount = chunks.length;
    doc.totalTokens = chunks.reduce((sum, c) => sum + c.tokenCount, 0);
    doc.status = 'ready';
    doc.metadata = {
      ...metadata,
      textLength: text.length,
      avgChunkSize: Math.round(text.length / chunks.length),
    };
    await doc.save();

    console.log(`  ✅ Document ready: ${doc.originalName}`);
  } catch (error) {
    console.error(`  ❌ Processing failed: ${doc.originalName}`, error);
    doc.status = 'error';
    doc.errorMessage = error.message;
    await doc.save();
  }
}

/**
 * GET /api/documents
 * List all documents for the authenticated user
 */
export const listDocuments = async (req, res) => {
  try {
    const documents = await Document.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .select('-filePath');

    const stats = await getStats(req.user._id);

    res.json({
      success: true,
      data: {
        documents,
        stats: {
          totalDocuments: documents.length,
          totalChunks: stats.totalVectors,
          readyDocuments: documents.filter((d) => d.status === 'ready').length,
          processingDocuments: documents.filter((d) => d.status === 'processing')
            .length,
        },
      },
    });
  } catch (error) {
    console.error('List documents error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve documents.',
    });
  }
};

/**
 * GET /api/documents/:id
 * Get a single document's details
 */
export const getDocument = async (req, res) => {
  try {
    const doc = await Document.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).select('-filePath');

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    res.json({
      success: true,
      data: { document: doc },
    });
  } catch (error) {
    console.error('Get document error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve document.',
    });
  }
};

/**
 * DELETE /api/documents/:id
 * Delete a document and its embeddings
 */
export const deleteDocument = async (req, res) => {
  try {
    const doc = await Document.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    // Remove vectors from store
    const removedVectors = await removeDocumentVectors(req.user._id, doc._id);
    console.log(`🗑️ Removed ${removedVectors} vectors for document ${doc.originalName}`);

    // Delete file from disk
    await deleteFile(doc.filePath);

    // Delete from database
    await Document.deleteOne({ _id: doc._id });

    res.json({
      success: true,
      message: `Document "${doc.originalName}" deleted successfully.`,
      data: { removedVectors },
    });
  } catch (error) {
    console.error('Delete document error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete document.',
    });
  }
};

export default {
  uploadDocuments,
  listDocuments,
  getDocument,
  deleteDocument,
};
