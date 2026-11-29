// pacchetto caricato solo quando serve (anteprima ed export): window.CTEsporta
import * as pdfjs from "pdfjs-dist/build/pdf.mjs";
import { generaPdf } from "./pdf.js";
import { ASPETTO_BASE } from "./modello.js";
import { generaExcel, leggiExcel } from "./excel.js";

window.CTEsporta = { generaPdf, generaExcel, leggiExcel, pdfjs, ASPETTO_BASE };
