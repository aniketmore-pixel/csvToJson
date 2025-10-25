const { Readable } = require('stream');
const readline = require('readline');

/**
 * Sets a nested value in an object based on a dot-notation path.
 * This handles "infinite depth" properties .
 * Example: setNestedValue(obj, 'a.b.c', 'hello')
 * Result: { a: { b: { c: 'hello' } } }
 */
const setNestedValue = (obj, path, value) => {
  const keys = path.split('.');
  let current = obj;

  while (keys.length > 1) {
    const key = keys.shift();
    // Create a new object if the key doesn't exist or isn't an object
    if (typeof current[key] !== 'object' || current[key] === null) {
      current[key] = {};
    }
    current = current[key];
  }

  // Handle type conversion for leaf value
  // This is a simple conversion; a real-world app might need more robust logic
  let finalValue = value;
  if (!isNaN(value) && value.trim() !== '') {
    // Check if it's a float or int
    finalValue = value.includes('.') ? parseFloat(value) : parseInt(value, 10);
  }

  current[keys[0]] = finalValue;
};

/**
 * Parses a CSV buffer into an array of JSON objects.
 * Uses readline for efficient line-by-line processing to handle large files .
 * @param {Buffer} buffer - The CSV file buffer.
 * @returns {Promise<Array<Object>>} - A promise that resolves to an array of JSON objects.
 */
const parseCSVtoJSON = (buffer) => {
  return new Promise((resolve, reject) => {
    const results = [];
    let headers = [];
    let isFirstLine = true; // 

    // Create a readable stream from the buffer
    const stream = Readable.from(buffer);

    const rl = readline.createInterface({
      input: stream,
      crlfDelay: Infinity,
    });

    rl.on('line', (line) => {
      // Simple CSV split, assumes no commas within quotes.
      // For a more robust solution, a state machine parser would be needed.
      const values = line.split(',');

      if (isFirstLine) {
        headers = values.map(header => header.trim());
        isFirstLine = false;
      } else {
        const record = {};
        headers.forEach((header, index) => {
          if (values[index]) {
            setNestedValue(record, header, values[index].trim());
          }
        });
        results.push(record);
      }
    });

    rl.on('close', () => {
      resolve(results);
    });

    rl.on('error', (err) => {
      reject(err);
    });
  });
};

module.exports = { parseCSVtoJSON };