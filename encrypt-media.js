const fs = require('fs');
const path = require('path');
const { Transform } = require('stream');

// Manual .env parser to avoid external dependencies
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split(/\r?\n/).forEach(line => {
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (match) {
            const key = match[1];
            let value = (match[2] || '').trim();
            if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
            if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
            process.env[key] = value;
        }
    });
}

const XOR_KEY = process.env.XOR_KEY || "MySecretXORKey";

class XorTransform extends Transform {
    constructor(key) {
        super();
        this.key = Buffer.from(key);
        this.offset = 0;
    }

    _transform(chunk, encoding, callback) {
        const len = this.key.length;
        for (let i = 0; i < chunk.length; i++) {
            chunk[i] = chunk[i] ^ this.key[(this.offset + i) % len];
        }
        this.offset += chunk.length;
        this.push(chunk);
        callback();
    }
}

// Media extensions targeted for encryption
const TARGET_EXTENSIONS = new Set([
    '.png', '.jpg', '.jpeg', '.webp', '.gif',
    '.mp4', '.mkv', '.avi', '.webm', '.m4v'
]);

// Utility: Recursively find files matching target extensions
const getFiles = (dir, results = []) => {
    if (!fs.existsSync(dir)) return results;
    const list = fs.readdirSync(dir);
    list.forEach(file => {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        if (stat && stat.isDirectory()) {
            getFiles(filePath, results);
        } else {
            results.push(filePath);
        }
    });
    return results;
};

// Process a single file with stream-based XOR encryption/decryption
const processFile = (srcPath, destPath) => {
    return new Promise((resolve, reject) => {
        const readStream = fs.createReadStream(srcPath);
        const writeStream = fs.createWriteStream(destPath);
        const xorStream = new XorTransform(XOR_KEY);

        readStream
            .pipe(xorStream)
            .pipe(writeStream)
            .on('finish', () => {
                // Safely delete source file only after destination is fully written
                fs.unlinkSync(srcPath);
                resolve();
            })
            .on('error', err => {
                reject(err);
            });
    });
};

const main = async () => {
    const action = process.argv[2];
    if (action !== 'encrypt' && action !== 'decrypt') {
        console.log(`=======================================================`);
        console.log(`  Unified Media Encryption Utility`);
        console.log(`=======================================================`);
        console.log(`  Usage:   node encrypt-media.js <action>`);
        console.log(`  Actions: encrypt - Encrypts raw files on disk to *.enc`);
        console.log(`           decrypt - Decrypts *.enc files back to original`);
        console.log(`=======================================================`);
        process.exit(0);
    }

    const mediaDir = path.join(__dirname, 'media');
    if (!fs.existsSync(mediaDir)) {
        console.error(`Error: 'media' directory not found in ${__dirname}`);
        process.exit(1);
    }

    console.log(`Scanning media directory...`);
    const allFiles = getFiles(mediaDir);
    let count = 0;

    if (action === 'encrypt') {
        const filesToEncrypt = allFiles.filter(file => {
            const ext = path.extname(file).toLowerCase();
            return TARGET_EXTENSIONS.has(ext);
        });

        if (filesToEncrypt.length === 0) {
            console.log("No unencrypted media files found.");
            process.exit(0);
        }

        console.log(`\n--- Starting Encryption: ${filesToEncrypt.length} files found ---`);
        for (const file of filesToEncrypt) {
            const dest = file + '.enc';
            const sizeMB = (fs.statSync(file).size / (1024 * 1024)).toFixed(2);
            console.log(`[x] Encrypting: ${path.basename(file)} (${sizeMB} MB)...`);
            try {
                await processFile(file, dest);
                count++;
            } catch (err) {
                console.error(`[-] Failed to encrypt ${file}: ${err.message}`);
            }
        }
        console.log(`\n[SUCCESS] Successfully encrypted ${count} files!`);
    } else {
        // Decrypt mode
        const filesToDecrypt = allFiles.filter(file => {
            return file.toLowerCase().endsWith('.enc');
        });

        if (filesToDecrypt.length === 0) {
            console.log("No encrypted (*.enc) files found.");
            process.exit(0);
        }

        console.log(`\n--- Starting Decryption: ${filesToDecrypt.length} files found ---`);
        for (const file of filesToDecrypt) {
            const dest = file.slice(0, -4); // Strip .enc
            const sizeMB = (fs.statSync(file).size / (1024 * 1024)).toFixed(2);
            console.log(`[x] Decrypting: ${path.basename(file)} (${sizeMB} MB)...`);
            try {
                await processFile(file, dest);
                count++;
            } catch (err) {
                console.error(`[-] Failed to decrypt ${file}: ${err.message}`);
            }
        }
        console.log(`\n[SUCCESS] Successfully decrypted ${count} files!`);
    }
};

main();
