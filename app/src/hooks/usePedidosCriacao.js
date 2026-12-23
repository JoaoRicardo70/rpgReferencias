import { useCallback } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarFichaSilencioso } from '../services/firebase-sync';
import { CAMPO_FICHA_POR_TIPO, TIPOS_PEDIDO_JOGADOR, anexarNaLista, removerDaLista, normalizarProposta } from '../core/sextaFeiraCriacao';
import { aplicarExcecaoRaca, ehHabilidadeDeRaca, racasAcessoPadraoParaFicha } from '../core/racas';
import { verificarAcessoHabilidadeRaca } from '../core/racasAcesso';
import { anexarNaFicha, removerDaFicha, enviarPendente, registrarDecisao, reivindicarPendente, editarNaFichaRemota } from '../services/sextaFeiraDados';
import { aplicarMudancas, acharItemParaEditar } from '../core/edicaoSexta';
import { verificarPedidoDeEdicao, fichaDoAlvo } from '../core/pedidoEdicao';
import { separarHabilidadesDoPoder } from '../core/migrarHabilidadesDoPoder';
import { aplicarEdicaoNaLista } from '../core/edicaoFilhas';

// 🆔 Id de item novo: Date.now(), mas nunca repetido (vários cartões aprovados no mesmo milissegundo, "Aprovar todos"
// e Protocolo total, ganhariam o mesmo id, e o ↩️ Desfazer de um tiraria os dois).
let ultimoId = 0;
export function idUnico(agora = Date.now()) {
    ultimoId = Math.max(agora, ultimoId + 1);
    return ultimoId;
}

// 🛠️ PEDIDOS DE CRIAÇÃO DOS JOGADORES (Sexta-Feira): gravar na ficha, aprovar e recusar.
// Usado pelo painel da Sexta-Feira (AIFormContext) e pela aba do Mestre (notificações + Grimório),
// pra que as duas telas sigam exatamente as mesmas regras.
//
// `dialogos` segue a API de components/ia/DialogosSexta.jsx: { avisar(msg, tipo), confirmar({...}) }.
// Quem já pediu confirmação na própria tela pode passar `{ semConfirmar: true }` ao recusar.
export default function usePedidosCriacao(dialogos) {
    const meuNome = useStore(s => s.meuNome) || 'Desconhecido';
    const mesaId = useStore(s => s.mesaId);
    const isMestre = useStore(s => s.isMestre);
    const updateFicha = useStore(s => s.updateFicha);

    // Anexa poder/magia/item à ficha do alvo: a própria pelo store (com save em debounce), a de
    // outro jogador por transação no banco (não sobrescreve o que o dono acabou de gravar).
    // 🧬 Habilidade de Raça (core/racas.js): a IA/jogador nunca define quem tem acesso (o Mestre concede com a Raça cadastrada do alvo). Esta tela usa dialogos.confirmar (diálogo próprio da Sexta-Feira), não o ConfirmarExcecaoRaca. Gravar sem acesso da Raça do alvo
    // só vale com a confirmação explícita do Mestre (exceção, racaExcecao: true); jogador não grava. Devolve { objeto, erro, precisaConfirmarExcecao, mensagem }.
    const decidirAcessoRaca = useCallback((tipo, objeto, alvo, excecaoConfirmada = false) => {
        if (tipo !== 'poder' || !ehHabilidadeDeRaca(objeto)) return { objeto };
        const loja = useStore.getState();
        const chave = sanitizarNome(alvo || '');
        const ficha = chave === sanitizarNome(meuNome || '') ? loja.minhaFicha : (loja.personagens || {})[alvo] || (loja.personagens || {})[chave];
        // A IA/jogador nunca define quem tem acesso: o Mestre concede com a Raça cadastrada do alvo (sem raça cadastrada = [] + exceção).
        const poder = { ...objeto, racasAcesso: isMestre ? racasAcessoPadraoParaFicha(loja.cenario, ficha) : [] };
        delete poder.racaExcecao;
        const r = verificarAcessoHabilidadeRaca({ cenario: loja.cenario, ficha, poder, isMestre });
        if (r.permitido) return { objeto: aplicarExcecaoRaca(poder, false) };
        if (r.precisaConfirmarExcecao && excecaoConfirmada) return { objeto: aplicarExcecaoRaca(poder, true) };
        return { erro: r.mensagem, precisaConfirmarExcecao: r.precisaConfirmarExcecao, mensagem: r.mensagem };
    }, [meuNome, isMestre]);

    const gravarNaFicha = useCallback(async ({ tipo, objeto, alvo, excecaoConfirmada = false }) => {
        const campo = CAMPO_FICHA_POR_TIPO[tipo];
        if (!campo) throw new Error('Tipo de criação desconhecido.');
        const acessoRaca = decidirAcessoRaca(tipo, objeto, alvo, excecaoConfirmada);
        if (acessoRaca.erro) {
            // Mestre aplicando direto: pergunta aqui mesmo; recusar ou jogador = não grava.
            const aceito = acessoRaca.precisaConfirmarExcecao && typeof dialogos?.confirmar === 'function'
                && await dialogos.confirmar({ titulo: '🧬 Raça sem acesso', mensagem: acessoRaca.mensagem, textoConfirmar: 'Conceder como exceção' });
            if (!aceito) throw new Error(acessoRaca.precisaConfirmarExcecao ? 'Concessão de Habilidade de Raça cancelada.' : acessoRaca.erro);
            objeto = decidirAcessoRaca(tipo, objeto, alvo, true).objeto;
        } else {
            objeto = acessoRaca.objeto;
        }
        const novo = { ...objeto, id: idUnico() };
        // 🧩 Poder com habilidades de dentro: cada uma entra como item próprio que exige o Poder ligado (core/migrarHabilidadesDoPoder.js).
        const itens = tipo === 'poder' ? separarHabilidadesDoPoder(novo) : [novo];
        const propria = sanitizarNome(alvo || '') === sanitizarNome(meuNome || '');
        if (propria) {
            updateFicha((f) => { itens.forEach((item) => { f[campo] = anexarNaLista(f[campo], item); }); });
            salvarFichaSilencioso();
        } else {
            await anexarNaFicha(mesaId, alvo, campo, itens.length > 1 ? itens : novo);
        }
        // Onde foi parar: é o que o ↩️ Desfazer da Sexta-Feira usa (ids = o Poder e as habilidades que nasceram dele).
        return { campo, id: novo.id, ...(itens.length > 1 ? { ids: itens.map(i => i.id) } : {}), alvo, propria };
    }, [meuNome, mesaId, updateFicha, decidirAcessoRaca, dialogos]);

    // ↩️ Tira da ficha uma criação gravada por gravarNaFicha (pelo id; o resto da ficha fica como está).
    // Devolve false se o item já não estava lá (nada a desfazer).
    const removerDaFichaGravada = useCallback(async ({ campo, id, ids, alvo }) => {
        // Só os campos onde a Sexta-Feira grava (o histórico do chat é local e pode ter sido mexido).
        if (!Object.values(CAMPO_FICHA_POR_TIPO).includes(campo) || id === undefined || id === null) throw new Error('Não sei o que desfazer.');
        // O Poder e as habilidades que nasceram dele saem juntos.
        const todos = [id, ...(Array.isArray(ids) ? ids.filter(x => x !== undefined && x !== null && String(x) !== String(id)) : [])];
        const chaves = new Set(todos.map(String));
        const tem = (lista) => (Array.isArray(lista) ? lista : (lista && typeof lista === 'object' ? Object.values(lista) : [])).some(x => x && chaves.has(String(x.id)));
        if (sanitizarNome(alvo || '') === sanitizarNome(meuNome || '')) {
            if (!tem(useStore.getState().minhaFicha?.[campo])) return false;
            updateFicha((f) => { f[campo] = removerDaLista(f[campo], todos); });
            salvarFichaSilencioso();
            return true;
        }
        return removerDaFicha(mesaId, alvo, campo, todos.length > 1 ? todos : id);
    }, [meuNome, mesaId, updateFicha]);

    // ✏️ Grava a edição de um item que já está na ficha (core/edicaoSexta.js): só as `chaves` recebem `valores`, por cima
    // do item ATUAL. A própria ficha pelo store; a de outro jogador por transação. Serve também para o ↩️ Desfazer
    // (com os valores de antes). Devolve { campo, id, alvo, propria, edicao: true } ou false se o item não estava lá.
    // 🧩 `filhas` (core/edicaoFilhas.js): as habilidades de dentro do Poder que a edição cria, ajusta ou tira; `desfazer`
    // inverte tudo (valores = os de antes no item principal).
    const editarNaFicha = useCallback(async ({ campo, id, alvo, valores, chaves, filhas = null, desfazer = false }) => {
        if (!Object.values(CAMPO_FICHA_POR_TIPO).includes(campo) || id === undefined || id === null) throw new Error('Não sei o que editar.');
        const propria = sanitizarNome(alvo || '') === sanitizarNome(meuNome || '');
        if (propria) {
            if (!acharItemParaEditar(useStore.getState().minhaFicha, campo, String(id))) return false;
            const agora = Date.now();
            updateFicha((f) => {
                f[campo] = aplicarEdicaoNaLista(f[campo], { id, valores, chaves, filhas, desfazer, agora, aplicarItem: aplicarMudancas }).lista;
            });
            salvarFichaSilencioso();
        } else {
            const achou = filhas
                ? await editarNaFichaRemota(mesaId, alvo, campo, id, valores, chaves, { filhas, desfazer })
                : await editarNaFichaRemota(mesaId, alvo, campo, id, valores, chaves);
            if (!achou) return false;
        }
        return { campo, id, alvo, propria, edicao: true };
    }, [meuNome, mesaId, updateFicha]);

    // Tudo é validado DE NOVO antes de gravar (o pedido veio do banco e qualquer um da mesa
    // consegue escrever lá): o tipo, o objeto, e que o pedido é para a própria ficha de quem
    // pediu, que precisa existir na mesa.
    const validarPedido = useCallback((pedido) => {
        if (!pedido || !TIPOS_PEDIDO_JOGADOR.includes(pedido.tipo)) return { erro: 'Tipo de pedido inválido.' };
        const { objeto, valido } = normalizarProposta(pedido.tipo, pedido.objeto);
        if (!valido) return { erro: 'O conteúdo do pedido é inválido.' };
        const alvo = String(pedido.alvo || '');
        if (!alvo || sanitizarNome(alvo) !== sanitizarNome(pedido.solicitante || '')) return { erro: 'O pedido não é para a ficha de quem pediu.' };
        const loja = useStore.getState();
        const existe = sanitizarNome(alvo) === sanitizarNome(loja.meuNome || '')
            || Object.keys(loja.personagens || {}).some(n => sanitizarNome(n) === sanitizarNome(alvo));
        if (!existe) return { erro: `O personagem "${alvo}" não existe nesta mesa.` };
        // ✏️ Pedido de edição: o item precisa existir na ficha, e só campos conhecidos do objeto validado mudam.
        // O "antes/depois" escrito no pedido não vale: tudo sai da ficha de verdade e do objeto validado (core/pedidoEdicao.js).
        if (pedido.edicao) {
            const verificada = verificarPedidoDeEdicao(pedido, fichaDoAlvo(loja, alvo));
            if (!verificada || verificada.erro) return { erro: verificada?.erro || 'Pedido de edição inválido.' };
            return { objeto, alvo, edicao: verificada };
        }
        return { objeto, alvo };
    }, []);

    const aprovarPendente = useCallback(async (id) => {
        if (!isMestre) return false;
        const pedidoPrevio = useStore.getState().sextaFeiraPendentes?.[id];
        const previa = validarPedido(pedidoPrevio);
        if (previa.erro) { dialogos.avisar(`${previa.erro} Recuse o pedido.`, 'erro'); return false; }
        // 🧬 Habilidade de Raça sem acesso da Raça do alvo: o Mestre confirma a exceção ANTES de pegar o pedido da fila (recusar aqui não mexe em nada).
        let excecaoConfirmada = false;
        const acessoPrevio = decidirAcessoRaca(pedidoPrevio.tipo, previa.objeto, previa.alvo);
        if (acessoPrevio.erro) {
            if (!acessoPrevio.precisaConfirmarExcecao) { dialogos.avisar(acessoPrevio.erro, 'erro'); return false; }
            const ok = await dialogos.confirmar({ titulo: '🧬 Raça sem acesso', mensagem: acessoPrevio.mensagem, textoConfirmar: 'Conceder como exceção' });
            if (!ok) return false;
            excecaoConfirmada = true;
        }
        // Pega o pedido da fila de forma atômica: dois Mestres não aprovam o mesmo pedido.
        let pedido;
        try {
            pedido = await reivindicarPendente(mesaId, id);
        } catch (err) {
            dialogos.avisar(`Não foi possível aprovar: ${err?.message || 'erro de conexão'}.`, 'erro');
            return false;
        }
        if (!pedido) { dialogos.avisar('Este pedido já foi tratado.', 'erro'); return false; }
        const { objeto, alvo, erro, edicao } = validarPedido(pedido);
        if (erro) {
            Promise.resolve(enviarPendente(mesaId, pedido)).catch(() => {});
            dialogos.avisar(erro, 'erro');
            return false;
        }
        try {
            if (edicao) {
                const feito = await editarNaFicha({ campo: edicao.campo, id: edicao.id, alvo, valores: edicao.depois, chaves: edicao.chaves, filhas: edicao.filhas || null });
                if (!feito) throw new Error('o item não está mais na ficha');
            } else await gravarNaFicha({ tipo: pedido.tipo, objeto, alvo, excecaoConfirmada });
        } catch (err) {
            // Não gravou: devolve o pedido pra fila, pra não sumir.
            Promise.resolve(enviarPendente(mesaId, pedido)).catch(() => {});
            dialogos.avisar(`Não foi possível aprovar: ${err?.message || 'erro desconhecido'}.`, 'erro');
            return false;
        }
        Promise.resolve(registrarDecisao(mesaId, { solicitante: pedido.solicitante, nomeCriacao: objeto.nome, tipo: pedido.tipo, aprovado: true })).catch(() => {});
        dialogos.avisar(edicao ? `✅ Edição de "${objeto.nome}" aprovada na ficha de ${alvo}.` : `✅ "${objeto.nome}" aprovado e adicionado a ${alvo}.`);
        return true;
    }, [isMestre, mesaId, gravarNaFicha, editarNaFicha, dialogos, validarPedido, decidirAcessoRaca]);

    const recusarPendente = useCallback(async (id, { semConfirmar = false } = {}) => {
        const pedido = useStore.getState().sextaFeiraPendentes?.[id];
        if (!isMestre || !pedido) return false;
        if (!semConfirmar) {
            const ok = await dialogos.confirmar({ titulo: '❌ Recusar pedido', mensagem: `Recusar "${pedido.objeto?.nome || 'pedido'}" de ${pedido.solicitante}?`, textoConfirmar: 'Recusar', perigo: true });
            if (!ok) return false;
        }
        try {
            if (!(await reivindicarPendente(mesaId, id))) { dialogos.avisar('Este pedido já foi tratado.', 'erro'); return false; }
            Promise.resolve(registrarDecisao(mesaId, { solicitante: pedido.solicitante, nomeCriacao: pedido.objeto?.nome, tipo: pedido.tipo, aprovado: false })).catch(() => {});
            return true;
        } catch (err) {
            dialogos.avisar(`Não foi possível recusar: ${err?.message || 'erro desconhecido'}.`, 'erro');
            return false;
        }
    }, [isMestre, mesaId, dialogos]);

    return { gravarNaFicha, editarNaFicha, removerDaFichaGravada, validarPedido, aprovarPendente, recusarPendente };
}
