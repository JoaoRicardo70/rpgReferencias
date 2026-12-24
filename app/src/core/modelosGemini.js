// ==========================================
// 🔁 MODELO QUE SAIU DO AR — lógica pura. O Google desliga modelos de tempos em tempos (o erro vem como 404); a chave
// continua valendo para os modelos novos. Em vez de a Sexta parar até alguém trocar na ⚙️ Config, escolhe-se um substituto
// da lista de modelos que a própria chave enxerga (services/sextaFeiraIA.js > listarModelosGemini).
// ==========================================
import { MODELO_GEMINI_PADRAO } from './sextaFeira';

// Só lê a versão logo depois de "gemini-" (ex.: 3.8); sufixos de data como exp-1206 não contam.
const versao = (id) => { const m = String(id).match(/gemini-(\d+(?:\.\d+)?)/); return m ? Math.min(m[1] * 1, 99) : 0; };
const ehInstavel = (id) => /(preview|exp|experimental)/i.test(id);
const ehLite = (id) => /lite/i.test(id);
const ehFlash = (id) => /flash/i.test(id);
const ehPro = (id) => /pro/i.test(id);

// ids: modelos de texto disponíveis para a chave (ex.: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', ...]).
// atual: o modelo que sumiu. Devolve o substituto, ou '' se não houver nenhum.
export function escolherModeloSubstituto(ids, atual = '') {
    const lista = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter(id => id && id !== atual))];
    if (!lista.length) return '';
    // O padrão do app, se a chave enxerga ele (é o que testamos e recomendamos).
    if (lista.includes(MODELO_GEMINI_PADRAO) && !(ehLite(atual) && lista.some(id => ehLite(id) && !ehInstavel(id)))) return MODELO_GEMINI_PADRAO;
    const queriaLite = ehLite(atual);
    const nota = (id) => {
        let n = 0;
        if (!ehInstavel(id)) n += 400;               // estável antes de preview/experimental
        if (ehFlash(id)) n += 500;                   // flash: rápido e com cota gratuita boa
        if (queriaLite === ehLite(id)) n += 200;     // mesma família (lite continua lite)
        if (ehPro(id)) n -= 600;                     // pro: cota gratuita pequena (por último)
        return n + versao(id);                       // e o mais novo
    };
    return lista.slice().sort((a, b) => (nota(b) - nota(a)) || b.localeCompare(a, 'en', { numeric: true }))[0];
}
