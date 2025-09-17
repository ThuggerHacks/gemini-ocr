# Gemini OCR API

A Node.js API that uses Google's Gemini AI to analyze PDF and image files and answer questions based on their content.

## Features

- Process PDF files and extract text content
- Process image files (JPG, PNG, GIF, BMP, WebP)
- Answer questions based on the extracted content using Gemini AI
- Support for both file URLs and direct file uploads
- RESTful API with proper error handling

## Prerequisites

- Node.js (v14 or higher)
- Google Gemini API key

## Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file in the root directory and add your Gemini API key:
   ```
   GEMINI_API_KEY=your_gemini_api_key_here
   PORT=3000
   ```

4. Start the server:
   ```bash
   npm start
   ```

   For development with auto-reload:
   ```bash
   npm run dev
   ```

## API Endpoints

### POST /api/upload

Upload a file and analyze it with a question.

**Request:** `multipart/form-data`
- `file`: The file to upload (PDF or image)
- `question`: The question to ask about the file

**Response:**
```json
{
  "success": true,
  "answer": "The answer based on the file content...",
  "fileType": "pdf",
  "question": "What is the main topic of this document?",
  "source": "upload",
  "fileName": "document.pdf",
  "fileSize": 1024
}
```

### POST /api/analyze-url

Analyze a file from a URL and answer a question based on its content.

**Request Body:**
```json
{
  "fileUrl": "https://example.com/document.pdf",
  "question": "What is the main topic of this document?"
}
```

**Response:**
```json
{
  "success": true,
  "answer": "The main topic is...",
  "fileType": "pdf",
  "question": "What is the main topic of this document?",
  "source": "url"
}
```

### POST /api/analyze (Legacy)

Legacy endpoint for URL-based analysis (same as `/api/analyze-url`).

### GET /api/health

Health check endpoint.

**Response:**
```json
{
  "success": true,
  "message": "API is running",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

## Usage Examples

### File Upload

```bash
curl -X POST http://localhost:3000/api/upload \
  -F "file=@document.pdf" \
  -F "question=What is the main topic of this document?"
```

### URL Analysis

```bash
curl -X POST http://localhost:3000/api/analyze-url \
  -H "Content-Type: application/json" \
  -d '{
    "fileUrl": "https://example.com/document.pdf",
    "question": "What is the main topic of this document?"
  }'
```

### Using JavaScript

**File Upload:**
```javascript
const formData = new FormData();
formData.append('file', fileInput.files[0]);
formData.append('question', 'What is this document about?');

const response = await fetch('http://localhost:3000/api/upload', {
  method: 'POST',
  body: formData
});

const data = await response.json();
console.log(data.answer);
```

**URL Analysis:**
```javascript
const response = await fetch('http://localhost:3000/api/analyze-url', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    fileUrl: 'https://example.com/document.pdf',
    question: 'What is the main topic of this document?'
  })
});

const data = await response.json();
console.log(data.answer);
```

## Supported File Types

- **PDF**: `.pdf`
- **Images**: `.jpg`, `.jpeg`, `.png`, `.gif`, `.bmp`, `.webp`

## Error Handling

The API returns appropriate HTTP status codes and error messages:

- `400`: Bad Request (missing parameters, unsupported file type)
- `500`: Internal Server Error (processing errors, API errors)

## Environment Variables

- `GEMINI_API_KEY`: Your Google Gemini API key (required)
- `PORT`: Server port (default: 3000)

## Dependencies

- `express`: Web framework
- `cors`: Cross-origin resource sharing
- `multer`: File upload handling
- `axios`: HTTP client for downloading files
- `pdf-parse`: PDF text extraction
- `sharp`: Image processing
- `@google/generative-ai`: Google Gemini AI integration
- `dotenv`: Environment variable management

## License

MIT
