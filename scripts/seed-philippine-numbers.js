require('dotenv').config();
const mysql = require('mysql2/promise');

const PH_PREFIXES = {
    'GLOBE_TM': ['0917', '0927', '0905', '0906', '0915', '0916', '0926', '0935', '0936', '0945', '0956', '0966', '0977', '0995'],
    'SMART_TNT_SUN': ['0908', '0918', '0919', '0920', '0921', '0928', '0929', '0930', '0939', '0947', '0948', '0949', '0951', '0961', '0970', '0998'],
    'DITO': ['0991', '0992', '0993', '0994']
};

const generatePHNumber = () => {
    const carrierKeys = Object.keys(PH_PREFIXES);
    const randomCarrier = carrierKeys[Math.floor(Math.random() * carrierKeys.length)];
    const prefixes = PH_PREFIXES[randomCarrier];
    const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    
    // Generate the remaining 7 digits to complete the 11-digit PH signal
    let suffix = '';
    for(let i = 0; i < 7; i++) {
        suffix += Math.floor(Math.random() * 10);
    }
    return prefix + suffix;
};

async function seedPhilippineNumbers() {
    console.log("🚀 Starting Institutional GSM Seeding Protocol...");
    
    let db;
    try {
        db = await mysql.createConnection({
            host: process.env.DB_HOST,
            port: process.env.DB_PORT,
            user: process.env.DB_USER,
            password: process.env.DB_PASS,
            database: process.env.DB_NAME,
            ssl: { rejectUnauthorized: false }
        });

        const [users] = await db.query("SELECT studentId, name FROM users");
        console.log(`📊 Identified ${users.length} records for identity mapping.`);

        for (const user of users) {
            const newNumber = generatePHNumber();
            await db.query("UPDATE users SET cell_number = ? WHERE studentId = ?", [newNumber, user.studentId]);
            console.log(`📡 Mapped Signal ${newNumber} to Student: ${user.name}`);
        }

        console.log("\n✅ DATABASE SYNCHRONIZED: Philippine GSM Identity signals updated for all users.");

    } catch (error) {
        console.error("❌ Seeding Fault:", error.message);
    } finally {
        if (db) await db.end();
        process.exit();
    }
}

seedPhilippineNumbers();
