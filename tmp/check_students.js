const mysql = require('mysql2/promise');
async function run() {
    try {
        const db = await mysql.createConnection({
            host: 'localhost',
            user: 'root',
            password: '',
            database: 'pap_payroll_db'
        });
        const [rows] = await db.query("SELECT studentId, email, name FROM users WHERE role = 'student'");
        console.log("Registered Students in PAP Payroll System:");
        console.table(rows);
        await db.end();
    } catch (e) {
        console.error("Database connection failed. Ensure MySQL is running and pap_payroll_db exists.");
    }
}
run();
