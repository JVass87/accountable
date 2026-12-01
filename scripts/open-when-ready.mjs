// Waits until both servers answer, says where the app is, and opens it in the browser.
// /api/health is fetched through Vite's proxy, so an answer means both servers are up.
// With --built (`npm start`), the backend serves everything itself, and no browser is opened.
import open from 'open'
import waitOn from 'wait-on'

const built = process.argv.includes('--built')
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT || 8000)
const webPort = built ? apiPort : Number(process.env.ACCOUNTABLE_WEB_PORT || 5173)
const url = `http://localhost:${webPort}`

const waitFor = (resource) =>
  waitOn({
    resources: [resource],
    interval: 250,
    // The first run downloads Python and the packages, which can take a while.
    timeout: 10 * 60 * 1000,
    validateStatus: (status) => status >= 200 && status < 300,
  })

try {
  // The backend first, so Vite's proxy isn't asked before the backend can answer.
  await waitFor(`http-get://127.0.0.1:${apiPort}/api/health`)
  await waitFor(`http-get://127.0.0.1:${webPort}/api/health`)
} catch {
  console.error('Accountable did not start within 10 minutes. Check the messages above for what went wrong.')
  process.exit(1)
}

console.log(`Accountable is running at ${url}`)
if (!built && !process.env.ACCOUNTABLE_NO_OPEN) {
  await open(url)
}
