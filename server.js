const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const pdfParse = require('pdf-parse');
const sharp = require('sharp');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configure multer for file uploads
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Helper function to download file from URL
async function downloadFile(url) {
  try {
    const response = await axios.get(url, { 
      responseType: 'arraybuffer',
      timeout: 30000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'application/pdf,image/*,*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
      }
    });
    return Buffer.from(response.data);
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      const statusText = error.response.statusText;
      throw new Error(`Failed to download file: HTTP ${status} ${statusText}. The server may be blocking requests or the file may not be accessible.`);
    }
    throw new Error(`Failed to download file: ${error.message}`);
  }
}

// Helper function to process PDF
async function processPDF(buffer) {
  try {
    const data = await pdfParse(buffer);
    return data.text;
  } catch (error) {
    throw new Error(`Failed to parse PDF: ${error.message}`);
  }
}

// Helper function to process image
async function processImage(buffer) {
  try {
    // Convert image to base64 for Gemini
    const base64 = buffer.toString('base64');
    return base64;
  } catch (error) {
    throw new Error(`Failed to process image: ${error.message}`);
  }
}

// Helper function to get file type from URL
function getFileType(url) {
  const extension = url.split('.').pop().toLowerCase();
  if (['pdf'].includes(extension)) return 'pdf';
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(extension)) return 'image';
  return 'unknown';
}

// Helper function to get MIME type from file extension
function getMimeType(filename) {
  const extension = filename.split('.').pop().toLowerCase();
  const mimeTypes = {
    'pdf': 'application/pdf',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'gif': 'image/gif',
    'bmp': 'image/bmp',
    'webp': 'image/webp'
  };
  return mimeTypes[extension] || 'application/octet-stream';
}

// Helper function to check if file type is supported
function isSupportedFileType(filename) {
  const extension = filename.split('.').pop().toLowerCase();
  return ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(extension);
}

// Unified function to process any file with Gemini
async function processWithGemini(fileBuffer, filename, question, retries = 3) {
  const mimeType = getMimeType(filename);
  
  const fileData = {
    inlineData: {
      mimeType: mimeType,
      data: fileBuffer.toString('base64')
    }
  };

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
      const result = await model.generateContent([question, fileData]);
      const response = await result.response;
      return response.text();
    } catch (error) {
      // If it's a 503 error and we have retries left, wait and try again
      if (error.message.includes('503') && attempt < retries) {
        console.log(`Attempt ${attempt} failed with 503, retrying in ${attempt * 2} seconds...`);
        await new Promise(resolve => setTimeout(resolve, attempt * 2000));
        continue;
      }
      
      // If it's not a 503 or we're out of retries, throw the error
      throw error;
    }
  }
}

// Route for URL-based analysis
app.post('/api/analyze-url', async (req, res) => {
  try {
    const { fileUrl, question } = req.body;

    if (!fileUrl || !question) {
      return res.status(400).json({
        success: false,
        error: 'Both fileUrl and question are required'
      });
    }

    // Extract filename from URL and add extension if missing
    let filename = fileUrl.split('/').pop() || 'file';
    
    // If no extension, try to detect from URL or default to jpg for images
    if (!filename.includes('.')) {
      if (fileUrl.includes('placeholder') || fileUrl.includes('image')) {
        filename = 'image.jpg';
      } else {
        filename = 'file.pdf';
      }
    }
    
    // Check if file type is supported
    if (!isSupportedFileType(filename)) {
      return res.status(400).json({
        success: false,
        error: 'Unsupported file type. Please provide PDF or image files.'
      });
    }

    // Download the file
    const fileBuffer = await downloadFile(fileUrl);

    // Process with Gemini
    const answer = await processWithGemini(fileBuffer, filename, question);

    res.json({
      success: true,
      answer: answer,
      question: question,
      source: 'url',
      fileName: filename
    });

  } catch (error) {
    console.error('Error processing URL request:', error);
    
    let statusCode = 500;
    let errorMessage = error.message;
    
    if (error.message.includes('403')) {
      statusCode = 400;
      errorMessage = 'Access denied (403). The file URL may be protected or require authentication.';
    } else if (error.message.includes('404')) {
      statusCode = 400;
      errorMessage = 'File not found (404). Please check the URL and try again.';
    } else if (error.message.includes('Failed to download file')) {
      statusCode = 400;
      errorMessage = error.message;
    } else if (error.message.includes('503')) {
      statusCode = 503;
      errorMessage = 'Gemini service is temporarily overloaded. Please try again in a few minutes.';
    }
    
    res.status(statusCode).json({
      success: false,
      error: errorMessage
    });
  }
});

// Route for file upload analysis
app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    const { question } = req.body;
    const file = req.file;

    if (!file || !question) {
      return res.status(400).json({
        success: false,
        error: 'Both file and question are required'
      });
    }

    // Check if file type is supported
    if (!isSupportedFileType(file.originalname)) {
      return res.status(400).json({
        success: false,
        error: 'Unsupported file type. Please provide PDF or image files.'
      });
    }

    // Process with Gemini
    const answer = await processWithGemini(file.buffer, file.originalname, question);

    res.json({
      success: true,
      answer: answer,
      question: question,
      source: 'upload',
      fileName: file.originalname,
      fileSize: file.size
    });

  } catch (error) {
    console.error('Error processing upload request:', error);
    
    let statusCode = 500;
    let errorMessage = error.message;
    
    if (error.message.includes('503')) {
      statusCode = 503;
      errorMessage = 'Gemini service is temporarily overloaded. Please try again in a few minutes.';
    }
    
    res.status(statusCode).json({
      success: false,
      error: errorMessage
    });
  }
});

// Legacy endpoint for backward compatibility
app.post('/api/analyze', async (req, res) => {
  try {
    const { fileUrl, question } = req.body;

    if (!fileUrl || !question) {
      return res.status(400).json({
        success: false,
        error: 'Both fileUrl and question are required'
      });
    }

    // Extract filename from URL and add extension if missing
    let filename = fileUrl.split('/').pop() || 'file';
    
    // If no extension, try to detect from URL or default to jpg for images
    if (!filename.includes('.')) {
      if (fileUrl.includes('placeholder') || fileUrl.includes('image')) {
        filename = 'image.jpg';
      } else {
        filename = 'file.pdf';
      }
    }
    
    // Check if file type is supported
    if (!isSupportedFileType(filename)) {
      return res.status(400).json({
        success: false,
        error: 'Unsupported file type. Please provide PDF or image files.'
      });
    }

    // Download the file
    const fileBuffer = await downloadFile(fileUrl);

    // Process with Gemini
    const answer = await processWithGemini(fileBuffer, filename, question);

    res.json({
      success: true,
      answer: answer,
      question: question,
      source: 'url',
      fileName: filename
    });

  } catch (error) {
    console.error('Error processing request:', error);
    
    let statusCode = 500;
    let errorMessage = error.message;
    
    if (error.message.includes('403')) {
      statusCode = 400;
      errorMessage = 'Access denied (403). The file URL may be protected or require authentication.';
    } else if (error.message.includes('404')) {
      statusCode = 400;
      errorMessage = 'File not found (404). Please check the URL and try again.';
    } else if (error.message.includes('Failed to download file')) {
      statusCode = 400;
      errorMessage = error.message;
    } else if (error.message.includes('503')) {
      statusCode = 503;
      errorMessage = 'Gemini service is temporarily overloaded. Please try again in a few minutes.';
    }
    
    res.status(statusCode).json({
      success: false,
      error: errorMessage
    });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    success: true, 
    message: 'API is running',
    timestamp: new Date().toISOString()
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
});

module.exports = app;
