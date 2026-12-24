// ==========================================
// ⚔️ GOLPES DA LUTA — lógica pura do evento de gatilho `golpeNaLuta`: "quando qualquer um acertar um golpe na luta" (aliado, inimigo ou eu).
// Um golpe = uma entrada de dano no Feed (golpe em Área conta uma vez; cada reuso é um golpe). As chaves do Feed são ordenadas pelo tempo:
//   ficha.combate.golpesVistos = chave da última entrada já contada
// Assim recarregar a página não conta de novo, e o que aconteceu com o app fechado é contado na volta (o que ainda estiver no Feed carregado).
// Só conta quem está na luta (iniciativa > 0); fora dela o marco some e a próxima luta começa do zero. Golpe com mais de JANELA_GOLPES_MS
// não dispara mais (ficha que ficou "na luta" de um dia para o outro).
// ==========================================
import { coletarGatilhos } from './gatilhos.js';

export const EVENTO_GOLPE_NA_LUTA = 'golpeNaLuta';
export const JANELA_GOLPES_MS = 2 * 60 * 60 * 1000;

export const temGatilhoDeGolpeNaLuta = (ficha) => coletarGatilhos(ficha).some(c => c.gatilho.evento.tipo === EVENTO_GOLPE_NA_LUTA);
export const estaNaLuta = (ficha) => Number(ficha && ficha.iniciativa) > 0;

// Chaves dos golpes do Feed posteriores ao marco, em ordem.
export function golpesDepoisDe(feed, marco, agora = Date.now()) {
    if (!marco) return [];
    return (Array.isArray(feed) ? feed : []).filter(e => e && e.tipo === 'dano' && e._chave && e._chave > marco && !(e.ts != null && agora - Number(e.ts) > JANELA_GOLPES_MS)).map(e => e._chave).sort();
}
