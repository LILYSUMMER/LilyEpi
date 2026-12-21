const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Get local IP address
function getLocalIpAddress() {
    const interfaces = os.networkInterfaces();
    for (const interfaceName of Object.keys(interfaces)) {
        const addresses = interfaces[interfaceName];
        for (const address of addresses) {
            if (address.family === 'IPv4' && !address.internal) {
                return address.address;
            }
        }
    }
    return '127.0.0.1';
}

const options = {
    key: fs.readFileSync('ssl/private.key'),
    cert: fs.readFileSync('ssl/certificate.crt')
};

const rootDir = path.resolve(__dirname);
const blocked = /^(ssl|supabase|\.git|docs|node_modules)(\/|$)/;

const server = https.createServer(options, function (req, res) {
    const url = new URL(req.url, 'https://localhost');
    let pathname = decodeURIComponent(url.pathname);

    if (pathname.includes('\0')) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad request');
        return;
    }

    if (/^\/fifa-ar(\/|\/index\.html|\.html)?$/i.test(pathname)) {
        res.writeHead(301, { Location: '/' });
        res.end();
        return;
    }

    if (pathname.endsWith('/')) pathname += 'index.html';
    const filePath = path.resolve(rootDir, '.' + pathname);
    const rel = path.relative(rootDir, filePath);
    if (rel.startsWith('..') || path.isAbsolute(rel) || blocked.test(rel)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self), payment=(self)');

    // 파일 확장자에 따른 Content-Type 설정
    const extname = String(path.extname(filePath)).toLowerCase();
    const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.wav': 'audio/wav',
        '.mp4': 'video/mp4',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2',
        '.ttf': 'application/font-ttf',
        '.eot': 'application/vnd.ms-fontobject',
        '.otf': 'application/font-otf',
        '.wasm': 'application/wasm',
        '.glb': 'model/gltf-binary',
        '.gltf': 'model/gltf+json',
        '.patt': 'text/plain'
    };

    const contentType = mimeTypes[extname] || 'application/octet-stream';

    // 파일 읽기 및 응답
    fs.readFile(filePath, function(error, content) {
        if (error) {
            if(error.code === 'ENOENT') {
                res.writeHead(404);
                res.end('File not found');
            } else {
                res.writeHead(500);
                res.end('Server Error: '+error.code);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

const port = 3000;
const localIp = getLocalIpAddress();

server.listen(port, '0.0.0.0', function() {
    console.log(`Server running at:`);
    console.log(`- Local: https://localhost:${port}/`);
    console.log(`- Network: https://${localIp}:${port}/`);
    console.log('\nUse the Network URL on your mobile device');
    console.log('You might need to accept the self-signed certificate in your browser');
}); 