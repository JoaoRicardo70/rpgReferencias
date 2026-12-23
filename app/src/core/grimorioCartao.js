// ==========================================
// 📖 CARTÃO DO GRIMÓRIO — lógica pura.
//
// Cada Poder/Habilidade/Forma da lista é um cartão com seções (Resumo, Habilidades, Combate, Domínio & Formas,
// Gerenciar). As habilidades que NASCEM de um Poder (nasceDe = ele: o Genjutsu do Sharingan, as técnicas de uma Forma…)
// moram dentro do cartão dele, não soltas na lista da categoria. Aqui: quem fica aninhado em quem, o caminho até um
// item aninhado (para o destaque abrir o cartão certo) e o resumo curto de cada habilidade de dentro.
// ==========================================
import { descreverDireto, ehUsoDireto, normalizarDireto } from './usoDireto.js';
import { getRotuloAcaoTecnica } from './acoesTecnica.js';

export const ABAS_CARTAO = [
    { id: 'resumo', rotulo: 'Resumo', icone: '📋' },
    { id: 'habilidades', rotulo: 'Habilidades', icone: '🧩' },
    { id: 'combate', rotulo: 'Combate', icone: '⚔️' },
    { id: 'dominio', rotulo: 'Domínio & Formas', icone: '🌀' },
    { id: 'gerenciar', rotulo: 'Gerenciar', icone: '⚙️' },
];
export const ABA_CARTAO_PADRAO = 'resumo';

const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const idDaMae = (p) => (p && p.nasceDe && p.nasceDe.tipo === 'poder' && p.nasceDe.id !== undefined && p.nasceDe.id !== null ? String(p.nasceDe.id) : null);

// { maes: Map(idMãe → [filhas]), aninhados: Set(ids que moram dentro de outro cartão) }.
// Só aninha quando a mãe está na ficha e a cadeia de mães termina num item solto (ciclo = todos ficam soltos).
export function arvoreDoGrimorio(poderes) {
    const itens = lista(poderes);
    const porId = new Map(itens.filter(p => p.id !== undefined && p.id !== null).map(p => [String(p.id), p]));
    const chegaNaRaiz = (p) => {
        const vistos = new Set();
        let atual = p;
        while (atual) {
            const k = String(atual.id);
            if (vistos.has(k)) return false;
            vistos.add(k);
            const mae = idDaMae(atual);
            if (!mae || !porId.has(mae) || mae === k) return true;
            atual = porId.get(mae);
        }
        return true;
    };
    const maes = new Map();
    const aninhados = new Set();
    itens.forEach((p) => {
        const mae = idDaMae(p);
        if (!mae || !porId.has(mae) || mae === String(p.id) || !chegaNaRaiz(p)) return;
        aninhados.add(String(p.id));
        if (!maes.has(mae)) maes.set(mae, []);
        maes.get(mae).push(p);
    });
    return { maes, aninhados };
}

// As mães (da de fora para a de dentro) de um item aninhado; [] se ele está solto na lista.
export function caminhoAteOItem(poderes, id) {
    const { aninhados } = arvoreDoGrimorio(poderes);
    const porId = new Map(lista(poderes).map(p => [String(p.id), p]));
    const caminho = [];
    let atual = porId.get(String(id));
    while (atual && aninhados.has(String(atual.id)) && caminho.length < 20) {
        const mae = porId.get(idDaMae(atual));
        if (!mae) break;
        caminho.unshift(mae);
        atual = mae;
    }
    return caminho;
}

// O item solto (o de fora) que guarda este item; o próprio item se ele já está solto.
export function itemDeFora(poderes, id) {
    const caminho = caminhoAteOItem(poderes, id);
    return caminho.length ? caminho[0] : lista(poderes).find(p => String(p.id) === String(id)) || null;
}

// Linha curta de uma habilidade de dentro: "Ação · 🎯 Um alvo · 💥 2d10" (passiva: "Passiva · …").
export function resumoDaFilha(ficha, p, cenaId = 'default') {
    if (!p) return '';
    if (ehUsoDireto(p)) {
        const passiva = normalizarDireto(p.direto).passiva;
        const tipo = passiva ? 'Passiva' : (getRotuloAcaoTecnica(p.tipoAcao) || 'Ação');
        const d = normalizarDireto(p.direto);
        const selos = descreverDireto(ficha, p, cenaId).filter(s => !/^🌙 Passiva/.test(s));
        // 📜 O que o app não calcula fica à vista: o Mestre resolve no aviso de uso.
        return [tipo, ...selos, ...(d.efeitoMesa ? [`📜 ${d.efeitoMesa}`] : [])].join(' · ');
    }
    const partes = [];
    if (p.categoria) partes.push(String(p.categoria).charAt(0).toUpperCase() + String(p.categoria).slice(1));
    if (Number(p.dadosQtd) > 0) partes.push(`💥 ${p.dadosQtd}d${p.dadosFaces || 20}`);
    if (p.ativa) partes.push('★ ligada');
    return partes.join(' · ');
}
