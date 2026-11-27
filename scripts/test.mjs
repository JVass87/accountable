// `npm test`: the type check and every test suite, carrying on after a failure, then a summary.
import { runChecks, testChecks } from './run-checks.mjs'

runChecks(testChecks)
