// ==========================================
// 📦 MOVER UM ITEM DO GRIMÓRIO — lógica pura.
// Arrastar um cartão (ou "Mover para..." no Gerenciar) troca a categoria (Habilidades → Poderes Oculares...) e/ou a pasta,
// sem recriar nada: efeitos, Formas, gatilhos, Maestria e o id ficam os mesmos.
//   - Pasta: soltar numa pasta usa aquela pasta. Soltar só na aba de outra categoria mantém a pasta se a categoria de destino
//     já tem essa pasta; senão o item entra sem pasta (não cria "Taijutsu" dentro dos Oculares por acidente).
//   - Campos de cada categoria (core/categoriasPoder.js): Forma usa Maestria + Fadiga por Uso; as outras, Maestria +
//     Maestria Requerida. O que falta ganha 0; o da outra categoria fica guardado (ir e voltar não zera a Maestria Requerida).
//   - Habilidade de Raça (core/racas.js): só o Mestre põe um item lá (com as Raças com acesso padrão da ficha); ao sair, o
//     acesso por Raça sai junto.
//   - Jogador só move para categoria que o Mestre liberou na ficha; não põe nem tira item da Habilidade de Raça (o bloqueio
//     por Raça só vale lá dentro) nem da Singularidade (só o Mestre decide quem tem; ela não se copia).
//   - Forma e Expansão de Domínio só ligam/desligam: o `uso` de golpe (ataque, direto, infusão) sai ao entrar nelas.
// ==========================================

import { CATEGORIAS_PODER, categoriaDoPoderFicha, idCategoriaPoder, categoriaLiberadaNaFicha, usaMaestriaRequerida } from './categoriasPoder.js';
import { normalizarPasta, segmentosPasta } from './pastas.js';

const POR_ID = Object.fromEntries(CATEGORIAS_PODER.map(c => [c.id, c]));
const mesmoId = (a, b) => a != null && b != null && String(a) === String(b);
const numero = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

export const MENSAGEM_MOVER_RACA = 'Só o Mestre põe um item nas Habilidades de Raça.';
export const MENSAGEM_MOVER_SINGULARIDADE = 'Só o Mestre põe ou tira um item da Singularidade (Singularidade não se copia nem se ensina).';
export const MENSAGEM_SAIR_RACA = 'Só o Mestre tira um item das Habilidades de Raça.';

// '' = pode; senão, o motivo. `destino` aceita id ou apelido da categoria ('oculares', 'Poderes Oculares'...).
export function motivoNaoMover(ficha, poder, destino, { isMestre = false } = {}) {
    if (!poder) return 'Item não encontrado.';
    const id = idCategoriaPoder(destino);
    if (!id) return 'Categoria desconhecida.';
    const origem = categoriaDoPoderFicha(poder);
    if (id === origem) return '';
    if (isMestre) return '';
    if (id === 'habilidadeRaca') return MENSAGEM_MOVER_RACA;
    if (origem === 'habilidadeRaca') return MENSAGEM_SAIR_RACA;
    if (origem === 'singularidade' || id === 'singularidade') return MENSAGEM_MOVER_SINGULARIDADE;
    if (!categoriaLiberadaNaFicha(id, ficha)) return `O Mestre ainda não liberou ${POR_ID[id].dicaLiberacao || POR_ID[id].nome} para este personagem (Ficha > pág. 4, Marcados).`;
    return '';
}

// A pasta que o item leva ao ir para `destino` sem escolher pasta: a mesma, se o destino já tem essa pasta (ou uma
// pasta-mãe igual ao caminho inteiro); senão nenhuma.
export function pastaAoMudarDeCategoria(ficha, poder, destino) {
    const caminho = normalizarPasta(poder && poder.pasta);
    if (!caminho) return '';
    const id = idCategoriaPoder(destino);
    const existe = (Array.isArray(ficha && ficha.poderes) ? ficha.poderes : []).some(p => {
        if (!p || mesmoId(p.id, poder.id) || categoriaDoPoderFicha(p) !== id) return false;
        const segs = segmentosPasta(p.pasta);
        const alvo = segmentosPasta(caminho);
        return segs.length >= alvo.length && alvo.every((s, i) => segs[i] === s);
    });
    return existe ? caminho : '';
}

// Move o item `poderId` da ficha (mutável: chamar dentro do updateFicha/Immer).
// destino: { categoria?, pasta? } — `pasta` undefined = automática (ver pastaAoMudarDeCategoria); '' = sem pasta.
// opcoes: { isMestre, racasPadrao } — racasPadrao: Raças com acesso ao entrar nas Habilidades de Raça.
// Devolve { ok, mudou, motivo, categoria, pasta }.
export function moverPoderNaFicha(ficha, poderId, destino = {}, { isMestre = false, racasPadrao = [] } = {}) {
    const poder = (Array.isArray(ficha && ficha.poderes) ? ficha.poderes : []).find(p => p && mesmoId(p.id, poderId));
    if (!poder) return { ok: false, mudou: false, motivo: 'Item não encontrado.' };
    const origem = categoriaDoPoderFicha(poder);
    const categoria = destino.categoria != null && destino.categoria !== '' ? idCategoriaPoder(destino.categoria) : origem;
    if (!categoria) return { ok: false, mudou: false, motivo: 'Categoria desconhecida.' };
    const motivo = motivoNaoMover(ficha, poder, categoria, { isMestre });
    if (motivo) return { ok: false, mudou: false, motivo };

    const trocaCategoria = categoria !== origem;
    const pasta = destino.pasta !== undefined && destino.pasta !== null
        ? normalizarPasta(destino.pasta)
        : (trocaCategoria ? pastaAoMudarDeCategoria(ficha, poder, categoria) : normalizarPasta(poder.pasta));
    const pastaAntes = normalizarPasta(poder.pasta);
    if (!trocaCategoria && pasta === pastaAntes) return { ok: true, mudou: false, motivo: '', categoria, pasta };

    if (trocaCategoria) {
        poder.categoria = categoria;
        // O campo da outra categoria fica guardado (Forma ignora Maestria Requerida e vice-versa): ir e voltar não zera nada.
        if (categoria === 'forma') {
            poder.maestria = numero(poder.maestria);
            poder.fadigaPorUso = Math.max(0, numero(poder.fadigaPorUso));
        } else if (usaMaestriaRequerida(categoria)) {
            poder.maestria = numero(poder.maestria);
            poder.maestriaRequerida = Math.min(100, Math.max(0, numero(poder.maestriaRequerida)));
        }
        if ((categoria === 'forma' || categoria === 'expansao') && ['ataque', 'direto', 'infusao'].includes(poder.uso)) delete poder.uso;
        if (origem === 'habilidadeRaca') { delete poder.racasAcesso; delete poder.racaExcecao; }
        if (categoria === 'habilidadeRaca' && !(Array.isArray(poder.racasAcesso) && poder.racasAcesso.length)) {
            poder.racasAcesso = Array.isArray(racasPadrao) ? racasPadrao.slice() : [];
        }
    }
    if (pasta) poder.pasta = pasta; else delete poder.pasta;
    return { ok: true, mudou: true, motivo: '', categoria, pasta };
}

// Texto curto do que aconteceu, para o aviso na tela.
export function textoMovido(nome, { categoria, pasta }, mudouCategoria) {
    const cat = POR_ID[categoria];
    const onde = [mudouCategoria && cat ? cat.nome : '', pasta ? `📁 ${pasta}` : (mudouCategoria ? '' : 'sem pasta')].filter(Boolean).join(' › ');
    return `📦 "${nome || 'Item'}" foi para ${onde}.`;
}
