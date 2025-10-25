/**
 * Maps the parsed JSON data to the structure required by the 'public.users' table.
 * @param {Array<Object>} jsonData - The array of JSON objects from the parser.
 * @returns {Array<Object>} - An array of objects ready for database insertion.
 */
const mapDataForDB = (jsonData) => {
    return jsonData.map(record => {
      // 1. Extract mandatory and designated fields
      const name = `${record.name?.firstName || ''} ${record.name?.lastName || ''}`.trim(); // 
      const age = parseInt(record.age, 10) || null; // 
      const address = record.address || null; // 
  
      // 2. Create 'additional_info' from remaining properties 
      // We create a deep copy to avoid modifying the original 'record'
      const additional_info = JSON.parse(JSON.stringify(record));
      
      // Remove the properties that were mapped to dedicated columns
      delete additional_info.name;
      delete additional_info.age;
      delete additional_info.address;
  
      return {
        name,
        age,
        address, // This will be stringified to JSONB by the 'pg' driver
        additional_info, // This will also be stringified to JSONB
      };
    });
  };
  
  module.exports = { mapDataForDB };