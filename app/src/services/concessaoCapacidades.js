// 🎁 Dar / Ensinar pelo Grimório Supremo: gravação. As regras ficam em core/concessaoCapacidades.js.
import { ref, runTransaction } from 'firebase/database';
import { db } from './firebase-config';
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarCamposPersonagem, salvarFichaSilencioso, enviarParaFeed } from './firebase-sync';
import { enviarEnsinamento } from './ensinar';
import { anexarNaLista } from '../core/sextaFeiraCriacao';
import { montarItemConcedido, liberacaoNecessaria, motivoSemAcessoDeRaca, ehNpcFicha as ehNpc } from '../core/concessaoCapacidades';
import { ehHabilidadeDeRaca } from '../core/racas';
import { jogadorJaTem, TIPO_REGISTRO_TECNICA } from '../core/registroCapacidades';

const campoDe = (tipo) => (tipo === TIPO_REGISTRO_TECNICA ? 'ataquesElementais' : 'poderes');

function novoIdPara(lista) {
    const ocupados = new Set((Array.isArray(lista) ? lista : Object.values(lista || {})).filter(Boolean).map(i => String(i.id)));
    let id = Date.now();
    while (ocupados.has(String(id))) id += 1;
    return id;
}

// Anexa na ficha de outro personagem com transação (não sobrescreve o que o dono acabou de gravar nem duplica pelo nome).
async function anexarSemDuplicar(nome, campo, item) {
    const { mesaId } = useStore.getState();
    if (!db || !mesaId) return false;
    const nomeItem = String(item.nome || '').trim().toLowerCase();
    try {
        const r = await runTransaction(ref(db, `mesas/${mesaId}/personagens/${sanitizarNome(nome)}/${campo}`), (atual) => {
            const lista = Array.isArray(atual) ? atual : Object.values(atual || {});
            if (lista.some(i => i && String(i.nome || '').trim().toLowerCase() === nomeItem)) return undefined;
            return anexarNaLista(atual, JSON.parse(JSON.stringify(item)));
        });
        return !!(r && r.committed);
    } catch (e) {
        return false;
    }
}

async function liberarCategoria(nome, ehEu, liberacao) {
    if (!liberacao) return true;
    if (ehEu) {
        useStore.getState().updateFicha((f) => {
            if (!f.hierarquia) f.hierarquia = {};
            f.hierarquia[liberacao.campo] = true;
        });
        salvarFichaSilencioso();
        return true;
    }
    return salvarCamposPersonagem(nome, { [`hierarquia/${liberacao.campo}`]: true });
}

const fichaDe = (nome) => {
    const st = useStore.getState();
    return nome === sanitizarNome(st.meuNome) ? st.minhaFicha : (st.personagens || {})[nome];
};

// Coloca a capacidade direto nas fichas. Devolve { dados: [nomes], falhas: [{ nome, erro }] }.
// `cap` vem de indexarCapacidades; `item` é a versão já aparada (Formas/estágio escolhidos).
export async function darCapacidade({ cap, item, nivel, alvos, excecaoConfirmada, semFeed = false }) {
    const saida = { dados: [], falhas: [] };
    const st = useStore.getState();
    if (!st.isMestre) return { dados: [], falhas: (alvos || []).map(nome => ({ nome, erro: 'Só o Mestre pode fazer isso.' })) };
    for (const nome of alvos || []) {
        const ficha = fichaDe(nome);
        const falhar = (erro) => saida.falhas.push({ nome, erro });
        if (!ficha) { falhar('ficha não encontrada'); continue; }
        if (jogadorJaTem(ficha, cap)) { falhar('já tem'); continue; }
        const ehEu = nome === sanitizarNome(st.meuNome);
        const campo = campoDe(cap.tipo);
        const liberacao = liberacaoNecessaria(item, cap.tipo, ficha);
        const m = montarItemConcedido({
            item, tipo: cap.tipo, dono: cap.dono, fichaDono: fichaDe(cap.dono), ficha, nivel,
            cenario: st.cenario, id: novoIdPara(ficha[campo]), excecaoConfirmada, ehModelo: !!cap.ehModelo,
        });
        if (!m.ok) { falhar(m.erro); continue; }
        if (ehEu) {
            useStore.getState().updateFicha((f) => {
                f[campo] = anexarNaLista(f[campo], m.item);
            });
            salvarFichaSilencioso();
        } else if (!(await anexarSemDuplicar(nome, campo, m.item))) {
            falhar('o servidor recusou a gravação (ou já tem)');
            continue;
        }
        saida.dados.push(nome);
        // A liberação só é marcada depois que o item chegou (se a gravação falhar, a ficha não fica liberada à toa).
        if (!(await liberarCategoria(nome, ehEu, liberacao))) falhar(`recebeu, mas não consegui liberar ${liberacao.rotulo}: marque na ficha`);
    }
    // NPCs ficam fora do aviso no Feed (a mesa não precisa saber o que eles ganharam).
    const jogadores = saida.dados.filter(n => !ehNpc(fichaDe(n)));
    if (jogadores.length > 0 && !semFeed) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🎁 ${jogadores.join(', ')} ${jogadores.length > 1 ? 'receberam' : 'recebeu'} "${cap.nome}".` });
    return saida;
}

// De um modelo ou de um NPC a oferta sai em nome do "Mestre". Habilidade de Raça precisa do dono real (é de lá que vêm as Raças com acesso).
export const professorDaOferta = (cap, item, fichaDono) => (cap.ehModelo || (ehNpc(fichaDono) && !(cap.tipo !== TIPO_REGISTRO_TECNICA && ehHabilidadeDeRaca(item))) ? 'Mestre' : cap.dono);

const temOfertaPendente = (ficha, cap) => Object.values((ficha && ficha.ensinamentos) || {})
    .some(o => o && o.tipo === cap.tipo && o.item && String(o.item.nome || '').trim().toLowerCase() === cap.nome.toLowerCase());

// Manda a oferta comum de ensinamento (o jogador aceita). NPC não aceita ofertas: use "Dar".
export async function ensinarCapacidade({ cap, item, nivel, alvos, semFeed = false }) {
    const saida = { dados: [], falhas: [] };
    const st = useStore.getState();
    if (!st.isMestre) return { dados: [], falhas: (alvos || []).map(nome => ({ nome, erro: 'Só o Mestre pode fazer isso.' })) };
    for (const nome of alvos || []) {
        const ficha = fichaDe(nome);
        const falhar = (erro) => saida.falhas.push({ nome, erro });
        if (!ficha) { falhar('ficha não encontrada'); continue; }
        if (ehNpc(ficha)) { falhar('NPC não aceita ofertas, use "Dar"'); continue; }
        if (jogadorJaTem(ficha, cap)) { falhar('já tem'); continue; }
        if (temOfertaPendente(ficha, cap)) { falhar('já tem uma oferta esperando'); continue; }
        const liberacao = liberacaoNecessaria(item, cap.tipo, ficha);
        const motivo = motivoSemAcessoDeRaca({ item, tipo: cap.tipo, ficha, dono: cap.dono, fichaDono: fichaDe(cap.dono), cenario: st.cenario, liberacao });
        if (motivo) { falhar('sem acesso pela Raça, use "Dar" para conceder como exceção'); continue; }
        const professor = professorDaOferta(cap, item, fichaDe(cap.dono));
        const r = await enviarEnsinamento({ professor, tipo: cap.tipo, item, nivel, alunos: [nome], semFeed: true });
        if (!r.ok) { falhar(r.erro); continue; }
        saida.dados.push(nome);
        if (!(await liberarCategoria(nome, nome === sanitizarNome(st.meuNome), liberacao))) falhar(`oferta enviada, mas não consegui liberar ${liberacao.rotulo}: marque na ficha`);
    }
    if (saida.dados.length > 0 && !semFeed) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🎓 O Mestre ofereceu "${cap.nome}" a ${saida.dados.join(', ')}.` });
    return saida;
}
