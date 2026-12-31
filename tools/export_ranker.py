"""Convert the pinned FashionCLIP and FitCheck weights into local browser assets.
Use the dependency versions and file names in docs/recommender.md.
"""
import json
import sys
from pathlib import Path

import numpy as np
import onnx
from onnx import helper, numpy_helper, TensorProto
from safetensors.numpy import load_file
from tokenizers import Tokenizer

SOURCE = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[1] / 'app/src/main/assets'
TYPES = {
    'tee':'t-shirt', 'shirt':'button down shirt', 'jumper':'pullover', 'knit':'knit sweater',
    'hoodie':'hoodie', 'sweat':'sweatshirt', 'polo':'polo shirt', 'tank':'tank top',
    'long':'long sleeve t-shirt', 'cardigan':'cardigan', 'blouse':'blouse', 'jacket':'jacket',
    'windbreaker':'windbreaker', 'coat':'coat', 'down':'puffer jacket', 'blazer':'blazer',
    'pants':'trousers', 'jeans':'jeans', 'skirt':'skirt', 'shorts':'shorts', 'jogger':'sweatpants',
    'dress':'dress', 'shoe':'running shoes', 'sneaker':'sneakers', 'loafer':'loafers',
    'sandal':'sandals', 'boot':'boots', 'highboot':'tall boots', 'bag':'bag', 'hat':'baseball cap',
    'cap':'beanie', 'scarf':'scarf', 'other':'accessory',
}
COLORS = {'Чёрный':'black', 'Белый':'white', 'Графитовый':'charcoal', 'Серый':'gray',
          'Бордовый':'burgundy', 'Розовый':'pink', 'Красный':'red', 'Бежевый':'beige',
          'Коричневый':'brown', 'Оранжевый':'orange', 'Оливковый':'olive', 'Жёлтый':'yellow',
          'Зелёный':'green', 'Бирюзовый':'turquoise', 'Тёмно-синий':'navy blue',
          'Голубой':'light blue', 'Синий':'blue', 'Фиолетовый':'purple'}
STYLES = {'casual':'everyday casual', 'street':'urban streetwear', 'minimal':'minimalist monochrome',
          'smart':'smart casual', 'formal':'formal business office', 'sport':'sporty athletic',
          'preppy':'preppy college', 'outdoor':'outdoor hiking', 'grunge':'grunge punk',
          'y2k':'y2k 2000s', 'tech':'technical techwear', 'classic':'classic old money'}

def texts(w):
    # Precompute the closed vocabulary exactly once. The causal mask makes
    # right padding after the end-of-text token irrelevant to the pooled vector.
    tokenizer = Tokenizer.from_file(str(SOURCE / 'clip-tokenizer.json'))
    if hasattr(tokenizer, 'compile'):
        tokenizer = tokenizer.compile()
    phrases = {key + '/' + tone: color + ' ' + label
               for key, label in TYPES.items() for tone, color in COLORS.items()}
    phrases.update({key: 'a photo of a ' + label + ' fashion outfit' for key, label in STYLES.items()})
    ids = [tokenizer.encode(text).ids for text in phrases.values()]
    n = max(map(len, ids))
    end = np.array([len(row)-1 for row in ids])
    tokens = np.array([row + [0]*(n-len(row)) for row in ids])

    def norm(x, key):
        std = np.sqrt(x.var(axis=-1, keepdims=True) + 1e-5)
        return (x - x.mean(axis=-1, keepdims=True)) / std * w[key+'.weight'] + w[key+'.bias']

    def dense(x, key):
        return x @ w[key+'.weight'].T + w[key+'.bias']

    x = w['text_model.embeddings.token_embedding.weight'][tokens]
    x += w['text_model.embeddings.position_embedding.weight'][:n]
    mask = np.triu(np.full((n,n), -1e4, np.float32), 1)
    for layer in range(12):
        prefix = f'text_model.encoder.layers.{layer}.'
        y = norm(x, prefix+'layer_norm1')
        q,k,v = [dense(y, prefix+'self_attn.'+name+'_proj').reshape(-1,n,8,64).transpose(0,2,1,3)
                 for name in 'qkv']
        attention = (q @ k.swapaxes(-1,-2)) / 8 + mask
        attention = np.exp(attention - attention.max(axis=-1,keepdims=True))
        attention /= attention.sum(axis=-1, keepdims=True)
        y = (attention @ v).transpose(0,2,1,3).reshape(x.shape)
        x += dense(y, prefix+'self_attn.out_proj')
        y = dense(norm(x, prefix+'layer_norm2'), prefix+'mlp.fc1')
        x += dense(y / (1 + np.exp(-1.702*y)), prefix+'mlp.fc2')
    eos = norm(x[np.arange(len(ids)), end], 'text_model.final_layer_norm')
    features = eos @ w['text_projection.weight'].T
    features /= np.linalg.norm(features, axis=1, keepdims=True)
    assert np.isfinite(features).all()
    features.astype('<f4').tofile(OUT / 'captions.bin')
    (OUT / 'captions.js').write_text('export const captions = ' +
        json.dumps(list(phrases), ensure_ascii=False, indent=2) + '\n', encoding='utf8')

class Graph:
    def __init__(self, weights):
        self.weights = weights
        self.nodes = []
        self.params = []

    def data(self, array):
        name = 'p' + str(len(self.params))
        self.params.append(numpy_helper.from_array(np.asarray(array), name))
        return name

    def op(self, op, *args, count=1, **attrs):
        out = [f'{op}_{len(self.nodes)}_{i}' for i in range(count)]
        inputs = [x if isinstance(x,str) else self.data(x) for x in args]
        self.nodes.append(helper.make_node(op, inputs, out, **attrs))
        return out if count > 1 else out[0]

    def norm(self, x, key):
        return self.op('LayerNormalization', x, self.weights[key+'.weight'],
                       self.weights[key+'.bias'], epsilon=1e-5)

    def linear(self, x, key, quant=False, bias=True):
        w = self.weights[key + '.weight'].T
        if quant:
            # One scale per output channel. Use uint8 for WebAssembly kernels.
            scale = np.maximum(abs(w).max(axis=0)/127, 1e-8)
            quantized = (np.rint(w/scale) + 128).astype('uint8')
            values, factor, zero = self.op('DynamicQuantizeLinear', x, count=3)
            acc = self.op('MatMulInteger', values, quantized, zero, np.uint8(128))
            x = self.op('Mul', self.op('Cast',acc,to=TensorProto.FLOAT), self.op('Mul',factor,scale))
        else:
            x = self.op('MatMul', x, w)
        return self.op('Add', x, self.weights[key+'.bias']) if bias else x

    def attention(self, qkv, heads, length, width, mask=None):
        def split(x, order):
            return self.op('Transpose', self.op('Reshape', x, [-1,length,heads,width]), perm=order)
        q,k,v = qkv
        scores = self.op('MatMul', split(q,[0,2,1,3]), split(k,[0,2,3,1]))
        scores = self.op('Mul', scores, np.float32(width**-0.5))
        if mask is not None:
            scores = self.op('Add',scores,mask)
        weighted = self.op('MatMul', self.op('Softmax',scores,axis=-1), split(v,[0,2,1,3]))
        return self.op('Reshape',self.op('Transpose',weighted,perm=[0,2,1,3]),[-1,length,heads*width])

    def save(self, inputs, output, shape):
        def spec(name, dims, kind=TensorProto.FLOAT):
            return helper.make_tensor_value_info(name, kind, dims)
        graph = helper.make_graph(self.nodes, 'wardrobe', [spec(*row) for row in inputs],
                                  [spec(output,shape)], self.params)
        model = helper.make_model(graph, opset_imports=[helper.make_opsetid('',17)], ir_version=9)
        onnx.checker.check_model(model)
        return model.SerializeToString()

def vision(w, quant=True):
    graph = Graph(w)
    op = graph.op
    emb = 'vision_model.embeddings.'
    x = op('Conv','pixels',w[emb+'patch_embedding.weight'],strides=[32,32], kernel_shape=[32,32])
    x = op('Transpose',op('Reshape',x,[1,768,49]),perm=[0,2,1])
    x = op('Concat',w[emb+'class_embedding'].reshape(1,1,-1),x,axis=1)
    x = graph.norm(op('Add', x, w[emb+'position_embedding.weight']), 'vision_model.pre_layrnorm')
    for layer in range(12):
        prefix = f'vision_model.encoder.layers.{layer}.'
        y = graph.norm(x, prefix+'layer_norm1')
        qkv = [graph.linear(y,prefix+'self_attn.'+k+'_proj',quant) for k in 'qkv']
        y = graph.attention(qkv,12,50,64)
        x = op('Add',x,graph.linear(y,prefix+'self_attn.out_proj',quant))
        y = graph.linear(graph.norm(x,prefix+'layer_norm2'),prefix+'mlp.fc1',quant)
        y = op('Mul', y, op('Sigmoid', op('Mul', y, np.float32(1.702))))
        x = op('Add',x,graph.linear(y,prefix+'mlp.fc2',quant))
    x = graph.norm(op('Gather',x,np.int64(0),axis=1),'vision_model.post_layernorm')
    x = graph.linear(x,'visual_projection',False,False)
    result = op('LpNormalization',x,axis=1,p=2)
    return graph.save([('pixels',[1,3,224,224])], result,[1,512])

def fitcheck(w):
    graph = Graph(w)
    op = graph.op
    x = graph.linear(graph.norm('features','items.input_norm'),'items.project')
    categories = op('Gather',w['items.category.weight'],'categories',axis=0)
    x = graph.norm(op('Add',x,categories),'items.norm')
    token = op('Expand',w['outfit_token'],op('Concat', op('Shape',x,start=0,end=1),[1,256],axis=0))
    x = op('Concat',token,x,axis=1)
    for layer in range(2):
        prefix = f'layers.{layer}.'
        y = graph.norm(x,prefix+'norm1')
        proj = prefix+'attn.in_proj_'
        y = op('Add', op('MatMul',y,w[proj+'weight'].T),w[proj+'bias'])
        y = graph.attention(op('Split',y,count=3,axis=-1),8,6,32,'mask')
        x = op('Add', x, graph.linear(y,prefix+'attn.out_proj'))
        y = graph.linear(graph.norm(x,prefix+'norm2'),prefix+'ff.0')
        cdf = op('Add', np.float32(1), op('Erf',op('Mul',y,np.float32(2**-0.5))))
        y = op('Mul', op('Mul',y,np.float32(0.5)), cdf)
        x = op('Add',x,graph.linear(y,prefix+'ff.3'))
    first = graph.norm(op('Gather',x,np.int64(0),axis=1),'norm')
    scores = op('Sigmoid',graph.linear(first,'head'))
    return graph.save([('features',['batch',5,1024]), ('categories',['batch',5],TensorProto.INT32),
                       ('mask',['batch',1,1,6])], scores,['batch',1])

if __name__ == '__main__':
    config = json.loads((SOURCE/'fit-config.json').read_text())
    assert config['fitcheck']['encoder']['revision'] == '7e3ba62ce16b379a1ab479346b66f192e76f51b7'
    (OUT/'fitcheck.onnx').write_bytes(fitcheck(load_file(SOURCE/'fit-model.safetensors')))
    clip = load_file(SOURCE/'clip-model.safetensors')
    model = vision(clip)
    # Keep each asset below 25 MiB, including on static hosts with upload limits.
    size = 20 * 1024**2
    assert 4*size < len(model) <= 5*size
    for i in range(5):
        (OUT/f'fashion-{i}.bin').write_bytes(model[i*size:(i+1)*size])
    print('Vision bytes:',len(model),flush=True)
    texts(clip)
    print('FitCheck and captions ready',flush=True)
