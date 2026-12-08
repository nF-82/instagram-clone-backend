// Starts only disposable local services. Never uses the project's .env database.
const { MongoMemoryServer } = require('mongodb-memory-server')
const { spawn } = require('node:child_process')
const path = require('node:path')
const net = require('node:net')

async function assertFree(port) {
  await new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.once('error', () => reject(new Error(`Test port ${port} is already in use`)))
    probe.listen(port, '127.0.0.1', () => probe.close(resolve))
  })
}

async function main() {
  await assertFree(19482)
  await assertFree(19483)
  const mongo = await MongoMemoryServer.create({ instance: { dbName: 'chat_browser_test_disposable', ip: '127.0.0.1' } })
  const backend = spawn(process.execPath, ['src/index.js'], { env: { ...process.env, MONGO_URI: mongo.getUri(), JWT_SECRET: 'browser-synthetic-secret', PORT: '19482' }, stdio: 'inherit' })
  const frontPath = path.resolve(__dirname, '../../instagram-clone-front')
  const vite = spawn(process.execPath, [path.join(frontPath, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '19483', '--strictPort'], { cwd: frontPath, env: { ...process.env, VITE_API_URL: 'http://127.0.0.1:19482' }, stdio: 'inherit' })
  async function cleanup() { backend.kill(); vite.kill(); await mongo.stop(); process.exit() }
  backend.once('exit', cleanup)
  vite.once('exit', cleanup)
  process.on('SIGINT', cleanup)
  process.on('SIGTERM', cleanup)
  console.log('Browser fixture started: http://127.0.0.1:19483')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
