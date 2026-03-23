const mysql = require('mysql2/promise');

const dbConfig = {
    host: 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',
    port: 4000,
    user: '32kPZhnKASwU8jm.root',
    password: 'DNxL0rW91ossrxWz',
    ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true
    },
    database: 'payroll_db'
};

async function test() {
    let db;
    try {
        db = await mysql.createConnection(dbConfig);
        console.log("Connected...");
        await db.query(
            "INSERT INTO users (email, password, role, name, studentId) VALUES (?, ?, 'student', ?, ?)",
            ['test500@gmail.com', '123', 'Test Name', 'PAP-500']
        );
        console.log("User inserted!");
        await db.query(
            "INSERT INTO payroll_data (studentId, period, hoursWorked, ratePerHour, deductions, bonus) VALUES (?, 'Current Period', 40, 150.00, 200.00, 500.00)",
            ['PAP-500']
        );
        console.log("Payroll inserted!");
    } catch (err) {
        console.error(err);
    } finally {
        if (db) await db.end();
    }
}

test();
