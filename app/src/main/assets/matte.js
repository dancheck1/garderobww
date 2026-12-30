// Runs in a disposable local worker, without access to the wardrobe or photos outside this job.
self.onmessage = async ({ data: { model, wasm, tensor, side } }) => {
  try {
    if (wasm) {
      const url = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }))
      ort.env.wasm.numThreads = 1
      ort.env.wasm.simd = true
      ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': url, 'ort-wasm.wasm': url }
    }
    const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
    const result = await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, side, side]),
    })
    const values = result[session.outputNames[0]].data
    await session.release()
    self.postMessage({ values })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
