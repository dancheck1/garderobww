// Runs in a disposable local worker, without access to the wardrobe or photos outside this job.
self.onmessage = async ({ data: { model, wasm, tensor } }) => {
  try {
    const url = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }))
    ort.env.wasm.numThreads = 1
    ort.env.wasm.simd = true
    ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': url, 'ort-wasm.wasm': url }
    const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
    const result = await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, 320, 320]),
    })
    const mask = result[session.outputNames[0]].data
    self.postMessage({ mask })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
