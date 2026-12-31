// Only numerical tensors and packaged ONNX graphs cross the worker boundary.
let visionSession, scoreSession

async function loadGraph(bytes) {
  return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'basic' })
}
async function runRanker(data) {
  if (data.wasm) {
    const url = URL.createObjectURL(new Blob([data.wasm], { type: 'application/wasm' }))
    ort.env.wasm.numThreads = 1
    ort.env.wasm.simd = true
    ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': url, 'ort-wasm.wasm': url }
    scoreSession = await loadGraph(data.fit)
    if (data.parts) visionSession = await loadGraph(await new Blob(data.parts).arrayBuffer())
    return true
  }
  if (data.pixels) {
    const result = await visionSession.run({ pixels: new ort.Tensor('float32', data.pixels, [1,3,224,224]) })
    return result[visionSession.outputNames[0]].data
  }
  const { count, categories, mask, features } = data
  const result = await scoreSession.run({
    features: new ort.Tensor('float32', features, [count,5,1024]),
    categories: new ort.Tensor('int32', categories, [count,5]),
    mask: new ort.Tensor('float32', mask, [count,1,1,6]),
  })
  return result[scoreSession.outputNames[0]].data
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ result: await runRanker(data) })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
