import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import corePath from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";

export async function readLocalImage(file: Blob, progress: (s: string) => void) {
  let worker: Worker | undefined;
  let stopped = false;
  let timer: number | undefined;
  const run = async () => {
    const bitmap = await createImageBitmap(file);
    const pixels = bitmap.width * bitmap.height;
    bitmap.close();
    if (pixels > 12000000) throw new Error("Crop the image to the timetable and try again.");
    worker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: "/ocr", gzip: false,
      workerPath, corePath, workerBlobURL: false, cacheMethod: "none",
      logger: event => {
        if (!stopped && event.status === "recognizing text")
          progress("Reading on device · " + Math.round(event.progress * 100) + "%");
      },
      errorHandler: () => progress("Image recognition failed. Try a clearer image or paste text."),
    });
    if (stopped) return worker.terminate().then(() => "");
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const result = await worker.recognize(file);
    const text = result.data.text.trim().replace(/[;¦]/g, "|").replace(/[–—]/g, "-");
    if (!text || text.length > 8000) throw new Error("Crop to the class rows or use a text file.");
    return text;
  };
  try {
    return await Promise.race([run(), new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error("Recognition timed out. Try a smaller image or paste text.")), 45000);
    })]);
  } finally {
    stopped = true;
    clearTimeout(timer);
    await worker?.terminate();
  }
}
