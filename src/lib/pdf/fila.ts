// O pdfjs roda na mesma thread que atende as requisições, então cada processo lê no máximo
// PDF_SIMULTANEOS arquivos por vez (padrão 2) e os outros esperam. A variável é lida quando o
// processo sobe.
import { criarLimitador, inteiroDoAmbiente } from "../limitador";

export const naFilaDoPdf = criarLimitador(inteiroDoAmbiente(process.env.PDF_SIMULTANEOS, 2));
