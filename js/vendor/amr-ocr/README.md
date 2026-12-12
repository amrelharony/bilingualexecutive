# Local note recognition

The Notes view loads these files on demand in a dedicated worker. The selected photo stays in browser memory.

- [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0) supplies the WebAssembly backend and JavaScript loader. See ONNX-LICENSE.txt and ONNX-NOTICES.txt.
- PaddlePaddle supplies [English PP-OCRv5](https://huggingface.co/PaddlePaddle/en_PP-OCRv5_mobile_rec_onnx/tree/3fafbc3b5dcf93dd72add9f48368be8a3a2cd33b) and [Arabic PP-OCRv5](https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/tree/14aaedcd75825982689ecf5cd64ab33ee083215a) mobile recognition models under Apache 2.0. See PaddleOCR-LICENSE.txt. Their original inference.onnx files were renamed. Each JSON alphabet is derived from the corresponding inference.yml character dictionary with the CTC blank prepended and a space appended.

For best results, photograph straight lines of distinct dark writing on light paper. The scanner supports up to 32 lines in one photo. It cannot guarantee recognition of cursive writing or unusual layouts.
