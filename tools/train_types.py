"""Rebuild types.onnx from the three local inputs documented in docs/model.md."""
from collections import Counter
import csv
from io import BytesIO

import numpy as np
import onnx
from onnx import helper, numpy_helper
import onnxruntime as ort
from PIL import Image, ImageOps
import pyarrow.parquet as pq
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split

labels = {
    'Tshirts': 'tee', 'Shirts': 'shirt', 'Tops': 'blouse',
    'Sports Shoes': 'shoe', 'Casual Shoes': 'sneaker', 'Formal Shoes': 'loafer',
    'Heels': 'loafer', 'Flats': 'loafer', 'Sandals': 'sandal', 'Flip Flops': 'sandal',
    'Handbags': 'bag', 'Backpacks': 'bag', 'Clutches': 'bag', 'Duffel Bag': 'bag',
    'Briefs': 'underwear', 'Bra': 'underwear', 'Trunk': 'underwear',
    'Socks': 'socks', 'Jeans': 'jeans', 'Shorts': 'shorts', 'Trousers': 'pants',
    'Dresses': 'dress', 'Track Pants': 'jogger', 'Sweatshirts': 'sweat',
    'Caps': 'hat', 'Sweaters': 'knit', 'Jackets': 'jacket', 'Innerwear Vests': 'tank',
    'Skirts': 'skirt', 'Scarves': 'scarf', 'Stoles': 'scarf',
}
with open('styles.csv', encoding='utf8') as stream:
    types = {row['id']: labels[row['articleType']] for row in csv.DictReader(stream)
             if row['articleType'] in labels}

def pixels(blob):
    im = Image.open(BytesIO(blob)).convert('RGB')
    # Preserve the shape and leave a narrow neutral margin like the app.
    rgb = np.asarray(ImageOps.pad(im, (224, 224), color='white'), dtype=np.float32)
    return ((rgb / 255 - [.485,.456,.406]) / [.229,.224,.225]).transpose(2,0,1)[None].astype('f')

model = onnx.load('net.onnx')
graph = model.graph
head = graph.node[-1]
del graph.node[-1]
for w in list(graph.initializer):
    if w.name in head.input:
        graph.initializer.remove(w)
del graph.output[:]
graph.output.append(helper.make_tensor_value_info(head.input[0], onnx.TensorProto.FLOAT, [1,1024]))
opts = ort.SessionOptions()
opts.intra_op_num_threads = 1
session = ort.InferenceSession(model.SerializeToString(), opts, providers=['CPUExecutionProvider'])
counts = Counter()
x, y = [], []
for batch in pq.ParquetFile('train.parquet').iter_batches(256, columns=['id','image']):
    for row in batch.to_pylist():
        label = types.get(str(row['id']))
        if not label or counts[label] >= 600:
            continue
        vector = session.run(None, {'x':pixels(row['image']['bytes'])})[0][0]
        x.append(vector)
        y.append(label)
        counts[label] += 1
        if len(y)%1000==0:
            print(len(y),flush=True)
print(counts)
x = np.array(x)
x /= np.maximum(np.linalg.norm(x,axis=1,keepdims=True),1e-8)
x_train, x_test, y_train, y_test = train_test_split(x,y,test_size=.20,stratify=y,random_state=42)
clf = LogisticRegression(C=40, max_iter=500).fit(x_train,y_train)
scores = clf.predict_proba(x_test)
ranked = clf.classes_[np.argsort(-scores,axis=1)]
print(len(y_test), 'held out. Top 1 / top 3', *(np.mean((ranked[:,:k] == np.array(y_test)[:,None]).any(axis=1)) for k in (1,3)))
print('types:',list(clf.classes_))
graph.node.append(helper.make_node('LpNormalization',[head.input[0]],['normalized'],axis=1,p=2))
head.input[0]='normalized'
graph.node.append(head)
graph.initializer.extend([numpy_helper.from_array(w.astype('f'),name) for w,name in zip((clf.coef_,clf.intercept_),head.input[1:])])
del graph.output[:]
graph.output.append(helper.make_tensor_value_info(head.output[0],onnx.TensorProto.FLOAT,[1,len(counts)]))
onnx.checker.check_model(model)
onnx.save(model,'types.onnx')
