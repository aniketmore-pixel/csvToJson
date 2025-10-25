const { Pool } = require('pg');

// Initialize the Postgres pool.
// 'pg' automatically uses the DATABASE_URL environment variable 
const pool = new Pool({
  ssl: {
    // Required for Vercel Postgres and most cloud providers
    rejectUnauthorized: false, 
  },
});

// Function to create the 'users' table if it doesn't exist
const setupDatabase = async () => {
  const client = await pool.connect();
  try {
    // Use CREATE TABLE IF NOT EXISTS to be idempotent
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.users (
        id serial4 NOT NULL,
        "name" varchar NOT NULL,
        age int4 NOT NULL,
        address jsonb NULL,
        additional_info jsonb NULL,
        CONSTRAINT users_pkey PRIMARY KEY (id)
      );
    `); // 
    console.log("Table 'public.users' is ready.");
  } catch (err) {
    console.error('Error setting up database:', err);
  } finally {
    client.release();
  }
};

/**
 * Uploads an array of user data to the database in a single transaction.
 * This uses a more advanced (and much faster) 'UNNEST' query
 * to handle bulk inserts efficiently, which is crucial for 50,000+ records .
 */
const uploadUsers = async (mappedData) => {
  if (mappedData.length === 0) {
    return { success: true, count: 0 };
  }

  const client = await pool.connect();
  try {
    // Prepare data for UNNEST
    const names = mappedData.map(d => d.name);
    const ages = mappedData.map(d => d.age);
    // Stringify JSONB fields
    const addresses = mappedData.map(d => JSON.stringify(d.address));
    const additionalInfos = mappedData.map(d => JSON.stringify(d.additional_info));

    const query = `
      INSERT INTO public.users (name, age, address, additional_info)
      SELECT * FROM UNNEST(
        $1::varchar[],
        $2::int4[],
        $3::jsonb[],
        $4::jsonb[]
      )
    `;

    await client.query('BEGIN'); // Start transaction
    await client.query(query, [names, ages, addresses, additionalInfos]);
    await client.query('COMMIT'); // Commit transaction

    return { success: true, count: mappedData.length };
  } catch (err) {
    await client.query('ROLLBACK'); // Rollback on error
    console.error('Database upload failed:', err);
    throw new Error('Database upload failed.');
  } finally {
    client.release();
  }
};

/**
 * Calculates the age distribution report as specified .
 */
const getAgeDistribution = async () => {
  const client = await pool.connect();
  try {
    // This query is designed to be robust:
    // 1. It uses a Common Table Expression (CTE) for all defined age groups.
    // 2. It LEFT JOINs the user data to ensure all groups appear, even with 0 users.
    // 3. It handles division by zero using NULLIF.
    const reportQuery = `
      WITH Total AS (
        SELECT COUNT(*) AS total_count FROM public.users WHERE age IS NOT NULL
      ),
      AgeBuckets AS (
        SELECT
          CASE
            WHEN age < 20 THEN '< 20'
            WHEN age >= 20 AND age <= 40 THEN '20 to 40'
            WHEN age > 40 AND age <= 60 THEN '40 to 60'
            WHEN age > 60 THEN '> 60'
            ELSE NULL
          END AS "Age-Group"
        FROM public.users
        WHERE age IS NOT NULL
      ),
      GroupCounts AS (
        SELECT "Age-Group", COUNT(*) AS group_count
        FROM AgeBuckets
        GROUP BY "Age-Group"
      ),
      AllGroups AS (
        SELECT '< 20' AS "Age-Group", 1 AS sort_order
        UNION ALL SELECT '20 to 40', 2
        UNION ALL SELECT '40 to 60', 3
        UNION ALL SELECT '> 60', 4
      )
      SELECT
        ag."Age-Group",
        COALESCE(
          (gc.group_count * 100.0 / NULLIF(t.total_count, 0)),
          0
        ) AS "% Distribution"
      FROM AllGroups ag
      LEFT JOIN GroupCounts gc ON ag."Age-Group" = gc."Age-Group"
      CROSS JOIN Total t
      ORDER BY ag.sort_order;
    `;

    const { rows } = await client.query(reportQuery);
    return rows;
  } catch (err) {
    console.error('Error generating age report:', err);
    throw new Error('Error generating age report.');
  } finally {
    client.release();
  }
};

module.exports = {
  pool,
  setupDatabase,
  uploadUsers,
  getAgeDistribution,
};