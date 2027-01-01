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
    const values = result[session.outputNames[0]].data.slice()
    // Only recheck ambiguous type predictions. Use the already loaded
    // classifier, never a second segmentation pass.
    if(side===224){
      const best=Math.max(...values)
      const total=values.reduce((n,x)=>n+Math.exp(x-best),0)
      if(total>1/.6 && total<1/.14){
        const reflected=new Float32Array(tensor.length)
        for(let i=0;i<tensor.length;i+=side)
          for(let x=0;x<side;x++)reflected[i+x]=tensor[i+side-1-x]
        const second=await session.run({
          [session.inputNames[0]]:new ort.Tensor('float32',reflected,[1,3,side,side]),
        })
        const other=second[session.outputNames[0]].data
        for(let k=0;k<values.length;k++)values[k]=(values[k]+other[k])*.5
      }
    }
    await session.release()
    self.postMessage({ values })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
