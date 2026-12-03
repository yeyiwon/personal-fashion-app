// The OCR worker, model and notices are served by BELLO. Photos stay in the browser.
import {copyFile,mkdir} from 'node:fs/promises';
const base=new URL('../',import.meta.url);
const files={
  'worker.min.js':'tesseract.js/dist/worker.min.js',
  'core.wasm.js':'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'kor.traineddata.gz':'@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz',
  'eng.traineddata.gz':'@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'LICENSE.txt':'tesseract.js-core/LICENSE',
  'worker.min.js.LICENSE.txt':'tesseract.js/dist/worker.min.js.LICENSE.txt',
};
await mkdir(new URL('public/ocr/',base),{recursive:true});
for(const [name,source] of Object.entries(files)){
  await copyFile(new URL('node_modules/'+source,base),new URL('public/ocr/'+name,base));
}
