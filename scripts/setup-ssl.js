const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

/*
 * 🛡️ SSL Certificate Generator (Local Development)
 * This script creates a self-signed cert for testing HTTPS locally.
 * REQUIRES: 'openssl' installed on the system.
 */

const certDir = path.join(__dirname, '..', 'certs');

if (!fs.existsSync(certDir)) {
    fs.mkdirSync(certDir);
    console.log("Created certs directory.");
}

const keyPath = path.join(certDir, 'key.pem');
const certPath = path.join(certDir, 'cert.pem');

try {
    console.log("Generating self-signed SSL certificate...");
    execSync(`openssl req -x509 -newkey rsa:4096 -keyout "${keyPath}" -out "${certPath}" -days 365 -nodes -subj "/C=PH/ST=NCR/L=Manila/O=PAP-Payroll/CN=localhost"`);
    console.log("✅ SSL certificates generated successfully in /certs folder.");
} catch (error) {
    console.error("❌ Failed to generate certificates automatically. Ensure OpenSSL is in your PATH.");
    console.log("Alternatively, run this manually in your terminal:");
    console.log(`openssl req -x509 -newkey rsa:4096 -keyout certs/key.pem -out certs/cert.pem -days 365 -nodes`);
}
