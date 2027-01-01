// Run the same release checks locally and in GitHub Actions after both builds.
const {execFileSync}=require('node:child_process')
const {chromium}=require('playwright')
const path=require('node:path')
for (const [engine,suites] of [
  ['chromium',['mobile','layout','web','updates','fitting','outlines','recommend']],
  ['webkit',['layout','updates']],
]) {
  for (const suite of suites) {
    console.log(engine+' · '+suite)
    try {
      execFileSync(process.execPath,[path.join(__dirname,suite+'.cjs')],{
        env:{...process.env,CHROME:process.env.CHROME||chromium.executablePath(),TEST_ENGINE:engine},
        stdio:'inherit',
      })
    } catch {
      // Collect all browser failures, then stop the release before publication.
      console.error(engine+' · '+suite+' failed')
      process.exitCode=1
    }
  }
}
