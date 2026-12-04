# The text recognition models of the screenshot import

The portfolio import reads screenshots in the browser with two models of
[PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) (Apache-2.0), run by
[ONNX Runtime Web](https://onnxruntime.ai/) (MIT, loaded from jsDelivr at a pinned version). The code is
`assets/js/ppocr.js` (detection, recognition), `assets/js/ocr-worker.js` (a worker that runs them) and
`assets/js/ocr-import.js` (the reading of a portfolio from the words).

| File in `assets/ocr/` | Model | Taken from |
| --- | --- | --- |
| `ppocr-det.onnx` | PP-OCRv4 detection (`ch_PP-OCRv4_det_infer`) | npm `paddle-ocr-onnx-models@0.2.0` (Apache-2.0), `models/ch_PP-OCRv4_det_infer.onnx` |
| `ppocr-rec.onnx`, `ppocr-rec.txt` | PP-OCRv5 mobile recognition | npm `pdfmarkdown-ppocrv5-models@1.0.0` (Apache-2.0), `recognition/PP-OCRv5_mobile_rec_infer.onnx` and `ppocrv5_dict.txt` |

`assets/ocr/LICENSE` is the Apache-2.0 licence of the models; `assets/ocr/NOTICE` says what was changed.

## What was changed

`scripts/ocr-models.py` makes the files from the published ones:

1. The recognizer's last layer (`linear_8`) is cut from 18385 classes (mostly Chinese characters) to 175: the
   CTC blank and the 174 characters of European apps that the dictionary has (ASCII, accented letters such as
   á é í ó ö ú ü, € £ ¥ and a few marks). Its scores for these characters are unchanged; the others can no
   longer be chosen. `ppocr-rec.txt` lists the kept characters, one a line, in class order (the space last).
2. Every larger weight of both models is stored as float16 and cast back to float32 when the session starts.

Sizes: about 2.4 MB (detection) and 3.9 MB (recognition), from 4.7 MB and 16.6 MB.

## Making them again

```sh
npm pack paddle-ocr-onnx-models@0.2.0 pdfmarkdown-ppocrv5-models@1.0.0   # then untar each
pip install onnx numpy
python3 scripts/ocr-models.py \
  paddle-ocr-onnx-models/package/models/ch_PP-OCRv4_det_infer.onnx \
  pdfmarkdown-ppocrv5-models/package/recognition/PP-OCRv5_mobile_rec_infer.onnx \
  pdfmarkdown-ppocrv5-models/package/recognition/ppocrv5_dict.txt \
  assets/ocr
```

SHA-256 of the sources and of the results:

```
d2a7720d45a54257208b1e13e36a8479894cb74155a5efe29462512d42f49da9  ch_PP-OCRv4_det_infer.onnx
d253c3cbee6e507828a5271a30ab0ec8ae7c2a99d0cc8e6f844fe380809d22b3  PP-OCRv5_mobile_rec_infer.onnx
9dfc80c50b6cb07399a47a7cf25d11db475fb4ad0e1fc96b2eff6467c8166ff3  ppocrv5_dict.txt
04ebf4f8790a1e89c0ef296d7d76fa49e952a08d3a635a4ea8a6188db59f89f0  ppocr-det.onnx
bd03e43d15a093481d726ba24e064a98c947d7cb4939017e3e46aa21fe9fc395  ppocr-rec.onnx
59f79c542176babdaa19b72cbc50a8f0b4877c4fd600486df554538e8dd34a18  ppocr-rec.txt
```

## In the browser

ONNX Runtime Web 1.31.1 (`ort.wasm.min.mjs` and its WebAssembly, about 2.8 MB compressed) is loaded from
jsDelivr only when someone imports a screenshot, then kept by the browser like the models (about 6.3 MB from
this site). Up to three workers read at once, each with its own runtime (the WebAssembly runs on one core
each: GitHub Pages cannot send the headers that multi-threaded WebAssembly needs). Nothing is uploaded: the
image is read on the device.
