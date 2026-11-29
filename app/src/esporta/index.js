// pacchetto caricato solo quando serve (anteprima, export, importazione): window.CTEsporta
import * as pdfjs from "pdfjs-dist/build/pdf.mjs";
import initSqlJs from "sql.js/dist/sql-wasm.js";
import { generaPdf } from "./pdf.js";
import { ASPETTO_BASE } from "./modello.js";
import { generaExcel, leggiExcel, leggiFogli } from "./excel.js";

let sql = null;
const sqlite = () => (sql ??= initSqlJs({ locateFile: () => new URL("lib/sql-wasm.wasm", location.href).href }));

window.CTEsporta = { generaPdf, generaExcel, leggiExcel, leggiFogli, sqlite, pdfjs, ASPETTO_BASE };
