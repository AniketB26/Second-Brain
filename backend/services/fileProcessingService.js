/**
 * File Processing Service
 * Extracts text content from uploaded files (PDF, TXT, MD, CSV).
 */

import fs from 'fs/promises';
import path from 'path';
import pdfParse from 'pdf-parse';
import { parse as csvParse } from 'csv-parse/sync';

/**
 * Extract text from a file based on its type
 */
export const extractText = async (filePath, fileType) => {
  switch (fileType) {
    case 'pdf':
      return extractPdfText(filePath);
    case 'txt':
    case 'md':
      return extractPlainText(filePath);
    case 'csv':
      return extractCsvText(filePath);
    default:
      throw new Error(`Unsupported file type: ${fileType}`);
  }
};

/**
 * Extract text from PDF files
 */
async function extractPdfText(filePath) {
  const dataBuffer = await fs.readFile(filePath);
  const data = await pdfParse(dataBuffer);

  return {
    text: data.text,
    metadata: {
      pages: data.numpages,
      info: data.info,
    },
  };
}

/**
 * Extract text from plain text / markdown files
 */
async function extractPlainText(filePath) {
  const text = await fs.readFile(filePath, 'utf-8');

  return {
    text,
    metadata: {
      lineCount: text.split('\n').length,
      encoding: 'utf-8',
    },
  };
}

/**
 * Extract text from CSV files
 * Converts each row into a readable text format
 */
async function extractCsvText(filePath) {
  const content = await fs.readFile(filePath, 'utf-8');

  const records = csvParse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  if (records.length === 0) {
    return { text: '', metadata: { rows: 0, columns: [] } };
  }

  const columns = Object.keys(records[0]);

  // Convert CSV rows to readable text
  const textParts = records.map((row, index) => {
    const fields = columns
      .map((col) => `${col}: ${row[col]}`)
      .filter((f) => f.split(': ')[1]) // Skip empty fields
      .join(', ');
    return `Row ${index + 1}: ${fields}`;
  });

  return {
    text: textParts.join('\n'),
    metadata: {
      rows: records.length,
      columns,
    },
  };
}

/**
 * Delete a file from the filesystem
 */
export const deleteFile = async (filePath) => {
  try {
    await fs.unlink(filePath);
    return true;
  } catch (error) {
    console.error(`Failed to delete file: ${filePath}`, error);
    return false;
  }
};

export default { extractText, deleteFile };
