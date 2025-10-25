require('dotenv').config(); // Load .env variables
const express = require('express');
const multer = require('multer');
const { parseCSVtoJSON } = require('./utils/parser');
const { mapDataForDB } = require('./utils/mapper');
const { setupDatabase, uploadUsers, getAgeDistribution } = require('./utils/db');

const app = express();
const port = process.env.PORT || 3000;

// Configure multer for in-memory file storage
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Basic root route
app.get('/', (req, res) => {
  res.send('Kelp Coding Challenge API. POST to /api/upload to submit a CSV.');
});

/**
 * The main API endpoint for uploading and processing the CSV.
 * It accepts a 'multipart/form-data' request with a file named 'csvfile'.
 */
app.post('/api/upload', upload.single('csvfile'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  try {
    // 1. Parse CSV buffer to JSON (custom logic)
    console.log('Parsing CSV file...');
    const jsonData = await parseCSVtoJSON(req.file.buffer);
    console.log(`Parsed ${jsonData.length} records.`);

    // 2. Map JSON data to DB schema
    console.log('Mapping data for database...');
    const mappedData = mapDataForDB(jsonData);

    // 3. Upload data to Postgres
    console.log('Uploading records to database...');
    const uploadResult = await uploadUsers(mappedData);
    console.log(`Successfully uploaded ${uploadResult.count} records.`);

    // 4. Calculate age distribution report
    console.log('Calculating age distribution report...');
    const report = await getAgeDistribution();

    // 5. Print report to console as requested 
    console.log('\n--- Age Distribution Report ---');
    console.table(report);
    console.log('---------------------------------\n');

    // 6. Send the report back as the API response
    res.status(200).json({
      message: `Successfully processed and uploaded ${uploadResult.count} records.`,
      report: report,
    });
  } catch (error) {
    console.error('Processing failed:', error);
    res.status(500).json({ error: 'An error occurred during processing.', details: error.message });
  }
});

// Start the server
app.listen(port, () => {
  // Ensure the database table exists before starting
  setupDatabase();
  console.log(`Server running on http://localhost:${port}`);
});

// Export the app for Vercel
module.exports = app;