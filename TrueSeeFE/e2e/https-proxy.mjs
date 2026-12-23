// Serves the backend over HTTPS with a throwaway certificate: Safari refuses the Secure sign-in
// cookie on plain http://localhost. Usage: node e2e/https-proxy.mjs [port] [backend port]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [port = '3443', backendPort = '3000'] = process.argv.slice(2);
const dir = mkdtempSync(join(tmpdir(), 'truesee-e2e-'));
const [key, cert] = ['key.pem', 'cert.pem'].map((name) => join(dir, name));
execFileSync(
  'openssl',
  ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2'].concat(
    ['-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'],
    ['-keyout', key, '-out', cert],
  ),
  { env: { ...process.env, MSYS_NO_PATHCONV: '1' }, stdio: 'ignore' },
);
const tls = { key: readFileSync(key), cert: readFileSync(cert) };
rmSync(dir, { recursive: true });

const forward = (req) =>
  request({
    host: '127.0.0.1',
    port: backendPort,
    method: req.method,
    path: req.url,
    headers: req.headers,
  });

const server = createServer(tls, (req, res) => {
  const upstream = forward(req);
  upstream.on('response', (answer) => {
    res.writeHead(answer.statusCode, answer.headers);
    answer.pipe(res);
  });
  upstream.on('error', () => res.writeHead(502).end());
  req.pipe(upstream);
});

server.on('upgrade', (req, socket, browserHead) => {
  const upstream = forward(req);
  upstream.on('upgrade', (answer, peer, backendHead) => {
    const lines = [`HTTP/1.1 101 ${answer.statusMessage}`];
    for (let i = 0; i < answer.rawHeaders.length; i += 2) {
      lines.push(`${answer.rawHeaders[i]}: ${answer.rawHeaders[i + 1]}`);
    }
    socket.write(`${lines.join('\r\n')}\r\n\r\n`);
    // Bytes that came with the handshake go on to the other side. The backend's first
    // socket.io packet often arrives here; sent back to the backend, it closed the socket.
    socket.write(backendHead);
    peer.write(browserHead);
    peer.pipe(socket).pipe(peer);
    peer.on('error', () => socket.destroy());
    socket.on('error', () => peer.destroy());
  });
  upstream.on('response', () => socket.destroy());
  upstream.on('error', () => socket.destroy());
  upstream.end();
});

server.listen(Number(port), () => console.log(`https://localhost:${port}`));
