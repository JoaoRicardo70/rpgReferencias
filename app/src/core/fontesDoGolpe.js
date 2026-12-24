// ==========================================
// 🧩 FONTES DO GOLPE — lógica pura. As Habilidades ligadas e as Técnicas equipadas que entram MESMO no golpe desta ficha: ficam de fora as
// anuladas e as sem requisito, como na aba Ataque. Usado pela energia do golpe, pelo golpe repetido e pelo golpe que passa pelo Bloqueio.
// ==========================================
import { itemAnulado } from './anulacao.js';
import { avaliarRequisitos } from './requisitosHabilidade.js';

const lista = (v) => (Array.isArray(v) ? v : []);

export function fontesDoGolpe(ficha) {
    if (!ficha || typeof ficha !== 'object') return { poderes: [], tecnicas: [] };
    const vale = (campo) => (i) => !itemAnulado(ficha, campo, i.id) && avaliarRequisitos(ficha, i).ok;
    return {
        poderes: lista(ficha.poderes).filter(p => p && p.ativa).filter(vale('poderes')),
        tecnicas: lista(ficha.ataquesElementais).filter(m => m && m.equipado && m.tipoMecanica !== 'suporte').filter(vale('ataquesElementais')),
    };
}
