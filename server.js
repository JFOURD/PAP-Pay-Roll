require('dotenv').config(); // 🔐 Secure Environment Isolation
const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const path = require('path');
const https = require('https'); // Native SSL/TLS transport
const fs = require('fs');
const mysql = require('mysql2/promise');
const twilio = require('twilio'); // Native real-time SMS integration
const nodemailer = require('nodemailer'); // Real-time HTML Email receipts
const cors = require('cors'); // Strategic Cross-Origin Signal Accessibility
const helmet = require('helmet'); // Institutional Security Armor
const rateLimit = require('express-rate-limit'); // Dynamic Signal Throttling
const { MailtrapClient } = require('mailtrap');
const { OAuth2Client } = require('google-auth-library');

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================
// 🛡️ SECURITY INFRASTRUCTURE (TLS/SSL PROTOCOL)
// ============================================
const useHttps = process.env.USE_HTTPS === 'true';
let server;

// SSL Credentials (Pair Generated via /scripts/setup-ssl.js)
const sslOptions = useHttps ? {
    key: fs.readFileSync(path.join(__dirname, process.env.SSL_KEY_PATH || './certs/key.pem')),
    cert: fs.readFileSync(path.join(__dirname, process.env.SSL_CERT_PATH || './certs/cert.pem'))
} : null;

// ============================================
// 📊 DATABASE: TiDB CLOUD SERVERLESS (GLOBAL POOL)
// ============================================
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME || 'payroll_db',
    ssl: {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: false // Institutional bypass for certificate-less environments
    },
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
});

// High-Fidelity Connection Monitor
pool.on('error', (err) => {
    console.error('❌ Institutional Signal Interrupt (DB):', err.message);
});

async function getFreshConnection() {
    return await pool.getConnection();
}

// Setup database tables and mock data on launch
async function initializeDatabase() {
    try {
        const tempConn = await mysql.createConnection({
            host: process.env.DB_HOST,
            port: process.env.DB_PORT || 4000,
            user: process.env.DB_USER,
            password: process.env.DB_PASS,
            ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: false }
        });
        await tempConn.query(`CREATE DATABASE IF NOT EXISTS ${process.env.DB_NAME || 'payroll_db'}`);
        await tempConn.end();

        const setupDb = await getFreshConnection();
        // Users table
        await setupDb.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                role ENUM('student', 'admin') DEFAULT 'student',
                name VARCHAR(255) DEFAULT 'New Student',
                studentId VARCHAR(50) UNIQUE,
                year_level ENUM('1st Year', '2nd Year', '3rd Year', '4th Year') DEFAULT '1st Year',
                cell_number VARCHAR(20),
                sms_enabled BOOLEAN DEFAULT FALSE
            )
        `);
        // Emergency Column Uplink Protocol
        try { await setupDb.query("ALTER TABLE users ADD COLUMN year_level ENUM('1st Year', '2nd Year', '3rd Year', '4th Year') DEFAULT '1st Year'"); } catch(e){}

        // Tuition Data table
        await setupDb.query(`
            CREATE TABLE IF NOT EXISTS tuition_data (
                id INT AUTO_INCREMENT PRIMARY KEY,
                studentId VARCHAR(50) UNIQUE,
                period VARCHAR(100),
                tuitionFee DECIMAL(10,2),
                miscFee DECIMAL(10,2),
                discount DECIMAL(10,2),
                totalAmount DECIMAL(10,2),
                lastUpdated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);

        // Payment History table (Master Ledger)
        await setupDb.query(`
            CREATE TABLE IF NOT EXISTS payment_history (
                id INT AUTO_INCREMENT PRIMARY KEY,
                studentId VARCHAR(50),
                referenceNo VARCHAR(50),
                provider VARCHAR(50),
                accountNo VARCHAR(50),
                amount DECIMAL(10,2),
                tuitionFee DECIMAL(10,2) DEFAULT 0,
                miscFee DECIMAL(10,2) DEFAULT 0,
                discount DECIMAL(10,2) DEFAULT 0,
                status VARCHAR(50) DEFAULT 'Pending',
                approvedAt TIMESTAMP NULL,
                deviceInfo VARCHAR(255) DEFAULT 'Unknown Device',
                createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Guarantee Master Admin access exists
        await setupDb.query(`
            INSERT INTO users (email, password, role, name, studentId) 
            VALUES ('dodzcarin@gmail.com', 'admin123', 'admin', 'Master Admin', 'PAP-ADMIN-DODZ')
            ON DUPLICATE KEY UPDATE role = 'admin', password = 'admin123'
        `);

        await setupDb.end();
        console.log("✅ MySQL Database connected and initialized via Secured Environment Protocol.");
    } catch (error) {
        console.error("❌ Database Initialization Error:", error.message);
    }
}

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const mailtrapClient = new MailtrapClient({
    token: process.env.MAILTRAP_API_KEY,
    sandbox: process.env.MAILTRAP_USE_SANDBOX === 'true'
});

// Strategic Middleware
app.use(helmet({ contentSecurityPolicy: false })); // Apply Security Armor (relaxed CSP for dev)
app.use(cors()); // Enable Cross-Origin Signal Transmission
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/admin', express.static(path.join(__dirname, 'pay-roll-admin')));
app.use('/pay-roll-admin', express.static(path.join(__dirname, 'pay-roll-admin')));
app.use(session({
    secret: 'pap-payroll-secret-key-2026',
    resave: false,
    saveUninitialized: true
}));

// Routes
app.post('/api/login', async (req, res) => {
    let db;
    try {
        const { email, password } = req.body;
        db = await getFreshConnection();
        const [rows] = await db.query("SELECT * FROM users WHERE email = ? AND password = ?", [email, password]);

        if (rows.length > 0) {
            const user = rows[0];
            req.session.userId = user.studentId;
            req.session.role = user.role;
            req.session.name = user.name;
            req.session.email = user.email;
            res.json({ success: true, redirect: '/dashboard.html' });
        } else {
            res.status(401).json({ success: false, message: 'Invalid credentials' });
        }
    } catch (error) {
        console.error("Login route error:", error.message);
        res.status(500).json({ success: false, message: 'Server error' });
    } finally {
        if (db) await db.end();
    }
});
app.post('/api/admin/google-verify', async (req, res) => {
    let db;
    try {
        const { token } = req.body;
        const ticket = await googleClient.verifyIdToken({
            idToken: token,
            audience: 'YOUR_GOOGLE_CLIENT_ID_HERE.apps.googleusercontent.com'
        });
        const payload = ticket.getPayload();
        const googleEmail = payload['email'];

        db = await getFreshConnection();
        // Check if this Google email exists as an admin
        const [rows] = await db.query("SELECT * FROM users WHERE email = ? AND role = 'admin'", [googleEmail]);

        if (rows.length > 0) {
            const user = rows[0];
            req.session.userId = user.studentId;
            req.session.role = user.role;
            req.session.name = user.name;
            req.session.email = user.email;
            res.json({ success: true, message: 'Admin verified via Google' });
        } else {
            res.status(403).json({ success: false, message: `Access denied. ${googleEmail} is not authorized.` });
        }
    } catch (error) {
        console.error("Google Auth Error:", error.message);
        res.status(500).json({ success: false, message: 'Fail to verify signal' });
    } finally {
        if (db) await db.end();
    }
});
app.post('/api/forgot-password', async (req, res) => {
    let db;
    try {
        const { email } = req.body;
        db = await getFreshConnection();
        const [rows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);

        if (rows.length > 0) {
            const user = rows[0];
            try {
                await Transporter.sendMail({
                    from: '"PAP Pay Roll Security" <dodzcarin@gmail.com>',
                    to: email,
                    subject: "🔒 Real-Time Password Recovery Token - PAP Systems",
                    html: `
                        <div style="font-family: sans-serif; padding: 20px; border: 2px solid #4f46e5; border-radius: 12px;">
                            <h2 style="color: #4f46e5;">Master Account Recovery</h2>
                            <p>Recovery signal received for <strong>${user.name}</strong>.</p>
                            <p>To reset your master password, use the token below:</p>
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 8px; font-weight: bold; font-size: 1.25rem; color: #4f46e5; text-align:center;">PAP-RECOVERY-${Math.floor(Math.random() * 1000000)}</div>
                            <p style="color: #64748b; font-size: 0.8rem; margin-top: 15px;">Secure Transaction Logged.</p>
                        </div>
                    `
                });
            } catch (mailErr) {
                console.error("[Recovery Error] Failed to send email:", mailErr.message);
            }
            res.json({ success: true, message: 'Recovery signal transmitted.' });
        } else {
            res.status(404).json({ success: false, message: 'Account Record Missing.' });
        }
    } catch (err) {
        console.error("Forgot Password Error:", err.message);
        res.status(500).json({ success: false, message: 'Native Signal Collision.' });
    } finally {
        if (db) await db.end();
    }
});

// Added to allow valid Gmail registration natively into MySQL
app.post('/api/register', async (req, res) => {
    let db;
    try {
        const { name, studentId, email, password } = req.body;

        if (!email.includes('@gmail.com')) {
            return res.status(400).json({ success: false, message: 'Only @gmail.com emails allowed' });
        }

        db = await getFreshConnection();

        // Insert new user
        await db.query(
            "INSERT INTO users (email, password, role, name, studentId) VALUES (?, ?, 'student', ?, ?)",
            [email, password, name, studentId]
        );

        // For demo purposes, we automatically append a mock tuition record for the newly registered student!
        await db.query(
            "INSERT INTO tuition_data (studentId, period, tuitionFee, miscFee, discount, totalAmount) VALUES (?, 'S.Y. 2026-2027 (Current Term)', 15000.00, 2500.00, 1000.00, 16500.00)",
            [studentId]
        );

        res.json({ success: true, redirect: '/index.html' });

    } catch (error) {
        console.error("Register route error:", error.message);
        if (error.code === 'ER_DUP_ENTRY') {
            res.status(400).json({ success: false, message: 'Email or Student ID already exists!' });
        } else {
            res.status(500).json({ success: false, message: 'Server error creating account.' });
        }
    } finally {
        if (db) await db.end();
    }
});

app.get('/api/tuition', async (req, res) => {
    let db;
    try {
        if (!req.session.userId && req.session.role !== 'admin') {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        db = await getFreshConnection();
        // Retrieve tuition mapped with matched native AI Reference records natively from payment history based on timestamp bounds
        let query = `
            SELECT t.*, p.referenceNo, p.provider
            FROM tuition_data t
            LEFT JOIN payment_history p ON t.studentId = p.studentId 
                 AND p.amount = t.totalAmount
                 AND ABS(TIMESTAMPDIFF(SECOND, t.generatedAt, p.createdAt)) < 5
            ORDER BY t.generatedAt DESC
        `;
        let params = [];

        // Admins see all, students see their own
        if (req.session.role === 'student') {
            query = `
                SELECT t.*, p.referenceNo, p.provider
                FROM tuition_data t
                LEFT JOIN payment_history p ON t.studentId = p.studentId 
                     AND p.amount = t.totalAmount
                     AND ABS(TIMESTAMPDIFF(SECOND, t.generatedAt, p.createdAt)) < 5
                WHERE t.studentId = ? 
                ORDER BY t.generatedAt DESC
            `;
            params = [req.session.userId];
        }

        const [userTuition] = await db.query(query, params);

        res.json({
            success: true,
            data: userTuition,
            user: {
                name: req.session.name,
                role: req.session.role,
                email: req.session.email,
                studentId: req.session.userId
            }
        });
    } catch (error) {
        console.error("Tuition route error:", error.message);
        res.status(500).json({ success: false, message: 'Database error fetching tuition fees' });
    } finally {
        if (db) await db.end();
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// ====================================================
// REAL-TIME SMS ALERTS API & OFFLINE DIAGNOSTIC PROXY
// ====================================================
const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_PHONE = process.env.TWILIO_PHONE_NUMBER;

// Smart Twilio Client: Automatically transitions to "Offline Simulation" if credentials are missing
const twilioClient = (TWILIO_SID && TWILIO_TOKEN)
    ? twilio(TWILIO_SID, TWILIO_TOKEN)
    : {
        messages: {
            create: async (payload) => {
                console.log("\n[📶 OFFLINE SMS MODE] Institutional Signal Processed Successfully.");
                console.log(`[👤 To]: ${payload.to}`);
                console.log(`[✉️ Body]: ${payload.body}`);
                console.log("[📡 Status]: Mock Delivery Confirmed via Console Audit.\n");
                return { sid: 'SM_OFFLINE_MOCK_' + Date.now() };
            }
        }
    };
app.post('/api/settings/sms', async (req, res) => {
    let db;
    try {
        if (!req.session.userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

        const { cell_number, sms_enabled } = req.body;
        db = await getFreshConnection();

        // Update user's profile with their Philippine cell number (+63...)
        await db.query(
            "UPDATE users SET cell_number = ?, sms_enabled = ? WHERE studentId = ?",
            [cell_number, sms_enabled === true ? 1 : 0, req.session.userId]
        );

        if (sms_enabled && cell_number) {
            try {
                // Ensure internal Twilio format is standard E.164 (+63)
                let formattedNumber = cell_number.trim();
                if (formattedNumber.startsWith('09') && formattedNumber.length === 11) {
                    formattedNumber = '+63' + formattedNumber.slice(1);
                }

                // Instantly trigger a Real-Time SMS Alert to their cell phone natively!
                await twilioClient.messages.create({
                    body: `PAP Pay Roll: SMS Alerts are now securely ENABLED for Account ${req.session.userId}!`,
                    from: TWILIO_PHONE,
                    to: formattedNumber
                });
                console.log(`[Twilio] Initial Setup SMS sent to Philippine Number: ${formattedNumber}`);
            } catch (smsError) {
                console.error("[Twilio Error] Failed to send real SMS:", smsError.message);
                // We won't block the save if Twilio auth is currently a placeholder
            }
        }
        res.json({ success: true, message: 'Settings correctly registered.' });

    } catch (error) {
        console.error("SMS Setup Error:", error.message);
        res.status(500).json({ success: false, message: 'Server error saving preferences.' });
    } finally {
        if (db) await db.end();
    }
});

// ====================================================
// REAL-TIME PAYMENT PROCESSING & OMNICHANNEL ALERTS
// ====================================================
// 📧 Mailtrap Infrastructure: Institutional Dual-Channel Routing (v2026 Level)
// Channel A: Transactional (Individual Student Receipts)
var Transporter = nodemailer.createTransport({
    host: process.env.MAILTRAP_SMTP_HOST,
    port: process.env.MAILTRAP_SMTP_PORT,
    auth: {
        user: process.env.MAILTRAP_SMTP_USER,
        pass: process.env.MAILTRAP_SMTP_PASS
    },
    tls: { rejectUnauthorized: false }
});

// Channel B: Institutional Bulk (Mass University Notifications)
var BulkTransporter = nodemailer.createTransport({
    host: process.env.MAILTRAP_BULK_SMTP_HOST,
    port: process.env.MAILTRAP_BULK_SMTP_PORT,
    auth: {
        user: process.env.MAILTRAP_BULK_SMTP_USER,
        pass: process.env.MAILTRAP_BULK_SMTP_PASS
    },
    tls: { rejectUnauthorized: false }
});

app.post('/api/pay', async (req, res) => {
    let db;
    try {
        if (!req.session.userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

        const { provider, accountName, confirmationEmail, amountToPay } = req.body;
        db = await getFreshConnection();

        // Ensure we collect actual user data for routing the alerts!
        const [userRows] = await db.query("SELECT * FROM users WHERE studentId = ?", [req.session.userId]);
        const user = userRows[0];

        if (!user) return res.status(404).json({ success: false, message: 'User not found' });

        // Generate GCash-Style Reference Number (8 Numbers + 3 Capital Letters)
        const nums = Math.floor(10000000 + Math.random() * 90000000).toString();
        const letters = Math.random().toString(36).substring(2, 5).toUpperCase().replace(/[0-9]/g, 'X');
        const aiRefNumber = nums + (letters.length < 3 ? letters.padEnd(3, 'A') : letters);

        // 1. Transactional Ledger Deduction Logic (Synchronized across Pillars)
        // Record a negative entry in tuition_data to automatically decrease the dashboard cards
        await db.query(`
            INSERT INTO tuition_data (studentId, period, tuitionFee, miscFee, discount, totalAmount) 
            VALUES (?, ?, ?, ?, ?, ?)
        `, [
            user.studentId,
            `Payment (${provider.toUpperCase()})`,
            -Math.abs(parseFloat(amountToPay)), // Deduct from Base Tuition Pillar
            0, // Optional: Could split across Misc if requested
            0,
            -Math.abs(parseFloat(amountToPay)) // Deduct from Total Balance Pillar
        ]);

        // 1b. Log Real-Time Transaction into Payment History
        // 🛡️ High-Fidelity Device Detection (2026 Mobile Signal Protocol)
        const ua = req.headers['user-agent'] || 'Unknown Signal';
        let deviceInfo = 'Computer (Desktop)';
        if (/Mobile|Android|iPhone|iPad/i.test(ua)) deviceInfo = 'Mobile (Smartphone)';
        if (/iPhone|iPad/i.test(ua)) deviceInfo = 'Smartphone (iPhone)';
        if (/Android/i.test(ua)) deviceInfo = 'Smartphone (Android)';

        const [result] = await db.query(
            "INSERT INTO payment_history (studentId, referenceNo, provider, accountNo, amount, tuitionFee, miscFee, discount, deviceInfo, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')",
            [
                user.studentId,
                aiRefNumber,
                provider.toUpperCase(),
                confirmationEmail,
                Math.abs(parseFloat(amountToPay)),
                Math.abs(parseFloat(amountToPay)), // Record what pillar this paid toward
                0,
                0,
                deviceInfo,
                'Pending'
            ]
        );

        // 2. Fire Real-Time HTML Email Alert
        const emailHTML = `
            <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #8b5cf6; text-align: center;">PAP Pay Roll System</h2>
                <h3 style="color: #1e293b;">Official Tuition Payment Receipt</h3>
                <p>Hello <b>${user.name}</b>,</p>
                <p>We have successfully received and processed your recent tuition payment!</p>
                <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                    <tr style="border-bottom: 1px solid #e2e8f0;">
                        <td style="padding: 10px 0; color: #64748b;">Method</td>
                        <td style="padding: 10px 0; text-align: right; font-weight: 600;">${provider.toUpperCase()}</td>
                    </tr>
                    <tr style="border-bottom: 1px solid #e2e8f0;">
                        <td style="padding: 10px 0; color: #64748b;">Confirmation Email</td>
                        <td style="padding: 10px 0; text-align: right; font-weight: 600;">${confirmationEmail}</td>
                    </tr>
                    <tr style="border-bottom: 1px solid #e2e8f0;">
                        <td style="padding: 10px 0; color: #64748b;">Amount Paid</td>
                        <td style="padding: 10px 0; text-align: right; font-weight: bold; color: #10b981;">₱ ${parseFloat(amountToPay).toFixed(2)}</td>
                    </tr>
                    <tr style="border-bottom: 1px solid #e2e8f0;">
                        <td style="padding: 10px 0; color: #64748b;">Ref Number</td>
                        <td style="padding: 10px 0; text-align: right; font-weight: 600; font-family: monospace;">${aiRefNumber}</td>
                    </tr>
                </table>
                <p style="color: #64748b; font-size: 0.9rem; text-align: center; margin-top: 30px;">Thank you for securing your tuition via the PAP automated portal.</p>
            </div>
        `;

        try {
            await Transporter.sendMail({
                from: '"PAP Pay Roll Admin" <dodzcarin@gmail.com>',
                to: confirmationEmail,
                subject: "✅ Payment Receipt Confirmation - PAP Pay Roll",
                html: emailHTML
            });
            console.log(`[Email Alert] HTML receipt sent to ${user.email}`);
        } catch (mailErr) {
            console.error("[Email Alert Error] Failed to send email:", mailErr.message);
        }

        // 2b. Notify Admin of Transaction (Master Copy Alert)
        try {
            await Transporter.sendMail({
                from: '"PAP Pay Roll Master" <dodzcarin@gmail.com>',
                to: 'admin@pap.edu.ph',
                subject: `🚀 MASTER ALERT: New Payroll Transmission [${aiRefNumber}]`,
                html: `
                    <div style="font-family: sans-serif; padding: 20px; border: 2px solid #8b5cf6;">
                        <h2 style="color: #8b5cf6;">Real-Time Master Alert</h2>
                        <p><strong>Ref ID:</strong> ${aiRefNumber}</p>
                        <p><strong>Student:</strong> ${user.name} (${user.studentId})</p>
                        <p><strong>Amount:</strong> ₱${parseFloat(amountToPay).toFixed(2)}</p>
                        <p><strong>Method:</strong> ${provider.toUpperCase()}</p>
                        <p style="color: #64748b; font-size: 0.8rem;">Master Record Logged Successfully.</p>
                    </div>
                `
            });
            console.log(`[Master Alert] Global Admin notified of payroll ${aiRefNumber}`);
        } catch (adminMailErr) {
            console.error("[Master Alert Error] Admin email failed:", adminMailErr.message);
        }

        // 3. Fire Real-Time SMS Alert (If they enabled it!)
        if (user.sms_enabled && user.cell_number) {
            try {
                let formattedNumber = user.cell_number.trim().replace(/\D/g, ''); // Clean non-digits

                // Smart Philippine Logic: if starts with 09 (11 digits) or 9 (10 digits)
                if (formattedNumber.startsWith('09') && formattedNumber.length === 11) {
                    formattedNumber = '+63' + formattedNumber.slice(1);
                } else if (formattedNumber.startsWith('9') && formattedNumber.length === 10) {
                    formattedNumber = '+63' + formattedNumber;
                } else if (!formattedNumber.startsWith('+')) {
                    // Fallback: If no international code, assume local 2026 standard
                    formattedNumber = '+' + formattedNumber;
                }

                await twilioClient.messages.create({
                    body: `PAP Pay Roll: We've successfully received your tuition payment of ₱${parseFloat(amountToPay).toFixed(2)} via ${provider.toUpperCase()}. Thank you!`,
                    from: TWILIO_PHONE,
                    to: formattedNumber
                });
                console.log(`[Twilio Alert] Signal sent to the exact number: ${formattedNumber}`);
            } catch (smsErr) {
                console.error("[Twilio Error] Failed to send SMS:", smsErr.message);
            }
        }

        res.json({ success: true, message: 'Payment successfully processed and alerts generated!' });
    } catch (err) {
        console.error("Payment Submission Error:", err.message);
        res.status(500).json({ success: false, message: 'Server encountered error processing payment.' });
    } finally {
        if (db) await db.end();
    }
});

app.get('/api/admin/students', async (req, res) => {
    let db;
    try {
        if (req.session.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }
        db = await getFreshConnection();
        const [studentRows] = await db.query("SELECT id, name, studentId, email, cell_number, sms_enabled FROM users WHERE role = 'student' ORDER BY name ASC");
        res.json({ success: true, students: studentRows });
    } catch (err) {
        console.error("Admin student list error:", err.message);
        res.status(500).json({ success: false, message: 'Server error' });
    } finally {
        if (db) await db.end();
    }
});

// ====================================================
// REAL-TIME PAID STUDENTS / FULL CLEARANCE LEDGER
// ====================================================
app.get('/api/admin/paid-students', async (req, res) => {
    let db;
    try {
        if (req.session.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }
        db = await getFreshConnection();

        // Strategic Query: Fetch students who have at least one 'Approved' or 'Paid' status transaction
        const query = `
            SELECT 
                u.studentId, 
                u.name, 
                p.referenceNo, 
                p.amount, 
                COALESCE(p.approvedAt, p.createdAt) as paidAt,
                p.status
            FROM payment_history p
            JOIN users u ON p.studentId = u.studentId
            WHERE p.status IN ('Approved', 'Completed')
            ORDER BY COALESCE(p.approvedAt, p.createdAt) DESC
        `;

        const [rows] = await db.query(query);
        res.json({ success: true, students: rows });
    } catch (err) {
        console.error("Paid student list error:", err.message);
        res.status(500).json({ success: false, message: 'Master Ledger Interrupt: Signal failed.' });
    } finally {
        if (db) await db.end();
    }
});

// ========// ============================================
// 🛡️ SECURITY PROTOCOLS & SIGNAL SHIELD
// ============================================

// Activate High-Security Headers (Helmet)
app.use(helmet({
    contentSecurityPolicy: false, // Customized for PAP dynamic assets
}));

// Global Rate Limiting - Protection for the Naga/Cebu Terminals
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 Minutes
    max: 100, // Limit each IP to 100 requests per window
    message: { success: false, message: 'Institutional Signal Throttle active. Please wait 15 minutes.' }
});

// Apply rate limits exclusively to sensitive gateways
app.use('/api/login', limiter);
app.use('/api/register', limiter);

// ============================================
// 📡 INSTITUTIONAL UPLINK VERIFICATION
// ============================================
app.get('/api/health', (req, res) => {
    res.json({ status: 'UPLINK STABLE', version: '2026.1.0', region: 'Asia/Manila' });
});

// ====================================================
// INSTITUTIONAL PAYMENT VERIFICATION & SMS ALERT API
// ====================================================
app.post('/api/admin/approve-payment', async (req, res) => {
    let db;
    try {
        if (req.session.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const { paymentId } = req.body;
        db = await getFreshConnection();

        // 1. Fetch record for Identity & Signal Verification
        const [rows] = await db.query("SELECT * FROM payment_history WHERE id = ?", [paymentId]);
        if (rows.length === 0) return res.status(404).json({ success: false, message: 'Record not found' });
        const record = rows[0];

        // 2. High-Fidelity Signal Update (Record the exact moment of institutional authorization)
        await db.query("UPDATE payment_history SET status = 'Approved', approvedAt = CURRENT_TIMESTAMP WHERE id = ?", [paymentId]);

        // 3. Real-Time Twilio SMS Dispatch (Direct Signal Protocol)
        const cellNumber = record.accountNo; // Target Number provided during payment
        if (cellNumber) {
            try {
                let formattedNumber = cellNumber.trim().replace(/\D/g, '');

                // Real-Time Smart Mapping (+63 Pulse)
                if (formattedNumber.startsWith('09') && formattedNumber.length === 11) {
                    formattedNumber = '+63' + formattedNumber.slice(1);
                } else if (formattedNumber.startsWith('9') && formattedNumber.length === 10) {
                    formattedNumber = '+63' + formattedNumber;
                } else if (!formattedNumber.startsWith('+')) {
                    formattedNumber = '+' + formattedNumber;
                }

                await twilioClient.messages.create({
                    body: `🛡️ PAP Admin Alert: Your tuition payment of ₱${parseFloat(record.amount).toLocaleString()} has been OFFICIALLY APPROVED. Ref: ${record.referenceNo}. Master Console Verification Successful.`,
                    from: TWILIO_PHONE,
                    to: formattedNumber
                });
                console.log(`[Twilio Approval Alert] Signal sent to ${formattedNumber}`);
            } catch (smsErr) {
                console.error("[Twilio Approval Fault] Internal Signal Failure:", smsErr.message);
            }
        }

        res.json({ success: true, message: 'Master Approval Issued & Real-Time Signal Dispatched.' });

    } catch (err) {
        console.error("Global Approval Error:", err.message);
        res.status(500).json({ success: false, message: 'Master Console Interrupt: Signal failed.' });
    } finally {
        if (db) await db.end();
    }
});

// ====================================================
// INSTITUTIONAL SMS BROADCAST GATEWAY (MASTER CONSOLE)
// ====================================================
app.post('/api/admin/broadcast-sms', async (req, res) => {
    try {
        if (req.session.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const { targetNumber, message } = req.body;
        if (!targetNumber || !message) {
            return res.status(400).json({ success: false, message: 'Institutional Signal Failure: Invalid parameters.' });
        }

        // Philippine Signal Logic (+63 Pulse)
        let formattedNumber = targetNumber.trim().replace(/\D/g, '');
        if (formattedNumber.startsWith('09') && formattedNumber.length === 11) {
            formattedNumber = '+63' + formattedNumber.slice(1);
        } else if (formattedNumber.startsWith('9') && formattedNumber.length === 10) {
            formattedNumber = '+63' + formattedNumber;
        } else if (!formattedNumber.startsWith('+')) {
            formattedNumber = '+' + formattedNumber;
        }

        await twilioClient.messages.create({
            body: `🛡️ PAP MASTER CONSOLE: ${message}`,
            from: TWILIO_PHONE,
            to: formattedNumber
        });

        console.log(`[Master Broadcast] Signal dispatched to ${formattedNumber}`);
        res.json({ success: true, message: 'Institutional Update Dispatched Successfully.' });

    } catch (err) {
        console.error("Broadcast Signal Error:", err.message);
        res.status(500).json({ success: false, message: 'Master Console Interrupt: Transmission failed.' });
    }
});

app.get('/api/admin/stats', async (req, res) => {
    let db;
    try {
        if (req.session.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }
        db = await getFreshConnection();

        // Auditor: Recording Global Revenue from all transmitted signals (Total Activity Master Console)
        const [totalRevenue] = await db.query("SELECT SUM(amount) as total FROM payment_history");
        const [totalStudents] = await db.query("SELECT COUNT(DISTINCT studentId) as count FROM payment_history");
        const [totalTransactions] = await db.query("SELECT COUNT(*) as count FROM payment_history");

        res.json({
            success: true,
            stats: {
                revenue: totalRevenue[0].total || 0,
                students: totalStudents[0].count || 0,
                transactions: totalTransactions[0].count || 0
            }
        });
    } catch (err) {
        console.error("Admin stats error:", err.message);
        res.status(500).json({ success: false, message: 'Server error' });
    } finally {
        if (db) await db.end();
    }
});

app.get('/api/admin/analytics', async (req, res) => {
    let db;
    try {
        if (req.session.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }
        db = await getFreshConnection();

        // 🛡️ INDUSTRIAL BASELINE PROTOCOL: 500 Student Master Capacity
        const TOTAL_CAPACITY = 500;

        // 🛰️ STATS UPLINK: Fetch PAID students grouped by year
        const [paidStats] = await db.query(`
            SELECT u.year_level, COUNT(DISTINCT u.studentId) as count
            FROM users u
            JOIN payment_history p ON u.studentId = p.studentId
            WHERE p.status IN ('Approved', 'Completed') AND u.role = 'student'
            GROUP BY u.year_level
        `);

        // 🛰️ STATS UPLINK: Fetch TOTAL registered students grouped by year
        const [totalStats] = await db.query(`
            SELECT year_level, COUNT(*) as count
            FROM users 
            WHERE role = 'student'
            GROUP BY year_level
        `);

        // Map data to tiers (1st to 4th)
        const years = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
        const analytics = years.map(year => {
            const total = totalStats.find(s => s.year_level === year)?.count || 0;
            const paid = paidStats.find(s => s.year_level === year)?.count || 0;
            return {
                year,
                paid,
                unpaid: Math.max(0, total - paid),
                total
            };
        });

        const totalPaid = analytics.reduce((acc, curr) => acc + curr.paid, 0);

        res.json({
            success: true,
            capacity: TOTAL_CAPACITY,
            totalPaid,
            totalUnpaid: Math.max(0, TOTAL_CAPACITY - totalPaid),
            yearBreakdown: analytics
        });

    } catch (err) {
        console.error("Analytics Signal Error:", err.message);
        res.status(500).json({ success: false, message: 'Server error' });
    } finally {
        if (db) await db.end();
    }
});

// ====================================================
// INSTITUTIONAL MASTER CLOCK: ASIA/MANILA PULSE
// ====================================================
app.get('/api/time', (req, res) => {
    // Return high-fidelity server time normalized to the Philippine Signal
    const manilaTime = new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila' });
    res.json({ success: true, officialTime: manilaTime });
});

// ====================================================
// ADMIN SECURITY: ACADEMIC CODE ISSUANCE API
// ====================================================
// Mailtrap Unified Infrastructure Configuration (SDK Protocol Standard)
const IS_SANDBOX = process.env.MAILTRAP_USE_SANDBOX === 'true';

// Mailtrap API Client (Secure SDK Initialization - Dynamic Sandbox Support)
const mailtrapApiClient = new MailtrapClient({
    token: process.env.MAILTRAP_API_KEY,
    sandbox: IS_SANDBOX,
    testInboxId: IS_SANDBOX ? Number(process.env.MAILTRAP_INBOX_ID) : undefined,
});

// Institutional Bulk Distribution Client (Spec: bulk.api.mailtrap.io)
const mailtrapBulkClient = new MailtrapClient({
    token: process.env.MAILTRAP_API_KEY,
    endpoint: "https://bulk.api.mailtrap.io"
});

// ====================================================
// INSTITUTIONAL BULK DISTRIBUTION API (CURL PROTOCOL)
// ====================================================
app.post('/api/bulk-send', async (req, res) => {
    try {
        await mailtrapBulkClient.send({
            from: {
                email: IS_SANDBOX ? "hello@demomailtrap.co" : "admin@pap.edu.ph",
                name: "PAP Bulk Records"
            },
            to: [{ email: "dodzcarin@gmail.com" }],
            subject: "You are awesome (Bulk Alert)!",
            text: "Congrats for sending Bulk test email with Mailtrap!",
            category: "Integration Test"
        });
        res.json({ success: true, message: "Bulk Distribution Signal successfully issued via High-Volume SDK." });
    } catch (err) {
        console.error("Bulk Send Error:", err.message);
        res.status(500).json({ success: false, message: "Bulk Signal Rejected: Check Bulk Verification status." });
    }
});

// ====================================================
// MAILTRAP DIAGNOSTIC API (CURL INTEGRATION PROTOCOL)
// ====================================================
app.post('/api/test-email', async (req, res) => {
    try {
        await mailtrapApiClient.send({
            from: {
                email: IS_SANDBOX ? "hello@demomailtrap.co" : "admin@pap.edu.ph",
                name: "Mailtrap Test"
            },
            to: [{ email: "dodzcarin@gmail.com" }],
            subject: "You are awesome!",
            text: "Congrats for sending test email with Mailtrap!",
            category: "Integration Test"
        });
        res.json({ success: true, message: "Diagnostic Email Issued successfully (SDK Protocol)." });
    } catch (err) {
        console.error("Test Email Error:", err.message);
        res.status(500).json({ success: false, message: "Electronic Signal Failure: Check the .env credentials." });
    }
});

app.post('/api/admin/issue-code', async (req, res) => {
    try {
        if (req.session.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const { studentEmail, studentName } = req.body;
        const securityCode = 'PAP-VOLT-' + Math.floor(100000 + Math.random() * 900000);

        // Official SDK Delivery (Automatic Sandbox Detection)
        await mailtrapApiClient.send({
            from: {
                email: MAILTRAP_USE_SANDBOX ? "sandbox@example.com" : "admin@pap.edu.ph",
                name: "PAP Master Console"
            },
            to: [{ email: studentEmail }],
            subject: MAILTRAP_USE_SANDBOX ? `[SANDBOX] Security Alert for ${studentName}` : `🛡️ SECURE SIGNAL: Your Academic Code`,
            text: `Official Security Code Issued: ${securityCode}`,
            category: "Security Protocol"
        });

        res.json({ success: true, message: 'Code issued via Unified SDK protocol.', code: securityCode });

    } catch (err) {
        console.error("SDK Issuance Error:", err.message);
        res.status(500).json({ success: false, message: 'Unified SDK Transmission Failure.' });
    }
});

app.get('/api/history', async (req, res) => {
    let db;
    try {
        if (!req.session.userId && req.session.role !== 'admin') {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        db = await getFreshConnection();
        let query = "SELECT * FROM payment_history";
        let params = [];
        let whereClauses = [];

        // Admins see all, students see their own
        if (req.session.role === 'student') {
            whereClauses.push("studentId = ?");
            params.push(req.session.userId);
        }

        // Institutional Search Logic (Auditing Uplink)
        const searchQuery = req.query.search;
        if (searchQuery && req.session.role === 'admin') {
            whereClauses.push("referenceNo LIKE ?");
            params.push(`%${searchQuery}%`);
        }

        if (whereClauses.length > 0) {
            query += " WHERE " + whereClauses.join(" AND ");
        }

        query += " ORDER BY createdAt DESC";

        const [userHistory] = await db.query(query, params);

        res.json({
            success: true,
            data: userHistory
        });
    } catch (error) {
        console.error("History route error:", error.message);
        res.status(500).json({ success: false, message: 'Database error fetching history' });
    } finally {
        if (db) await db.end();
    }
});

// ============================================
// 🚀 SECURED SERVER INITIALIZATION (HTTPS/TLS)
// ============================================

const startServer = async () => {
    await initializeDatabase(); // Standard Database & Table Verification

    if (useHttps) {
        try {
            server = https.createServer(sslOptions, app);
            server.listen(PORT, () => {
                console.log(`🛡️  HTTPS SECURED | PAP Payroll Gateway Active on https://localhost:${PORT}`);
            });
        } catch (err) {
            console.error("❌ SSL/TLS Initialization FAULT. (Did you run /scripts/setup-ssl.js?):", err.message);
            console.log("Falling back to unsecured HTTP for emergency recovery...");
            app.listen(PORT, () => console.log(`🚀 [RECOVERY MODE] HTTP Server active on http://localhost:${PORT}`));
        }
    } else {
        app.listen(PORT, () => {
            console.log(`🚀 PAP Payroll Development Server active on http://localhost:${PORT}`);
            console.log("💡 TIP: Set USE_HTTPS=true in .env to activate SSL transport.");
        });
    }
};

startServer();
