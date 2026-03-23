const mysql = require('mysql2/promise');
const dbConfig = {
    host: 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',
    port: 4000,
    user: '32kPZhnKASwU8jm.root',
    password: 'DNxL0rW91ossrxWz',
    database: 'payroll_db',
    ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true
    }
};

async function run() {
    try {
        const db = await mysql.createConnection(dbConfig);
        const [rows] = await db.query("SELECT studentId, email, name FROM users WHERE role = 'student'");
        console.log("Registered Students in Professional Academy of the Philippines:");
        console.table(rows);
        await db.end();
    } catch (e) {
        console.error("Connection failed:", e.message);
    }
}
run();
