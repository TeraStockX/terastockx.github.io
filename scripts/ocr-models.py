# The PP-OCR models of the screenshot import (assets/ocr/), made small for the browser from the published ones.
# See scripts/ocr-models.md for where they come from and how to run this.
#   python3 scripts/ocr-models.py <det.onnx> <rec.onnx> <rec dictionary.txt> <output directory>
# 1. The recognizer's classifier (18385 classes, mostly Chinese characters) is cut to the characters the
#    screenshots of European apps use: ASCII, accented letters, money signs and a few marks.
# 2. Every larger weight is stored as float16 and cast back to float32 by a node in front of its users (ONNX
#    Runtime folds the casts when the session starts, so it computes in float32 as before).
import sys
import numpy as np
import onnx
from onnx import helper, numpy_helper, TensorProto

DET, REC, DICT, OUT = sys.argv[1:5]

WANT = set(' ' + ''.join(chr(c) for c in range(33, 127)) +
  'ÁÉÍÓÖŐÚÜŰáéíóöőúüűÄäßÀàÂâÇçÈèÊêËëÎîÏïÔôÙùÛûŸÿÑñŁłŚśŻżŹźĆćŃńĄąĘęČčŘřŠšŽžÝýŮůĚěŇňŤťĎďȘșȚțŞşŢţĂăÅåØøÆæÕõÃãÌìÒòœŒ€£¥¢·•…–—−’‘“”×°±§«»¿¡‰™®©')


def fp16_storage(m):
    g = m.graph
    inits, casts = [], []
    for init in list(g.initializer):
        a = numpy_helper.to_array(init)
        if init.data_type != TensorProto.FLOAT or a.size < 64:
            inits.append(init)
            continue
        h = numpy_helper.from_array(a.astype(np.float16), init.name + '_h')
        inits.append(h)
        casts.append(helper.make_node('Cast', [h.name], [init.name], to=TensorProto.FLOAT, name=init.name + '_cast'))
    del g.initializer[:]
    g.initializer.extend(inits)
    # Constant nodes (the detector keeps its weights so).
    nodes = []
    for n in g.node:
        if n.op_type == 'Constant' and n.attribute and n.attribute[0].name == 'value' and n.attribute[0].t.data_type == TensorProto.FLOAT:
            a = numpy_helper.to_array(n.attribute[0].t)
            if a.size >= 64:
                h = numpy_helper.from_array(a.astype(np.float16), n.output[0] + '_h')
                g.initializer.append(h)
                nodes.append(helper.make_node('Cast', [h.name], [n.output[0]], to=TensorProto.FLOAT, name=n.output[0] + '_cast'))
                continue
        nodes.append(n)
    del g.node[:]
    g.node.extend(casts + nodes)
    return m


# Recognizer: the classes cut to WANT (class 0 is the CTC blank, class k the k-th character of the dictionary).
lines = open(DICT, encoding='utf-8').read().split('\n')
chars_all = lines[1:]
keep = [k for k in range(1, len(chars_all) + 1) if chars_all[k - 1] in WANT]
chars = [chars_all[k - 1] for k in keep]
idx = np.array([0] + keep)
rec = onnx.load(REC)
classes = None
for init in rec.graph.initializer:
    a = numpy_helper.to_array(init)
    if init.name == 'linear_8.w_0':
        classes = a.shape[1]
        init.CopyFrom(numpy_helper.from_array(np.ascontiguousarray(a[:, idx]), init.name))
    if init.name == 'linear_8.b_0':
        init.CopyFrom(numpy_helper.from_array(np.ascontiguousarray(a[idx]), init.name))
assert classes == len(chars_all) + 1, 'the dictionary does not match the classifier'
for vi in list(rec.graph.output) + list(rec.graph.value_info):
    dims = vi.type.tensor_type.shape.dim
    if len(dims) and dims[-1].dim_value == classes:
        dims[-1].dim_value = len(idx)
onnx.checker.check_model(rec)
onnx.save(fp16_storage(rec), OUT + '/ppocr-rec.onnx')
open(OUT + '/ppocr-rec.txt', 'w', encoding='utf-8').write('\n'.join(chars))
print('recognizer:', len(chars), 'characters')

det = onnx.load(DET)
onnx.save(fp16_storage(det), OUT + '/ppocr-det.onnx')
print('detector: done')
