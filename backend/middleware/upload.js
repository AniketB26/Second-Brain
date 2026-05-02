import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const ALLOWED_TYPES = {
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
  'text/csv': 'csv',
  'application/csv': 'csv',
};

const ALLOWED_EXTENSIONS = ['.pdf', '.txt', '.md', '.csv'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, process.env.UPLOAD_DIR || './uploads');
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${uuidv4()}${ext}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();

  if (ALLOWED_EXTENSIONS.includes(ext)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        `File type not allowed. Supported types: ${ALLOWED_EXTENSIONS.join(', ')}`
      ),
      false
    );
  }
};

const maxSize = (parseInt(process.env.MAX_FILE_SIZE_MB) || 20) * 1024 * 1024;

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxSize,
    files: 5,
  },
});

export const getFileType = (filename) => {
  const ext = path.extname(filename).toLowerCase().slice(1);
  return ext === 'markdown' ? 'md' : ext;
};

export default upload;
